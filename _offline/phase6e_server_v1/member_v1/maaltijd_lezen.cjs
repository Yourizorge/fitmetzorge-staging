'use strict';
// Eten invoeren in gewone woorden of met een foto (Youri 2026-12-22). "2 boterhammen met kaas en een appel" or a photo
// of the plate is read by Claude (Haiku: reading food is simple work) into a PROPOSAL: products, grams and values per
// 100 g. Nothing is logged here: the member sees the proposal, changes it and confirms it in the app, which then logs
// every product with member_food_add (voorstel + bevestigen).
// Credit: 1 AI action (ai_tegoed_v1 COST.meal_read), checked before Claude is asked and spent only after a valid
// answer with at least one product (same order as the AI meter and the fotocheck). Access: who has AI credit (Youri AI,
// the rules of ai_tegoed_v1/billing_v1) and the owner. The photo is checked (type, size <= 90 KB, magic bytes), passed
// to Claude in memory and never stored or sent back. No member name or id goes to Claude.
// Modes: 'off' (no AI provider: refused), 'sim' (practice: a fixed fake outcome, no network), 'claude' (real).
const OPS=Object.freeze(['meal_read_status','meal_read']);
const LIMITS=Object.freeze({text:300,bytes:90*1024,items:12,grams:2000,name:80,note:300});
const MAGIC={'image/jpeg':b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff,'image/png':b=>b.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])),
 'image/webp':b=>b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP'};
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const num=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const r1=x=>Math.round(x*10)/10;
const ITEM=['name','grams','kcal','protein','carbs','fat'];
// The answer of Claude (or the practice stand-in), checked and rounded the way the diary stores it (store food_add).
function checkReply(r){
 const bad={ok:false};
 if(!exact(r,['items','note'])||!Array.isArray(r.items)||r.items.length>LIMITS.items||typeof r.note!=='string'||r.note.length>LIMITS.note)return bad;
 const items=[];
 for(const i of r.items){
  if(!exact(i,ITEM)||typeof i.name!=='string')return bad;
  const name=i.name.trim().replace(/\s+/g,' ');
  if(!name||name.length>LIMITS.name||!num(i.grams,0.5,LIMITS.grams)||!num(i.kcal,0,900)||!['protein','carbs','fat'].every(k=>num(i[k],0,100)))return bad;
  if(i.protein+i.carbs+i.fat>105)return bad; // more than 100 g of macros in 100 g: not a real food
  items.push({name,grams:Math.max(1,Math.round(i.grams)),kcal:Math.round(i.kcal),protein:r1(i.protein),carbs:r1(i.carbs),fat:r1(i.fat)});
 }
 return {ok:true,items,note:r.note.trim()};
}
const LANG={nl:'Dutch',en:'English',de:'German'};
const SCHEMA={type:'object',additionalProperties:false,required:['items','note'],properties:{
 items:{type:'array',items:{type:'object',additionalProperties:false,required:ITEM,properties:{
  name:{type:'string',description:'Short product name, e.g. "Volkorenbrood" or "Kaas 30+".'},grams:{type:'number',description:'Estimated grams eaten.'},
  kcal:{type:'number',description:'kcal per 100 g.'},protein:{type:'number',description:'Protein g per 100 g.'},carbs:{type:'number',description:'Carbohydrates g per 100 g.'},fat:{type:'number',description:'Fat g per 100 g.'}}}},
 note:{type:'string',description:'One short sentence for the member.'}}};
const SYSTEM=`You read what a member of the FitMetZorge fitness app ate, from a short description or a photo of the plate, and turn it into a list of food products with estimated grams.
Rules:
- One item per product (bread, cheese, apple), not per dish when the parts are clear. A mixed dish (stew, soup, pasta with sauce) may be one item.
- grams: your best estimate of the eaten amount. Use common Dutch portions: a slice of bread 35 g, a slice of cheese 20 g, an apple 150 g, a banana 120 g, an egg 55 g, a glass of milk 200 ml (= 200 g).
- kcal, protein, carbs and fat are PER 100 GRAMS, typical values as in the Dutch food table (NEVO). Never totals.
- Product names in the member's language, short and plain.
- If there is no food (not a plate, unreadable, not about eating), return no items and say so kindly in the note.
- The note is one short sentence (at most 200 characters) in the member's language: what you saw, and that they can change the grams. No advice, no judgement about the food or the person.`;
// LOCAL PRACTICE ONLY (FMZ_AI_PROVIDER=sim): always the same proposal, so the screens can be tried without Claude.
const SIM={nl:{bread:'Volkorenbrood',cheese:'Kaas 30+',apple:'Appel',text:'(Oefenmodus) Twee boterhammen met kaas en een appel. Pas de grammen aan als het niet klopt.',photo:'(Oefenmodus) Op je bord zie ik rijst, kip en broccoli. Pas de grammen aan als het niet klopt.',rice:'Rijst, gekookt',chicken:'Kipfilet, gebakken',broc:'Broccoli'},
 en:{bread:'Wholemeal bread',cheese:'Cheese 30+',apple:'Apple',text:'(Practice mode) Two slices of bread with cheese and an apple. Change the grams if they are off.',photo:'(Practice mode) On your plate I see rice, chicken and broccoli. Change the grams if they are off.',rice:'Rice, cooked',chicken:'Chicken breast, fried',broc:'Broccoli'},
 de:{bread:'Vollkornbrot',cheese:'Käse 30+',apple:'Apfel',text:'(Übungsmodus) Zwei Scheiben Brot mit Käse und ein Apfel. Ändere die Gramm, wenn es nicht passt.',photo:'(Übungsmodus) Auf deinem Teller sehe ich Reis, Hähnchen und Brokkoli. Ändere die Gramm, wenn es nicht passt.',rice:'Reis, gekocht',chicken:'Hähnchenbrust, gebraten',broc:'Brokkoli'}};
function sim(){
 return Object.freeze({kind:'sim',async read({kind,lang}){const s=SIM[lang]||SIM.nl;
  return kind==='photo'?{items:[{name:s.rice,grams:180,kcal:130,protein:2.7,carbs:28,fat:0.3},{name:s.chicken,grams:120,kcal:150,protein:31,carbs:0,fat:2.5},{name:s.broc,grams:100,kcal:35,protein:2.8,carbs:4,fat:0.4}],note:s.photo}
   :{items:[{name:s.bread,grams:70,kcal:240,protein:10,carbs:40,fat:3},{name:s.cheese,grams:40,kcal:290,protein:32,carbs:0,fat:17},{name:s.apple,grams:150,kcal:55,protein:0.3,carbs:12,fat:0.2}],note:s.text};}});
}
// The real adapter: Haiku (model chosen by the server, FMZ_CLAUDE_MEAL_MODEL, default claude-haiku-5-5), structured
// output with the schema above, low effort. Haiku has no server-side fallback: a refusal or a cut-off answer is a failure.
function claude({client,model,effort='low',onUsage=async()=>{}}){
 if(!client||!model)throw Error('claude_config');
 async function read({kind,text,image,lang,actor}){
  const content=kind==='photo'?[{type:'image',source:{type:'base64',media_type:image.mime,data:image.data}},{type:'text',text:'Language: '+(LANG[lang]||LANG.nl)+'. This is a photo of what I ate.'}]
   :[{type:'text',text:'Language: '+(LANG[lang]||LANG.nl)+'. What I ate: '+text}];
  const res=await client.messages.create({model,max_tokens:1500,output_config:{effort,format:{type:'json_schema',schema:SCHEMA}},system:SYSTEM,messages:[{role:'user',content}]});
  const u=res?.usage||{};if(actor)Promise.resolve(onUsage(actor,{input:(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0),output:u.output_tokens||0},model)).catch(()=>{});
  if(res?.stop_reason!=='end_turn')throw Error('claude_'+(res?.stop_reason||'none'));
  return JSON.parse((res.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('')); // re-checked by checkReply
 }
 return Object.freeze({kind:'claude',model,read});
}

function create({mode='off',provider=null,check,spend,allowed=async()=>false,consented=async()=>false,ownerActor}){
 const busy=new Set();
 const refused=code=>({ok:false,code});
 const access=async actor=>actor===ownerActor||await allowed(actor).catch(()=>false)===true;
 // Text or a photo goes to Claude: only with the member's Youri AI consent (AVG; App Store 5.1.2).
 const consent=async actor=>actor===ownerActor||await consented(actor).catch(()=>false)===true;
 function input(b){
  const l=['nl','en','de'].includes(b?.lang)?b.lang:null;if(!l)return null;
  if(b.kind==='text'){if(!exact(b,['kind','text','lang'])||typeof b.text!=='string')return null;const t=b.text.trim();if(!t||b.text.length>LIMITS.text)return null;return {kind:'text',text:t,image:null,lang:l};}
  if(b.kind==='photo'){if(!exact(b,['kind','mime','data','lang']))return null;
   if(!Object.hasOwn(MAGIC,b.mime)||typeof b.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.data))return 'photo';
   const bytes=Buffer.from(b.data,'base64');if(!bytes.length||bytes.length>LIMITS.bytes||!MAGIC[b.mime](bytes))return 'photo';
   return {kind:'photo',text:null,image:{mime:b.mime,data:b.data},lang:l};}
  return null;
 }
 const ops={
  async meal_read_status(actor){
   const ok=await access(actor),credit=!ok?{ok:false,code:'ai_no_access'}:await check(actor,'meal_read').catch(()=>({ok:false,code:'store_unavailable'}));
   return {ok:true,available:mode!=='off'&&!!provider,access:ok,consent:ok&&await consent(actor),cost:1,credit:credit.ok?{ok:true}:{ok:false,code:credit.code}};
  },
  async meal_read(actor,b){
   const x=input(b);if(x==='photo')return refused('photo_invalid');if(!x)return refused('request_invalid');
   if(mode==='off'||!provider)return refused('meal_read_off');
   if(!await access(actor))return refused('ai_no_access');
   if(!await consent(actor))return refused('consent_required');
   const pre=await check(actor,'meal_read').catch(()=>({ok:false,code:'store_unavailable'}));if(!pre.ok)return refused(pre.code||'ai_credit_empty');
   let reply;try{reply=await provider.read({...x,actor});}catch{return refused('read_unavailable');}
   const c=checkReply(reply);if(!c.ok)return refused('read_unavailable');
   if(!c.items.length)return {ok:true,items:[],note:c.note,ai:{cost:0}}; // nothing recognised: costs nothing
   const s=await spend(actor,'meal_read').catch(()=>({ok:false,code:'store_unavailable'}));if(!s?.ok)return refused(s?.code||'ai_credit_empty');
   return {ok:true,items:c.items,note:c.note,ai:{cost:s.cost??1,left:s.left??null}};
  }
 };
 async function handle(actor,raw){
  const op=raw?.operation;if(!OPS.includes(op))return refused('request_invalid');
  if(typeof actor!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(actor))return refused('members_only');
  const b=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  if(op==='meal_read_status')return ops.meal_read_status(actor);
  if(busy.has(actor))return refused('busy'); // one reading at a time per member (no double spend)
  busy.add(actor);try{return await ops.meal_read(actor,b);}catch{return refused('read_unavailable');}finally{busy.delete(actor);}
 }
 return Object.freeze({OPS,handle,mode});
}
// The Youri AI consent as youri_coach_v1 stores it: {version,at,photos} while given, null after withdrawing.
const consentFrom=store=>async actor=>!!(await store.load(actor))?.ai?.consent;
module.exports=Object.freeze({OPS,LIMITS,SCHEMA,SYSTEM,checkReply,sim,claude,create,consentFrom});
