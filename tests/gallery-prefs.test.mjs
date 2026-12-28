import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryFixture} from './helpers/gallery-browser.mjs';

test('A gallery draft survives Escape and the close button until explicitly discarded',async t=>{
 const fixture=await galleryFixture(t,{width:320,height:640});if(!fixture)return;
 const {page,state}=fixture;
 const editor=page.locator('#ch-gallery-editor'),discard=page.locator('#ch-gallery-discard');
 await page.locator('[data-view=settings]').click();
 await page.locator('#ch-manage-galleries').click();
 await page.locator('#ch-new-gallery').click();
 await page.locator('#ch-gallery-edit-name').fill('Neue Reisen');
 await page.keyboard.press('Escape');
 await discard.waitFor();
 await page.locator('#ch-gallery-keep-editing').click();
 assert.equal(await page.locator('#ch-gallery-edit-name').inputValue(),'Neue Reisen');
 await editor.locator('.ch-dialog-close').click();
 await discard.waitFor();
 await page.locator('#ch-gallery-discard-ok').click();
 await editor.waitFor({state:'hidden'});
 assert.equal(state.settings.galleries.length,2);
 assert.equal(state.settings.createGallery,undefined);
 await page.locator('#ch-manage-galleries').click();
 await page.locator('#ch-new-gallery').click();
 assert.equal(await page.locator('#ch-gallery-edit-name').inputValue(),'');
 await page.keyboard.press('Escape');
 await editor.waitFor({state:'hidden'});
});

test('Local folder filtering leaves the selection intact and clears when entering a folder',async t=>{
 const fixture=await galleryFixture(t,{width:390,height:844});if(!fixture)return;
 const {page,state}=fixture;
 const folders=Array.from({length:10},(_,i)=>({name:'Österreich '+i,path:'/Österreich '+i}));
 let requests=0;
 await page.route('**/api/folders?**',route=>{
  requests++;
  return route.fulfill({json:{folders:new URL(route.request().url()).searchParams.get('path')==='/'?folders:[]}});
 });
 await page.locator('#ch-gallery-switch').click();
 await page.locator('.ch-gallery-choice').first().locator('button').last().click();
 await page.locator('#ch-add-root').click();
 const filter=page.locator('#ch-folder-filter');
 await filter.fill('Keine Treffer');
 await page.locator('#ch-folder-filter-empty').waitFor();
 assert.equal(await page.locator('#ch-folder-list button:visible').count(),0);
 await filter.fill('österreich 5');
 const result=page.locator('#ch-folder-list button:visible');
 assert.equal(await result.count(),1);
 assert.equal(requests,1);
 await result.click();
 await filter.waitFor({state:'hidden'});
 assert.equal(await filter.inputValue(),'');
 await page.locator('#ch-select-folder').click();
 assert.deepEqual(await page.locator('#ch-roots .ch-root span').allTextContents(),['/Synthetic','/Österreich 5']);
 await page.keyboard.press('Escape');
 await page.locator('#ch-gallery-discard-ok').click();
 assert.deepEqual(state.settings.roots,['/Synthetic']);
});

test('A long gallery list can be filtered without changing the active gallery',async t=>{
 const fixture=await galleryFixture(t,{width:320,height:640});if(!fixture)return;
 const {page,state}=fixture;
 const more=Array.from({length:9},(_,i)=>({id:'extra'+i,name:'Reise '+i,roots:['/Reise'+i]}));
 state.settings.galleries.unshift(...more);
 await page.reload();
 await page.locator('.ch-tile:not([disabled])').first().waitFor();
 await page.locator('#ch-gallery-switch').click();
 const search=page.locator('#ch-gallery-filter');
 assert.equal(await search.evaluate(el=>el.getBoundingClientRect().top>=0),true);
 await search.fill('Reise 7');
 assert.equal(await page.locator('#ch-gallery-list button.ch-gallery-select:visible strong').textContent(),'Reise 7');
 await search.fill('Keine Treffer');
 await page.locator('#ch-gallery-filter-empty').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('#ch-gallery-switch').click();
 assert.equal(await search.inputValue(),'');
 assert.equal(await page.locator('.ch-gallery-select:visible').count(),11);
 assert.equal(state.settings.activeGallery,'default');
});

test('Offline preferences explain the local scope and leave server settings unchanged',async t=>{
 const fixture=await galleryFixture(t);if(!fixture)return;
 const {page,state}=fixture;
 await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
 await page.locator('[data-view=settings]').click();
 const status=page.locator('#ch-settings-status');
 await status.filter({hasText:'Offline gelten Änderungen'}).waitFor();
 await page.locator('#ch-settings-view [data-control=ch-order] [data-value=asc]').click();
 await page.locator('#ch-settings-view [data-control=ch-order] [data-value=asc][aria-checked=true]').waitFor();
 assert.equal(await status.getAttribute('data-state'),'offline');
 assert.equal(state.settings.order,'desc');
});
