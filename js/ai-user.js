(() => {
'use strict';
async function init(){
 const root=document.getElementById('media-ai-user');if(!root||root.dataset.ready)return;root.dataset.ready='1';
 root.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('keydown',event=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();const cancel=new Event('cancel',{cancelable:true});dialog.dispatchEvent(cancel);if(!cancel.defaultPrevented)dialog.close();}));
 const $=id=>document.getElementById(id),i18n=window.MediaAIi18n;i18n.language=root.closest('.mai-shell').dataset.language;i18n.apply(root);i18n.apply($('app-navigation'));root.lang=i18n.language;
 const STAGES=['descriptions','ocr','embeddings','faces','audio'];
 const DEFAULT_STAGES=['descriptions','ocr','embeddings'];
 const PHASE_LABELS={disabled:'Nicht eingerichtet',offline:'Worker offline',reset:'Wird gelöscht …',pausing:'Pausiere …',running:'Läuft',queued:'In der Warteschlange',rebuild:'Neuaufbau nötig',new:'Noch nicht gestartet',new_files:'Neue Dateien',error:'Mit Fehler gestoppt',paused:'Pausiert',done_errors:'Abgeschlossen mit Fehlern',finished:'Abgeschlossen'};
 const STAGE_TITLES={descriptions:'Beschreibung',ocr:'Texterkennung',embeddings:'Bildsuche',faces:'Personen',audio:'Videoton'};
 const DEFAULT_FACES_FILTERS={min_face_area:0.0025,min_sharpness:45.0,min_group_photos:3};
 const tr=(key,values)=>i18n.t(key,values),number=value=>Number(value||0).toLocaleString(i18n.language),node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 let config,status,statusClock=null,busy=false,pollError=false,view='overview',path='',offset=0,nextOffset=null,libraryBusy=false,libraryExpanded=false,logsCursor=null,logs=[],logsExpanded=false,logGeneration=0,logPending=null,refreshing=null,generation=0,libraryAgain=false,selectionDraft=null,selectionSaved='',selectionBusy=false,pickerPath='/',pickerKind='folders',pickerGeneration=0;
 const pendingControls=new Set();
 const controlKinds=kind=>kind==='both'?['descriptions','ocr','embeddings']:kind==='all'?STAGES:[kind];
 const message=(text,error=false)=>{pollError=false;$('mai-message').textContent=tr(text);$('mai-message').classList.toggle('mai-error',error);};
 async function api(endpoint,body){const r=await fetch((window.NextGallerySession||window.OC).generateUrl('/apps/nextgallery/ai/account/'+endpoint),{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{requesttoken:(window.NextGallerySession||window.OC).requestToken,'Content-Type':'application/json','Accept':'application/json'},body:body?JSON.stringify(body):undefined});let result;try{result=await r.json();}catch{throw Error(tr('Anfrage fehlgeschlagen (HTTP {code}).',{code:r.status}));}if(!r.ok)throw Error(tr(result.error||'Anfrage fehlgeschlagen.'));return result;}
 function confirm(title,text,label,destructive=false){
  const dialog=$('mai-user-confirm'),ok=$('mai-user-confirm-ok'),cancel=$('mai-user-confirm-cancel');
  $('mai-user-confirm-title').textContent=tr(title);
  $('mai-user-confirm-text').textContent=tr(text);
  ok.textContent=tr(label);ok.classList.toggle('mai-model-remove',destructive);
  return new Promise(resolve=>{
   const done=value=>{dialog.close();resolve(value);};
   ok.onclick=()=>done(true);cancel.onclick=()=>done(false);
   dialog.oncancel=e=>{e.preventDefault();done(false);};
   dialog.showModal();
   const body=dialog.querySelector('.mai-dialog-body');
   if(body)body.scrollTop=0;
   cancel.focus();
  });
 }
 // Expansion is local UI state. Polling updates content without moving focus
 // or replacing the buttons and open detail panels.
 for(const toggle of root.querySelectorAll('[data-task-details]')){
  toggle.onclick=()=>{
   const details=$(toggle.getAttribute('aria-controls'));
   const opening=details.hidden;
   details.hidden=!opening;
   toggle.setAttribute('aria-expanded',String(opening));
   toggle.title=tr(opening?'Details ausblenden':'Details anzeigen');
   toggle.closest('.mai-processing-card').classList.toggle('mai-open',opening);
  };
 }
 const names={paused:'Pausiert',idle:'Bereit',running:'Verarbeitung läuft',finished:'Abgeschlossen',error:'Fehler',deferred:'Wartet auf den Dienst',stopped:'Worker offline'};
 function duration(seconds){const value=Math.max(0,Math.round(Number(seconds)||0));return [Math.floor(value/3600)?Math.floor(value/3600)+' h':'',Math.floor(value%3600/60)?Math.floor(value%3600/60)+' min':'',value%60+' s'].filter(Boolean).join(' ');}
 const lane=kind=>status.pipelines?.[kind]||{...status,stats:status[kind==='descriptions'?'analysis_stats':'embedding_stats']||{}};
 // Totals come from the current inventory (same as the Files page); worker stats only describe its last run.
 let inventory=null,inventoryAt=0,inventoryBusy=false;
 // The overview counts current results in the selection. A full reset can
 // also affect other stored results, including results on shared files.
 function resetCount(kind){
  return config.reset_counts?.[kind]??({descriptions:config.description_count??config.metadata_count,ocr:config.ocr_count,embeddings:config.embedding_count,faces:config.faces_count,audio:config.audio_count})[kind]??0;
 }
 const sharedNotice='Ergebnisse von Dateien, die auch andere Konten öffnen können, bleiben für alle erhalten, bis jedes dieser Konten sie zurückgesetzt hat.';
 const running=()=>STAGES.some(kind=>lane(kind).state==='running');
 function totals(kind,value){
  const c=inventory;if(!c||(kind==='embeddings'&&status.embedding_rebuild?.required))return value.stats||{};
  return kind==='descriptions'?{done:c.done+c.changed,pending:c.pending+c.publishing,error:c.error}:kind==='ocr'?{done:c.ocr_done,pending:c.ocr_pending,error:c.ocr_error}:kind==='embeddings'?{done:c.embedded,pending:c.embedding_pending,error:c.embedding_error}:kind==='faces'?{done:c.faces_done??value.stats?.done??config.faces_count??0,pending:c.faces_pending??value.stats?.pending??0,error:c.faces_error??value.stats?.error??0}:{done:c.audio_done??value.stats?.done??config.audio_count??0,pending:c.audio_pending??value.stats?.pending??0,error:c.audio_error??value.stats?.error??0};
 }
 async function loadInventory(force=false){
  if(inventoryBusy||(!force&&Date.now()-inventoryAt<(running()?10000:30000)))return;
  inventoryBusy=true;try{inventory=(await api('inventory')).counts;inventoryAt=Date.now();render();}catch{}finally{inventoryBusy=false;}
 }
 function render(){
  if(!config||!status)return;
  const searchState=$('mai-search-index-status');if(searchState&&config.search_index){const index=config.search_index;searchState.textContent=tr(index.state==='unavailable'?'Suche derzeit nicht verfügbar. Bitte den Administrator kontaktieren.':index.state==='ready'?(index.pending_files?'Suchdaten werden aktualisiert.':'Suche bereit.'):'Suchdaten werden automatisch eingerichtet.');}
  const ready=config.available;$('mai-description-count').textContent=number(ready?ready.descriptions:(config.description_count??config.metadata_count));$('mai-ocr-count').textContent=number(ready?ready.ocr:config.ocr_count);$('mai-vector-count').textContent=number(ready?ready.embeddings:(config.embedding_current_count??config.embedding_count));
  const facesCount=$('mai-faces-count');if(facesCount)facesCount.textContent=number(config.faces_count??0);
  const facesLink=$('mai-faces-link');if(facesLink)facesLink.hidden=!(config.faces_enabled||Number(config.faces_count)>0);
  const audioCount=$('mai-audio-count');if(audioCount)audioCount.textContent=number(ready?ready.audio:(config.audio_count??0));
  const countHint=$('mai-vector-count-hint');if(countHint)countHint.textContent=tr(config.embedding_current_count===null||config.embedding_current_count===undefined?'Bilder und Video-Standbilder, auch ohne Beschreibung.':'Dateien mit Bildvektoren für das aktuelle Modell.')+(config.embedding_current_count!==null&&config.embedding_current_count!==undefined&&config.embedding_current_count!==config.embedding_count?' '+tr('{count} Dateien insgesamt gespeichert.',{count:number(config.embedding_count)}):'');
  const health=tr(!status.online?'Worker offline':status.state==='running'?'Läuft':status.control?.requested?'In der Warteschlange':names[status.state]||'Bereit');$('mai-online').textContent=health;$('mai-online').dataset.state=status.online?status.state:'offline';$('mai-nav-status').textContent=health;
  for(const kind of STAGES){
   const value=lane(kind),running=value.state==='running',waiting=Boolean(value.control?.requested),paused=Boolean(value.control?.paused),reset=Boolean(value.control?.reset_requested),rebuild=kind==='embeddings'&&Boolean(status.embedding_rebuild?.required);
   const laneBusy=busy||pendingControls.has(kind);
   const enabled=kind==='descriptions'?config.analysis_enabled:kind==='ocr'?config.ocr_enabled:kind==='embeddings'?config.embedding_enabled:kind==='faces'?config.faces_enabled:(config.audio_enabled??config.audio?.enabled??false);
   const prefix=kind==='descriptions'?'':kind==='ocr'?'ocr-':kind==='embeddings'?'embedding-':kind==='faces'?'faces-':'audio-',progress=kind==='descriptions'?'mai-description-progress':kind==='ocr'?'mai-ocr-progress':kind==='embeddings'?'mai-vector-progress':kind==='faces'?'mai-faces-progress':'mai-audio-progress';
   const stats=totals(kind,value),doneNum=Number(stats.done)||0,pendingNum=Number(stats.pending)||0,errorNum=Number(stats.error)||0,totalNum=doneNum+pendingNum+errorNum;
   const donePct=totalNum>0?Math.min(100,Math.round(doneNum/totalNum*100)):0,errPct=totalNum>0?Math.min(100-donePct,Math.round(errorNum/totalNum*100)):0;
   const progressNode=$(progress);progressNode.style.setProperty('--done-pct',donePct+'%');progressNode.style.setProperty('--error-pct',(donePct+errPct)+'%');progressNode.dataset.hasProgress=enabled&&totalNum>0?'1':'0';
   const startBtn=root.querySelector('[data-start="'+kind+'"]'),card=startBtn?.closest('.mai-processing-card'),heading=card?.querySelector('h3'),pausing=running&&paused;
   // One phase per card decides badge, run text and actions. A lane without any finished or interrupted run was never started, even if its status file says "paused".
   const started=Boolean(value.last_run)||value.state==='finished';
   const phase=!enabled?'disabled':!value.online?'offline':reset?'reset':pausing?'pausing':running?'running':waiting?'queued':rebuild?'rebuild':!started&&(pendingNum>0||doneNum===0)?'new':pendingNum>0?(value.state==='finished'?'new_files':value.state==='error'?'error':'paused'):errorNum>0?'done_errors':'finished';
   const cardState={pausing:'paused',rebuild:'paused',new:'idle',new_files:'idle',done_errors:'partial'}[phase]||phase;
   const cardStateLabel=tr(PHASE_LABELS[phase]);
   if(card){
    card.dataset.cardState=cardState;
    const label=card.querySelector('[data-task-state]');
    if(label&&label.textContent!==cardStateLabel)label.textContent=cardStateLabel;
   }
   if(heading){heading.dataset.state=cardState;heading.dataset.stateLabel=cardStateLabel;}
   const text=enabled?tr('{done} erledigt · {pending} offen',{done:number(doneNum),pending:number(pendingNum)}):tr('Vom Administrator noch nicht eingerichtet.');
   // Keep the error action stable while the user is interacting with it.
   let progressText=progressNode.querySelector('span');
   if(!progressText){progressText=node('span');progressNode.replaceChildren(progressText);}
   // The inventory and stored results can differ, e.g. after changing
   // folders. Show both then, otherwise put the common count on one line.
   const stock=card.querySelector('.mai-stock'),count=card.querySelector('.mai-data-count');
   if(stock&&count){
    const same=enabled&&count.textContent===number(doneNum);
    stock.hidden=same;
    if(same){
     if(!progressText.contains(count))progressText.replaceChildren(count,document.createTextNode(''));
     progressText.lastChild.nodeValue=text.slice(count.textContent.length);
    }else{
     if(!stock.contains(count))stock.prepend(count);
     if(progressText.textContent!==text)progressText.textContent=text;
    }
   }else progressText.textContent=text;
   let errorsButton=progressNode.querySelector('button');
   if(enabled&&errorNum){
    if(!errorsButton){
     errorsButton=node('button');errorsButton.type='button';
     errorsButton.className='mai-text-button mai-error';
     errorsButton.onclick=()=>showErrors(kind);
     progressNode.append(errorsButton);
    }
    const label=tr(errorNum===1?'1 Fehler':'{count} Fehler',{count:number(errorNum)});
    if(errorsButton.textContent!==label)errorsButton.textContent=label;
   }else errorsButton?.remove();
   const controls=startBtn.closest('.mai-pipeline-controls'),focusedControl=document.activeElement,controlFocused=controls?.contains(focusedControl);
   const canPause=running||(waiting&&!rebuild),canResume=['paused','error'].includes(phase),canRetry=!waiting&&!running&&errorNum>0&&phase!=='new';
   // A retry run also processes pending files, so pending and failed files share one button.
   const combined=canRetry&&pendingNum>0&&['new_files','paused','error'].includes(phase);
   startBtn.hidden=canPause||canResume||phase==='done_errors';
   startBtn.disabled=startBtn.hidden||laneBusy||selectionDirty()||!value.online||value.admin_paused||reset||!enabled;
   startBtn.textContent=tr(rebuild?'Bildvektoren neu aufbauen':phase==='new_files'?(combined?'Neue Dateien und Fehler verarbeiten':'Neue Dateien verarbeiten'):phase==='finished'?'Auswahl erneut prüfen':'Lauf starten');startBtn.dataset.sendAction=combined?'retry':'start';
   for(const button of root.querySelectorAll('[data-user-action][data-kind="'+kind+'"]')){
    const action=button.dataset.userAction,allowed=action==='pause'?canPause:action==='resume'?canResume:canRetry&&!combined;
    button.disabled=laneBusy||!value.online||reset||!enabled||(action==='pause'?paused:value.admin_paused||selectionDirty())||!allowed;button.hidden=!allowed;
    if(action==='pause')button.textContent=tr(paused?'Pausiere …':running?'Pausieren':'Start abbrechen');
    if(action==='resume'){button.textContent=tr(combined?'Fortsetzen und Fehler erneut versuchen':'Fortsetzen');button.dataset.sendAction=combined?'retry':'resume';}
    // With only failed files left, retrying them is the main action.
    if(action==='retry')button.classList.toggle('primary',phase==='done_errors');
   }
   // Keep keyboard focus inside the shared control field when its primary action changes.
   if(controlFocused&&(focusedControl.hidden||focusedControl.disabled||focusedControl===controls))(controls.querySelector('button:not([hidden]):not(:disabled)')||controls).focus({preventScroll:true});
   const deleteButton=root.querySelector('[data-delete="'+kind+'"]');
   if(deleteButton)deleteButton.disabled=laneBusy||!value.online||running||waiting||reset||!resetCount(kind);
   renderCurrent(value,prefix,reset,waiting,cardStateLabel);

   const last=value.last_run;$('mai-'+prefix+'last').textContent=last?(Number(last.processed)===1?tr('Letzter Lauf: 1 Datei · {duration}',{duration:duration(last.seconds)}):tr('Letzter Lauf: {files} Dateien · {duration}',{files:number(last.processed),duration:duration(last.seconds)})):doneNum>0?tr('Vorhandene Ergebnisse werden mitgezählt.'):running||waiting||!enabled?'':tr('Noch kein Lauf gestartet.');
   $('mai-'+prefix+'queue-hint').textContent=value.admin_paused?tr(kind==='embeddings'?'Embedding-Läufe wurden vom Administrator pausiert.':kind==='ocr'?'OCR-Läufe wurden vom Administrator pausiert.':kind==='faces'?'Personenerkennungs-Läufe wurden vom Administrator pausiert.':kind==='audio'?'Videoton-Läufe wurden vom Administrator pausiert.':'Beschreibungs-Läufe wurden vom Administrator pausiert.'):waiting&&value.worker_busy?tr('Ein anderer Lauf ist aktiv. Dein Lauf startet anschließend.'):pausing?tr(kind==='audio'?'Pause angefordert: Die aktuelle Transkription wird beendet.':'Pause angefordert: Die aktuelle Datei wird abgeschlossen.'):running?tr(kind==='audio'?'Pausieren beendet die aktuelle Transkription.':'Pausieren greift nach der aktuellen Datei.'):value.control?.pause_reason==='Löschen abgebrochen. Bitte die Ordnerauswahl prüfen.'?tr(value.control.pause_reason):value.control?.pause_reason||value.state==='error'?tr('Der letzte Lauf wurde mit Fehlern beendet oder pausiert. Prüfe die Fehlermeldungen unter „Dateien“ oder „Aktivitäten“.'):value.last_run?.embedding?.state==='preparing'?tr('Die Bildsuche ist noch nicht eingerichtet. Bitte den Administrator kontaktieren.') :'';
   const hint=$('mai-'+prefix+'queue-hint');
   const surface=hint.closest('.mai-run-surface');
   if(surface){
    // Routine pause guidance belongs with the explanation, warnings stay in view.
    const guidance=card.querySelector('.mai-task-detail');
    const routine=running&&!pausing&&!value.admin_paused;
    if(guidance&&routine&&hint.parentElement!==guidance)guidance.append(hint);
    else if(!routine&&hint.parentElement!==surface)surface.append(hint);
   }
   if(enabled&&!hint.textContent&&!waiting&&!reset&&config.folder_stages&&!config.folders.some(folder=>hasStage(config,folder,kind))){
    hint.textContent=tr('Noch kein Ordner für diese Verarbeitung ausgewählt.')+' ';
    const choose=node('button',tr('Ordner auswählen'));choose.type='button';choose.className='mai-text-button';
    choose.onclick=()=>$('mai-user-edit-selection').click();hint.append(choose);
   }
  }
  $('mai-user-rebuild').hidden=!status.embedding_rebuild?.required;
  renderSelection();
  const folders=config.folders.map(folder=>folder==='/'?tr('Alle meine Dateien'):folder);
  const title=$('mai-selection-title');
  if(title)title.textContent=folders.length===1?folders[0]:folders.length?tr('{count} Ordner',{count:number(folders.length)}):tr('Ordner und Zeitplan');
  $('mai-selection').textContent=!folders.length?tr('Wähle zuerst einen Ordner aus.'):config.schedule.enabled?
   tr('Täglich um {time}',{time:config.schedule.time})+' · '+config.schedule.timezone:tr('Manueller Start');
  $('mai-user-edit-selection').textContent=tr(folders.length?'Bearbeiten':'Ordner auswählen');
  $('mai-user-edit-selection').title=tr('Ordner und Zeitplan');
  if(title)title.title=folders.join(', ');
 }
 const filters=$('mai-user-filters'),filterToggle=$('mai-user-toggle-filters');
 if(filters&&filterToggle){
  const narrow=window.matchMedia('(max-width: 760px)');
  const toggleFilters=visible=>{
   filterToggle.setAttribute('aria-expanded',String(visible));
   filters.hidden=!visible;
  };
  toggleFilters(!narrow.matches);
  narrow.addEventListener('change',()=>toggleFilters(!narrow.matches));
  filterToggle.onclick=()=>toggleFilters(filters.hidden);
 }
 function clearFileSearch(){
  clearTimeout(searchTimer);
  $('mai-user-search').value='';
 }
 function showErrors(kind){
  clearFileSearch();
  $('mai-user-filter').value=kind==='descriptions'?'error':'all';$('mai-user-ocr-filter').value=kind==='ocr'?'error':'all';$('mai-user-embedding-filter').value=kind==='embeddings'?'error':'all';if($('mai-user-faces-filter'))$('mai-user-faces-filter').value=kind==='faces'?'error':'all';if($('mai-user-audio-filter'))$('mai-user-audio-filter').value=kind==='audio'?'error':'all';path='';
  history.replaceState(null,'','#library');show();
 }
 function renderCurrent(value,prefix,reset,waiting,phaseLabel){
  const target=$('mai-'+prefix+'current');target.replaceChildren();
  if(reset||!value.online||value.state!=='running'||!value.current){target.textContent=reset?tr('Deine KI-Daten werden gelöscht …'):!value.online?tr('Worker offline'):phaseLabel;return;}
  const current=value.current,files=current.files?.length?current.files:[current];
  if(current.stage==='preparing')target.append(node('span',tr('Dateiliste wird vorbereitet …')));
  else{if(files.length>1)target.append(node('strong',tr('Batch · {count} Dateien',{count:number(files.length)})));
  for(const file of files){
   const line=node('span',file.path||'');line.title=file.path||'';line.className='mai-current-path';target.append(line);
  }}
  const started=current.started_at??value.stage_started_at;
  if(Number.isFinite(Number(started))&&Number(started)>0){const elapsed=node('small');elapsed.dataset.startedAt=started;elapsed.className='mai-current-elapsed';target.append(elapsed);}
  updateElapsed();
 }
 function updateElapsed(){const now=statusClock?statusClock.time+(performance.now()-statusClock.receivedAt)/1000:Date.now()/1000;for(const label of root.querySelectorAll('[data-started-at]'))label.textContent=tr('Laufzeit: {duration}',{duration:duration(now-Number(label.dataset.startedAt))});}
 // Share polling requests, but fetch again after a mutation if an older refresh is still pending.
 function refresh(force=false){
  if(refreshing)return force?refreshing.then(()=>refresh(true)):refreshing;
  refreshing=(async()=>{try{const wasRunning=Boolean(status)&&running();[config,status]=await Promise.all([api('config'),api('status').then(value=>{statusClock={time:Number(value.server_time)||Date.now()/1000,receivedAt:performance.now()};return value;})]);if(pollError)message('');if(!selectionDraft||(!selectionDirty()&&!selectionBusy&&JSON.stringify(selectionFromConfig())!==selectionSaved))loadSelection();render();if(wasRunning&&!running())loadInventory(true);}catch(e){message(e.message,true);pollError=true;}finally{refreshing=null;}})();
  return refreshing;
 }
 const selectionForm=$('mai-user-selection-form'),timeZone=selectionForm.elements.timezone;
 const saveBar=$('mai-user-selection-bar'),saveHint=$('mai-user-selection-hint'),saveStatus=$('mai-user-selection-status');
 const zones=new Set(Array.from(timeZone.list?.options||[],option=>option.value).filter(value=>/^[A-Za-z]/.test(value)));
 let selectionError='',noticeTimer=null;
 // Mobile keyboards can resize just the visual viewport. Keep the active
 // input in the scrollable area as either the keyboard or save row opens.
 const viewport=window.visualViewport;
 function keyboardInset(){
  const inset=viewport&&viewport.scale===1?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;
  root.style.setProperty('--mai-keyboard',inset+'px');
 }
 viewport?.addEventListener('resize',keyboardInset);
 viewport?.addEventListener('scroll',keyboardInset);
 keyboardInset();
 const scrollPane=$('mai-personal-scroll');
 new ResizeObserver(()=>{
  const field=document.activeElement;
  if(!selectionForm.contains(field))return;
  const bounds=scrollPane.getBoundingClientRect(),rect=field.getBoundingClientRect();
  if(rect.bottom>bounds.bottom||rect.top<bounds.top)field.scrollIntoView({block:'nearest'});
 }).observe(scrollPane);
 function checkTimeZone(){timeZone.setCustomValidity(zones.size&&timeZone.value&&!zones.has(timeZone.value)?tr('Wähle eine Zeitzone aus der Liste.'):'');}
 function selectionFromConfig(){
  const f=config.faces_filters||{};
  return {
   folders:[...config.folders],exclude_folders:[...config.exclude_folders],
   folder_stages:Object.fromEntries(config.folders.map(path=>[path,STAGES.filter(kind=>hasStage(config,path,kind))])),
   enabled:config.schedule.enabled,schedule_time:config.schedule.time,timezone:config.schedule.timezone,
   faces_filters:{
    min_face_area:Number(f.min_face_area??DEFAULT_FACES_FILTERS.min_face_area),
    min_sharpness:Number(f.min_sharpness??DEFAULT_FACES_FILTERS.min_sharpness),
    min_group_photos:Number(f.min_group_photos??DEFAULT_FACES_FILTERS.min_group_photos)
   }
  };
 }
 function selectionDirty(){return selectionDraft&&JSON.stringify(selectionDraft)!==selectionSaved;}
 function loadSelection(){
  selectionDraft=selectionFromConfig();selectionSaved=JSON.stringify(selectionDraft);selectionError='';
  const fields=selectionForm.elements;
  fields.enabled.checked=selectionDraft.enabled;
  fields.schedule_time.value=selectionDraft.schedule_time;
  timeZone.value=selectionDraft.timezone;checkTimeZone();
  fields.faces_min_face_area.value=Number((selectionDraft.faces_filters.min_face_area*100).toPrecision(14));
  fields.faces_min_sharpness.value=selectionDraft.faces_filters.min_sharpness;
  fields.faces_min_group_photos.value=selectionDraft.faces_filters.min_group_photos;
  renderFolderSelection();
 }
 function renderFolderSelection(){
  for(const [key,id] of [['folders','mai-user-included'],['exclude_folders','mai-user-excluded']]){
   const list=$(id);list.replaceChildren();
   for(const path of selectionDraft[key]){
    const row=node('li'),label=path==='/'?tr('Alle meine Dateien'):path,actions=node('div');
    actions.className='mai-folder-actions';
    row.append(node('span',label));
    if(key==='folders'){
     row.append(stageChoices(path));
     const manage=node('button',tr('KI-Daten verwalten'));
     manage.type='button';manage.className='mai-folder-delete-btn';
     manage.onclick=()=>openScopeDelete({folder:path,label});
     actions.append(manage);
    }
    const remove=node('button',tr('Entfernen'));remove.type='button';
    remove.setAttribute('aria-label',tr('Ordner entfernen: {path}',{path}));
    remove.disabled=key==='folders'&&selectionDraft[key].length===1;
    remove.onclick=()=>{
     selectionDraft[key]=selectionDraft[key].filter(p=>p!==path);
     if(key==='folders')delete selectionDraft.folder_stages[path];
     selectionError='';renderFolderSelection();render();
     root.querySelector('[data-pick-folder="'+key+'"]').focus({preventScroll:true});
    };
    actions.append(remove);row.append(actions);list.append(row);
   }
   if(!list.childElementCount)list.append(node('li',tr('Keine Ordner ausgeschlossen.')));
  }
  updateStageLocks();
 }
 // One checkbox per pipeline; at least one stays ticked, otherwise the folder would be an exclusion.
 function stageChoices(path){const box=node('div'),inputs=[];box.className='mai-folder-stages';box.setAttribute('role','group');box.setAttribute('aria-label',tr('Verarbeitung für {path}',{path:path==='/'?tr('Alle meine Dateien'):path}));for(const [stage,title] of [['descriptions','Beschreibung'],['ocr','Texterkennung'],['embeddings','Bildsuche'],['faces','Personen'],['audio','Videoton']]){const label=node('label'),input=node('input');label.className='mai-check';input.type='checkbox';input.dataset.stage=stage;input.dataset.path=path;input.checked=Boolean(selectionDraft.folder_stages[path]?.includes(stage));input.onchange=()=>{selectionError='';selectionDraft.folder_stages[path]=inputs.filter(i=>i.checked).map(i=>i.dataset.stage);render();};inputs.push(input);label.append(input,tr(title));box.append(label);}return box;}
 function laneBusy(kind){const v=lane(kind);return v.state==='running'||Boolean(v.control?.requested)||Boolean(v.control?.reset_requested);}
 // Mirrors Settings::laneSelection: where one pipeline applies, ignoring folders that only repeat their parent's choice.
 function parentFolder(selection,path){let best=null;for(const other of selection.folders)if(other!==path&&(other==='/'||path.startsWith(other+'/'))&&(best===null||other.length>best.length))best=other;return best;}
 function hasStage(selection,folder,kind){return (selection.folder_stages?.[folder]||DEFAULT_STAGES).includes(kind);}
 function laneSelection(selection,kind){const choices={};for(const folder of [...selection.folders].sort()){const parent=parentFolder(selection,folder),own=hasStage(selection,folder,kind);if(own!==(parent!==null&&hasStage(selection,parent,kind)))choices[folder]=own;}return JSON.stringify([choices,Object.keys(choices).length?[...selection.exclude_folders].sort():[],kind==='faces'?selection.faces_filters:null]);}
 function selectionConflicts(){if(!selectionDirty()||!status)return [];const saved=JSON.parse(selectionSaved);return STAGES.filter(kind=>laneBusy(kind)&&laneSelection(saved,kind)!==laneSelection(selectionDraft,kind));}
 // A running or queued pipeline keeps its choice for saved folders; at least one stage stays ticked per folder.
 function updateStageLocks(){
  if(!selectionDraft||!status)return;
  const saved=JSON.parse(selectionSaved);
  const active={descriptions:config.analysis_enabled,ocr:config.ocr_enabled,embeddings:config.embedding_enabled,faces:config.faces_enabled,audio:config.audio_enabled??config.audio?.enabled};
  const busyKinds=new Set();
  for(const box of $('mai-user-included').querySelectorAll('.mai-folder-stages')){
   const inputs=[...box.querySelectorAll('input[data-stage]')],checked=inputs.filter(i=>i.checked);
   for(const input of inputs){
    const stage=input.dataset.stage,label=input.closest('label'),off=!active[stage],last=checked.length===1&&input.checked;
    const busy=laneBusy(stage)&&saved.folders.includes(input.dataset.path);
    // Keep an opt-out possible when the admin switched off a saved stage.
    input.disabled=busy||last||(off&&!input.checked&&!saved.folder_stages[input.dataset.path]?.includes(stage));
    if(busy)busyKinds.add(tr(STAGE_TITLES[stage]));
    label.classList.toggle('mai-stage-busy',busy);
    label.classList.toggle('mai-stage-off',off);
    input.title=label.title=busy?tr('{stage} läuft gerade oder ist eingeplant. Zum Ändern zuerst pausieren und das Ende der aktuellen Datei abwarten.',{stage:tr(STAGE_TITLES[stage])}):off?tr('Vom Administrator deaktiviert'):last?tr('Wähle mindestens eine Verarbeitung pro Ordner.'):'';
   }
  }
  const note=$('mai-user-stage-note');
  note.hidden=!busyKinds.size;
  const message=busyKinds.size?tr('Zum Ändern zuerst pausieren und die aktuelle Datei abwarten ({pipelines}).',{pipelines:[...busyKinds].join(', ')}):'';
  if(note.textContent!==message)note.textContent=message;
 }
 function renderSelection(){
  if(!selectionDraft)return;
  const conflicts=selectionConflicts(),locked=conflicts.length>0,dirty=selectionDirty();
  $('mai-user-selection-fields').disabled=selectionBusy;updateStageLocks();
  $('mai-user-selection-save').disabled=selectionBusy||locked||!dirty;
  $('mai-user-selection-discard').disabled=selectionBusy;
  saveBar.hidden=!dirty;
  saveBar.dataset.state=selectionBusy?'saving':locked?'blocked':selectionError?'error':'dirty';
  if(dirty&&saveStatus.textContent)saveStatus.textContent='';
  const hint=selectionBusy?tr('Wird gespeichert …'):locked?
   tr('Diese Änderung betrifft eine laufende Verarbeitung ({pipelines}). Bitte zuerst pausieren und das Ende der aktuellen Datei abwarten.',{pipelines:conflicts.map(kind=>tr(STAGE_TITLES[kind])).join(', ')}):
   selectionError||tr('Ungespeicherte Änderungen');
  if(saveHint.textContent!==hint)saveHint.textContent=hint;
  const summaries={
   exclusions:number(selectionDraft.exclude_folders.length),
   schedule:selectionDraft.enabled?[selectionDraft.schedule_time,selectionDraft.timezone].join(' · '):tr('Deaktiviert'),
   'faces-filters':tr(Object.keys(DEFAULT_FACES_FILTERS).every(key=>DEFAULT_FACES_FILTERS[key]===selectionDraft.faces_filters[key])?'Standard':'Angepasst')
  };
  for(const summary of selectionForm.querySelectorAll('[data-selection-summary]')){
   const text=summaries[summary.dataset.selectionSummary];
   if(summary.textContent!==text)summary.textContent=text;
  }
 }
 function editSelection(){history.replaceState(null,'','#selection');show();}
 $('mai-user-edit-selection').onclick=()=>{if(root.closest('.mai-shell').dataset.embedded==='true')editSelection();else location.hash='selection';};
 $('mai-user-selection-discard').onclick=()=>{if(!selectionBusy){loadSelection();render();}};
 selectionForm.addEventListener('invalid',event=>{
  if(view!=='selection')editSelection();
  const section=event.target.closest('details');if(section)section.open=true;
 },true);
 function updateSelection({target}){
  if(!selectionDraft||selectionBusy||!target.name)return;
  selectionError='';
  if(target.name==='timezone')checkTimeZone();
  if(target.name.startsWith('faces_')){
   // An empty or invalid number is an edit too. Let the browser validate it
   // before submitting, without clamping the draft or losing it on polling.
   const key=target.name.slice(6),value=target.valueAsNumber;
   selectionDraft.faces_filters[key]=Number.isFinite(value)?(key==='min_face_area'?Number((value/100).toPrecision(14)):value):null;
  }else selectionDraft[target.name]=target.type==='checkbox'?target.checked:target.value;
  render();
 }
 selectionForm.addEventListener('input',updateSelection);
 selectionForm.addEventListener('change',updateSelection);
 selectionForm.onsubmit=async event=>{
  event.preventDefault();
  if(selectionBusy||!selectionDirty()||selectionConflicts().length||!selectionForm.reportValidity())return;
  selectionBusy=true;selectionError='';render();
  try{
   config=await api('config',{config:selectionDraft});
   loadSelection();path='';render();
   clearTimeout(noticeTimer);saveStatus.textContent=tr('Gespeichert');
   noticeTimer=setTimeout(()=>saveStatus.textContent='',4000);
   if(view==='library')await loadFiles(false);
   await refresh(true);
  }catch(e){selectionError=e.message||tr('Nicht gespeichert · erneut versuchen');}
  finally{selectionBusy=false;render();}
 };
 window.addEventListener('beforeunload',event=>{if(selectionDirty()){event.preventDefault();event.returnValue='';}});
 async function pickFolder(next){const request=++pickerGeneration;pickerPath=next;$('mai-user-picker-use').disabled=true;$('mai-user-picker-message').textContent=tr('Ordner werden geladen …');$('mai-user-picker-folders').replaceChildren();try{const data=await api('folders?'+new URLSearchParams({path:next}));if(request!==pickerGeneration||!$('mai-user-folder-picker').open)return;pickerPath=data.path;const crumbs=$('mai-user-picker-breadcrumbs');crumbs.replaceChildren();const home=node('button',tr('Alle meine Dateien'));home.type='button';home.onclick=()=>pickFolder('/');crumbs.append(home);if(pickerPath!=='/'){const parent=node('button',tr('Übergeordneter Ordner'));parent.type='button';parent.onclick=()=>pickFolder(pickerPath.substring(0,pickerPath.lastIndexOf('/'))||'/');crumbs.append(parent,node('span',pickerPath));}for(const child of data.folders){const button=node('button',child.name);button.type='button';button.onclick=()=>pickFolder(child.path);$('mai-user-picker-folders').append(button);}$('mai-user-picker-message').textContent=data.folders.length?'':tr('Keine weiteren Unterordner.');$('mai-user-picker-use').disabled=false;}catch(e){if(request===pickerGeneration)$('mai-user-picker-message').textContent=e.message;}}
 // Open long dialogs on the title and instructions, even after scrolling to
 // the bottom last time. Confirmation dialogs still focus the safe action.
 function openInfoDialog(dialog){
  const heading=dialog.querySelector('h3');
  heading.tabIndex=-1;
  dialog.showModal();
  heading.focus({preventScroll:true});
  dialog.scrollTop=0;
  const body=dialog.querySelector('.mai-dialog-body');if(body)body.scrollTop=0;
 }
 root.querySelectorAll('[data-pick-folder]').forEach(button=>button.onclick=()=>{
  pickerKind=button.dataset.pickFolder;
  $('mai-user-folder-title').textContent=tr(pickerKind==='folders'?'Ordner auswählen':'Ordner ausschließen');
  openInfoDialog($('mai-user-folder-picker'));pickFolder('/');
 });
 $('mai-user-picker-use').onclick=()=>{if(!selectionDraft[pickerKind].includes(pickerPath)){selectionError='';selectionDraft[pickerKind].push(pickerPath);if(pickerKind==='folders'){const parent=parentFolder(selectionDraft,pickerPath),stages=STAGES.filter(kind=>laneBusy(kind)?parent!==null&&hasStage(selectionDraft,parent,kind):DEFAULT_STAGES.includes(kind));selectionDraft.folder_stages[pickerPath]=stages.length?stages:[...DEFAULT_STAGES];}renderFolderSelection();render();}$('mai-user-folder-picker').close();};
 $('mai-user-picker-cancel').onclick=()=>$('mai-user-folder-picker').close();$('mai-user-folder-picker').onclose=()=>pickerGeneration++;
 async function control(action,kind='both'){
  const kinds=controlKinds(kind);
  if(busy||kinds.some(kind=>pendingControls.has(kind)))return;
  kinds.forEach(kind=>pendingControls.add(kind));render();
  try{
   await refresh();let id='';
   if(action!=='pause'&&(kind==='embeddings'||kind==='both')&&status.embedding_rebuild?.required){
    if(!await confirm('Bildvektoren neu aufbauen?','Das neue Modell benötigt passende Bildvektoren. Alte Vektoren werden je Datei nach erfolgreicher Neuberechnung automatisch entfernt. Währenddessen können Bildsuch-Treffer fehlen. Beschreibungen und Originaldateien bleiben erhalten.','Neu berechnen und starten'))return;
    id=status.embedding_rebuild.request_id;
   }
   await api('control',{action,kind,embedding_rebuild_id:id});message('');await refresh(true);
  }catch(e){message(e.message,true);}finally{kinds.forEach(kind=>pendingControls.delete(kind));render();}
 }
 root.querySelectorAll('[data-start]').forEach(button=>button.onclick=()=>control(button.dataset.sendAction||'start',button.dataset.start));root.querySelectorAll('[data-user-action]').forEach(button=>button.onclick=()=>control(button.dataset.sendAction||button.dataset.userAction,button.dataset.kind));
 root.querySelectorAll('[data-delete]').forEach(button=>button.onclick=async()=>{if(busy||pendingControls.size)return;busy=true;render();try{await refresh();const kind=button.dataset.delete,count=resetCount(kind);const text=tr(kind==='ocr'?'Erkannten Text löschen? Betroffene Dateien: {count}. Beschreibungen, Bildvektoren und Originaldateien bleiben erhalten.':kind==='descriptions'?'Beschreibungen, Tags und Objekte löschen? Betroffene Dateien: {count}. Erkannter Text, Bildvektoren und Originaldateien bleiben erhalten.':kind==='embeddings'?'Bildvektoren löschen? Betroffene Dateien: {count}. Beschreibungen und Originaldateien bleiben erhalten.':kind==='faces'?'Personendaten löschen? Betroffene Dateien: {count}. Beschreibungen, erkannter Text, Bildvektoren und Originaldateien bleiben erhalten.':'Videoton-Transkripte löschen? Betroffene Dateien: {count}. Beschreibungen, erkannter Text, Bildvektoren und Originaldateien bleiben erhalten.',{count:number(count)})+(kind==='faces'?'':' '+tr(sharedNotice));if(!await confirm(kind==='descriptions'?'Beschreibungsdaten löschen?':kind==='ocr'?'Erkannten Text löschen?':kind==='embeddings'?'Bildvektoren löschen?':kind==='faces'?'Personendaten löschen?':'Videoton-Daten löschen?',text,'Löschen',true))return;await api('delete',{kind,confirmation:kind,expected_count:count});message('Löschung angefordert.');await refresh();}catch(e){message(e.message,true);}finally{busy=false;render();}});
 async function deleteScoped({kind,folder='',file_id=0,label='',count=null,skipConfirm=false}){
  if(busy||pendingControls.size)return false;
  const stageLabel=tr(kind==='descriptions'?'Beschreibungen':kind==='ocr'?'Texterkennung (OCR)':kind==='embeddings'?'Bildvektoren':kind==='faces'?'Personendaten':kind==='audio'?'Videoton-Transkripte':'Alle KI-Ergebnisse');
  if(!skipConfirm){
   const title=tr('KI-Ergebnisse zurücksetzen?');
   const detail=count!==null?tr('{stage} für „{target}“ zurücksetzen ({count} Dateien)? Deine Originalfotos, Videos und Ordner bleiben vollständig erhalten.',{stage:stageLabel,target:label,count:number(count)}):tr('{stage} für „{target}“ zurücksetzen? Deine Originalfotos, Videos und Ordner bleiben vollständig erhalten.',{stage:stageLabel,target:label});
   const warning=folder&&view==='library'&&hasFileFilter()?' '+$('mai-user-scope-filter-warning').textContent:'';
   if(!await confirm(title,detail+warning+(kind==='faces'?'':' '+tr(sharedNotice)),'KI-Ergebnisse zurücksetzen',true))return false;
  }
  busy=true;render();
  try{
   const result=await api('delete',{kind,confirmation:kind,folder,file_id});
   message(result.kept?tr('Zurückgesetzt. {count} geteilte Ergebnisse bleiben vorerst erhalten.',{count:number(result.kept)}):'KI-Ergebnisse zurückgesetzt.');
   await Promise.all([refresh(true),loadInventory(true)]);
   if(view==='library')await loadFiles(false);
   return true;
  }catch(e){message(e.message,true);return false;}finally{busy=false;render();}
 }
 function openScopeDelete({folder='',file_id=0,label='',counts=null}){
  const dialog=$('mai-user-scope-delete');if(!dialog)return;
  $('mai-user-scope-filter-warning').hidden=!(folder&&view==='library'&&hasFileFilter());
  $('mai-user-scope-delete-title').textContent=tr(file_id>0?'KI-Daten der Datei':'KI-Daten der Ordnerauswahl');
  $('mai-user-scope-delete-target').textContent=label;
  const box=$('mai-user-scope-delete-options');box.replaceChildren();
  const specs=[
   ['descriptions','Nur Beschreibungen zurücksetzen','KI-Bildbeschreibung, Schlagwörter und Objekte zurücksetzen (Originale bleiben erhalten)'],
   ['ocr','Nur Texterkennung (OCR) zurücksetzen','Erkannten Bildtext zurücksetzen (Originale bleiben erhalten)'],
   ['embeddings','Nur Bildvektoren zurücksetzen','Suchvektoren der visuellen Bildsuche zurücksetzen (Originale bleiben erhalten)'],
   ['faces','Nur Personendaten zurücksetzen','Gesichtserkennung für diesen Bereich zurücksetzen (Originale bleiben erhalten)'],
   ['audio','Nur Videoton zurücksetzen','Audio-Transkripte von Videos zurücksetzen (Originale bleiben erhalten)'],
   ['all','Alle fünf KI-Kategorien hier zurücksetzen','Alle gespeicherten KI-Ergebnisse in diesem Bereich zurücksetzen (Originale bleiben erhalten)']
  ];
  for(const [kind,title,sub] of specs){
   const cnt=counts?(kind==='all'?(counts.descriptions+counts.ocr+counts.embeddings+counts.faces+(counts.audio||0)):counts[kind]??0):null;
   const btn=node('button');btn.type='button';btn.className='mai-scope-option'+(kind==='all'?' mai-scope-option-all':'');
   const left=node('div');left.append(node('strong',tr(title)));btn.title=tr(sub);
   btn.append(left);
   if(cnt!==null){const badge=node('em',kind==='all'?tr('Alle Kategorien'):tr('{count} mit KI-Daten',{count:number(cnt)}));btn.append(badge);btn.disabled=cnt===0;}
   btn.onclick=async()=>{dialog.close();await deleteScoped({kind,folder,file_id,label,count:kind==='all'?null:cnt});};
   box.append(btn);
  }
  $('mai-user-scope-delete-cancel').onclick=()=>dialog.close();
  openInfoDialog(dialog);
 }
 function show(){scrollPane.scrollTop=0;const hash=location.hash.slice(1).split('?')[0];view=['selection','mai-pipeline-settings'].includes(hash)?'selection':['library','mai-library'].includes(hash)?'library':['activity','mai-pipeline-logs'].includes(hash)?'activity':'overview';root.querySelectorAll('[data-user-view]').forEach(section=>section.hidden=section.dataset.userView!==view);const ids={selection:'mai-pipeline-settings',overview:'mai-pipeline-status',library:'mai-library',activity:'mai-pipeline-logs'};$('app-navigation').querySelectorAll('[data-nav-target]').forEach(link=>{link.classList.toggle('is-active',link.dataset.navTarget===ids[view]);if(link.dataset.navTarget===ids[view])link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});$('mai-page-title').textContent=tr({selection:'Ordner und Zeitplan',overview:'Meine Verarbeitung',library:'Meine Dateien',activity:'Aktivitäten'}[view]);if($('mai-page-subtitle'))$('mai-page-subtitle').textContent=tr({overview:'',library:'',selection:'',activity:''}[view]);$('app-navigation').dataset.collapsed='true';$('mai-nav-toggle').setAttribute('aria-expanded','false');if(view==='library')loadFiles(false);if(view==='activity')loadLogs(false);if(view==='overview')loadInventory(true);}
 $('mai-nav-toggle').onclick=()=>{const open=$('app-navigation').dataset.collapsed==='true';$('app-navigation').dataset.collapsed=String(!open);$('mai-nav-toggle').setAttribute('aria-expanded',String(open));};window.addEventListener('hashchange',show);
 function folder(next){path=next;offset=0;loadFiles(false);}
 function appendProcessingError(row,stage,error){
  if(!error)return;
  const raw=String(error),text=/Image data is empty|empty (?:image|file)|0 bytes/i.test(raw)?'Die Bilddatei ist leer. Prüfe das Original in Nextcloud.':/exceeds.*(?:pixel|memory).*guard|exceeds.*decode.*guard/i.test(raw)?'Das Bild überschreitet die Speicher- oder Pixelgrenze der Verarbeitung. Bitte den Administrator kontaktieren.':/truncated|incomplete/i.test(raw)?'Die Bilddatei ist unvollständig. Prüfe, ob sich das Original in Nextcloud öffnen lässt.':/cannot identify image|failed to decode image/i.test(raw)?'Die Bilddatei konnte nicht gelesen werden. Prüfe das Original und das Dateiformat.':/Expecting value: line|invalid json|JSONDecodeError/i.test(raw)?'Eine Verarbeitungsantwort konnte nicht gelesen werden. Versuche diese Datei erneut zu verarbeiten.':null;
  const box=node('div');box.className='mai-file-error';box.append(node('strong',tr(stage)),node('p',text?tr(text):raw));
  if(text){const details=node('details');details.append(node('summary',tr('Technische Details')),node('code',raw));box.append(details);}
  row.append(box);
 }
 function storedCounts(c){return {descriptions:c.stored_descriptions??(c.done+c.changed),ocr:c.stored_ocr??c.ocr_done,embeddings:c.stored_embeddings??c.embedded,faces:c.stored_faces??(c.faces_done||0),audio:c.stored_audio??(c.audio_done||0)};}
 function processingBadges(file){
  const video=file.mime.startsWith('video/');
  const stages=[
   [file.has_description?'Beschreibung vorhanden':file.status==='not_applicable'?'Beschreibung für diesen Ordner abgewählt':file.status==='error'?'Beschreibung fehlgeschlagen':'Ohne Beschreibung',file.has_description?'done':file.status==='not_applicable'?'off':file.status==='error'?'error':'pending'],
   [file.has_ocr?'Texterkennung abgeschlossen':file.ocr_status==='not_applicable'?(video?'Texterkennung für Videos nicht vorgesehen':'Texterkennung für diesen Ordner abgewählt'):file.ocr_status==='error'?'Texterkennung fehlgeschlagen':'Texterkennung offen',file.has_ocr?'done':file.ocr_status==='not_applicable'?'off':file.ocr_status==='error'?'error':'pending'],
   [file.has_embedding?'Bildvektoren vorhanden':file.embedding_status==='not_applicable'?'Bildsuche für diesen Ordner abgewählt':file.embedding_status==='error'?'Bildvektoren fehlgeschlagen':'Ohne Bildvektoren',file.has_embedding?'done':file.embedding_status==='not_applicable'?'off':file.embedding_status==='error'?'error':'pending'],
   [(file.has_faces||file.faces_status==='done')?'Personenerkennung abgeschlossen':file.faces_status==='not_applicable'?'Personenerkennung für diesen Ordner abgewählt':file.faces_status==='error'?'Personenerkennung fehlgeschlagen':'Ohne Personenerkennung',(file.has_faces||file.faces_status==='done')?'done':file.faces_status==='not_applicable'?'off':file.faces_status==='error'?'error':'pending'],
   [file.has_audio?'Transkript vorhanden':file.audio_status==='not_applicable'?(video?'Videoton für diesen Ordner abgewählt':'Videoton nur für Videos vorgesehen'):file.audio_status==='error'?'Transkription fehlgeschlagen':'Ohne Transkript',file.has_audio?'done':file.audio_status==='not_applicable'?'off':file.audio_status==='error'?'error':'pending']
  ];
  const status=node('div');
  status.className='mai-status-list';
  for(const [label,state] of stages){
   const badge=node('span',tr(label));
   badge.dataset.badgeState=state;
   status.append(badge);
  }
  // Errors stay visible without an extra tap. For routine files the full
  // breakdown is available on demand, even while the list is being polled.
  if(stages.some(([,state])=>state==='error')){
   status.classList.add('mai-user-badges');
   return status;
  }
  const done=stages.filter(([,state])=>state==='done').length;
  const total=stages.filter(([,state])=>state!=='off').length;
  const label=total?tr('{done} von {total} abgeschlossen',{done,total}):tr('Keine Verarbeitung ausgewählt');
  const details=node('details');
  details.className='mai-user-badges';
  details.append(node('summary',label),status);
  return details;
 }
 function fileRow(file){
  const row=node('div'),name=node('a',file.name);
  row.className='mai-user-file';
  name.href=(window.NextGallerySession||window.OC).generateUrl('/f/'+file.file_id);
  row.append(name,processingBadges(file));
  if(file.has_metadata||file.has_embedding||file.has_faces||file.faces_status==='done'||file.has_audio||file.audio_status==='done'){
   const open=node('button',tr('KI-Daten ansehen'));
   open.type='button';
   open.onclick=()=>showResult(file);
   row.append(open);
  }
  for(const [stage,error] of [
   ['Beschreibungen',file.error],['Texterkennung',file.ocr_error],['Bildvektoren',file.embedding_error],
   ['Personenerkennung',file.faces_error],['Videoton',file.audio_error]
  ])appendProcessingError(row,stage,error);
  return row;
 }
 async function loadFiles(more=false){if(libraryBusy){if(!more){generation++;libraryAgain=true;}return;}libraryBusy=true;const current=++generation;if(!more)offset=0;try{const query=new URLSearchParams({path,offset,filter:$('mai-user-filter').value,query:$('mai-user-search').value,embedding_filter:$('mai-user-embedding-filter').value,ocr_filter:$('mai-user-ocr-filter').value,faces_filter:$('mai-user-faces-filter')?.value||'all',audio_filter:$('mai-user-audio-filter')?.value||'all'});const result=await api('library?'+query);if(current!==generation)return;libraryExpanded=more;renderLibrarySummary(result);const list=$('mai-user-file-list');if(!more)list.replaceChildren();const crumbs=$('mai-user-breadcrumbs');crumbs.replaceChildren();crumbs.hidden=true;
   if(!more)for(const child of result.folders){const wrap=node('div'),row=node('button'),sc=storedCounts(child.counts),hasAny=(sc.descriptions+sc.ocr+sc.embeddings+sc.faces+sc.audio)>0;wrap.className='mai-user-folder-row';row.append(node('strong',child.name),node('span',tr('Medien: {total} · beschrieben: {descriptions} · OCR: {ocr} · Bildvektoren: {embeddings} · Personen: {faces} · Audio: {audio}',{total:number(child.counts.total),descriptions:number(sc.descriptions),ocr:number(sc.ocr),embeddings:number(sc.embeddings),faces:number(sc.faces),audio:number(sc.audio)})));row.type='button';row.className='mai-user-folder';row.onclick=()=>folder(child.path);const delBtn=node('button',tr('KI-Daten verwalten'));delBtn.type='button';delBtn.className='mai-folder-delete-btn';delBtn.disabled=!hasAny;delBtn.onclick=()=>openScopeDelete({folder:child.path,label:'/'+child.path.replace(/^\/+/,''),counts:sc});wrap.append(row,delBtn);list.append(wrap);}
   for(const file of result.files)list.append(fileRow(file));
   if(!result.files.length&&!result.folders.length&&!more)list.append(node('p',tr('Keine Dateien in dieser Auswahl.')));nextOffset=result.next_offset;offset=nextOffset||0;$('mai-user-files-more').hidden=nextOffset===null;$('mai-user-file-count').textContent=result.matched||!result.folders.length?tr('Dateien: {count}',{count:number(result.matched)}):'';
  }catch(e){message(e.message,true);}finally{libraryBusy=false;if(libraryAgain){libraryAgain=false;loadFiles(false);}}}
 function hasFileFilter(){
  return Boolean($('mai-user-search').value)||[...root.querySelectorAll('.mai-library-toolbar select')].some(select=>select.value!=='all');
 }
 function renderLibrarySummary(result){const box=$('mai-user-library-summary'),counts=result.folder.counts,sc=storedCounts(counts),hasAny=(sc.descriptions+sc.ocr+sc.embeddings+sc.faces+sc.audio)>0,targetFolder=path||'*',targetLabel=path?'/'+path:tr('Alle ausgewählten Dateien');
  for(const [selId,labels,vals] of [['mai-user-filter',['Alle Dateien','Mit Beschreibung','Noch offen','Fehler'],[counts.total,counts.done+counts.changed,counts.pending+counts.publishing,counts.error]],['mai-user-ocr-filter',['Alle Dateien','Texterkennung abgeschlossen','Noch offen','Fehler'],[counts.total,counts.ocr_done,counts.ocr_pending,counts.ocr_error]],['mai-user-embedding-filter',['Alle Dateien','Mit Bildvektoren','Noch offen','Fehler'],[counts.total,counts.embedded,counts.embedding_pending,counts.embedding_error]],['mai-user-faces-filter',['Alle Dateien','Personenerkennung abgeschlossen','Noch offen','Fehler'],[counts.total,counts.faces_done??0,counts.faces_pending??0,counts.faces_error??0]],['mai-user-audio-filter',['Alle Dateien','Transkription abgeschlossen','Noch offen','Fehler'],[counts.total,counts.audio_done??0,counts.audio_pending??0,counts.audio_error??0]]]){const sel=$(selId);if(!sel)continue;Array.from(sel.options).forEach((opt,idx)=>{if(idx===0)opt.textContent=tr(labels[0]);else opt.textContent=tr(labels[idx])+' ('+number(vals[idx])+')';});}
  if(filterToggle){
   const active=[...filters.querySelectorAll('select')].filter(s=>s.value!=='all').length;
   const badge=filterToggle.querySelector('strong');
   badge.hidden=!active;badge.textContent=number(active);
   filterToggle.setAttribute('aria-label',active?tr('Aktive Filter: {count}',{count:number(active)}):tr('Filter'));
  }
  box.replaceChildren();const head=node('div');head.className='mai-library-summary-head';const left=node('div');left.className='mai-library-context-left';
  if(path){const trail=node('div');trail.className='mai-library-trail';const top=node('button',tr('Alle ausgewählten Dateien'));top.type='button';top.onclick=()=>folder('');trail.append(top);const parts=path.split('/').filter(Boolean);parts.forEach((seg,idx)=>{const sep=node('span','›');sep.className='mai-crumb-sep';trail.append(sep);const target=parts.slice(0,idx+1).join('/');if(idx<parts.length-1){const segBtn=node('button',seg);segBtn.type='button';segBtn.onclick=()=>folder(target);trail.append(segBtn);}else{const cur=node('span',seg);cur.className='mai-crumb-current';trail.append(cur);}});left.append(trail);}
  left.append(node('p',tr(path?(Number(counts.total)===1?'1 Medium':'{count} Medien'):'Medien in dieser Ordnerauswahl: {count}',{count:number(counts.total)})));
  for(const [selId,stageLabel,errCount] of [['mai-user-filter','Beschreibungen',counts.error],['mai-user-ocr-filter','Texterkennung',counts.ocr_error],['mai-user-embedding-filter','Bildvektoren',counts.embedding_error],['mai-user-faces-filter','Personen',counts.faces_error],['mai-user-audio-filter','Videoton',counts.audio_error]]){if(!(Number(errCount)>0))continue;const errBtn=node('button',tr(Number(errCount)===1?'{stage}: 1 Fehler':'{stage}: {count} Fehler',{stage:tr(stageLabel),count:number(errCount)}));errBtn.type='button';errBtn.className='mai-library-err-badge';errBtn.onclick=()=>{clearFileSearch();for(const id of ['mai-user-filter','mai-user-ocr-filter','mai-user-embedding-filter','mai-user-faces-filter','mai-user-audio-filter'])if($(id))$(id).value=id===selId?'error':'all';loadFiles(false);};left.append(errBtn);}
  head.append(left);
  const actions=node('div');actions.className='mai-library-context-actions';
  if(hasFileFilter()){const resetBtn=node('button',tr('Filter zurücksetzen'));resetBtn.type='button';resetBtn.className='mai-filter-reset-btn';resetBtn.onclick=()=>{clearFileSearch();$('mai-user-filter').value='all';$('mai-user-ocr-filter').value='all';$('mai-user-embedding-filter').value='all';if($('mai-user-faces-filter'))$('mai-user-faces-filter').value='all';if($('mai-user-audio-filter'))$('mai-user-audio-filter').value='all';loadFiles(false);};actions.append(resetBtn);}
  if(path){const back=node('button',tr('Übergeordneter Ordner'));back.type='button';back.className='mai-crumb-up';back.onclick=()=>folder(path.includes('/')?path.slice(0,path.lastIndexOf('/')):'');actions.append(back);}
  if(hasAny){const delAll=node('button',tr(path?'Ordnerdaten verwalten':'KI-Daten verwalten'));delAll.type='button';delAll.className='mai-folder-delete-btn';delAll.onclick=()=>openScopeDelete({folder:targetFolder,label:targetLabel,counts:sc});actions.append(delAll);}
  if(actions.childElementCount)head.append(actions);
  box.append(head);}
 let resultGeneration=0;$('mai-user-result').addEventListener('close',()=>resultGeneration++);
 async function showResult(file){const request=++resultGeneration;$('mai-user-result-title').textContent=file.name;$('mai-user-result-content').textContent=tr('KI-Daten werden geladen …');openInfoDialog($('mai-user-result'));try{const data=file.has_metadata||file.has_audio||file.audio_status==='done'?await api('result?'+new URLSearchParams({file_id:file.file_id})):{available:false};if(request!==resultGeneration||!$('mai-user-result').open)return;const target=$('mai-user-result-content');target.replaceChildren();$('mai-user-result-title').textContent=file.name;
  const formatTime=sec=>{const s=Math.max(0,Math.floor(Number(sec)||0)),m=Math.floor(s/60);return String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
  if(data.available){if(data.stale)target.append(node('p',tr('Die Datei wurde seit der Beschreibung geändert.')));const analysis=data.metadata.analysis||data.metadata,vision=analysis.vision||{};for(const [label,text] of [['Beschreibung',vision.description],['Tags',(vision.tags||[]).join(', ')],['Objekte',(vision.objects||[]).join(', ')],['Erkannter Text',analysis.ocr?.text]]){if(!text)continue;target.append(node('h4',tr(label)),node('p',text));}
   if(analysis.audio){
    target.append(node('h4',tr('Videoton')));
    if(analysis.audio.no_audio){
     target.append(node('p',tr('Keine gesprochenen Inhalte oder kein Audiokanal erkannt.')));
    }else if(analysis.audio.text){
     target.append(node('p',analysis.audio.text));
     if(analysis.audio.segments?.length){
      const segDetails=node('details');segDetails.className='mai-segments-details';
      const summary=node('summary',tr('Zeitabschnitte anzeigen ({count})',{count:analysis.audio.segments.length}));
      const segList=node('div');segList.className='mai-transcript-segments';
      for(const s of analysis.audio.segments){
       const p=node('p');
       const time=node('span',`[${formatTime(s.start)} - ${formatTime(s.end)}] `);
       time.className='mai-segment-time';
       p.append(time,document.createTextNode(s.text));
       segList.append(p);
      }
      segDetails.append(summary,segList);
      target.append(segDetails);
     }
    }
   }
  }else if(!file.has_embedding&&!file.has_faces&&file.faces_status!=='done'&&!file.has_audio&&file.audio_status!=='done'){target.textContent=tr('Keine KI-Daten vorhanden.');return;}
  if(file.has_embedding||file.has_faces||file.faces_status==='done'||file.has_audio||file.audio_status==='done'){const summary=[];if(file.has_embedding)summary.push(tr('Bildvektoren vorhanden'));if(file.has_faces||file.faces_status==='done')summary.push(tr('Personenerkennung abgeschlossen'));if(file.has_audio||file.audio_status==='done')summary.push(tr('Videoton transkribiert'));target.append(node('p',summary.join(' · ')));}
  const delWrap=node('div');delWrap.className='mai-actions mai-file-delete-actions';const fileCounts={descriptions:file.has_description?1:0,ocr:file.has_ocr?1:0,embeddings:file.has_embedding?1:0,faces:(file.has_faces||file.faces_status==='done')?1:0,audio:(file.has_audio||file.audio_status==='done')?1:0};const delBtn=node('button',tr('KI-Ergebnisse dieser Datei verwalten …'));delBtn.type='button';delBtn.className='mai-folder-delete-btn';delBtn.onclick=()=>{$( 'mai-user-result').close();openScopeDelete({file_id:file.file_id,label:file.name,counts:fileCounts});};delWrap.append(delBtn);target.append(delWrap);
 }catch(e){if(request===resultGeneration)$('mai-user-result-content').textContent=e.message;}}
 $('mai-user-result-close').onclick=()=>$('mai-user-result').close();
 $('mai-user-library-refresh').onclick=()=>loadFiles(false);$('mai-user-embedding-filter').onchange=()=>loadFiles(false);$('mai-user-ocr-filter').onchange=()=>loadFiles(false);$('mai-user-filter').onchange=()=>loadFiles(false);if($('mai-user-faces-filter'))$('mai-user-faces-filter').onchange=()=>loadFiles(false);if($('mai-user-audio-filter'))$('mai-user-audio-filter').onchange=()=>loadFiles(false);$('mai-user-search').addEventListener('search',()=>loadFiles(false));let searchTimer;$('mai-user-search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>loadFiles(false),300);};$('mai-user-files-more').onclick=()=>loadFiles(true);
 function logSelection(){return [$('mai-user-log-date').value,$('mai-user-log-level').value,$('mai-user-log-kind').value].join('|');}
 function loadLogs(more=false){
  const selection=logSelection();
  if(logPending?.selection===selection)return logPending.promise;
  const request=++logGeneration;logsExpanded=more;
  const promise=(async()=>{try{
   const query=new URLSearchParams({date:$('mai-user-log-date').value,level:$('mai-user-log-level').value,kind:$('mai-user-log-kind').value,cursor:more?logsCursor||0:0});
   const result=await api('logs?'+query);if(request!==logGeneration)return;
   logs=more?[...logs,...result.entries]:result.entries;logsCursor=result.cursor;renderLogs();
  }catch(e){if(request===logGeneration)message(e.message,true);}finally{if(request===logGeneration)logPending=null;}})();
  logPending={selection,promise};return promise;
 }
 function renderLogs(){
  const box=$('mai-user-runs');box.replaceChildren();
  const events={run_start:'Lauf gestartet',run_finished:'Lauf abgeschlossen',file_finished:'Beschreibung gespeichert',embedding_finished:'Bildvektoren gespeichert',audio_finished:'Videoton transkribiert',file_error:'Dateifehler',embedding_error:'Fehler bei der Bildsuche',audio_error:'Fehler bei der Audio-Transkription',ai_reset_finished:'KI-Daten gelöscht',worker_error:'Verarbeitung angehalten',file_deferred:'Verarbeitung angehalten'};
  for(const row of logs){
   const error=row.level==='error'||String(row.event||'').endsWith('_error')||Boolean(row.error||row.reason);
   if(!events[row.event]&&!error)continue;
   const card=node('div');card.className='mai-user-file mai-activity-event';card.classList.toggle('mai-activity-error',error);card.dataset.event=row.event;
   const fileLabel={ocr:'Erkannter Text gespeichert',faces:'Gesichter gespeichert',audio:'Videoton transkribiert'}[row.kind];
   const event=tr((row.event==='file_finished'&&fileLabel)||events[row.event]||'Fehler');
   const kind=({descriptions:'Beschreibungen',ocr:'Texterkennung (OCR)',embeddings:'Visuelle Bildsuche',faces:'Personenerkennung',audio:'Videoton',both:'Beschreibungen und Bildsuche'})[row.kind]||row.kind;
   const showKind=kind&&!['embedding_finished','audio_finished','embedding_error','audio_error'].includes(row.event)
    &&!(row.event==='file_finished'&&(fileLabel||row.kind==='descriptions'));
   card.append(node('strong',event+(showKind?' · '+tr(kind):'')),node('span',new Date(row.time).toLocaleTimeString(i18n.language)));
   if(row.path){const file=node('p',row.path);file.className='mai-event-path';card.append(file);}
   if(error){const detail=node('p',row.error||row.reason||tr('Für diesen älteren Eintrag wurde kein Fehlergrund gespeichert.'));detail.className='mai-error mai-error-detail';card.append(detail);}
   if(row.event==='run_finished')card.append(node('p',tr('{count} Dateien',{count:number(row.processed)})+' · '+duration(row.seconds)+(row.errors?' · '+tr('{count} Fehler',{count:number(row.errors)}):'')));
   box.append(card);
  }
  if(!box.childElementCount)box.append(node('p',tr(logsCursor!==null?'Keine passenden Ereignisse in diesem Abschnitt. Weitere Ereignisse laden.':$('mai-user-log-level').value==='error'?'Keine Fehler in diesem Zeitraum.':'Keine Läufe an diesem Tag.')));
  $('mai-user-logs-more').hidden=logsCursor===null;
 }
 const date=new Date();$('mai-user-log-date').value=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');for(const id of ['mai-user-log-date','mai-user-log-level','mai-user-log-kind'])$(id).onchange=()=>loadLogs(false);$('mai-user-log-refresh').onclick=()=>loadLogs(false);$('mai-user-logs-more').onclick=()=>loadLogs(true);
 await refresh();show();const elapsedTimer=setInterval(()=>{if(!document.contains(root)){clearInterval(elapsedTimer);return;}if(!document.hidden)updateElapsed();},1000);const timer=setInterval(()=>{if(!document.contains(root)){clearInterval(timer);return;}if(!document.hidden){refresh();if(view==='overview')loadInventory();if(view==='activity'&&!logPending&&!logsExpanded)loadLogs(false);if(view==='library'&&!libraryExpanded&&!libraryBusy&&!root.querySelector('dialog[open],#mai-user-file-list details[open],#mai-user-file-list :focus,#mai-user-library-summary :focus'))loadFiles(false);}},5000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
