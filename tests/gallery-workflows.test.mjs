import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {galleryFixture,ROOT} from './helpers/gallery-browser.mjs';

test('Small-screen gallery editor keeps its draft, wraps long folder names and reports failed saves inside the dialog', async t=>{
 const f=await galleryFixture(t,{width:320,height:740});if(!f)return;
 const {page}=f;
 const name='Urlaub'.repeat(20);
 await page.route('**/api/folders?**',route=>route.fulfill({json:{folders:[{name,path:'/'+name}]}}));
 await page.locator('#ch-gallery-switch').click();
 await page.locator('#ch-new-gallery').click();
 const input=page.locator('#ch-gallery-edit-name');
 await input.fill('   ');await input.press('Enter');
 await page.locator('#ch-gallery-editor [role=alert]').getByText(/Galerienamen/).waitFor();
 await input.fill('Meine Reisen');
 await page.locator('#ch-add-root').click();
 const folder=page.locator('#ch-folder-list button');
 await folder.waitFor();
 assert(await folder.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await folder.click();await page.locator('#ch-select-folder').click();
 await page.route('**/api/settings?**',route=>route.fulfill({status:400,json:{error:'Ordner nicht verfügbar.'}}));
 await input.press('Enter');
 await page.locator('#ch-gallery-editor [role=alert]').filter({hasText:'Ordner nicht verfügbar.'}).waitFor();
 assert.equal(await input.inputValue(),'Meine Reisen');
 assert.equal(await page.locator('#ch-roots .ch-root span').textContent(),'/'+name);
 assert(await page.locator('#ch-save-gallery').isEnabled());
});

test('Browser history, full time zone list, keyboard controls and mobile dock remain usable',async t=>{
 const f=await galleryFixture(t,{width:320,height:740});if(!f)return;
 const {page,state}=f;
 await page.locator('[data-view=settings]').click();
 assert(await page.locator('.ch-sidebar [data-view]').evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)));
 assert(await page.locator('#ch-timezone option').count()>300);
 await page.locator('#ch-timezone').selectOption('Pacific/Auckland');
 await page.locator('#ch-settings-status').filter({hasText:'Einstellungen gespeichert.'}).waitFor();
 assert.equal(state.settings.timezone,'Pacific/Auckland');
 const switcher=page.locator('[data-control=ch-appearance] [data-value=light]');
 await switcher.press('ArrowRight');
 await page.locator('[data-appearance=dark]').waitFor();
 await page.locator('[data-view=offline]').click();
 await page.goBack();
 await page.locator('#ch-settings-view').waitFor();
 assert.equal(await page.locator('[data-view=settings]').getAttribute('aria-current'),'page');
 await page.goForward();
 await page.locator('#ch-offline-view').waitFor();
 await page.goBack();await page.goBack();
 await page.locator('#ch-timeline-view').waitFor();
});

test('Search cancels obsolete queries and resolves incompatible image and speech filters',async t=>{
 const f=await galleryFixture(t);if(!f)return;
 const {page,state}=f;
 const requests=[];
 await page.route('**/api/search?**',route=>{
  requests.push(new URL(route.request().url()).searchParams);
  return route.fulfill({json:{items:state.items.slice(0,1),more:false,search_token:'page1'}});
 });
 await page.locator('#ch-header-search').click();
 await page.locator('#ch-search-view [data-kind=image]').click();
 const input=page.locator('#ch-search-query');
 await input.fill('Urlaub');await input.press('Enter');
 await page.locator('.ch-search-tile').waitFor();
 await page.locator('#ch-search-audio-only').check();
 await page.locator('.ch-search-tile').waitFor();
 assert.equal(requests.at(-1).get('kind'),'video');
 assert.equal(requests.at(-1).get('source'),'audio');
 await input.fill('');assert.equal(await page.locator('.ch-search-tile').count(),0);
 await page.locator('#ch-search-view [data-kind=image]').click();
 assert(!await page.locator('#ch-search-audio-only').isChecked());
});

test('Portable export includes only the selected collection and runs independently of the online UI',async t=>{
 // The export includes translated help text. Use a unique marker for the other gallery.
 const otherGalleryName='PRIVATE_GALLERY_7f31';
 const f=await galleryFixture(t,{width:390,height:844,otherGalleryName});if(!f)return;
 const {page,state}=f;
 await page.locator('[data-view=offline]').click();
 const limit=page.locator('#ch-offline-limit');
 for(const value of ['','0','1.5','5001']){
  await limit.fill(value);await page.locator('#ch-pin').click();
  assert.equal(await limit.evaluate(el=>el.checkValidity()),false);
 }
 assert.equal(state.requests.filter(path=>path.includes('/offline')).length,0);
 await limit.fill('2');await page.locator('#ch-pin').click();
 await page.waitForFunction(()=>!document.getElementById('ch-export').disabled);
 await page.evaluate(()=>{
  document.querySelector('#ch-analysis-body').textContent='PRIVATE_ANALYSIS';
  document.querySelector('#ch-people-grid').textContent='PRIVATE_PERSON';
  document.querySelector('#ch-ai-view').innerHTML='<iframe title="PRIVATE_PROCESSING"></iframe>';
 });
 const download=page.waitForEvent('download');await page.locator('#ch-export').click();
 const html=readFileSync(await (await download).path(),'utf8');
 assert.equal(state.settings.galleries[1].name,otherGalleryName);
 const collections=await page.evaluate(source=>{
  const root=new DOMParser().parseFromString(source,'text/html').getElementById('nextgallery');
  const ctx=JSON.parse(root.dataset.context);
  return [ctx.settings.galleries,ctx.meta.settings.galleries];
 },html);
 for(const galleries of collections)assert.deepEqual(galleries,[state.settings.galleries[0]]);
 for(const word of ['PRIVATE_ANALYSIS','PRIVATE_PERSON','PRIVATE_PROCESSING',otherGalleryName,'/Other','synthetic-account','synthetic-tests']){
  assert(!html.includes(word),word);
 }
 const link=page.locator('#ch-download-file');
 assert(await link.isVisible());
 await page.locator('#ch-offline-gallery').selectOption('other');
 await page.waitForFunction(()=>!document.getElementById('ch-offline-gallery').disabled);
 assert(await link.isHidden());
 assert.equal(await link.getAttribute('href'),null);
 const onlineRequests=[];
 page.on('request',req=>{if(req.url().startsWith('http'))onlineRequests.push(req.url());});
 await page.context().setOffline(true);
 await page.goto('about:blank');
 await page.setContent(html);
 await page.locator('.ch-tile[data-id]').first().waitFor();
 assert.equal(await page.locator('.ch-tile[data-id]').count(),2);
 assert(await page.locator('[data-view=people]').isHidden());
 await page.locator('#ch-header-search').click();
 assert(await page.locator('#ch-search-audio-only').isHidden());
 await page.locator('#ch-search-query').fill('Synthetic');await page.locator('#ch-search-query').press('Enter');
 await page.locator('.ch-search-tile').first().waitFor();
 assert.equal(await page.locator('.ch-search-tile').count(),2);
 await page.locator('#ch-search-view [data-kind=video]').click();
 await page.locator('#ch-search-status').filter({hasText:'Keine Treffer'}).waitFor();
 assert.equal(await page.locator('.ch-search-tile').count(),0);
 await page.locator('[data-view=map]').click();await page.locator('#ch-map.leaflet-container').waitFor();
 assert.deepEqual(onlineRequests,[]);
});

test('Offline service worker never falls back to another saved gallery',async()=>{
 let receive;
 const self={location:new URL('https://gallery.test/apps/nextgallery/sw.js'),addEventListener:(type,fn)=>{if(type==='fetch')receive=fn;}};
 const names=['nextgallery-shell-first','nextgallery-shell-second'];
 const caches={keys:async()=>names,open:async name=>({match:async()=>new Response(name)})};
 runInNewContext(readFileSync(ROOT+'/frontend/sw.js','utf8'),{self,caches,URL,Response,fetch:async()=>{throw Error('offline');}});
 self.clients={get:async id=>({url:new URL('offline?collection='+id,self.location).href})};
 const get=(path,clientId='')=>new Promise(resolve=>receive({clientId,request:{method:'GET',url:new URL(path,self.location).href},respondWith:resolve}));
 assert.equal(await (await get('offline?collection=second')).text(),names[1]);
 assert.equal((await get('offline?collection=missing')).status,503);
 assert.equal((await get('offline')).status,409);
 for(const asset of ['js/main.js','css/main.css','js/map.js']){
  assert.equal(await (await get(asset+'?v=2&collection=second')).text(),names[1]);
  assert.equal(await (await get(asset+'?v=1','second')).text(),names[1]);
  assert.equal((await get(asset+'?v=1&collection=missing')).status,503);
  assert.equal((await get(asset+'?v=1')).status,409);
 }
 names.pop();
 assert.equal(await (await get('offline')).text(),names[0]);
});
