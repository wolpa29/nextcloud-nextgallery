import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryFixture} from './helpers/gallery-browser.mjs';

const original={contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="750"><rect width="100%" height="100%" fill="#225f60"/></svg>'};
async function setup(t,options={}){
 const f=await galleryFixture(t,{width:390,height:844,total:3,...options});
 if(!f)return;
 await f.page.route('**/original/*',r=>r.fulfill(original));
 await f.page.locator('.ch-tile[data-id="2"]').click();
 await f.page.waitForFunction(()=>document.querySelector('#ch-viewer-media img')?.naturalWidth===1000);
 return f.page;
}
async function drag(page,x1,y1,x2,y2){
 await page.mouse.move(x1,y1);
 await page.mouse.down();
 await page.mouse.move(x2,y2,{steps:5});
 await page.mouse.up();
}

test('Viewer pans a zoomed photo and swipes only when the photo fits',async t=>{
 const page=await setup(t);if(!page)return;
 const viewer=page.locator('#ch-viewer'),zoom=page.locator('#ch-viewer-zoom');
 assert.equal(await page.locator('#ch-viewer-position').textContent(),'2 / 3');
 await zoom.click();
 await drag(page,270,400,110,400);
 assert.match(await viewer.getAttribute('class'),/ch-zoomed/);
 assert.equal(await page.locator('#ch-viewer-name').textContent(),'Synthetic 2.png');
 assert.equal(await zoom.getAttribute('aria-label'),'Einpassen');
 await page.keyboard.press('0');
 await drag(page,270,400,110,400);
 await page.locator('#ch-viewer-name').getByText('Synthetic 1.png').waitFor();
 assert(await page.locator('#ch-viewer-next').isDisabled());
 await page.keyboard.press('ArrowLeft');
 await page.locator('#ch-viewer-name').getByText('Synthetic 2.png').waitFor();
 await page.mouse.click(180,420);
 assert.equal(await viewer.evaluate(el=>el.classList.contains('ch-focus-mode')),true);
 await page.keyboard.press('Tab');
 assert.equal(await viewer.evaluate(el=>el.classList.contains('ch-focus-mode')),false);
 await page.keyboard.press('Escape');
 assert.equal(await viewer.isVisible(),false);
});

for (const browserName of ['chromium','webkit'])test(browserName+': photo details and the gallery navigation remain usable through rotation',async t=>{
 const page=await setup(t,{browserName});if(!page)return;
 let calls=0;
 const description='Synthetic text '.repeat(130);
 await page.route('**/api/analysis/**',r=>{
  calls++;
  if(calls===1)return r.fulfill({status:503,json:{error:'Unavailable'}});
  return r.fulfill({json:{available:true,metadata:{analysis:{vision:{description,tags:['Park','See'],objects:['See']},ocr:{text:'<example>42</example>'}}}}});
 });
 assert.equal(calls,0);
 await page.locator('#ch-analysis>summary').click();
 await page.locator('#ch-analysis-body button').first().click();
 await page.locator('#ch-analysis-body .ch-analysis-tags').waitFor();
 assert.equal(await page.locator('#ch-analysis-body li').count(),2);
 assert.match(await page.locator('#ch-analysis-body').textContent(),/<example>42<\/example>/);
 assert.equal(await page.locator('#ch-viewer-detail').getByText('Synthetic 2.png').count(),1);
 for(const [width,height] of [[320,640],[844,390],[1366,800]]){
  await page.setViewportSize({width,height});
  const result=await page.evaluate(()=>{
   const inspector=document.querySelector('#ch-inspector').getBoundingClientRect();
   const picture=document.querySelector('#ch-viewer-media').getBoundingClientRect();
   const fits=picture.right<=inspector.left+1||picture.bottom<=inspector.top+1;
   const hit=['#ch-viewer-next','#ch-viewer-close','#ch-inspector-close','#ch-original','#ch-viewer-zoom'].every(sel=>{
    const button=document.querySelector(sel),r=button.getBoundingClientRect();
    return r.height>=44&&r.width>=44&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   });
   return {fits,hit};
  });
  assert.deepEqual(result,{fits:true,hit:true},String(width));
 }
 assert.equal(calls,2);
 await page.locator('#ch-inspector-close').click();
 assert.equal(await page.locator('#ch-inspector').isVisible(),false);
 assert.equal(await page.locator('#ch-analysis>summary').evaluate(el=>el===document.activeElement),true);
});

test('Paging and closing cancel stale analysis and remove the previous file details',async t=>{
 const page=await setup(t);if(!page)return;
 let release;
 const first=new Promise(resolve=>release=resolve);
 await page.route('**/api/analysis/**',async route=>{
  const id=new URL(route.request().url()).pathname.split('/').pop();
  if(id==='2')await first;
  await route.fulfill({json:{available:true,metadata:{analysis:{vision:{description:'Image '+id}}}}});
 });
 try{
  const request=page.waitForRequest(r=>r.url().includes('/analysis/2?'));
  await page.locator('#ch-analysis>summary').click();
  await request;
  await page.locator('#ch-viewer-next').click();
  await page.locator('#ch-analysis-body').getByText('Image 1').waitFor();
  release();
  await page.waitForLoadState('networkidle');
  assert.doesNotMatch(await page.locator('#ch-analysis-body').textContent(),/Image 2/);
  await page.locator('#ch-viewer-close').click();
  assert.equal(await page.locator('#ch-analysis-body').textContent(),'');
  assert.equal(await page.locator('#ch-viewer-detail').textContent(),'');
 }finally{release();}
});

test('Unsupported video keeps the original available for direct download and allows paging',async t=>{
 const items=[2,1].map(id=>({
  id,name:id===2?'Urlaub 2008.wmv':'Bild.png',kind:id===2?'video':'image',etag:'synthetic',
  path:'/Synthetic/file',date:{date:'2026-10-20',sort:'2026-10-20',period:'2026-10-20',source:'filename',precision:'day'},metadata:{}
 }));
 const f=await galleryFixture(t,{items,width:320,height:640});if(!f)return;
 const {page}=f;
 await page.route('**/original/2',route=>route.fulfill({contentType:'video/x-ms-wmv',body:'synthetic unplayable media'}));
 await page.route('**/original/1',route=>route.fulfill(original));
 await page.locator('.ch-tile[data-id="2"]').click();
 const download=page.getByRole('link',{name:'Original herunterladen'});
 await download.waitFor();
 assert.match(await page.locator('#ch-viewer-media [role=status]').textContent(),/Videoplayer/);
 assert.match(await page.locator('#ch-original').getAttribute('href'),/original\/2$/);
 assert.equal(await download.getAttribute('href'),await page.locator('#ch-original').getAttribute('href'));
 assert.equal(await download.getAttribute('download'),items[0].name);
 await download.click({trial:true});
 await page.locator('#ch-viewer-next').click();
 await page.locator('#ch-viewer-media img').waitFor();
 assert.equal(await download.count(),0);
 assert.match(await page.locator('#ch-original').getAttribute('href'),/original\/1$/);
});
