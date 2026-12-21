'use strict';
// skin_v1: puts the classic screens (login, account maken, intake, voorstel, historie, instellingen)
// in the app style (skin_v1/app.css). Only classes on <body>; no data, no requests.
//  fmz-uit  logged out: fjord header with welcome, form as a card
//  fmz-lid  a member: version line, workspace picker and connection lines hidden
//  fmz-sub  a member opened one screen from the app (body[data-lid-klassiek=los]): no classic menu
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.FMZSkin=api;api.boot(root.document);}})(globalThis,()=>{
 const LOGO='/member_v1/img/logo-sneeuw.png';
 const W={title:['Welkom bij FitMetZorge','Welcome to FitMetZorge','Willkommen bei FitMetZorge'],
  sub:['Je training, voeding en coaching van Youri op één plek.','Your training, nutrition and coaching from Youri in one place.','Dein Training, deine Ernährung und Youris Coaching an einem Ort.']};
 const OWN=['fmz-uit','fmz-lid','fmz-sub'];
 function classes({loggedIn,role,mode}){
  const c=['fmz-skin'];
  if(!loggedIn)c.push('fmz-uit');
  else if(role==='member'){c.push('fmz-lid');if(mode==='los')c.push('fmz-sub');}
  return c;
 }
 function create({document:doc,observe=true}){
  const body=doc.body;let role=null;
  const img=doc.querySelector('header .brand img');
  if(img){img.src=LOGO;img.width=113;img.height=30;img.alt='FitMetZorge';}
  const hero=doc.createElement('div');hero.className='skin-welkom';
  const title=doc.createElement('p');title.className='skin-titel';const sub=doc.createElement('p');sub.className='skin-sub';
  hero.append(title,sub);doc.querySelector('header')?.append(hero);
  const lang=()=>{const l=Number(doc.querySelector('#lang')?.value);return [0,1,2].includes(l)?l:0;};
  function update(){
   const app=doc.querySelector('#app'),loggedIn=!!app&&!app.hidden;
   const want=classes({loggedIn,role,mode:body.dataset.lidKlassiek||null});
   body.classList.remove(...OWN);body.classList.add(...want);
   title.textContent=W.title[lang()];sub.textContent=W.sub[lang()];
  }
  if(observe&&typeof MutationObserver==='function'){
   const app=doc.querySelector('#app');
   if(app)new MutationObserver(update).observe(app,{attributes:true,attributeFilter:['hidden']});
   new MutationObserver(update).observe(body,{attributes:true,attributeFilter:['data-lid-klassiek']});
   doc.querySelector('#lang')?.addEventListener('change',update);
  }
  update();
  return {view(r){role=r||null;update();},update};
 }
 const api={classes,create,app:null,boot(doc){if(!doc||api.app)return;const go=()=>{if(!api.app)api.app=create({document:doc});};
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',go,{once:true});else go();}};
 return api;
});
