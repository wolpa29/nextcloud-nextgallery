<?php
declare(strict_types=1);
namespace OCA\Nextgallery\AI\Service;
use OCP\IDBConnection;

/**
 * Results belong to the file version, not to the account that produced them. An account's
 * reset deletes a result right away only where no other account can open the file; for a
 * shared file it records the account's request, and the result is deleted once every account
 * that can open the file asked for it. Until then it stays usable for everyone.
 */
class ResultRelease {
 public const STAGES=['descriptions','ocr','audio','embeddings'];
 public function __construct(private IDBConnection $db,private FileAccess $access,private Metadata $metadata,private ?\OCA\Nextgallery\Service\SearchIndexChanges $searchChanges=null){}

 /** @return list<string> */
 public static function stages(string $kind):array {
  if($kind==='all')return self::STAGES;
  return in_array($kind,self::STAGES,true)?[$kind]:[];
 }

 /** Files whose results this account would reset: its selection plus results it produced. */
 public function accountFiles(string $uid,array $selection):array {
  $ids=array_map('intval',$selection);
  foreach(['nextgallery_ai_meta','nextgallery_ai_vectors'] as $table){
   $r=$this->db->executeQuery('SELECT DISTINCT file_id FROM *PREFIX*'.$table.' WHERE user_id=?',[$uid]);
   try{while($row=$r->fetch())$ids[]=(int)$row['file_id'];}finally{$r->closeCursor();}
  }
  return array_values(array_unique($ids));
 }

 /**
  * A reset covers the selection plus files this account processed earlier. Count
  * each file once per stage even when multiple producers stored a result. Read the
  * metadata once for the reset, the producer totals and the current selection.
  * @param array<int,string> $versions selected file IDs mapped to current ETags
  */
 public function counts(string $uid,array $versions):array {
  $reset=['metadata'=>0,'descriptions'=>0,'ocr'=>0,'audio'=>0,'embeddings'=>0];
  $own=['metadata'=>0,'descriptions'=>0,'ocr'=>0,'audio'=>0];
  $available=['files'=>count($versions),'descriptions'=>0,'ocr'=>0,'audio'=>0];
  foreach(array_chunk($this->accountFiles($uid,array_keys($versions)),500) as $chunk){
   $seen=[];$ready=[];
   foreach($this->metadata->stageRows($chunk) as $row){
    $id=$row['file_id'];
    if($row['user_id']===$uid)$own['metadata']++;
    foreach($row['stages'] as $stage=>$etag){
     if($row['user_id']===$uid)$own[$stage]++;
     if(!isset($seen[$id][$stage])){$seen[$id][$stage]=true;$reset[$stage]++;}
     if(isset($versions[$id])&&$versions[$id]===$etag&&!isset($ready[$id][$stage])){
      $ready[$id][$stage]=true;$available[$stage]++;
     }
    }
   }
   $reset['metadata']+=count($seen);
   $r=$this->db->executeQuery('SELECT COUNT(DISTINCT file_id) FROM *PREFIX*nextgallery_ai_vectors WHERE file_id IN ('.implode(',',array_fill(0,count($chunk),'?')).')',$chunk);
   try{$reset['embeddings']+=(int)$r->fetchOne();}finally{$r->closeCursor();}
  }
  return ['own'=>$own,'available'=>$available,'reset_counts'=>$reset];
 }

 /** @return array{deleted:int,kept:int} counted per file and stage */
 public function release(string $uid,array $fileIds,array $stages):array {
  $fileIds=array_values(array_unique(array_filter(array_map('intval',$fileIds),fn($id)=>$id>0)));
  $stages=array_values(array_intersect(self::STAGES,$stages));
  $result=['deleted'=>0,'kept'=>0];if(!$fileIds||!$stages)return $result;
  foreach(array_chunk($fileIds,500) as $chunk){
   $present=$this->present($chunk);
   $readers=$this->access->readers(array_keys(array_filter($present)));
   foreach($stages as $stage){
    $with=array_keys(array_filter($present,fn($stages)=>isset($stages[$stage])));if(!$with)continue;
    $requested=$this->requests($with,$stage);$delete=[];
    foreach($with as $id){
     $others=array_diff(array_keys($readers[$id]['paths']??[]),[$uid]);
     $asked=array_merge($requested[$id]??[],[$uid]);
     if(empty($readers[$id]['incomplete'])&&!array_diff($others,$asked))$delete[]=$id;
     else{$this->request($id,$stage,$uid);$result['kept']++;}
    }
    $this->delete($delete,$stage);$result['deleted']+=count($delete);
   }
  }
  return $result;
 }

 /** A deleted account's results stay for files others can open; its requests are dropped. */
 public function forgetAccount(string $uid):void {
  $this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_release WHERE user_id=?',[$uid]);
  $own=$this->accountFiles($uid,[]);
  foreach(array_chunk($own,500) as $chunk){
   $readers=$this->access->readers($chunk);$orphans=[];
   foreach($chunk as $id)if(empty($readers[$id]['incomplete'])&&!array_diff(array_keys($readers[$id]['paths']??[]),[$uid]))$orphans[]=$id;
   if(!$orphans)continue;
   foreach(self::STAGES as $stage)$this->delete($orphans,$stage,$uid);
  }
  // Remaining rows keep serving the other accounts; settle requests that are now complete.
  $this->settle();
 }

 /** After an account left: delete results whose remaining readers all asked for it. */
 public function settle():void {
  $r=$this->db->executeQuery('SELECT DISTINCT file_id,stage FROM *PREFIX*nextgallery_ai_release');
  $pending=[];try{while($row=$r->fetch())$pending[(string)$row['stage']][]=(int)$row['file_id'];}finally{$r->closeCursor();}
  foreach($pending as $stage=>$ids)foreach(array_chunk($ids,500) as $chunk){
   if(!in_array($stage,self::STAGES,true))continue;
   $readers=$this->access->readers($chunk);$requested=$this->requests($chunk,$stage);$delete=[];
   foreach($chunk as $id)if(empty($readers[$id]['incomplete'])&&!array_diff(array_keys($readers[$id]['paths']??[]),$requested[$id]??[]))$delete[]=$id;
   $this->delete($delete,$stage);
  }
 }

 /** A new result of a file clears requests for its earlier one. */
 public function published(int $fileId,string $stage):void {
  $this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_release WHERE file_id=? AND stage=?',[$fileId,$stage]);
 }

 /** Number of this account's requests still waiting for other accounts. */
 public function waiting(string $uid):int {
  $r=$this->db->executeQuery('SELECT COUNT(*) FROM *PREFIX*nextgallery_ai_release WHERE user_id=?',[$uid]);
  try{return (int)$r->fetchOne();}finally{$r->closeCursor();}
 }

 /** @return array<int,array<string,true>> stages with any stored result, per file */
 private function present(array $ids):array {
  $result=array_fill_keys($ids,[]);$marks=implode(',',array_fill(0,count($ids),'?'));
  foreach($this->metadata->stageRows($ids) as $row)foreach($row['stages'] as $stage=>$etag)$result[$row['file_id']][$stage]=true;
  $r=$this->db->executeQuery('SELECT DISTINCT file_id FROM *PREFIX*nextgallery_ai_vectors WHERE file_id IN ('.$marks.')',$ids);
  try{while($row=$r->fetch())$result[(int)$row['file_id']]['embeddings']=true;}finally{$r->closeCursor();}
  return $result;
 }
 /** @return array<int,list<string>> */
 private function requests(array $ids,string $stage):array {
  $result=[];
  foreach(array_chunk($ids,500) as $chunk){
   $r=$this->db->executeQuery('SELECT file_id,user_id FROM *PREFIX*nextgallery_ai_release WHERE stage=? AND file_id IN ('.implode(',',array_fill(0,count($chunk),'?')).')',array_merge([$stage],$chunk));
   try{while($row=$r->fetch())$result[(int)$row['file_id']][]=(string)$row['user_id'];}finally{$r->closeCursor();}
  }
  return $result;
 }
 private function request(int $id,string $stage,string $uid):void {
  $this->db->insertIgnoreConflict('nextgallery_ai_release',['file_id'=>$id,'stage'=>$stage,'user_id'=>$uid,'created_at'=>time()]);
 }
 /** Delete a stage of these files for every producer (or only $producer), and its requests. */
 private function delete(array $ids,string $stage,?string $producer=null):void {
  if(!$ids)return;
  foreach(array_chunk($ids,500) as $chunk){
   $marks=implode(',',array_fill(0,count($chunk),'?'));
   if($stage==='embeddings'){
    $this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_vectors WHERE file_id IN ('.$marks.')'.($producer!==null?' AND user_id=?':''),$producer!==null?array_merge($chunk,[$producer]):$chunk);
   }else{
    $producers=[];$r=$this->db->executeQuery('SELECT DISTINCT user_id FROM *PREFIX*nextgallery_ai_meta WHERE file_id IN ('.$marks.')',$chunk);
    try{while($row=$r->fetch())$producers[]=(string)$row['user_id'];}finally{$r->closeCursor();}
    foreach($producers as $owner)if($producer===null||$owner===$producer)$this->metadata->resetFiles($owner,$chunk,$stage);
   }
   if($producer===null)$this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_release WHERE stage=? AND file_id IN ('.$marks.')',array_merge([$stage],$chunk));
  }
  $this->searchChanges?->catalog();
 }
}
