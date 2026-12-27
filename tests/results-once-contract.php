<?php
/** AI results stored once per file version and used by every account that can read the file; isolated synthetic instance only. */
declare(strict_types=1);
require '/var/www/html/lib/base.php';
set_exception_handler(function(\Throwable $e):void {fwrite(STDERR,get_class($e).': '.$e->getMessage()."\n".$e->getTraceAsString()."\n");exit(1);});
use OCP\Server;
use OCA\Nextgallery\AI\Service\{Settings,Inventory,Metadata,Embeddings};
use OCA\Nextgallery\Service\{SearchIndex,NativeSearch};
if(!is_file('/test-output/ISOLATED_SYNTHETIC_TEST'))throw new RuntimeException('Synthetic guard missing');
$checks=0;
function check(bool $value,string $message):void {global $checks;$checks++;if(!$value)throw new RuntimeException($message);}
$users=Server::get(\OCP\IUserManager::class);$config=Server::get(\OCP\IConfig::class);
$owner='once-owner';$viewer='once-viewer';
foreach([$owner,$viewer] as $uid){if($users->userExists($uid))$users->get($uid)->delete();}
// Rows of earlier synthetic runs (kept for other readers when an account is deleted).
foreach(['nextgallery_ai_meta','nextgallery_ai_vectors','nextgallery_ai_release'] as $table)Server::get(\OCP\IDBConnection::class)->executeStatement('DELETE FROM *PREFIX*'.$table.' WHERE user_id IN (?,?)',[$owner,$viewer]);
foreach([$owner,$viewer] as $uid)$users->createUser($uid,'SyntheticOnly-'.bin2hex(random_bytes(8)));
$config->setAppValue('nextgallery','ai_settings',json_encode(['user_id'=>$owner,'analysis_enabled'=>true,'ocr_enabled'=>true,'embedding'=>['enabled'=>true,'location'=>'external','url'=>'http://127.0.0.1:9/v1']]));
$root=Server::get(\OCP\Files\IRootFolder::class);$home=$root->getUserFolder($owner);
$family=$home->newFolder('Family');$sub=$family->newFolder('Excluded');$private=$home->newFolder('Private');
$png=base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
$photo=$family->newFile('photo.png',$png);$second=$family->newFile('second.png',$png.' ');$hidden=$sub->newFile('hidden.png',$png.'  ');$own=$private->newFile('own.png',$png.'   ');
$shares=Server::get(\OCP\Share\IManager::class);
$share=$shares->newShare();$share->setNode($family)->setShareType(\OCP\Share\IShare::TYPE_USER)->setSharedWith($viewer)->setSharedBy($owner)->setPermissions(\OCP\Constants::PERMISSION_READ);
$share=$shares->createShare($share);$shares->acceptShare($share,$viewer);
\OC_Util::tearDownFS();
$metadata=Server::get(Metadata::class);$vectors=Server::get(Embeddings::class);$settings=Server::get(Settings::class);
$sha=str_repeat('1',64);$rev=str_repeat('2',64);$space=str_repeat('a',64);
$frames=[['frame'=>0,'seconds'=>0,'values'=>array_merge([1.],array_fill(0,127,0.))]];
$publish=function(string $uid,\OCP\Files\File $file,string $stage,array $analysis)use($metadata,$sha,$rev){
    $metadata->upsert($uid,Metadata::validate($file->getId(),$file->getEtag(),$sha,$rev,$analysis+['provenance'=>['models'=>['vision'=>['id'=>'synthetic-model']]]],[],$stage),$stage);
};
$vision=fn(string $text)=>['type'=>'foto','description'=>$text,'tags'=>['synthetic'],'objects'=>[],'uncertain_details'=>[]];
foreach([$photo,$hidden,$own] as $file){
    $publish($owner,$file,'descriptions',['vision'=>$vision('Synthetic red lighthouse')]);
    $vectors->publish($owner,$file->getId(),$file->getEtag(),$space,$frames);
}
// The viewer produced OCR of the second photo itself; the owner described it.
$publish($owner,$second,'descriptions',['vision'=>$vision('Synthetic blue harbour')]);
$publish($viewer,$second,'ocr',['ocr'=>['text'=>'synthetic harbour sign']]);

// Default selection '/', exclusion inside the mounted share.
$settings->forUser($viewer)->saveAccount($viewer,['folders'=>['/'],'exclude_folders'=>['/Family/Excluded'],'folder_stages'=>['/'=>['descriptions','ocr','embeddings']]]);
$inventory=Server::get(Inventory::class)->forUser($viewer);
$rows=fn(array $page)=>array_column($page['items'],null,'file_id');
$page=$rows($inventory->page(0,'descriptions'));
check(isset($page[$photo->getId()])&&!isset($page[$hidden->getId()])&&!isset($page[$own->getId()]),'Root selection scope is wrong');
check($page[$photo->getId()]['analyzed_etag']===$photo->getEtag(),'Owner result does not complete the viewer item');
check($metadata->count($viewer)===1,'Results were copied into the viewer account');
check(($rows($inventory->page(0,'ocr'))[$photo->getId()]['analyzed_etag']??null)===null,'Stage completed without any result');
check($rows($inventory->page(0,'embeddings',$space))[$photo->getId()]['embedding_etag']===$photo->getEtag(),'Owner vectors do not complete the viewer item');
check($vectors->count($viewer)===0,'Vectors were copied into the viewer account');
$session=Server::get(\OCP\IUserSession::class);$beforeUser=$session->getUser();$session->setUser($users->get($viewer));
try{
    $account=Server::get(\OCA\Nextgallery\Controller\AiAccountController::class);
    $summary=$account->config()->getData();
    check($summary['description_count']===0&&$summary['available']['descriptions']===2,'Shared results confused with own descriptions');
    check($summary['reset_counts']['descriptions']===2&&$summary['reset_counts']['embeddings']===1,'Reset totals omit shared results or include excluded files');
    $narrow=$account->saveConfig(['folders'=>['/Family/Excluded'],'exclude_folders'=>[]])->getData();
    check($narrow['available']['descriptions']===1&&$narrow['reset_counts']['ocr']===1,'Old selection cached or own OCR outside selection lost');
    $account->saveConfig(['folders'=>['/'],'exclude_folders'=>['/Family/Excluded']]);
}finally{$session->setUser($beforeUser);}

// One view per file: own stages first, the rest from the producer.
$merged=$metadata->get($viewer,$second->getId());
$analysis=json_decode($merged['metadata_json'],true)['analysis'];
check($analysis['vision']['description']==='Synthetic blue harbour'&&$analysis['ocr']['text']==='synthetic harbour sign','Stages of two producers not merged');
check(Metadata::stages($merged)===['descriptions'=>$second->getEtag(),'ocr'=>$second->getEtag()],'Merged stages wrong');
check(($metadata->statuses($viewer,[$photo->getId()])[$photo->getId()]['etag']??null)===$photo->getEtag(),'Status view misses the shared result');

// Search index of the viewer: shared description and vectors, own OCR.
$index=Server::get(SearchIndex::class);$index->changes()->account($viewer);$index->ensure($viewer);
$search=Server::get(NativeSearch::class);
$found=fn(string $term)=>array_column($search->search($viewer,$term,['/'],'',0,20,'text')['items'],'path');
check(in_array('/Family/photo.png',$found('lighthouse'),true),'Viewer search misses the shared description');
check(in_array('/Family/second.png',$found('sign'),true),'Viewer search misses its own OCR');
check(!array_filter($found('lighthouse'),fn($path)=>str_contains($path,'own.png')),'Unshared file found');

// A new result of the owner reaches the viewer's existing index.
$third=$family->newFile('third.png',$png.'    ');\OC_Util::tearDownFS();
$publish($owner,$third,'descriptions',['vision'=>$vision('Synthetic green lantern')]);
check(isset($index->changes()->pending($viewer)[$third->getId()]),'Owner publication not propagated to the viewer index');
$index->ensure($viewer,false);
check(in_array('/Family/third.png',$found('lantern'),true),'Propagated result not searchable');

// Duplicates of the same version (e.g. 0.4.49 copies) are removed, first producer kept.
$vectors->publish($viewer,$photo->getId(),$photo->getEtag(),$space,$frames);
$publish($viewer,$photo,'descriptions',['vision'=>$vision('Synthetic red lighthouse')]);
Server::get(\OCP\BackgroundJob\IJobList::class)->add(\OCA\Nextgallery\BackgroundJob\IndexJob::class);
Server::get(\OCP\IDBConnection::class)->executeStatement('UPDATE *PREFIX*jobs SET time_sensitive=0 WHERE class=?',[\OCA\Nextgallery\BackgroundJob\IndexJob::class]);
Server::get(\OCA\Nextgallery\Migration\StoreResultsOnce::class)->run(new \OC\Migration\SimpleOutput(Server::get(\Psr\Log\LoggerInterface::class),'nextgallery'));
check($vectors->count($viewer)===0&&$vectors->count($owner)>=3,'Duplicate vectors not removed or originals lost');
check($metadata->count($viewer)===1&&json_decode($metadata->get($viewer,$second->getId())['metadata_json'],true)['analysis']['ocr']['text']==='synthetic harbour sign','Duplicate description not removed or unique OCR lost');
check((int)Server::get(\OCP\IDBConnection::class)->executeQuery('SELECT MIN(time_sensitive) FROM *PREFIX*jobs WHERE class=?',[\OCA\Nextgallery\BackgroundJob\IndexJob::class])->fetchOne()===1,'Index job still limited to the maintenance window');

// Who can open a file, from the mount cache.
$access=Server::get(\OCA\Nextgallery\AI\Service\FileAccess::class)->readers([$photo->getId(),$own->getId()]);
check(($access[$photo->getId()]['paths'][$viewer]??null)==='/Family/photo.png'&&($access[$photo->getId()]['paths'][$owner]??null)==='/Family/photo.png','Readers of a shared file wrong: '.json_encode($access[$photo->getId()]??null));
check(array_keys($access[$own->getId()]['paths'])===[$owner],'Unshared file has other readers');

// Reset: a shared result stays until every account with access asked; a private one goes at once.
$release=Server::get(\OCA\Nextgallery\AI\Service\ResultRelease::class);
$first=$release->release($viewer,[$photo->getId()],['descriptions','embeddings']);
check($first===['deleted'=>0,'kept'=>2],'Viewer reset removed a shared result: '.json_encode($first));
check(isset(Metadata::stages($metadata->get($owner,$photo->getId()))['descriptions'])&&$vectors->count($owner)>=3,'Shared result gone after one request');
$second2=$release->release($owner,[$photo->getId(),$own->getId()],['descriptions']);
check($second2===['deleted'=>2,'kept'=>0],'Result not deleted once all readers asked: '.json_encode($second2));
check(!isset(Metadata::stages($metadata->get($owner,$photo->getId())??['metadata_json'=>'{}'])['descriptions']),'Description still present');
check($release->waiting($viewer)===1,'Pending vector request lost');
$vectors->publish($owner,$photo->getId(),$photo->getEtag(),$space,$frames);
check($release->waiting($viewer)===0,'A new result did not clear earlier requests');

// Account deletion: results others can open stay.
$publish($viewer,$third,'ocr',['ocr'=>['text'=>'synthetic lantern label']]);
$users->get($viewer)->delete();
check(json_decode($metadata->get($owner,$third->getId())['metadata_json'],true)['analysis']['ocr']['text']==='synthetic lantern label','Result of a deleted account lost for another reader');
$users->createUser($viewer,'SyntheticOnly-'.bin2hex(random_bytes(8)));
$share=$shares->newShare();$share->setNode($family)->setShareType(\OCP\Share\IShare::TYPE_USER)->setSharedWith($viewer)->setSharedBy($owner)->setPermissions(\OCP\Constants::PERMISSION_READ);
$share=$shares->createShare($share);$shares->acceptShare($share,$viewer);\OC_Util::tearDownFS();
$settings->forUser($viewer)->saveAccount($viewer,['folders'=>['/'],'exclude_folders'=>[],'folder_stages'=>['/'=>['descriptions','ocr','embeddings']]]);
$root->getUserFolder($viewer);

// Revoked share: nothing of the owner remains visible to the viewer.
$shares->deleteShare($share);\OC_Util::tearDownFS();
check(!isset($rows($inventory->page(0,'descriptions'))[$photo->getId()]),'Revoked file still in the viewer selection');
$index->changes()->account($viewer);$index->ensure($viewer);
check(!$found('lighthouse'),'Revoked file still searchable');
echo json_encode(['results_once_checks'=>$checks]),"\n";
