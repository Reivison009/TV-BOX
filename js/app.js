(function(){
  'use strict';
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => Array.from(root.querySelectorAll(selector));
  const state = {apps:[],page:'home',version:'1.0.0',toastTimer:null};
  const labels = {home:['SEU ESPAÇO DIGITAL','Início'],apps:['BIBLIOTECA','Aplicativos'],device:['INFORMAÇÕES DO SISTEMA','Dispositivo'],settings:['PERSONALIZAÇÃO','Configurações']};

  function showToast(message){
    const toast=$('#toast'); if(!toast)return;
    toast.textContent=message;toast.classList.add('show');
    clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>toast.classList.remove('show'),2400);
  }
  function goPage(page){
    if(!labels[page])return;
    state.page=page;
    $$('.page').forEach(el=>el.classList.toggle('active',el.id==='page-'+page));
    $$('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
    $('#page-eyebrow').textContent=labels[page][0];$('#page-title').textContent=labels[page][1];
    const target=$('.nav-item[data-page="'+page+'"]');if(target)target.focus({preventScroll:true});
  }
  function iconMarkup(app){
    if(app.icon && typeof app.icon==='string' && app.icon.startsWith('data:image')){
      return '<img class="app-icon" alt="" src="'+app.icon.replace(/"/g,'')+'">';
    }
    const letter=(app.name||app.label||'?').trim().charAt(0).toUpperCase();
    return '<div class="app-icon-fallback" aria-hidden="true">'+escapeHtml(letter)+'</div>';
  }
  function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function appCard(app){
    const name=escapeHtml(app.name||app.label||'Aplicativo');
    const pkg=escapeHtml(app.packageName||app.package||'');
    const activity=escapeHtml(app.activityName||'');
    return '<button class="app-card" type="button" data-package="'+pkg+'" data-activity="'+activity+'" aria-label="Abrir '+name+'">'+iconMarkup(app)+'<span class="app-name">'+name+'</span></button>';
  }
  function renderApps(){
    const query=($('#app-search')?.value||'').trim().toLocaleLowerCase('pt-BR');
    const filtered=state.apps.filter(a=>(a.name||a.label||'').toLocaleLowerCase('pt-BR').includes(query));
    const all=$('#all-apps'),home=$('#home-apps');
    if(all)all.innerHTML=filtered.length?filtered.map(appCard).join(''):'<div class="empty-state">Nenhum aplicativo encontrado.</div>';
    if(home){const featured=state.apps.slice(0,4);home.innerHTML=featured.length?featured.map(appCard).join(''):'<div class="empty-state">Nenhum aplicativo foi encontrado na TV.</div>';}
  }
  function parseBridgeResult(value){
    if(typeof value==='string'){try{return JSON.parse(value);}catch(_){return [];}}
    return value;
  }
  function loadApps(){
    const label=$('#connection-label');
    try{
      if(!window.Android || typeof Android.getApps!=='function'){
        state.apps=[];renderApps();if(label)label.textContent='Aguardando conexão com a TV';
        const msg=$('#all-apps');if(msg)msg.innerHTML='<div class="empty-state">A lista de aplicativos aparece aqui quando esta interface estiver aberta dentro do NOVA TV na sua TV Box.</div>';
        const hm=$('#home-apps');if(hm)hm.innerHTML='<div class="empty-state">Conecte esta interface ao aplicativo NOVA TV para carregar seus apps.</div>';
        return;
      }
      const result=parseBridgeResult(Android.getApps());
      state.apps=Array.isArray(result)?result:[];
      state.apps.sort((a,b)=>(a.name||'').localeCompare(b.name||'','pt-BR'));
      renderApps();if(label)label.textContent='TV conectada';
    }catch(error){console.error('NOVA getApps:',error);if(label)label.textContent='Falha ao ler aplicativos';showToast('Não foi possível carregar os aplicativos.');}
  }
  function launchApp(button){
    const pkg=button.dataset.package,activity=button.dataset.activity;
    if(!pkg){showToast('Este aplicativo não possui um pacote válido.');return;}
    try{
      if(window.Android && typeof Android.launchApp==='function'){
        const result=Android.launchApp(pkg,activity||'');
        if(result===false)showToast('Não foi possível abrir o aplicativo.');
      }else showToast('Abra esta interface pela TV Box para iniciar aplicativos.');
    }catch(error){console.error('NOVA launchApp:',error);showToast('Erro ao abrir aplicativo.');}
  }
  function loadDevice(){
    const target=$('#device-details');
    const fallback=[['Modelo','Não disponível'],['Android','Não disponível'],['Fabricante','Não disponível'],['Resolução','Não disponível']];
    let info={};
    try{if(window.Android&&typeof Android.getDeviceInfo==='function')info=parseBridgeResult(Android.getDeviceInfo())||{};}catch(e){console.warn(e);}
    const values=[
      ['Modelo',info.model||info.device||'Não identificado'],
      ['Android',info.androidVersion||info.version||'Não identificado'],
      ['Fabricante',info.manufacturer||'Não identificado'],
      ['Resolução',info.resolution||'Não identificada']
    ];
    target.innerHTML=values.map(([k,v])=>'<div class="detail-item"><span>'+k+'</span><strong>'+escapeHtml(v)+'</strong></div>').join('');
  }
  function updateClock(){
    const now=new Date();
    $('#clock').textContent=now.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    $('#date').textContent=now.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'});
  }
  function focusFirst(){
    const page=$('#page-'+state.page);
    const first=page?.querySelector('button:not([disabled]),input');
    if(first)first.focus();
  }
  document.addEventListener('click',event=>{
    const nav=event.target.closest('[data-page]');
    if(nav){goPage(nav.dataset.page);return;}
    const go=event.target.closest('[data-go]');
    if(go){goPage(go.dataset.go);return;}
    const card=event.target.closest('.app-card');
    if(card)launchApp(card);
  });
  $('#app-search').addEventListener('input',renderApps);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'||event.key==='Backspace'&&document.activeElement.tagName!=='INPUT'){
      if(state.page!=='home'){event.preventDefault();goPage('home');focusFirst();}return;
    }
    if(event.key==='Enter'||event.key===' '){
      const focused=document.activeElement;
      if(focused&&focused.matches('button')){event.preventDefault();focused.click();}
    }
  });
  const versionLabel=$('#version-label'),footerVersion=$('#footer-version');
  fetch('version.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
    if(data&&data.version){state.version=String(data.version);versionLabel.textContent='Versão '+state.version;footerVersion.textContent='v'+state.version;}
  }).catch(()=>{versionLabel.textContent='Versão '+state.version;});
  updateClock();setInterval(updateClock,15000);
  loadApps();loadDevice();
  window.NOVA={refresh:()=>{loadApps();loadDevice();},navigate:goPage};
})();