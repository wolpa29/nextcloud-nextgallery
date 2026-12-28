import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryFixture} from './helpers/gallery-browser.mjs';

test('Large daily galleries jump to one day in another year and remember it after rotation', async t=>{
 const fixture=await galleryFixture(t,{total:160,width:320,height:640});if(!fixture)return;
 const {page,state}=fixture;
 const groups=state.items.map((item,index)=>{
  const key=index===116?'2025-11-00':new Date(Date.UTC(2026,1,25-index)).toISOString().slice(0,10);
  item.date={...item.date,date:key,sort:key,period:key};
  return {key,count:1};
 });
 state.settings.grouping='day';
 await page.route('**/api/summary?**',route=>route.fulfill({json:{settings:state.settings,total:groups.length,videos:0,groups}}));
 await page.reload();
 await page.locator('#ch-period').click();
 await page.locator('#ch-period-year').selectOption('2025');
 await page.locator('#ch-period-month').selectOption('2025-11');
 assert.equal(await page.locator('#ch-rail button').count(),30);
 assert.equal(await page.locator('#ch-period-month option:checked').innerText(),'November');
 assert.equal(await page.locator('#ch-rail .ch-weekday').count(),7);
 assert.equal(await page.locator('#ch-rail .ch-day-unknown').innerText(),'November 2025');
 assert.equal(await page.locator('#ch-rail .ch-day-empty').count(),1);
 assert.equal(await page.locator('[data-period="2025-11-18"]').innerText(),'18');
 assert.ok(await page.locator('#ch-period-dialog').evaluate(el=>el.clientWidth>=el.scrollWidth-1));
 await page.setViewportSize({width:844,height:320});
 await page.waitForFunction(()=>document.querySelector('.ch-tile')?.clientWidth>180);
 await page.locator('[data-period="2025-11-18"]').click();
 await page.waitForFunction(()=>document.querySelector('#ch-rail [aria-current=true]')?.dataset.period==='2025-11-18');
 await page.locator('#ch-period').click();
 assert.equal(await page.locator('#ch-period-month').inputValue(),'2025-11');
 assert.equal(await page.locator('#ch-rail [aria-current=true]').count(),1);
});

for (const browserName of ['chromium','webkit']) {
 test(browserName+': search examples, a single filter request, empty results and keyboard return to the map',async t=>{
  const fixture=await galleryFixture(t,{browserName,width:390,height:844});if(!fixture)return;
  const {page,state}=fixture,queries=[];
  await page.route('**/api/search?**',route=>{
   const args=new URL(route.request().url()).searchParams;
   queries.push([args.get('query'),args.get('kind')]);
   return route.fulfill({json:{items:args.get('kind')==='video'?[]:state.items,more:false,embedding_state:'disabled',index_state:'ready'}});
  });
  await page.locator('[data-view=map]').click();
  await page.locator('#ch-map.leaflet-container').waitFor();
  await page.locator('#ch-header-search').click();
  const input=page.locator('#ch-search-query');
  assert.equal(await input.evaluate(el=>el===document.activeElement),true);
  await page.locator('[data-search-example]').last().click();
  await page.locator('.ch-search-tile').first().waitFor();
  assert.equal(await input.inputValue(),'Berge');
  await page.locator('#ch-search-view [data-kind=video]').click();
  await page.locator('#ch-reset-search').waitFor();
  assert.equal(queries.length,2);
  assert.deepEqual(queries[1],['Berge','video']);
  await page.locator('#ch-reset-search').click();
  assert.equal(await input.inputValue(),'');
  await input.fill('Test');
  await input.press('Escape');
  assert.equal(await input.inputValue(),'');
  await input.press('Escape');
  await page.locator('#ch-map-view').waitFor();
  assert.equal(await page.locator('#ch-header-search').evaluate(el=>el===document.activeElement),true);
 });

 test(browserName+': one map point can be located and opened on a narrow phone', async t=>{
  const fixture=await galleryFixture(t,{browserName,width:320,height:640});if(!fixture)return;
  const {page,state}=fixture;
  state.items[0].metadata.gps=[47.8,13.04];
  await page.locator('[data-view=map]').click();
  await page.locator('#ch-map-fit').waitFor();
  await page.locator('#ch-map-reset').click();
  await page.locator('#ch-map-fit').click();
  await page.locator('.ch-map-pin').click();
  await page.locator('.ch-map-popup button').waitFor();
  assert.equal(await page.locator('.ch-map-popup strong').textContent(),state.items[0].name);
  assert.ok(await page.locator('.ch-map-popup button').evaluate(el=>{
   const rect=el.getBoundingClientRect(),map=el.closest('#ch-map').getBoundingClientRect();
   return rect.height>=44&&rect.left>=map.left&&rect.right<=map.right;
  }));
  await page.locator('.ch-map-popup button').click();
  await page.locator('#ch-viewer[open]').waitFor();
  await page.locator('#ch-viewer-close').click();
  assert.equal(await page.locator('#ch-map-view').isVisible(),true);
 });
}

test('Compact landscape mode leaves at least half the phone height for the photo grid',async t=>{
 const fixture=await galleryFixture(t,{width:844,height:320});if(!fixture)return;
 const {page}=fixture;
 const first=await page.locator('.ch-tile[data-id]').first().boundingBox();
 assert.ok(first.y<=160,JSON.stringify(first));
 for(const size of [{width:320,height:640},{width:390,height:844},{width:1366,height:850}]){
  await page.setViewportSize(size);
  const clipped=await page.locator('#ch-top button:visible,#ch-timeline-view .ch-toolbar button:visible,.ch-sidebar [data-view]:visible').evaluateAll(nodes=>
   nodes.filter(el=>el.clientWidth<el.scrollWidth-2||el.offsetHeight<44||el.getBoundingClientRect().right>innerWidth+1).map(el=>el.outerHTML.slice(0,100)));
  assert.deepEqual(clipped,[]);
 }
});
