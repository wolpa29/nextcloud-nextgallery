<?php
declare(strict_types=1);
namespace OCA\Nextgallery\Migration;
use OCP\IDBConnection;
use OCP\Migration\{IRepairStep,IOutput};
use OCA\Nextgallery\AI\Service\Metadata;

/**
 * AI results are stored once per file version and read by every account that can see the
 * file. Remove per-account duplicates of the same file version (copies made by 0.4.49 or by
 * earlier same-file reuse), keeping the first producer; refresh the search indexes; and let
 * the index job run outside the server's maintenance window.
 */
class StoreResultsOnce implements IRepairStep {
 public function __construct(private IDBConnection $db,private ?\OCA\Nextgallery\Service\SearchIndexChanges $changes=null) {}
 public function getName():string {return 'Store NextGallery AI results once per file';}
 public function run(IOutput $output):void {
  $this->db->executeStatement('UPDATE *PREFIX*jobs SET time_sensitive=1 WHERE class=?',[\OCA\Nextgallery\BackgroundJob\IndexJob::class]);
  foreach(['OCA\\Nextgallery\\BackgroundJob\\SameFileResultsJob','OCA\\Nextgallery\\BackgroundJob\\SameFileAccountJob'] as $class)$this->db->executeStatement('DELETE FROM *PREFIX*jobs WHERE class=?',[$class]);
  $vectors=$this->vectors();$meta=$this->metadata();
  if($vectors||$meta)$this->changes?->catalog();
  $output->info('NextGallery: removed duplicate results of '.$vectors.' vector and '.$meta.' description/OCR file entries');
 }
 /** Per file version and space keep the account that published first. */
 private function vectors():int {
  $r=$this->db->executeQuery('SELECT file_id,etag,space,user_id,MIN(updated_at) AS first FROM *PREFIX*nextgallery_ai_vectors GROUP BY file_id,etag,space,user_id');
  $groups=[];try{while($row=$r->fetch())$groups[$row['file_id'].'|'.$row['etag'].'|'.$row['space']][]=$row;}finally{$r->closeCursor();}
  $drop=[];
  foreach($groups as $rows){
   if(count($rows)<2)continue;
   usort($rows,fn($a,$b)=>((int)$a['first']<=>(int)$b['first'])?:strcmp((string)$a['user_id'],(string)$b['user_id']));
   foreach(array_slice($rows,1) as $row)$drop[$row['user_id']."\0".$row['space']][]=(int)$row['file_id'];
  }
  $files=0;
  foreach($drop as $key=>$ids){
   [$uid,$space]=explode("\0",$key,2);$files+=count($ids);
   foreach(array_chunk($ids,500) as $chunk)$this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_vectors WHERE user_id=? AND space=? AND file_id IN ('.implode(',',array_fill(0,count($chunk),'?')).')',array_merge([$uid,$space],$chunk));
  }
  return $files;
 }
 /** A later row whose every stage another row already covers for the same version is a copy. */
 private function metadata():int {
  $r=$this->db->executeQuery('SELECT file_id FROM *PREFIX*nextgallery_ai_meta GROUP BY file_id HAVING COUNT(*)>1');
  try{$ids=array_map('intval',array_column($r->fetchAll(),'file_id'));}finally{$r->closeCursor();}
  $removed=0;
  foreach(array_chunk($ids,20) as $chunk){
   $r=$this->db->executeQuery('SELECT id,user_id,file_id,etag,metadata_json,updated_at FROM *PREFIX*nextgallery_ai_meta WHERE file_id IN ('.implode(',',array_fill(0,count($chunk),'?')).') ORDER BY updated_at,id',$chunk);
   $rows=[];try{while($row=$r->fetch())$rows[(int)$row['file_id']][]=$row;}finally{$r->closeCursor();}
   foreach($rows as $candidates){
    $covered=[];
    foreach($candidates as $row){
     $stages=Metadata::stages($row);
     if($stages&&!array_diff_assoc($stages,$covered)){$this->db->executeStatement('DELETE FROM *PREFIX*nextgallery_ai_meta WHERE id=?',[(int)$row['id']]);$removed++;continue;}
     $covered+=$stages;
    }
   }
  }
  return $removed;
 }
}
