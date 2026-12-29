(() => {
'use strict';
async function init() {
 const root=document.getElementById('media-ai-admin'); if(!root || root.dataset.ready)return; root.dataset.ready='1';
 const i18n=window.MediaAIi18n;i18n.language=root.closest('.mai-shell')?.dataset.language||document.documentElement.lang;i18n.apply(root);i18n.apply(root.closest('.mai-shell')?.querySelector('#app-navigation'));root.lang=i18n.language;const tr=(key,values)=>i18n.t(key,values);
 const guide='https://github.com/wolpa29/nextcloud-nextgallery/blob/main/docs/EXTERNAL_EMBEDDING_SERVER'+(i18n.language==='en'?'.en':'')+'.md';
 root.querySelectorAll('[data-embedding-guide]').forEach(link=>{link.href=guide+(link.hasAttribute('data-custom-guide')?'#custom-models':'');link.hreflang=i18n.language;});
 root.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('keydown',event=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();const cancel=new Event('cancel',{cancelable:true});dialog.dispatchEvent(cancel);if(!cancel.defaultPrevented)dialog.close();}));
 const $=id=>document.getElementById(id); let config=null,lastStatus=null,canManage=false,modelProbe=null,installBusy=false,processingState=null;
 const api=async(path,body)=>{const r=await fetch((window.NextGallerySession||window.OC).generateUrl('/apps/nextgallery/ai/admin/'+path),{method:body?'POST':'GET',credentials:'same-origin',headers:{'requesttoken':(window.NextGallerySession||window.OC).requestToken,'Content-Type':'application/json','Accept':'application/json'},cache:'no-store',body:body?JSON.stringify(body):undefined}); if(!r.ok){let detail;try{detail=(await r.json()).error;}catch{}const error=Error(detail?tr(detail):tr('Anfrage fehlgeschlagen (HTTP {code}).',{code:r.status}));error.status=r.status;throw error;}return r.json();};
 const message=(text,error=false)=>{$('mai-message').textContent=tr(text);$('mai-message').classList.toggle('mai-error',error);};
 const el=(tag,text,raw=false)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=raw?text:tr(text);return n;};
 function promptField(stage,key,label,rows){const l=el('label',label),t=el('textarea');t.name=stage+'.'+key;t.rows=rows;t.maxLength=20000;t.dataset.defaultPrompt='1';l.append(t);const actions=el('div');actions.className='mai-actions mai-prompt-actions';const reset=el('button','Standardprompt wiederherstellen');reset.type='button';reset.dataset.promptReset='1';reset.setAttribute('aria-label',tr('Standardprompt wiederherstellen')+' · '+tr(label)+' · '+stageNameForPrompt(stage));const note=el('span');note.className='mai-muted';const standard=()=>config?.[stage]?.['default_'+key]||'';const update=()=>note.textContent=tr(!t.value||t.value===standard()?'Standardprompt aktiv':'Eigener Prompt');t.addEventListener('input',update);reset.onclick=()=>{t.value=standard();t.dispatchEvent(new Event('input',{bubbles:true}));};actions.append(reset,note);return [l,actions];}
 function stageNameForPrompt(stage){return tr(stage==='vision'?'Bildanalyse':'Texterkennung');}
 function group(className,...nodes){
  const block=el('div');block.className=className;block.append(...nodes);return block;
 }
 function fields(stage,label){
  const section=el('details');section.className='mai-model';section.dataset.modelStage=stage;
  const checkbox=(name,text)=>{
   const l=el('label',text),input=el('input');l.className='mai-check';
   input.type='checkbox';input.name=name;l.prepend(input);return l;
  };
  const field=(key,title,type='text',min,max)=>{
   const l=el('label',title),i=el('input');
   i.name=stage+'.'+key;i.type=type;i.required=key!=='api_key';i.autocomplete=type==='password'?'new-password':'off';
   if(min!==undefined){i.min=min;i.max=max;i.step=key.endsWith('temperature')?'any':'1';}
   if(key==='model'||key==='model_revision')i.maxLength=500;
   l.append(i);return l;
  };
  const transport=el('label','Modellzugang'),select=el('select');select.name=stage+'.transport';
  for(const [value,title] of [['lmstudio','LM Studio SDK'],['openai','OpenAI-kompatible HTTP-API']]){
   const option=el('option',title);option.value=value;select.append(option);
  }
  transport.append(select);
  const model=field('model','Modell-ID'),suggestions=el('datalist');
  suggestions.id='mai-'+stage+'-models';model.querySelector('input').setAttribute('list',suggestions.id);
  const access=group('mai-grid',field('url','API-Adresse','url'),transport,model,field('api_key','API-Key (leer = beibehalten)','password'));
  const clear=checkbox(stage+'.clear_api_key','Gespeicherten API-Key entfernen');
  // Model IDs from a previous server must not be suggested for a new endpoint.
  const clearSuggestions=()=>suggestions.replaceChildren();
  for(const key of ['url','api_key'])access.querySelector('[name="'+stage+'.'+key+'"]').addEventListener('input',clearSuggestions);
  clear.addEventListener('change',clearSuggestions);
  const probe=el('button','Bildanalyse und OCR prüfen');probe.type='button';probe.dataset.testModels=stage;
  probe.addEventListener('click',()=>$('mai-test').click());
  const feedback=el('span');feedback.className='mai-probe-feedback';
  const actions=group('mai-model-actions',clear,group('mai-actions',probe,feedback));

  const budget=field('model_max_pixels','Bildbudget des Encoders (Pixel, 0 = nur Kantengrenze)','number',0,67108864);
  const pixels=budget.querySelector('input'),hint=el('span');pixels.dataset.imageEdge='1';hint.className='mai-muted';
  pixels.addEventListener('input',()=>{
   hint.textContent=tr('Bis zu {mp} MP je Bild unabhängig vom Seitenverhältnis. Vollständiger Rahmen; Rasterausgleich mit kleinen weißen Rändern.',{mp:(Number(pixels.value)/1000000).toLocaleString(i18n.language,{maximumFractionDigits:2})});
  });
  budget.append(hint);
  const image=group('mai-grid',field('max_edge','Zusätzliche Kantengrenze (Pixel)','number',256,8192),budget);
  const advanced=el('details');advanced.className='mai-extra';
  const limits=group('mai-grid',
   field('model_revision','Modellstand (zur Dokumentation)'),
   field('timeout_seconds','Netzwerk-Wartezeit pro Anfrage (Sekunden)','number',15,7200),
   field('max_tokens','Max. Antwort-Tokens (0 = kein App-Limit)','number',0,32768),
   field('temperature','Temperatur','number',0,2),
   field('retry_temperature','Temperatur bei Korrektur','number',0,2),
   field('loop_retries','Korrekturversuche (0–3)','number',0,3),
   field('loop_repetitions','Gleiche Textblöcke bis Abbruch','number',3,20),
   field('numeric_loop_repetitions','Fortlaufende Zahlen-Labels bis Abbruch','number',20,200)
  );
  const imageSettings=group('mai-fieldset',el('h4','Bildgröße'),image,
   el('p','Das Pixelbudget muss zur gemessenen Encodergrenze passen. LM Studio SDK umgeht die zusätzliche Kantenverkleinerung; das Encoderlimit bleibt wirksam.'));
  const output=group('mai-fieldset',el('h4','Antwort und Korrekturen'),limits,
   checkbox(stage+'.stream','Antwort streamen und Schleifen früh abbrechen'),
   checkbox(stage+'.allow_reasoning_json','Qwen / LM Studio: schema-valides JSON aus Reasoning-Feld erlauben'),
   group('mai-model-requirements',
    el('p','Die Netzwerk-Wartezeit gilt pro Anfrage ohne empfangene Daten. Sie begrenzt weder die gesamte Zeit pro Bild noch gesundes Streaming-Reasoning.'),
    el('p','Ohne Streaming werden Schleifen erst nach der Antwort erkannt. Gesunde Denkprozesse haben kein App-Tokenlimit bei 0.')));
  const prompts=group('mai-fieldset',el('h4','Prompts'),
   group('mai-prompt',...promptField(stage,'prompt','Prompt (leer = bewährter Standard)',8)),
   group('mai-prompt',...promptField(stage,'retry_prompt','Korrektur-Prompt (leer = Standard)',4)),
   el('p','Leer oder unveränderter Standardtext verwendet den Standardprompt. Eigene Änderungen ersetzen ihn ab dem nächsten Lauf.'));
  advanced.append(el('summary','Erweiterte Modelleinstellungen'),group('mai-extra-content',imageSettings,output,prompts));
  const enabled=checkbox(stage==='vision'?'analysis_enabled':'ocr_enabled','Für Benutzer aktivieren');
  const body=group('mai-section-body',enabled,access,suggestions,actions);
  if(stage==='ocr'){
   body.append(group('mai-fieldset',el('h4','OCR-Ausschnitte'),
    group('mai-grid',field('tile_overlap_percent','Überlappung der OCR-Ausschnitte (%)','number',1,25),
     field('max_batch_images','Max. Bilder pro OCR-Anfrage (inklusive Gesamtbild)','number',2,64)),
    el('p','OCR sendet Gesamtbild und überlappende Originalausschnitte gemeinsam. Ausschnitte werden nicht verkleinert; die Bildanzahl muss zum Modellkontext passen.')));
  }
  body.append(advanced);section.append(el('summary',label),body);$('mai-model-settings').append(section);
 }
 fields('vision','Beschreibungen und Objekte');fields('ocr','Texterkennung (OCR)');

 function processingExplanation(){
  const form=$('mai-form'),dense=form.elements['embedding.enabled'].checked,local=form.elements['embedding.location'].value==='local';
  const gemma=form.elements['embedding.family'].value==='gemma2',automatic=local&&gemma&&form.elements['embedding.local_auto_setup'].checked;
  const custom=form.elements['embedding.family'].value==='custom';
  form.elements['embedding.family'].querySelector('[value="custom"]').disabled=local;
  root.querySelectorAll('[data-embedding-custom]').forEach(node=>node.hidden=local||!custom);
   root.querySelectorAll('[data-embedding-local]').forEach(n=>n.hidden=!local);
  root.querySelectorAll('[data-embedding-auto]').forEach(n=>n.hidden=!local||!gemma);
  root.querySelectorAll('[data-embedding-auto-help]').forEach(n=>n.hidden=!automatic);
  root.querySelectorAll('[data-embedding-family]').forEach(n=>n.hidden=automatic);
  root.querySelectorAll('[data-embedding-manual]').forEach(n=>{n.hidden=!local||automatic;for(const i of n.querySelectorAll('input'))i.required=local&&!automatic;});
  root.querySelectorAll('[data-embedding-model-id]').forEach(n=>n.hidden=automatic);
  root.querySelectorAll('[data-embedding-external]').forEach(n=>{
   n.hidden=local;
   for(const input of n.querySelectorAll('input'))input.disabled=local||!config?.can_configure_models;
  });
  root.querySelectorAll('[data-embedding-qwen]').forEach(n=>n.hidden=!local||form.elements['embedding.family'].value!=='qwen3_vl');
  renderRequirements(automatic,local);
  const vectorFields=['location','family','model','local_auto_setup','local_profile','local_model_path','local_qwen_source','model_revision','url','max_edge','video_frames'];const changed=config&&vectorFields.some(key=>{const input=form.elements['embedding.'+key];return input&&!input.disabled&&(input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value)!==config.embedding[key];});
  root.querySelectorAll('[data-embedding-rebuild-notice]').forEach(n=>{n.hidden=!(dense&&(lastStatus?.embedding_rebuild?.required||changed&&Number(config?.embedding_total_count)>0));n.textContent=tr('Vor dem Speichern kannst du den neuen Dienst prüfen. Bei gleichem Vektorraum bleiben vorhandene Bildvektoren automatisch erhalten.');});
  const provider=!local?'external':(form.elements['embedding.local_profile'].value==='full'?'full':'native');root.querySelectorAll('[data-embedding-provider]').forEach(n=>n.value=provider);
 }
 root.querySelectorAll('[data-embedding-provider]').forEach(select=>select.addEventListener('change',()=>{
  const provider=select.value,form=$('mai-form');form.elements['embedding.location'].value=provider==='external'?'external':'local';form.elements['embedding.local_auto_setup'].checked=['native','full'].includes(provider);form.elements['embedding.transport'].value='multimodal';
  if(provider==='external'&&form.elements['embedding.family'].value==='gemma2')form.elements['embedding.model'].value=form.elements['embedding.local_profile'].value==='full'?'embeddinggemma-2-full':'embeddinggemma-2';
  if(['native','full'].includes(provider)){form.elements['embedding.local_profile'].value=provider==='full'?'full':'lite';form.elements['embedding.family'].value='gemma2';form.elements['embedding.model'].value=provider==='full'?'embeddinggemma-2-full':'embeddinggemma-2';}
  updateSaveState();if(lastStatus)embeddingSetupStatus(lastStatus);
 }));
 for(const name of ['analysis_enabled','ocr_enabled','embedding.enabled','embedding.location','embedding.family','embedding.local_auto_setup'])$('mai-form').elements[name].addEventListener('change',processingExplanation);
 $('mai-form').elements['embedding.family'].addEventListener('change',()=>{const family=form.elements['embedding.family'].value;form.elements['embedding.model'].value=family==='gemma2'?(form.elements['embedding.local_profile'].value==='full'?'embeddinggemma-2-full':'embeddinggemma-2'):family==='qwen3_vl'?'Qwen/Qwen3-VL-Embedding-2B':config?.embedding.family==='custom'?config.embedding.model:'';updateSaveState();});
 function reportEmbeddingValidity(){
  for(const input of $('mai-form').elements){
   if((!input.name?.startsWith('embedding.')&&!input.dataset.scale)||input.disabled||input.checkValidity())continue;
   for(let parent=input.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
   input.reportValidity();return false;
  }
  return true;
 }
 $('mai-embedding-test').onclick=async()=>{
  if(!config||embeddingProbeBusy||saving||choosingModel||!reportEmbeddingValidity())return;
  const snapshot=formSnapshot('embedding'),target=$('mai-embedding-result');embeddingProbeBusy=true;embeddingProbeSnapshot=snapshot;target.textContent=tr('Embedding-Dienst wird geprüft …');target.classList.remove('mai-error');updateSaveState();
  try{const info=await api('embedding-test',{config:formConfig()});if(formSnapshot('embedding')!==snapshot)return;
   target.classList.toggle('mai-error',!info.ready||info.compatibility==='different');
   target.textContent=info.ready?tr('Bereit für Bilder, Video-Standbilder und Suchanfragen.')+' '+info.model+' · '+info.dimensions+(info.reason?'\n'+tr(info.reason):''):tr(info.message||info.reason);
  }catch(e){if(formSnapshot('embedding')===snapshot){target.classList.add('mai-error');target.textContent=e.message;}}
  finally{embeddingProbeBusy=false;updateSaveState();}
 };
 const workspace=window.MediaAIWorkspace.create({root,tr});
 const form=$('mai-form');
 // Seven decimal places distinguish every byte (1 MiB = 2^20 bytes) and
 // every pixel. Avoid long binary fractions while keeping legacy limits exact.
 const storageInputs=[...form.querySelectorAll('input[data-scale]')];
 const unitValue=(input,raw)=>Number((raw/Number(input.dataset.scale)).toFixed(7));
 function configValue(input){
  if(input.type==='checkbox')return input.checked;
  if(input.dataset.scale)return Math.round(input.valueAsNumber*Number(input.dataset.scale));
  return input.type==='number'?Number(input.value):input.value;
 }
 let savedSnapshot=null,saving=false,saveError='',choosingModel=false,embeddingProbeBusy=false,modelProbeBusy=false,embeddingProbeSnapshot=null,modelProbeSnapshot=null;
 window.addEventListener('beforeunload',event=>{if(savedSnapshot!==null&&formSnapshot()!==savedSnapshot){event.preventDefault();event.returnValue='';}});
 const formSnapshot=(group='')=>JSON.stringify([...form.elements].filter(i=>i.name&&(!group||i.name.startsWith(group+'.'))&&!i.disabled&&!i.readOnly).map(i=>[i.name,i.dataset.scale&&i.validity.valid?configValue(i):i.type==='checkbox'?i.checked:i.value]));
 function online(kind){return lastStatus?.pipelines?.[kind]?.online??lastStatus?.online;}
 // Keep the summary legible before the panel is opened, including pending edits.
 const iconPaths={
  descriptions:'M9 5h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7m0 6 5-5 4 4 4-5 5 5M5 2v6M2 5h6',
  ocr:'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 9V8h8v1m-4-1v8m-2 0h4',
  embeddings:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5M6 13l3-3 2 2 2-2 2 2',
  faces:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0',
  audio:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  processing:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 8l6 4-6 4Z',
  storage:'M4 5h16l2 9v5H2v-5l2-9Zm-2 9h20M6 17h1m3 0h1',
  limits:'M4 7h6m4 0h6M4 17h10m4 0h2M14 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm4 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'
 };
 function decorateSummary(summary,kind){
  const symbol=el('span'),copy=el('span'),title=el('strong'),subtitle=el('small');
  symbol.className='mai-setting-icon';symbol.dataset.icon=kind;symbol.setAttribute('aria-hidden','true');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');path.setAttribute('d',iconPaths[kind]);svg.append(path);symbol.append(svg);
  copy.className='mai-setting-label';title.append(...summary.childNodes);copy.append(title,subtitle);
  summary.append(symbol,copy);
  return subtitle;
 }
 for(const [selector,kind] of [['#mai-processing-admin','processing'],['#mai-advanced-settings details','storage'],['#mai-pipeline-settings','limits']]){
  decorateSummary(root.querySelector(selector+'>summary'),kind);
 }
 const storageSummary=root.querySelector('#mai-advanced-settings .mai-setting-label small');
 const unitNumber=new Intl.NumberFormat(i18n.language,{maximumFractionDigits:7});
 function updateStorageLimits(){
  for(const field of storageInputs){
   const {valueAsNumber:value,min,max}=field;
   const valid=Number.isFinite(value)&&value>=Number(min)&&value<=Number(max);
   field.setCustomValidity(valid?'':tr('Gib einen Wert zwischen {min} und {max} {unit} ein.',{
    min:unitNumber.format(min),max:unitNumber.format(max),unit:field.dataset.unit
   }));
  }
  const format=name=>{
   const field=form.elements[name];
   return field.validity.valid?unitNumber.format(field.valueAsNumber):'–';
  };
  const summary=tr('{pixels} MP · {image} MiB je Bild · {video} MiB je Video',{
   pixels:format('max_image_pixels'),image:format('max_download_bytes'),video:format('max_video_download_bytes')
  });
  if(storageSummary.textContent!==summary)storageSummary.textContent=summary;
 }
 function modelLabel(kind){
  const field=name=>form.elements[name].value.trim();
  switch(kind){
   case 'descriptions': return field('vision.model');
   case 'ocr': return field('ocr.model');
   case 'embeddings': return $('mai-embedding-provider').value==='external'?field('embedding.model'):$('mai-embedding-provider').selectedOptions[0]?.textContent;
   case 'faces': return 'YuNet · SFace';
   case 'audio': return 'Whisper · '+field('audio.model');
  }
 }
 const summaries=new Map();
 for(const [kind,name] of Object.entries({descriptions:'analysis_enabled',ocr:'ocr_enabled',embeddings:'embedding.enabled',faces:'faces.enabled',audio:'audio.enabled'})){
  const input=form.elements[name],summary=input.closest('details').querySelector('summary'),badge=el('span');
  input.closest('label').classList.add('mai-enable-service');
  const subtitle=decorateSummary(summary,kind);
  badge.className='mai-stage-status';badge.hidden=true;summary.append(badge);
  summaries.set(kind,{input,badge,subtitle});
 }
 function pipelineRunning(kind){return processingState?.pipelines?.[kind]?.running??lastStatus?.pipelines?.[kind]?.state==='running';}
 function blockedPipelines(){
  const blocked=new Set();if(!config)return [];
  for(const input of form.elements){
   if(!input.name||input.disabled||input.readOnly)continue;
   const [group,key]=input.name.split('.');let previous=key?config[group]?.[key]:config[group];
   if(input.dataset.defaultPrompt)previous=previous||config[group]?.['default_'+key];
   if(input.type==='checkbox')previous=Boolean(previous);
   const value=configValue(input);
   if(Array.isArray(previous))previous=previous.join('\n');
   if(value===(previous??''))continue;
   const kinds=group==='audio'?['audio']:group==='faces'?['faces']:group==='embedding'?['embeddings']:['ocr','ocr_enabled'].includes(group)?['ocr']:['vision','video','analysis_enabled'].includes(group)?['descriptions']:['descriptions','ocr','embeddings','faces','audio'];
   for(const kind of kinds)if(pipelineRunning(kind))blocked.add(kind);
  }
  return [...blocked];
 }
 function settingsBlocked(){return blockedPipelines().length>0;}
 function formConfig(){
  const value=structuredClone(config);
  for(const input of form.elements){if(!input.name||input.disabled)continue;let x=configValue(input);const parts=input.name.split('.');if(['folders','exclude_folders'].includes(input.name))x=input.value.split('\n').map(x=>x.trim()).filter(Boolean);if(input.dataset.defaultPrompt&&x===config[parts[0]]['default_'+parts[1]])x='';if(parts.length===2){if(!value[parts[0]])value[parts[0]]={};value[parts[0]][parts[1]]=x;}else value[parts[0]]=x;}
  if(form.elements['faces.cosine_threshold'])value.faces.cosine_threshold=Number(form.elements['faces.cosine_threshold'].value);
  return value;
 }
 // Match server constraints before probing or saving. A blank key normally
 // keeps the stored one. A new origin must not silently receive that key.
 function validateConnections(){
  for(const stage of ['vision','ocr','embedding']){
   const url=form.elements[stage+'.url'],key=form.elements[stage+'.api_key'],clear=form.elements[stage+'.clear_api_key'];
   let error='';
   if(url.value&&!url.disabled){
    try{
     const endpoint=new URL(url.value);
     if(!/^https?:\/\//.test(url.value)||/[\s\\?#]/.test(url.value)||endpoint.username||endpoint.password||url.value.length>2000)throw Error();
     if(config?.[stage]?.has_api_key&&!key.value&&!clear.checked&&new URL(config[stage].url).origin!==endpoint.origin)
      error=tr('Anderer Server. Gib einen neuen API-Key ein oder wähle „Gespeicherten API-Key entfernen“.');
    }catch{error=tr('HTTP(S)-Adresse ohne Zugangsdaten, Leerzeichen, Abfrage oder Fragment eingeben.');}
   }
   url.setCustomValidity(error);
   key.setCustomValidity(key.value&&clear.checked?tr('Zum Entfernen das Feld für den API-Key leeren.'):'');
   for(const field of ['model','model_revision']){
    const input=form.elements[stage+'.'+field];
    if(input.required)input.setCustomValidity(input.value&&!input.value.trim()?tr('Bitte einen Wert eingeben.'):'');
   }
   const budget=form.elements[stage+'.model_max_pixels'];
   if(budget)budget.setCustomValidity(budget.valueAsNumber>0&&budget.valueAsNumber<1024?tr('Gib 0 oder mindestens 1024 Pixel ein.'):'');
  }
 }
 function updateSaveState(){
  processingExplanation();validateConnections();updateStorageLimits();
  for(const [kind,{input,badge,subtitle}] of summaries){
   const label=config?modelLabel(kind):'';
   if(subtitle.textContent!==label)subtitle.textContent=label;
   const paused=processingState?.pipelines?.[kind]?.paused;
   const state=!input.checked?'off':paused?'paused':online(kind)===false?'offline':pipelineRunning(kind)?'running':'enabled';
   badge.hidden=!config;
   if(badge.dataset.state!==state){
    badge.dataset.state=state;
    badge.textContent=tr({off:'Deaktiviert',paused:'Pausiert',offline:'Worker offline',running:'Läuft',enabled:'Aktiviert'}[state]);
   }
  }
  const snapshot=formSnapshot(),dirty=savedSnapshot!==null&&snapshot!==savedSnapshot,blocked=dirty?blockedPipelines():[];
  if(embeddingProbeSnapshot!==null&&embeddingProbeSnapshot!==formSnapshot('embedding')){
   $('mai-embedding-result').textContent=tr('Eingaben geändert. Verbindung erneut prüfen.');
   $('mai-embedding-result').classList.remove('mai-error');embeddingProbeSnapshot=null;
  }
  if(modelProbeSnapshot!==null&&modelProbeSnapshot!==connectionSnapshot()){
   modelProbe=null;modelProbeSnapshot=null;setProbeMessage('Eingaben geändert. Verbindung erneut prüfen.');
  }
  const bar=$('mai-savebar'),block=bar.querySelector('[data-save-blocked]');
  block.hidden=!blocked.length;
  if(blocked.length){
   const reason=tr('Zum Speichern zuerst {pipelines} pausieren und den Abschluss der aktuellen Datei abwarten.',{pipelines:blocked.map(kind=>tr({descriptions:'Beschreibungen',ocr:'Texterkennung (OCR)',embeddings:'Visuelle Bildsuche · Embeddings',faces:'Personenerkennung · Gesichter',audio:'Videoton · Gesprochene Inhalte'}[kind])).join(', ')});
   const hint=block.querySelector('[data-save-blocked-text]');
   if(hint.textContent!==reason)hint.textContent=reason;
  }
  if(!dirty)saveError='';
  const state=savedSnapshot===null?'loading':saving||choosingModel?'saving':dirty?(blocked.length?'blocked':saveError?'error':'dirty'):'saved';
  const labels={loading:'Einstellungen werden geladen …',saving:'Wird gespeichert …',dirty:'Ungespeicherte Änderungen',blocked:'Speichern erst nach dem Pausieren möglich',error:'Nicht gespeichert · erneut versuchen',saved:'Gespeichert'};
  const status=bar.querySelector('[data-save-status]');
  if(status.dataset.state!==state){
   status.dataset.state=state;
   status.textContent=tr(labels[state]);
  }
  const error=$('mai-save-error');
  error.hidden=!saveError;
  if(error.textContent!==(saveError||''))error.textContent=saveError||'';
  bar.querySelector('[type=submit]').disabled=!dirty||saving||choosingModel||blocked.length>0;
  $('mai-discard').disabled=saving||choosingModel;
  bar.hidden=!dirty&&!saving;
  if(dirty)$('mai-save-feedback').textContent='';
  $('mai-embedding-test').disabled=savedSnapshot===null||embeddingProbeBusy||saving||choosingModel;
  $('mai-test').disabled=savedSnapshot===null||modelProbeBusy||saving||choosingModel;
  for(const action of root.querySelectorAll('[data-test-models]')){
   action.disabled=$('mai-test').disabled||!config?.can_configure_models;
  }
  $('mai-embedding-test').textContent=tr(embeddingProbeBusy?'Verbindung wird geprüft …':'Verbindung prüfen');
  renderEmbeddingInstall();
  renderFacesInstall();
 }
 root.querySelectorAll('[data-show-processing]').forEach(button=>button.onclick=()=>{workspace.show('settings');$('mai-processing-admin').open=true;$('mai-processing-admin').scrollIntoView({behavior:'smooth',block:'start'});});
 for(const event of ['input','change'])form.addEventListener(event,e=>{if(e.target.name){saveError='';updateSaveState();}});
 function loadForm(){if(!config.audio)config.audio={enabled:false,model:'small',language:'',device:'cpu',compute_type:'int8',cpu_threads:4,timeout_seconds:3600};if(!config.faces)config.faces={enabled:false,cosine_threshold:0.55,detection_threshold:0.9,min_face_size:32,min_group_size:3,max_edge:2048};for(const input of form.elements){if(!input.name)continue;const parts=input.name.split('.');let v=parts.length===2?config[parts[0]]?.[parts[1]]:config[parts[0]];if(input.dataset.defaultPrompt)v=v||config[parts[0]]['default_'+parts[1]];if(input.dataset.scale&&v!=null)input.value=unitValue(input,v);else if(input.type==='checkbox')input.checked=Boolean(v);else if(Array.isArray(v))input.value=v.join('\n');else input.value=v??'';} form.querySelectorAll('[data-image-edge]').forEach(i=>i.dispatchEvent(new Event('input')));const allowed=config.can_configure_models;form.elements.user_id.readOnly=true; $('mai-model-settings').querySelectorAll('input,select,button').forEach(i=>i.disabled=!allowed);$('mai-model-settings').querySelectorAll('textarea').forEach(i=>{i.readOnly=!allowed;i.dispatchEvent(new Event('input'));});root.querySelectorAll('#mai-embedding-settings input,#mai-embedding-settings select,[data-model-admin]').forEach(i=>i.disabled=!allowed);root.querySelectorAll('#mai-faces-settings input,#mai-faces-settings select,button[data-faces-install],#mai-audio-settings input,#mai-audio-settings select').forEach(i=>i.disabled=!allowed);processingExplanation();updateStorageLimits();savedSnapshot=formSnapshot();saveError='';updateSaveState(); }
 let feedbackTimer;
 function saveFeedback(text){
  const note=$('mai-save-feedback');
  clearTimeout(feedbackTimer);note.textContent=tr(text);
  feedbackTimer=setTimeout(()=>{note.textContent='';},2800);
 }
 $('mai-discard').addEventListener('click',()=>{
  if(!config||saving||choosingModel)return;
  for(const kind of ['vision','ocr']){
   const group=config[kind];
   if(form.elements[kind+'.url'].value!==group.url||form.elements[kind+'.api_key'].value||form.elements[kind+'.clear_api_key'].checked)
    $('mai-'+kind+'-models').replaceChildren();
  }
  loadForm();message('');saveFeedback('Änderungen verworfen');
  if(lastStatus)embeddingSetupStatus(lastStatus);
 });
 // Reveal collapsed panels before native validation tries to focus a field.
 form.addEventListener('invalid',event=>{
  for(let parent=event.target.parentElement;parent&&parent!==form;parent=parent.parentElement){
   if(parent.tagName==='DETAILS')parent.open=true;
  }
 },true);
 const bar=$('mai-savebar'),scrollPane=$('mai-settings-scroll');
 const layout=new ResizeObserver(()=>{
  root.style.setProperty('--mai-save-height',bar.offsetHeight+'px');
  const field=document.activeElement;
  if(bar.hidden||!scrollPane.contains(field))return;
  const bounds=field.getBoundingClientRect();
  if(bounds.bottom>bar.getBoundingClientRect().top-10||bounds.top<Math.max(0,scrollPane.getBoundingClientRect().top))
   field.scrollIntoView({block:'center'});
 });
 layout.observe(bar);layout.observe(scrollPane);
 // The on-screen keyboard can shrink just the visual viewport on mobile.
 const viewport=window.visualViewport;
 function keyboardInset(){
  const inset=viewport&&viewport.scale===1?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;
  root.style.setProperty('--mai-keyboard',inset+'px');
 }
 viewport?.addEventListener('resize',keyboardInset);
 viewport?.addEventListener('scroll',keyboardInset);
 keyboardInset();
 async function saveForm(){
  try{return await submitSettings();}
  catch(error){saveError=error.message;updateSaveState();return false;}
 }
 async function submitSettings(){
  if(!config||saving||choosingModel)return false;if(savedSnapshot===formSnapshot())return true;if(settingsBlocked()||!form.reportValidity())return false;
  const submittedSnapshot=formSnapshot(),v=formConfig();
  let embeddingChangeId='',embeddingChangeMode='',embeddingAutoRebuild=false;
  const keys=['location','family','model','local_auto_setup','local_profile','local_model_path','local_qwen_source','model_revision','url','max_edge','video_frames'];
  if(keys.some(key=>v.embedding[key]!==config.embedding[key])){
   choosingModel=true;updateSaveState();try{const preview=await api('embedding-change-preview',{config:v});
   if(formSnapshot()!==submittedSnapshot)return false;
   const choice=preview.compatible?{mode:'keep',rebuild:false}:await chooseEmbeddingChange(preview);if(!choice||formSnapshot()!==submittedSnapshot)return false;
   embeddingChangeId=preview.config_id;embeddingChangeMode=choice.mode;embeddingAutoRebuild=choice.rebuild;}finally{choosingModel=false;updateSaveState();}
  }
  saving=true;saveError='';updateSaveState();
  try{config=await api('config',{config:v,embedding_change_id:embeddingChangeId,embedding_change_mode:embeddingChangeMode,embedding_auto_rebuild:embeddingAutoRebuild});
   if(formSnapshot()===submittedSnapshot)loadForm();
   else{
    // Preserve edits made during the request, without resubmitting credentials.
    const submitted=JSON.parse(submittedSnapshot);
    for(const entry of submitted){
     const [name,value]=entry,input=form.elements[name];
     if(name.endsWith('.api_key')){if(input.value===value)input.value='';entry[1]='';}
     if(name.endsWith('.clear_api_key')){if(input.checked===value)input.checked=false;entry[1]=false;}
    }
    savedSnapshot=JSON.stringify(submitted);
   }
   message('');if(formSnapshot()===savedSnapshot)saveFeedback('Gespeichert');return true;}
  catch(e){saveError=e.message;return false;}
  finally{saving=false;updateSaveState();}
 }
 form.addEventListener('submit',e=>{e.preventDefault();saveForm();});
 function chooseEmbeddingChange(preview){
  const dialog=$('mai-embedding-change');$('mai-embedding-change-title').textContent=tr(preview.compatibility==='unverified'?'Embedding-Dienst prüfen':'Embedding-Modell wechseln');$('mai-embedding-change-text').textContent=preview.compatibility==='unverified'?tr('Der Vektorraum konnte noch nicht geprüft werden. Das beweist keinen Modellwechsel. Prüfe die Verbindung; vorhandene Vektoren bleiben beim Abbrechen erhalten.'):tr('Zurücksetzen löscht sofort alle Bildvektoren aller Benutzer und den lokalen Vektor-Verarbeitungsspeicher. Betroffene Dateien: {files} · Konten: {accounts}. Die Bildsuche füllt sich beim Neuaufbau wieder.',{files:Number(preview.files).toLocaleString(i18n.language),accounts:preview.accounts});
  const unverified=preview.compatibility==='unverified',keep=$('mai-embedding-change-keep');
  keep.disabled=!preview.compatible&&!unverified;keep.textContent=tr(unverified?'Speichern, später prüfen':'Vektoren behalten');
  $('mai-embedding-keep-reason').textContent=tr(preview.compatible?'Gleicher Vektorraum nachgewiesen. Vorhandene Vektoren können weiterverwendet werden.':preview.reason)+(unverified?' '+tr('Vorhandene Vektoren bleiben erhalten. Sobald der Dienst läuft, vergleicht der Worker den Vektorraum; bei Abweichung musst du den Neuaufbau bestätigen.'):'');
  $('mai-embedding-auto-rebuild').checked=true;
  $('mai-embedding-change-reset').disabled=preview.compatibility==='unverified';
  $('mai-embedding-auto-rebuild').closest('label').hidden=preview.compatibility==='unverified';
  $('mai-embedding-auto-rebuild').closest('label').nextElementSibling.hidden=preview.compatibility==='unverified';
  return new Promise(resolve=>{const finish=mode=>{dialog.close();resolve(mode?{mode,rebuild:mode==='reset'&&$('mai-embedding-auto-rebuild').checked}:null);};$('mai-embedding-change-cancel').onclick=()=>finish(null);$('mai-embedding-change-reset').onclick=()=>finish('reset');keep.onclick=()=>finish(unverified?'defer':'keep');dialog.oncancel=e=>{e.preventDefault();finish(null);};dialog.showModal();$('mai-embedding-change-cancel').focus();});
 }
 async function processing(){
  processingState=await api('processing');
  for(const kind of ['descriptions','ocr','embeddings','faces','audio']){
   const section=root.querySelector('[data-admin-pipeline="'+kind+'"]');
   if(!section)continue;
   const value=processingState.pipelines?.[kind]||processingState;
   section.querySelector('[data-processing-status]').textContent=tr(value.paused?(value.running?'Läufe gesperrt. Die aktuelle Datei wird noch abgeschlossen.':'Diese Verarbeitung ist durch den Administrator pausiert.'):'Benutzerläufe sind erlaubt.');
   const allow=section.querySelector('[data-processing-action="allow_runs"]'),pause=section.querySelector('[data-processing-action="pause_all"]');
   allow.hidden=!value.paused;allow.disabled=value.running;pause.hidden=Boolean(value.paused);pause.disabled=Boolean(value.paused);
   section.querySelector('[data-processing-accounts-summary]').textContent=tr('{count} Benutzer · {active} aktiv',{count:value.accounts?.length||0,active:(value.accounts||[]).filter(row=>row.state==='running'||row.requested).length});
   section.querySelector('[data-processing-accounts]').replaceChildren(...(value.accounts||[]).map(row=>el('li',row.user_id+' · '+tr(row.state==='running'?'Läuft':row.requested?'Vorgemerkt':row.paused?'Pausiert':'Bereit'),true)));
  }
 }
 root.querySelectorAll('[data-processing-action]').forEach(button=>button.onclick=async()=>{
  const action=button.dataset.processingAction,kind=button.dataset.kind;
  try{if(action==='pause_all'&&!await confirmModelAction(kind==='embeddings'?'Alle Embedding-Läufe pausieren?':kind==='ocr'?'Alle OCR-Läufe pausieren?':kind==='faces'?'Alle Läufe der Personenerkennung pausieren?':kind==='audio'?'Alle Videoton-Läufe pausieren?':'Alle Beschreibungs-Läufe pausieren?','Die aktuelle Datei wird abgeschlossen. Vorgemerkte Starts werden entfernt; neue und automatische Läufe dieser Verarbeitung sind bis zur Freigabe gesperrt. Die anderen Verarbeitungen laufen weiter.','Pausieren'))return;
   await api('processing',{action,kind});await processing();await status();
  }catch(error){message(error.message,true);}
 });
 function confirmModelAction(title,text,label,destructive=false){
  const dialog=$('mai-model-confirm');$('mai-model-confirm-title').textContent=tr(title);$('mai-model-confirm-text').textContent=tr(text);const ok=$('mai-model-confirm-ok');ok.textContent=tr(label);ok.classList.toggle('mai-model-remove',destructive);
  return new Promise(resolve=>{const finish=value=>{dialog.close();resolve(value);};$('mai-model-confirm-cancel').onclick=()=>finish(false);ok.onclick=()=>finish(true);dialog.oncancel=e=>{e.preventDefault();finish(false);};dialog.showModal();$('mai-model-confirm-cancel').focus();});
 }
 function renderRequirements(automatic,local){
  const full=$('mai-form').elements['embedding.local_profile'].value==='full';
  const lines=automatic?(full?[
   'Empfohlen: 4 CPU-Kerne · 6 GB freier RAM · 5 GB freier Speicher.',
   'Originalmodell (FP32) · ca. 1,52 GB Download plus Laufzeit.'
  ]:[
   'Empfohlen: 4 CPU-Kerne · 2 GB freier RAM · 2 GB freier Speicher.',
   'Sparsame LiteRT-Variante · ca. 388 MB Download plus Laufzeit.'
  ]):[];
  for(const n of root.querySelectorAll('[data-embedding-requirements]')){n.hidden=!automatic;n.replaceChildren(...lines.map(line=>el('p',line)));}
 }
 function selectedProfile(){return $('mai-embedding-provider').value==='full'?'full':'lite';}
 function selectedHealth(){const profile=selectedProfile(),health=lastStatus?.embedding_service;return (health?.profile||'lite')===profile?health:{profile,managed:true,installed:Boolean(lastStatus?.embedding_models?.[profile]?.installed),phase:lastStatus?.embedding_models?.[profile]?.installed?'installed':'not_installed'};}
 function renderEmbeddingInstall(){
  const native=['native','full'].includes($('mai-embedding-provider').value),profile=selectedProfile(),health=selectedHealth(),installed=health?.managed&&health.installed;
  const supported=profile==='lite'?(lastStatus?.embedding_setup_supported||health?.setup_supported):lastStatus?.embedding_setup_profiles?.includes('full');
  const active=lastStatus?.embedding_install_requested&&(lastStatus.embedding_install_profile||'lite')===profile&&['not_installed','disabled',undefined].includes(health?.phase)||['preparing','runtime','downloading','verifying'].includes(health?.phase);
  const dirty=savedSnapshot!==null&&savedSnapshot!==formSnapshot();
  root.querySelectorAll('[data-embedding-install]').forEach(button=>{
   button.hidden=!native||Boolean(installed);button.disabled=!config?.can_configure_models||!online('embeddings')||!supported||lastStatus?.embedding_remove?.requested||installBusy||active||saving||(dirty&&settingsBlocked());
   button.textContent=tr(active||installBusy?'Einrichtung läuft …':health?.phase==='error'?'Installation erneut versuchen':dirty?'Speichern und Gemma installieren':'Gemma installieren');
  });
  root.querySelectorAll('[data-embedding-remove]').forEach(button=>{button.hidden=!native||!installed;button.disabled=!config?.can_configure_models||!online('embeddings')||!lastStatus?.embedding_remove_supported||installBusy||lastStatus?.embedding_remove?.requested||lastStatus?.embedding_install_requested||pipelineRunning('embeddings');button.title=tr(pipelineRunning('embeddings')?'Zum Entfernen zuerst die laufende Verarbeitung pausieren.':'Modell und Laufzeit deinstallieren');});
 }
 root.querySelectorAll('[data-embedding-remove]').forEach(button=>button.addEventListener('click',async()=>{
  if(button.disabled)return;
  const label=tr(selectedProfile()==='full'?'Gemma 2 · Original':'Gemma 2 · sparsam');
  if(!await confirmModelAction('Modell deinstallieren',tr('{model} deinstallieren? Modell und Laufzeit werden gelöscht. Die Bildsuche mit dieser Variante ist bis zur erneuten Installation nicht verfügbar. Beschreibungen, OCR und gespeicherte Vektoren bleiben erhalten.',{model:label}),'Deinstallieren',true))return;
  installBusy=true;renderEmbeddingInstall();try{await api('embedding-remove',{profile:selectedProfile()});message('Deinstallation angefordert. Gespeicherte KI-Daten bleiben erhalten.');await status();}catch(e){message(e.message,true);}finally{installBusy=false;renderEmbeddingInstall();}
 }));
 root.querySelectorAll('[data-embedding-install]').forEach(button=>button.addEventListener('click',async()=>{
  if(button.disabled||installBusy)return;installBusy=true;renderEmbeddingInstall();
  try{
   const full=selectedProfile()==='full';
   if(!await confirmModelAction('Gemma auf diesem Host installieren?',tr(full?'Originalmodell: ca. 1,52 GB Download plus Laufzeit. Empfohlen sind 4 CPU-Kerne, 6 GB freier RAM und 5 GB freier Speicher. Deine Auswahl wird gespeichert. Es startet kein Medienlauf.':'Sparsame Variante: ca. 388 MB Download plus Laufzeit. Empfohlen sind 4 CPU-Kerne, 2 GB freier RAM und 2 GB freier Speicher. Deine Auswahl wird gespeichert. Es startet kein Medienlauf.'),'Installieren'))return;
   if(!await saveForm())return;
   await api('embedding-install',{});message('Gemma-Installation angefordert. Die Installation startet keinen Medienlauf.');await status();
  }catch(e){message(e.message,true);}
  finally{installBusy=false;renderEmbeddingInstall();}
 }));
 form.addEventListener('invalid',e=>{const view=e.target.closest('[data-view]');if(view)workspace.show(view.dataset.view);for(let p=e.target.parentElement;p&&p!==root;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;},true);
 // A schedule, description prompt or audio edit does not invalidate a server check.
 function connectionSnapshot(){
  return JSON.stringify(['vision','ocr'].map(stage=>['url','model','transport','api_key','clear_api_key'].map(key=>{
   const input=form.elements[stage+'.'+key];
   return input.type==='checkbox'?input.checked:input.value;
  })));
 }
 const hint=$('mai-connection-hint'),initialHint=hint.textContent;
 function setProbeMessage(text,error=false){
  const result=$('mai-model-result');
  hint.textContent=initialHint;
  for(const note of root.querySelectorAll('.mai-probe-feedback')){
   note.textContent=tr(text);note.classList.toggle('mai-error',error);delete note.dataset.connected;
  }
  result.textContent=tr(text);result.classList.toggle('mai-error',error);
 }
 function renderModels(){
  if(!modelProbe)return;
  const result=$('mai-model-result');
  const expanded=new Set([...result.querySelectorAll('details[open]')].map(card=>card.dataset.stage));
  result.replaceChildren();result.classList.remove('mai-error');
  const time=new Date(modelProbe.checked_at*1000);
  hint.textContent=tr('Geprüft: {time}',{time:time.toLocaleString(i18n.language,{dateStyle:'medium',timeStyle:'short'})});
  const cards=el('div');cards.className='mai-model-checks';
  const errors={connection_failed:'Verbindung fehlgeschlagen oder Zeitüberschreitung.',authentication_failed:'Authentifizierung am Modellserver fehlgeschlagen.',response_too_large:'Modellserver-Antwort ist zu groß.',invalid_response:'Modellserver liefert keine gültige Modellliste.',server_error:'Modellserver meldet einen Fehler.'};
  const number=x=>Number(x).toLocaleString(i18n.language);
  const stages=['vision','ocr'];
  for(const stage of stages){
   const info=modelProbe[stage];
   const choices=new Set([...(info.loaded_models||[]).map(model=>model.instance_id),...(info.models||[])]);
   $('mai-'+stage+'-models').replaceChildren(...Array.from(choices).filter(Boolean).map(id=>new Option(id,id)));
  }
  // Pixel budgets differ between image analysis and OCR even on a shared endpoint.
  const {model_max_pixels:visionBudget,...visionInfo}=modelProbe.vision;
  const {model_max_pixels:ocrBudget,...ocrInfo}=modelProbe.ocr;
  const combined=['url','model','transport'].every(key=>form.elements['vision.'+key].value===form.elements['ocr.'+key].value)
   &&JSON.stringify(visionInfo)===JSON.stringify(ocrInfo);
  for(const stage of combined?['vision']:stages){
   const info=modelProbe[stage],card=el('details'),summary=el('summary');
   card.className='mai-model-check';card.dataset.stage=stage;card.open=expanded.has(stage);
   const problem=!info.reachable?(errors[info.error]||'Verbindung fehlgeschlagen oder Zeitüberschreitung.'):!info.available?'Konfiguriertes Modell nicht verfügbar.':info.vision===false?'Das Modell unterstützt keine Bilder. Wähle ein Modell mit Bildunterstützung.':'';
   const label=combined?tr('Bildanalyse und OCR'):stageName(stage);
   const title=el('span'),model=info.configured_model||form.elements[stage+'.model'].value;
   title.className='mai-checked-service';title.append(el('strong',label,true));
   const context=info.context_length?number(info.context_length)+' '+tr('Tokens'):'';
   title.append(el('small',[model,context].filter(Boolean).join(' · '),true));
   const badge=el('span',problem?'Prüfung fehlgeschlagen':info.loaded===true?'Modell geladen':info.loaded===false?'Modell nicht geladen':'Verbunden · Ladestatus unbekannt');
   badge.className='mai-stage-status';badge.dataset.state=problem||info.loaded===false?'offline':info.loaded?'enabled':'unknown';
   for(const kind of combined?stages:[stage]){
    const note=root.querySelector('[data-model-stage="'+kind+'"] .mai-probe-feedback');
    note.textContent=problem?tr(problem):badge.textContent;note.dataset.connected=String(badge.dataset.state==='enabled');
    note.classList.toggle('mai-error',badge.dataset.state==='offline');
   }
   summary.append(title,badge);card.append(summary);
   const details=el('div');details.className='mai-model-facts';
   const list=el('dl');const item=(label,value)=>list.append(el('dt',label),el('dd',value,true));
   item('Konfiguriertes Modell',model);
   if(info.reachable){
    item('Geladener Kontext',context||tr('Nicht gemeldet'));
    item('Modellmaximum',info.max_context_length?number(info.max_context_length)+' '+tr('Tokens'):tr('Nicht gemeldet'));
    item('Bilder unterstützt',info.vision===true?tr('Ja'):info.vision===false?tr('Nein'):tr('Nicht gemeldet'));
    if(info.quantization)item('Quantisierung',info.quantization);
    if(info.architecture)item('Architektur',info.architecture);
   }
   details.append(list);
   if(info.loaded_models?.length){
    details.append(el('strong','Aktuell geladene Modelle'));
    const loaded=el('ul');
    for(const m of info.loaded_models)loaded.append(el('li',[m.name,m.instance_id,m.context_length?tr('{tokens} Tokens geladen',{tokens:number(m.context_length)}):tr('Kontextgröße nicht gemeldet')].filter(Boolean).join(' · '),true));
    details.append(loaded);
   }
   if(info.source==='openai'&&info.reachable)details.append(el('p','Dieser Server meldet keine geladenen Instanzen oder Kontextgrößen.'));
   card.append(details);
   if(problem){
    const reason=el('p',problem);reason.className='mai-error';details.prepend(reason);card.open=true;
   }
   if(info.loaded&&info.context_length&&['qwen35','qwen3vl','qwen3_vl'].includes(info.architecture)){
    for(const kind of combined?stages:[stage]){
     const pixels=Number(form.elements[kind+'.model_max_pixels']?.value??(kind==='vision'?visionBudget:ocrBudget));
     const count=kind==='vision'?(Number(form.elements['video.frame_count']?.value)||modelProbe.video_frames):(Number(form.elements['ocr.max_batch_images']?.value)||modelProbe.ocr_batch_images);
     if(!(pixels>0&&count>0))continue;
     const perImage=Math.ceil(pixels/1024),total=count*perImage,remaining=info.context_length-total;
     details.append(el('p',tr(kind==='vision'?'{count} Video-Frames benötigen bis zu {tokens} Bild-Tokens.':'{count} OCR-Bilder benötigen bis zu {tokens} Bild-Tokens.',{count,tokens:number(total)})));
     const space=el('p',remaining>0?tr('{tokens} Tokens bleiben vor Prompt, Denkprozess und Antwort.',{tokens:number(remaining)}):tr('Die gewählte Bildanzahl überschreitet bereits den geladenen Kontext.'));
     if(remaining<=0){space.className='mai-error';card.open=true;}details.append(space);
     details.append(el('p',tr('Rechnerisch bis zu {count} Bilder ohne Prompt und Ausgabe. Schätzung anhand des eingestellten Qwen-Pixelbudgets.',{count:Math.floor(info.context_length/perImage)})));
    }
   }
   cards.append(card);
  }
  result.append(cards);
 }
 $('mai-test').addEventListener('click',async()=>{
  if(!config||modelProbeBusy||saving||choosingModel||!form.reportValidity())return;
  const snapshot=connectionSnapshot(),button=$('mai-test');
  modelProbeBusy=true;modelProbeSnapshot=snapshot;modelProbe=null;
  setProbeMessage('Verbindung und Modellstatus werden geprüft …');button.setAttribute('aria-busy','true');updateSaveState();
  try{
   const result=await api('test',{config:formConfig()});
   if(connectionSnapshot()!==snapshot)return;
   modelProbeSnapshot=snapshot;modelProbe=result;renderModels();
  }catch(e){if(connectionSnapshot()===snapshot)setProbeMessage(e.message,true);}
  finally{modelProbeBusy=false;button.removeAttribute('aria-busy');updateSaveState();}
 });
 for(const name of ['video.frame_count','vision.model_max_pixels','ocr.model_max_pixels','ocr.max_batch_images'])form.elements[name].addEventListener('input',renderModels);
 const stageName=s=>tr({vision:'Bildanalyse',ocr:'Texterkennung'}[s]||s);
 function embeddingSetupStatus(s){
  const health=selectedHealth(),profile=selectedProfile(),native=['native','full'].includes($('mai-embedding-provider').value),local=native||config?.embedding?.enabled&&config.embedding.location==='local';
  let text='';
  if(local){
   const queued=s.embedding_install_requested&&(s.embedding_install_profile||'lite')===profile&&['not_installed','disabled',undefined].includes(health?.phase);
   text=!online('embeddings')?tr('Worker ist offline. Bitte starten, um Gemma zu installieren oder zu nutzen.'):native&&!(profile==='lite'?(s.embedding_setup_supported||health?.setup_supported):s.embedding_setup_profiles?.includes('full'))?tr('Worker unterstützt die Installation noch nicht. Bitte nach dem App-Update neu starten.'):queued?tr('Gemma-Installation angefordert. Der Worker beginnt in Kürze.'):native&&health?.phase==='error'?tr(health.message):native&&health?.managed&&health.installed?tr(health.ready?'Lokale Bildsuche bereit. Modell und Laufzeit bleiben gespeichert.':'Gemma ist installiert. Aktiviere die visuelle Bildsuche, um es zu nutzen.'):tr(health?.message||'Gemma ist noch nicht installiert. Zum Einrichten „Gemma installieren“ auswählen.');
   if(s.online&&health?.phase==='downloading'&&health.total_bytes>0)text+=' '+tr('{received} von {total} MB · {percent} %',{received:(health.received_bytes/1000000).toLocaleString(i18n.language,{maximumFractionDigits:1}),total:Math.round(health.total_bytes/1000000),percent:Math.min(100,Math.floor(100*health.received_bytes/health.total_bytes))});
  }
  if(s.embedding_remove?.requested&&s.embedding_remove.profile===profile)text=tr('Modell und Laufzeit werden entfernt …');
  if(s.embedding_remove?.phase==='error'&&s.embedding_remove.profile===profile)text=tr(s.embedding_remove.message);
  for(const id of ['mai-embedding-setup-processing','mai-embedding-setup-settings']){const n=$(id);if(!n)continue;n.hidden=id==='mai-embedding-setup-settings'?!native:!local;n.textContent=text;n.classList.toggle('mai-error',Boolean(s.online&&health?.phase==='error'));}
  renderEmbeddingInstall();
 }
 let facesStatusData=null, facesInstallBusy=false;
 async function checkFacesStatus(){
  try{
   facesStatusData=await api('faces-status');
  }catch{
   facesStatusData=null;
  }
  renderFacesInstall();
 }
 function formatFacesMessage(raw){if(!raw)return tr('Installation fehlgeschlagen. Bitte erneut versuchen.');const str=String(raw);if(str.includes('hash mismatch')||str.includes('checksum'))return tr('Prüfsumme der Gesichtsmodelle stimmt nicht überein.');if(str.includes('network')||str.includes('download failed')||str.includes('Connection')||str.includes('timed out'))return tr('Download der Gesichtsmodelle fehlgeschlagen. Bitte Netzwerkverbindung prüfen.');if(str.includes('python')||str.includes('venv')||str.includes('pip'))return tr('Einrichtung der isolierten Python-Umgebung fehlgeschlagen.');const sanitized=str.replace(/\/(?:home|var|tmp|usr|opt|etc)\/[^\s:,]+/g,'').trim();return tr(sanitized||'Installation fehlgeschlagen. Bitte erneut versuchen.');}
 function renderFacesInstall(){
  const s=facesStatusData||lastStatus?.faces_setup;
  const installed=Boolean(s?.installed), ready=Boolean(s?.ready), phase=s?.phase||(installed?'installed':'not_installed');
  const active=facesInstallBusy||lastStatus?.faces_install_requested||['preparing','runtime','downloading','verifying'].includes(phase);
  const statusEl=$('mai-faces-setup-settings');
  if(statusEl){
   statusEl.hidden=false;
   let text='';
   if(!online('faces')){
    text=tr('Worker ist offline. Bitte starten, um Gesichtsmodelle zu installieren.');
   }else if(phase==='preparing'||phase==='runtime'){
    text=tr('Python-Laufzeit wird eingerichtet …');
   }else if(phase==='downloading'){
    text=tr('Gesichtsmodelle (YuNet und SFace) werden heruntergeladen …');
   }else if(phase==='verifying'){
    text=tr('Modelle werden überprüft …');
   }else if(phase==='error'){
    text=formatFacesMessage(s?.message);
   }else if(installed){
    text=ready?tr('Lokale Personenerkennung bereit. Gesichtsmodelle sind eingerichtet.'):tr('Gesichtsmodelle installiert.');
   }else{
    text=tr('Gesichtsmodelle sind noch nicht installiert. Zum Einrichten „Gesichtsmodelle installieren“ auswählen.');
   }
   statusEl.textContent=text;
   statusEl.classList.toggle('mai-error',phase==='error');
  }
  root.querySelectorAll('[data-faces-install]').forEach(button=>{
   button.hidden=installed&&ready;
   button.disabled=!config?.can_configure_models||!online('faces')||facesInstallBusy||active||saving||settingsBlocked();
   button.textContent=tr(active?'Einrichtung läuft …':phase==='error'?'Installation erneut versuchen':'Gesichtsmodelle installieren');
  });
 }
 root.querySelectorAll('[data-faces-install]').forEach(button=>button.addEventListener('click',async()=>{
  if(button.disabled||facesInstallBusy)return;
  if(!await confirmModelAction('Gesichtsmodelle auf diesem Host installieren?',tr('YuNet und SFace als ONNX-Modelle (OpenCV Zoo) herunterladen und einrichten. Deine Einstellungen werden gespeichert. Es startet kein Medienlauf.'),'Installieren'))return;
  facesInstallBusy=true;renderFacesInstall();
  try{
   if(!await saveForm())return;
   await api('faces-install',{});
   message('Installation der Gesichtsmodelle angefordert.');
   await checkFacesStatus();
   await status();
  }catch(e){message(e.message,true);}
  finally{facesInstallBusy=false;renderFacesInstall();}
 }));
 let audioStatusData=null;
 async function checkAudioStatus(){
  try{audioStatusData=await api('audio-status');}catch{audioStatusData=null;}
  const target=$('mai-audio-setup-settings');if(!target)return;
  const lane=lastStatus?.pipelines?.audio,s=audioStatusData||lane?.audio_setup||lastStatus?.audio_setup||{};
  const phase=s.state||s.phase||'not_installed';target.hidden=false;
  let text;
  if(!online('audio'))text=tr('Audio-Worker ist offline. Bitte den Hintergrunddienst starten.');
  else if(s.installed||s.ready||phase==='ready')text=tr('Lokale Spracherkennung bereit. Das gewählte Modell wird beim ersten Lauf geladen.');
  else if(phase==='installing')text=tr('Lokale Spracherkennung wird eingerichtet …');
  else if(phase==='error')text=tr('Einrichtung der Spracherkennung fehlgeschlagen. Bitte das Worker-Protokoll prüfen.');
  else text=tr('Nach dem Aktivieren wird die lokale Spracherkennung automatisch eingerichtet.');
  target.classList.toggle('mai-error',phase==='error');target.textContent=text;
 }
 async function status(){try{lastStatus=await api('status');await processing();await checkFacesStatus();await checkAudioStatus();embeddingSetupStatus(lastStatus);updateSaveState();workspace.status(lastStatus);}catch(e){message(e.message,true);}}
 api('config').then(c=>{canManage=true;config=c;loadForm();workspace.start();status();}).catch(e=>message(e.status===403?'Nur Administratoren dürfen diese Einstellungen öffnen.':e.message,true));
 let polling=false;
 const timer=setInterval(async()=>{
  if(!document.contains(root)){
   clearInterval(timer);layout.disconnect();
   viewport?.removeEventListener('resize',keyboardInset);viewport?.removeEventListener('scroll',keyboardInset);
   return;
  }
  if(polling||!canManage||document.hidden)return;
  polling=true;try{await status();}finally{polling=false;}
 },5000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
