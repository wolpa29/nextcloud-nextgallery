(() => {
'use strict';
window.MediaAIWorkspace={create({root,tr}){
 // Nextcloud's Settings app renders just ai-admin.php. Its navigation, hash
 // and browser history belong to the host, not to the gallery workspace.
 const shell=root.closest('.mai-shell'),nav=shell?.querySelector('#app-navigation');
 const toggle=nav?.querySelector('#mai-nav-toggle'),indicator=nav?.querySelector('#mai-nav-status');
 function show(view='settings',options={}){
  root.querySelectorAll('[data-view]').forEach(section=>section.hidden=section.dataset.view!=='settings');
  root.querySelector('#mai-page-title').textContent=tr('Server-Einstellungen');
  root.querySelector('#mai-page-description').textContent=tr('Modelle und Dienste für alle Benutzer.');
  if(nav){
   nav.querySelectorAll('[data-nav-target]').forEach(link=>{
    const active=link.dataset.navTarget==='mai-settings';link.classList.toggle('is-active',active);
    if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
   });
   nav.dataset.collapsed='true';toggle?.setAttribute('aria-expanded','false');
   if(location.hash!=='#settings')history[options.fromHistory?'replaceState':'pushState'](null,'','#settings');
  }
  (root.querySelector('#mai-settings-scroll')||root).scrollTop=0;root.dispatchEvent(new Event('media-ai-view'));
 }
 const route=()=>show('settings',{fromHistory:true});
 if(nav){
  nav.querySelectorAll('[data-nav-target],.mai-nav-brand').forEach(link=>link.onclick=event=>{event.preventDefault();show();});
  if(toggle)toggle.onclick=()=>{const open=nav.dataset.collapsed==='true';nav.dataset.collapsed=String(!open);toggle.setAttribute('aria-expanded',String(open));};
  window.addEventListener('hashchange',route);window.addEventListener('popstate',route);
 }
 route();
 return {show,view:()=>'settings',start:()=>{},status:value=>{
  if(!indicator)return;
  indicator.textContent=tr(!value.online?'Worker offline':value.worker_busy||value.state==='running'?'Verarbeitung läuft':'Worker online');
  indicator.dataset.state=value.online?'online':'offline';
 }};
}};
})();
