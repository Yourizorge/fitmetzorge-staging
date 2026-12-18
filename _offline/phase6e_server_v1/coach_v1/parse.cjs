'use strict';
// coach_v1 Youri AI (LOCAL test version): read a training or nutrition schema that Youri types
// in his own words ("Dag A: squat 3x8-10 60 kg, ..." / "Ontbijt: 60 g havermout, ...").
// Fixed rules, no language model. Returns null when nothing schema-like was typed.
const ALIASES=require('../oefeningen_v1/aliases.js');
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
const clean=s=>s.replace(/\s+/g,' ').replace(/^[\s,.;:–\-+]+|[\s,.;:–\-+]+$/g,'').trim();
const LIMIT={days:7,exercises:12,meals:8,items:12};

// ---------- Training ----------
const DAY_START=/(dag\s*[a-g1-7]\b|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|training\s*[a-g1-7]\b)(?=[^:\n]{0,30}:)/gi;
const INSTRUCTION=/schema|maak|bouw|programma|graag|\bvoor\b/i;
const SETS=/(\d{1,2})\s*(?:sets?\s*(?:van|x|à|a|met)?|x|×)\s*(max|amrap|\d+(?:\s*[-–]\s*\d+)?(?:\s*(?:seconden|sec|s|minuten|min|meter|m)\b)?(?:\s*per\s*(?:been|kant|arm))?)(?:\s*(?:reps|herhalingen|herh)\b)?/i;
const REST=/rust\s*(\d{1,3})\s*(minuten|min|m\b|seconden|sec|s\b)?|(\d{1,3})\s*(sec|s)\s*rust/i;
const LOAD=/(\d{1,3}(?:[.,]\d)?)\s*kg\b|\b(lichaamsgewicht|eigen gewicht|bw)\b/i;
const between=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));

function exercise(raw){
 let s=raw.replace(/^(?:maak|bouw|zet|graag)\b.*?\b(?:met|:)\s+/i,'');
 const sm=s.match(SETS);if(!sm)return null;
 let rest=90;const rm=s.match(REST);
 if(rm){rest=rm[1]?Number(rm[1])*(/^m/i.test(rm[2]||'')?60:1):Number(rm[3]);s=s.replace(rm[0],' ');}
 let load='';const lm=s.match(LOAD);if(lm){load=lm[1]?lm[1].replace('.',',')+' kg':'eigen gewicht';s=s.replace(lm[0],' ');}
 const sm2=s.match(SETS);s=s.replace(sm2[0],' ');
 const reps=sm2[2].toLowerCase().replace(/\s*[-–]\s*/,'-').replace(/(\d)\s*(seconden|sec|s|minuten|min|meter|m)\b/,(x,d,u)=>d+' '+({seconden:'s',sec:'s',minuten:'min',meter:'m'}[u]||u)).replace(/\s+/g,' ').slice(0,20);
 const typed=cap(clean(s)).slice(0,60);if(!typed)return null;
 // Exercise names are English everywhere: a name we surely know becomes the library name.
 const name=(ALIASES.libraryName(typed)||typed).slice(0,60);
 return {name,sets:between(Number(sm2[1]),1,10),reps,rest:between(rest,0,600),load,note:''};
}
const pieces=line=>line.split(/,|;|\.(?:\s|$)|\s+en\s+|\s+\+\s+/i).map(x=>x.trim()).filter(Boolean);

function training(text){
 // A short label with a colon after a full stop ("... . Lower: squat 4x6") also starts a new day.
 const lines=String(text).replace(DAY_START,'\n$1').replace(/([.;]\s+)([^.;:,\n]{1,30}:)/g,'$1\n$2').split(/\n|;/);
 const days=[];let day=null,skipped=0;
 const open=name=>{day={name:cap(name).slice(0,40),exercises:[]};days.push(day);};
 for(const line of lines){
  let rest=line;const h=line.match(/^\s*([^:]{1,40}):\s*(.*)$/);
  // "squat: 3x8" is an exercise, not a day called Squat.
  if(h&&/^\s*\d{1,2}\s*(?:x|×|sets?\b)/i.test(h[2]))rest=h[1]+' '+h[2];
  else if(h&&!SETS.test(h[1])){rest=h[2];if(!INSTRUCTION.test(h[1])&&clean(h[1]))open(clean(h[1]));}
  for(const p of pieces(rest)){const x=exercise(p);if(!x)continue;
   if(!day)open('Dag '+'ABCDEFG'[days.length]);
   if(day.exercises.length>=LIMIT.exercises){skipped++;continue;}day.exercises.push(x);}
 }
 const kept=days.filter(d=>d.exercises.length);
 if(!kept.length)return null;
 skipped+=Math.max(0,kept.length-LIMIT.days);
 return {days:kept.slice(0,LIMIT.days),skipped};
}

// ---------- Nutrition ----------
// kcal and protein per 100 g, grams per piece, grams per portion (rough Dutch table values).
const FOODS=[
 ['havermout',370,13,null,50],['muesli',370,10,null,50],['cruesli',440,8,null,50],['magere kwark',60,9,null,250],['kwark',70,9,null,250],['skyr',63,11,null,150],
 ['griekse yoghurt',100,8,null,150],['yoghurt',55,4,null,150],['melk',46,3.4,null,250],
 ['proteïne shake',380,75,30],['proteine shake',380,75,30],['eiwitshake',380,75,30],['shake',380,75,30],['whey',380,75,30],
 ['boterhammen',250,9,35],['boterham',250,9,35],['koffie',2,0.1,null,150],['thee',1,0,null,200],['eieren',140,12,60],['ei',140,12,60],['volkoren brood',240,10,35],['brood',250,9,35],['beschuit',400,12,10],['rijstwafel',380,8,8],['wrap',300,8,60],
 ['volkoren pasta',350,13,null,75],['pasta',355,12,null,75],['rijst',350,7,null,75],['zoete aardappel',86,1.6,null,250],['aardappel',80,2,null,250],
 ['couscous',360,12,null,75],['quinoa',370,14,null,75],
 ['kipfilet',110,23,null,150],['kip',120,22,null,150],['kalkoen',105,23,null,150],['rundergehakt',200,20,null,125],['gehakt',220,19,null,125],
 ['biefstuk',130,22,null,150],['zalm',200,20,null,125],['tonijn',110,25,null,100],['kabeljauw',80,18,null,150],['garnalen',90,20,null,100],['vis',100,20,null,150],
 ['tofu',120,12,null,150],['tempeh',190,19,null,100],['hüttenkäse',100,12,null,150],['cottage cheese',100,12,null,150],['kaas',360,25,20],
 ['broccoli',35,3,null,200],['spinazie',23,3,null,200],['sla',15,1,null,100],['tomaat',20,1,100],['komkommer',12,0.6,null,100],['paprika',30,1,150],['groente',30,2,null,200],
 ['banaan',90,1.1,120],['appel',52,0.3,180],['peer',57,0.4,170],['blauwe bessen',57,0.7,null,125],['bessen',50,1,null,125],['fruit',55,0.7,150],
 ['pindakaas',600,25,null,15],['notenpasta',600,22,null,15],['amandelen',580,21,null,25],['walnoten',650,15,null,25],['noten',600,20,null,25],
 ['olijfolie',880,0,null,10],['olie',880,0,null,10],['boter',740,0.5,null,10],['avocado',160,2,150],['hummus',300,8,null,50],['honing',300,0,null,15],['jam',250,0.5,null,15]
].map(([key,kcal,protein,piece,portion])=>({key,kcal,protein,piece,portion,re:new RegExp('(^|[^a-zà-ÿ])'+key,'i')}))
 .sort((a,b)=>b.key.length-a.key.length);
const UNIT='gram|gr|g|kg|ml|liter|l|stuks|stuk|sneetjes|sneetje|sneden|snede|plakjes|plakje|plakken|plak|eetlepels|eetlepel|el|theelepels|theelepel|tl|scheppen|schepjes|schepje|schep|handjes|handje|porties|portie|bakjes|bakje|glazen|glas|blikjes|blikje|blik';
const GRAMS={g:1,gr:1,gram:1,ml:1,kg:1000,l:1000,liter:1000,sneetje:35,snede:35,plak:20,plakje:20,eetlepel:15,el:15,theelepel:5,tl:5,schep:30,schepje:30,handje:25,bakje:150,glas:200,blik:150,blikje:150};
const single=u=>({stuks:'stuk',sneetjes:'sneetje',sneden:'snede',plakjes:'plakje',plakken:'plak',eetlepels:'eetlepel',theelepels:'theelepel',scheppen:'schep',schepjes:'schepje',handjes:'handje',porties:'portie',bakjes:'bakje',glazen:'glas',blikjes:'blikje'}[u]||u);
const plural=(n,u)=>n===1?u:({stuk:'stuks',sneetje:'sneetjes',snede:'sneden',plak:'plakken',plakje:'plakjes',eetlepel:'eetlepels',theelepel:'theelepels',schep:'scheppen',schepje:'schepjes',handje:'handjes',portie:'porties',bakje:'bakjes',glas:'glazen',blikje:'blikjes'}[u]||u);
const MEAL='ontbijt|lunch|avondeten|avondmaal|diner|avond|tussendoortje|tussendoor|snack|pre[- ]?workout|post[- ]?workout|voor de training|na de training|maaltijd\\s*\\d';
const MEAL_START=new RegExp('('+MEAL+')(?=[^:\\n]{0,24}:)','gi');
const MEAL_LINE=new RegExp('^\\s*('+MEAL+')\\s*(?:\\(?\\s*(?:om\\s*)?(\\d{1,2})[:.](\\d{2})\\s*(?:uur)?\\s*\\)?|om\\s*(\\d{1,2})\\s*uur)?\\s*:\\s*(.*)$','i');
const TIMES=[[/ontbijt/i,'08:00'],[/lunch/i,'12:30'],[/tussendoor|snack/i,'15:30'],[/avond|diner/i,'18:30'],[/pre|voor de/i,'16:30'],[/post|na de/i,'19:30']];
const pad=n=>String(n).padStart(2,'0');

function item(raw){
 let s=raw,kcal=null,protein=null;
 const km=s.match(/(\d{1,4})\s*kcal/i);if(km){kcal=Number(km[1]);s=s.replace(km[0],' ');}
 const pm=s.match(/(\d{1,3})\s*g(?:ram)?\s*eiwit/i);if(pm){protein=Number(pm[1]);s=s.replace(pm[0],' ');}
 s=clean(s);if(!s)return null;
 let qty=null,unit=null,name=s,m;
 if((m=s.match(new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*('+UNIT+')?\\.?\\s+(.+)$','i')))){qty=m[1];unit=m[2];name=m[3];}
 else if((m=s.match(new RegExp('^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*('+UNIT+')?$','i')))){name=m[1];qty=m[2];unit=m[3];}
 const n=qty===null?null:Number(qty.replace(',','.'));unit=unit?single(unit.toLowerCase()):null;
 name=clean(name);const f=FOODS.find(x=>x.re.test(name));
 let grams=null,amount;
 if(n===null){grams=f?(f.piece||f.portion):null;amount=f?(f.piece?'1 stuk':'1 portie'):'';}
 else if(unit&&GRAMS[unit]){grams=n*GRAMS[unit];amount=['g','gr','gram'].includes(unit)?`${qty} g`:`${qty} ${plural(n,unit)}`;}
 else if(unit==='portie'){grams=f?n*(f.portion||150):null;amount=`${qty} ${plural(n,'portie')}`;}
 else{grams=f?n*(f.piece||f.portion||100):null;amount=`${qty} ${plural(n,'stuk')}`;}
 const known=f&&grams!==null;
 return {food:cap(name).slice(0,60),amount:amount.slice(0,30),
  kcal:kcal!==null?Math.min(3000,kcal):known?Math.min(3000,Math.round(grams*f.kcal/100)):null,
  protein:protein!==null?Math.min(300,protein):known?Math.min(300,Math.round(grams*f.protein/100)):null,
  unknown:kcal===null&&!known};
}

function nutrition(text){
 const lines=String(text).replace(MEAL_START,'\n$1').split(/\n/);
 const meals=[],unknown=[];let meal=null,skipped=0;
 for(const line of lines){
  let rest=null;const h=line.match(MEAL_LINE);
  if(h){const hh=h[2]??h[4],mm=h[3]??'00';
   const time=hh!==undefined&&Number(hh)<24&&Number(mm)<60?pad(hh)+':'+mm:(TIMES.find(([re])=>re.test(h[1]))||[,''])[1];
   meal={name:cap(clean(h[1])).slice(0,40),time,items:[]};meals.push(meal);rest=h[5];}
  else if(meal)rest=line;
  if(rest===null)continue;
  for(const p of rest.split(/,|;|\+|\.(?:\s|$)|\s+en\s+/i).map(x=>x.trim()).filter(Boolean)){
   const it=item(p);if(!it)continue;
   if(meal.items.length>=LIMIT.items){skipped++;continue;}
   if(it.unknown)unknown.push(it.food);delete it.unknown;meal.items.push(it);
  }
 }
 const kept=meals.filter(m=>m.items.length);
 if(!kept.length)return null;
 skipped+=Math.max(0,kept.length-LIMIT.meals);
 return {meals:kept.slice(0,LIMIT.meals),unknown,skipped};
}

module.exports=Object.freeze({training,nutrition});
