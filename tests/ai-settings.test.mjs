// Exercise the real Nextcloud templates with synthetic, entirely in-memory
// admin and user responses. No browser request leaves the test process.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');

function render(role,language){
 const [command,...args]=JSON.parse(process.env.NEXTGALLERY_TEST_PHP||'["php"]');
 const input=`<?php
 function p($value){echo htmlspecialchars($value,ENT_QUOTES);}
 function script(...$args){} function style(...$args){}
 require 'lib/AI/Service/Settings.php';
 $settings=(new ReflectionClass(OCA\\Nextgallery\\AI\\Service\\Settings::class))->newInstanceWithoutConstructor();
 $_=['admin'=>${role==='user'?'false':'true'},'language'=>'${language}','appearance'=>'${language==='de'?'dark':'light'}',
  'embedded'=>true,'requesttoken'=>'synthetic','version'=>'test','assets'=>'/','routeRoot'=>'/apps/nextgallery',
  'galleryUrl'=>'/apps/nextgallery/gallery','accountUrl'=>'/apps/nextgallery/processing','cspNonce'=>'test'];
 ob_start();include 'templates/${role==='host'?'ai-admin':'ai-standalone'}.php';
 echo json_encode(['html'=>ob_get_clean(),'config'=>$settings->defaults()],JSON_THROW_ON_ERROR);`;
 return JSON.parse(execFileSync(command,args,{cwd:root,input,encoding:'utf8'}));
}

async function fixture(t,role,{engine=chromium,language='en',width=375}={}){
 const {html,config}=render(role,language);
 const host=`<!doctype html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="/css/ai-admin.css">
 <body><nav id="app-navigation">Nextcloud settings</nav>${html}
 <script>window.OC={requestToken:'test',generateUrl:path=>path}</script>
 <script src="/js/ai-i18n.js"></script><script src="/js/ai-workspace.js"></script><script src="/js/ai-admin.js"></script></body></html>`;
 const folder='Holiday_'.repeat(12),stages=['descriptions','ocr','embeddings','faces','audio'];
 const counts={total:10,done:7,changed:0,error:1,pending:2,publishing:0,embedded:0,ocr_done:3,ocr_pending:7,ocr_error:0,embedding_pending:10,embedding_error:0};
 const model={reachable:true,available:true,vision:true,loaded:true,models:['alt-model'],loaded_models:[{name:'Qwen',instance_id:'qwen4-35b-a3b'}]};
 config.vision.has_api_key=true;
 Object.assign(config,{can_configure_models:true,folders:['/'+folder],faces_enabled:false,audio_enabled:true,
  schedule:{enabled:true,time:'03:00',timezone:'Europe/Vienna'},description_count:0,available:{descriptions:7},reset_counts:{descriptions:23}});
 const calls=[],errors=[],data={config,processing:{paused:false,running:false,accounts:[]},test:{vision:model,ocr:model,checked_at:1},
  status:{online:true,state:'idle',pipelines:Object.fromEntries(stages.map(s=>[s,{online:true,state:'finished',last_run:{seconds:4,processed:10}}]))},
  inventory:{counts},logs:{entries:[{event:'run_finished',kind:'audio',path:folder+'/test.mp4',time:'2026-01-02T03:04:00Z'}],cursor:null},
  library:{folder:{counts},folders:[{path:folder,name:folder,counts}],files:[{file_id:1234,name:folder+'.mp4',mime:'video/mp4',has_audio:true}],next_offset:null},
  result:{available:true,metadata:{analysis:{audio:{text:'Spoken words'}}}}};
 let browser;
 try{
  browser=await engine.launch({headless:true,executablePath:engine===webkit?process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE:process.env.PLAYWRIGHT_EXECUTABLE});
 }catch(error){
  if(process.env.REQUIRE_BROWSER_TESTS==='1')throw error;
  t.skip(error.message);return;
 }
 t.after(async()=>{await browser.close();assert.deepEqual(errors,[]);});
 const page=await browser.newPage({viewport:{width,height:800}});
 page.setDefaultTimeout(5000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:role==='host'?host:html});
  if(/^\/(css|js|img)\/[a-z0-9-]+\.(js|css|svg)$/.test(path))return route.fulfill({path:root+path});
  const endpoint=path.split('/').pop();
  calls.push({endpoint,query:url.searchParams,body:request.method()==='POST'?request.postDataJSON():null});
  return route.fulfill({json:data[endpoint]||{}});
 });
 await page.goto('https://gallery.test/#'+(role==='host'?'nextcloud-host':'overview'));
 await page.waitForFunction(()=>document.querySelector('[name="vision.url"]')?.value||document.querySelector('#mai-description-count')?.innerText==='7');
 return {page,calls,config};
}

test('Nextcloud administration works without a gallery shell and preserves the host navigation',async t=>{
 const f=await fixture(t,'host',{width:1280});if(!f)return;
 const {page}=f;
 assert.equal(await page.locator('#app-navigation').innerText(),'Nextcloud settings');
 assert.match(page.url(),/#nextcloud-host$/);
 assert.equal(await page.locator('#mai-settings').isVisible(),true);
 assert.equal(await page.locator('[data-admin-pipeline]').count(),5);
 await page.locator('#mai-test').click();
 await page.locator('.mai-model-check').first().waitFor();
 for(const kind of ['vision','ocr']){
  const options=await page.locator('[name="'+kind+'.model"]').evaluate(input=>Array.from(input.list.options,o=>o.value));
  assert.deepEqual(options,['qwen4-35b-a3b','alt-model']);
  assert.equal(await page.locator('[name="'+kind+'.model"]').inputValue(),f.config[kind].model);
 }
});

test('Model validation protects stored keys, ignores hidden external drafts and preserves unrelated settings',async t=>{
 const f=await fixture(t,'admin');if(!f)return;
 const {page,calls,config}=f;
 assert.equal(await page.evaluate(()=>MediaAIi18n.t('Löschen abgebrochen. Bitte die Ordnerauswahl prüfen.')),'Deletion cancelled. Check your folder selection.');
 assert.equal(await page.locator('.mai-gallery-link').first().innerText(),'← Gallery');
 await page.evaluate(()=>document.querySelectorAll('details').forEach(section=>section.open=true));
 const field=name=>page.locator('[name="'+name+'"]');
 const valid=async()=>page.locator('#mai-form').evaluate(form=>form.matches(':valid'));
 assert.equal(await valid(),true);
 await field('vision.url').fill('https://different.example/v1');
 await page.locator('#mai-test').click();
 assert.equal(calls.some(c=>c.endpoint==='test'),false);
 assert.match(await field('vision.url').evaluate(el=>el.validationMessage),/Server changed/);
 await field('vision.clear_api_key').check();
 assert.equal(await valid(),true);
 await field('vision.api_key').fill('synthetic');
 assert.equal(await valid(),false);
 await field('vision.clear_api_key').uncheck();
 await field('vision.model_max_pixels').fill('10');
 assert.equal(await valid(),false);
 await field('vision.model_max_pixels').fill('0');
 assert.equal(await valid(),true);
 const provider=page.locator('#mai-embedding-provider');
 await provider.selectOption('external');
 await field('embedding.url').fill('not a URL');
 await field('embedding.batch_size').fill('0');
 assert.equal(await valid(),false);
 await provider.selectOption('native');
 assert.equal(await valid(),true);
 await page.locator('#mai-savebar button[type=submit]').click();
 await page.locator('#mai-savebar').waitFor({state:'hidden'});
 const saved=calls.find(c=>c.endpoint==='config'&&c.body)?.body.config;
 assert.equal(saved.embedding.url,config.embedding.url);
 assert.equal(saved.embedding.batch_size,config.embedding.batch_size);
 assert.equal(saved.vision.api_key,'synthetic');
 assert.equal(saved.vision.clear_api_key,false);
 assert.equal(saved.ocr.model,config.ocr.model);
 assert.match(page.url(),/#settings$/);
});

for(const engine of [chromium,webkit])test(engine.name()+': mobile processing, folder controls, reset counts and filters stay usable',async t=>{
 const f=await fixture(t,'user',{width:320,engine,language:'de'});if(!f)return;
 const {page,calls}=f;
 async function show(hash){
  await page.evaluate(hash=>location.hash=hash,hash);
  await page.locator('[data-user-view='+hash+']').waitFor();
 }
 async function fits(){
  const clipped=await page.evaluate(()=>Array.from(document.querySelectorAll('.mai,.mai :is(button,h3,section,.mai-user-folder-row,.mai-user-file,dialog)'))
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className));
  assert.deepEqual(clipped,[]);
 }
 await fits();
 await page.locator('.mai-data-section summary').click();
 await page.locator('[data-delete=descriptions]').click();
 await page.locator("#mai-user-confirm[open]").waitFor();
 assert.match(await page.locator('#mai-user-confirm-text').innerText(),/23/);
 await page.locator('#mai-user-confirm-cancel').click();
 assert.equal(calls.some(c=>c.endpoint==='delete'),false);
 await show('selection');
 assert.equal(await page.locator('[data-stage=faces]').isDisabled(),true);
 await page.locator('[data-stage=audio]').check();
 await page.locator('#mai-user-schedule summary').click();
 const zone=page.locator('[name=timezone]');
 await zone.fill('Not/AZone');
 assert.equal(await zone.evaluate(input=>input.validity.valid),false);
 await zone.fill('Europe/Berlin');
 assert.equal(await zone.evaluate(input=>input.validity.valid),true);
 await fits();
 await page.locator('#mai-user-selection-discard').click();
 await show('activity');
 await page.locator('.mai-activity-event').waitFor();
 await fits();
 await show('library');
 await page.locator('.mai-user-file button').click();
 await page.locator("#mai-user-result-content").getByText("Spoken words").waitFor();
 assert.match(await page.locator('#mai-user-result-content').innerText(),/Spoken words/);
 await page.locator('#mai-user-result-close').click();
 await page.locator('.mai-library-context-actions button.mai-folder-delete-btn').click();
 await fits();
 await page.locator('#mai-user-scope-delete-cancel').click();
 await page.locator('#mai-user-search').fill('unrelated search');
 await Promise.all([
  page.waitForResponse(r=>r.url().includes('filter=error')),
  page.locator('.mai-library-err-badge').first().click()
 ]);
 const last=calls.filter(c=>c.endpoint==='library').at(-1);
 assert.equal(last.query.get('filter'),'error');
 assert.equal(last.query.get('query'),'');
 await page.locator('.mai-library-context-actions button.mai-folder-delete-btn').click();
 assert.equal(await page.locator('#mai-user-scope-filter-warning').isVisible(),true);
 await page.locator('#mai-user-scope-delete-options .mai-scope-option').first().click();
 await page.locator('#mai-user-confirm[open]').waitFor();
 assert.match(await page.locator('#mai-user-confirm-text').innerText(),/Filter ausblenden/);
 await page.locator('#mai-user-confirm-cancel').click();
 assert.equal(calls.some(c=>c.endpoint==='delete'),false);
});
