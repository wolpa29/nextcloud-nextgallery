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
  'embedded'=>${role==='workspace'?'false':'true'},'requesttoken'=>'synthetic','version'=>'test','assets'=>'/','routeRoot'=>'/apps/nextgallery',
  'galleryUrl'=>'/apps/nextgallery/gallery','accountUrl'=>'/apps/nextgallery/processing','cspNonce'=>'test'];
 ob_start();include 'templates/${role==='host'?'ai-admin':role==='workspace'?'ai-index':'ai-standalone'}.php';
 echo json_encode(['html'=>ob_get_clean(),'config'=>$settings->defaults()],JSON_THROW_ON_ERROR);`;
 return JSON.parse(execFileSync(command,args,{cwd:root,input,encoding:'utf8'}));
}

async function fixture(t,role,{engine=chromium,language='en',width=375}={}){
 const {html,config}=render(role,language);
 const host=`<!doctype html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="/css/ai-admin.css">
 <body><nav id="app-navigation">Nextcloud settings</nav>${html}
 <script>window.OC={requestToken:'test',generateUrl:path=>path}</script>
 <script src="/js/ai-i18n.js"></script><script src="/js/ai-workspace.js"></script><script src="/js/ai-admin.js"></script></body></html>`;
 const workspace=host.replace('<nav id="app-navigation">Nextcloud settings</nav>','').replace('<body>',`<style>
  html,body{height:100%;margin:0;overflow:hidden}body{display:flex;flex-direction:column;background:#10254c}
  main{flex:1;min-height:0;margin:0 6px 6px;border-radius:14px;overflow:hidden}
  body>header{height:50px}a{text-decoration:none}ul{margin:0;padding:0}
 </style><body><header></header><main>`).replace('<script>window.OC','</main><script>window.OC');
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
  if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:role==='host'?host:role==='workspace'?workspace:html});
  if(/^\/(css|js|img)\/[a-z0-9-]+\.(js|css|svg)$/.test(path))return route.fulfill({path:root+path});
  const endpoint=path.split('/').pop();
  calls.push({endpoint,query:url.searchParams,body:request.method()==='POST'?request.postDataJSON():null});
  return route.fulfill({json:data[endpoint]||{}});
 });
 await page.goto('https://gallery.test/#'+(role==='host'?'nextcloud-host':'overview'));
 await page.waitForFunction(()=>document.querySelector('[name="vision.url"]')?.value||document.querySelector('#mai-description-count')?.innerText==='7');
 return {page,calls,config,data};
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

// locator.click() would scroll an offscreen button into view. Check the actual
// hit target at each scroll position before triggering any action.
async function assertDocked(page){
 const metrics=await page.evaluate(()=>{
  const root=document.querySelector('#media-ai-admin');
  const bar=root.querySelector('#mai-savebar'),r=bar.getBoundingClientRect();
  const hit=Array.from(bar.querySelectorAll('.mai-save-actions button'),button=>{
   const b=button.getBoundingClientRect();
   return b.height>=44&&button.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
  });
  const clipped=Array.from(root.querySelectorAll('button,summary,h3,h4,label,section,div,details,span'))
   .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className);
  return {hit,clipped,bottom:innerHeight-r.bottom,overflow:root.scrollWidth-root.clientWidth};
 });
 assert.deepEqual(metrics.hit,[true,true]);
 assert.deepEqual(metrics.clipped,[]);
 assert.ok(metrics.bottom>=-1&&metrics.bottom<=52,JSON.stringify(metrics));
 assert.ok(metrics.overflow<2);
}

for(const [role,engine,width,height] of [
 ['workspace',chromium,1366,800],['workspace',webkit,320,640],['admin',chromium,390,800],
 ['admin',webkit,667,320],['host',chromium,980,640]
])test(engine.name()+' '+role+' '+width+': save and discard stay within reach throughout the settings',async t=>{
 const f=await fixture(t,role,{engine,language:'de',width});if(!f)return;
 const {page,config,calls}=f;
 await page.setViewportSize({width,height});
 await page.emulateMedia({reducedMotion:'reduce'});
 if(role==='host')await page.addStyleTag({content:'html,body{margin:0;height:100%;overflow:auto}body{height:calc(100% - 16px)}'});
 const bar=page.locator('#mai-savebar'),model=page.locator('[name="ocr.model"]');
 assert.equal(await bar.isVisible(),false);
 await page.evaluate(()=>document.querySelectorAll('.mai-model,.mai-extra').forEach(section=>section.open=true));
 await model.evaluate(e=>e.scrollIntoView({block:'center'}));
 await model.fill('a-different-model');
 await bar.waitFor();
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await assertDocked(page);
 const spacing=await page.locator('[data-model-stage=ocr] .mai-grid').first().evaluate(grid=>{
  const [a,b,c]=Array.from(grid.querySelectorAll('input,select'),x=>x.getBoundingClientRect());
  return {horizontal:b.left-a.right,vertical:c.top-a.bottom,label:parseFloat(getComputedStyle(grid.querySelector('label')).rowGap)};
 });
 assert.ok(spacing.label>=8,JSON.stringify(spacing));
 assert.ok(spacing.vertical>=16,JSON.stringify(spacing));
 if(width>900)assert.ok(spacing.horizontal>=16,JSON.stringify(spacing));
 for(const name of ['log_days','vision.url','audio.model']){
  await page.locator('[name="'+name+'"]').evaluate(e=>e.scrollIntoView({block:'center'}));
  await assertDocked(page);
 }
 await page.locator('#mai-discard').click();
 assert.equal(await model.inputValue(),config.ocr.model);
 assert.equal(await bar.isVisible(),false);
 assert.equal(calls.some(c=>c.endpoint==='config'&&c.body),false);
 await model.fill('different');await model.fill(config.ocr.model);
 assert.equal(await bar.isVisible(),false);
});

test('A shared connection displays one result, keeps technical details and detects stale inputs',async t=>{
 const f=await fixture(t,'workspace',{width:1280});if(!f)return;
 const {page,data}=f;
 await page.evaluate(()=>{
  for(const key of ['url','model','transport']){
   const form=document.querySelector('#mai-form'),ocr=form.elements['ocr.'+key];
   ocr.value=form.elements['vision.'+key].value;ocr.dispatchEvent(new Event('input',{bubbles:true}));
  }
 });
 data.test.vision={...data.test.vision,quantization:'Q6_K',context_length:98304,model_max_pixels:3200000};
 data.test.ocr={...data.test.vision,model_max_pixels:1200000};
 await page.locator('#mai-test').click();
 const result=page.locator('.mai-model-check');
 await result.first().waitFor();
 assert.equal(await result.count(),1);
 assert.match(await result.innerText(),/98,304/);
 assert.equal(await result.locator('dl').isVisible(),false);
 await result.locator('summary').click();
 assert.match(await result.innerText(),/Q6_K/);
 await page.locator('#mai-audio-settings>summary').click();
 await page.locator('[name="audio.language"]').fill('fr');
 assert.equal(await result.count(),1);
 await page.locator('[data-model-stage=vision]>summary').click();
 await page.locator('[name="vision.model"]').fill('other-model');
 assert.equal(await result.count(),0);
 data.test.ocr={reachable:false,error:'authentication_failed'};
 await page.locator('[data-test-models=vision]').click();
 await page.locator('.mai-model-check[open] .mai-error').waitFor();
 assert.equal(await result.count(),2);
 assert.match(await result.last().innerText(),/authenticat/i);
});

test('A failed save keeps the draft visible and a retry keeps edits made in flight',async t=>{
 const f=await fixture(t,'admin',{width:375});if(!f)return;
 const {page,config}=f;
 await page.locator('[data-model-stage=vision]>summary').click();
 const model=page.locator('[name="vision.model"]'),save=page.locator('#mai-savebar button[type=submit]');
 await model.fill('first-model');
 await page.route('**/ai/admin/config',r=>r.fulfill({status:409,json:{error:'First save failed'}}),{times:1});
 await save.click();
 await page.locator('#mai-save-error').waitFor();
 assert.equal(await model.inputValue(),'first-model');
 await assertDocked(page);
 let respond;
 const ready=new Promise(resolve=>{
  page.route('**/ai/admin/config',async r=>{
   await new Promise(done=>{respond=done;resolve();});
   await r.fulfill({json:{...config,vision:{...config.vision,model:'first-model'}}});
  },{times:1});
 });
 await save.click();await ready;
 assert.equal(await save.isDisabled(),true);
 await model.fill('second-model');respond();
 await page.locator('#mai-savebar [type=submit]:enabled').waitFor();
 assert.equal(await model.inputValue(),'second-model');
 await page.locator('#mai-discard').click();
 assert.equal(await model.inputValue(),'first-model');
 assert.equal(await save.isVisible(),false);
});

test('Blocked pipelines explain the reason beside the save action on small screens',async t=>{
 const f=await fixture(t,'workspace',{width:320,language:'de'});if(!f)return;
 const {page,calls}=f;
 await page.route('**/ai/admin/processing',r=>r.fulfill({json:{running:true,paused:false,accounts:[],pipelines:
  Object.fromEntries(['descriptions','ocr','embeddings','faces','audio'].map(k=>[k,{running:true,paused:false,accounts:[]}]))}}));
 await page.reload();
 await page.locator('[data-model-stage=vision] [data-state=running]').waitFor();
 await page.locator('#mai-pipeline-settings>summary').click();
 await page.locator('[name=log_days]').fill('8');
 const blocked=page.locator('[data-save-blocked]');
 await blocked.waitFor();
 assert.equal(await page.locator('#mai-savebar [type=submit]').isDisabled(),true);
 for(const [width,height] of [[320,568],[667,320],[1080,768]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await assertDocked(page);
  assert.ok(await page.locator('[data-show-processing]').evaluate(btn=>{
   const r=btn.getBoundingClientRect();
   return btn.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }));
 }
 await page.locator('[data-show-processing]').click();
 assert.equal(await page.locator('#mai-processing-admin').evaluate(d=>d.open),true);
 await page.locator('#mai-discard').click();
 assert.equal(calls.some(c=>c.endpoint==='config'&&c.body),false);
});

for(const [engine,language,width] of [[chromium,'en',1366],[webkit,'de',320]]){
 test(engine.name()+' '+language+': MP and MiB limits validate, discard and save as integer pixels and bytes',async t=>{
  const f=await fixture(t,'admin',{engine,language,width});if(!f)return;
  const {page,config,calls}=f;
  const section=page.locator('#mai-advanced-settings details'),bar=page.locator('#mai-savebar');
  const field=name=>section.locator('[name="'+name+'"]');
  const limits=[
   ['max_image_pixels',100,200,1000000],
   ['max_download_bytes',96,512,1048576],
   ['max_video_download_bytes',512,4096,1048576],
  ];
  await section.locator('summary').click();
  assert.match(await section.innerText(),language==='de'?/1\.048\.576 Bytes/:/1,048,576 bytes/);
  assert.match(await section.locator('summary').innerText(),/100 MP.*96 MiB.*512 MiB/);
  assert.ok(await section.evaluate(s=>[s,...s.querySelectorAll('label,input')].every(e=>e.scrollWidth<=e.clientWidth+1)));
  for(const [name,initial,max,scale] of limits){
   const input=field(name);
   assert.equal(config[name],initial*scale);
   assert.equal(await input.inputValue(),String(initial));
   for(const invalid of ['','0.99',String(max+0.01)]){
    await input.fill(invalid);
    assert.equal(await input.evaluate(el=>el.validity.valid),false);
    assert.match(await input.evaluate(el=>el.validationMessage),language==='de'?/Gib einen Wert/:/Enter a value/);
   }
   for(const boundary of ['1',String(max)]){
    await input.fill(boundary);
    assert.equal(await input.evaluate(el=>el.validity.valid),true);
   }
  }
  await field('max_image_pixels').fill('201');
  await section.locator('summary').click();
  await bar.locator('[type=submit]').click();
  assert.equal(await section.evaluate(e=>e.open),true);
  assert.equal(calls.some(c=>c.endpoint==='config'&&c.body),false);
  await page.locator('#mai-discard').click();
  assert.equal(await bar.isVisible(),false);
  for(const [name,initial] of limits)assert.equal(await field(name).inputValue(),String(initial));

  await field('max_image_pixels').fill('108.000001');
  await field('max_download_bytes').fill('96.5');
  await field('max_video_download_bytes').fill('1024.25');
  await bar.locator('[type=submit]').click();
  await bar.waitFor({state:'hidden'});
  const saved=calls.find(c=>c.endpoint==='config'&&c.body).body.config;
  assert.equal(saved.max_image_pixels,108000001);
  assert.equal(saved.max_download_bytes,96.5*1048576);
  assert.equal(saved.max_video_download_bytes,1024.25*1048576);
 });
}

test('Legacy limits survive an unrelated model edit byte-for-byte, even while a different pipeline runs',async t=>{
 const f=await fixture(t,'admin',{width:390});if(!f)return;
 const {page,config,calls,data}=f;
 const legacy={max_image_pixels:80000001,max_download_bytes:67108865,max_video_download_bytes:4294967295};
 Object.assign(config,legacy);
 config.audio.enabled=true;
 data.processing.pipelines={audio:{running:true,paused:false,accounts:[]}};
 await page.reload();
 await page.locator('#mai-audio-settings [data-state=running]').waitFor();
 const bar=page.locator('#mai-savebar');
 assert.equal(await bar.isVisible(),false);
 await page.locator('[data-model-stage=ocr]>summary').click();
 await page.locator('[name="ocr.model"]').fill('new-ocr');
 await bar.locator('[type=submit]:enabled').click();
 await bar.waitFor({state:'hidden'});
 const saved=calls.find(c=>c.endpoint==='config'&&c.body).body.config;
 for(const [name,exact] of Object.entries(legacy))assert.equal(saved[name],exact);
 await page.locator('#mai-advanced-settings summary').click();
 await page.locator('[name=max_download_bytes]').fill('90');
 await page.locator('[data-save-blocked]').waitFor();
 assert.equal(await bar.locator('[type=submit]').isDisabled(),true);
});
