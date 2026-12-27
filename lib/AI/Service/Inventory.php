<?php
declare(strict_types=1);
namespace OCA\Nextgallery\AI\Service;
use OCP\Files\IRootFolder;
use OCP\Files\Folder;
use OCP\IDBConnection;
use OCP\AppFramework\OCS\OCSBadRequestException;

class Inventory {
    public function __construct(private IRootFolder $root, private IDBConnection $db, private Settings $settings, private Files $files, private ?Metadata $results = null) {}
    public function forUser(string $uid):self {$copy=clone $this;$copy->settings=$this->settings->forUser($uid);return $copy;}
    private function scopes(): array {
        $config = $this->settings->get();
        $root = $this->root->getUserFolder($config['user_id']);
        $result = [];
        foreach ($config['folders'] as $path) {
            try { $node = $path === '/' ? $root : $root->get(ltrim($path, '/')); }
            catch (\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException) {
                throw new OCSBadRequestException('Quellordner nicht lesbar: ' . $path);
            }
            if (!$node instanceof Folder || !$node->isReadable()) { throw new OCSBadRequestException('Quellordner nicht lesbar: ' . $path); }
            foreach ($this->locations($root, $node, rtrim($path, '/')) as $scope) { $result[$scope['storage'] . ':' . $scope['path']] ??= $scope; }
        }
        return array_values($result);
    }
    /**
     * A selected folder and every share, group folder or external storage mounted below it:
     * the account selected everything it sees there. Unavailable mounts are skipped.
     */
    private function locations(Folder $home, Folder $node, string $userPath): array {
        $result = [$this->location($node) + ['user_path' => $userPath]];
        try { $mounts = \OCP\Server::get(\OCP\Files\Mount\IMountManager::class)->findIn(rtrim($node->getPath(), '/')); }
        catch (\Throwable) { return $result; }
        foreach ($mounts as $mount) {
            try {
                $relative = $home->getRelativePath(rtrim($mount->getMountPoint(), '/'));
                if ($relative === null) { continue; }
                $mounted = $home->get(ltrim($relative, '/'));
                if (!$mounted instanceof Folder || !$mounted->isReadable()) { continue; }
                $result[] = $this->location($mounted) + ['user_path' => '/' . trim($relative, '/')];
            } catch (\Throwable) { continue; }
        }
        return $result;
    }
    /**
     * Where a selected folder really lives in the file cache. A share or group folder is a
     * jail: its internal path is relative to the mount, while file cache rows carry the
     * source storage's path. Using the jailed path would widen the scope to the whole
     * source storage (including the owner's other folders and trash).
     */
    private function location(Folder $node): array {
        if (!method_exists($node, 'getId')) { return ['storage' => (int)$node->getStorage()->getCache()->getNumericStorageId(), 'path' => trim($node->getInternalPath(), '/')]; }
        $result = $this->db->executeQuery('SELECT storage,path FROM *PREFIX*filecache WHERE fileid=?', [$node->getId()]);
        try { $row = $result->fetch(); } finally { $result->closeCursor(); }
        // Not (yet) in the file cache: the storage's own view is right for non-jailed folders.
        if (!$row) { return ['storage' => (int)$node->getStorage()->getCache()->getNumericStorageId(), 'path' => trim($node->getInternalPath(), '/')]; }
        return ['storage' => (int)$row['storage'], 'path' => trim((string)$row['path'], '/')];
    }
    private function escaped(string $value): string { return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value); }
    public function page(int $cursor = 0,string $kind='descriptions',string $embedding_space=''): array {
        if(!in_array($kind,Settings::STAGES,true))throw new OCSBadRequestException('Verarbeitungsauswahl ungültig');
        if($embedding_space!==''&&($kind!=='embeddings'||!preg_match('/^[a-f0-9]{64}$/D',$embedding_space)))throw new OCSBadRequestException('Embedding-Raum ungültig');
        if ($cursor < 0) { throw new OCSBadRequestException('Inventar-Cursor ungültig'); }
        $scopes = $this->scopes();
        $config = $this->settings->get();
        $conditions = []; $parameters = [$cursor];
        foreach ($scopes as $scope) {
            $conditions[] = "(f.storage=? AND f.path LIKE ? ESCAPE '!')";
            $parameters[] = $scope['storage']; $parameters[] = $this->escaped(($scope['path'] === '' ? '' : $scope['path'] . '/')) . '%';
        }
        // Read core file cache only; versions, paths and metadata are never modified.
        $sql = 'SELECT f.fileid,f.storage,f.path,f.etag,f.size,m.mimetype FROM *PREFIX*filecache f JOIN *PREFIX*mimetypes m ON m.id=f.mimetype WHERE f.fileid>? AND (m.mimetype LIKE \'image/%\' OR m.mimetype LIKE \'video/%\') AND (' . implode(' OR ', $conditions) . ') ORDER BY f.fileid LIMIT 1000';
        $result = $this->db->executeQuery($sql, $parameters);
        try { $rows = $result->fetchAll(); } finally { $result->closeCursor(); }
        $items = [];
        $faceEtags=$kind==='faces'?$this->faceStatuses($config['user_id'],array_column($rows,'fileid')):[];
        $embeddingEtags=$embedding_space!==''?$this->embeddingStatuses($config['user_id'],array_column($rows,'fileid'),$embedding_space):[];
        foreach ($rows as $row) {
            if(in_array($kind,['ocr','faces'],true)&&str_starts_with($row['mimetype'],'video/'))continue;
            if($kind==='audio'&&!str_starts_with($row['mimetype'],'video/'))continue;
            $path = null;
            foreach ($scopes as $scope) {
                if ((int)$row['storage'] === $scope['storage'] && str_starts_with($row['path'], ($scope['path'] === '' ? '' : $scope['path'] . '/'))) {
                    $path = $scope['user_path'] . '/' . substr($row['path'], ($scope['path'] === '' ? 0 : strlen($scope['path']) + 1)); break;
                }
            }
            if ($path === null) { continue; }
            foreach ($config['exclude_folders'] as $exclude) {
                if ($path === $exclude || str_starts_with($path, rtrim($exclude, '/') . '/')) { continue 2; }
            }
            if (!in_array($kind, Settings::stagesFor($config, $path), true)) { continue; }
            $items[] = ['file_id' => (int)$row['fileid'], 'path' => ltrim($path, '/'), 'etag' => $row['etag'],
                        'size' => (int)$row['size'], 'mime' => $row['mimetype'], 'analyzed_etag' => $faceEtags[(int)$row['fileid']] ?? null];
            if($embedding_space!=='')$items[array_key_last($items)]['embedding_etag']=$embeddingEtags[(int)$row['fileid']]??null;
        }
        if(in_array($kind,['descriptions','ocr','audio'],true))$this->fillStages($items,$config['user_id'],['analyzed_etag'=>$kind]);
        $page=['items' => $items, 'cursor' => count($rows) === 1000 ? (int)end($rows)['fileid'] : null];
        if($embedding_space!=='')$page['embedding_space']=$embedding_space;
        return $page;
    }
    /** Published vectors (of any account, current version) are authoritative across folder-selection changes. */
    private function embeddingStatuses(string $uid,array $ids,string $space):array {
        $result=[];
        foreach(array_chunk(array_map('intval',$ids),500) as $chunk){
            $q=$this->db->getQueryBuilder();
            // Stored once per file version: any account's vectors of the current version count.
            $q->selectDistinct(['v.file_id','v.etag'])->from('nextgallery_ai_vectors','v')
              ->innerJoin('v','filecache','f','f.fileid=v.file_id AND f.etag=v.etag')
              ->where($q->expr()->eq('v.space',$q->createNamedParameter($space)))
              ->andWhere($q->expr()->in('v.file_id',$q->createNamedParameter($chunk,\OCP\DB\QueryBuilder\IQueryBuilder::PARAM_INT_ARRAY)));
            $r=$q->executeQuery();
            try{while($row=$r->fetch())$result[(int)$row['file_id']]=(string)$row['etag'];}finally{$r->closeCursor();}
        }
        return $result;
    }
    /** Processed face files are canonical; keep Inventory independent of Faces. */
    private function faceStatuses(string $uid,array $ids):array {
        $result=[];
        foreach(array_chunk(array_map('intval',$ids),500) as $chunk){
            $q=$this->db->getQueryBuilder();
            $q->select('file_id','etag')->from('nextgallery_faces_files')
              ->where($q->expr()->eq('user_id',$q->createNamedParameter($uid)))
              ->andWhere($q->expr()->in('file_id',$q->createNamedParameter($chunk,\OCP\DB\QueryBuilder\IQueryBuilder::PARAM_INT_ARRAY)));
            $r=$q->executeQuery();
            try{while($row=$r->fetch())$result[(int)$row['file_id']]=(string)$row['etag'];}finally{$r->closeCursor();}
        }
        return $result;
    }
    /** Small inventory fields only: no downloads and no analysis JSON. */
    public function snapshot(): array {
        return $this->selection(true);
    }
    /** Current versions only, without reading any OCR or transcript bodies. */
    public function selectedVersions(): array {
        return array_column($this->selection(false),'etag','file_id');
    }
    private function selection(bool $withStages): array {
        $scopes = $this->scopes(); $config = $this->settings->get();
        $conditions = []; $parameters = [];
        foreach ($scopes as $scope) {
            $conditions[] = "(f.storage=? AND f.path LIKE ? ESCAPE '!')";
            $parameters[] = $scope['storage'];
            $parameters[] = $this->escaped(($scope['path'] === '' ? '' : $scope['path'].'/')).'%';
        }
        $sql = "SELECT f.fileid,f.storage,f.path,f.etag,f.size,m.mimetype FROM *PREFIX*filecache f JOIN *PREFIX*mimetypes m ON m.id=f.mimetype WHERE (m.mimetype LIKE 'image/%' OR m.mimetype LIKE 'video/%') AND (".implode(' OR ', $conditions).') ORDER BY f.fileid';
        $result = $this->db->executeQuery($sql, $parameters); $items = [];
        try {
            while ($row = $result->fetch()) {
                foreach ($scopes as $scope) {
                    $prefix = $scope['path'] === '' ? '' : $scope['path'].'/';
                    if ((int)$row['storage'] !== $scope['storage'] || !str_starts_with($row['path'], $prefix)) { continue; }
                    $path = $scope['user_path'].'/'.substr($row['path'], strlen($prefix));
                    foreach ($config['exclude_folders'] as $exclude) {
                        if ($exclude === '/' || $path === $exclude || str_starts_with($path, rtrim($exclude, '/').'/')) { continue 3; }
                    }
                    if(!$withStages){
                        $items[]=['file_id'=>(int)$row['fileid'],'path'=>ltrim($path,'/'),'etag'=>$row['etag']];
                        break;
                    }
                    $items[] = ['file_id'=>(int)$row['fileid'],'path'=>ltrim($path,'/'),'etag'=>$row['etag'],'size'=>(int)$row['size'],'mime'=>$row['mimetype'],'analyzed_etag'=>null,'updated_at'=>0,'ocr_etag'=>null,'audio_etag'=>null,'stages'=>Settings::stagesFor($config,$path)];
                    break;
                }
            }
        } finally { $result->closeCursor(); }
        if($withStages)$this->fillStages($items,$config['user_id'],['analyzed_etag'=>'descriptions','ocr_etag'=>'ocr','audio_etag'=>'audio']);
        return $items;
    }
    /**
     * Results are stored once per file version: another account's result for the current
     * version completes an item as well, so no account analyses the same file again.
     * Items are inside this account's readable selection.
     */
    private function fillStages(array &$items,string $uid,array $fields):void {
        $positions=array_flip(array_column($items,'file_id'));
        $metadata=$this->results??new Metadata($this->db);
        foreach($metadata->stageRows(array_keys($positions)) as $row){
            $index=$positions[$row['file_id']];
            foreach($fields as $field=>$stage){
                if(!isset($row['stages'][$stage]))continue;
                $etag=$row['stages'][$stage];
                // Keep our own older revision as "changed" only without a current result.
                if($etag!==$items[$index]['etag']&&($row['user_id']!==$uid||$items[$index][$field]!==null))continue;
                $items[$index][$field]=$etag;
                if(isset($items[$index]['updated_at']))$items[$index]['updated_at']=max($row['updated_at'],$items[$index]['updated_at']);
            }
        }
    }
    /** A file inside the selection; with $kind also one whose folder runs that pipeline. */
    public function allowedFile(int $id, ?string $kind = null): \OCP\Files\File {
        $config = $this->settings->get();
        $file = $this->files->byId($config['user_id'], $id);
        $path = '/' . ltrim($this->files->relativePath($config['user_id'], $file), '/');
        $allowed = false;
        foreach ($config['folders'] as $folder) { if ($folder === '/' || $path === $folder || str_starts_with($path, $folder . '/')) { $allowed = true; } }
        foreach ($config['exclude_folders'] as $folder) { if ($folder === '/' || $path === $folder || str_starts_with($path, $folder . '/')) { $allowed = false; } }
        if (!$allowed) { throw new \OCP\AppFramework\OCS\OCSNotFoundException('Bild außerhalb der ausgewählten Ordner'); }
        if ($kind !== null && !in_array($kind, Settings::stagesFor($config, $path), true)) { throw new \OCP\AppFramework\OCS\OCSNotFoundException('Verarbeitung für diesen Ordner nicht ausgewählt'); }
        if ($kind === 'audio' && !str_starts_with($file->getMimeType(), 'video/')) { throw new \OCP\AppFramework\OCS\OCSBadRequestException('Audio-Transkription nur für Videos verfügbar'); }
        return $file;
    }
    /** Resolve media file IDs inside a folder (or '*' for current selection). */
    public function folderFileIds(string $folder): array {
        if ($folder === '' || strlen($folder) > 2000 || str_contains($folder, "\0") || str_contains($folder, '\\') || preg_match('~(^|/)(\.|\.\.)(/|$)~', $folder)) {
            throw new OCSBadRequestException('Ungültiger Ordnerpfad');
        }
        // The file list also shows parents of selected folders. Reset only the files
        // counted in this view, never an unselected sibling or an excluded subtree.
        $path=$folder==='*'?'':trim($folder,'/');
        $ids=[];
        foreach($this->selection(false) as $item){
            if($path===''||str_starts_with($item['path'],$path.'/'))$ids[]=$item['file_id'];
        }
        if($path!==''&&!$ids)throw new OCSBadRequestException('Ordner außerhalb der Auswahl oder ohne Medien');
        return $ids;
    }
}
