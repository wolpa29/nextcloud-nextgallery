import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryFixture} from './helpers/gallery-browser.mjs';

// A control can be "visible" to the browser while clipped by its dialog or dock.
async function assertReachable(page,selector){
 const control=page.locator(selector);
 await control.waitFor();
 const visible=await control.evaluate(el=>{
  const r=el.getBoundingClientRect();
  const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1&&el.contains(top);
 });
 assert(visible,selector+' should be on screen and unobstructed without scrolling');
}

test('Long folder lists leave the picker, add and save buttons reachable through rotation',async t=>{
 const fixture=await galleryFixture(t,{width:320,height:640});if(!fixture)return;
 const {page}=fixture;
 const folders=Array.from({length:36},(_,index)=>({name:'Sommer '+index,path:'/Sommer '+index}));
 await page.route('**/api/folders?**',route=>route.fulfill({json:{folders}}));
 await page.locator('#ch-gallery-switch').click();
 await page.locator('#ch-new-gallery').click();
 await page.locator('#ch-gallery-edit-name').fill('Fotos');
 for(const [width,height] of [[320,640],[844,390],[390,340]]){
  await page.setViewportSize({width,height});
  await page.locator('#ch-add-root').click();
  const list=page.locator('#ch-folder-list button');
  await list.last().waitFor();
  await page.locator('#ch-folder-dialog').evaluate(d=>Promise.all(d.getAnimations().map(a=>a.finished)));
  await assertReachable(page,'#ch-select-folder');
  await list.last().click();
  await page.locator('#ch-folder-path').filter({hasText:'/Sommer 35'}).waitFor();
  await assertReachable(page,'#ch-folder-dialog .ch-dialog-close');
  await assertReachable(page,'#ch-select-folder');
  await page.locator('#ch-select-folder').click();
  await assertReachable(page,'#ch-add-root');
  await assertReachable(page,'#ch-save-gallery');
 }
 assert.equal(await page.locator('#ch-roots .ch-root').count(),1);
 assert.equal(await page.locator('#ch-gallery-edit-name').inputValue(),'Fotos');
});

test('Daily periods are distinguishable and jump to the right date after the gallery resizes',async t=>{
 const fixture=await galleryFixture(t,{width:390,height:844});if(!fixture)return;
 const {page,state}=fixture;
 const groups=state.items.map((item,index)=>{
  const key='2026-10-'+(29-index);
  item.date={...item.date,date:key,sort:key,period:key};
  return {key,count:1};
 });
 state.settings.grouping='day';
 await page.route('**/api/summary?**',route=>route.fulfill({json:{settings:state.settings,total:groups.length,videos:0,groups}}));
 await page.reload();
 await page.locator('#ch-period').click();
 const buttons=page.locator('#ch-rail button');
 await buttons.first().waitFor();
 assert.equal(new Set(await buttons.allTextContents()).size,groups.length);
 await page.setViewportSize({width:980,height:590});
 await page.waitForFunction(()=>document.querySelector('.ch-tile')?.clientWidth>180);
 await buttons.nth(4).click();
 const current=page.locator('#ch-rail [aria-current=true]');
 await page.waitForFunction(key=>document.querySelector('#ch-rail [aria-current=true]')?.dataset.period===key,groups[4].key);
 assert.equal(await current.count(),1);
});

test('A failed display preference is reported inside the modal and restores the selected option',async t=>{
 const fixture=await galleryFixture(t,{width:320,height:568});if(!fixture)return;
 const {page}=fixture;
 await page.route('**/api/settings?**',route=>route.fulfill({status:503,json:{error:'Speichern fehlgeschlagen'}}));
 await page.locator('#ch-display').click();
 const dialog=page.locator('#ch-display-dialog');
 await dialog.locator('[data-control=ch-density] [data-value="250"]').click();
 await dialog.getByRole('status').filter({hasText:'Nicht gespeichert'}).waitFor();
 assert.equal(await dialog.locator('[data-control=ch-density] [aria-checked=true]').getAttribute('data-value'),'180');
 await assertReachable(page,'#ch-display-dialog .ch-dialog-hint');
});

test('Short landscape navigation keeps settings feedback in view and People options dismiss with Escape',async t=>{
 const fixture=await galleryFixture(t,{width:844,height:390});if(!fixture)return;
 const {page}=fixture;
 await page.locator('[data-view=settings]').click();
 const settings=page.locator('#ch-settings-view');
 await settings.evaluate(el=>el.scrollTop=el.scrollHeight);
 await assertReachable(page,'#ch-settings-status');
 await assertReachable(page,'#ch-title');
 await page.locator('[data-view=people]').click();
 const menu=page.locator('#ch-people-options');
 for(const height of [390,320]){
  await page.setViewportSize({width:844,height});
  await menu.locator('summary').click();
  const panel=menu.locator('.ch-people-options-panel');
  await panel.waitFor();
  // Opening the menu scrolls it into view. Measure both edges in the same frame.
  const gap=await panel.evaluate(async el=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return el.getBoundingClientRect().top-el.parentElement.querySelector('summary').getBoundingClientRect().bottom;
  });
  assert.ok(Math.abs(gap-10)<=1,'Menu spacing at '+height+'px height was '+gap+'px');
  for(const id of ['ch-people-recognition','ch-people-share-sorting','ch-people-help-toggle','ch-people-reset'])await assertReachable(page,'#'+id);
  await menu.locator('summary').press('Escape');
  assert.equal(await menu.evaluate(el=>el.open),false);
  assert(await menu.locator('summary').evaluate(el=>document.activeElement===el));
 }
 await menu.locator('summary').click();
 await page.locator('#ch-title').click();
 assert.equal(await menu.evaluate(el=>el.open),false);
});

test('Actual gaps between sections, labels, fields and actions stay consistent as content wraps',async t=>{
 const fixture=await galleryFixture(t);if(!fixture)return;
 const {page}=fixture;
 const gap=async (first,second,expected)=>{
  const a=await page.locator(first).first().boundingBox(),b=await page.locator(second).first().boundingBox();
  assert.ok(a&&b,first+' and '+second+' must be laid out');
  const actual=b.y-a.y-a.height;
  assert.ok(Math.abs(actual-expected)<=1,first+' to '+second+' expected '+expected+'px, got '+actual);
 };
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:760});
  await page.locator('[data-view=settings]').click();
  const fieldGap=width<=700?16:20;
  await gap('#ch-manage-galleries','#ch-settings-view .ch-settings-group',fieldGap);
  await gap('#ch-settings-view [data-control=ch-order]','#ch-settings-view .ch-field:has([data-control=ch-grouping]) .ch-field-label',fieldGap);
  await gap('[for=ch-date-mode]','#ch-date-mode',8);
  await gap('#ch-date-mode','#ch-date-fallback',8);
  await gap('#ch-date-fallback','[for=ch-timezone]',fieldGap);
  await gap('[data-control=ch-appearance]','.ch-field:has([data-control=ch-language]) .ch-field-label',fieldGap);
  await page.locator('[data-view=offline]').click();
  await gap('#ch-offline-limit','#ch-offline-limit-note',8);
  await gap('#ch-offline-limit-note','#ch-pin',fieldGap);
  if(width<=700)await gap('#ch-pin','#ch-show-saved',10);
 }
});
