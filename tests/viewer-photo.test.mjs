import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryFixture} from './helpers/gallery-browser.mjs';

const original={
 contentType:'image/svg+xml',
 body:'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="#08745b"/></svg>'
};
const ready=(page,width)=>page.waitForFunction(w=>document.querySelector('#ch-viewer-media img')?.naturalWidth===w,width);

test('Opening a photo keeps its grid preview until the original decodes, even when paging quickly',async t=>{
 const fixture=await galleryFixture(t,{total:3,width:390,height:844});if(!fixture)return;
 const {page,state}=fixture,requests=[];
 let release;
 const gate=new Promise(resolve=>release=resolve);
 await page.route('**/original/*',async route=>{
  const id=Number(route.request().url().split('/').pop());
  requests.push(id);
  if(id===3)await gate;
  await route.fulfill(original);
 });
 try{
  await page.locator('.ch-tile[data-id="3"]').click();
  await ready(page,400);
  assert.match(await page.locator('#ch-viewer-media img').getAttribute('src'),/preview\/3\?size=384&/);
  await page.locator('#ch-viewer-next').click();
  await ready(page,1600);
  assert.deepEqual(requests,[3,2]);
  release();
  await page.waitForLoadState('networkidle');
  assert.match(await page.locator('#ch-viewer-media img').getAttribute('src'),/original\/2$/);
  assert.equal(await page.locator('#ch-viewer-media img').getAttribute('alt'),'Synthetic 2.png');
  assert(!state.requests.some(url=>url.includes('size=1024')));
  await page.locator('#ch-viewer-close').click();
  assert.equal(await page.locator('#ch-viewer-media img').count(),0);
 }finally{release();}
});

test('An undecodable original leaves the preview visible and the original link available',async t=>{
 const fixture=await galleryFixture(t,{total:1});if(!fixture)return;
 const {page}=fixture;
 await page.route('**/original/*',route=>route.fulfill({contentType:'image/jpeg',body:'invalid image'}));
 await page.locator('.ch-tile[data-id]').first().click();
 await page.locator('#ch-viewer-date').getByText(/Original nicht verfügbar/).waitFor();
 await ready(page,400);
 assert.match(await page.locator('#ch-original').getAttribute('href'),/original\/1$/);
});

test('Saved galleries open their local image without requesting originals or additional previews',async t=>{
 const fixture=await galleryFixture(t,{total:1,persistBlobs:true});if(!fixture)return;
 const {page,state}=fixture;
 await page.locator('[data-view=offline]').first().click();
 await page.locator('#ch-pin').click();
 await page.waitForFunction(()=>!document.getElementById('ch-show-saved').disabled);
 const mark=state.requests.length;
 await page.locator('#ch-show-saved').click();
 await page.locator('.ch-tile[data-id]').first().click();
 await ready(page,400);
 assert.match(await page.locator('#ch-viewer-media img').getAttribute('src'),/^blob:/);
 assert.equal(await page.locator('#ch-original').isVisible(),false);
 assert.deepEqual(state.requests.slice(mark).filter(url=>/\/(original|preview)\//.test(url)),[]);
});
