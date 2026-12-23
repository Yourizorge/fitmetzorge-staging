'use strict';
// owner_v1: Instroom (r10 meting, #eigenaar/instroom). Where people drop off between tapping Youri's
// Instagram/website link and paying: four steps, the % that goes on, where visitors come from, and one
// sentence that names the biggest drop. Numbers come from instroom_v1 (anonymous daily counters + billing).
// Owner only (the server checks). All text via textContent; texts in [nl, en, de] by the page language.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerInstroom=api;})(globalThis,()=>{
 const T={
  title:['Instroom','Sign-ups','Zugang'],
  lead:['Van je link op Instagram of de website tot de eerste betaling: waar haken mensen af?','From your link on Instagram or the website to the first payment: where do people drop off?','Von deinem Link auf Instagram oder der Website bis zur ersten Zahlung: Wo springen Menschen ab?'],
  periods:['Periode','Period','Zeitraum'],
  last:[n=>`Laatste ${n} dagen`,n=>`Last ${n} days`,n=>`Letzte ${n} Tage`],
  funnel:['Van link tot betaling','From link to payment','Vom Link zur Zahlung'],
  steps:{bezoek:['Bezoek via link','Visit via link','Besuch über Link'],proef:['Proef gestart','Trial started','Probe gestartet'],
   beginscherm:['Op beginscherm','On home screen','Auf dem Home-Bildschirm'],betaald:['Betaald','Paid','Bezahlt']},
  stepHelp:{bezoek:['Website of inlogscherm van de app geopend','Website or app sign-in screen opened','Website oder Anmeldeseite der App geöffnet'],
   proef:['30 dagen Youri AI gratis gestart','Started the free 30 days of Youri AI','30 Tage Youri AI kostenlos gestartet'],
   beginscherm:['App voor het eerst vanaf het beginscherm geopend','Opened the app from the home screen for the first time','App zum ersten Mal vom Home-Bildschirm geöffnet'],
   betaald:['Eerste betaling van een abonnement','First payment of a subscription','Erste Zahlung eines Abos']},
  goesOn:[p=>`${p}% gaat door`,p=>`${p}% goes on`,p=>`${p}% gehen weiter`],
  noOn:['—','—','—'],
  drop:[(a,b,p)=>`De meeste mensen haken af tussen ${a} en ${b}: ${p}% gaat door.`,(a,b,p)=>`Most people drop off between ${a} and ${b}: ${p}% goes on.`,
   (a,b,p)=>`Die meisten Menschen springen zwischen ${a} und ${b} ab: ${p}% gehen weiter.`],
  noDrop:['Nog te weinig gemeten om te zeggen waar mensen afhaken.','Not enough measured yet to say where people drop off.','Noch zu wenig gemessen, um zu sagen, wo Menschen abspringen.'],
  sources:['Waar bezoekers vandaan komen','Where visitors come from','Woher Besucher kommen'],
  src:{instagram:['Instagram','Instagram','Instagram'],facebook:['Facebook','Facebook','Facebook'],overig:['Overig','Other','Andere']},
  noVisits:['Nog geen bezoeken in deze periode.','No visits in this period yet.','Noch keine Besuche in diesem Zeitraum.'],
  knop:[n=>`Open in Safari / Chrome getikt: ${n} keer`,n=>`Open in Safari / Chrome tapped: ${n} times`,n=>`In Safari / Chrome öffnen getippt: ${n} Mal`],
  knopHelp:['Mensen die vanuit Instagram of Facebook doorgingen naar hun echte browser, om de app op hun beginscherm te zetten.','People who moved on from Instagram or Facebook to their real browser, to put the app on their home screen.','Menschen, die aus Instagram oder Facebook in ihren echten Browser gewechselt sind, um die App auf den Home-Bildschirm zu legen.'],
  perDay:['Per dag','Per day','Pro Tag'],day:['Dag','Day','Tag'],
  privacy:['Anoniem geteld: alleen aantallen per dag. Geen namen, geen cookies, geen IP-adressen.','Counted anonymously: only numbers per day. No names, no cookies, no IP addresses.','Anonym gezählt: nur Zahlen pro Tag. Keine Namen, keine Cookies, keine IP-Adressen.'],
  since:[d=>`Meting loopt sinds ${d}.`,d=>`Measuring since ${d}.`,d=>`Messung läuft seit ${d}.`],
  order:['Mensen kunnen de app ook eerst op hun beginscherm zetten en later de proef starten; een stap telt daarom nooit boven 100%.','People may also put the app on their home screen first and start the trial later, so a step never counts above 100%.','Man kann die App auch zuerst auf den Home-Bildschirm legen und später die Probe starten; ein Schritt zählt deshalb nie über 100 %.']
 };
 const STEPS=['bezoek','proef','beginscherm','betaald'];
 const MONTHS=[['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'],['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez']];
 const langOf=doc=>{const l=['nl','en','de'].indexOf(String(doc?.documentElement?.getAttribute?.('lang')||'nl').slice(0,2));return l<0?0:l;};
 const dayText=(d,l=0)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)?`${Number(d.slice(8,10))} ${MONTHS[l][Number(d.slice(5,7))-1]} ${d.slice(0,4)}`:'—';
 const num=(n,l=0)=>new Intl.NumberFormat(['nl-NL','en-GB','de-DE'][l]).format(n||0);
 function dropText(drop,l=0){
  if(!drop||!T.steps[drop.from]||!T.steps[drop.to])return T.noDrop[l];
  return T.drop[l](T.steps[drop.from][l],T.steps[drop.to][l],drop.pct);
 }
 function create({doc,call,errText,head}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  let alive=true,data=null,days='7';
  const l=langOf(doc);
  const card=(parent,title,cls)=>{const s=el('section',null,'ow-card '+cls,parent);s.setAttribute('aria-label',title);el('h2',title,null,s);return s;};

  function funnel(parent,p){
   const c=card(parent,T.funnel[l],'ins-funnel');
   const s=el('p',dropText(p.drop,l),p.drop?'ins-drop':'ins-drop ins-none',c);s.setAttribute('role','status');
   const top=Math.max(1,...p.steps.map(x=>x.n));
   const ol=el('ol',null,'ins-steps',c);
   p.steps.forEach((x,i)=>{
    const li=el('li',null,'ins-step',ol);li.dataset.step=x.key;
    const row=el('div',null,'ins-row',li);
    const lab=el('div',null,'ins-label',row);el('b',T.steps[x.key][l],null,lab);el('span',T.stepHelp[x.key][l],'ins-help',lab);
    const track=el('div',null,'ins-track',row);track.setAttribute('aria-hidden','true');
    const bar=el('span',null,'ins-bar ins-bar-'+(i+1),track);bar.style.setProperty('--w',Math.max(x.n?2:0,Math.round(100*x.n/top))+'%');
    el('strong',num(x.n,l),'ins-n',row);
    if(i<p.steps.length-1){
     const big=p.drop&&p.drop.from===x.key;
     const on=el('p',x.pct===null?T.noOn[l]:T.goesOn[l](x.pct),'ins-on'+(big?' ins-on-drop':''),li);
     if(x.pct!==null)on.setAttribute('aria-label',T.steps[x.key][l]+' → '+T.steps[p.steps[i+1].key][l]+': '+T.goesOn[l](x.pct));
    }
   });
   el('p',T.order[l],'ins-small',c);
  }
  function sources(parent,p){
   const c=card(parent,T.sources[l],'ins-sources');
   const total=p.sources.instagram+p.sources.facebook+p.sources.overig;
   if(!total)el('p',T.noVisits[l],'ow-empty',c);
   const dl=el('dl',null,'ins-src',c);
   for(const k of ['instagram','facebook','overig']){
    const r=el('div',null,'ins-srcrow ins-src-'+k,dl);el('dt',T.src[k][l],null,r);
    const dd=el('dd',null,null,r);el('strong',num(p.sources[k],l),null,dd);
    const m=el('span',null,'ins-meter',dd);m.setAttribute('aria-hidden','true');el('span',null,null,m).style.setProperty('--w',(total?Math.round(100*p.sources[k]/total):0)+'%');
    if(total)el('span',Math.round(100*p.sources[k]/total)+'%','ins-pct',dd);
   }
   el('p',T.knop[l](num(p.knop,l)),'ins-knop',c);
   el('p',T.knopHelp[l],'ins-small',c);
  }
  function perDay(parent,p){
   const c=card(parent,T.perDay[l],'ins-days');
   const wrap=el('div',null,'ins-tablewrap',c);
   const table=el('table',null,'ow-table ow-compact ins-table',wrap),hr=el('tr',null,null,el('thead',null,null,table));
   for(const h of [T.day[l],...STEPS.map(k=>T.steps[k][l])])el('th',h,null,hr).setAttribute('scope','col');
   const body=el('tbody',null,null,table);
   for(const d of [...p.daily].reverse()){const tr=el('tr',null,null,body);
    [dayText(d.day,l),...STEPS.map(k=>num(d[k],l))].forEach((v,i)=>{const td=el('td',v,null,tr);td.dataset.label=i?T.steps[STEPS[i-1]][l]:T.day[l];});}
  }
  let host=null,box=null,buttons=[];
  function draw(){
   if(!alive||!box||!data)return;
   box.replaceChildren();
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.days===days));
   const p=data.periods[days];
   const grid=el('div',null,'ins-grid',box);
   funnel(grid,p);sources(grid,p);perDay(grid,p);
   const foot=el('p',T.privacy[l]+(data.since?' '+T.since[l](dayText(data.since,l)):''),'ins-small ins-privacy',box);foot.setAttribute('role','note');
  }
  async function page(h){
   host=h;head(host,T.title[l],T.lead[l]);
   try{data=await call('instroom_read',{});}catch(e){if(!alive)return;el('p',errText(e),'ow-error',host).setAttribute('role','alert');return;}
   if(!alive)return;
   const pick=el('div',null,'ins-periods',host);pick.setAttribute('role','group');pick.setAttribute('aria-label',T.periods[l]);
   buttons=['7','30'].map(d=>{const b=el('button',T.last[l](d),'ow-chip',pick);b.type='button';b.dataset.days=d;
    b.addEventListener('click',()=>{days=d;draw();});return b;});
   box=el('div',null,'ins-box',host);
   draw();
  }
  return {page,destroy(){alive=false;}};
 }
 return Object.freeze({create,dropText,dayText,T,STEPS});
});
