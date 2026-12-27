<?php
/** Standalone controller-independent checks. In-memory database, synthetic files only. */
declare(strict_types=1);

namespace OCP {
    interface IConfig {}
    interface IDBConnection {}
    interface ICacheFactory {}
}
namespace OCP\Security { interface ICrypto {} }
namespace OCP\Files { interface IRootFolder {} interface Folder {} }
namespace OCP\Files\Config { interface IUserMountCache {} }
namespace OCP\AppFramework\OCS { class OCSBadRequestException extends \Exception {} }

namespace {
    use OCA\Nextgallery\AI\Service\{FileAccess, Files, Inventory, Library, Metadata, ResultRelease, Settings, State};
    use OCP\AppFramework\OCS\OCSBadRequestException;

    foreach (['Settings','State','Inventory','Library','Metadata','Files','FileAccess','ResultRelease'] as $file) {
        require __DIR__.'/../lib/AI/Service/'.$file.'.php';
    }

    $checks=0;
    function verify(bool $ok, string $message):void {
        global $checks;
        $checks++;
        if (!$ok) throw new RuntimeException($message);
    }
    function reject(callable $action,string $message):void {
        try {$action();} catch (OCSBadRequestException) {verify(true,$message);return;}
        throw new RuntimeException($message);
    }

    class Database implements \OCP\IDBConnection {
        public PDO $db;
        public function __construct() {
            $this->db=new PDO('sqlite::memory:');
            $this->db->exec("CREATE TABLE filecache(fileid INTEGER PRIMARY KEY,storage,path,etag,size,mimetype);
                CREATE TABLE mimetypes(id,mimetype);
                INSERT INTO mimetypes VALUES(1,'image/jpeg'),(2,'video/mp4');
                INSERT INTO filecache VALUES
                    (1,1,'files/2025/Clips/movie.mp4','a',100,2),
                    (2,1,'files/2025/Photos/new.jpg','b',100,1),
                    (3,1,'files/2025/Elsewhere/other.jpg','c',100,1),
                    (4,1,'files/2025/Photos/private/hidden.jpg','d',100,1),
                    (5,1,'files/2025/Photos/changed.jpg','e',100,1);
                CREATE TABLE nextgallery_ai_meta(file_id INTEGER,user_id,etag,updated_at,metadata_json);
                CREATE TABLE nextgallery_ai_vectors(file_id INTEGER,user_id);
                INSERT INTO nextgallery_ai_vectors VALUES(2,'owner'),(2,'owner'),(2,'viewer'),(3,'viewer');
                CREATE TABLE nextgallery_ai_release(file_id INTEGER,stage,user_id,created_at,UNIQUE(file_id,stage,user_id));");
        }
        public function executeQuery(string $sql,array $args=[]):object {
            $stmt=$this->db->prepare(str_replace('*PREFIX*','',$sql));
            foreach ($args as $i=>$arg) $stmt->bindValue($i+1,$arg,is_int($arg)?PDO::PARAM_INT:PDO::PARAM_STR);
            $stmt->execute();
            return new class($stmt) {
                public function __construct(private PDOStatement $stmt) {}
                public function fetch():mixed {return $this->stmt->fetch(PDO::FETCH_ASSOC);}
                public function fetchAll():array {return $this->stmt->fetchAll(PDO::FETCH_ASSOC);}
                public function fetchOne():mixed {return $this->stmt->fetchColumn();}
                public function closeCursor():void {$this->stmt->closeCursor();}
            };
        }
        public function insertIgnoreConflict(string $table,array $values):int {
            $q=$this->db->prepare("INSERT OR IGNORE INTO $table VALUES (?,?,?,?)");
            $q->execute(array_values($values));
            return $q->rowCount();
        }
    }

    $dir=sys_get_temp_dir().'/nextgallery-check-'.bin2hex(random_bytes(6));
    mkdir($dir,0700);
    try {
        $config=new class($dir) implements \OCP\IConfig {
            public function __construct(private string $dir){}
            public function getSystemValueString(string $key):string {return $this->dir;}
            public function getAppValue($app,$key,$fallback):string {
                if($key!=='ai_settings')return $fallback;
                return json_encode(['user_id'=>'viewer','folders'=>['/2025/Clips','/2025/Photos'],
                    'exclude_folders'=>['/2025/Photos/private'],
                    'folder_stages'=>['/2025/Clips'=>['audio'],'/2025/Photos'=>['ocr']]]);
            }
        };
        $settings=new Settings($config,new class implements \OCP\Security\ICrypto {});
        $draft=$settings->defaults();$draft['timezone']='Etc/UTC';
        verify($settings->save($draft,null,false)['timezone']==='Etc/UTC','Saved timezone alias blocked settings');
        foreach (['timezone'=>[], 'schedule_time'=>[], 'vision'=>['url'=>[]], 'ocr'=>['url'=>"http://broken host"]] as $key=>$bad) {
            $draft=$settings->defaults();
            $draft[$key]=$bad;
            reject(fn()=>$settings->save($draft,null,false),'Invalid '.$key.' did not produce a validation error');
        }
        $state=new State($config);
        $state->atomic('pipelines.json',['version'=>3]);
        $state->atomic('service-descriptions.json',['heartbeat_at'=>time()]);
        $state->atomic('status-embeddings.json',['embedding_setup_supported'=>true,'embedding_remove_supported'=>true,'embedding_models'=>['lite'=>['installed'=>true]]]);
        reject(fn()=>$state->requestEmbeddingInstall(),'Offline embedding installation used another worker heartbeat');
        reject(fn()=>$state->requestEmbeddingRemove('lite'),'Offline embedding removal used another worker heartbeat');
        verify(is_file($state->directory().'/status-audio.json'),'Pipeline migration did not complete before install request');
        $lane=$state->forPipeline('audio');
        $request=$lane->requestReset('audio');
        $lane->cancelReset('obsolete','Ordner fehlt');
        verify($lane->control()['reset_requested'],'Old failure cancelled a newer request');
        $lane->cancelReset($request['reset_request_id'],'Ordner fehlt');
        verify(!$lane->control()['reset_requested']&&$lane->control()['pause_reason']==='Ordner fehlt','Broken selection stayed locked after reset failure');

        $root=new class implements \OCP\Files\IRootFolder,\OCP\Files\Folder {
            private string $path='files';
            public function getUserFolder($uid):self {return $this;}
            public function get($path):self {$f=clone $this;$f->path.='/'.$path;return $f;}
            public function getInternalPath():string {return $this->path;}
            public function isReadable():bool {return true;}
            public function getStorage():self {return $this;}
            public function getCache():self {return $this;}
            public function getNumericStorageId():int {return 1;}
        };
        $db=new Database();
        $insert=$db->db->prepare('INSERT INTO nextgallery_ai_meta VALUES(?,?,?,?,?)');
        $put=fn($id,$uid,$etag,$stamp,$data)=>$insert->execute([$id,$uid,$etag,$stamp,json_encode(['analysis'=>$data])]);
        $put(1,'owner','a',50,['audio'=>['text'=>'Synthetic transcript']]);
        $put(2,'owner','b',60,['vision'=>['description'=>'Shared'], 'ocr'=>['text'=>'Sign']]);
        $put(2,'viewer','old',10,['ocr'=>['text'=>'Previous']]);
        $put(3,'viewer','c',20,['vision'=>['description'=>'Outside current selection']]);
        $put(4,'owner','d',30,['vision'=>['description'=>'Excluded']]);
        $put(5,'viewer','previous',40,['ocr'=>['text'=>'Changed']]);
        $put(5,'owner','previous',40,['vision'=>['description'=>'Outdated shared data']]);

        $metadata=new Metadata($db);
        $inventory=new Inventory($root,$db,$settings,new Files($root),$metadata);
        $versions=$inventory->selectedVersions();
        verify($versions===[1=>'a',2=>'b',5=>'e'],'Nested selection or exclusion failed');
        verify($inventory->folderFileIds('2025')===[1,2,5],'Parent reset included unselected siblings');
        reject(fn()=>$inventory->folderFileIds('2025/Photos/private'),'Reset included an excluded subtree');
        $ocr=$inventory->page(0,'ocr')['items'];
        verify(array_column($ocr,'analyzed_etag','file_id')===[2=>'b',5=>'previous'],'Shared current and stale own results mixed');
        $library=new Library($inventory,$settings,$state);
        verify($library->browse()['folders'][0]['path']==='2025','Numeric year folder lost');
        verify(count($library->browse('2025')['folders'])===2,'Year subfolders lost');
        $clip=$library->browse('2025/Clips')['files'][0];
        verify($clip['has_metadata']&&$clip['has_audio']&&$clip['audio_status']==='done','Audio-only detail inaccessible');
        verify($library->browse('','analyzed')['matched']===0,'Description filter disagrees with deselected pipeline counter');
        $files=array_column($library->browse('2025/Photos')['files'],null,'file_id');
        verify($files[2]['updated_at']===60&&$files[2]['ocr_status']==='done','Shared status lacks current timestamp');
        verify(!$files[5]['has_description']&&$files[5]['ocr_status']==='changed','Stale shared result exposed');

        $mounts=new class implements \OCP\Files\Config\IUserMountCache {
            public function getMountsForStorageId($storage):array {throw new RuntimeException('Mount cache unavailable');}
        };
        $release=new ResultRelease($db,new FileAccess($db,$mounts),$metadata);
        $counts=$release->counts('viewer',$versions);
        verify($counts['own']===['metadata'=>3,'descriptions'=>1,'ocr'=>2,'audio'=>0],'Producer counts changed');
        verify($counts['available']===['files'=>3,'descriptions'=>1,'ocr'=>1,'audio'=>1],'Stale or unrelated analysis counted as ready');
        verify($counts['reset_counts']===['metadata'=>4,'descriptions'=>3,'ocr'=>2,'audio'=>1,'embeddings'=>2],'Reset count lost shared or earlier files, or counted duplicates');
        verify($release->release('viewer',[2],['embeddings'])===['deleted'=>0,'kept'=>1],'Incomplete reader list allowed deletion');
        $release->settle();
        verify($release->waiting('viewer')===1,'Pending shared reset lost while reader lookup unavailable');
        echo "$checks processing audit assertions passed\n";
    } finally {
        foreach(glob($dir.'/.nextgallery_ai/*')?:[] as $file)unlink($file);
        if(is_dir($dir.'/.nextgallery_ai'))rmdir($dir.'/.nextgallery_ai');
        rmdir($dir);
    }
}
