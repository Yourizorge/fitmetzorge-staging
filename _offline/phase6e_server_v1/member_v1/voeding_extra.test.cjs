'use strict';
// Schermen (2026-12-22): recepten + boodschappenlijst op Voeding, "Beschrijf je maaltijd / Foto van je bord" met
// voorstel + bevestigen, en het kopje "Koppelen met Apple Gezondheid / Google Health Connect" in Profiel.
const test=require('node:test'),assert=require('node:assert/strict');
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';this.style={};}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  closest(){return null;}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
const K=require('./kit.js'),S=require('./screens.js'),RC=require('./recepten.js'),ML=require('./maaltijd.js');
function ctx(extra={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),store={},calls=[],added=[];
 const c={h,icon,svg,K,lang:0,doc,view:{state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},preferences:{language:'nl',theme:'light',units:'metric'}}},
  d:{member:{today:'2026-12-22',log:{},shop:{items:[],recipes:[]}},billing:{tier:'ai',aiCredit:{access:true,total:42,monthly:300,leftMonth:42,packLeft:0}},...extra.d},
  route:{},input:{},img:{},initial:'S',mem:k=>store[k]||(store[k]={}),go:()=>{},toast:(m,e)=>calls.push(['toast',m,!!e]),rerender:()=>{},mealBusy:()=>false,load:()=>{},
  req:async(op,input)=>{calls.push([op,input]);return extra.reply?extra.reply(op,input):{ok:true};},
  food:{add:async(it,g)=>{added.push([it.name,g,it.kcal]);return true;}}};
 return {c,store,calls,added};
}
const text=n=>[].concat(n).filter(Boolean).map(x=>x.textContent).join(' ');
const find=(n,pred)=>[].concat(n).filter(Boolean).flatMap(x=>x.all(pred));
const button=(n,re)=>find(n,x=>x.tagName==='BUTTON'&&re.test(x.textContent))[0];

test('Voeding shows the recipes and the shopping list; filters narrow the list',async()=>{
 globalThis.FMZMemberRecepten=RC;
 try{
  const {c}=ctx();assert.match(text(S.voeding(c)),/Recepten/);
  c.route={a:'recepten'};assert.match(text(S.voeding(c)),/Recepten/);
  c.route={a:'boodschappen'};const out=S.voeding(c);assert.match(text(out),/Boodschappenlijst/);assert.match(text(out),/Nog leeg/);
  const sec=RC.section(c);
  const veg=button(sec,/^Vegan$/);assert.equal(veg.getAttribute('aria-pressed'),'false');
  await veg.fire('click');
  const after=RC.section(c);
  for(const r of RC.RECIPES.filter(r=>!RC.tags(r).includes('vegan')))assert.ok(!text(after).includes(r.name[0]),r.id);
 }finally{delete globalThis.FMZMemberRecepten;}
});

test('recipes on a phone: 20 at a time with "Meer tonen", meal chips and a search field',async()=>{
 const {c,store}=ctx();
 const rows=n=>find(n,x=>x.tagName==='BUTTON'&&/rc-kop/.test((x.getAttribute('class')||'')+' '+(x.className||''))).length;
 const sec=RC.section(c);
 assert.equal(rows(sec),20);
 const more=button(sec,/Meer tonen/);assert.ok(more,'more button');assert.match(more.textContent,new RegExp(String(RC.RECIPES.length-20)));
 await more.fire('click');assert.equal(rows(RC.section(c)),40);
 await button(RC.section(c),/^Lunch$/).fire('click');
 const lunch=RC.section(c);assert.equal(button(lunch,/^Lunch$/).getAttribute('aria-pressed'),'true');
 assert.equal(rows(lunch),20,'paging starts again after a filter change');
 for(const r of RC.RECIPES.filter(r=>r.meal!=='lunch'))assert.ok(!text(lunch).includes(r.name[0]+' '),r.id);
 const field=find(lunch,x=>x.tagName==='INPUT'&&x.getAttribute('type')==='search')[0];assert.ok(field,'search field');
 assert.ok(field.getAttribute('aria-label'));
 await field.fire('input',{target:{value:'soep'}});
 assert.equal(store.recepten.q,'soep');
 const hits=RC.pick(RC.RECIPES,{meal:'lunch',q:'soep'});assert.ok(hits.length>0);
 assert.equal(rows(RC.section(c)),Math.min(20,hits.length));
 store.recepten.q='xyzxyz';assert.match(text(RC.section(c)),/Geen recept/);
});

test('a recipe: macros per portion, add to today logs one portion, shopping list asks the server',async()=>{
 const {c,store,calls,added}=ctx({reply:(op)=>({ok:true,shop:{items:[{key:'kipfilet',grams:260,done:false}],recipes:[{id:'kip-rijst-broccoli',n:1}]}})});
 const r=RC.byId('kip-rijst-broccoli');store.recepten={open:r.id,on:['eiwit'],q:'kip met rijst'};
 const sec=RC.section(c),n=RC.nutrition(r);
 // Testronde 3: the recipe shows what the diary will show (no 437 vs 436), and goes to the recipe's own meal.
 const shown=RC.perPortion(r),it=RC.logItem(r,0);assert.equal(shown.kcal,Math.round(it.kcal*it.grams/100));
 assert.match(text(sec),new RegExp(shown.kcal+' kcal'));assert.match(text(sec),/Zo maak je het/);
 let meal=null;const add0=c.food.add;c.food.add=async(x,g,ml)=>{meal=ml;return add0(x,g);};
 await button(sec,/Toevoegen aan vandaag/).fire('click');
 assert.deepEqual(added,[[r.name[0],n.grams,RC.logItem(r,0).kcal]]);assert.equal(meal,RC.SLOT[r.meal]);
 await button(sec,/^2$/).fire('click');
 await button(RC.section(c),/Op boodschappenlijst/).fire('click');
 assert.deepEqual(calls.find(x=>x[0]==='member_shop_add'),['member_shop_add',{recipe:r.id,portions:2}]);
 const list=RC.listCard(c);
 assert.match(text(list),/Kipfilet/);assert.match(text(list),/260 g/);assert.match(text(list),/Kip met rijst en broccoli/);
 const box=find(list,x=>x.getAttribute('role')==='checkbox')[0];assert.equal(box.getAttribute('aria-checked'),'false');
 await box.fire('click');assert.deepEqual(calls.at(-1),['member_shop_tick',{key:'kipfilet',done:true}]);
});

test('meal reading: teaser without Youri AI, cost shown before reading, proposal can be changed before it is logged',async()=>{
 {const {c}=ctx({d:{maaltijd:{ok:true,available:true,access:false,cost:1,credit:{ok:false,code:'ai_no_access'}}}});assert.match(text(ML.card(c)),/Onderdeel van Youri AI/);}
 {const {c}=ctx({d:{maaltijd:{ok:true,available:false,access:true,cost:1,credit:{ok:true}}}});assert.match(text(ML.card(c)),/niet beschikbaar/);}
 {const {c}=ctx({d:{maaltijd:{ok:true,available:true,access:true,consent:false,cost:1,credit:{ok:true}}}});const k=ML.card(c);assert.match(text(k),/Zet eerst Youri AI aan/);assert.equal(button(k,/Beschrijf je maaltijd/),undefined);}
 const reply=(op)=>op==='meal_read'?{ok:true,items:[{name:'Volkorenbrood',grams:70,kcal:240,protein:10,carbs:40,fat:3},{name:'Appel',grams:150,kcal:55,protein:0.3,carbs:12,fat:0.2}],note:'Twee boterhammen en een appel.',ai:{cost:1,left:41}}:{ok:true};
 const {c,store,calls,added}=ctx({d:{maaltijd:{ok:true,available:true,access:true,consent:true,cost:1,credit:{ok:true}}},reply});
 await button(ML.card(c),/Beschrijf je maaltijd/).fire('click');
 const card=ML.card(c);
 assert.match(text(card),/Uitlezen kost 1 AI-actie\. Je hebt er nog 42\./);
 store.maaltijd.text='2 boterhammen en een appel';
 await button(card,/Lees uit/).fire('click');
 assert.deepEqual(calls.find(x=>x[0]==='meal_read'),['meal_read',{kind:'text',text:'2 boterhammen en een appel',lang:'nl'}]);
 assert.equal(added.length,0,'nothing logged before confirming');
 const prop=ML.card(c);assert.match(text(prop),/Voorstel/);assert.match(text(prop),/168 kcal/);
 // change the grams and remove the apple, then confirm
 store.maaltijd.items[0].grams='105';
 await find(prop,x=>x.tagName==='BUTTON'&&x.getAttribute('aria-label')==='Appel weghalen')[0].fire('click');
 await button(ML.card(c),/Toevoegen aan vandaag/).fire('click');
 assert.deepEqual(added,[['Volkorenbrood',105,240]]);assert.equal(store.maaltijd.items,null);
 // bad grams are refused with a message
 store.maaltijd.items=[{name:'Appel',grams:'0',kcal:55,protein:0.3,carbs:12,fat:0.2}];
 await button(ML.card(c),/Toevoegen aan vandaag/).fire('click');
 assert.equal(added.length,1);assert.match(calls.at(-1)[1],/grammen/);
});

test('meal reading: the server code becomes a clear message',async()=>{
 const {c,store,calls}=ctx({d:{maaltijd:{ok:true,available:true,access:true,consent:true,cost:1,credit:{ok:true}}},reply:()=>({ok:false,code:'ai_credit_empty'})});
 store.maaltijd={mode:'text',text:'appel'};
 await button(ML.card(c),/Lees uit/).fire('click');
 assert.match(calls.at(-1)[1],/AI-tegoed is op/);assert.equal(calls.at(-1)[2],true);
 assert.equal(ML.ready([{name:' Kaas ',grams:'40',kcal:290}])[0].name,'Kaas');assert.equal(ML.ready([{name:'Kaas',grams:'4,5',kcal:290}]),null);
});

test('Profiel: niets wat "binnenkort" komt en geen oude schermen; wel bronnen, historie en afspraken (keuring 2026-12-26)',()=>{
 globalThis.FMZMemberBronnen=require('./bronnen.js');
 const {c}=ctx();c.d.billing={tier:'free'};c.d.coach=null;c.prefs=()=>{};c.consent=()=>{};c.logout=()=>{};c.classic=()=>{throw Error('oud scherm');};
 const out=S.profiel(c);assert.doesNotMatch(text(out),/Binnenkort|Koppelen met|Uitgebreide weergave/i);assert.match(text(out),/Bronnen/);
 const hrefs=[].concat(out).flatMap(n=>find(n,x=>x.tagName==='A')).map(a=>a.getAttribute('href'));
 assert.ok(hrefs.includes(c.K.href('historie')));assert.ok(hrefs.includes(c.K.href('bronnen')));
 delete globalThis.FMZMemberBronnen;
});

test('voedingsschema: a meal clearly says you can tap it to see what to eat (wens Youri 2026-12-22)',async()=>{
 const {c,store}=ctx();
 c.view.state.active.nutrition={meals:[{id:'meal-1',name:['Ontbijt','Breakfast','Frühstück']}]};
 c.view.state.records=[{id:'n1',kind:'nutrition',meal:'meal-1',moment:'08:00',label:['Havermout','Oats','Haferflocken'],planned:{grams:60,per100:{energy:1550000},nutrients:{energy:930000}},actual:{}}];
 c.rerender=()=>{};c.route={a:'schema'};
 const out=S.voeding(c);
 const head=find(out,x=>x.tagName==='BUTTON'&&x.getAttribute('aria-expanded')!==null&&/maal-open/.test((x.className||'')+' '+(x.getAttribute('class')||'')))[0];
 assert.ok(head,'the meal is a button');assert.equal(head.getAttribute('aria-expanded'),'false');
 assert.match(text(head),/Tik om te zien wat je eet/);
 assert.ok(find(head,x=>/chev/.test(x.getAttribute('class')||'')).length,'an arrow shows it opens');
 await head.fire('click');
 const again=find(S.voeding(c),x=>x.tagName==='BUTTON'&&x.getAttribute('aria-expanded')!==null&&/maal-open/.test((x.className||'')+' '+(x.getAttribute('class')||'')))[0];
 assert.equal(again.getAttribute('aria-expanded'),'true');assert.match(text(again),/Verbergen/);
 c.lang=1;assert.match(text(find(S.voeding(c),x=>x.tagName==='BUTTON'&&x.getAttribute('aria-expanded')!==null&&/maal-open/.test((x.className||'')+' '+(x.getAttribute('class')||'')))[0]),/Hide/);
});
// Testronde 4: in "Vandaag gegeten" a meal from the plan (Ontbijt) has a remove button too, like the food added by hand.
test('Vandaag gegeten: a plan meal that was eaten can be taken off again with ×',async()=>{
 const {c}=ctx();const undo=[];c.mealAll=async(id,on)=>{undo.push([id,on]);return true;};
 const rec=(i,state)=>({id:'n'+i,kind:'nutrition',meal:'meal-1',moment:'08:00',label:['Havermout','Oats','Haferflocken'],planned:{per100:{energy:371000},nutrients:{energy:241000}},actual:{state,grams:state==='eaten'?65:null}});
 c.view.state.records=[rec(1,'eaten')];c.view.state.active.nutrition.meals=[{name:['Ontbijt','Breakfast','Frühstück']}];c.route={a:'gegeten'};
 const out=S.voeding(c);
 const x=find(out,n=>n.tagName==='BUTTON'&&/^Ontbijt weghalen$/.test(n.getAttribute('aria-label')||''))[0];
 assert.ok(x,'× bij Ontbijt');
 await x.fire('click');assert.deepEqual(undo,[['meal-1',false]]);
});
