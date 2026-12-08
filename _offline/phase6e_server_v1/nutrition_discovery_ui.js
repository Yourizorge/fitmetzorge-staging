(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else if(typeof define==='function'&&define.amd)define([],factory);
  else root.FMZNutritionDiscoveryUI=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const modes=['search','barcode','recent','favorites'], mounts=new WeakMap();
  let serial=0;
  const words={
    title:['Product zoeken','Find a product','Produkt suchen'],
    search:['Zoeken','Search','Suchen'],barcode:['Barcode','Barcode','Barcode'],recent:['Recent','Recent','Zuletzt'],favorites:['Favorieten','Favorites','Favoriten'],
    query:['Naam of alias','Name or alias','Name oder Alias'],code:['Exacte barcode','Exact barcode','Exakter Barcode'],
    go:['Zoeken','Search','Suchen'],load:['Laden','Load','Laden'],loading:['Producten laden…','Loading products…','Produkte werden geladen…'],
    idle:['Kies een zoekwijze en zoek een product.','Choose a search method and find a product.','Wähle eine Suchmethode und suche ein Produkt.'],
    empty:['Geen producten gevonden.','No products found.','Keine Produkte gefunden.'],
    error:['Laden is niet gelukt. Je invoer blijft staan. Probeer opnieuw.','Loading failed. Your input is retained. Try again.','Laden fehlgeschlagen. Deine Eingaben bleiben erhalten. Versuche es erneut.'],
    missing:['De benodigde bron is niet beschikbaar.','The required source is unavailable.','Die benötigte Quelle ist nicht verfügbar.'],
    stale:['De bron of sessie is veranderd. Zoek opnieuw met de actuele gegevens.','The source or session changed. Search again using the current data.','Quelle oder Sitzung hat sich geändert. Suche erneut mit den aktuellen Daten.'],
    invalid:['Controleer de gekozen planregel, productversie en grammen.','Check the selected plan item, product version and grams.','Prüfe den gewählten Planeintrag, die Produktversion und Gramm.'],
    blocked:['Deze selectie past niet bij de huidige voedingsregels. Je invoer blijft staan.','This selection does not fit the current nutrition rules. Your input is retained.','Diese Auswahl passt nicht zu den aktuellen Ernährungsregeln. Deine Eingaben bleiben erhalten.'],
    unknown:['Deze exacte barcode is niet gevonden.','This exact barcode was not found.','Dieser exakte Barcode wurde nicht gefunden.'],
    badCode:['Voer een geldige EAN, UPC of GTIN in.','Enter a valid EAN, UPC or GTIN.','Gib eine gültige EAN, UPC oder GTIN ein.'],
    choose:['Kiezen','Choose','Auswählen'],selected:['Gekozen product','Selected product','Gewähltes Produkt'],
    destination:['Planregel','Plan item','Planeintrag'],pickDestination:['Kies een planregel','Choose a plan item','Planeintrag auswählen'],
    grams:['Hoeveelheid in gram','Amount in grams','Menge in Gramm'],source:['Bron en versie','Source and version','Quelle und Version'],
    prepare:['Selectie controleren','Review selection','Auswahl prüfen'],preparing:['Selectie wordt gecontroleerd…','Checking selection…','Auswahl wird geprüft…'],
    handed:['Selectie doorgegeven voor controle.','Selection passed on for review.','Auswahl zur Prüfung übergeben.'],
    note:['Een product kiezen wijzigt je plan niet. Controleer je selectie in de volgende stap.','Choosing a product does not change your plan. Review your selection in the next step.','Die Produktauswahl ändert deinen Plan nicht. Prüfe deine Auswahl im nächsten Schritt.'],
    previous:['Vorige resultaten','Previous results','Vorherige Ergebnisse'],next:['Meer resultaten','More results','Weitere Ergebnisse'],
    none:['Kies eerst een product uit de resultaten.','Choose a product from the results first.','Wähle zuerst ein Produkt aus den Ergebnissen.'],
    incompatible:['Kies een passende planregel voor dit product.','Choose a compatible plan item for this product.','Wähle einen passenden Planeintrag für dieses Produkt.']
  };
  const clone=x=>JSON.parse(JSON.stringify(x));
  const positive=x=>Number.isSafeInteger(x)&&x>0;
  const string=x=>typeof x==='string'&&x.length>0;
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function create(options){
    const {document:doc,host,context,read,prepare,onPrepared,language}=options||{};
    if(!doc?.createElement||!host?.appendChild||![context,read,prepare,onPrepared].every(x=>typeof x==='function'))throw Error('nutrition_discovery_host');
    mounts.get(host)?.destroy();
    let dead=false,readSeq=0,prepareSeq=0,ctx=null,key='',mode='search',items=[],chosen=null,nextOffset=null,offsets=[0],offset=0;
    let reading=false,preparing=false,status='idle',drafts={search:'',barcode:''};
    const id='nutrition-discovery-'+(++serial), listeners=[];
    const lang=()=>{let x;try{x=typeof language==='function'?language():language;}catch{}return typeof x==='number'&&x>=0&&x<=2?x:Math.max(0,['nl','en','de'].indexOf(x));};
    const w=k=>words[k][lang()];
    const el=(tag,attrs={},text)=>{const n=doc.createElement(tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
    const on=(node,type,fn)=>{node.addEventListener(type,fn);listeners.push([node,type,fn]);};
    const section=el('section',{class:'nutrition-discovery','aria-labelledby':id+'-title'}),title=el('h3',{id:id+'-title'},w('title'));
    section.appendChild(title);section.appendChild(el('p',{class:'nd-note'},w('note')));
    const tabs=el('div',{role:'tablist','aria-label':w('title'),class:'nd-tabs'}),tabNodes={};section.appendChild(tabs);
    const panel=el('div',{role:'tabpanel',id:id+'-panel',tabindex:'0'});
    for(const m of modes){const b=el('button',{type:'button',role:'tab',id:id+'-'+m,'aria-controls':id+'-panel'},w(m));tabNodes[m]=b;tabs.appendChild(b);on(b,'click',()=>setMode(m));}
    section.appendChild(panel);
    const searchForm=el('form',{class:'nd-search'}),queryLabel=el('label',{},w('query')),queryInput=el('input',{type:'search',maxlength:'160',autocomplete:'off'});
    const codeLabel=el('label',{},w('code')),codeInput=el('input',{type:'text',inputmode:'numeric',maxlength:'32',autocomplete:'off'});
    queryLabel.appendChild(queryInput);codeLabel.appendChild(codeInput);searchForm.appendChild(queryLabel);searchForm.appendChild(codeLabel);
    const load=el('button',{type:'submit'},w('go'));searchForm.appendChild(load);panel.appendChild(searchForm);
    const message=el('p',{role:'status','aria-live':'polite','aria-atomic':'true',class:'nd-status'});panel.appendChild(message);
    const list=el('ul',{class:'nd-results','aria-label':w('title'),tabindex:'-1'});panel.appendChild(list);
    const paging=el('div',{class:'nd-actions'}),previous=el('button',{type:'button'},w('previous')),next=el('button',{type:'button'},w('next'));
    paging.appendChild(previous);paging.appendChild(next);panel.appendChild(paging);
    const selection=el('div',{class:'nd-selection'}),selectionTitle=el('h4',{},w('selected')),detail=el('p',{}),sourceDetail=el('p',{class:'nd-source'});
    selection.appendChild(selectionTitle);selection.appendChild(detail);selection.appendChild(sourceDetail);
    const selectionForm=el('form',{class:'nd-selection-form'}),destLabel=el('label',{},w('destination')),dest=el('select',{'aria-label':w('destination')});
    destLabel.appendChild(dest);selectionForm.appendChild(destLabel);
    const gramsLabel=el('label',{},w('grams')),grams=el('input',{type:'text',inputmode:'decimal',autocomplete:'off','aria-label':w('grams')});
    gramsLabel.appendChild(grams);selectionForm.appendChild(gramsLabel);
    const review=el('button',{type:'submit'},w('prepare'));selectionForm.appendChild(review);selection.appendChild(selectionForm);panel.appendChild(selection);host.appendChild(section);
    function snapshot(){
      try{const c=context();return clone({actor:c?.actor,workspace:c?.workspace,session:c?.session,version:c?.version,
        binding:c?.binding,enabled:c?.enabled,destinations:c?.destinations});}catch{return null;}
    }
    function valid(c){return c?.enabled===true&&[c.actor,c.workspace,c.binding].every(string)&&(string(c.session)||(Number.isSafeInteger(c.session)&&c.session>=0))&&Number.isSafeInteger(c.version)&&c.version>=0&&
      Array.isArray(c.destinations)&&c.destinations.length<=64&&c.destinations.every(d=>Number.isSafeInteger(d.meal)&&d.meal>=0&&Number.isSafeInteger(d.item)&&d.item>=0&&
        Array.isArray(d.alternatives)&&d.alternatives.every(a=>string(a.id)&&positive(a.version)))&&
      new Set(c.destinations.map(d=>d.meal+':'+d.item)).size===c.destinations.length;}
    function caption(x){return Array.isArray(x)?String(x[lang()]??x[0]??''):String(x??'');}
    function destinations(){
      dest.replaceChildren(el('option',{value:''},w('pickDestination')));
      for(const d of ctx?.destinations||[])dest.appendChild(el('option',{value:d.meal+':'+d.item},caption(d.name)||((d.meal+1)+' / '+(d.item+1))));
      dest.value='';
    }
    function invalidate(){readSeq++;prepareSeq++;reading=false;preparing=false;items=[];chosen=null;nextOffset=null;offsets=[0];offset=0;}
    function sync(){
      if(dead)return false;
      const current=snapshot(),newKey=JSON.stringify(current);
      if(newKey!==key){
        const sameOwner=ctx&&current&&['actor','workspace','session'].every(k=>ctx[k]===current[k]);
        const oldDest=dest.value,oldGrams=grams.value;
        invalidate();ctx=current;key=newKey;status=valid(ctx)?'stale':'missing';
        if(!sameOwner){drafts={search:'',barcode:''};queryInput.value='';codeInput.value='';grams.value='';}
        if(valid(ctx)){destinations();if(sameOwner&&ctx.destinations.some(d=>d.meal+':'+d.item===oldDest)){dest.value=oldDest;grams.value=oldGrams;}}
        else{dest.replaceChildren();dest.value='';grams.value='';}
        paint();
      }
      return valid(ctx);
    }
    function selectedDestination(){return ctx?.destinations?.find(d=>d.meal+':'+d.item===dest.value);}
    function compatible(){return chosen&&selectedDestination()?.alternatives.some(a=>a.id===chosen.food&&a.version===chosen.foodVersion);}
    function paint(){
      if(dead)return;
      const available=valid(ctx);
      for(const m of modes){tabNodes[m].setAttribute('aria-selected',String(mode===m));tabNodes[m].setAttribute('tabindex',mode===m?'0':'-1');}
      panel.setAttribute('aria-labelledby',id+'-'+mode);panel.setAttribute('aria-busy',String(reading||preparing));
      queryLabel.hidden=mode!=='search';codeLabel.hidden=mode!=='barcode';load.textContent=w(mode==='search'||mode==='barcode'?'go':'load');
      load.disabled=!available;queryInput.disabled=!available;codeInput.disabled=!available;dest.disabled=!available;grams.disabled=!available;
      message.textContent=w(status);message.setAttribute('data-state',status);
      list.replaceChildren();
      for(const [index,row]of items.entries()){
        const li=el('li'),name=el('strong',{},caption(row.name)),source=el('p',{class:'nd-source'},row.catalogId+' v'+row.catalogVersion+' · '+row.food+' v'+row.foodVersion);
        const button=el('button',{type:'button','data-nd-result':index,'aria-label':w('choose')+' '+caption(row.name)},w('choose'));
        button.onclick=()=>{if(!sync())return;if(items[index]!==row)return;prepareSeq++;preparing=false;chosen=clone(row);status='idle';paint();grams.focus();};
        li.appendChild(name);li.appendChild(source);li.appendChild(button);list.appendChild(li);
      }
      previous.hidden=offsets.length<2;next.hidden=nextOffset===null&&!reading;previous.disabled=reading||!available;next.disabled=reading||!available;
      detail.textContent=chosen?caption(chosen.name):w('none');
      sourceDetail.textContent=chosen?w('source')+': '+chosen.catalogId+' v'+chosen.catalogVersion+' · '+chosen.food+' v'+chosen.foodVersion+' · '+chosen.ruleId+' v'+chosen.ruleVersion:'';
      review.disabled=!available||!chosen||!compatible()||preparing;
      review.textContent=w(preparing?'preparing':'prepare');
    }
    function reason(r){return ({source_missing:'missing',source_invalid:'missing',scope:'missing',stale:'stale',actor:'stale',expired:'stale',source_conflict:'stale',
      barcode_unknown:'unknown',barcode_invalid:'badCode',empty:'empty',blocked:'blocked',excluded:'blocked',payload:'invalid'})[r]||'error';}
    function current(c){return !dead&&equal(snapshot(),c);}
    function validRows(rows){return Array.isArray(rows)&&rows.length<=20&&rows.every(r=>string(r.food)&&positive(r.foodVersion)&&Array.isArray(r.name)&&r.name.length===3&&r.name.every(string)&&
      string(r.catalogId)&&positive(r.catalogVersion)&&string(r.ruleId)&&positive(r.ruleVersion))&&new Set(rows.map(r=>r.food+':'+r.foodVersion)).size===rows.length;}
    async function lookup(targetOffset=0){
      if(!sync()){paint();return;}
      const captured=clone(ctx),seq=++readSeq;prepareSeq++;preparing=false;chosen=null;items=[];nextOffset=null;reading=true;status='loading';paint();
      const request={mode,query:mode==='search'?drafts.search:mode==='barcode'?drafts.barcode:'',limit:20,offset:targetOffset};
      try{
        const result=await read(request);
        if(dead)return;if(!current(captured)){sync();return;}if(seq!==readSeq)return;
        reading=false;
        if(result?.ok!==true){status=reason(result?.reason);paint();return;}
        if(result.binding!==captured.binding){status='stale';paint();return;}
        if(!validRows(result.items)||!Number.isSafeInteger(result.total)||result.total<targetOffset+result.items.length||result.total>64||
          !(result.nextOffset===null||(Number.isSafeInteger(result.nextOffset)&&result.nextOffset===targetOffset+result.items.length&&result.nextOffset>targetOffset&&result.nextOffset<result.total))){status='missing';paint();return;}
        const pageFocused=doc.activeElement===next||doc.activeElement===previous;
        items=clone(result.items);nextOffset=result.nextOffset;offset=targetOffset;status=items.length?'idle':'empty';paint();
        if(pageFocused)list.focus();
      }catch{if(dead)return;if(!current(captured)){sync();return;}if(seq===readSeq){reading=false;status='error';paint();}}
    }
    function setMode(m){
      sync();if(dead)return;
      invalidate();mode=m;status=valid(ctx)?'idle':'missing';paint();tabNodes[m].focus();
      if(valid(ctx)&&(m==='recent'||m==='favorites'))void lookup();
    }
    on(tabs,'keydown',event=>{
      const index=modes.findIndex(m=>tabNodes[m]===event.target);if(index<0)return;
      let n;if(event.key==='ArrowRight')n=(index+1)%4;else if(event.key==='ArrowLeft')n=(index+3)%4;else if(event.key==='Home')n=0;else if(event.key==='End')n=3;else return;
      event.preventDefault();setMode(modes[n]);
    });
    for(const [m,input]of [['search',queryInput],['barcode',codeInput]])on(input,'input',()=>{if(!sync())return;drafts[m]=input.value;invalidate();status='idle';paint();});
    on(searchForm,'submit',event=>{event.preventDefault();offsets=[0];void lookup();});
    on(next,'click',()=>{if(!sync()||reading||nextOffset===null)return;const n=nextOffset;offsets.push(n);void lookup(n);});
    on(previous,'click',()=>{if(!sync()||reading||offsets.length<2)return;offsets.pop();void lookup(offsets.at(-1));});
    on(dest,'change',()=>{if(!sync())return;prepareSeq++;preparing=false;const d=selectedDestination();grams.value=d&&positive(d.grams)?String(d.grams):'';status=chosen&&!compatible()?'incompatible':'idle';paint();});
    on(grams,'input',()=>{if(!sync())return;prepareSeq++;preparing=false;status='idle';paint();});
    on(selectionForm,'submit',async event=>{
      event.preventDefault();if(!sync()||preparing)return;
      const d=selectedDestination(),raw=grams.value.trim(),amount=raw===''?NaN:Number(raw);
      if(!chosen||!d||!compatible()||!positive(amount)){status='invalid';paint();return;}
      const selection={food:chosen.food,foodVersion:chosen.foodVersion,meal:d.meal,item:d.item,grams:amount};
      const captured=clone(ctx),seq=++prepareSeq;preparing=true;status='preparing';paint();
      try{
        const result=await prepare({selection:clone(selection)});
        if(dead)return;if(!current(captured)){sync();return;}if(seq!==prepareSeq)return;
        preparing=false;
        if(result?.ok!==true){status=reason(result?.reason);paint();return;}
        const request=result.request;
        if(result.binding!==captured.binding){status='stale';paint();return;}
        const expected={action:'edit',data:{domain:'nutrition_item',value:selection}};
        // Key order is not authority: compare the exact allowed payload fields.
        const exact=(obj,keys)=>obj&&Object.keys(obj).sort().join('|')===keys.sort().join('|');
        if(!exact(request,['action','data'])||!exact(request.data,['domain','value'])||!exact(request.data.value,Object.keys(selection))||
          request.action!==expected.action||request.data.domain!==expected.data.domain||Object.keys(selection).some(k=>request.data.value[k]!==selection[k])){status='stale';paint();return;}
        status='handed';paint();
        // Main fills the existing form and opens its review. Never call act/apply here.
        const handoff=onPrepared(clone(request));
        if(handoff&&typeof handoff.then==='function')await handoff;
      }catch{if(dead)return;if(!current(captured)){sync();return;}if(seq===prepareSeq){preparing=false;status='error';paint();}}
    });
    const api={destroy(){if(dead)return;dead=true;invalidate();for(const [n,t,f]of listeners)n.removeEventListener(t,f);section.remove();if(mounts.get(host)===api)mounts.delete(host);}};
    mounts.set(host,api);sync();status=valid(ctx)?'idle':'missing';paint();return Object.freeze(api);
  }
  return Object.freeze({create});
});
