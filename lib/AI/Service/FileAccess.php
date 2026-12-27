<?php
declare(strict_types=1);
namespace OCA\Nextgallery\AI\Service;
use OCP\IDBConnection;
use OCP\Files\Config\IUserMountCache;

/**
 * Which accounts can open a file, and where it is in their Files, from Nextcloud's mount
 * cache (the same source Files uses to resolve a file ID for an account): home storages,
 * shares, group folders and external storages. Bulk-friendly: one mount lookup per storage.
 */
class FileAccess {
 public function __construct(private IDBConnection $db,private IUserMountCache $mounts){}

 /** @return array<int,array{storage:int,path:string,etag:string}> */
 private function locations(array $fileIds):array {
  $ids=array_values(array_unique(array_filter(array_map('intval',$fileIds),fn($id)=>$id>0)));$result=[];
  foreach(array_chunk($ids,500) as $chunk){
   $r=$this->db->executeQuery('SELECT fileid,storage,path,etag FROM *PREFIX*filecache WHERE fileid IN ('.implode(',',array_fill(0,count($chunk),'?')).')',$chunk);
   try{while($row=$r->fetch())$result[(int)$row['fileid']]=['storage'=>(int)$row['storage'],'path'=>(string)$row['path'],'etag'=>(string)$row['etag']];}finally{$r->closeCursor();}
  }
  return $result;
 }

 /**
  * Per file, every account that can open it, with its path relative to that account's Files
  * ('/Familienfotos/a.jpg') and the current ETag.
  * A failed lookup leaves the set of readers incomplete. Deletion must then wait.
  * @return array<int,array{etag:string,paths:array<string,string>,incomplete?:bool}>
  */
 public function readers(array $fileIds):array {
  $locations=$this->locations($fileIds);$byStorage=[];$result=[];
  foreach($locations as $id=>$location){$byStorage[$location['storage']][$id]=$location['path'];$result[$id]=['etag'=>$location['etag'],'paths'=>[]];}
  foreach($byStorage as $storage=>$files){
   try{$mounts=$this->mounts->getMountsForStorageId($storage);}catch(\Throwable){
    foreach($files as $id=>$path)$result[$id]['incomplete']=true;
    continue;
   }
   foreach($mounts as $mount){
    try{$uid=$mount->getUser()->getUID();}catch(\Throwable){
     foreach($files as $id=>$path)$result[$id]['incomplete']=true;
     continue;
    }
    $root=trim($mount->getRootInternalPath(),'/');$prefix=$root===''?'':$root.'/';
    // Mount points look like /uid/ (home) or /uid/files/Familienfotos/; others are not in Files.
    $home='/'.$uid.'/files';$point=rtrim($mount->getMountPoint(),'/');$isHome=$point==='/'.$uid;
    if(!$isHome&&$point!==$home&&!str_starts_with($point,$home.'/'))continue;
    $base=$isHome?'':substr($point,strlen($home));
    foreach($files as $id=>$path){
     if($root!==''&&$path!==$root&&!str_starts_with($path,$prefix))continue;
     $relative=$root===''?$path:substr($path,strlen($root));
     if($isHome){
      // A home storage also holds trash and versions: only its files/ tree is in Files.
      $inner=ltrim($relative,'/');if(!str_starts_with($inner,'files/'))continue;$userPath='/'.substr($inner,6);
     }else $userPath=rtrim($base,'/').'/'.ltrim($relative,'/');
     $current=$result[$id]['paths'][$uid]??null;
     if($current===null||strlen($userPath)<strlen($current))$result[$id]['paths'][$uid]=$userPath;
    }
   }
  }
  return $result;
 }

 /** Paths of the files this account can open (others are omitted). @return array<int,string> */
 public function paths(string $uid,array $fileIds):array {
  $result=[];foreach($this->readers($fileIds) as $id=>$entry)if(isset($entry['paths'][$uid]))$result[$id]=$entry['paths'][$uid];
  return $result;
 }
}
