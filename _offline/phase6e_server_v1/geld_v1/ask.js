'use strict';
// Youri AI for Geld: a typed or spoken Dutch question gets a short answer from the money the
// screen already loaded, plus buttons that take you there. Fixed rules, no AI and no network:
// it runs in the browser and nothing you ask leaves your computer.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZGeldAsk=api;})(globalThis,()=>{
 const EXAMPLES=['Wat moet ik nog doen?','Hoeveel heb ik over dit kwartaal?','Hoeveel btw moet ik betalen?','Waar zet ik een bon?','Hoe lees ik de bank in?','Waarom gaat het fout?'];
 const THERE='Breng me erheen';
 const TODO={bank:['bank',n=>n===1?'1 bankregel afvinken':n+' bankregels afvinken'],late:['facturen',n=>n===1?'1 factuur is te laat betaald':n+' facturen zijn te laat betaald'],
  receipt:['overzicht',n=>n===1?'1 uitgave zonder bon':n+' uitgaven zonder bon'],drafts:['facturen',n=>n===1?'1 factuur klaar om te versturen':n+' facturen klaar om te versturen']};
 const norm=t=>String(t).slice(0,300).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[’‘`´]/g,"'").replace(/[^a-z0-9'€ -]/g,' ').replace(/\s+/g,' ').trim();
 // First match wins; topic words come before the general "moet ik" of the todo question.
 const RULES=[
  ['error',/\b(fout\w*|melding\w*|klopt (er )?(iets )?niet|gaat (het )?mis|mis ?gegaan|error|lukt (het )?niet|werkt (het )?niet)\b/],
  ['late',/niet betaald|te laat|nog niet (over)?gemaakt|wie (moet|heeft).*betal|openstaande factu|achterstand|herinnering sturen/],
  ['invoice_new',/factu\w*.*\b(maak|maken|stuur|sturen|versturen|nieuw\w*|opstellen)\b|\b(maak|maken|stuur|sturen|nieuwe)\b.*factu/],
  ['invoice',/factu/],
  ['receipt',/\b(bon|bonnen|bonnetje|bonnetjes|kassabon\w*|kassabonnetje|foto\w*|scan\w*)\b/],
  ['bank',/bank|afschrift|\bcsv\b|transactie|afvinken|bijschrijving|afschrijving(en)? (van|op) (mijn|de) rekening/],
  ['km',/kilometer|\bkm\b|\britten?\b|\bauto\b|gereden/],
  ['assets',/bezitting|afschrijv|investering|investeer|\blaptop\b|apparat|\bgekocht\b|aanschaf|aangeschaft|loopband/],
  ['year',/inkomstenbelasting|\bib\b|jaaroverzicht|jaarcijfers|\bwinst\b|heel (het )?jaar|jaaraangifte/],
  ['settings',/\biban\b|\bkvk\b|btw ?-?nummer|bedrijfsgegevens|instelling|\badres\b|factuurnummer|logo|betaaltermijn/],
  ['vat',/\bbtw\b|aangifte|omzetbelasting|belastingdienst/],
  ['todo',/moet ik|te doen|staat er (nog )?open|open staan|nog doen|\btodo\b|wat nu|waar moet ik beginnen|wat is er (nog )?/],
  ['left',/\bover\b|overhoud|houd ik|hou ik|verdien|netto|in (mijn|m'n) zak/],
  ['in',/omzet|binnen|inkomsten|ontvangen/],
  ['out',/kosten|uitgaven|uitgegeven|\buit\b/]];

 function answer(question,{d,M,lastError=null}={}){
  const q=typeof question==='string'?norm(question):'';
  const unknown=()=>({intent:'unknown',text:'Dat begrijp ik nog niet. Je kunt bijvoorbeeld vragen:',actions:[],examples:EXAMPLES.slice(0,4)});
  if(!q||!d||!M)return unknown();
  let intent=(RULES.find(([,re])=>re.test(q))||[null])[0];
  if(!intent)return unknown();
  if(intent==='vat')intent=/\b(waar|hoe|invullen|vul|doe ik|indienen|werkt)\b/.test(q)?'vat_how':'vat_amount';
  const s=d.summary||{in:0,out:0,vat:0,left:0},todo=Array.isArray(d.todo)?d.todo:[];
  const per=d.period?M.periodLabel(d.period):'deze periode',eu=M.euro;
  const go=(view,panel,label=THERE)=>({label,go:panel?{view,panel}:{view}});
  const count=k=>todo.find(t=>t.kind===k)?.count||0;
  const vatItem=todo.find(t=>t.kind==='vat');
  const deadline=d.vat?.deadline||vatItem?.deadline||null;
  const r=(text,actions=[])=>({intent,text,actions});
  switch(intent){
   case 'todo':{
    if(!todo.length)return r('Alles is bij. Er staat niets open.');
    const lines=todo.map(t=>t.kind==='vat'?{label:`Btw-aangifte ${M.periodLabel(t.period)} uiterlijk ${M.longDate(t.deadline)}`,go:{view:'btw',period:t.period}}
     :TODO[t.kind]?{label:TODO[t.kind][1](t.count),go:{view:TODO[t.kind][0]}}:null).filter(Boolean);
    return r(`Je hebt nog ${lines.length===1?'1 ding':lines.length+' dingen'} te doen. Tik er een aan om te beginnen.`,lines);}
   case 'left':return r(`In ${per} hou je ${eu(s.left)} over: ${eu(s.in)} binnen, ${eu(s.out)} uit en ${eu(Math.abs(s.vat))} btw ${s.vat<0?'terug':'te betalen'}.`);
   case 'in':return r(`In ${per} kwam er ${eu(s.in)} binnen (met btw).`,[go('overzicht',null,'Bekijk de regels')]);
   case 'out':return r(`In ${per} gaf je ${eu(s.out)} uit (met btw).`,[go('overzicht',null,'Bekijk de regels')]);
   case 'vat_amount':return r(`Over ${per} ${s.vat<0?'krijg je ongeveer '+eu(-s.vat)+' btw terug':'betaal je ongeveer '+eu(s.vat)+' btw'}.`+(deadline?` Doe de aangifte vóór ${M.longDate(deadline)}.`:''),[go('btw',null,'Open Btw')]);
   case 'vat_how':return r('Open Btw. Daar staan per vak (1a, 5b en zo) de bedragen in hele euro’s; die neem je over op de site van de Belastingdienst. Daarna tik je op Kwartaal afsluiten.',[go('btw')]);
   case 'receipt':return r('Tik op Geld uit en kies bij "Bon (foto of PDF)" je camera of een foto. Staat de uitgave er al, open hem dan met Bewerken en voeg de bon toe.',[go('overzicht','out')]);
   case 'bank':return r('Download bij je bank (ING, Rabobank, ABN AMRO, bunq) je af- en bijschrijvingen als CSV-bestand en lees het in bij Bank. Daarna tik je per regel op Klopt.'+(d.bank?.open?` Er staan nu ${d.bank.open} regels open.`:''),[go('bank')]);
   case 'invoice_new':return r('Tik op Factuur maken, kies de klant en vul wat je deed en de prijs in (met btw). Je kunt hem meteen versturen of als concept bewaren.',[go('facturen','invoice')]);
   case 'invoice':return r('Bij Facturen zie je open, betaalde en concept-facturen. Daar zet je een factuur ook op betaald.',[go('facturen')]);
   case 'late':{const n=count('late');
    return r(n?`${n===1?'1 factuur is':n+' facturen zijn'} te laat betaald. Bij Facturen zie je welke; is het geld binnen, zet hem dan op betaald.`:'Er zijn geen facturen te laat. Mooi zo.',n?[go('facturen')]:[]);}
   case 'km':return r('Tik op Kilometers en vul de rit in: datum, waarheen en hoeveel km. De app rekent het bedrag per kilometer uit.',[go('overzicht','trip')]);
   case 'assets':return r('Kost het € 450 of meer zonder btw, zet het dan bij Bezittingen: de app schrijft het over 5 jaar of langer af. Is het goedkoper, dan zet je het gewoon bij Geld uit.',[go('bezittingen')]);
   case 'year':return r('Bij Jaar staan je omzet, kosten, afschrijving en winst zonder btw. Die neem je over in je aangifte inkomstenbelasting; je kunt het ook downloaden.',[go('jaar')]);
   case 'settings':return r('Bij Instellingen vul je je bedrijfsgegevens in: naam, adres, KvK, btw-nummer en IBAN. Die komen op je facturen.',[go('instellingen')]);
   case 'error':{
    if(lastError){const e=String(lastError).slice(0,200);
     const fix=/bestand ken ik niet/i.test(e)?['Download bij je bank het bestand als CSV (niet als PDF) en lees het opnieuw in.','bank']
      :/afgesloten/i.test(e)?['Je hebt dit kwartaal afgesloten na de btw-aangifte. Moet er toch iets veranderen, open het dan weer bij Btw.','btw']
      :/bedrijfsgegevens|instellingen/i.test(e)?['Vul je bedrijfsgegevens in bij Instellingen en probeer het opnieuw.','instellingen']
      :/te groot/i.test(e)?['Download een kortere periode bij je bank, bijvoorbeeld per maand.','bank']
      :/bedrag/i.test(e)?['Typ het bedrag zoals 12,50.',null]
      :['Probeer het nog een keer. Blijft het misgaan, kijk dan bij Te doen.',null];
     return r(`De laatste melding was: "${e}" ${fix[0]}`,fix[1]?[go(fix[1])]:[]);}
    const b=d.bank?.open||0,l=count('late'),rc=count('receipt');
    return r(`Ik zie geen foutmelding. Kijk deze dingen na: ${b?b+' bankregels nog afvinken':'alle bankregels zijn afgevinkt'}`+(l?`, ${l} te late factu${l===1?'ur':'ren'}`:'')+(rc?`, ${rc} uitgaven zonder bon`:'')+'.',b?[go('bank')]:[]);}
  }
  return unknown();
 }
 return Object.freeze({answer,EXAMPLES});
});
