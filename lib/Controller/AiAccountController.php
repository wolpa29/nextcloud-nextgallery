<?php
declare(strict_types=1);
namespace OCA\Nextgallery\Controller;
use OCP\{IRequest,IUserSession};
use OCP\Files\{IRootFolder,Folder};
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCA\Nextgallery\AI\Service\{Settings,State,Library,Metadata,Embeddings,Files};

/** Account identity always comes from the authenticated session, never a form. */
class AiAccountController extends Controller {
    public function __construct(IRequest $request,private IUserSession $session,private Settings $settings,private State $state,private Library $library,private Metadata $metadata,private Embeddings $embeddings,private Files $files,private IRootFolder $root,private ?\OCA\Nextgallery\Service\SearchIndex $searchIndex=null,private ?\OCA\Nextgallery\AI\Service\Faces $faces=null){parent::__construct('nextgallery',$request);}
    private function uid():string { $user=$this->session->getUser();if(!$user)throw new \OCP\AppFramework\OCS\OCSException('Anmeldung erforderlich',401);return $user->getUID(); }
    private function account():State {$state=$this->state->forUser($this->uid());$state->registerAccount();return $state;}
    #[NoAdminRequired]
    public function config():DataResponse {
        $uid=$this->uid();$config=$this->settings->forUser($uid)->get();$own=$this->account();
        $lane=$own->forPipeline('embeddings')->status();$rebuild=$lane['embedding_rebuild']??[];
        $space=$rebuild['target_space']??$rebuild['approved_space']??$lane['embedding_space']??$lane['last_run']['embedding']['space']??null;
        if(!is_string($space)||!preg_match('/^[a-f0-9]{64}$/D',$space))$space=null;
        if(!empty($rebuild['required'])&&!isset($rebuild['target_space']))$space='';
        $embeddingTotal=$this->embeddings->count($uid);
        try{$summary=$this->resultCounts($config,$space);}catch(\Throwable){$summary=null;}
        $counts=$summary['own']??$this->metadata->counts($uid);
        return new DataResponse(['user_id'=>$uid,'folders'=>$config['folders'],'exclude_folders'=>$config['exclude_folders'],'folder_stages'=>$config['folder_stages'],'faces_filters'=>$config['faces_filters'],
            'analysis_enabled'=>$config['analysis_enabled'],'ocr_enabled'=>$config['ocr_enabled'],'embedding_enabled'=>$config['embedding']['enabled'],'faces_enabled'=>$config['faces']['enabled'],'faces_count'=>$this->faces?->count($uid)??0,'audio_enabled'=>(bool)($config['audio']['enabled']??false),
            'search_index'=>$this->searchIndex?->status($uid),
            'metadata_count'=>$counts['metadata'],'description_count'=>$counts['descriptions'],'ocr_count'=>$counts['ocr'],'audio_count'=>$counts['audio']??0,'embedding_count'=>$embeddingTotal,
            'embedding_current_count'=>$space!==null?$this->embeddings->count($uid,$space):null,
            'available'=>$summary['available']??null,'reset_counts'=>$summary['reset_counts']??null,
            'schedule'=>['enabled'=>$config['enabled'],'time'=>$config['schedule_time'],'timezone'=>$config['timezone']]]);
    }
    /**
     * The overview polls every five seconds. Cache only the counts of this selection.
     * Never use a cached count to validate a destructive request.
     */
    private function resultCounts(array $config,?string $space,bool $fresh=false):array {
        $uid=$config['user_id'];
        $key=hash('sha256',json_encode([$uid,$config['folders'],$config['exclude_folders'],$space],JSON_THROW_ON_ERROR));
        $cache=null;
        try{
            $cache=\OCP\Server::get(\OCP\ICacheFactory::class)->createLocal('nextgallery-available');
            if(!$fresh&&is_array($hit=$cache->get($key)))return $hit;
        }catch(\Throwable){}
        $versions=\OCP\Server::get(\OCA\Nextgallery\AI\Service\Inventory::class)->forUser($uid)->selectedVersions();
        $value=\OCP\Server::get(\OCA\Nextgallery\AI\Service\ResultRelease::class)->counts($uid,$versions);
        if($fresh)return $value;
        $value['available']['embeddings']=count($this->embeddings->processingStatuses($uid,array_keys($versions),$space));
        try{$cache?->set($key,$value,15);}catch(\Throwable){}
        return $value;
    }
    /** Only personal selection and schedule are writable; model options remain admin-only. */
    #[NoAdminRequired]
    public function saveConfig(array $config):DataResponse {
        $state=$this->account();$state->initializePipelines();$lock=fopen($state->directory().'/control.lock','c');
        if(!$lock||!flock($lock,LOCK_EX))throw new \RuntimeException('Verarbeitungseinstellungen konnten nicht gesperrt werden');
        $blocked=[];
        try{
            // Only a pipeline that is running or queued keeps its selection; the others stay editable.
            $busy=array_values(array_filter(State::PIPELINES,function(string $lane)use($state){$laneStatus=$state->forPipeline($lane)->status();return $laneStatus['state']==='running'||!empty($laneStatus['control']['requested'])||!empty($laneStatus['control']['reset_requested']);}));
            $uid=$this->uid();$home=$this->root->getUserFolder($uid);$current=$this->settings->forUser($uid)->get();
            $this->settings->saveAccount($uid,$config,function(array $candidate)use($home,$busy,$current,&$blocked){
                foreach($busy as $lane)if(Settings::laneSelection($current,$lane)!==Settings::laneSelection($candidate,$lane))$blocked[]=$lane;
                if($blocked)throw new \OCP\AppFramework\OCS\OCSBadRequestException('busy');
                foreach(array_merge($candidate['folders'],$candidate['exclude_folders']) as $path){$folder=$path==='/'?$home:$home->get(ltrim($path,'/'));if(!$folder instanceof Folder||!$folder->isReadable())throw new \OCP\AppFramework\OCS\OCSBadRequestException('Ein Ordner fehlt oder ist nicht lesbar.');}
            });
            $this->library->forUser($uid)->invalidate();
            return $this->config();
        }catch(\OCP\AppFramework\OCS\OCSBadRequestException|\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException $e){
            if($blocked)return new DataResponse(['error'=>'Diese Änderung betrifft eine laufende Verarbeitung. Bitte zuerst pausieren und das Ende der aktuellen Datei abwarten.','busy'=>$blocked],409);
            return new DataResponse(['error'=>'Ordnerauswahl oder Zeitplan ungültig. Bitte die Eingaben prüfen.'],400);
        }
        finally{flock($lock,LOCK_UN);fclose($lock);}
    }
    #[NoAdminRequired]
    public function folders(string $path='/'):DataResponse {
        if(strlen($path)>2000||str_contains($path,"\0")||str_contains($path,'\\')||preg_match('~(^|/)(\.|\.\.)(/|$)~',$path))return new DataResponse(['error'=>'Ungültiger Ordnerpfad'],400);
        try{
            $home=$this->root->getUserFolder($this->uid());$folder=trim($path,'/')===''?$home:$home->get(trim($path,'/'));
            if(!$folder instanceof Folder||!$folder->isReadable())return new DataResponse(['error'=>'Ordner nicht verfügbar'],404);
            $rows=[];foreach($folder->getDirectoryListing() as $child)if($child instanceof Folder&&$child->isReadable())$rows[]=['name'=>$child->getName(),'path'=>'/'.trim($home->getRelativePath($child->getPath()),'/')];
            usort($rows,fn($a,$b)=>strnatcasecmp($a['name'],$b['name']));return new DataResponse(['path'=>'/'.trim($path,'/'),'folders'=>$rows]);
        }catch(\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException $e){return new DataResponse(['error'=>'Ordner nicht verfügbar'],404);}
    }
    #[NoAdminRequired]
    public function status():DataResponse {
        $own=$this->account();$own->initializePipelines();$status=$own->status();
        $clean=function(array $value):array {
            foreach(['active_user_id','embedding_models','embedding_install_requested','embedding_install_profile','embedding_remove','embedding_setup_supported','embedding_setup_profiles','embedding_remove_supported','embedding_service'] as $key)unset($value[$key]);
            if(isset($value['embedding_rebuild']))$value['embedding_rebuild']=array_intersect_key($value['embedding_rebuild'],array_flip(['required','request_id','file_count','old_dimensions','new_dimensions']));
            return $value;
        };
        $status=$clean($status);foreach($status['pipelines']??[] as $kind=>$lane)$status['pipelines'][$kind]=$clean($lane);
        $status['server_time']=microtime(true);
        return new DataResponse($status);
    }
    #[NoAdminRequired]
    public function library(string $path='',string $filter='all',string $query='',int $offset=0,string $embedding_filter='all',string $ocr_filter='all',string $faces_filter='all',string $audio_filter='all'):DataResponse {
        try{return new DataResponse($this->library->forUser($this->uid())->browse($path,$filter,$query,$offset,$embedding_filter,$ocr_filter,$faces_filter,$audio_filter));
        }catch(\OCP\AppFramework\OCS\OCSBadRequestException $e){return new DataResponse(['error'=>$e->getMessage()],400);}
    }
    #[NoAdminRequired]
    public function inventory():DataResponse {
        try{return new DataResponse($this->library->forUser($this->uid())->counts());
        }catch(\OCP\AppFramework\OCS\OCSBadRequestException $e){return new DataResponse(['error'=>$e->getMessage()],400);}
    }
    #[NoAdminRequired]
    public function logs(string $date,int $cursor=0,string $level='all',string $kind='all'):DataResponse {
        try{return new DataResponse($this->account()->logs($date,$cursor,$level,$kind));}
        catch(\OCP\AppFramework\OCS\OCSBadRequestException $e){return new DataResponse(['error'=>$e->getMessage()],400);}
    }
    #[NoAdminRequired]
    public function control(string $action,string $kind='both',string $embedding_rebuild_id=''):DataResponse {
        if(!in_array($action,['start','pause','resume','retry'],true))return new DataResponse(['error'=>'Unbekannte Aktion'],400);
        $config=$this->settings->forUser($this->uid())->get();
        if(in_array($action,['start','resume','retry'],true)&&(($kind==='descriptions'&&!$config['analysis_enabled'])||($kind==='ocr'&&!$config['ocr_enabled'])||($kind==='embeddings'&&!$config['embedding']['enabled'])||($kind==='faces'&&!$config['faces']['enabled'])||($kind==='audio'&&!($config['audio']['enabled']??false))||($kind==='both'&&(!$config['analysis_enabled']||!$config['ocr_enabled']||!$config['embedding']['enabled']))))return new DataResponse(['error'=>'Diese Verarbeitung ist vom Administrator noch nicht eingerichtet.'],409);
        if($kind==='faces'&&in_array($action,['start','resume','retry'],true)){$setup=$this->account()->forPipeline('faces')->status()['faces_setup']??[];if(empty($setup['installed']))return new DataResponse(['error'=>'Bitte zuerst die Personenerkennung in den Server-Einstellungen installieren.'],409);}
        try{return new DataResponse($this->account()->setControl($action,true,$embedding_rebuild_id,$kind));}
        catch(\OCP\AppFramework\OCS\OCSBadRequestException $e){return new DataResponse(['error'=>$e->getMessage()],409);}
    }
    #[NoAdminRequired]
    public function delete(string $kind,string $confirmation,int $expected_count=-1,string $folder='',int $file_id=0):DataResponse {
        if($confirmation!==$kind||!in_array($kind,['descriptions','ocr','embeddings','faces','audio','all'],true))return new DataResponse(['error'=>'Bestätigung fehlt'],400);
        $state=$this->account();
        if($folder!==''||$file_id>0){
            $state->initializePipelines();$lanes=$kind==='all'?State::PIPELINES:[$kind];
            foreach($lanes as $lane){
                $laneStatus=$state->forPipeline($lane)->status();
                if(!empty($laneStatus['control']['requested'])||!empty($laneStatus['control']['reset_requested'])||$laneStatus['state']==='running')return new DataResponse(['error'=>'Bitte zuerst pausieren und das Ende der aktuellen Datei abwarten.'],409);
            }
            $uid=$this->uid();$userLibrary=$this->library->forUser($uid);
            try{
                $fileIds=$file_id>0?[$this->files->byId($uid,$file_id)->getId()]:$userLibrary->folderFileIds($folder);
            }catch(\OCP\AppFramework\OCS\OCSBadRequestException|\OCP\AppFramework\OCS\OCSNotFoundException $e){
                return new DataResponse(['error'=>$e->getMessage()],400);
            }
            $deleted=0;$kept=0;
            // Results belong to the file: shared files keep them until every account with access asked.
            $stages=\OCA\Nextgallery\AI\Service\ResultRelease::stages($kind);
            if($stages){
                $lock=fopen($state->directory().'/publication.lock','c');if(!$lock||!flock($lock,LOCK_EX))throw new \RuntimeException('Publication gate unavailable');
                try{$released=\OCP\Server::get(\OCA\Nextgallery\AI\Service\ResultRelease::class)->release($uid,$fileIds,$stages);$deleted+=$released['deleted'];$kept+=$released['kept'];}finally{flock($lock,LOCK_UN);fclose($lock);}
            }
            if(in_array($kind,['all','faces'],true))$deleted+=$this->faces?->resetFiles($uid,$fileIds)??0;
            $state->forgetFiles($fileIds,$kind);$userLibrary->invalidate();
            return new DataResponse(['requested'=>true,'scoped'=>true,'deleted'=>$deleted,'kept'=>$kept]);
        }
        if($kind!=='all')$state=$state->forPipeline($kind);$status=$state->status();
        if(!$status['online']||!empty($status['control']['requested'])||!empty($status['control']['reset_requested'])||$status['state']==='running')return new DataResponse(['error'=>'Bitte zuerst pausieren und das Ende der aktuellen Datei abwarten.'],409);
        $uid=$this->uid();
        if($kind==='faces')$count=$this->faces?->count($uid)??0;
        else{
            try{$counts=$this->resultCounts($this->settings->forUser($uid)->get(),null,true)['reset_counts'];}
            catch(\Throwable){return new DataResponse(['error'=>'Die betroffenen Dateien konnten nicht ermittelt werden. Bitte die Ordnerauswahl prüfen.'],409);}
            $count=$kind==='all'?$counts['metadata']+$counts['embeddings']+($this->faces?->count($uid)??0):$counts[$kind];
        }
        if($expected_count!==$count){
            $this->library->forUser($uid)->invalidate();
            return new DataResponse(['error'=>'Die Anzahl hat sich geändert. Bitte die Bestätigung erneut öffnen.'],409);
        }
        try{$state->requestReset($kind);$this->library->forUser($uid)->invalidate();return new DataResponse(['requested'=>true]);}
        catch(\OCP\AppFramework\OCS\OCSBadRequestException $e){return new DataResponse(['error'=>$e->getMessage()],409);}
    }
    #[NoAdminRequired]
    public function result(int $file_id):DataResponse {
        try{$file=$this->files->byId($this->uid(),$file_id);}catch(\OCP\AppFramework\OCS\OCSNotFoundException|\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException){return new DataResponse(['available'=>false],404);}
        $row=$this->metadata->get($this->uid(),$file_id);return new DataResponse($row?['available'=>true,'stale'=>!hash_equals($row['etag'],$file->getEtag()),'metadata'=>json_decode($row['metadata_json'],true)]:['available'=>false]);
    }
}
