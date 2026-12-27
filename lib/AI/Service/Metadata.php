<?php
declare(strict_types=1);
namespace OCA\Nextgallery\AI\Service;
use OCP\IDBConnection;
use OCP\AppFramework\OCS\OCSBadRequestException;
class Metadata {
    public function __construct(private IDBConnection $db,private ?\OCA\Nextgallery\Service\SearchIndexChanges $searchChanges=null) {}
    public static function validate(int $fileId, string $etag, string $sha256, string $revision, array $metadata, array $exif,string $stage=''): array {
        if(!in_array($stage,['','descriptions','ocr','audio'],true))throw new OCSBadRequestException('Invalid metadata stage');
        $vision = $metadata['vision'] ?? ['type'=>($stage==='audio'?'video':'unklar'),'description'=>'','tags'=>[],'objects'=>[],'uncertain_details'=>[]];
        $ocr = $metadata['ocr']['text'] ?? (($stage==='descriptions'||$stage==='audio')?'':null);
        if ($fileId < 1 || strlen($etag) < 1 || strlen($etag) > 255 || !preg_match('/^[a-f0-9]{64}$/D', $sha256)
            || !preg_match('/^[a-f0-9]{64}$/D', $revision) || !is_string($ocr) || strlen($ocr) > 500000
            || !in_array($vision['type'] ?? null, ['video', 'foto', 'screenshot', 'dokument', 'meme', 'grafik', 'unklar'], true)
            || !is_string($vision['description'] ?? null) || ($stage!=='ocr'&&$stage!=='audio'&&strlen($vision['description']) < 1) || strlen($vision['description']) > 48000) {
            throw new OCSBadRequestException('Invalid metadata');
        }
        foreach (['tags', 'objects', 'uncertain_details'] as $field) {
            if (!isset($vision[$field]) || !is_array($vision[$field]) || !array_is_list($vision[$field]) || count($vision[$field]) > 64) {
                throw new OCSBadRequestException('Invalid keyword list');
            }
            foreach ($vision[$field] as $word) {
                if (!is_string($word) || strlen($word) > 2000) { throw new OCSBadRequestException('Invalid keyword'); }
            }
        }
        $audio = $metadata['audio'] ?? null;
        if ($stage === 'audio' && !is_array($audio)) {
            throw new OCSBadRequestException('Invalid metadata');
        }
        if (is_array($audio)) {
            $audioText = $audio['text'] ?? null;
            $audioLang = $audio['language'] ?? null;
            $audioDur = $audio['duration'] ?? null;
            $audioModel = $audio['model'] ?? null;
            $noAudio = $audio['no_audio'] ?? null;
            $segments = $audio['segments'] ?? null;
            if (!is_string($audioText) || strlen($audioText) > 500000
                || !is_string($audioLang) || strlen($audioLang) > 64
                || !is_numeric($audioDur) || !is_finite((float)$audioDur) || (float)$audioDur < 0
                || !is_string($audioModel) || strlen($audioModel) > 255
                || !is_bool($noAudio) || !is_array($segments) || !array_is_list($segments)
                || count($segments) > 20000) {
                throw new OCSBadRequestException('Invalid metadata');
            }
            $cleanSegments = [];
            foreach ($segments as $seg) {
                if (!is_array($seg) || !isset($seg['start'], $seg['end'], $seg['text'])
                    || !is_numeric($seg['start']) || !is_finite((float)$seg['start'])
                    || !is_numeric($seg['end']) || !is_finite((float)$seg['end'])
                    || !is_string($seg['text'])
                    || (float)$seg['start'] < 0 || (float)$seg['end'] < (float)$seg['start'] || strlen($seg['text']) > 50000) {
                    throw new OCSBadRequestException('Invalid metadata');
                }
                $cleanSegments[] = ['start' => (float)$seg['start'], 'end' => (float)$seg['end'], 'text' => $seg['text']];
            }
            $audio['segments'] = $cleanSegments;
            $audio['duration'] = (float)$audioDur;
            $metadata['audio'] = $audio;
        }
        $metadata['vision']=$vision;$metadata['ocr']=$metadata['ocr']??['text'=>$ocr];
        if($stage!==''){$metadata['completed_stages']=$metadata['completed_stages']??[];$metadata['completed_stages'][$stage]=true;$metadata['stage_etags'][$stage]=$etag;}
        $json = json_encode(['analysis' => $metadata, 'source_exif' => $exif], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        if (strlen($json) > 1048576) { throw new OCSBadRequestException('Metadata too large'); }
        return ['file_id' => $fileId, 'etag' => $etag, 'sha256' => $sha256, 'revision' => $revision,
                'type' => $vision['type'], 'description' => mb_strtolower($vision['description']), 'ocr_text' => mb_strtolower($ocr),
                'tags_text' => mb_strtolower(implode(' ', $vision['tags'])), 'objects_text' => mb_strtolower(implode(' ', $vision['objects'])),
                'metadata_json' => $json, 'updated_at' => time()];
    }
    /** Legacy rows already contain both completed stages; no destructive backfill. */
    public static function stages(array $row):array {
        $analysis=json_decode($row['metadata_json']??'{}',true)['analysis']??[];
        $flags=$analysis['completed_stages']??null;$result=[];
        $description=is_string($analysis['vision']['description']??null)&&$analysis['vision']['description']!=='';
        $ocr=is_string($analysis['ocr']['text']??null)&&($analysis['ocr']['source']??'')!=='skipped_video';
        $audio=isset($analysis['audio'])&&is_array($analysis['audio'])&&(
            !empty($analysis['audio']['no_audio']) ||
            (is_string($analysis['audio']['text']??null)&&($analysis['audio']['text']!==''||!empty($flags['audio'])))
        );
        foreach(['descriptions'=>$description,'ocr'=>$ocr,'audio'=>$audio] as $kind=>$complete)if($complete&&($flags===null||!empty($flags[$kind])))$result[$kind]=$analysis['stage_etags'][$kind]??$row['etag'];
        return $result;
    }
    public function upsert(string $uid,array $data,string $stage=''):void {
        if($stage===''){
            $values=['user_id'=>$uid]+$data;
            try{$this->db->executeStatement('INSERT INTO *PREFIX*nextgallery_ai_meta ('.implode(',',array_keys($values)).') VALUES ('.implode(',',array_fill(0,count($values),'?')).')',array_values($values));}
            catch(\Throwable $error){if(!$this->get($uid,(int)$data['file_id']))throw $error;}
            $this->searchChanges?->sharedFile((int)$data['file_id']);return;
        }
        // Caller holds the per-account publication gate. Inference stays independent.
        $previous=$this->getStored($uid,(int)$data['file_id']);$completed=$previous?self::stages($previous):[];
        if(isset($completed[$stage]))return; // Only explicit stage deletion allows replacement.
        $this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_release WHERE file_id=? AND stage=?',[(int)$data['file_id'],$stage]);
        $incoming=json_decode($data['metadata_json'],true);$old=$previous?json_decode($previous['metadata_json'],true):[];
        $analysis=$old['analysis']??[];$new=$incoming['analysis'];$key=$stage==='descriptions'?'vision':($stage==='ocr'?'ocr':'audio');
        $analysis[$key]=$new[$key];
        $analysis['provenance']=array_replace_recursive($analysis['provenance']??[],$new['provenance']??[]);
        $analysis['stage_provenance'][$stage]=$new['provenance']??[];
        $analysis['completed_stages']=array_fill_keys(array_keys($completed),true)+[$stage=>true];
        $analysis['stage_etags']=$completed+[$stage=>$data['etag']];
        foreach($completed as $kind=>$etag)if(!isset($analysis['stage_sources'][$kind]))$analysis['stage_sources'][$kind]=['etag'=>$etag,'sha256'=>$previous['sha256'],'revision'=>$previous['revision']];
        $analysis['stage_sources'][$stage]=['etag'=>$data['etag'],'sha256'=>$data['sha256'],'revision'=>$data['revision']];
        $merged=self::validate((int)$data['file_id'],$data['etag'],$data['sha256'],$data['revision'],$analysis,array_replace($old['source_exif']??[],$incoming['source_exif']??[]),$stage);
        if(!$previous){$this->upsert($uid,$merged);return;}
        $fields=array_keys($merged);$this->db->executeStatement('UPDATE *PREFIX*nextgallery_ai_meta SET '.implode(',',array_map(fn($key)=>$key.'=?',$fields)).' WHERE user_id=? AND file_id=?',array_merge(array_values($merged),[$uid,(int)$data['file_id']]));
        $this->searchChanges?->sharedFile((int)$data['file_id']);
    }
    public function count(string $uid,?string $stage=null): int {
        if($stage!==null)return $this->counts($uid)[$stage]??0;
        $result=$this->db->executeQuery('SELECT COUNT(*) FROM *PREFIX*nextgallery_ai_meta WHERE user_id=?',[$uid]);
        try { return (int)$result->fetchOne(); } finally { $result->closeCursor(); }
    }
    /** Bounded keyset reads also protect buffered MariaDB drivers from large OCR payloads. */
    private function storedRows(string $uid,string $columns):\Generator {
        $cursor=0;
        do{
            $r=$this->db->executeQuery('SELECT file_id,'.$columns.' FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id>? ORDER BY file_id LIMIT 20',[$uid,$cursor]);
            try{$rows=$r->fetchAll();}finally{$r->closeCursor();}
            foreach($rows as $row){$cursor=(int)$row['file_id'];yield $row;}
        }while(count($rows)===20);
    }
    /** Count both independent stages in bounded reads for the live account overview. */
    public function counts(string $uid):array {
        $counts=['metadata'=>0,'descriptions'=>0,'ocr'=>0,'audio'=>0];
        foreach($this->storedRows($uid,'etag,metadata_json') as $row){$counts['metadata']++;foreach(self::stages($row) as $stage=>$etag)$counts[$stage]++;}
        return $counts;
    }
    /**
     * Read stage identities for an already scoped set of files. Do not retain full OCR
     * or audio payloads when an inventory or a reset only needs version markers.
     * @return \Generator<int,array{file_id:int,user_id:string,updated_at:int,stages:array}>
     */
    public function stageRows(array $ids):\Generator {
        foreach(array_chunk($ids,50) as $chunk){
            $marks=implode(',',array_fill(0,count($chunk),'?'));
            $r=$this->db->executeQuery('SELECT file_id,user_id,etag,updated_at,metadata_json FROM *PREFIX*nextgallery_ai_meta WHERE file_id IN ('.$marks.')',$chunk);
            try{
                while($row=$r->fetch()){
                    $stages=self::stages($row);
                    if(!$stages)continue;
                    yield ['file_id'=>(int)$row['file_id'],'user_id'=>(string)$row['user_id'],'updated_at'=>(int)$row['updated_at'],'stages'=>$stages];
                }
            }finally{$r->closeCursor();}
        }
    }
    public function normalizeIndex(): void {
        // Nextcloud tables use binary collation. Normalize indexed copies;
        // metadata_json preserves the complete original case and wording.
        $this->db->executeStatement('UPDATE *PREFIX*nextgallery_ai_meta SET description=LOWER(description),ocr_text=LOWER(ocr_text),tags_text=LOWER(tags_text),objects_text=LOWER(objects_text)',[]);
    }
    public function reset(string $uid,?string $stage=null): void {
        // Other accounts read these results too.
        $this->searchChanges?->catalog();
        if($stage!==null){
            foreach($this->storedRows($uid,'etag,sha256,revision,metadata_json') as $row){$completed=self::stages($row);if(!isset($completed[$stage]))continue;unset($completed[$stage]);if(!$completed){$this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id=?',[$uid,(int)$row['file_id']]);continue;}
                $wire=json_decode($row['metadata_json'],true);$analysis=$wire['analysis'];unset($analysis[$stage==='descriptions'?'vision':($stage==='ocr'?'ocr':'audio')],$analysis['stage_provenance'][$stage],$analysis['stage_sources'][$stage]);
                $model=$stage==='descriptions'?'vision':($stage==='ocr'?'ocr':'audio');foreach(['models','images','inference_attempts','output_channels'] as $field)unset($analysis['provenance'][$field][$model]);
                $analysis['completed_stages']=array_fill_keys(array_keys($completed),true);$analysis['stage_etags']=$completed;$remaining=isset($completed['descriptions'])?'descriptions':(isset($completed['ocr'])?'ocr':'audio');
                $data=self::validate((int)$row['file_id'],reset($completed),$row['sha256'],$row['revision'],$analysis,$wire['source_exif']??[],$remaining);
                $this->db->executeStatement('UPDATE *PREFIX*nextgallery_ai_meta SET '.implode(',',array_map(fn($key)=>$key.'=?',array_keys($data))).' WHERE user_id=? AND file_id=?',array_merge(array_values($data),[$uid,(int)$row['file_id']]));
            }return;
        }
        $this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_meta WHERE user_id=?',[$uid]);
    }
    public function resetFiles(string $uid,array $fileIds,?string $stage=null):int {
        $ids=array_values(array_unique(array_filter(array_map('intval',$fileIds),fn($id)=>$id>0)));
        if(!$ids)return 0;
        $affected=0;
        foreach(array_chunk($ids,200) as $chunk){
            $marks=implode(',',array_fill(0,count($chunk),'?'));
            if($stage===null){
                $affected+=(int)$this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id IN ('.$marks.')',array_merge([$uid],$chunk));
                continue;
            }
            $r=$this->db->executeQuery('SELECT file_id,etag,sha256,revision,metadata_json FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id IN ('.$marks.')',array_merge([$uid],$chunk));
            try{$rows=$r->fetchAll();}finally{$r->closeCursor();}
            foreach($rows as $row){
                $completed=self::stages($row);if(!isset($completed[$stage]))continue;unset($completed[$stage]);$affected++;
                if(!$completed){$this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id=?',[$uid,(int)$row['file_id']]);continue;}
                $wire=json_decode($row['metadata_json'],true);$analysis=$wire['analysis'];unset($analysis[$stage==='descriptions'?'vision':($stage==='ocr'?'ocr':'audio')],$analysis['stage_provenance'][$stage],$analysis['stage_sources'][$stage]);
                $model=$stage==='descriptions'?'vision':($stage==='ocr'?'ocr':'audio');foreach(['models','images','inference_attempts','output_channels'] as $field)unset($analysis['provenance'][$field][$model]);
                $analysis['completed_stages']=array_fill_keys(array_keys($completed),true);$analysis['stage_etags']=$completed;$remaining=isset($completed['descriptions'])?'descriptions':(isset($completed['ocr'])?'ocr':'audio');
                $data=self::validate((int)$row['file_id'],reset($completed),$row['sha256'],$row['revision'],$analysis,$wire['source_exif']??[],$remaining);
                $this->db->executeStatement('UPDATE *PREFIX*nextgallery_ai_meta SET '.implode(',',array_map(fn($key)=>$key.'=?',array_keys($data))).' WHERE user_id=? AND file_id=?',array_merge(array_values($data),[$uid,(int)$row['file_id']]));
            }
        }
        if($affected>0)$this->searchChanges?->catalog();
        return $affected;
    }
    /**
     * Results are stored once per file version, under the account that produced them. Every
     * account that can read the file uses them: per stage the account's own result for the
     * current version first, otherwise the newest one any account published for it.
     * Callers pass only file IDs this account can read. Returns one row per file in the
     * stored row shape (merged across stages), keyed by file ID.
     */
    public function current(string $uid,array $ids):array {
        $ids=array_values(array_unique(array_filter(array_map('intval',$ids),fn($id)=>$id>0)));$result=[];
        foreach(array_chunk($ids,50) as $chunk){
            $r=$this->db->executeQuery('SELECT a.user_id,a.file_id,a.etag,a.sha256,a.revision,a.description,a.tags_text,a.objects_text,a.ocr_text,a.metadata_json,a.updated_at,f.etag AS current_etag FROM *PREFIX*nextgallery_ai_meta a INNER JOIN *PREFIX*filecache f ON f.fileid=a.file_id WHERE a.file_id IN ('.implode(',',array_fill(0,count($chunk),'?')).') ORDER BY CASE WHEN a.user_id=? THEN 0 ELSE 1 END,a.updated_at DESC,a.id DESC',array_merge($chunk,[$uid]));
            $rows=[];
            try{while($row=$r->fetch())$rows[(int)$row['file_id']][]=$row;}finally{$r->closeCursor();}
            foreach($rows as $fileId=>$candidates){$merged=self::merge($candidates);if($merged!==null)$result[$fileId]=$merged;}
        }
        return $result;
    }
    /** Per stage the first candidate covering the current version; null without any. */
    private static function merge(array $candidates):?array {
        $chosen=[];$current=(string)$candidates[0]['current_etag'];
        foreach($candidates as $index=>$row)foreach(self::stages($row) as $stage=>$etag)if(!isset($chosen[$stage])&&hash_equals($current,(string)$etag))$chosen[$stage]=$index;
        if(!$chosen)return null;
        $primary=$candidates[reset($chosen)];
        $out=['file_id'=>(int)$primary['file_id'],'etag'=>$current,'sha256'=>$primary['sha256'],'revision'=>$primary['revision'],'updated_at'=>0,'producer'=>$primary['user_id']];
        $wire=json_decode((string)$primary['metadata_json'],true)??[];$analysis=$wire['analysis']??[];
        if(count(array_unique($chosen))>1||array_diff_key(self::stages($primary),$chosen)){
            foreach(['descriptions'=>'vision','ocr'=>'ocr','audio'=>'audio'] as $stage=>$key){
                unset($analysis[$key],$analysis['stage_provenance'][$stage],$analysis['stage_sources'][$stage]);
                if(!isset($chosen[$stage]))continue;
                $source=json_decode((string)$candidates[$chosen[$stage]]['metadata_json'],true)['analysis']??[];
                if(isset($source[$key]))$analysis[$key]=$source[$key];
                if(isset($source['stage_provenance'][$stage]))$analysis['stage_provenance'][$stage]=$source['stage_provenance'][$stage];
                if(isset($source['stage_sources'][$stage]))$analysis['stage_sources'][$stage]=$source['stage_sources'][$stage];
            }
            $analysis['vision']??=['type'=>'unklar','description'=>'','tags'=>[],'objects'=>[],'uncertain_details'=>[]];
            $analysis['ocr']??=['text'=>''];
            $analysis['completed_stages']=array_fill_keys(array_keys($chosen),true);
            $analysis['stage_etags']=array_fill_keys(array_keys($chosen),$current);
            $wire['analysis']=$analysis;
        }
        $out['metadata_json']=json_encode($wire,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        $desc=isset($chosen['descriptions'])?$candidates[$chosen['descriptions']]:null;$ocr=isset($chosen['ocr'])?$candidates[$chosen['ocr']]:null;
        $out['description']=$desc['description']??'';$out['tags_text']=$desc['tags_text']??'';$out['objects_text']=$desc['objects_text']??'';$out['ocr_text']=$ocr['ocr_text']??'';
        foreach(array_unique($chosen) as $index)$out['updated_at']=max($out['updated_at'],(int)$candidates[$index]['updated_at']);
        return $out;
    }
    private function getStored(string $uid,int $fileId):?array {
        $result=$this->db->executeQuery('SELECT etag,sha256,revision,metadata_json,updated_at FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id=?',[$uid,$fileId]);
        try { $row=$result->fetch(); return $row ?: null; } finally { $result->closeCursor(); }
    }
    public function get(string $uid,int $fileId):?array {
        $row=$this->current($uid,[$fileId])[$fileId]??null;
        if($row!==null)return ['etag'=>$row['etag'],'metadata_json'=>$row['metadata_json'],'updated_at'=>$row['updated_at']];
        $row=$this->getStored($uid,$fileId);
        if($row!==null)unset($row['sha256'],$row['revision']);
        return $row;
    }
    public function statuses(string $uid, array $ids): array {
        if (!$ids) { return []; }
        $result=$this->db->executeQuery('SELECT file_id,etag,updated_at,metadata_json FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND file_id IN ('.implode(',',array_fill(0,count($ids),'?')).')',array_merge([$uid],$ids));
        try { $rows=$result->fetchAll(); } finally { $result->closeCursor(); }
        $indexed=[]; foreach($rows as $row) { $row['stages']=self::stages($row);unset($row['metadata_json']);$indexed[(int)$row['file_id']]=$row; }
        // The current version's results of any account replace an own outdated row.
        foreach($this->current($uid,$ids) as $id=>$row)$indexed[$id]=['file_id'=>$id,'etag'=>$row['etag'],'updated_at'=>$row['updated_at'],'stages'=>self::stages($row)];
        return $indexed;
    }
    public function search(string $uid, string $term, int $cursor, int $limit): array {
        preg_match_all('/[\p{L}\p{N}_]+/u', $term, $matches);
        $words = array_slice(array_filter($matches[0], fn($word) => mb_strlen($word) >= 3), 0, 16);
        if (!$words) { return []; }
        $provider=$this->db->getDatabaseProvider();
        $audioColumn=match($provider){
            'mysql'=>"LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(metadata_json,'$.analysis.audio.text')),''))",
            'pgsql','postgresql'=>"LOWER(COALESCE(CAST(metadata_json AS JSON)->'analysis'->'audio'->>'text',''))",
            default=>"LOWER(COALESCE(json_extract(metadata_json,'$.analysis.audio.text'),''))",
        };
        if ($provider !== 'mysql') {
            $conditions=[]; $params=[$uid,$cursor];
            foreach ($words as $word) {
                $parts=[];
                foreach (['description','ocr_text','tags_text','objects_text',$audioColumn] as $column) {
                    $parts[]="$column LIKE ? ESCAPE '!'";
                    $params[]='%'.str_replace(['!','%','_'],['!!','!%','!_'],mb_strtolower($word)).'%';
                }
                $conditions[]='('.implode(' OR ',$parts).')';
            }
            $result=$this->db->executeQuery('SELECT id,file_id,etag,description,ocr_text,metadata_json FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND id>? AND '.implode(' AND ',$conditions).' ORDER BY id LIMIT '.min(50,max(1,$limit)), $params);
            try { return $result->fetchAll(); } finally { $result->closeCursor(); }
        }
        $query = implode(' ', array_map(fn($word) => '+' . mb_strtolower($word) . '*', $words));
        $likeConditions = [];
        $params = [$uid, $cursor, $query];
        foreach ($words as $word) {
            $likeConditions[] = "$audioColumn LIKE ? ESCAPE '!'";
            $params[] = '%' . str_replace(['!','%','_'],['!!','!%','!_'],mb_strtolower($word)) . '%';
        }
        $where = '(MATCH(description,ocr_text,tags_text,objects_text) AGAINST (? IN BOOLEAN MODE) OR (' . implode(' AND ', $likeConditions) . '))';
        $result = $this->db->executeQuery('SELECT id,file_id,etag,description,ocr_text,metadata_json FROM *PREFIX*nextgallery_ai_meta WHERE user_id=? AND id>? AND ' . $where . ' ORDER BY id LIMIT ' . min(50, max(1, $limit)), $params);
        try { return $result->fetchAll(); } finally { $result->closeCursor(); }
    }
}
