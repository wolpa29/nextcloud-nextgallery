import {tr,locale} from './i18n.mjs';
import {layout,visible,localSummary,groupKey} from './layout.mjs';
import {progressiveSearch} from './search.mjs';
import {openStore,readCollection,readMeta,readBlob,beginCollection,stageItem,commitCollection,discardCollection,clear} from './offline.mjs';
import {createPeopleController} from './faces.mjs';
import {createTimelinePager,photoGestures} from './viewer.mjs';
const root=document.getElementById('nextgallery');
if(root) start().catch(e=>{const m=root.querySelector('#ch-message');m.hidden=false;m.textContent=e.message||tr('NextGallery konnte nicht gestartet werden.');});
async function start(){
 const ctx=JSON.parse(root.dataset.context),$=id=>root.querySelector('#'+id),base=ctx.base.replace(/\/$/,'');
 // Export only the initial template, never the active viewer, people or processing UI.
 const exportShell=ctx.portable?null:root.cloneNode(true);
 root.addEventListener('keydown',event=>{
  if(event.key!=='Tab')return;
  const dialog=event.target.closest('dialog[open]');if(!dialog)return;
  const controls=[...dialog.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')]
   .filter(control=>!control.disabled&&control.tabIndex>=0&&control.getClientRects().length&&!control.closest('[hidden],[inert]'));
  const first=controls[0],last=controls.at(-1);if(!first)return;
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 });
 // The virtual keyboard can shrink the visible area without resizing CSS vh units.
 const viewport=window.visualViewport;
 function syncDialogViewport(){
  if(!viewport||viewport.scale!==1||innerHeight-viewport.height<2){
   for(const name of ['top','bottom','height'])root.style.removeProperty('--visible-'+name);
   return;
  }
  root.style.setProperty('--visible-top',viewport.offsetTop+'px');
  root.style.setProperty('--visible-bottom',Math.max(0,innerHeight-viewport.height-viewport.offsetTop)+'px');
  root.style.setProperty('--visible-height',viewport.height+'px');
 }
 viewport?.addEventListener('resize',syncDialogViewport);
 viewport?.addEventListener('scroll',syncDialogViewport);
 syncDialogViewport();
 const icons={
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  resetSearch:'<path d="m6 6 12 12M6 18 18 6"/>',
  locate:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
  world:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  shield:'<path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z"/><path d="m9 12 2 2 4-5"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  date:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M7 15h3"/>',
  contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18A9 9 0 0 0 12 3" fill="currentColor"/>',
  share:'<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6-4m-6 7 6 4"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 3-3 2-3 5M12 17h.01"/>',
  reset:'<path d="M3 6h18M9 6V3h6v3m4 0-1 13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 5v5m4-5v5"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  forward:'<path d="m9 6 6 6-6 6"/>',
  edit:'<path d="m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z"/>',
  people:'<circle cx="12" cy="8" r="4"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/>',processing:'<path d="m10 3 2.5 7.5L20 13l-7.5 2.5L10 23l-2.5-7.5L1 13l6.5-2.5Z"/><path d="M19 1v6m-3-3h6"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',gallery:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="16" cy="8" r="1.5"/><path d="m4 18 5-7 6 7 3-4 3 4"/>',map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',settings:'<path d="M4 7h16M4 17h16M8 4v6m8 4v6"/>',refresh:'<path d="M20 10a8 8 0 1 0-2 8M20 3v7h-7"/>',folder:'<path d="M3 7V4h7l2 3h9v13H3Z"/>',play:'<path d="m8 4 12 8-12 8Z"/>'};
 const icon=name=>`<svg class="ch-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.gallery}</svg>`;
 root.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
 let preferenceWork=Promise.resolve(),settingsRevision=0,savingGallery=false,folderRequest=0;const pendingPreferences=new Map();
 let limitSource=null;
 let settings=ctx.settings,cacheKey=ctx.cacheKey,db=null,offlineItems=[],offlineMeta=null,offlineMode=ctx.offline||!navigator.onLine;
 let summary=null,view='timeline',kind='',version=0,geometry=null,frame=0,blocks=new Map(),pending=[],inflight=0,rendered=new Map(),urls=new Map(),collectionIds=new Set(),localGroups=new Map();
 const positions=new Map(),mapViews=new Map();let switching=false,creatingGallery=false;
 let aiFrame=null,mapGeneration=0,mapLoading=false,mapOffset=0,mapMore=true;
 const hintKey='nextgallery-ai-hint-'+(ctx.accountKey||ctx.cacheKey);let hintDismissed=false;
 try{hintDismissed=localStorage.getItem(hintKey)==='hidden';}catch{}
 $('ch-ai-hint-dismiss')?.addEventListener('click',()=>{hintDismissed=true;$('ch-ai-feature').hidden=true;try{localStorage.setItem(hintKey,'hidden');}catch{}});
 const tip=$('ch-ai-feature'),wideScreen=matchMedia('(min-width:1000px) and (min-height:640px)');
 function placeHint(){
  if(!tip)return;
  if(wideScreen.matches)$('ch-nav-tip').append(tip);
  else $('ch-timeline-view').prepend(tip);
 }
 placeHint();wideScreen.addEventListener('change',placeHint);
 let loadGeneration=0,displayContext=null,viewerPager=null,viewerGeneration=0,viewerBusy=false;
 let scanning=false,persisting=0,pinning=false,exporting=false,pinCancel=false,mapHandle=null,currentItem=null,viewerList=[],folderPath='/',draftRoots=[...settings.roots];
 const peopleController=createPeopleController({root:$('ch-people-view'),dialogRoot:root,api:async(endpoint,options={})=>{const rootUrl=(window.NextGallerySession||window.OC)?.generateUrl?(window.NextGallerySession||window.OC).generateUrl('/apps/nextgallery/api/v1/'):(base+'/api/v1/');const url=rootUrl.replace(/\/+$/,'')+'/'+endpoint.replace(/^\/+/,'');const r=await fetch(url,{credentials:'same-origin',signal:options.signal,...options,headers:{'Content-Type':'application/json',requesttoken:(window.NextGallerySession||window.OC)?.requestToken||'',...options.headers}});if(r.redirected||r.status===401||r.status===403)throw new Error(tr('Die Sitzung ist abgelaufen. Bitte Nextcloud erneut öffnen.'));let data;try{data=await r.json();}catch{throw new Error(tr('Keine Verbindung zu Nextcloud.'));}if(!r.ok){const error=new Error(data.error||tr`Anfrage fehlgeschlagen (${r.status}).`);error.status=r.status;error.retryable=r.status===409;throw error;}return data;},base,getGallery:()=>settings.activeGallery||'default',tr,locale,openViewer:(item,list)=>openViewer(item,list),imageURL:item=>imageURL(item),previewUrl:detectionId=>{const rootUrl=(window.NextGallerySession||window.OC)?.generateUrl?(window.NextGallerySession||window.OC).generateUrl('/apps/nextgallery/api/v1/'):(base+'/api/v1/');return rootUrl.replace(/\/+$/,'')+'/subjects/preview/'+encodeURIComponent(detectionId)+'?gallery='+encodeURIComponent(settings.activeGallery||'default');}});
 const scroll=$('ch-scroll'),canvas=$('ch-canvas'),rail=$('ch-rail');
 function message(text,retry=null){
  const host=$('ch-message');host.replaceChildren(document.createTextNode(text));host.hidden=!text;
  if(retry){const button=document.createElement('button');button.type='button';button.textContent=tr('Erneut versuchen');button.onclick=()=>Promise.resolve(retry()).catch(handleError);host.append(button);}
 }
 function handleError(e){
  if($('ch-viewer').open){const status=$('ch-viewer-status');status.textContent=e.message||tr('Die Anfrage konnte nicht abgeschlossen werden.');status.hidden=false;}
  else {
   const dialog=root.querySelector('#ch-folder-dialog[open]')||root.querySelector('#ch-gallery-editor[open]');
   if(!dialog){message(e.message||tr('Die Anfrage konnte nicht abgeschlossen werden.'),e.retry);return;}
   let alert=dialog.querySelector('.ch-dialog-error');
   if(!alert){
    alert=document.createElement('p');alert.className='ch-dialog-error';alert.setAttribute('role','alert');
    const invalid=dialog.querySelector('[aria-invalid=true]');
    if(invalid)invalid.after(alert);else dialog.querySelector('.ch-dialog-body').append(alert);
   }
   alert.textContent=e.message||tr('Die Anfrage konnte nicht abgeschlossen werden.');
   alert.scrollIntoView({block:'nearest'});
  }
 }
 const on=(id,event,fn)=>$(id).addEventListener(event,e=>Promise.resolve(fn(e)).catch(handleError));
 async function api(path,options={}){
  const sep=path.includes('?')?'&':'?';path+=sep+'gallery='+encodeURIComponent(settings.activeGallery||'default');
  const r=await fetch(base+'/api/'+path,{credentials:'same-origin',...options,headers:{'Content-Type':'application/json',requesttoken:(window.NextGallerySession||window.OC)?.requestToken||'',...options.headers}});
  if(r.redirected||r.status===401||r.status===403)throw new Error(tr('Die Sitzung ist abgelaufen. Bitte Nextcloud erneut öffnen.'));
  let data;try{data=await r.json();}catch{throw new Error(tr('Keine Verbindung zu Nextcloud.'));}
  if(!r.ok){const error=new Error(data.error||tr`Anfrage fehlgeschlagen (${r.status}).`);error.status=r.status;error.retryable=r.status===409&&data.retryable===true;throw error;}return data;
 }
 function label(key){const [y,m,d]=key.split('-').map(Number);if(!m)return String(y);return new Intl.DateTimeFormat(locale,{year:'numeric',month:'long',...(d?{day:'numeric'}:{}),timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,d||1)));}
 function count(n){return new Intl.NumberFormat(locale).format(n);}
 function mediaCount(n){return tr`${count(n)} ${n===1?tr('Medium'):tr('Medien')}`;}
 function duration(n){return n==null?tr('Video'):`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`;}
 function preview(item){return base+`/preview/${item.id}?size=384&v=${encodeURIComponent(item.etag)}&collection=${cacheKey}`;}
 function original(item){return base+`/original/${item.id}`;}
 function discardDownload(){
  const link=$('ch-download-file');
  if(link.href.startsWith('blob:'))URL.revokeObjectURL(link.href);
  link.removeAttribute('href');link.hidden=true;
 }
 async function storage(){
  discardDownload();
  if(ctx.portable){offlineItems=ctx.items;offlineMeta=ctx.meta;collectionIds=new Set(offlineItems.map(i=>i.id));offlineStatus();return;}
  try{if(db)db.close();db=await openStore(cacheKey);offlineMeta=await readMeta(db);offlineItems=await readCollection(db);collectionIds=new Set(offlineItems.map(i=>i.id));}
  catch(e){db=null;offlineItems=[];offlineMeta=null;if(offlineMode)message(tr('Der lokale Speicher ist in diesem Browser nicht verfügbar.'));}
  offlineStatus();
 }
 function offlineStatus(){
  const busy=pinning||exporting||switching,empty=!offlineItems.length;
  const bytes=Number(offlineMeta?.bytes)||0;
  $('ch-offline-count').textContent=empty?tr('Noch keine Sammlung'):offlineItems.length===1?tr('1 Vorschau gespeichert'):tr`${count(offlineItems.length)} Vorschauen gespeichert`;
  const size=bytes<1048576?count(Math.ceil(bytes/1024))+' KB':new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(bytes/1048576)+' MB';
  const date=offlineMeta?.saved?new Date(offlineMeta.saved).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}):'';
  $('ch-offline-size').textContent=empty?tr('Wähle unten eine Galerie für unterwegs.'):tr`${size} von 300 MB`+(date?' · '+date:'');
  $('ch-offline-usage').hidden=empty;
  $('ch-offline-usage').value=bytes;
  $('ch-pin-label').textContent=tr(pinning?'Wird gespeichert …':empty?'Sammlung speichern':'Sammlung aktualisieren');
  $('ch-local-actions').hidden=empty||!!ctx.portable;
  $('ch-export').disabled=busy||empty||!!ctx.portable;
  $('ch-show-saved').disabled=busy||empty;
  $('ch-clear-offline').disabled=busy||empty||!!ctx.portable;
  $('ch-open-offline').hidden=empty||!!ctx.portable||switching;
 }
 function releaseUrls(){for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();}
 async function imageURL(item){
  if(ctx.portable)return ctx.blobs[item.id]||null;
  if(!offlineMode)return preview(item);
  if(urls.has(item.id))return urls.get(item.id);const b=db?await readBlob(db,item.id):null;if(!b)return null;const u=URL.createObjectURL(b);urls.set(item.id,u);return u;
 }
 async function worker(){
  if(!('serviceWorker'in navigator)||!window.isSecureContext)return null;
  try{
   const registration=await navigator.serviceWorker.register(base+'/sw.js',{scope:base+'/'});
   // A legacy /index.php URL may lie outside the canonical worker scope.
   // Wait for this registration to activate, not for the current page to be controlled.
   if(!registration.active){
    const pending=registration.installing||registration.waiting;
    if(!pending)return null;
    await new Promise((resolve,reject)=>{
     const done=()=>{clearTimeout(timer);pending.removeEventListener('statechange',changed);};
     const changed=()=>{if(pending.state==='activated'){done();resolve();}else if(pending.state==='redundant'){done();reject(new Error('worker redundant'));}};
     const timer=setTimeout(()=>{done();reject(new Error('worker activation timeout'));},5000);
     pending.addEventListener('statechange',changed);changed();
    });
   }
   return registration;
  }catch{return null;}
 }
 const registryKey='nextgallery-collections-'+(ctx.accountKey||ctx.cacheKey);
 function registered(){try{return JSON.parse(localStorage.getItem(registryKey)||'[]');}catch{return [];}}
 async function clearOld(){
  // Named galleries retain their saved collections when another gallery is opened.
  const keys=new Set(registered());keys.add(cacheKey);try{localStorage.setItem(registryKey,JSON.stringify([...keys]));}catch{}
 }
 async function persist(patch){
  if(offlineMode){settings={...settings,...patch};await load();return;}
  // The scan loop pauses while settings are saved so folder changes can take the index lock.
  let r;persisting++;try{for(let attempt=0;attempt<10;attempt++){try{r=await api('settings',{method:'PUT',body:JSON.stringify({settings:patch})});break;}catch(error){if(!error.retryable||attempt===9)throw error;await new Promise(resolve=>setTimeout(resolve,Math.min(750,150*(attempt+1))));}}}finally{persisting--;}
  if(r.settings.activeGallery!==settings.activeGallery){
   clearPresentation();discardDownload();summary=null;geometry=null;displayContext=null;
  }
  settings=r.settings;settingsRevision++;
  if(displayContext&&displayContext!==galleryContext()){clearPresentation();summary=null;geometry=null;displayContext=null;}
  if(cacheKey!==r.cacheKey){if(db){db.close();db=null;}releaseUrls();cacheKey=r.cacheKey;await clearOld();await storage();}
  updateSettings();
 }
 const displayHint=$('ch-display-dialog').querySelector('.ch-dialog-hint');
 const displayScope=displayHint.querySelector('span').textContent;
 const offlineScope=tr('Offline gelten Änderungen nur für diese Ansicht.');
 const preferenceHint=$('ch-settings-status').textContent;
 function preferenceStatus(text,state){
  const status=$('ch-settings-status');
  status.textContent=text;status.dataset.state=state;
  if($('ch-display-dialog').open){
   displayHint.dataset.state=state;
   displayHint.querySelector('span').textContent=text;
  }
 }
 function changePreference(key,value,{refresh=false,reload=false}={}){
  let stored=false;const token=Symbol(key);pendingPreferences.set(key,{value,token});updateSettings();
  if(!offlineMode)preferenceStatus(tr('Wird gespeichert …'),'saving');
  const task=preferenceWork.catch(()=>{}).then(async()=>{
   try{await persist({[key]:value});stored=true;if(refresh){searchGeneration++;searchRunner.cancel();searchToken=null;searchHistory=[];await load();}}
   finally{if(pendingPreferences.get(key)?.token===token)pendingPreferences.delete(key);updateSettings();}
  });
  preferenceWork=task;
  return task.then(async()=>{
   if(reload){await preferenceWork;location.reload();return;}
   if(!pendingPreferences.size&&!offlineMode)preferenceStatus(tr('Einstellungen gespeichert.'),'saved');
  },e=>{preferenceStatus(tr(stored?'Einstellungen gespeichert. Galerie konnte nicht aktualisiert werden.':'Nicht gespeichert. Bitte erneut versuchen.'),'error');throw e;});
 }
 function updateSettings(){
  const localStatus=$('ch-settings-status').dataset.state==='offline';
  $('ch-settings-scope').hidden=offlineMode;
  if(offlineMode&&!localStatus)preferenceStatus(offlineScope,'offline');
  if(!offlineMode&&localStatus)preferenceStatus(preferenceHint,'idle');
  const display={...settings,...Object.fromEntries([...pendingPreferences].map(([key,pending])=>[key,pending.value]))};
  $('ch-gallery-name').textContent=galleryName();$('ch-gallery-switch').title=galleryName();$('ch-appearance').value=display.appearance||'system';$('ch-language').value=display.language||'system';root.dataset.appearance=display.appearance||'system';
  $('ch-offline-gallery').replaceChildren();for(const g of settings.galleries||[]){const o=document.createElement('option');o.value=g.id;o.textContent=g.name==='Galerie'?tr('Galerie'):g.name;$('ch-offline-gallery').append(o);}$('ch-offline-gallery').value=settings.activeGallery;
  function syncSegmented(controlId,val){const seg=root.querySelectorAll(`.ch-segmented[data-control="${controlId}"]`);seg.forEach(group=>group.querySelectorAll('.ch-seg-btn').forEach(btn=>{const a=String(btn.dataset.value)===String(val);btn.classList.toggle('active',a);btn.setAttribute('role','radio');btn.setAttribute('aria-checked',a?'true':'false');btn.tabIndex=a?0:-1;}));}
  $('ch-grouping').value=display.grouping;$('ch-order').value=display.order;$('ch-density').value=display.tile;$('ch-date-mode').value=display.mode;
  $('ch-date-fallback').textContent=tr({folder:'Ordnername, sonst Aufnahmedaten',metadata:'Aufnahmedaten, sonst Dateiname oder Ordner',filename:'Dateiname, sonst Aufnahmedaten oder Ordner'}[display.mode]||'Ordnername, sonst Aufnahmedaten');
  if(![...$('ch-timezone').options].some(o=>o.value===display.timezone)){const option=document.createElement('option');option.value=option.textContent=display.timezone;$('ch-timezone').append(option);}$('ch-timezone').value=display.timezone;
  const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const useDevice=$('ch-use-timezone');
  useDevice.hidden=offlineMode||!deviceZone||display.timezone===deviceZone||![...$('ch-timezone').options].some(o=>o.value===deviceZone);
  useDevice.textContent=tr`Gerätezeitzone übernehmen · ${deviceZone?.replaceAll('_',' ')||''}`;
  $('ch-settings-current-gallery').textContent=tr`Aktiv · ${galleryName()}`;

  if(limitSource!==settings.activeGallery){
   $('ch-offline-limit').value=settings.offlineLimit;
   limitSource=settings.activeGallery;
  }
  offlineStatus();
  $('ch-offline-gallery').disabled=exporting||pinning||switching||!!ctx.portable;
  $('ch-offline-limit').disabled=pinning||offlineMode;
  $('ch-search-audio-only').closest('.ch-search-options').hidden=offlineMode;
  if(view==='search')syncSearchTools();
  if(offlineMode)$('ch-search-audio-only').checked=false;
  root.querySelector('[data-view=people]').hidden=offlineMode;
  $('ch-gallery-switch').disabled=exporting||pinning||switching||!!ctx.portable;
  $('ch-manage-galleries').hidden=!!ctx.portable;
  $('ch-manage-galleries').disabled=exporting||pinning||switching;
  $('ch-period').disabled=!summary?.groups.length;

  syncSegmented('ch-order',display.order);syncSegmented('ch-grouping',display.grouping);syncSegmented('ch-density',display.tile);syncSegmented('ch-appearance',display.appearance);syncSegmented('ch-language',display.language);
  $('ch-source-count').textContent=settings.roots.length===1?tr('Ein Ordner ausgewählt'):settings.roots.length?tr`${settings.roots.length} Ordner ausgewählt`:tr('Keine Ordner ausgewählt');
  if(!$('ch-gallery-editor').open){draftRoots=[...settings.roots];renderRoots();}
  $('ch-refresh').disabled=offlineMode;for(const id of ['ch-add-root','ch-reindex','ch-new-gallery','ch-save-gallery','ch-people-refresh','ch-people-reset']){const el=$(id);if(el)el.disabled=offlineMode||pinning||savingGallery;}
  $('ch-pin').disabled=offlineMode||pinning||savingGallery||switching||exporting;
  root.querySelectorAll('[data-ai-entry]').forEach(entry=>entry.hidden=offlineMode||(entry.id==='ch-ai-feature'&&(hintDismissed||view!=='timeline'))||(entry.id==='ch-ai-view'&&view!=='ai'));
  for(const id of ['ch-appearance','ch-language','ch-date-mode','ch-timezone'])$(id).disabled=offlineMode;
  root.querySelectorAll('.ch-segmented[data-control=ch-language] button').forEach(button=>button.disabled=offlineMode);root.querySelectorAll('.ch-segmented[data-control=ch-appearance] button').forEach(button=>button.disabled=offlineMode);
  $('ch-connection').hidden=!offlineMode;$('ch-live').hidden=!offlineMode||ctx.offline;$('ch-open-offline').href=base+'/offline?collection='+encodeURIComponent(cacheKey);
 }
 function renderRoots(){
  const list=$('ch-roots');
  list.replaceChildren();
  if(!draftRoots.length){
   const empty=document.createElement('p');empty.className='ch-picker-empty';
   empty.innerHTML=icon('folder');empty.append(tr('Keine Ordner ausgewählt'));list.append(empty);
  }
  for(const [index,path] of draftRoots.entries()){
   const row=document.createElement('div');row.className='ch-root';
   row.innerHTML=icon('folder');
   const text=document.createElement('span');text.textContent=path;
   const remove=document.createElement('button');remove.type='button';
   remove.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>';
   remove.setAttribute('aria-label',tr`${path} aus Galerie entfernen`);
   remove.disabled=offlineMode||savingGallery;
   remove.onclick=()=>{
    draftRoots=draftRoots.filter(p=>p!==path);renderRoots();
    const buttons=list.querySelectorAll('button');
    (buttons[index]||buttons[index-1]||$('ch-add-root')).focus();
   };
   row.append(text,remove);list.append(row);
  }
 }
 function indexState(state){$('ch-index-state').textContent=state?.running?tr`${count(state.seen||0)} Medien erfasst · wird eingelesen …`:state?.completed?(state.partial?tr('Teilweise aktualisiert · nicht erreichbare Ordner bleiben erhalten')+' · ':'')+tr`${count(state.seen||0)} Medien · zuletzt ${new Date(state.completed*1000).toLocaleString(locale)}${state.errors?' · '+state.errors+tr(' Dateien/Ordner nicht lesbar'):''}`:tr('Noch nicht gestartet.');}
 function galleryContext(){return JSON.stringify([settings.activeGallery,settings.roots,settings.mode,settings.timezone,settings.order,settings.grouping,settings.tile,kind,cacheKey]);}
 function clearPresentation(){
  version++;closeViewer();blocks.clear();pending=[];rendered.clear();canvas.replaceChildren();releaseUrls();
  if(mapHandle){mapViews.set(settings.activeGallery,mapHandle.position());mapHandle.remove();mapHandle=null;}
  mapGeneration++;mapLoading=false;mapOffset=0;mapMore=true;
 }
 async function load(){
  const own=++loadGeneration,revision=settingsRevision,context=galleryContext();
  const preserve=summary&&displayContext===context,position=preserve?scroll.scrollTop:(positions.get(settings.activeGallery)||0);
  if(!preserve){clearPresentation();summary=null;geometry=null;closeViewer();}
  scroll.setAttribute('aria-busy','true');
  try{
   let next;
   if(offlineMode){const prefs={...offlineMeta?.settings,...settings};next=localSummary(offlineItems,prefs,kind);next.settings=prefs;}
   else next=await api('summary?kind='+kind);
   if(own!==loadGeneration||context!==galleryContext())return;
   if(revision!==settingsRevision)return load();
   if(preserve)clearPresentation();
   summary=next;settings=next.settings;displayContext=galleryContext();if(preserve)message('');
   localGroups=new Map();if(offlineMode)for(const item of summary.items){const key=groupKey(item,settings.grouping);if(!localGroups.has(key))localGroups.set(key,[]);localGroups.get(key).push(item);}
   updateSettings();indexState(summary.state);$('ch-count').textContent=tr`${mediaCount(summary.total)}${summary.videos?' · '+(summary.videos===1?tr('1 Video'):tr`${count(summary.videos)} Videos`):''}${offlineMode?tr(' · gespeicherte Vorschauen'):''}`;
   $('ch-empty').hidden=summary.total>0;
   if(!summary.total){$('ch-empty').querySelector('h2').textContent=offlineMode?tr('Noch keine Offline-Sammlung'):settings.roots.length?tr('Hier sind noch keine Medien'):tr('Deine Galerie beginnt mit einem Ordner');$('ch-empty').querySelector('p').textContent=offlineMode?tr('Speichere deine Vorschauen bei bestehender Verbindung.'):settings.roots.length?tr('Lies deine ausgewählten Ordner ein oder wähle einen anderen Medientyp.'):tr('Wähle die Ordner aus, die in deiner Zeitleiste erscheinen sollen.');$('ch-choose').hidden=offlineMode;}
   compute();scroll.scrollTop=position;renderRail();schedule();if(view==='map')await showMap();
   if(summary.state?.running&&!offlineMode&&!scanning)scan(false).catch(handleError);
  }catch(error){
   if(own!==loadGeneration)return;
   if(preserve)error.message=tr('Aktualisierung fehlgeschlagen. Bisheriger Stand bleibt sichtbar.')+' '+error.message;
   error.retry=()=>load();throw error;
  }finally{if(own===loadGeneration)scroll.setAttribute('aria-busy','false');}
 }
 function compute(){if(!summary)return;geometry=layout(summary.groups,Math.max(50,scroll.clientWidth),settings.tile,settings.grouping!=='rail',settings.tile>=250?2:settings.tile>=170?3:settings.tile>=130?4:settings.tile>=90?5:6);canvas.style.height=geometry.height+'px';}
 // Large daily libraries are navigable to a specific date without creating
 // thousands of buttons, or collapsing a whole year into a single jump.
 const yearPicker=$('ch-period-year'),monthPicker=$('ch-period-month');
 let years=new Map(),pagedPeriods=false;
 function renderRail(){
  years=new Map();
  pagedPeriods=summary.groups.length>(settings.grouping==='day'?14:80)&&settings.grouping!=='year';
  if(pagedPeriods)for(const {key} of summary.groups){
   const year=key.slice(0,4);
   if(!years.has(year))years.set(year,new Map());
   const months=years.get(year),month=key.slice(0,7);
   if(!months.has(month))months.set(month,[]);
   months.get(month).push(key);
  }
  $('ch-period-tools').hidden=!pagedPeriods;
  yearPicker.replaceChildren(...Array.from(years.keys(),y=>new Option(y,y)));
  showPeriods(geometry?.sections.find(s=>s.end>scroll.scrollTop+40)?.key);
 }
 function showPeriods(current){
  let keys;
  if(pagedPeriods){
   yearPicker.value=current?.slice(0,4)||yearPicker.value;
   const months=years.get(yearPicker.value);
   if(!months)return;
   const byMonth=Array.from(months.values()).some(group=>group[0].length>7);
   const target=current?.slice(0,7)||monthPicker.value;
   monthPicker.hidden=monthPicker.labels[0].hidden=!byMonth;
   const monthName=new Intl.DateTimeFormat(locale,{month:'long',timeZone:'UTC'});
   monthPicker.replaceChildren(...Array.from(months.keys(),key=>{
    const month=Number(key.slice(5));
    return new Option(month?monthName.format(Date.UTC(2024,month-1,1)):tr('Unbekannt'),key);
   }));
   if(months.has(target))monthPicker.value=target;
   keys=byMonth?months.get(monthPicker.value):Array.from(months.values()).flat();
  }else keys=summary.groups.map(g=>g.key);
  rail.replaceChildren();delete rail.dataset.current;
  rail.scrollTop=0;
  const calendar=pagedPeriods&&!monthPicker.hidden&&keys.some(key=>/^\d{4}-(?!00)\d{2}-(?!00)\d{2}$/.test(key));
  rail.classList.toggle('ch-calendar',calendar);
  if(calendar)showMonth(keys);
  else for(const key of keys)rail.append(periodButton(key));
  highlightPeriod(current||geometry?.sections.find(s=>s.end>scroll.scrollTop+40)?.key);
 }
 function periodButton(key,caption){
  const button=document.createElement('button'),period=label(key);
  button.type='button';
  button.textContent=caption||period;
  button.setAttribute('aria-label',tr`Zu ${period} springen`);
  button.dataset.period=key;
  button.onclick=()=>{
   $('ch-period-dialog').close();
   const section=geometry?.sections.find(s=>s.key===key);
   if(section)scroll.scrollTo({top:section.start,behavior:'instant'});
   schedule();
  };
  return button;
 }
 function showMonth(keys){
  const [year,month]=monthPicker.value.split('-').map(Number);
  const weekday=new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'});
  const dates=new Map(keys.map(key=>[Number(key.slice(8)),key]));
  function cell(text,cls){
   const el=document.createElement('span');
   el.textContent=text;el.className=cls;el.setAttribute('aria-hidden','true');
   rail.append(el);
  }
  // German and British English both use a Monday-first calendar.
  for(let i=0;i<7;i++)cell(weekday.format(Date.UTC(2024,0,1+i)),'ch-weekday');
  const lead=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
  const last=new Date(Date.UTC(year,month,0)).getUTCDate();
  for(let i=0;i<lead;i++)cell('','ch-day-blank');
  for(let d=1;d<=last;d++){
   if(dates.has(d))rail.append(periodButton(dates.get(d),count(d)));
   else cell(count(d),'ch-day-empty');
  }
  // An imprecise date belongs to the whole month, never to its first day.
  if(dates.has(0)){
   const partial=periodButton(dates.get(0));
   partial.className='ch-day-unknown';
   rail.append(partial);
  }
 }
 function highlightPeriod(key){
  if(rail.dataset.current===(key||''))return;
  rail.dataset.current=key||'';
  for(const button of rail.querySelectorAll('button')){
   const active=button.dataset.period===key;
   button.classList.toggle('active',active);
   if(active)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
  }
 }
 yearPicker.onchange=monthPicker.onchange=()=>showPeriods();
 function schedule(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;render();});}
 function blockKey(g,offset){return `${g}:${offset}`;}
 function pump(){while(inflight<3&&pending.length){const {g,offset,key,v}=pending.shift();if(v!==version){blocks.delete(key);continue;}inflight++;
  api(`items?period=${g}&kind=${kind}&offset=${offset}&limit=150`).then(r=>{if(v!==version)return;blocks.set(key,{items:r.items,status:'done'});trimBlocks();schedule();}).catch(e=>{if(v!==version)return;blocks.set(key,{items:[],status:'error'});e.retry=()=>retryBlock(key);handleError(e);schedule();}).finally(()=>{inflight--;pump();});}}
 function retryBlock(key){if(blocks.get(key)?.status!=='error')return;blocks.delete(key);schedule();}
 function retryFailedBlocks(){for(const[key,block]of blocks)if(block.status==='error')blocks.delete(key);schedule();}
 function trimBlocks(){if(blocks.size<=24)return;for(const[k,b]of blocks){if(b.status!=='loading'&&!renderedHas(k)){blocks.delete(k);if(blocks.size<=24)break;}}}
 function renderedHas(k){const [g,off]=k.split(':');for(const value of rendered.values())if(value.section===g&&value.offset===Number(off))return true;return false;}
 function itemAt(section,index){
  if(offlineMode)return localGroups.get(section.key)?.[index];
  const offset=Math.floor(index/150)*150,key=blockKey(section.key,offset),block=blocks.get(key);
  if(!block){blocks.set(key,{status:'loading',items:[]});pending.push({g:section.key,offset,key,v:version});pump();return null;}
  if(block.status==='done'){blocks.delete(key);blocks.set(key,block);return block.items[index-offset];}return null;
 }
 function render(){
  if(!geometry||view!=='timeline')return;
  const rows=visible(geometry,scroll.scrollTop,scroll.clientHeight),keep=new Set(rows.map(r=>r.key));
  const needed=new Set();for(const row of rows)if(row.type==='row'){
   const first=row.row*geometry.columns,last=Math.min(row.section.count-1,first+geometry.columns-1);
   needed.add(blockKey(row.section.key,Math.floor(first/150)*150));needed.add(blockKey(row.section.key,Math.floor(last/150)*150));
  }
  pending=pending.filter(job=>{if(needed.has(job.key))return true;blocks.delete(job.key);return false;});
  for(const[key,value]of rendered)if(!keep.has(key)){value.node.remove();rendered.delete(key);}
  for(const row of rows){let value=rendered.get(row.key);if(!value){const node=document.createElement('div');node.style.top=row.y+'px';node.style.height=row.height+'px';node.className=row.type==='header'?'ch-group-header':'ch-row';
    if(row.type==='header'){if(settings.grouping!=='rail'){const title=document.createElement('h2');title.textContent=label(row.section.key);const small=document.createElement('small');small.textContent=mediaCount(row.section.count);node.append(title,small);}}
    value={node,section:row.section.key,offset:Math.floor(row.row*geometry.columns/150)*150};rendered.set(row.key,value);canvas.append(node);
   }
   if(row.type==='row'){
    const first=row.row*geometry.columns,n=Math.min(geometry.columns,row.section.count-first);
    for(let j=0;j<n;j++){const item=itemAt(row.section,first+j);let tile=value.node.children[j];if(!tile){tile=document.createElement('button');tile.className='ch-tile';tile.style.width=geometry.size+'px';tile.style.height=geometry.size+'px';tile.disabled=true;tile.setAttribute('aria-hidden','true');value.node.append(tile);}
     const failed=blocks.get(blockKey(row.section.key,Math.floor((first+j)/150)*150))?.status==='error';
     if(!item&&failed){tile.disabled=false;tile.removeAttribute('aria-hidden');tile.dataset.error='true';tile.textContent=tr('Erneut versuchen');tile.setAttribute('aria-label',tr('Erneut versuchen')+' · '+tr('Vorschauen erneut laden'));tile.onclick=()=>retryBlock(blockKey(row.section.key,Math.floor((first+j)/150)*150));}
     else if(!item&&tile.dataset.error){tile.disabled=true;tile.setAttribute('aria-hidden','true');tile.replaceChildren();delete tile.dataset.error;}
     if(item&&tile.dataset.id!==String(item.id)){delete tile.dataset.error;tile.dataset.id=item.id;tile.disabled=false;tile.removeAttribute('aria-hidden');tile.setAttribute('aria-label',`${item.kind==='video'?tr('Video'):tr('Foto')} ${item.name}, ${label(item.date.date)}`);tile.title=item.name;tile.onclick=()=>openViewer(item,null,{period:row.section.key,offset:Math.floor((first+j)/150)*150});const img=document.createElement('img');img.alt='';img.decoding='async';const v=version;imageURL(item).then(url=>{if(v!==version||!tile.isConnected)return;if(url)img.src=url;else unavailable();}).catch(unavailable);
      function unavailable(){const text=document.createElement('span');text.className='ch-unavailable';text.textContent=item.kind==='video'?tr('Video · keine Vorschau'):tr('Keine Vorschau');tile.replaceChildren(text);}
      img.onerror=unavailable;tile.replaceChildren(img);if(item.kind==='video'){const badge=document.createElement('span');badge.className='ch-video-badge';badge.innerHTML=icon('play');badge.append(document.createTextNode(duration(item.metadata.duration)));tile.append(badge);}if(collectionIds.has(item.id)&&!offlineMode){const b=document.createElement('span');b.className='ch-local-badge';b.textContent='↓';tile.append(b);}
     }
    }
   }
  }
  const current=geometry.sections.find(s=>s.end>scroll.scrollTop+40);
  $('ch-floating-date').textContent=current?label(current.key):'';
  highlightPeriod(current?.key);
  updateFastScroll(current);
 }
 scroll.addEventListener('scroll',schedule,{passive:true});new ResizeObserver(()=>{
  const previous=geometry;compute();
  if(previous?.size!==geometry?.size||previous?.columns!==geometry?.columns){rendered.clear();canvas.replaceChildren();}
  schedule();
 }).observe(scroll);
 let searchOrigin='timeline';
 $('ch-close-search').onclick=async()=>{
  if(!ctx.embedded)history.replaceState(history.state,'','#'+searchOrigin);
  try{
   await changeView(searchOrigin,false);
   if(!$('ch-header-search').hidden)$('ch-header-search').focus({preventScroll:true});
  }catch(error){handleError(error);}
 };
 $('ch-search-query').addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.isComposing)return;
  event.preventDefault();
  if(event.currentTarget.value)clearQuery();else $('ch-close-search').click();
 });
 const views=['timeline','map','people','offline','settings','search','ai'];
 function syncLocation(){
  const target=location.hash.slice(1)||'timeline';
  if(views.includes(target)&&target!==view)changeView(target,false).catch(handleError);
 }
 if(!ctx.embedded)window.addEventListener('hashchange',syncLocation);
 async function changeView(next,writeHistory=true){
  if(offlineMode&&['ai','people'].includes(next))next='timeline';
  if(!ctx.embedded&&writeHistory&&location.hash!=='#'+next)location.hash=next;
  if(next==='search'&&view!=='search')searchOrigin=view;
  if(tip)tip.hidden=next!=='timeline'||hintDismissed||offlineMode;
  $('ch-close-search').hidden=next!=='search';
  root.dataset.section=next;
  if(view==='search'&&next!=='search'){searchGeneration++;searchRunner.cancel();}view=next;for(const name of views){const section=$('ch-'+name+'-view');if(section)section.hidden=name!==view;};root.querySelectorAll('[data-view]').forEach(b=>{
   const active=b.dataset.view===view;b.classList.toggle('active',active);
   if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });$('ch-title').textContent={search:tr('Suche'),timeline:tr('Galerie'),map:tr('Karte'),people:tr('Personen'),offline:tr('Offline'),settings:tr('Einstellungen'),ai:tr('KI-Verarbeitung')}[view];
  const globalView=['settings','offline','ai'].includes(view);if($('ch-top'))$('ch-top').hidden=view==='ai';$('ch-gallery-switch').hidden=globalView;$('ch-count').hidden=globalView||view==='people';$('ch-refresh').hidden=globalView||view==='people';$('ch-header-search').hidden=globalView||view==='search'||view==='people';if(view==='timeline'){retryFailedBlocks();compute();schedule();}if(view==='offline')offlineStatus();if(view==='map')await showMap();if(view==='people')peopleController?.show();else peopleController?.hide();if(view==='ai')showAi();if(view==='search'){syncSearchTools();$('ch-search-query').focus({preventScroll:true});}
 }
 root.querySelectorAll('[data-view]').forEach(b=>b.onclick=e=>{e.preventDefault();changeView(b.dataset.view).catch(handleError);});
 function showAi(url=ctx.aiUrl){
  if(offlineMode||!ctx.aiUrl){changeView('timeline').catch(handleError);return;}
  const target=new URL(url,location.href),allowed=new URL(ctx.aiUrl,location.href);
  if(target.origin!==location.origin||![allowed.pathname,base+'/processing'].includes(target.pathname))return;
  target.searchParams.set('embedded','1');
  if(!aiFrame){
   aiFrame=document.createElement('iframe');aiFrame.id='ch-ai-frame';aiFrame.title=tr('KI-Verarbeitung');
   aiFrame.addEventListener('load',()=>{
    try{const doc=aiFrame.contentDocument;if(!doc||doc.URL==='about:blank')return;const shell=doc.querySelector('.mai-shell');if(shell)shell.dataset.appearance=settings.appearance||'system';else if(!/\/login(?:\/|$)/.test(new URL(doc.URL).pathname)&&![new URL(ctx.aiUrl,location.href).pathname,base+'/processing'].includes(new URL(doc.URL).pathname))aiFrame.contentWindow.history.back();else message(tr('Die Sitzung ist abgelaufen. Bitte Nextcloud erneut öffnen.'));}catch{handleError(new Error(tr('Keine Verbindung zu Nextcloud.')));}
   });
   $('ch-ai-view').append(aiFrame);
  }
  if(aiFrame.src!==target.href)aiFrame.src=target.href;
  try{const shell=aiFrame.contentDocument?.querySelector('.mai-shell');if(shell)shell.dataset.appearance=settings.appearance||'system';}catch{}
 }
 root.addEventListener('click',event=>{
  const link=event.target.closest('a[href]');if(!link||!ctx.aiUrl||new URL(link.href).pathname!==new URL(ctx.aiUrl,location.href).pathname)return;
  event.preventDefault();changeView('ai').catch(handleError);
 });
 window.addEventListener('message',event=>{
  if(!aiFrame||event.origin!==location.origin||event.source!==aiFrame.contentWindow||event.data?.type!=='nextgallery-ai-navigation')return;
  if(event.data.page==='gallery')changeView('timeline').catch(handleError);
  else if(event.data.page==='account')showAi(base+'/processing');
  else if(event.data.page==='admin')showAi(ctx.aiUrl);
  else if(event.data.page==='people')changeView('people').catch(handleError);
 });
 $('ch-display').onclick=()=>{
  delete displayHint.dataset.state;
  displayHint.querySelector('span').textContent=offlineMode?offlineScope:displayScope;
  $('ch-display-dialog').showModal();
 };
 $('ch-period').onclick=()=>{
  if(pagedPeriods)showPeriods(geometry?.sections.find(s=>s.end>scroll.scrollTop+40)?.key);
  $('ch-period-dialog').showModal();
  rail.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
 };
 const peopleOptions=$('ch-people-options');
 peopleOptions.addEventListener('toggle',()=>{
  if(peopleOptions.open)peopleOptions.querySelector('.ch-people-options-panel').scrollIntoView({block:'nearest'});
 });
 peopleOptions.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!peopleOptions.open)return;
  event.preventDefault();peopleOptions.open=false;peopleOptions.querySelector('summary').focus();
 });
 for(const event of ['pointerdown','focusin'])root.addEventListener(event,e=>{
  if(peopleOptions.open&&!peopleOptions.contains(e.target))peopleOptions.open=false;
 });
 root.querySelector('.ch-brand').onclick=e=>{e.preventDefault();changeView('timeline').catch(handleError);};
 function syncKind(){
  root.querySelectorAll('[data-kind]').forEach(n=>{
   const selected=n.dataset.kind===kind;
   n.classList.toggle('active',selected);n.setAttribute('aria-pressed',String(selected));
  });
 }
 syncKind();
 root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;searchGeneration++;searchRunner.cancel();searchToken=null;searchHistory=[];if(view==='search'){$('ch-search-status').textContent=tr('Wird geladen …');$('ch-search-prev').disabled=true;$('ch-search-next').disabled=true;}if(kind==='image')$('ch-search-audio-only').checked=false;syncKind();load().then(()=>{if(view==='search')return runSearch();}).catch(handleError);});
 on('ch-grouping','change',()=>changePreference('grouping',$('ch-grouping').value,{refresh:true}));
 on('ch-order','change',()=>changePreference('order',$('ch-order').value,{refresh:true}));
 on('ch-density','change',()=>changePreference('tile',Number($('ch-density').value),{refresh:true}));
 on('ch-appearance','change',()=>changePreference('appearance',$('ch-appearance').value));
 on('ch-language','change',()=>changePreference('language',$('ch-language').value,{reload:true}));
 on('ch-date-mode','change',()=>changePreference('mode',$('ch-date-mode').value,{refresh:true}));
 on('ch-use-timezone','click',()=>{
  const zone=$('ch-timezone');
  zone.value=Intl.DateTimeFormat().resolvedOptions().timeZone;
  zone.focus();
  zone.dispatchEvent(new Event('change',{bubbles:true}));
 });
 on('ch-timezone','change',()=>changePreference('timezone',$('ch-timezone').value,{refresh:true}));
 root.querySelectorAll('.ch-segmented[data-control]').forEach(seg=>{const target=$(seg.dataset.control);seg.querySelectorAll('.ch-seg-btn').forEach(btn=>{btn.onclick=()=>{const val=btn.dataset.value;seg.querySelectorAll('.ch-seg-btn').forEach(b=>{const a=b===btn;b.classList.toggle('active',a);b.setAttribute('aria-checked',a?'true':'false');});if(target){target.value=val;target.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('change',{bubbles:true}));}};});});
 root.querySelectorAll('.ch-segmented').forEach(group=>group.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;const buttons=[...group.querySelectorAll('button')].filter(button=>!button.disabled),index=buttons.indexOf(document.activeElement);if(index<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1)+buttons.length)%buttons.length;buttons[next].focus();buttons[next].click();}));
 root.querySelectorAll('dialog').forEach(d=>{d.addEventListener('keydown',event=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();const cancel=new Event('cancel',{cancelable:true});d.dispatchEvent(cancel);if(!cancel.defaultPrevented)d.close();});d.addEventListener('click',e=>{if(e.target===d){
   const box=d.getBoundingClientRect();
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom){
    if(d.id==='ch-gallery-editor'&&!d.dispatchEvent(new Event('cancel',{cancelable:true})))return;
    d.close();
   }
  }});});
 on('ch-choose','click',()=>editGallery(false));
 function galleryName(){const g=settings.galleries?.find(g=>g.id===settings.activeGallery);return g?.name==='Galerie'?tr('Galerie'):g?.name||tr('Galerie');}
 async function switchGallery(id){
  if(switching||pinning||savingGallery||exporting)return;if(id===settings.activeGallery){$('ch-galleries-dialog').close();return;}
  switching=true;updateSettings();positions.set(settings.activeGallery,scroll.scrollTop);
  closeViewer();$('ch-galleries-dialog').close();message('');
  try{await preferenceWork.catch(()=>{});if(offlineMode){const g=settings.galleries.find(g=>g.id===id);if(!g)return;clearPresentation();settings={...settings,activeGallery:id,roots:g.roots};if(db)db.close();db=null;releaseUrls();cacheKey=g.cacheKey;await storage();}else await persist({activeGallery:id});resetSearch();peopleController?.onGalleryChange(id);await load();if(view==='search'&&$('ch-search-query').value.trim())await runSearch();}
  finally{switching=false;updateSettings();}
 }
 // Filter only the currently loaded directory or gallery list.
 function pickerFilter(type){
  const search=$('ch-'+type+'-filter'),list=$('ch-'+type+'-list'),empty=$('ch-'+type+'-filter-empty');
  search.hidden=list.children.length<=6;
  search.value='';empty.hidden=true;
  search.oninput=()=>{
   const q=search.value.trim().toLocaleLowerCase(locale);
   let count=0;
   for(const item of list.children){
    const name=type==='gallery'?item.querySelector('strong'):item;
    item.hidden=!name.textContent.toLocaleLowerCase(locale).includes(q);
    if(!item.hidden)count++;
   }
   empty.hidden=count!==0;
  };
 }
 function galleryMenu(){
  const host=$('ch-gallery-list');host.replaceChildren();
  for(const g of settings.galleries||[]){
   const row=document.createElement('div');row.className='ch-gallery-choice';
   const select=document.createElement('button');select.className='ch-gallery-select';select.disabled=pinning;
   select.setAttribute('aria-current',g.id===settings.activeGallery?'true':'false');
   const name=document.createElement('strong');name.textContent=g.name==='Galerie'?tr('Galerie'):g.name;
   const detail=document.createElement('small');detail.textContent=g.roots.length===1?tr('Ein Ordner ausgewählt'):g.roots.length?tr`${g.roots.length} Ordner ausgewählt`:tr('Keine Ordner ausgewählt');
   const mark=document.createElement('span');mark.className='ch-gallery-mark';
   mark.innerHTML=g.id===settings.activeGallery?'<svg class="ch-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>':icon('gallery');
   select.append(mark,name,detail);select.onclick=()=>switchGallery(g.id).catch(handleError);
   const edit=document.createElement('button');edit.innerHTML=icon('edit');edit.append(document.createTextNode(tr('Bearbeiten')));edit.title=tr('Bearbeiten');
   edit.setAttribute('aria-label',tr('Bearbeiten')+' · '+name.textContent);edit.setAttribute('aria-haspopup','dialog');edit.disabled=offlineMode||pinning;
   edit.onclick=async()=>{try{await switchGallery(g.id);editGallery(false);}catch(e){handleError(e);}};
   row.append(select,edit);host.append(row);
  }
  pickerFilter('gallery');
  const full=settings.galleries?.length>=20;
  $('ch-new-gallery').disabled=offlineMode||pinning||full;
  $('ch-new-gallery').querySelector('[data-icon]').hidden=full;
  $('ch-new-gallery-label').textContent=full?tr('Bis zu 20 Galerien möglich.'):tr('Neue Galerie');
  $('ch-galleries-dialog').showModal();
  if($('ch-gallery-filter').hidden)host.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  else host.closest('.ch-dialog-body').scrollTop=0;
 }
 const editor=$('ch-gallery-editor'),discard=$('ch-gallery-discard');
 let initialName='',initialRoots=[];
 editor.addEventListener('cancel',event=>{
  if(savingGallery){event.preventDefault();return;}
  if($('ch-gallery-edit-name').value.trim()===initialName&&JSON.stringify(draftRoots)===JSON.stringify(initialRoots))return;
  event.preventDefault();
  if(!discard.open)discard.showModal();
 });
 editor.querySelector('.ch-dialog-close').onclick=event=>{
  event.preventDefault();
  if(editor.dispatchEvent(new Event('cancel',{cancelable:true})))editor.close();
 };
 $('ch-gallery-discard-ok').onclick=()=>{discard.close();editor.close();};
 $('ch-gallery-keep-editing').onclick=()=>discard.close();
 function editGallery(create){
  $('ch-gallery-editor').querySelector('.ch-dialog-error')?.remove();
  $('ch-gallery-edit-name').removeAttribute('aria-invalid');
  creatingGallery=create;
  $('ch-galleries-dialog').close();
  initialRoots=create?[]:[...settings.roots];draftRoots=[...initialRoots];renderRoots();
  initialName=create?'':galleryName();
  $('ch-gallery-edit-name').value=initialName;
  $('ch-gallery-editor-title').textContent=tr(create?'Neue Galerie':'Galerie bearbeiten');
  editor.showModal();
  editor.querySelector('.ch-dialog-body').scrollTop=0;
  if(create||!matchMedia('(pointer:coarse)').matches)$('ch-gallery-edit-name').focus();
 }
 $('ch-gallery-switch').onclick=galleryMenu;$('ch-manage-galleries').onclick=galleryMenu;$('ch-new-gallery').onclick=()=>editGallery(true);
 on('ch-save-gallery','click',async()=>{
  if(savingGallery||offlineMode)return;
  const input=$('ch-gallery-edit-name'),name=input.value.trim();
  if(!name){input.setAttribute('aria-invalid','true');input.focus();throw new Error(tr('Bitte gib einen Galerienamen ein.'));}
  const patch=creatingGallery?{createGallery:name,roots:[...draftRoots]}:{galleryName:name,roots:[...draftRoots]};
  const previous=settings.activeGallery;
  savingGallery=true;updateSettings();renderRoots();input.disabled=true;
  try{
   await preferenceWork.catch(()=>{});
   await persist(patch);
   $('ch-gallery-editor').close();
   resetSearch();
   if(previous!==settings.activeGallery)peopleController?.onGalleryChange(settings.activeGallery);
   await load();
  }finally{savingGallery=false;input.disabled=false;updateSettings();renderRoots();}
 });
 on('ch-gallery-edit-name','input',()=>{
  $('ch-gallery-edit-name').removeAttribute('aria-invalid');$('ch-gallery-editor').querySelector('.ch-dialog-error')?.remove();
 });
 on('ch-gallery-edit-name','keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('ch-save-gallery').click();}});
 on('ch-offline-gallery','change',()=>switchGallery($('ch-offline-gallery').value));
 let dragging=false,fastTimer;
 function updateFastScroll(current){
  const control=$('ch-fast-scroll'),max=Math.max(0,scroll.scrollHeight-scroll.clientHeight),fraction=max?scroll.scrollTop/max:0;
  control.hidden=!max||(summary?.total||0)<=30;control.setAttribute('aria-valuenow',String(Math.round(fraction*100)));control.setAttribute('aria-valuetext',current?label(current.key):'');
  const y=Math.max(0,control.clientHeight-48)*fraction;$('ch-fast-thumb').style.top=y+'px';$('ch-fast-label').style.top=Math.min(Math.max(0,y-8),Math.max(0,control.clientHeight-76))+'px';
  $('ch-fast-date').textContent=current?label(current.key):'';
  const row=visible(geometry,scroll.scrollTop,1,0).find(r=>r.type==='row'),item=row?itemAt(row.section,row.row*geometry.columns):null;$('ch-fast-folder').textContent=item?.path?.slice(0,item.path.lastIndexOf('/'))||'';
 }
 function revealPosition(){clearTimeout(fastTimer);$('ch-fast-scroll').classList.add('show-position');if(!dragging)fastTimer=setTimeout(()=>$('ch-fast-scroll').classList.remove('show-position'),500);}
 const fast=$('ch-fast-scroll');
 function seek(y){const track=fast.getBoundingClientRect(),fraction=Math.max(0,Math.min(1,(y-track.top-24)/Math.max(1,track.height-48)));scroll.scrollTop=fraction*Math.max(0,scroll.scrollHeight-scroll.clientHeight);schedule();revealPosition();}
 fast.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();dragging=true;fast.setPointerCapture(e.pointerId);seek(e.clientY);});
 fast.addEventListener('pointermove',e=>{if(dragging){e.preventDefault();seek(e.clientY);}});
 const endDrag=()=>{dragging=false;revealPosition();};fast.addEventListener('pointerup',endDrag);fast.addEventListener('pointercancel',endDrag);fast.addEventListener('lostpointercapture',()=>{if(dragging)endDrag();});
 fast.addEventListener('keydown',e=>{const delta={ArrowDown:.05,ArrowUp:-.05,PageDown:.2,PageUp:-.2}[e.key],max=Math.max(0,scroll.scrollHeight-scroll.clientHeight);if(delta!==undefined||['Home','End'].includes(e.key)){e.preventDefault();scroll.scrollTop=e.key==='Home'?0:e.key==='End'?max:scroll.scrollTop+max*delta;schedule();revealPosition();}});
 scroll.addEventListener('scroll',()=>{positions.set(settings.activeGallery,scroll.scrollTop);revealPosition();},{passive:true});
 async function folders(path){
  const request=++folderRequest;
  const dialog=$('ch-folder-dialog'),list=$('ch-folder-list'),loading=$('ch-folder-loading');
  $('ch-select-folder').disabled=true;
  dialog.querySelector('.ch-dialog-error')?.remove();
  loading.hidden=false;
  list.setAttribute('aria-busy','true');
  let r;
  try{r=await api('folders?path='+encodeURIComponent(path));}
  catch(error){
   if(request!==folderRequest)return;
   $('ch-select-folder').disabled=folderPath==='/';
   throw error;
  }finally{
   if(request===folderRequest){loading.hidden=true;list.removeAttribute('aria-busy');}
  }
  if(request!==folderRequest)return;
  folderPath=path;
  const label=$('ch-folder-path');
  label.textContent=path;label.scrollTop=label.scrollHeight;
  $('ch-select-folder').disabled=path==='/';
  $('ch-select-folder').textContent=draftRoots.includes(path)?tr('Bereits ausgewählt'):tr('Diesen Ordner auswählen');
  $('ch-folder-up').disabled=path==='/';
  list.replaceChildren();
  for(const f of r.folders){
   const b=document.createElement('button');b.type='button';b.innerHTML=icon('folder');
   const name=document.createElement('span');name.textContent=f.name;b.append(name);
   const more=document.createElement('span');more.innerHTML=icon('forward');b.append(more);
   b.onclick=()=>folders(f.path).catch(handleError);
   list.append(b);
  }
  if(!r.folders.length){
   const p=document.createElement('p');p.className='ch-picker-empty';p.textContent=tr('Keine weiteren Unterordner.');list.append(p);
  }
  pickerFilter('folder');
  dialog.querySelector('.ch-dialog-body').scrollTop=0;
 }
 on('ch-add-root','click',async()=>{
  folderPath='/';$('ch-folder-dialog').querySelector('.ch-dialog-error')?.remove();
  $('ch-folder-list').replaceChildren();$('ch-folder-path').textContent='/';$('ch-folder-up').disabled=true;
  $('ch-folder-filter').hidden=true;$('ch-folder-filter-empty').hidden=true;
  $('ch-select-folder').textContent=tr('Diesen Ordner auswählen');
  $('ch-folder-dialog').showModal();await folders('/');
 });
 $('ch-folder-dialog').addEventListener('close',()=>{folderRequest++;});on('ch-folder-up','click',()=>folders(folderPath.substring(0,folderPath.lastIndexOf('/'))||'/'));on('ch-select-folder','click',()=>{if(!draftRoots.includes(folderPath))draftRoots.push(folderPath);renderRoots();$('ch-folder-dialog').close();$('ch-roots').lastElementChild?.scrollIntoView({block:'nearest'});});
 async function scan(restart){if(scanning||offlineMode)return;scanning=true;$('ch-refresh').classList.add('ch-spinning');try{let first=true,s;
  do{while(persisting)await new Promise(resolve=>setTimeout(resolve,100));try{s=await api('scan',{method:'POST',body:JSON.stringify({restart:first&&restart})});}catch(error){if(error.status!==409)throw error;await new Promise(resolve=>setTimeout(resolve,1000));continue;}first=false;indexState(s);message(s.running?tr`${count(s.seen)} Medien erfasst · Indexierung läuft …`:'');if(s.running)await new Promise(resolve=>setTimeout(resolve,80));}while((!s||s.running)&&!offlineMode);
  await load();if(s?.errors)message(tr`${s.errors} Dateien oder Ordner konnten nicht eingelesen werden.`);
 }finally{scanning=false;$('ch-refresh').classList.remove('ch-spinning');}}
 on('ch-refresh','click',()=>scan(true));on('ch-reindex','click',()=>scan(true));
 on('ch-show-saved','click',async()=>{if(!offlineMeta)return;offlineMode=true;resetSearch();settings={...offlineMeta.settings};await load();await changeView('timeline');message(tr('Gespeicherte Vorschauen · auf diesem Gerät verfügbar.'));});
 on('ch-live','click',async()=>{offlineMode=false;resetSearch();try{await load();message('');}catch(e){offlineMode=true;await load();throw e;}});
 let searchOffset=0,searchMore=false,searchGeneration=0,searchHistory=[];
 const searchRunner=progressiveSearch({
  request:(params,signal)=>{
   const queryParams={...params,kind};
   const audioOnly=Boolean($('ch-search-audio-only')?.checked);
   if(audioOnly)queryParams.source='audio';
   return api('search?'+new URLSearchParams(queryParams),{signal});
  },
  show:showSearch
 });
 let searchToken=null,searchTokenPhase='text';
 const searchHint=$('ch-search-status').textContent;
 function syncSearchTools(){
  const blank=!$('ch-search-query').value.trim();
  $('ch-search-examples').hidden=!blank||offlineMode||$('ch-search-audio-only').checked;
  if(blank)$('ch-reset-search').hidden=true;
 }
 function clearQuery(){
  $('ch-search-query').value='';
  resetSearch();
  $('ch-search-query').focus();
 }
 $('ch-reset-search').onclick=clearQuery;
 for(const idea of root.querySelectorAll('[data-search-example]'))idea.onclick=()=>{
  $('ch-search-query').value=idea.lastElementChild.textContent;
  resetSearch();$('ch-search-form').requestSubmit();
 };
 function resetSearch(){
  searchGeneration++;searchRunner.cancel();searchToken=null;searchHistory=[];searchOffset=0;
  $('ch-search-results').replaceChildren();$('ch-search-pages').hidden=true;
  $('ch-reset-search').hidden=true;syncSearchTools();
  $('ch-search-status').textContent=offlineMode?tr('Offline-Suche in gespeicherten Dateinamen und Ordnern.'):searchHint;
 }
 on('ch-search-query','input',resetSearch);
 async function showSearch(result,{stage,current}){
  if(!current())return;
  if(stage!=='fallback'){searchToken=result.search_token??null;searchTokenPhase=stage==='hybrid'?'hybrid':'text';}
  const host=$('ch-search-results');
  // Keep existing buttons, focus and open viewers through background enrichment.
  if(stage!=='fallback'){
   const existing=new Map([...host.children].map(tile=>[Number(tile.dataset.id),tile])),tiles=[];
   for(const item of result.items){
    let tile=existing.get(item.id);
    if(!tile){
     tile=document.createElement('button');tile.className='ch-search-tile';tile.dataset.id=String(item.id);
     const isAudioMatch=item.search_match?.sources?.includes('audio');
     tile.setAttribute('aria-label',item.name+(isAudioMatch?' · '+tr('Treffer im Videoton'):''));
     const image=document.createElement('img');image.alt='';image.loading='lazy';const unavailable=()=>{const placeholder=document.createElement('span');placeholder.className='ch-unavailable';placeholder.textContent=tr(item.kind==='video'?'Video · keine Vorschau':'Keine Vorschau');image.replaceWith(placeholder);};image.onerror=unavailable;const url=await imageURL(item);if(!current())return;if(url)image.src=url;const name=document.createElement('span');name.textContent=item.name;tile.append(image,name);
     if(isAudioMatch){const badge=document.createElement('span');badge.className='ch-match-audio';badge.textContent=tr('Videoton');tile.append(badge);}
     if(!url)unavailable();
    }
    tile.onclick=()=>openViewer(item,result.items);tiles.push(tile);
   }
   if(!current())return;
   const focused=host.contains(document.activeElement)?document.activeElement:null;
   const wanted=new Set(tiles);for(const tile of [...host.children])if(!wanted.has(tile))tile.remove();
   // Insert only out-of-place nodes, so unchanged results retain keyboard focus.
   tiles.forEach((tile,index)=>{if(host.children[index]!==tile)host.insertBefore(tile,host.children[index]||null);});
   if(focused?.isConnected&&document.activeElement!==focused)focused.focus({preventScroll:true});
  }
  syncSearchTools();
  $('ch-reset-search').hidden=Boolean(result.items.length)||result.embedding_state==='pending';
  searchMore=result.more;
  $('ch-search-status').textContent=result.index_state==='preparing'?tr('Die Suche wird vorbereitet. Bitte in Kürze erneut suchen.'):result.items.length?tr`${count(result.items.length)} Treffer auf dieser Seite`:result.embedding_state==='pending'?tr('Noch keine Texttreffer.'):tr('Keine Treffer. Versuche einen anderen Suchbegriff.');
  if(!offlineMode&&result.embedding_state==='pending')$('ch-search-status').textContent+=' · '+tr('Bildsuche läuft …');
  if(!offlineMode&&result.embedding_state==='unavailable')$('ch-search-status').textContent+=' · '+tr('Bildsuche nicht erreichbar. Ergebnisse aus der Textsuche.');
  if(!offlineMode&&['not_indexed','model_changed'].includes(result.embedding_state))$('ch-search-status').textContent+=' · '+tr('Bildsuche noch nicht vorbereitet. Ergebnisse aus der Textsuche.');
  if(!offlineMode&&result.index_state==='updating')$('ch-search-status').textContent+=' · '+tr('Suchindex wird im Hintergrund aktualisiert.');
  if(!offlineMode&&result.mode==='hybrid')$('ch-search-status').textContent+=' · '+tr('Textsuche und ähnliche Bildinhalte.');
  if(offlineMode)$('ch-search-status').textContent+=' · '+tr('Offline-Suche in gespeicherten Dateinamen und Ordnern.');
  $('ch-search-prev').disabled=!searchHistory.length;$('ch-search-next').disabled=!searchMore;
  if($('ch-search-pages'))$('ch-search-pages').hidden=!searchHistory.length&&!searchMore;
  $('ch-search-next').dataset.offset=String(result.next??searchOffset+60);
 }
 async function runSearch(offset=0){
  const query=$('ch-search-query').value.trim();
  if(!query){resetSearch();$('ch-search-query').focus();return;}
  $('ch-search-examples').hidden=true;$('ch-reset-search').hidden=true;
  const generation=++searchGeneration;searchOffset=offset;
  searchRunner.cancel();$('ch-search-status').textContent=tr('Wird geladen …');$('ch-search-prev').disabled=true;$('ch-search-next').disabled=true;
  const audioOnly=Boolean($('ch-search-audio-only')?.checked),source=audioOnly?'audio':'';
  if(offlineMode){const words=query.toLocaleLowerCase().match(/[\p{L}\p{N}_]+/gu)||[];const found=words.length?offlineItems.filter(i=>(!kind||i.kind===kind)&&words.some(w=>(i.name+' '+i.path).toLocaleLowerCase().includes(w))):[];await showSearch({items:found.slice(offset,offset+60),more:found.length>offset+60,next:offset+60},{stage:'text',current:()=>generation===searchGeneration});}
  else if(searchToken){const queryParams={query,kind,offset,limit:60,phase:searchTokenPhase,search_token:searchToken};if(source)queryParams.source=source;const result=await api('search?'+new URLSearchParams(queryParams));await showSearch(result,{stage:searchTokenPhase,current:()=>generation===searchGeneration});}
  else {searchToken=null;const queryParams={query,offset,limit:60};if(source)queryParams.source=source;const job=await searchRunner.run(queryParams);job?.finished.catch(handleError);}
 }
 on('ch-search-form','submit',async e=>{e.preventDefault();searchHistory=[];searchToken=null;await runSearch();});
 on('ch-search-audio-only','change',async()=>{
  resetSearch();
  if($('ch-search-audio-only').checked&&kind==='image'){kind='video';syncKind();await load();}
  await runSearch();
 });
 on('ch-search-next','click',async()=>{searchHistory.push(searchOffset);await runSearch(Number($('ch-search-next').dataset.offset));});
 on('ch-search-prev','click',()=>runSearch(searchHistory.pop()??0));
 let analysisRequest=null;
 const viewer=$('ch-viewer'),inspector=$('ch-analysis'),mediaHost=$('ch-viewer-media');
 function detailElement(type,text,cls){
  const node=document.createElement(type);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
 }
 function showFileDetails(item){
  const fields=$('ch-viewer-detail');
  fields.replaceChildren();
  const field=(title,value)=>{
   if(!value)return;
   const pair=document.createElement('div'),dd=detailElement('dd',value);dd.dir='auto';
   pair.append(detailElement('dt',title),dd);fields.append(pair);
  };
  const source={folder:tr('Ordner'),metadata:tr('Aufnahmedaten'),filename:tr('Dateiname'),mtime:tr('Dateiänderung'),'folder+metadata':tr('Ordner & Aufnahmedaten'),'folder+filename':tr('Ordner & Dateiname')}[item.date.source]||item.date.source;
  field(tr('Datei'),item.name+(offlineMode?' · '+tr('Gespeicherte Vorschau'):''));
  if(item.path?.includes('/'))field(tr('Ordner'),item.path.slice(0,item.path.lastIndexOf('/'))||'/');
  field(tr('Datum'),[label(item.date.date),source,item.date.conflict?tr('Datum in Ordner und Metadaten weicht ab.'):null].filter(Boolean).join(' · '));
  const size=Number(item.size);
  const bytes=size>0?new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(size>=1000000?size/1000000:size/1000)+(size>=1000000?' MB':' kB'):'';
  const meta=item.metadata||{};
  const dimensions=meta.width&&meta.height?meta.width+' × '+meta.height+' px':'';
  field(tr('Größe'),[dimensions,bytes].filter(Boolean).join(' · '));
  if(meta.duration)field(tr('Dauer'),duration(meta.duration));
  if(item.face_detection_ids?.length)field(tr('Gesichter'),count(item.face_detection_ids.length));
  if(item.metadata?.gps?.length===2&&item.metadata.gps.every(Number.isFinite)){
   field(tr('Position'),item.metadata.gps.map(v=>v.toFixed(5)+'°').join('  '));
  }
 }
 function renderAnalysis(body,result){
  body.replaceChildren();
  if(!result.available){
   body.append(detailElement('p',result.stale?tr('Die Datei wurde geändert. Eine neue Analyse steht aus.'):tr('Für dieses Medium liegt noch keine Analyse vor.')));
   return;
  }
  if(result.stale)body.append(detailElement('p',tr('Diese Analyse gehört zu einem älteren Dateistand. Sie bleibt bis zum ausdrücklichen Löschen erhalten.'),'ch-analysis-warning'));
  const analysis=result.metadata?.analysis||{};
  function section(title){
   const part=document.createElement('section');
   part.append(detailElement('h3',title));body.append(part);
   return part;
  }
  function textPart(title,text,cls){
   if(!text)return;
   const part=section(title),paragraph=detailElement('p',text,cls);
   paragraph.dir='auto';part.append(paragraph);
   if(navigator.clipboard?.writeText){
    const button=detailElement('button',tr('Text kopieren'),'ch-analysis-copy');
    button.type='button';
    button.onclick=async()=>{
     try{await navigator.clipboard.writeText(text);button.textContent=tr('Kopiert');}
     catch{button.textContent=tr('Kopieren fehlgeschlagen');}
     setTimeout(()=>{button.textContent=tr('Text kopieren');},2200);
    };
    part.querySelector('h3').append(button);
   }
   return part;
  }
  textPart(tr('Beschreibung'),analysis.vision?.description);
  const tags=[...new Set([analysis.vision?.tags,analysis.vision?.objects].flat().filter(s=>typeof s==='string'&&s.trim()))];
  if(tags.length){
   const part=section(tr('Schlagwörter')),list=detailElement('ul',null,'ch-analysis-tags');
   for(const tag of tags)list.append(detailElement('li',tag));
   part.append(list);
  }
  textPart(tr('Erkannter Text'),analysis.ocr?.text);
  const audio=analysis.audio;
  if(audio?.no_audio)section(tr('Videoton')).append(detailElement('p',tr('Keine Sprache in der Audiospur erkannt.')));
  else if(audio?.text){
   const part=textPart(tr('Videoton'),audio.text,'ch-analysis-audio');
   if(audio.segments?.length){
    const intervals=detailElement('details',null,'ch-analysis-segments');
    const summary=detailElement('summary',tr('Zeitabschnitte anzeigen ({count})').replace('{count}',count(audio.segments.length)));
    const list=detailElement('div',null,'ch-analysis-segments-list');
    for(const segment of audio.segments){
     const row=document.createElement('p');
     const video=mediaHost.querySelector('video');
     const canSeek=video&&!result.stale&&Number.isFinite(segment.start)&&segment.start>=0;
     const time=detailElement(canSeek?'button':'span',duration(segment.start)+' – '+duration(segment.end),'ch-analysis-segment-time');
     if(canSeek){
      time.type='button';time.title=tr('Zur Stelle im Video springen');
      time.onclick=()=>{
       if(!video.readyState){handleError(new Error(tr('Das Video ist noch nicht bereit.')));return;}
       video.currentTime=segment.start;
       video.focus({preventScroll:true});
      };
     }
     row.append(time,document.createTextNode(segment.text));list.append(row);
    }
    intervals.append(summary,list);part.append(intervals);
   }
  }
  if(!body.childNodes.length)body.append(detailElement('p',tr('Für dieses Medium liegt noch keine Analyse vor.')));
 }
 function showAnalysis(item){
  analysisRequest?.abort();
  const body=$('ch-analysis-body'),pane=inspector.querySelector('.ch-inspector-content');
  body.replaceChildren();pane.scrollTop=0;
  showFileDetails(item);
  const load=async()=>{
   if(!inspector.open||body.childNodes.length||offlineMode)return;
   const request=new AbortController();analysisRequest=request;
   const status=detailElement('p',tr('Wird geladen …'));status.setAttribute('role','status');body.append(status);
   try{
    const result=await api('analysis/'+item.id,{signal:request.signal});
    if(!request.signal.aborted)renderAnalysis(body,result);
   }catch(error){
    if(request.signal.aborted)return;
    const retry=detailElement('button',tr('Erneut versuchen'));
    retry.type='button';retry.onclick=()=>{body.replaceChildren();load();};
    status.textContent=error.message;body.replaceChildren(status,retry);
   }
  };
  inspector.ontoggle=()=>{
   viewer.classList.remove('ch-focus-mode');
   if(inspector.open)load();
  };
  load();
 }
 // Keep the grid preview on screen until the full photo is ready to paint.
 // Originals are only requested for the currently opened online photo.
 let cancelPhoto=null;
 function showPhoto(host,item,thumbnail,fullUrl){
  const small=new Image(),full=fullUrl?new Image():null;
  let cancelled=false;
  small.alt=item.name;
  cancelPhoto=()=>{
   cancelled=true;
   small.removeAttribute('src');
   full?.removeAttribute('src');
  };
  host.replaceChildren(small);
  if(thumbnail)small.src=thumbnail;
  const previewReady=thumbnail?small.decode().then(()=>true,()=>false):Promise.resolve(false);
  if(full){
   full.alt=item.name;
   full.src=fullUrl;
  }
  const fullReady=full?full.decode().then(()=>true,()=>false):Promise.resolve(false);
  fullReady.then(async ready=>{
   if(cancelled)return;
   if(ready){
    host.replaceChildren(full);
    small.removeAttribute('src');
    return;
   }
   const available=await previewReady;
   if(cancelled)return;
   if(available){
    if(full){
     const note=tr('Original nicht verfügbar. Vorschau wird angezeigt.');
     $('ch-viewer-date').append(detailElement('span',note,'ch-viewer-warning'));
    }
   }else{
    $('ch-viewer-zoom').hidden=true;
    const note=document.createElement('p');
    note.textContent=full?tr('Keine Vorschau verfügbar. Öffne das Original.'):tr('Keine gespeicherte Vorschau verfügbar.');
    host.replaceChildren(note);
   }
  });
 }
 function videoFallback(media,item,fullUrl){
  // Browsers disagree about container and codec support. Only offer the
  // fallback after the native player has actually failed for this file.
  const failed=detailElement('div',null,'ch-video-fallback');
  const message=detailElement('p',media.error?.code===2
   ?tr('Das Video konnte nicht geladen werden. Prüfe deine Verbindung.')
   :tr('Dieser Browser kann das Video nicht abspielen. Öffne das Original in einem Videoplayer.'));
  message.setAttribute('role','status');
  const download=detailElement('a',tr('Original herunterladen'),'ch-button');
  download.href=fullUrl;download.download=item.name;
  download.insertAdjacentHTML('afterbegin',icon('download'));
  failed.append(message,download);
  const focused=document.activeElement===media;
  media.replaceWith(failed);
  if(focused)download.focus({preventScroll:true});
  // A transcript may already be visible when decoding fails during playback.
  for(const time of $('ch-analysis-body').querySelectorAll('button.ch-analysis-segment-time')){
   time.replaceWith(detailElement('span',time.textContent,time.className));
  }
 }
 async function openViewer(item,list,options={}){
  cancelPhoto?.();cancelPhoto=null;gestures.reset();
  const viewerVersion=version,own=++viewerGeneration;if($('ch-viewer-status'))$('ch-viewer-status').hidden=true;showAnalysis(item);currentItem=item;
  if(options.period&&!offlineMode){
   const snapshot=version,viewerContext=galleryContext(),initialId=item.id;
   const seed=blocks.get(blockKey(options.period,options.offset))?.items||[item];
   viewerPager=createTimelinePager({groups:summary.groups,period:options.period,offset:options.offset,itemId:initialId,seed,
    current:()=>snapshot===version&&viewerContext===galleryContext(),
    request:params=>api('items?'+new URLSearchParams({...params,kind}))});
  }else if(!options.keepPager)viewerPager=null;
  if(list)viewerList=list;else if(offlineMode)viewerList=summary.items;else {const cached=[...blocks.values()].flatMap(b=>b.items||[]);viewerList=[...new Map(cached.map(i=>[i.id,i])).values()].sort((a,b)=>settings.order==='asc'?a.date.sort.localeCompare(b.date.sort)||a.id-b.id:b.date.sort.localeCompare(a.date.sort)||b.id-a.id);}
  $('ch-viewer-name').textContent=item.name;$('ch-viewer-date').textContent=label(item.date.date)+(item.date.precision!=='day'?' · '+(item.date.precision==='month'?tr('Monat bekannt'):tr('Jahr bekannt')):'');
  const host=$('ch-viewer-media'),fullUrl=offlineMode?null:original(item);
  const video=item.kind==='video'&&Boolean(fullUrl);
  $('ch-viewer-zoom').hidden=video;viewer.classList.toggle('ch-is-video',video);
  if(video){
   const media=document.createElement('video');
   media.controls=true;media.playsInline=true;media.preload='metadata';media.src=fullUrl;media.poster=preview(item);
   media.setAttribute('aria-label',item.name);
   cancelPhoto=()=>{media.onerror=null;media.pause();media.removeAttribute('src');media.load();};
   media.onerror=()=>{
    if(own===viewerGeneration&&media.isConnected)videoFallback(media,item,fullUrl);
   };
   host.replaceChildren(media);
  }else{
   const thumbnail=fullUrl?preview(item):await imageURL(item);
   if(viewerVersion!==version||own!==viewerGeneration)return;
   showPhoto(host,item,thumbnail,fullUrl);
  }
  if(fullUrl)$('ch-original').href=fullUrl;else $('ch-original').removeAttribute('href');
  $('ch-original').hidden=!fullUrl;
  updateViewerButtons();
  if(!$('ch-viewer').open)$('ch-viewer').showModal();
 }
 function updateViewerButtons(){
  const at=viewerList.findIndex(i=>i.id===currentItem?.id);
  const position=viewerPager?.position||{at:at+1,total:viewerList.length};
  $('ch-viewer-position').textContent=position.at>0&&position.total>1?count(position.at)+' / '+count(position.total):'';
  $('ch-viewer-prev').disabled=viewerBusy||(viewerPager?!viewerPager.canMove(-1):at<=0);
  $('ch-viewer-next').disabled=viewerBusy||(viewerPager?!viewerPager.canMove(1):at<0||at>=viewerList.length-1);
 }
 function clearViewer(){
  cancelPhoto?.();cancelPhoto=null;viewerGeneration++;viewerPager=null;
  analysisRequest?.abort();analysisRequest=null;inspector.ontoggle=null;inspector.open=false;
  $('ch-analysis-body').replaceChildren();$('ch-viewer-detail').replaceChildren();
  gestures.reset();
  $('ch-viewer-media').replaceChildren();
 }
 function closeViewer(){clearViewer();$('ch-viewer').close();}
 async function nextViewer(delta){
  if(viewerBusy)return;const pager=viewerPager,own=viewerGeneration;
  viewerBusy=true;updateViewerButtons();$('ch-viewer-media').setAttribute('aria-busy','true');$('ch-viewer-status').textContent=tr('Wird geladen …');$('ch-viewer-status').hidden=false;
  try{
   const at=viewerList.findIndex(i=>i.id===currentItem?.id);
   const next=pager?await pager.move(delta):viewerList[at+delta];
   if(own!==viewerGeneration||!$('ch-viewer').open)return;
   if(next)await openViewer(next,pager?null:viewerList,{keepPager:!!pager});
  }finally{viewerBusy=false;$('ch-viewer-media').setAttribute('aria-busy','false');if($('ch-viewer-status').textContent===tr('Wird geladen …'))$('ch-viewer-status').hidden=true;updateViewerButtons();}
 }
 on('ch-viewer-close','click',closeViewer);on('ch-viewer-prev','click',()=>nextViewer(-1));on('ch-viewer-next','click',()=>nextViewer(1));
 on('ch-viewer','close',()=>{if(!$('ch-viewer').open)clearViewer();});
 function closeDetails(){
  inspector.open=false;inspector.querySelector('summary').focus({preventScroll:true});
 }
 on('ch-inspector-close','click',closeDetails);
 const gestures=photoGestures({host:mediaHost,zoomButton:$('ch-viewer-zoom'),tr,
  move:delta=>nextViewer(delta).catch(handleError),
  back:()=>inspector.open?closeDetails():closeViewer(),
  info:()=>{inspector.open=true;}
 });
 document.addEventListener('keydown',e=>{
  if(!viewer.open)return;
  viewer.classList.remove('ch-focus-mode');
  if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('video,input,textarea,select')||window.OCP?.Accessibility?.disableKeyboardShortcuts?.())return;
  if(!e.target.closest('#ch-inspector')&&gestures.key(e)){e.preventDefault();return;}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();nextViewer(e.key==='ArrowLeft'?-1:1).catch(handleError);
  }
 });
 async function mapScript(){
  if(window.NextGalleryMap)return;
  if(offlineMode){
   const shell=await caches.open('nextgallery-shell-'+cacheKey),cached=await shell.match(ctx.assets+'js/map.js');
   if(cached){const s=document.createElement('script');s.nonce=document.querySelector('meta[name="csp-nonce"]')?.nonce||document.querySelector('script[nonce]')?.nonce||'';s.textContent=await cached.text();document.head.append(s);if(!window.NextGalleryMap)throw new Error(tr('Die gespeicherte Karte konnte nicht gestartet werden.'));return;}
  }
  await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=ctx.assets+'js/map.js?v='+encodeURIComponent(ctx.version||'0');s.onload=resolve;s.onerror=()=>reject(new Error(tr('Karte konnte nicht geladen werden.')));document.head.append(s);});
 }
 async function showMap(){
  const mapVersion=version;await mapScript();if(mapVersion!==version||view!=='map')return;
  if(mapHandle)mapHandle.resize();
  else{
   $('ch-map-fit').hidden=true;
   $('ch-map-count').textContent=tr('Standorte werden geladen …');
   mapHandle=window.NextGalleryMap.create($('ch-map'),(item,list)=>openViewer(item,list),imageURL);
   const saved=mapViews.get(settings.activeGallery);if(saved)mapHandle.restore(saved);
   mapOffset=0;mapMore=true;
   if(offlineMode){const items=offlineItems.filter(i=>i.metadata.gps);mapHandle.add(items);mapMore=false;
    $('ch-map-fit').hidden=!items.length;
    $('ch-map-count').textContent=items.length?mediaCount(items.length)+tr(' mit Standort'):tr('Keine Medien mit Standortdaten in diesen Ordnern.');
    if(!saved)mapHandle.fitPlaces();return;}
  }
  if(mapLoading||!mapMore)return;
  const own=mapGeneration,handle=mapHandle;mapLoading=true;
  try{
   while(mapMore&&mapVersion===version&&view==='map'){
    const result=await api('map?offset='+mapOffset);
    if(own!==mapGeneration||mapVersion!==version)return;
    if(result.more&&(!Number.isInteger(result.next)||result.next<=mapOffset))throw new Error(tr('Die Galerie wurde geändert. Bitte erneut versuchen.'));
    handle.add(result.items);mapOffset=result.next??(mapOffset+result.items.length);mapMore=result.more;
    $('ch-map-fit').hidden=!mapOffset;
    $('ch-map-count').textContent=mediaCount(mapOffset)+tr(' mit Standort');
   }
   if(!mapMore&&mapOffset&&!mapViews.has(settings.activeGallery))handle.fitPlaces(true);
   if(!mapMore&&!mapOffset)$('ch-map-count').textContent=tr('Keine Medien mit Standortdaten in diesen Ordnern.');
  }finally{if(own===mapGeneration)mapLoading=false;}
 }
 on('ch-map-fit','click',()=>mapHandle?.fitPlaces());
 on('ch-map-reset','click',()=>mapHandle?.reset());
 async function pin(){
  if(pinning||offlineMode||switching||exporting)return;
  if(!db)throw new Error(tr('Der lokale Speicher ist nicht verfügbar.'));
  if(!$('ch-offline-limit').reportValidity())return;
  const limit=$('ch-offline-limit').valueAsNumber;
  pinning=true;pinCancel=false;updateSettings();offlineStatus();
  $('ch-pin-cancel').hidden=false;$('ch-offline-progress').value=0;$('ch-offline-progress').hidden=false;
  let targetDb=db,generation=null,committed=false;
  try{
   const reg=await worker();
   await persist({offlineLimit:limit});targetDb=db;
   const savedSettings=structuredClone(settings),targetKey=cacheKey;
   $('ch-offline-progress').max=limit;
   generation=await beginCollection(targetDb);
   const offlineURL=base+'/offline';
   const resources=[offlineURL,ctx.assets+'js/main.js',ctx.assets+'js/map.js',ctx.assets+'css/main.css'];
   // Small shell assets stay in memory; the old shell is retained during download.
   const shellResources=[];
   for(const url of resources){
    const response=await fetch(url,{credentials:'same-origin',cache:'reload'});
    if(!response.ok||response.redirected)throw new Error(tr('Offline-Ansicht konnte nicht gespeichert werden.'));
    shellResources.push([url,response]);
   }
   let offset=0,saved=0,bytes=0,more=true;
   while(more&&saved<limit&&!pinCancel){
    const result=await api(`items?offset=${offset}&limit=150`);
    more=result.more;
    if(more&&(!Number.isInteger(result.next)||result.next<=offset))throw new Error(tr('Die Galerie wurde geändert. Bitte erneut versuchen.'));
    offset=result.next;
    for(let i=0;i<result.items.length&&saved<limit&&!pinCancel;i+=4){
     const batch=result.items.slice(i,i+Math.min(4,limit-saved));
     const responses=await Promise.all(batch.map(async item=>{
      const response=await fetch(preview(item),{credentials:'same-origin'});
      if(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))throw new Error(tr('Vorschau nicht verfügbar'));
      const blob=await response.blob();if(!blob.size)throw new Error(tr('Vorschau nicht verfügbar'));
      return {item,blob};
     }));
     for(const {item,blob}of responses){
      if(pinCancel)break;
      if(bytes+blob.size>300*1048576)throw new Error(tr('Die Sammlung überschreitet 300 MB. Wähle weniger Vorschauen.'));
      await stageItem(targetDb,generation,item,blob);bytes+=blob.size;saved++;
     }
     $('ch-offline-progress').value=saved;
     message(tr`${count(saved)} Vorschauen vorbereitet · ${(bytes/1048576).toFixed(1)} MB`);
    }
   }
   if(pinCancel){message(tr('Download gestoppt. Die bisherige Sammlung bleibt erhalten.'));return;}
   if(targetKey!==cacheKey)throw new Error(tr('Die Galerie wurde geändert. Bitte erneut versuchen.'));
   const shell=await caches.open('nextgallery-shell-'+targetKey);
   for(const[url,response]of shellResources)await shell.put(url,response);
   await commitCollection(targetDb,generation,{settings:savedSettings,bytes,saved:Date.now(),count:saved,failed:0});
   committed=true;releaseUrls();await storage();
   message(tr`${count(saved)} Vorschauen gespeichert.`+(reg?'':tr(' Für erneutes Öffnen ohne Verbindung lade die Offline-Datei herunter oder vertraue dem Serverzertifikat auf diesem Gerät.')));
   navigator.storage?.persist?.().catch(()=>{});
  }catch(error){
   error.message=tr('Nicht aktualisiert. Die bisherige Sammlung bleibt erhalten.')+' '+error.message;
   error.retry=()=>pin();throw error;
  }finally{
   if(generation&&!committed)await discardCollection(targetDb,generation).catch(()=>{});
   pinning=false;offlineStatus();$('ch-pin-cancel').hidden=true;$('ch-offline-progress').hidden=true;updateSettings();
  }
 }
 function confirmOfflineRemoval(){const dialog=$('ch-offline-confirm');return new Promise(resolve=>{let settled=false;const done=value=>{if(settled)return;settled=true;dialog.close();resolve(value);};$('ch-offline-confirm-cancel').onclick=()=>done(false);$('ch-offline-confirm-ok').onclick=()=>done(true);dialog.oncancel=event=>{event.preventDefault();done(false);};dialog.onclose=()=>done(false);dialog.showModal();$('ch-offline-confirm-cancel').focus();});}
 on('ch-pin','click',pin);on('ch-pin-cancel','click',()=>{pinCancel=true;});on('ch-clear-offline','click',async()=>{if(pinning)pinCancel=true;if(!await confirmOfflineRemoval())return;if(db)await clear(db);releaseUrls();for(const key of await caches.keys())if(key==='nextgallery-shell-'+cacheKey)await caches.delete(key);await storage();message(tr('Die lokale Sammlung wurde entfernt.'));if(offlineMode)await load();});
 on('ch-export','click',async()=>{
  if(!db||!offlineItems.length||!exportShell||pinning||switching||exporting)return;
  exporting=true;updateSettings();
  try{
   const blobs={};for(const item of offlineItems){const blob=await readBlob(db,item.id);if(!blob)throw new Error(tr('Die Vorschau fehlt. Speichere die Sammlung erneut.'));blobs[item.id]=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error(tr('Vorschau konnte nicht exportiert werden.')));r.readAsDataURL(blob);});}
   const shell=await caches.open('nextgallery-shell-'+cacheKey);
   const texts=await Promise.all(['css/main.css','js/main.js','js/map.js'].map(async p=>{const cached=await shell.match(ctx.assets+p);if(!cached)throw new Error(tr('Speichere die Sammlung erneut, um die Offline-Datei zu erstellen.'));return cached.text();}));
   const copy=exportShell.cloneNode(true);
   const saved=offlineMeta.settings;
   const gallery=saved.galleries.find(g=>g.id===saved.activeGallery);
   const portableSettings={...saved,galleries:[{id:saved.activeGallery,name:gallery?.name||tr('Galerie'),roots:saved.roots}]};
   copy.dataset.context=JSON.stringify({
    base:'',assets:'',language:ctx.language,version:ctx.version,offline:true,portable:true,
    settings:portableSettings,items:offlineItems,blobs,meta:{...offlineMeta,settings:portableSettings}
   });
   copy.querySelectorAll('[data-ai-entry],a.ch-version').forEach(entry=>entry.remove());
   const code=s=>s.replace(/<\/script/gi,'<\\/script');
   const html='<!doctype html><html lang="'+(locale.startsWith('de')?'de':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NextGallery · Offline-Sammlung</title><style>'+texts[0]+'</style><body class="nextgallery-standalone">'+copy.outerHTML+'<script>'+code(texts[2])+'</script><script>'+code(texts[1])+'</script></body></html>';
   const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));discardDownload();const link=$('ch-download-file');link.href=url;link.hidden=false;link.className='ch-button';link.textContent=tr('Download wiederholen');$('ch-local-actions').prepend(link);link.click();message(tr('Offline-Datei erstellt. Sie enthält die gespeicherten Vorschauen und die Karte.'));
  }finally{exporting=false;updateSettings();}
 });
 document.addEventListener('click',async e=>{const link=e.target.closest('a[href]');if(link&&/\/logout(?:\?|$)/.test(link.href)){e.preventDefault();pinCancel=true;if(db)await clear(db);for(const key of registered()){indexedDB.deleteDatabase('nextgallery-'+key);await caches.delete('nextgallery-shell-'+key);}localStorage.removeItem(registryKey);location.href=link.href;}},true);
 window.addEventListener('offline',()=>{offlineMode=true;resetSearch();if(view==='ai'||view==='people')changeView('timeline').catch(handleError);updateSettings();message(tr('Keine Verbindung. Gespeicherte Vorschauen werden angezeigt.'));load().catch(handleError);});
 window.addEventListener('online',()=>{if(ctx.offline){message(tr('Verbindung wieder verfügbar. Öffne NextGallery in Nextcloud für aktuelle Medien.'));return;}offlineMode=false;resetSearch();message('');load().catch(handleError);});
 if(!ctx.offline){try{const r=await api('settings');settings=r.settings;cacheKey=r.cacheKey;await clearOld();}catch(e){offlineMode=true;message(e.message+tr(' Gespeicherte Vorschauen werden geladen.'));}}
 await storage();if(ctx.offline&&offlineMeta)settings=offlineMeta.settings;updateSettings();await load();
 const initial=location.hash.slice(1);
 if(offlineMode)resetSearch();
 await changeView(views.includes(initial)?initial:'timeline',false);
 if(ctx.offline)message(tr('Offline-Sammlung · Zum Aktualisieren NextGallery in Nextcloud öffnen.'));
}
