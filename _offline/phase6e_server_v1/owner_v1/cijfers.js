'use strict';
// owner_v1: Cijfers (fase 11). Omzet, leden, gebruik, AI-kosten en opzegredenen.
// The server (cijfers_v1) already masks every count of 1-4 as {few:true} and sends no
// percentage below 20 members; this page only shows what it gets. All text via textContent.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZOwnerCijfers=api;})(globalThis,()=>{
 const T={title:'Cijfers',lead:'Hoe het gaat met FitMetZorge: geld, leden en wat leden in de app gebruiken.',
  revenue:'Omzet per maand',app:'App-abonnementen',pt:'Personal training',thisMonth:'Binnen deze maand',
  vsMore:d=>`${d} meer dan vorige maand`,vsLess:d=>`${d} minder dan vorige maand`,vsSame:'Even veel als vorige maand',
  fixed:'Vaste maandomzet',fixedSub:'Lopende abonnementen en vaste PT-pakketten, per maand.',noMoney:'Geld kon niet gelezen worden. Kijk bij Geld of alles klopt.',
  inclVat:'Bedragen inclusief btw, zoals ze in Geld staan.',
  members:'Leden',membersNow:n=>n===1?'1 lid':`${n} leden`,newStopped:'Nieuw en gestopt',month:'Maand',nieuw:'Nieuw',gestopt:'Gestopt',
  tiers:[['pt','Personal training'],['ai','Youri AI'],['pro','Pro'],['free','Gratis']],
  // Testronde 3: one definition on every owner screen (cijfers_v1/rules.cjs pakket).
  aiDef:'Youri AI = leden met AI-toegang: betaald, in hun proef of gratis van jou. PT-klanten tellen apart.',
  waarvan:(t,g)=>[t?`${t} in proef`:null,g?`${g} gratis van jou`:null].filter(Boolean).join(', '),
  trials:(p,d)=>`${p} van ${d} afgelopen proefperiodes werd betaald`,trialsPct:p=>` (${p}%)`,noTrials:'Nog geen afgelopen proefperiodes.',
  usage:'Wat leden gebruiken',usageSub:'Hoeveel verschillende leden een onderdeel gebruikten. Zonder namen.',week:'Deze week',prev:'Vorige week',
  active:n=>`${n} leden actief deze week`,fewWeek:'Deze week minder dan 5 leden actief: te weinig om te tonen.',noneWeek:'Nog niemand actief deze week.',
  few:'minder dan 5',quiet:'2 weken niets gedaan',quietFew:'minder dan 5 leden',quietN:n=>n===1?'1 lid':`${n} leden`,
  quietLink:'Bekijk je PT-klanten',privacy:'“< 5” betekent: minder dan 5 leden. Je ziet alleen aantallen; wie wat deed, wordt niet bewaard.',
  ai:'AI-kosten',aiNone:'Nog niet gemeten',aiActions:n=>n+(n===1?' AI-actie':' AI-acties'),aiShare:p=>p===null?'nog geen app-omzet':p+'% van de app-omzet',
  aiEstimate:'Schatting: 1 cent per AI-actie (Claude Sonnet 5.5). Leden zien nooit kosten, alleen hun tegoed.',
  aiMeasured:'Gemeten: wat Claude echt kostte (tokens × prijs, ongeveer in euro), van leden en van jouw eigen Youri AI samen. Hetzelfde bedrag als bij Instellingen. Leden zien nooit kosten, alleen hun tegoed.',
  aiNoReal:n=>`${n} AI-acties, maar nog geen echte Claude-kosten gemeten (de testversie van Youri AI kost niets).`,
  capLine:c=>'Plafond in de app: '+c+' per maand. Daarboven pauzeert de AI-hulp van leden tot de volgende maand.',
  capOnly:c=>'Nog geen limiet bij Anthropic ingevuld. Tot die tijd let de app op het plafond van '+c+'.',
  capOk:c=>'Binnen het plafond van '+c+'.',capOver:(f,c)=>'Let op: verwacht deze maand ongeveer '+f+', boven het plafond van '+c+'. Dan pauzeert de AI-hulp van leden.',
  capNear:(s,c)=>'Je zit al op '+s+' van het plafond van '+c+'.',capReached:c=>'Het plafond van '+c+' is bereikt: de AI-hulp van leden is gepauzeerd tot volgende maand.',
  limitTitle:'Je maandlimiet bij Anthropic',limitHelp:'Vul hier dezelfde maandlimiet in als in de Anthropic Console. De app waarschuwt je als de verwachte kosten erboven komen.',
  limitLabel:'Maandlimiet in euro',limitSave:'Opslaan',limitSaved:'Opgeslagen',limitNone:'Nog geen limiet ingevuld.',limitBad:'Vul een heel bedrag in euro in, bijvoorbeeld 50.',
  limitOver:(f,l)=>'Let op: verwacht deze maand ongeveer '+f+', boven je limiet van '+l+'. Verhoog je limiet in de Anthropic Console, anders stopt Youri AI als de limiet bereikt is.',
  limitNear:(s,l)=>'Je zit al op '+s+' van je limiet van '+l+'. Houd het in de gaten of verhoog je limiet in de Anthropic Console.',
  limitReached:l=>'Je limiet van '+l+' bij Anthropic is bereikt. Youri AI stopt tot je de limiet verhoogt in de Anthropic Console.',
  limitOk:l=>'Binnen je limiet van '+l+'.',
  aiForecast:x=>'Verwachte AI-kosten deze maand: ongeveer '+x+'.',aiForecastTrend:'Op basis van het gebruik tot nu toe. Zo weet je ongeveer wat Anthropic deze maand bijvult.',aiForecastPrev:'Nog vroeg in de maand, dus op basis van vorige maand.',
  aiOver:n=>n+(n===1?' lid kostte':' leden kostten')+' deze maand meer dan € 4 aan AI. Kijk of hun tegoed klopt.',aiSub:'Zodra Youri AI echt draait, zie je hier de kosten per maand naast de app-omzet.',
  reasons:'Waarom leden opzeggen',reasonsFew:x=>`${x?.few?'Minder dan 5':'Nog geen'} opzeggingen met een reden. Vanaf 5 zie je hier de redenen.`,
  reasonsMany:'5 of meer opzeggingen met een reden',quietHidden:'te weinig gegevens om te tonen',
  reasonsTip:'Tip: stuur wie opzegt een kort persoonlijk bericht en vraag waarom. Dat vertelt je meer dan een lijstje.',
  reasonsN:n=>`${n} opzeggingen met een reden`,
  db:'Database',dbUsed:(u,l,p)=>`${u} MB van ${l} MB gebruikt (${p}%)`,dbNone:'De grootte van de database kon niet gelezen worden.',
  dbOk:'Er is nog genoeg ruimte. Bij 70% krijg je een melding op je dashboard.',
  dbNear:'Je database raakt vol. Zet je Supabase-project binnenkort op het betaalde plan (Pro), dan heb je veel meer ruimte en dagelijkse back-ups.',
  dbUrgent:'Je database is bijna vol. Zet je Supabase-project nu op het betaalde plan (Pro), anders kan de app straks niets meer opslaan.',
  dbHow:'Opschalen: Supabase → je project → Settings → Billing → Upgrade to Pro. Je hoeft niets te verhuizen.',chartLabel:'Omzet per maand, laatste 12 maanden'};
 const MONTHS=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
 const SVG='http://www.w3.org/2000/svg';
 const eur=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR',maximumFractionDigits:c%100?2:0,minimumFractionDigits:c%100?2:0}).format(c/100);
 const mlabel=m=>{const [y,n]=m.split('-').map(Number);return MONTHS[n-1]+(n===1?' '+String(y).slice(2):'');};
 const mlong=m=>{const [y,n]=m.split('-').map(Number);return MONTHS[n-1]+' '+y;};
 const count=x=>!x?'–':x.few?T.few:String(x.n);
 const short=x=>!x?'–':x.few?'< 5':String(x.n); // table cells: short form, full words for screen readers

 function create({doc,call,errText,head,href=()=>'#eigenaar/pt'}){
  const el=(tag,text,cls,parent)=>{const n=doc.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const svg=(tag,attrs,parent)=>{const n=doc.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(parent)parent.append(n);return n;};
  let alive=true;
  const card=(parent,title,cls)=>{const s=el('section',null,'ow-card '+cls,parent);s.setAttribute('aria-label',title);el('h2',title,null,s);return s;};

  // Stacked month bars (PT below, app on top). A hidden table carries the same numbers.
  function bars(parent,months){
   const W=720,H=190,P=28,top=10,n=months.length,gap=10,bw=(W-2*P-gap*(n-1))/n;
   const hi=Math.max(1,...months.map(m=>Math.max(0,m.app)+Math.max(0,m.pt)));
   const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'cf-bars',role:'img','aria-label':T.chartLabel},parent);
   const y=v=>H-P-(H-P-top)*v/hi;
   svg('line',{x1:P,x2:W-P,y1:H-P,y2:H-P,class:'cf-axis'},s);
   months.forEach((m,i)=>{
    const x=P+i*(bw+gap),pt=Math.max(0,m.pt),app=Math.max(0,m.app),last=i===n-1;
    const g=svg('g',{class:last?'cf-bar cf-now':'cf-bar'},s);
    const t=svg('title',{},g);t.textContent=`${mlong(m.month)}: ${eur(m.total)} (PT ${eur(m.pt)}, app ${eur(m.app)})`;
    if(pt>0)svg('rect',{x,y:y(pt),width:bw,height:Math.max(1,H-P-y(pt)),rx:3,class:'cf-pt'},g);
    if(app>0)svg('rect',{x,y:y(pt+app),width:bw,height:Math.max(1,y(pt)-y(pt+app)),rx:3,class:'cf-app'},g);
    const lb=svg('text',{x:x+bw/2,y:H-8,'text-anchor':'middle',class:'cf-mlabel'},g);lb.textContent=mlabel(m.month);
   });
   const tb=el('table',null,'ow-sr',parent);const hr=el('tr',null,null,el('thead',null,null,tb));
   for(const h of [T.month,T.pt,T.app])el('th',h,null,hr);
   const body=el('tbody',null,null,tb);
   for(const m of months){const r=el('tr',null,null,body);el('td',mlong(m.month),null,r);el('td',eur(m.pt),null,r);el('td',eur(m.app),null,r);}
  }

  function omzet(grid,d){
   const c=card(grid,T.revenue,'cf-revenue');
   if(!d.revenue){el('p',T.noMoney,'ow-error',c);return;}
   const ms=d.revenue.months,cur=ms.at(-1),prev=ms.at(-2),diff=cur.total-(prev?.total||0);
   const top=el('div',null,'cf-top',c);
   const now=el('div',null,'cf-now-box',top);el('span',T.thisMonth,'cf-k',now);el('strong',eur(cur.total),'cf-big',now);
   el('span',diff>0?T.vsMore(eur(diff)):diff<0?T.vsLess(eur(-diff)):T.vsSame,'cf-delta '+(diff>0?'cf-up':diff<0?'cf-down':''),now);
   if(d.fixed){const f=el('div',null,'cf-fixed',top);el('span',T.fixed,'cf-k',f);el('strong',eur(d.fixed.total),'cf-mid',f);
    el('span',`${T.pt} ${eur(d.fixed.pt)} · ${T.app.toLowerCase()} ${eur(d.fixed.app)}`,'cf-small',f);}
   bars(c,ms);
   const leg=el('p',null,'cf-legend',c);el('span',T.pt,'cf-key cf-key-pt',leg);el('span',T.app,'cf-key cf-key-app',leg);el('span',T.inclVat,'cf-small',leg);
  }

  function leden(grid,d){
   const m=d.members,c=card(grid,T.members,'cf-members');
   el('p',T.membersNow(m.total),'cf-mid cf-count',c);
   const ul=el('ul',null,'cf-tiers',c);
   for(const [k,label] of T.tiers){const li=el('li',null,'cf-tier cf-tier-'+k,ul);el('span',label,null,li);
    const extra=k==='ai'?T.waarvan(m.counts.trial,0):'';
    el('b',String(m.counts[k])+(extra?' (waarvan '+extra+')':''),null,li);}
   if(m.counts.gift)el('p',`Waarvan gratis van jou: ${m.counts.gift}`,'cf-small',c);
   el('p',T.aiDef,'cf-small',c);
   el('h3',T.newStopped,null,c);
   const tb=el('table',null,'cf-table',c),hr=el('tr',null,null,el('thead',null,null,tb));
   for(const h of [T.month,T.nieuw,T.gestopt])el('th',h,null,hr).scope='col';
   const body=el('tbody',null,null,tb);
   for(const r of m.months){const tr=el('tr',null,null,body);el('th',mlong(r.month),null,tr).scope='row';el('td',r.new?'+'+r.new:'0',r.new?'cf-plus':null,tr);el('td',r.stopped?'−'+r.stopped:'0',r.stopped?'cf-min':null,tr);}
   el('p',m.trials.done?T.trials(m.trials.paid,m.trials.done)+(m.pct!==null?T.trialsPct(m.pct):''):T.noTrials,'cf-small cf-trials',c);
  }

  function gebruik(grid,d){
   const u=d.usage,c=card(grid,T.usage,'cf-usage');el('p',T.usageSub,'ow-sub',c);
   const cur=u.current;
   el('p',cur.few?T.fewWeek:cur.active?.n?T.active(cur.active.n):T.noneWeek,'cf-status',c);
   if(u.rows.length){
    const max=Math.max(1,...u.rows.map(r=>r.cur?.n||0));
    const tb=el('table',null,'cf-use',c),hr=el('tr',null,null,el('thead',null,null,tb));
    el('th',null,null,hr);el('th',T.week,null,hr).scope='col';el('th',T.prev,'cf-prevcol',hr).scope='col';
    const body=el('tbody',null,null,tb);
    for(const r of u.rows){const tr=el('tr',null,null,body);el('th',r.label,null,tr).scope='row';
     const td=el('td',null,'cf-usecell',tr),wrap=el('div',null,'cf-usewrap',td),bar=el('span',null,'cf-usebar',wrap);bar.setAttribute('aria-hidden','true');
     const fill=el('span',null,r.cur?.few?'cf-fill cf-fill-few':'cf-fill',bar);fill.style.width=r.cur?.few?'12%':`${Math.round(100*(r.cur?.n||0)/max)}%`;
     const num=el('span',short(r.cur),r.cur?.few?'cf-num cf-few':'cf-num',wrap);if(r.cur?.few)num.setAttribute('aria-label',T.few);
     const pv=el('td',short(r.prev),'cf-prevcol'+(r.prev?.few?' cf-few':''),tr);if(r.prev?.few)pv.setAttribute('aria-label',T.few);}
   }
   const q=el('p',null,'cf-quiet',c);el('b',T.quiet+': ',null,q);el('span',u.quiet.hidden?T.quietHidden:u.quiet.few?T.quietFew:T.quietN(u.quiet.n),null,q);
   const a=el('a',T.quietLink,'cf-link',q);a.href=href();
   el('p',T.privacy,'cf-small',c);
  }

  // AI-tegoed: estimated Claude costs per month next to the app revenue (never per member).
  // Youri's month limit at Anthropic: he types the same amount as in the Console; the server compares it with the forecast.
  function limiet(c,d){
   const L=d.ai?.limit||null,f=d.ai?.forecast||null,box=el('div',null,'cf-limit',c),cap=d.ai?.cap??null,byCap=d.ai?.limitSource==='cap';
   el('h3',T.limitTitle,'cf-limit-kop',box);
   if(L&&L.level!=='ok'){const l=eur(L.limit),w=el('p',byCap?(L.level==='over'?T.capOver(eur(f?.cents||0),l):L.level==='near'?T.capNear(eur(f?.sofar||0),l):T.capReached(l))
     :L.level==='over'?T.limitOver(eur(f?.cents||0),l):L.level==='near'?T.limitNear(eur(f?.sofar||0),l):T.limitReached(l),'cf-limit-warn',box);w.setAttribute('role','alert');}
   else el('p',byCap?T.capOnly(eur(cap))+' '+T.capOk(eur(cap)):L?T.limitOk(eur(L.limit)):T.limitNone,'cf-small',box);
   // The cap in the app (FMZ_AI_MAX_EUR_TOTAL) is the same number Instellingen and Abonnementen use.
   if(cap&&!byCap)el('p',T.capLine(eur(cap)),'cf-small',box);
   const form=el('form',null,'cf-limit-form',box),id='cf-limit-in';
   const lab=el('label',T.limitLabel,null,form);lab.htmlFor=id;
   const inp=el('input',null,'cf-limit-in',form);Object.assign(inp,{id,type:'number',inputMode:'numeric',min:'0',max:'10000',step:'1',value:L?String(Math.round(L.limit/100)):''});
   const btn=el('button',T.limitSave,'cf-limit-btn',form);btn.type='submit';
   const msg=el('p',null,'cf-small',box);msg.setAttribute('aria-live','polite');
   el('p',T.limitHelp,'cf-small',box);
   form.addEventListener('submit',async e=>{e.preventDefault();const v=inp.value.trim(),n=v===''?0:Number(v);
    if(!Number.isInteger(n)||n<0||n>10000){msg.textContent=T.limitBad;return;}
    btn.disabled=true;try{await call('cijfers_limit_set',{cents:n*100});msg.textContent=T.limitSaved;await rerender();}catch(err){msg.textContent=errText(err);}finally{btn.disabled=false;}});
  }
  function kosten(grid,d){
   const c=card(grid,T.ai,'cf-ai');
   if(!d.ai||!d.ai.measured){el('p',T.aiNone,'cf-mid',c);el('p',T.aiSub,'cf-small',c);limiet(c,d);return;}
   const cur=d.ai.months.at(-1);
   // Only measured Claude costs: the same source as Instellingen ("AI-kosten deze maand … van € 150").
   const cost=m=>m.real||0,measured=d.ai.months.some(m=>m.real>0);
   const top=el('div',null,'cf-now-box',c);el('span',T.thisMonth,'cf-k',top);el('strong',eur(cost(cur)),'cf-big',top);
   el('span',T.aiActions(cur.actions)+(cur.app!==null?' · '+T.aiShare(cur.app?Math.round(100*cost(cur)/cur.app):null):''),'cf-delta',top);
   if(d.ai.forecast){const f=d.ai.forecast,box=el('p',null,'cf-forecast',c);
    el('b',T.aiForecast(eur(f.cents)),null,box);el('span',' '+(f.basis==='trend'?T.aiForecastTrend:T.aiForecastPrev),null,box);}
   if(cur.over)el('p',T.aiOver(cur.over),'cf-mid',c);
   const ul=el('ul',null,'cf-reasonlist',c);
   for(const m of d.ai.months.slice(0,-1).reverse()){if(!m.actions)continue;const li=el('li',null,null,ul);el('span',mlong(m.month),null,li);el('b',eur(cost(m))+' · '+T.aiActions(m.actions),null,li);}
   if(!measured&&cur.actions)el('p',T.aiNoReal(cur.actions),'cf-small',c);
   el('p',T.aiMeasured,'cf-small',c);
   limiet(c,d);
  }

  function redenen(grid,d){
   const r=d.reasons,c=card(grid,T.reasons,'cf-reasons');
   if(!r.rows){el('p',T.reasonsFew(r.total),null,c);el('p',T.reasonsTip,'cf-small',c);return;}
   el('p',r.total?T.reasonsN(r.total.n):T.reasonsMany,'cf-status',c);
   const ul=el('ul',null,'cf-reasonlist',c);
   for(const x of r.rows){const li=el('li',null,null,ul);el('span',x.label,null,li);el('b',count(x.n),x.n.few?'cf-few':null,li);}
   el('p',T.reasonsTip,'cf-small',c);
  }

  function database(grid,d){
   const c=card(grid,T.db,'cf-db');
   if(!d.db){el('p',T.dbNone,'cf-small',c);return;}
   const x=d.db;el('p',T.dbUsed(x.used_mb,x.limit_mb,x.pct),'cf-status',c);
   const bar=el('div',null,'cf-meter cf-meter-'+x.level,c);bar.setAttribute('role','meter');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');
   bar.setAttribute('aria-valuenow',String(Math.min(100,x.pct)));bar.setAttribute('aria-label',T.db);
   el('span',null,null,bar).style.width=Math.min(100,x.pct)+'%';
   el('p',x.level==='urgent'?T.dbUrgent:x.level==='near'?T.dbNear:T.dbOk,x.level==='ok'?'cf-small':'cf-db-warn',c);
   if(x.level!=='ok')el('p',T.dbHow,'cf-small',c);
  }

  let lastHost=null;
  async function rerender(){if(!lastHost||!alive)return;const h=lastHost;while(h.firstChild)h.firstChild.remove();await page(h);}
  async function page(host){
   lastHost=host;head(host,T.title,T.lead);
   const d=await call('cijfers_read');if(!alive)return;
   if(!d||d.ok===false){el('p',errText(d||{}),'ow-error',host);return;}
   const grid=el('div',null,'cf-grid',host);
   omzet(grid,d);leden(grid,d);gebruik(grid,d);kosten(grid,d);redenen(grid,d);database(grid,d);
  }
  return {page,destroy(){alive=false;}};
 }
 return Object.freeze({create,T});
});
