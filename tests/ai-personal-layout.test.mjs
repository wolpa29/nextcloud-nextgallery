// The same row geometry is tested against the isolated Nextcloud integration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assertPipelineRows} from '../scripts/test-independent-pipelines-ui.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');

test('Processing rows, file filters and long dialogs survive polling and narrow screens',async t=>{
 const [command,...args]=JSON.parse(process.env.NEXTGALLERY_TEST_PHP||'["php"]');
 const html=execFileSync(command,args,{cwd:root,encoding:'utf8',input:`<?php
 function p($value){echo htmlspecialchars($value,ENT_QUOTES);}
 function script(...$args){} function style(...$args){}
 $_=['admin'=>false,'language'=>'de','appearance'=>'light','embedded'=>true,'requesttoken'=>'example',
  'version'=>'test','assets'=>'/','routeRoot'=>'/apps/nextgallery','galleryUrl'=>'/gallery','accountUrl'=>'/processing','cspNonce'=>'test'];
 include 'templates/ai-standalone.php';`});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE,headless:true});
 }catch(error){
  if(process.env.REQUIRE_BROWSER_TESTS==='1')throw error;
  t.skip(error.message);return;
 }
 try{
  const page=await browser.newPage({viewport:{width:1360,height:840}});
  page.setDefaultTimeout(5000);
  const errors=[],writes=[];
  page.on('pageerror',error=>errors.push(error.message));
  const stages=['descriptions','ocr','embeddings','faces','audio'];
  const pipelines=Object.fromEntries(stages.map(task=>[task,{online:true,state:'finished',last_run:{seconds:4,processed:10}}]));
  Object.assign(pipelines.descriptions,{state:'running',current:{path:'Fotos/Beispiel.jpg'}});
  Object.assign(pipelines.ocr,{state:'paused',control:{paused:true}});
  const counts={total:10,done:7,changed:0,error:0,pending:3,publishing:0,ocr_done:3,ocr_pending:6,ocr_error:1};
  const data={
   config:{analysis_enabled:true,ocr_enabled:true,embedding_enabled:true,faces_enabled:true,audio_enabled:true,
    folders:['/Fotos'],folder_stages:{'/Fotos':stages},exclude_folders:[],description_count:7,ocr_count:3,
    schedule:{enabled:true,time:'03:00',timezone:'Europe/Vienna'}},
   status:{online:true,state:'running',pipelines},inventory:{counts},
   library:{folder:{counts},folders:[],files:[{file_id:1234,name:'Urlaub.mp4',mime:'video/mp4',has_audio:true}],next_offset:null},
   result:{available:true,metadata:{analysis:{audio:{text:'Test '.repeat(400)}}}}
  };
  await page.addInitScript(()=>{
   const schedule=window.setInterval;
   window.setInterval=(cb,ms,...args)=>ms===5000?(window.pollNow=cb,0):schedule(cb,ms,...args);
  });
  await page.route('**/*',route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(/^\/(css|js|img)\/[a-z0-9-]+\.(js|css|svg)$/.test(path))return route.fulfill({path:root+path});
   if(req.method()==='POST')writes.push(path);
   return route.fulfill({json:data[path.split('/').pop()]||{}});
  });
  await page.goto('https://gallery.test/#overview');
  const error=page.locator('#mai-ocr-progress button');
  await error.waitFor();
  for(const width of [1360,1100,768,390,320]){
   await page.setViewportSize({width,height:840});
   await assertPipelineRows(page,assert.ok);
  }
  const details=page.locator('[data-task-details=ocr]');
  await details.click();
  await error.focus();
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/account/status')),page.evaluate(()=>window.pollNow())]);
  await page.waitForFunction(()=>document.querySelector('#mai-ocr-details')?.hidden===false);
  assert.equal(await error.evaluate(e=>document.activeElement===e),true);
  await error.click();
  const toggle=page.locator('#mai-user-toggle-filters');
  await page.locator('#mai-user-file-list .mai-user-file button').waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await toggle.locator('strong').innerText(),'1');
  await toggle.click();
  assert.equal(await page.locator('#mai-user-ocr-filter').inputValue(),'error');
  await toggle.click();
  const progress=page.locator('.mai-user-file details.mai-user-badges');
  assert.equal(await progress.locator('.mai-status-list').isVisible(),false);
  await progress.locator('summary').click();
  await page.evaluate(()=>window.pollNow());
  assert.equal(await progress.locator('.mai-status-list').isVisible(),true);
  assert.equal(await progress.locator('[data-badge-state]').count(),5);
  await page.locator('.mai-user-file button').click();
  await page.locator('#mai-user-result-content h4').first().waitFor();
  for(const [width,height] of [[320,640],[844,320]]){
   await page.setViewportSize({width,height});
   const info=await page.locator('#mai-user-result').evaluate(dialog=>{
    const scroller=dialog.querySelector('.mai-dialog-body'),close=dialog.querySelector('#mai-user-result-close');
    const before=close.getBoundingClientRect();
    scroller.scrollTop=scroller.scrollHeight;
    return {scrolled:scroller.scrollTop>0,stable:close.getBoundingClientRect().top===before.top,
     hit:close.contains(document.elementFromPoint(before.x+before.width/2,before.y+before.height/2))};
   });
   assert.deepEqual(info,{scrolled:true,stable:true,hit:true});
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#mai-user-result').isVisible(),false);
  await page.setViewportSize({width:320,height:640});
  await page.evaluate(()=>location.hash='selection');
  await page.locator('[data-pick-folder=folders]').click();
  const buttons=await page.locator('#mai-user-folder-picker .mai-actions button').evaluateAll(nodes=>nodes.map(el=>{
   const rect=el.getBoundingClientRect();
   return rect.width>=90&&rect.height>=44&&rect.height<=64&&rect.bottom<=innerHeight;
  }));
  assert.deepEqual(buttons,[true,true]);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
