// Render the real personal processing template without contacting a server.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');

function render(language,appearance){
 const [command,...args]=JSON.parse(process.env.NEXTGALLERY_TEST_PHP||'["php"]');
 return execFileSync(command,args,{cwd:root,encoding:'utf8',input:`<?php
 function p($value){echo htmlspecialchars($value,ENT_QUOTES);}
 function script(...$args){} function style(...$args){}
 $_=['admin'=>false,'language'=>'${language}','appearance'=>'${appearance}',
  'embedded'=>true,'requesttoken'=>'synthetic','version'=>'test','assets'=>'/','routeRoot'=>'/apps/nextgallery',
  'galleryUrl'=>'/apps/nextgallery/gallery','accountUrl'=>'/apps/nextgallery/processing','cspNonce'=>'test'];
 include 'templates/ai-standalone.php';`});
}

async function fixture(t,engine,language,appearance,width){
 const html=render(language,appearance);
 let browser;
 try{
  browser=await engine.launch({headless:true,executablePath:engine===webkit?process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE:process.env.PLAYWRIGHT_EXECUTABLE});
 }catch(error){
  if(process.env.REQUIRE_BROWSER_TESTS==='1')throw error;
  t.skip(error.message);return;
 }
 const errors=[],posts=[];
 t.after(async()=>{await browser.close();assert.deepEqual(errors,[]);});
 const page=await browser.newPage({viewport:{width,height:750}});
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(5000);
 const folder='/Fotos',other='/'+('Familienausflug'.repeat(7));
 const stages=['descriptions','ocr','embeddings','faces','audio'];
 const config={folders:[folder,other],exclude_folders:[],folder_stages:{[folder]:['ocr','descriptions','embeddings','audio'],[other]:['descriptions']},
  analysis_enabled:true,ocr_enabled:true,embedding_enabled:true,faces_enabled:true,audio_enabled:false,
  schedule:{enabled:true,time:'03:00',timezone:'Europe/Vienna'},description_count:125,ocr_count:123};
 const counts={total:140,done:125,pending:15,publishing:0,changed:0,error:0,ocr_done:123,ocr_pending:17,ocr_error:0};
 const data={config,status:{online:true,state:'idle',pipelines:Object.fromEntries(stages.map(s=>[s,{online:true,state:'finished',last_run:{seconds:4,processed:10}}]))},
  inventory:{counts},logs:{entries:[],cursor:null},library:{folder:{counts},folders:[],files:[],next_offset:null}};
 // Run the polling callback at known points in the edit sequence.
 await page.addInitScript(()=>{
  const schedule=window.setInterval;
  window.setInterval=(callback,delay,...args)=>{
   if(delay===5000){window.pollNow=callback;return 0;}
   return schedule(callback,delay,...args);
  };
 });
 await page.route('**/*',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(/^\/(css|js|img)\/[a-z0-9-]+\.(js|css|svg)$/.test(path))return route.fulfill({path:root+path});
  const endpoint=path.split('/').pop();
  if(endpoint==='config'&&request.method()==='POST'){
   const submitted=request.postDataJSON().config;
   posts.push(submitted);
   if(posts.length===1)return route.fulfill({status:409,json:{error:'Please retry'}});
   Object.assign(config,submitted,{schedule:{enabled:submitted.enabled,time:submitted.schedule_time,timezone:submitted.timezone}});
  }
  return route.fulfill({json:data[endpoint]||{}});
 });
 await page.goto('https://gallery.test/#selection');
 await page.waitForFunction(()=>window.pollNow&&document.querySelector('#mai-user-included input'));
 return {page,posts,data};
}

async function barFits(page){
 const result=await page.evaluate(()=>{
  const scroll=document.getElementById('mai-personal-scroll');
  const bar=document.getElementById('mai-user-selection-bar');
  const rect=bar.getBoundingClientRect();
  const clipped=Array.from(document.querySelectorAll('#media-ai-user,#mai-personal-scroll,#media-ai-user :is(button,h3,section,summary,li,.mai-bottom-savebar)'))
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className);
  return {clipped,onScreen:rect.height>0&&rect.top>=0&&rect.bottom<=innerHeight+1&&rect.left>=0&&rect.right<=innerWidth+1,
   accessible:[...bar.querySelectorAll('button')].every(button=>button.getBoundingClientRect().height>=44),
   noOverlap:scroll.clientHeight>0&&scroll.getBoundingClientRect().bottom<=rect.top+1};
 });
 assert.deepEqual(result,{clipped:[],onScreen:true,accessible:true,noOverlap:true});
}

async function checkSpacing(page){
 const gaps=await page.evaluate(()=>{
  const rect=selector=>document.querySelector(selector).getBoundingClientRect();
  const below=(first,second)=>rect(second).top-rect(first).bottom;
  const actions=rect('.mai-folder-actions button'),remove=rect('.mai-folder-actions button+button');
  return {
   sections:[below('.mai-folders-panel','#mai-user-exclusions'),below('#mai-user-exclusions','#mai-user-schedule'),below('#mai-user-schedule','#mai-user-faces-filters')],
   groups:[below('#mai-user-included li','#mai-user-included li+li'),below('#mai-user-exclusions summary','#mai-user-excluded'),below('#mai-user-schedule .mai-grid','#mai-user-schedule .mai-muted'),below('#mai-user-faces-filters summary','#mai-user-faces-filters .mai-grid')],
   hint:below('[name=faces_min_face_area]','[name=faces_min_face_area]+span'),
   buttons:Math.max(remove.left-actions.right,remove.top-actions.bottom),
   touch:[...document.querySelectorAll('#mai-user-selection-fields :is(.mai-check,button,summary,input:not([type=checkbox]))')].every(el=>el.getBoundingClientRect().height>=44)
  };
 });
 assert.ok(gaps.sections.every(space=>space>=20),JSON.stringify(gaps));
 assert.ok(gaps.groups.every(space=>space>=12),JSON.stringify(gaps));
 assert.ok(gaps.buttons>=8&&gaps.hint>=6&&gaps.touch,JSON.stringify(gaps));
}

for(const [engine,language,appearance,width] of [[chromium,'en','light',1366],[webkit,'de','dark',320]]){
 test(engine.name()+': personal changes survive polling, validation, navigation and save errors',async t=>{
  const f=await fixture(t,engine,language,appearance,width);if(!f)return;
  const {page,posts,data}=f,bar=page.locator('#mai-user-selection-bar');
  const field=name=>page.locator('[name="'+name+'"]');
  const discard=page.locator('#mai-user-selection-discard'),save=page.locator('#mai-user-selection-save');
  const stage=name=>page.locator('[data-path="/Fotos"][data-stage="'+name+'"]');
  async function show(hash){
   await page.evaluate(hash=>location.hash=hash,hash);
   await page.locator('[data-user-view='+hash+']').waitFor();
  }
  const clean=async()=>assert.equal(await bar.isHidden(),true);
  await clean();
  assert.equal(await discard.textContent(),language==='en'?'Discard':'Verwerfen');
  const manage=page.locator('#mai-user-included .mai-folder-delete-btn').first();
  for(let i=0;i<2;i++){
   await manage.click();
   const dialog=page.locator('#mai-user-scope-delete[open]');
   assert.equal(await dialog.evaluate(el=>el.scrollTop===0&&document.activeElement===el.querySelector('h3')),true);
   await page.locator('#mai-user-scope-delete-cancel').click();
  }
  await stage('ocr').uncheck();
  await barFits(page);
  await stage('ocr').check();
  await clean();
  await stage('audio').uncheck();
  await stage('audio').check();
  await clean();
  await stage('faces').check();
  data.status.pipelines.faces.state='running';
  await page.evaluate(()=>window.pollNow());
  await page.locator('#mai-user-selection-bar[data-state=blocked]').waitFor();
  assert.equal(await save.isDisabled(),true);
  assert.equal(await stage('faces').isChecked(),true);
  await barFits(page);
  await discard.click();
  await clean();
  assert.equal(await stage('faces').isChecked(),false);
  data.status.pipelines.faces.state='idle';
  await page.evaluate(()=>window.pollNow());
  await page.waitForFunction(()=>!document.querySelector('[data-path="/Fotos"][data-stage=faces]').disabled);

  await page.locator('#mai-user-faces-filters summary').click();
  await field('faces_min_sharpness').fill('');
  await barFits(page);
  await page.locator('#mai-user-faces-filters summary').click();
  for(const view of ['activity','library','overview']){
   await show(view);await barFits(page);
  }
  await save.click();
  await page.locator('[data-user-view=selection]').waitFor();
  assert.equal(await field('faces_min_sharpness').isVisible(),true);
  assert.equal(posts.length,0);
  await field('faces_min_sharpness').fill('45');
  await clean();
  await field('faces_min_face_area').fill('0.33');
  await page.locator('#mai-user-schedule summary').click();
  await field('timezone').fill('Europe/Berlin');
  await field('enabled').uncheck();
  await discard.click();
  await clean();
  assert.equal(await field('timezone').inputValue(),'Europe/Vienna');
  assert.equal(await field('enabled').isChecked(),true);
  assert.equal(await field('faces_min_face_area').inputValue(),'0.25');

  await field('timezone').fill('Europe/Berlin');
  await field('faces_min_face_area').fill('0.33');
  await page.locator('#mai-user-exclusions summary').click();
  for(const w of [390,320,768,1366]){
   await page.setViewportSize({width:w,height:w===320?370:700});
   await checkSpacing(page);
   for(const bottom of [true,false]){
    await page.locator('#mai-personal-scroll').evaluate((el,end)=>el.scrollTop=end?el.scrollHeight:0,bottom);
    await barFits(page);
   }
  }
  await save.click();
  await page.locator('#mai-user-selection-bar[data-state=error]').waitFor();
  assert.match(await bar.innerText(),/Please retry/);
  assert.equal(await field('timezone').inputValue(),'Europe/Berlin');
  await save.click();
  await page.locator('#mai-user-selection-status').waitFor();
  await clean();
  assert.equal(posts.length,2);
  assert.deepEqual(posts[0],posts[1]);
  assert.equal(posts[1].timezone,'Europe/Berlin');
  assert.equal(posts[1].faces_filters.min_face_area,0.0033);
  assert.equal(await field('timezone').inputValue(),'Europe/Berlin');
 });
}
