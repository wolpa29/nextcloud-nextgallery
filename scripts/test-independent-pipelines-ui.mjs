// Synthetic disposable Nextcloud only; real control endpoints, simulated inference status.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
// Also exercised with mocked API responses in ai-personal-layout.test.mjs.
export async function assertPipelineRows(page,check){
 const rows=await page.locator('#mai-pipeline-status .mai-processing-card').evaluateAll(cards=>cards.map(card=>{
  const bounds=card.getBoundingClientRect(),toggle=card.querySelector('.mai-task-toggle'),
   action=card.querySelector('.mai-pipeline-controls button:not([hidden])'),
   progress=card.querySelector(':scope > [role=status]'),run=card.querySelector('.mai-run-surface');
  const inside=el=>{
   const rect=el.getBoundingClientRect();
   return rect.left>=bounds.left-1&&rect.right<=bounds.right+1&&rect.top>=bounds.top-1&&rect.bottom<=bounds.bottom+1;
  };
  return {
   task:card.dataset.task,top:bounds.top,bottom:bounds.bottom,overflow:card.scrollWidth-card.clientWidth,
   right:action?.getBoundingClientRect().right,progress:progress?.getBoundingClientRect().left,
   header:toggle?.getBoundingClientRect().left,run:run?.getBoundingClientRect().left,
   contained:[toggle,action,progress,run].every(el=>el&&inside(el)),
   usable:[toggle,action].every(el=>el&&el.getBoundingClientRect().height>=44&&el.scrollWidth<=el.clientWidth+1)
  };
 }));
 check(rows.map(row=>row.task).join(',')==='descriptions,ocr,embeddings,faces,audio','All five processing rows are present in order');
 for(const [index,row] of rows.entries()){
  check(row.contained&&row.usable&&row.overflow<=1,row.task+' controls fit and are touch accessible');
  check(!index||row.top>=rows[index-1].bottom-1,row.task+' has a separate row');
  for(const key of ['header','right','progress','run']){
   check(Math.abs(row[key]-rows[0][key])<2,row.task+' is aligned at '+key);
  }
 }
}

if(process.argv[1]===fileURLToPath(import.meta.url))await runIntegration();

async function runIntegration(){
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const name='nextgallery-merge-fresh35',out='artifacts/independent-pipelines-ui';await mkdir(out,{recursive:true});
execFileSync('docker',['exec',name,'test','-f','/test-output/ISOLATED_SYNTHETIC_TEST']);
const php=code=>execFileSync('docker',['exec','-u','www-data',name,'php','-r','require "/var/www/html/lib/base.php";if(!is_file("/test-output/ISOLATED_SYNTHETIC_TEST"))exit(1);'+code],{encoding:'utf8'});
function seed(states={}){
 php('$c=\\OCP\\Server::get(\\OCP\\IConfig::class);$cfg=json_decode($c->getAppValue("nextgallery","ai_settings","{}"),true)??[];$cfg["analysis_enabled"]=true;$cfg["ocr_enabled"]=true;$cfg["embedding"]["enabled"]=true;$c->setAppValue("nextgallery","ai_settings",json_encode($cfg));$s=\\OCP\\Server::get(\\OCA\\Nextgallery\\AI\\Service\\State::class);$own=$s->forUser("account-bob");$own->registerAccount();$own->atomic("embedding-rebuild.json",[]);$states=json_decode('+JSON.stringify(JSON.stringify(states))+',true);foreach(["descriptions","ocr","embeddings"] as $kind){$lane=$own->forPipeline($kind);$running=($states[$kind]??"paused")==="running";$lane->atomic("control.json",["paused"=>!$running,"requested"=>false,"run_kind"=>$kind]);$lane->atomic("status.json",["state"=>$running?"running":"paused","current"=>$running?["path"=>"Synthetic/".$kind.".png"]:null,"stats"=>["done"=>2,"pending"=>3,"error"=>1]]);$s->forPipeline($kind)->atomic("service.json",["heartbeat_at"=>time()+1800,"active_user_id"=>$running?"account-bob":null]);$s->setProcessingPaused(false,$kind);}');
}
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})}),errors=[];let checks=0,value;
function check(value,message){assert(value,message);checks++;}
const origin='http://127.0.0.1:8782',base=origin+'/index.php/apps/nextgallery';
async function login(uid,password){const context=await browser.newContext({viewport:{width:1360,height:1000}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/index.php/login');await page.locator('#user').fill(uid);await page.locator('#password').fill(password);await page.locator('form').evaluate(f=>f.requestSubmit());await page.waitForURL(u=>!u.pathname.endsWith('/login'));return{context,page};}
try{
 seed();const {context,page}=await login('account-bob','SyntheticAccountOnly2026!');await page.goto(base+'/ai');await page.locator('[data-start=descriptions]:enabled').waitFor();await page.locator('[data-start=embeddings]:enabled').waitFor();await page.locator('[data-start=ocr]:enabled').waitFor();const userWizard=page.locator('#firstrunwizard[role=dialog]');if(await userWizard.isVisible())await userWizard.getByRole('button',{name:/close|schließen/i}).first().click();const headers={requesttoken:await page.evaluate(()=>OC.requestToken)};
 const status=async()=>await(await context.request.get(base+'/ai/account/status',{headers})).json();
 seed({embeddings:'running'});await page.reload();await page.locator('[data-start=descriptions]:enabled').waitFor();
 const gate=spawn('docker',['exec','-i','-u','www-data',name,'php','-r','require "/var/www/html/lib/base.php";$s=\\OCP\\Server::get(\\OCA\\Nextgallery\\AI\\Service\\State::class);$l=$s->globalLock(false,"embeddings");echo "ready\n";fgets(STDIN);\\OCA\\Nextgallery\\AI\\Service\\State::releaseLock($l);']);
 await new Promise((resolve,reject)=>{gate.stdout.once('data',resolve);gate.once('error',reject);gate.once('exit',code=>{if(code)reject(Error('Embedding gate process failed'));});});
 try{
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/ai/account/control')&&r.request().method()==='POST'),page.locator('[data-start=descriptions]').click()]);let snapshot=await status();check(snapshot.pipelines.descriptions.control.requested&&snapshot.pipelines.embeddings.state==='running','Running embeddings blocked description start');
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/ai/account/control')&&r.request().method()==='POST'),page.locator('[data-start=ocr]').click()]);snapshot=await status();check(snapshot.pipelines.ocr.control.requested&&snapshot.pipelines.descriptions.control.requested,'OCR start blocked or replaced description request');
 }finally{gate.stdin.end('release\n');await new Promise(resolve=>gate.once('exit',resolve));}
 seed({descriptions:'running',ocr:'running',embeddings:'running'});await page.reload();await page.locator('#mai-current').getByText('Synthetic/descriptions.png').waitFor();await page.locator('#mai-embedding-current').getByText('Synthetic/embeddings.png').waitFor();await page.locator('#mai-ocr-current').getByText('Synthetic/ocr.png').waitFor();
 for(const width of [1360,1100,390,320]){
  await page.setViewportSize({width,height:1000});
  await page.screenshot({path:out+'/both-running-'+width+'.png',fullPage:true});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Concurrent rows overflow at '+width);
  await assertPipelineRows(page,check);
 }
 const [pauseResponse]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/ai/account/control')&&r.request().method()==='POST'),page.locator('[data-user-action=pause][data-kind=embeddings]').click()]);check(pauseResponse.status()===200,'Embedding pause API rejected');value=await status();check(value.pipelines.embeddings.control.paused&&!value.pipelines.descriptions.control.paused&&!value.pipelines.ocr.control.paused,'User embedding pause affected descriptions');
 seed({descriptions:'running',ocr:'running'});const {page:admin,context:adminContext}=await login('synthetic-admin','SyntheticAdminOnly2026');await admin.goto(base+'/');await admin.waitForFunction(()=>document.querySelector('#mai-form [data-save-status]')?.textContent==='Gespeichert');const wizard=admin.locator('#firstrunwizard[role=dialog]');if(await wizard.isVisible())await wizard.getByRole('button',{name:/close|schließen/i}).first().click();
 await admin.locator('#mai-processing-admin>summary').click();await admin.locator('[data-admin-pipeline=embeddings] [data-processing-action=pause_all]').click();await admin.locator('#mai-model-confirm').waitFor();await admin.locator('#mai-model-confirm-ok').click();await admin.locator('[data-admin-pipeline=embeddings] [data-processing-action=allow_runs]').waitFor();
 await page.reload();await page.locator('#mai-embedding-queue-hint').getByText('Embedding-Läufe wurden vom Administrator pausiert.').waitFor();check(await page.locator('[data-start=embeddings]').isDisabled(),'Admin embedding suspension ignored');value=await status();check(value.pipelines.descriptions.state==='running'&&!value.pipelines.descriptions.admin_paused,'Admin embedding suspension affected active description');await page.screenshot({path:out+'/embedding-suspended-description-running.png',fullPage:true});
 const originalEdge=Number(await admin.locator('input[name="embedding.max_edge"]').inputValue());await admin.locator('#mai-embedding-settings>summary').click();await admin.locator('#mai-embedding-settings details>summary').click();await admin.locator('input[name="embedding.max_edge"]').fill('1024');check(!await admin.locator('#mai-form button[type=submit]').isDisabled(),'Running descriptions blocked embedding model form');
 for(const width of [1360,390]){await admin.setViewportSize({width,height:1000});await admin.screenshot({path:out+'/admin-independent-'+width+'.png',fullPage:true});check(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Admin pipeline controls overflow');}
 // Only this draft is changed; actual model transitions are exercised by the PHP integration contract.
 await admin.locator('input[name="embedding.max_edge"]').fill(String(originalEdge));await admin.locator('#mai-model-settings details>summary').first().click();await admin.locator('input[name="vision.model"]').fill('synthetic-new-model');check(await admin.locator('#mai-form button[type=submit]').isDisabled(),'Active descriptions allowed their own model change');
 seed();await page.reload();await page.locator('[data-start=ocr]:enabled').waitFor();
 await page.locator('.mai-data-section>summary').click();await page.locator('[data-delete=ocr]').click();await page.locator('#mai-user-confirm').waitFor();check((await page.locator('#mai-user-confirm-text').textContent()).includes('Beschreibungen'),'OCR deletion lacks preservation explanation');await page.locator('#mai-user-confirm-cancel').click();
 for(const hash of ['mai-library','mai-pipeline-settings','mai-pipeline-logs']){await page.goto(base+'/ai#'+hash);await page.waitForTimeout(350);check(await page.locator('#'+hash).isVisible(),'Personal menu hidden: '+hash);check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Menu overflow: '+hash);}
 await page.goto(base+'/ai#mai-library');await page.locator('#mai-user-ocr-filter').selectOption('done');await page.locator('.mai-user-badges').first().waitFor();check((await page.locator('.mai-user-badges').first().textContent()).includes('Texterkennung abgeschlossen'),'OCR file badge missing');
 check(errors.length===0,'Browser errors: '+errors.join(', '));await writeFile(out+'/result.json',JSON.stringify({checks,errors,synthetic_only:true,real_control_endpoints:true,simulated_inference_status:true},null,2));console.log(JSON.stringify({checks,errors}));
}finally{try{seed();}finally{await browser.close();}}
}
