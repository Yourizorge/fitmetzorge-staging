'use strict';
// member_v1: the new member app (FMZMember). A full-screen layer over the classic member
// UI for members with an active plan. Routes live in the hash (#lid/<scherm>); the classic
// view stays one tap away (Profiel → Uitgebreide weergave). Spec:
// docs/superpowers/specs/2026-12-18-nieuwe-ledenapp-design.md
(function(root,factory){const api=factory(root.FMZMemberKit,root.FMZMemberScreens,root.FMZMemberAI);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMember=api;})(globalThis,(K,S,AI)=>{
 const CLASSIC='fmz-lid-klassiek';
 const IMG={logo:'/member_v1/img/logo-sneeuw.png',ai:'/member_v1/img/youri-ai.webp',youri:'/member_v1/img/youri.webp'};
 const NAV=[['vandaag','huis','today'],['training','dumbbell','training'],['ai',null,'ai'],['voeding','appel','nutrition'],['voortgang','lijn','progress']];
 const NAV_OF={start:null,schemas:'training',bezig:'training',herstel:'vandaag',metingen:'voortgang',meldingen:null,herinneringen:null,thuis:'training',profiel:null,chat:null,abonnement:null,gegevens:null,bronnen:null,historie:null,afspraken:null};
 const LOADERS={member:['member_read'],billing:['billing_read'],achieve:['achieve_read'],agenda:['agenda_mine'],notify:['youri_notify_read'],
  consent:['coach_consent_read'],photos:['coach_photo_mine'],fotocheck:['fotocheck_read'],maaltijd:['meal_read_status'],day:['youri_day_read'],chat:['member_chat_read'],coach:['coach_read'],
  weekupdate:['weekupdate_read'], // weekupdate van Youri AI
  meldingen:['meldingen_read'],verzet:['verzet_mijn']}; // herinneringen + afspraak verzetten (wens-meldingen 2026-12-22)
 // The owner starts on the dashboard: only a plain start (no member screen chosen) moves there.
 const PHOTO_MAX=90*1024;
 async function fitPhoto(encode,max){
  for(const side of [1280,1080,900,720,560])for(const q of [0.82,0.68,0.55]){const r=await encode(side,q);if(r&&r.data&&Math.floor(r.data.length*3/4)<=max)return r;}
  return null;
 }
 const ownerLanding=hash=>/^(#?|#lid\/?|#lid\/vandaag)$/.test(String(hash||''));
 // The preferences that are really on: language of the app, theme on <body>, units from the plan state.
 const LANGS=['nl','en','de'],PREF_KEY='fmz-voorkeur';
 const prefNow=(l,theme,p)=>({language:LANGS[l]||'nl',theme:theme==='dark'?'dark':'light',units:p?.units==='imperial'?'imperial':'metric'});
 // The pop-up layer lies beside the screen, not in it (Youri 2026-12-27): the screen is redrawn with every answer that comes
 // in, and a pop-up that stays the same stays the same element, so it never flashes, jumps or moves in twice.
 function layerHost(host){
  let node=null,html='';
  return next=>{const now=next?next.outerHTML:'';if(now===html)return false;
   node?.remove();node=next;html=now;if(next)host.append(next);return !!next;};
 }
 function loadPref(store){try{const p=JSON.parse(store?.getItem(PREF_KEY)||'null');return p&&LANGS.includes(p.language)&&['light','dark'].includes(p.theme)?{language:p.language,theme:p.theme}:null;}catch{return null;}}
 function savePref(store,p){try{store?.setItem(PREF_KEY,JSON.stringify({language:p.language,theme:p.theme}));}catch{}}
 // Testronde 3: the theme (or language) picked in the header on the login screen was lost at login (the account's
 // stored theme came back). A choice made there is kept in this browser and laid over the account's after login.
 function headerChoice(doc,store,target){
  const id=target?.id;if(id!=='theme'&&id!=='lang')return null;
  const theme=(id==='theme'?target.value:doc.getElementById?.('theme')?.value)||doc.body?.dataset?.theme;
  const language=LANGS[Number(id==='lang'?target.value:doc.getElementById?.('lang')?.value)]||'nl';
  if(!['light','dark'].includes(theme))return null;
  const p={language,theme};savePref(store,p);return p;
 }
 if(typeof document==='object'&&document&&typeof document.addEventListener==='function')
  document.addEventListener('change',ev=>{try{headerChoice(document,globalThis.localStorage,ev.target);}catch{}},true);
 // No double-tap zoom (Youri 2026-12-22): iPhone ignores touch-action on <html>, so cancel the
 // second tap of a quick double tap on the SAME spot of plain content. Buttons, links, labels,
 // fields and a tap on another spot always go through; pinch (more fingers) is left alone.
 const TAPPABLE='button,a,label,input,select,textarea,summary,[role="button"],[contenteditable="true"]';
 function doubleTapGuard(){let last=null;return ev=>{
  const el=ev?.target,tag=String(el?.tagName||'').toUpperCase(),t=Number(ev?.timeStamp)||Date.now();
  const p=ev?.changedTouches?.[0],x=Number(p?.clientX)||0,y=Number(p?.clientY)||0;
  if(ev?.touches?.length>0||/^(INPUT|TEXTAREA|SELECT|BUTTON|A|LABEL)$/.test(tag)||el?.closest?.(TAPPABLE)){last=null;return;}
  if(last&&t-last.t<300&&Math.abs(x-last.x)<12&&Math.abs(y-last.y)<12){ev.preventDefault?.();last=null;return;}
  last={t,x,y};};}
 if(typeof document==='object'&&document&&typeof document.addEventListener==='function')
  document.addEventListener('touchend',doubleTapGuard(),{passive:false});
 const eligible=v=>!!v&&v.role==='member'&&v.capabilities?.registration12!==true&&v.state?.consent===true&&Array.isArray(v.state.records)&&!!v.state.active;
 function firstName(name){
  if(typeof name!=='string'||!name.trim())return '';
  // The server's placeholder for a member without a name ("Lid 1a2b") is no first name (browsertest 2026-12-22).
  if(/^(lid|member|mitglied)(\s+[0-9a-f]{1,8})?$/i.test(name.trim()))return '';
  const base=name.includes('@')?name.split('@')[0]:name.trim();const word=base.split(/[\s._-]+/)[0]||'';
  return word?word.charAt(0).toUpperCase()+word.slice(1):'';
 }

 function create({document:doc,request,act,getView,getLanguage,applyPrefs=()=>{},openClassic=()=>{},logout=()=>{},openOwner=()=>{location.hash='#eigenaar/dashboard';}}){
  const win=doc.defaultView,{h,icon,svg}=K.dom(doc);
  // Pinch zoom stays possible (accessibility, browsertest 2026-12-22).
  const root=h('div',{class:'lm',hidden:true,role:'application','aria-label':'FitMetZorge'});
  const back=h('button',{type:'button',class:'lm-terug',hidden:true},K.W.backToApp[0]);
  doc.body.append(root,back);
  // Tekstgrootte (wensen 2026-12-22, member_v1/wensen.js): a preference of this device only (no health data).
  const WN=globalThis.FMZMemberWensen;let textSize=WN?WN.loadSize(win.localStorage):'normaal';
  const sizeOn=()=>{if(textSize==='normaal')delete root.dataset.tekst;else root.dataset.tekst=textSize;};sizeOn();
  function setTextSize(v){if(!WN||!WN.saveSize(win.localStorage,v)&&!WN.SIZES.includes(v))return;textSize=v;sizeOn();toast(K.W.saved[lang()]);paint();}
  let alive=true,view=null,version=null,shown=false,route={screen:'vandaag',a:null,b:null},lastScreen=null;
  const d={},mems={},input={},blobs=new Map();let isOwner=false,toastTimer=null,toastMsg=null,ownerStart=false;
  const rest={until:0,total:0,timer:null,node:null};
  const mem=k=>mems[k]||(mems[k]={});
  const lang=()=>{const l=Number(getLanguage());return [0,1,2].includes(l)?l:0;};
  const R=(op,input={})=>request(op,input);

  const loading=new Set();
  async function load(keys){
   keys=keys.filter(k=>!loading.has(k));keys.forEach(k=>loading.add(k));
   await Promise.all(keys.map(async k=>{
    // A request made while the plan view changes is refused ('changed'): try once more.
    for(let i=0;i<8&&alive;i++){try{const r=await R(LOADERS[k][0],{});d[k]=r&&r.ok!==false&&!r.code?r:null;break;}
     catch(e){d[k]=d[k]||null;if(e?.message!=='changed')break;await new Promise(ok=>win.setTimeout(ok,500+i*250));}}
    loading.delete(k);settle();}));
  }
  // Repaint once shortly after each answer, so one slow source never holds back the rest.
  let settleTimer=null;
  function settle(){
   if(d.billing)isOwner=!!d.billing.isOwner;
   // Once per app start: the owner who opened the app plainly lands on the dashboard.
   if(ownerStart&&d.billing){ownerStart=false;if(isOwner&&ownerLanding(win.location.hash)){openOwner();return;}}
   d.badge=(d.achieve?.notifications?.length||0)+(d.member?.unread||0)>0;
   win.clearTimeout(settleTimer);settleTimer=win.setTimeout(()=>{if(!alive||!shown)return;if(pressing){late=true;return;}paint();},40);
  }
  // Testklanten 2026-12-22: data that arrives while a finger is on the screen does not rebuild it under that finger
  // (the tap landed on another button). The repaint waits until the tap is done; the member's own taps paint at once.
  let pressing=false,late=false;
  const press=()=>{pressing=true;},release=()=>{win.setTimeout(()=>{pressing=false;if(late&&alive&&shown){late=false;paint();}},0);};
  root.addEventListener('pointerdown',press,true);root.addEventListener('pointerup',release,true);root.addEventListener('pointercancel',release,true);

  // ---- write helpers ----
  // Plan rows stay read-only on this server (full_day21 off): what the member did today goes into
  // their own diary (member_set / member_meal / member_workout_done) and is laid over the plan (K.overlay).
  const day=()=>K.amsDay(Date.now()); // real clock: an app left open overnight writes on the new day
  const viewNow=()=>{globalThis.FMZMemberOefening?.inSeconds?.(d.member?.plans?.training);return K.overlay(getView(),d.member?.log,day(),d.member?.plans);};
  const row=id=>(viewNow()?.state?.records||[]).find(r=>r.id===id);
  // Youri 2026-12-28: after food is logged Youri AI slides in at the top (member_v1/eetmelding.js). Products added one
  // after another (a meal from words or a photo) give one message.
  let meldLijst=[],meldToast=null,meldTimer=null,meldWeg=null;const EM=globalThis.FMZMemberEetmelding,meldPlek=h('div',{class:'eetmelding-plek',role:'status','aria-live':'polite'});
  function meld(item,info={}){if(!EM)return;meldLijst.push({item,info});win.clearTimeout(meldTimer);meldTimer=win.setTimeout(meldToon,250);}
  function meldToon(){
   if(!alive){meldLijst=[];return;}
   if(mem('maaltijd').saving){meldTimer=win.setTimeout(meldToon,250);return;}
   const all=meldLijst,last=all[all.length-1]?.info||{};meldLijst=[];if(!shown)return;let msg=null;
   try{msg=EM.fromView(viewNow(),d.member,K,{lang:lang(),items:all.map(x=>x.item),day:day(),hour:K.amsHour(Date.now()),...last});}catch{}
   const late=meldToast;meldToast=null;if(!msg){if(late)toast(late);return;}
   meldPlek.style.setProperty('--vv',Math.round(win.visualViewport?.offsetTop||0)+'px'); // iPhone with the keyboard open: stay in view
   win.clearTimeout(meldWeg);meldPlek.replaceChildren(EM.bar(ctx(),msg,meldDicht));meldWeg=win.setTimeout(meldDicht,EM.showFor(msg));
  }
  function meldDicht(){win.clearTimeout(meldWeg);meldPlek.replaceChildren();}
  const words=v=>Array.isArray(v)?v[lang()]||v[0]:v;
  const eatenItem=(r,g)=>({name:words(r.label),kcal:(r.planned?.per100?.energy||0)*g/1e5,protein:(r.planned?.per100?.protein||0)*g/1e5});
  async function record(id,actual){
   const r=row(id),had=r?.actual?.state==='eaten'?r.actual.grams||0:0,ok=await recordOnly(id,actual);
   if(ok&&r?.kind==='nutrition'&&actual?.state==='eaten'&&actual.grams>had){const m=mealInfo(r.meal);
    meld(eatenItem(r,actual.grams-had),{slot:m.slot,plan:actual.grams<=(r.planned?.grams||0)*1.15});}
   return ok;
  }
  function mealInfo(id){const v=viewNow(),nm=v?.state?.active?.nutrition?.meals?.[Number(String(id).split('-')[1])-1]?.name,r=(v?.state?.records||[]).find(x=>x.meal===id);
   return {name:words(nm)||null,slot:EM?EM.slotOf(Array.isArray(nm)?nm[0]:nm,r?.moment):null};}
  async function recordOnly(id,actual){
   const r=row(id);if(!r)return false;
   // r.from: the set was logged under the schema's old id this week (K.overlay); untick removes that one too.
   if(r.kind==='training')return actual===null?(async()=>{for(const key of [id,r.from].filter(Boolean)){const on=K.setDayOf(d.member?.log,key,day());if(on&&!await quiet('member_set_remove',{day:on,key}))return false;}return true;})()
    :saveSet(r,id,actual);
   return quiet('member_meal',{day:day(),key:id,state:actual.state,grams:actual.grams});
  }
  // Records (PR's) show once, after "Training afronden": one summary of that training (testklanten 2026-12-22).
  const shownPr=new Set();
  // los: a workout without a schema (member_v1/los.js): its own day and the exercises of that day.
  async function finish(workout,los=null){
   const on=los?.day||day();
   // The workout as the member sees it now (sets of this week, also those logged under an older schema id).
   const w=los?.w||K.workouts(viewNow()?.state?.records,viewNow()?.state?.active?.training?.sessions).find(x=>x.id===workout)||null;
   const keys=new Set(w?w.exercises.flatMap(e=>e.sets.flatMap(r=>[r.id,r.from].filter(Boolean))):[]);
   const ok=await quiet('member_workout_done',{day:on,workout});
   const R=globalThis.FMZMemberRecords;
   if(ok&&R?.session){const pg=d.member?.progress,exs=new Set(w?w.exercises.map(e=>e.exercise).filter(Boolean):[]),s=R.session(pg,on,workout,keys,exs),fresh=s.list.filter(p=>!shownPr.has(p.day+'|'+p.key+'|'+p.load+'|'+p.reps));
    for(const p of s.list)shownPr.add(p.day+'|'+p.key+'|'+p.load+'|'+p.reps);
    const firsts=(s.firsts||[]).filter(p=>!shownPr.has('start|'+p.day+'|'+p.exercise));for(const p of firsts)shownPr.add('start|'+p.day+'|'+p.exercise);
    R.trigger(fresh,s.before,pg,R.stats?R.stats(w):null,firsts);paint();}
   if(ok)load(['achieve']).catch?.(()=>{}); // streak and "Eerste training" on Voortgang (browsertest 2026-12-22)
   return ok;
  }
  // The app was refreshing itself just then ('changed'): saving the same set again is harmless, so try once more (Youri 2026-12-28).
  async function saveAgain(go){for(let i=0;;i++){try{return await go();}catch(e){if(e?.message!=='changed'||i>=4||!alive)throw e;await new Promise(ok=>win.setTimeout(ok,300+i*300));}}}
  // A ticked-off set also counts for records (PR's); the pop-up comes after the training (finish).
  async function saveSet(r,id,actual){
   const ex=typeof r.exercise==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/.test(r.exercise)?{exercise:r.exercise}:{};
   try{const res=await saveAgain(()=>R('member_set',{day:day(),key:id,load:actual.load,reps:actual.reps,rpe:actual.rpe??null,...ex}));if(!res?.ok)return false;
    d.member=res;paint();return true;}catch{return false;}
  }
  // Loose sets (los.js): like saveSet, for any day of the diary.
  async function bewaar(op,data){
   try{const r=await saveAgain(()=>R(op,data));if(!r?.ok)return false;d.member=r;paint();return true;}catch{return false;}
  }
  async function quiet(op,data){
   try{const r=await R(op,data);if(!r?.ok)return false;d.member=r;paint();return true;}catch{return false;}
  }
  const busyMeals=new Set();
  async function mealAll(mealId,eat){
   if(busyMeals.has(mealId))return true;busyMeals.add(mealId);paint();
   try{return await mealEach(mealId,eat);}finally{busyMeals.delete(mealId);paint();}
  }
  async function mealEach(mealId,eat){
   const done=[];
   const ids=(viewNow()?.state?.records||[]).filter(r=>r.kind==='nutrition'&&r.meal===mealId).map(r=>r.id);
   for(const id of ids){const r=row(id);if(!r)return false;
    if(eat&&r.actual.state!=='missing')continue; // keep portions the member already entered
    const actual=eat?{state:'eaten',grams:r.planned.grams}:{state:'missing',grams:null};
    if(r.actual.state===actual.state&&r.actual.grams===actual.grams)continue;
    if(!await recordOnly(id,actual))return false;if(eat)done.push(eatenItem(r,actual.grams));}
   if(done.length){const m=mealInfo(mealId);for(const it of done)meld(it,{...m,plan:true});}
   return true;
  }
  async function member(op,data){
   try{const r=await R(op,data);if(!r?.ok)throw Error();d.member=r;paint();return true;}
   catch{toast(K.W.notSaved[lang()],true);return false;}
  }
  // Theme and language (browsertest 2026-12-22): applied at once on this device, like the selects in the header, and
  // kept in this browser (no health data); the classic plan state is asked to keep them too, but is not waited for.
  async function prefs(p){
   applyPrefs(p);savePref(win.localStorage,p);
   try{Promise.resolve(act('preferences',p)).catch(()=>{});}catch{}
   toast(K.W.saved[lang()]);paint();
  }
  {const p=loadPref(win.localStorage),now=prefNow(lang(),doc.body?.dataset?.theme,getView()?.state?.preferences);
   if(p&&(p.language!==now.language||p.theme!==now.theme))win.setTimeout(()=>{try{applyPrefs({...now,...p});}catch{}},0);} // after create() returned
  async function consent(on){
   try{const r=await R('coach_consent_set',{on});if(!r?.ok)throw Error();d.consent=r;paint();}catch{toast(K.W.notSaved[lang()],true);}
  }
  // Step down in size and quality until the photo fits the server limit (coach_v1 PHOTO_MAX 90 KB); WebKit makes no WebP: then JPEG.
  async function shrink(file){
   const url=URL.createObjectURL(file);
   try{const img=await new Promise((ok,no)=>{const i=new win.Image();i.onload=()=>ok(i);i.onerror=no;i.src=url;});
    return await fitPhoto(async(side,q)=>{const s=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),cv=doc.createElement('canvas');
     cv.width=Math.round(img.naturalWidth*s);cv.height=Math.round(img.naturalHeight*s);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
     let data=cv.toDataURL('image/webp',q);if(!data.startsWith('data:image/webp'))data=cv.toDataURL('image/jpeg',q);
     return {mime:data.startsWith('data:image/webp')?'image/webp':'image/jpeg',data:data.split(',')[1]||''};},PHOTO_MAX);}
   finally{URL.revokeObjectURL(url);}
  }
  async function photo(file){
   const l=lang();if(!file||!/^image\//.test(file.type))return toast(S.X.notImage[l],true);
   try{const s=await shrink(file);if(!s)return toast(S.X.tooBig[l],true);
    const r=await R('coach_photo_put',{mime:s.mime,data:s.data,note:''});if(!r?.ok)throw Error();toast(K.W.photoSent[l]);await load(['photos']);}
   catch{toast(K.W.notSaved[l],true);}
  }
  function photoImg(p){
   const img=h('img',{alt:'',loading:'lazy'});
   if(blobs.has(p.id))img.src=blobs.get(p.id);
   else R('coach_photo_mine_get',{id:p.id}).then(g=>{if(!g?.ok)return;const bin=atob(g.data),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
    const u=URL.createObjectURL(new Blob([a],{type:g.mime}));blobs.set(p.id,u);img.src=u;}).catch(()=>{});
   return img;
  }

  // ---- food search + barcode ----
  let video=null,stream=null,scanTimer=null,scanRun=0;
  // Youri 2026-12-28: what you search or scan pops up right under the search bar; the bar moves to the top of the screen.
  const showPop=()=>{try{root.querySelector('form.zoek')?.scrollIntoView?.({block:'start'});}catch{}};
  // Search runs on the built-in food list plus the member's own scanned products (no server round trip).
  const products=()=>d.member?.products||[];
  // Barcode reader: the phone's own BarcodeDetector (Chrome on Android) or, on iPhone and others,
  // the bundled zxing-wasm 3.1.9 (member_v1/vendor/zxing), loaded on the first scan only.
  let zxing=null;
  const Scan=globalThis.FMZMemberScan;
  async function reader(){
   if('BarcodeDetector' in win){try{const f=await win.BarcodeDetector.getSupportedFormats();
    if(f.includes('ean_13')){const det=new win.BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e'].filter(x=>f.includes(x))});
     return async v=>({code:(await det.detect(v))[0]?.rawValue||null});}}catch{}}
   zxing=zxing||new Promise((ok,fail)=>{
    if(win.ZXingWASM)return ok(win.ZXingWASM);
    const sc=doc.createElement('script');sc.src='/member_v1/vendor/zxing/zxing-reader.js';sc.async=true;
    sc.onload=()=>win.ZXingWASM?ok(win.ZXingWASM):fail(Error('zxing'));sc.onerror=()=>fail(Error('zxing'));doc.head.append(sc);
   }).then(Z=>{Z.prepareZXingModule({overrides:{locateFile:(p,pre)=>p.endsWith('.wasm')?'/member_v1/vendor/zxing/zxing_reader.wasm':pre+p},fireImmediately:true});return Z;});
   zxing.catch(()=>{zxing=null;});
   const Z=await zxing,cv=doc.createElement('canvas'),g=cv.getContext('2d',{willReadFrequently:true});
   // Youri 2026-12-29: the middle at full detail (was: everything at 960 wide, too coarse for small codes), sharpened
   // for a blurry picture, and turned 45 degrees for a code held at a slant. Every picture gets the next way.
   let way=0;
   return async v=>{const w=v.videoWidth,hh=v.videoHeight;if(!w||!hh)return {code:null};
    const strong=way===1?5:way===3?9:0,a=Scan.area(w,hh,strong>0),s=Math.min(1,(strong?1080:1512)/a.w);cv.width=Math.round(a.w*s);cv.height=Math.round(a.h*s);
    if(way===2){g.translate(cv.width/2,cv.height/2);g.rotate(Math.PI/4);g.translate(-cv.width/2,-cv.height/2);}
    g.drawImage(v,a.x,a.y,a.w,a.h,0,0,cv.width,cv.height);g.setTransform(1,0,0,1,0,0);
    const im=g.getImageData(0,0,cv.width,cv.height);
    const code=Scan.number(await Z.readBarcodes(strong?Scan.sharpen(im,strong):im,Scan.OPTIONS),strong);way=Scan.next(way,!!code);
    return {code,weak:strong>0};};
  }
  const food={
   // Basics and own products show at once; the product catalog (server, Open Food Facts) follows (Youri 2026-12-22).
   async search(raw){raw=String(raw||'');const q=raw.trim(),m=mem('voeding');m.query=raw;m.pick=null;m.unknown=null; // keep what was typed, spaces too
    if(q.length<2){m.results=null;paint();return;}
    const local=K.searchFoods(q,products()),first=!m.results;m.results={items:local,busy:true};paint();if(first)showPop();
    let remote=[];try{const r=await R('member_food_search',{q:q.slice(0,80)});if(r?.ok)remote=r.items||[];}catch{}
    if(String(m.query||'').trim()!==q)return; // a newer search is running
    const items=K.mergeFoods(local,remote,30,q);m.results=items.length?{items}:{error:K.W.noFood[lang()]};paint();},
   typed:q=>{meldDicht();const m=mem('voeding'),what=K.foodTyped(m,q);clearTimeout(m.typing);if(what==='leeg')paint();else if(what==='zoek')m.typing=setTimeout(()=>{if(m.query===q)food.search(q);},350);},
   async barcode(code){code=String(code||'').replace(/\D/g,'');const m=mem('voeding');if(!m.camera)food.closeScan(true);m.pick=null; // the camera stays on until the member taps it off
    if(code.length<8||code.length>14){m.results={error:K.W.barcodeBad[lang()]};m.unknown=null;paint();return;}
    const p=K.findBarcode(code,products());if(p){m.unknown=null;m.results={items:[{...p,own:true}]};m.pick=K.foodKey(p);paint();return;}
    m.results={items:[],busy:true};m.unknown=null;paint();
    let item=null,known=null;try{const r=await R('member_food_barcode',{code});if(r?.ok){item=r.item;known=r.known||null;}}catch{}
    if(item){m.results={items:[item]};m.pick=K.foodKey(item);}else{m.results=null;m.unknown={barcode:code,known:!!known};input.product=known?{name:(known.brand?known.name+' · '+known.brand:known.name).slice(0,80)}:{};delete input['add:new'];}paint();},
   // Testklanten 2026-12-22: after adding, the search field is empty and has the focus again (no "banaankwark"),
   // and the food goes with the meal the member picked (K.FOOD_SLOTS; by default the meal of this time of day).
   async add(item,grams,meal){
    const id='x'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36);
    const slot=K.FOOD_SLOTS.includes(meal)?meal:K.FOOD_SLOTS.includes(mem('voeding').slot)?mem('voeding').slot:K.slotNow(K.amsHour(Date.now()));
    const ok=await quiet('member_food_add',{day:day(),id,grams,...K.logItem(item),meal:slot});
    if(ok){const li=K.logItem(item);meld({name:li.name,kcal:li.kcal*grams/100,protein:li.protein*grams/100,green:!item.brand&&(globalThis.FMZFoods||[]).some(f=>f.name===li.name&&['fruit','groente'].includes(f.group))},{slot});const m=mem('voeding');m.results=null;m.pick=null;m.query='';m.unknown=null;clearTimeout(m.typing);paint();
     if(route.screen==='voeding'&&route.a==='toevoegen'&&!m.scan)try{const q=root.querySelector('form.zoek input[type="search"]');if(q){q.value='';q.focus({preventScroll:true});}}catch{}}
    return ok;},
   remove:id=>quiet('member_food_remove',{day:day(),id}),
   async saveProduct(p,grams){
    const ok=await quiet('member_product_save',p);if(!ok)return false;return food.add(p,grams);},
   async openScan(){
    const m=mem('voeding');food.closeScan(true);const run=scanRun,gone=()=>run!==scanRun;
    m.scan=true;m.results=null;m.unknown=null;m.locked=!!d.billing&&!K.canScan(d.billing);m.starting=!m.locked;paint();showPop();
    if(m.locked)return;
    // Tapped before the subscription was read: wait for it instead of showing the lock.
    if(!d.billing){for(let i=0;i<40&&!d.billing&&!gone();i++){if(!loading.has('billing'))load(['billing']);await new Promise(ok=>win.setTimeout(ok,150));}
     if(gone())return;if(!K.canScan(d.billing)){m.locked=true;m.starting=false;paint();return;}}
    const stop=()=>{if(gone())return;m.starting=false;m.camera=false;paint();};
    if(!win.navigator.mediaDevices?.getUserMedia)return stop();
    try{
     const read=await reader();
     const got=await win.navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}},audio:false});
     if(gone()){got.getTracks().forEach(t=>t.stop());return;}
     stream=got;
     // Keep focusing while the phone moves (Chrome on Android; iPhones do this by themselves).
     try{const tr=got.getVideoTracks()[0];if(tr.getCapabilities?.().focusMode?.includes('continuous'))tr.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});}catch{}
     video=h('video',{playsinline:true,muted:true,autoplay:true,'aria-label':K.W.pointCamera[lang()]});video.setAttribute('playsinline','');video.muted=true;video.srcObject=stream;
     m.starting=false;m.camera=true;paint();showPop();try{await video.play();}catch{}
     // The same code twice before it counts (scan.js vote: one blurry picture can give a wrong number). Reading waits while a
     // product is on screen, and the product just handled does not come back until it has left the picture.
     const vote=Scan.vote();let busy=false;
     scanTimer=win.setInterval(async()=>{if(busy||!video||video.readyState<2||m.results||m.unknown)return;busy=true;
      try{const {code,weak}=await read(video);if(gone())return;const sure=vote.see(code,Date.now(),weak);
       if(sure){food.barcode(sure);showPop();}}catch{}finally{busy=false;}},150);
    }catch{stop();}
   },
   closeScan(quiet){
    scanRun++;const m=mem('voeding');m.scan=false;m.camera=false;m.starting=false;m.locked=false;
    if(scanTimer){win.clearInterval(scanTimer);scanTimer=null;}if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}video=null;
    if(!quiet)paint();
   },
   video:()=>video
  };

  // ---- rest timer (updates its own node; no full repaint every second) ----
  function restNode(){
   const l=lang();
   if(!rest.until||Date.now()>=rest.until){rest.node=h('div',{'aria-live':'polite'});return rest.node;}
   const left=Math.max(0,Math.ceil((rest.until-Date.now())/1000));
   const txt=h('b',null,Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));
   rest.node=h('div',{class:'rust','aria-live':'off'},h('div',null,h('p',{style:'font-size:13px;color:#C9DAE1'},K.W.rest[l]),txt),
    h('div',{class:'acties'},h('button',{type:'button',class:'pil',on:{click:()=>{rest.until+=30000;tick();}}},K.W.plus30[l]),
     h('button',{type:'button',class:'pil licht',on:{click:()=>stopRest(true)}},K.W.skip[l])));
   rest.node.txt=txt;return rest.node;
  }
  function tick(){
   if(!rest.node?.txt)return;const left=Math.ceil((rest.until-Date.now())/1000);
   if(left<=0){stopRest(true);try{win.navigator.vibrate?.([180,80,180]);}catch{}return;}
   rest.node.txt.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }
  // Testronde 4: the rest bar floats over the page, so the next set to fill in scrolls above it (ui.css keeps room under it).
  const nextSet=()=>{try{root.querySelector('.lm-main .set:not(.klaar)')?.scrollIntoView?.({block:'nearest'});}catch{}};
  function startRest(sec){rest.until=Date.now()+Math.max(10,Number(sec)||60)*1000;if(!rest.timer)rest.timer=win.setInterval(tick,1000);paint();nextSet();}
  function stopRest(repaint){rest.until=0;if(rest.timer){win.clearInterval(rest.timer);rest.timer=null;}if(rest.node){const n=restNode();rest.node.replaceWith?.(n);}if(repaint)paint();}

  function toast(msg,err){
   if(!err&&meldLijst.length){meldToast=msg;return;} // the bar at the top already says it
   toastMsg={msg,err};win.clearTimeout(toastTimer);toastTimer=win.setTimeout(()=>{toastMsg=null;root.querySelector('.melding')?.remove();},err?6000:3000);
   const old=root.querySelector('.melding');const n=h('div',{class:'melding'+(err?' fout':''),role:err?'alert':'status'},msg);
   if(old)old.replaceWith(n);else root.querySelector('.lm-main')?.prepend(n);
  }

  // ---- context for screens ----
  function ctx(){
   const l=lang(),v=viewNow();
   return {h,icon,svg,K,doc,lang:l,view:v,d,route,img:IMG,isOwner,input,pref:prefNow(l,doc.body?.dataset?.theme,v?.state?.preferences),
    firstName:firstName(d.member?.name),initial:(firstName(d.member?.name)||'?').charAt(0),
    textSize,setTextSize,mem,go,act,req:R,load,toast,rerender:paint,record,bewaar,finish,mealAll,mealBusy:id=>busyMeals.has(id),member,prefs,consent,photo,photoImg,food,startRest,stopRest,restNode,
    classic:(tab,full)=>goClassic(tab,full),logout:()=>{Promise.resolve(globalThis.FMZMemberWeekupdate?.pushOff?.(R)).catch(()=>{}).finally(()=>logout());}, /* push off first (review 2026-12-22) */openOwner:()=>openOwner()};
  }
  function go(screen,a,b){const next=K.href(screen,a===undefined?null:a,b);if(location.hash===next)paint();else location.hash=next;}

  // ---- painting ----
  let paintQueued=false;const laag=h('div','lm-laag'),putLayer=layerHost(laag);
  function paint(scrollEnd){
   if(!alive||!shown)return;
   const c=ctx(),IN=globalThis.FMZMemberIntake;
   // Welcome intake first (Youri 2026-12-22): a new member who lands on Vandaag goes to the intake, before the tour.
   if(IN&&route.screen==='vandaag'&&IN.blocking(c)&&!mem('intake').auto){mem('intake').auto=true;go('start');return;}
   const fn=route.screen==='start'&&IN?IN.screen:route.screen==='ai'?AI.ai:route.screen==='chat'?AI.chat:route.screen==='thuis'&&WN?(x=>WN.homeScreen(x,{kop:S.kop,card:(cc,cls,...k)=>cc.h('section','kaart'+(cls?' '+cls:''),...k)})):route.screen==='schemas'&&globalThis.FMZMemberCoach?(x=>globalThis.FMZMemberCoach.schemas(x,{kop:S.kop})):route.screen==='gegevens'&&globalThis.FMZMemberPrivacy?(x=>globalThis.FMZMemberPrivacy.screen(x,{kop:S.kop})):route.screen==='bronnen'&&globalThis.FMZMemberBronnen?(x=>globalThis.FMZMemberBronnen.screen(x,{kop:S.kop})):['historie','afspraken'].includes(route.screen)&&globalThis.FMZMemberHistorie?(x=>globalThis.FMZMemberHistorie[route.screen](x,{kop:S.kop})):S[route.screen]||S.vandaag;
   let out;try{out=fn(c);}catch(e){out=[S.kop(c,{title:K.W.failed[c.lang],back:K.href('vandaag')})];if(win.console)win.console.error('member_v1',route.screen,e&&e.message);}
   const parts=Array.isArray(out)?{main:out,nav:true}:out;
   const old=root.querySelector('.lm-main'),same=lastScreen===route.screen+'|'+route.a+'|'+route.b,top=old?old.scrollTop:0,popTop=old?.querySelector?.('.zoekpop')?.scrollTop||0;
   const focusId=doc.activeElement&&root.contains(doc.activeElement)?doc.activeElement.getAttribute('aria-label')||doc.activeElement.textContent:null;
   // Typing while the screen redraws (live food search): keep the cursor where it was, not at the start.
   let caret=null;try{const ae=doc.activeElement;if(focusId&&ae&&typeof ae.selectionStart==='number')caret=[ae.selectionStart,ae.selectionEnd];}catch{}
   const main=h('main',{class:'lm-main',id:'lm-main',tabindex:'-1'},parts.head||null,...(parts.main||[]));
   if(toastMsg)main.prepend(h('div',{class:'melding'+(toastMsg.err?' fout':''),role:toastMsg.err?'alert':'status'},toastMsg.msg));
   const nav=parts.nav===false?null:navBar(c);
   const col=h('div',{class:'lm-col'+(parts.footer?' lm-chat':'')},main,...(parts.footer||[]),nav);
   for(const n of [...root.children])if(n!==laag)n.remove();
   root.prepend(col);if(!laag.parentNode)root.append(laag);if(!meldPlek.parentNode)laag.append(meldPlek);
   // First-time tour (member_v1/tour.js): the choice card, or the current tour step above the menu.
   const tour=route.screen==='start'||IN?.blocking(c)?null:globalThis.FMZMemberTour?.layer(c,{img:IMG.ai});
   // Youri's gift (member_v1/cadeau.js): jumps on screen once, the moment the 300 AI actions are used up.
   const gift=tour?null:globalThis.FMZMemberGift?.layer(c,{img:IMG.ai});
   // A new record (member_v1/records.js): pop-up with its badge.
   // Youri AI choice pop-up (member_v1/aikeuze.js): opened from the menu by a member without Youri AI.
   const AK=globalThis.FMZMemberAiChoice,ak=mem('aikeuze');
   const choice=ak.open&&AK?AK.layer(c,{img:IMG.ai,close:()=>{ak.open=false;paint();},done:()=>{ak.open=false;const IN=globalThis.FMZMemberIntake,cc=ctx();go(IN&&IN.blocking(cc)?'start':'ai');}}):null;
   // R7: the own consent for the health answers (asked once on opening for existing members, or from the Profiel switch).
   const health=tour||gift||choice?null:globalThis.FMZMemberIntake?.healthLayer?.(c);
   const rec=tour||gift||choice||health?null:globalThis.FMZMemberRecords?.layer(c);
   // The choice (opened by the member) goes over the tour or the gift. A tour step is no dialog: it does not take the focus.
   const pop=choice||tour||gift||health||rec;
   if(putLayer(pop)&&!(pop===tour&&!tour.classList.contains('rondleiding-scherm')))setTimeout(()=>{try{pop.querySelector(pop===health?'input,button':'button')?.focus();}catch{}},0);
   if(scrollEnd===true||parts.scrollEnd&&!same)main.scrollTop=main.scrollHeight;else if(same)main.scrollTop=top;
   if(!same){lastScreen=route.screen+'|'+route.a+'|'+route.b;(main.querySelector('h1')||main).setAttribute('tabindex','-1');try{(main.querySelector('h1')||main).focus({preventScroll:true});}catch{}}
   else if(focusId){const again=[...root.querySelectorAll('button,a,input,select,textarea')].find(x=>(x.getAttribute('aria-label')||x.textContent)===focusId);try{again?.focus({preventScroll:true});if(caret&&again&&typeof again.setSelectionRange==='function')again.setSelectionRange(...caret);}catch{}}
   back.textContent=K.W.backToApp[c.lang];
   // The redraw moves the camera picture; iPhones pause it then. Keep it running.
   const pop2=main.querySelector('.zoekpop');if(pop2&&popTop)pop2.scrollTop=popTop;
   wakeCam();
  }
  function wakeCam(){try{if(video&&video.paused)video.play()?.catch?.(()=>{});}catch{}}
  // Back in the app after another app or a locked phone: the camera goes on where it was.
  const onVisible=()=>{if(doc.visibilityState!=='visible'||!mem('voeding').camera)return;
   if(stream?.getTracks().some(t=>t.readyState==='ended')){mem('voeding').results||mem('voeding').unknown?food.closeScan():food.openScan();}else wakeCam();};
  doc.addEventListener?.('visibilitychange',onVisible);
  function navBar(c){
   const active=NAV_OF[route.screen]===undefined?route.screen:NAV_OF[route.screen];
   // PT client (review 2026-12-22): the middle button is the chat with Youri (his assistant prepares, he answers).
   const pt=!!c.d.member?.client&&!c.isOwner;
   return h('nav',{class:'lm-nav','aria-label':'Menu'},...NAV.map(([s,ic,w])=>s==='ai'&&pt
    ?h('a',{class:'ai',href:K.href('chat'),'aria-current':active==='ai'||active==='chat'?'page':null},h('span',{class:'aiknop'},h('img',{src:IMG.youri,alt:'',width:'58',height:'58'}),h('i',null,icon('chat'))),'Youri')
    :s==='ai'
    ?h('a',{class:'ai',href:K.href('ai'),'aria-current':active==='ai'?'page':null,on:{click:ev=>{const AK=globalThis.FMZMemberAiChoice;
      if(AK&&AK.needed(c.d.billing,c.isOwner)){ev.preventDefault();mem('aikeuze').open=true;paint();}}}},h('span',{class:'aiknop'},h('img',{src:IMG.ai,alt:'',width:'58',height:'58'}),h('i',null,icon('ster'))),K.W.ai[c.lang])
    :h('a',{href:K.href(s),'aria-current':active===s?'page':null},icon(ic),K.W[w][c.lang])));
  }

  // ---- routing / visibility ----
  const classic=()=>{try{return win.sessionStorage.getItem(CLASSIC)==='1';}catch{return false;}};
  function goClassic(tab,full){
   try{win.sessionStorage.setItem(CLASSIC,'1');}catch{}
   // skin_v1: one screen from the app ('los') shows without the classic menu; 'vol' is the full classic view.
   doc.body.dataset.lidKlassiek=full?'vol':'los';
   food.closeScan(true);hide();back.hidden=false;
   if(/^#lid/.test(location.hash))win.history.replaceState(null,'',location.pathname+location.search);
   openClassic(tab);
  }
  function backToApp(){try{win.sessionStorage.removeItem(CLASSIC);}catch{}delete doc.body.dataset.lidKlassiek;back.hidden=true;location.hash=K.href('vandaag');show();}
  back.addEventListener('click',backToApp);
  // Testronde 3 (toegankelijkheid): the classic page behind the app (old prototype screens, status lines, tabs) is left
  // out of the accessibility tree and focus while the app shows.
  const behind=[];
  function hideBehind(){
   for(const n of [...(doc.body?.children||[])])if(n!==root&&n!==back&&typeof n.setAttribute==='function'&&!n.getAttribute?.('aria-hidden')&&!/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(n.tagName||'')){
    n.setAttribute('aria-hidden','true');n.inert=true;behind.push(n);}
  }
  function showBehind(){for(const n of behind.splice(0)){n.removeAttribute('aria-hidden');n.inert=false;}}
  function show(){
   if(shown)return;shown=true;root.hidden=false;delete doc.body.dataset.lidKlassiek;doc.body.classList.add('lm-open');hideBehind();
   if(!/^#(lid|eigenaar)/.test(location.hash))win.history.replaceState(null,'',location.pathname+location.search+K.href('vandaag'));
   route=K.route(location.hash)||route;onRoute();paint();
  }
  function hide(){if(!shown)return;shown=false;root.hidden=true;doc.body.classList.remove('lm-open');showBehind();}
  function onRoute(){
   if(route.screen!=='training')mem('training').week=0; // Training opens on this week
   const need={ai:['day','billing','coach','member','chat'],schemas:['coach','member'],chat:['chat','coach'],voortgang:['photos','fotocheck','achieve','member','billing'],meldingen:['achieve','notify','member','meldingen'],herinneringen:['meldingen'],profiel:['member','billing','consent','agenda','coach'],gegevens:['billing'],afspraken:['agenda','verzet','member'],thuis:['member'],abonnement:['billing'],voeding:['billing','coach','maaltijd','member'],start:['billing','coach','member'],training:['billing'],vandaag:['billing','coach','weekupdate','verzet']}[route.screen];
   if(need)load(need).then(()=>{if(route.screen==='chat'&&d.chat&&d.member?.unread)R('member_chat_seen',{}).then(r=>{if(r?.ok){d.chat=r;load(['member']);}}).catch(()=>{});});
   if(!(route.screen==='voeding'&&route.a==='toevoegen')){food.closeScan(true);const m=mem('voeding');clearTimeout(m.typing);m.query='';m.results=null;m.pick=null;} // a search is done when the member leaves the page
  }
  function onHash(){
   if(!alive)return;const r=K.route(location.hash);
   if(!r){if(shown&&!/^#eigenaar/.test(location.hash)){win.history.replaceState(null,'',location.pathname+location.search+K.href(route.screen,route.a,route.b));}return;}
   if(classic()){try{win.sessionStorage.removeItem(CLASSIC);}catch{}back.hidden=true;}
   route=r;if(eligible(getView())){if(!shown)show();else{onRoute();paint();}}
  }
  win.addEventListener('hashchange',onHash);

  function update(){
   if(!alive)return;const v=getView();
   if(!eligible(v)){hide();back.hidden=true;return;}
   const first=!view||view.actor!==v.actor;view=v;
   if(v.version!==version){version=v.version;}
   if(first){ownerStart=ownerLanding(win.location.hash);for(const k of Object.keys(d))delete d[k];load(['member','billing','achieve','agenda','notify','consent','day']);}
   else if(!d.member)load(['member','billing']);
   if(classic()){hide();back.hidden=false;return;}
   back.hidden=true;if(!shown)show();else paint();
  }
  function destroy(){
   alive=false;win.removeEventListener('hashchange',onHash);doc.removeEventListener?.('visibilitychange',onVisible);food.closeScan(true);stopRest(false);win.clearTimeout(toastTimer);win.clearTimeout(meldTimer);win.clearTimeout(meldWeg);
   blobs.forEach(u=>URL.revokeObjectURL(u));blobs.clear();doc.body.classList.remove('lm-open');showBehind();root.remove();back.remove();
   if(/^#lid/.test(location.hash))win.history.replaceState(null,'',location.pathname+location.search);
  }
  return {update,destroy,paint,get shown(){return shown;}};
 }
 return Object.freeze({create,layerHost,eligible,firstName,CLASSIC,ownerLanding,fitPhoto,prefNow,loadPref,savePref,headerChoice,doubleTapGuard});
});
