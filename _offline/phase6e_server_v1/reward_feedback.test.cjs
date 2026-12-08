'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const API=require('./reward_feedback.js');
class Element {
  constructor(document,tag){this.ownerDocument=document;this.tagName=tag;this.children=[];this.attributes={};this.listeners={};this.hidden=false;this._text='';}
  appendChild(node){node.parent=this;this.children.push(node);return node;}
  setAttribute(name,value){this.attributes[name]=String(value);}
  removeAttribute(name){delete this.attributes[name];}
  getAttribute(name){return this.attributes[name]??null;}
  set textContent(value){this._text=String(value);}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set innerHTML(_){throw Error('HTML forbidden');}
  addEventListener(name,fn){this.listeners[name]=fn;}
  removeEventListener(name,fn){if(this.listeners[name]===fn)delete this.listeners[name];}
  click(){this.listeners.click?.();}
  focus(){throw Error('focus stealing');}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}}
}
function fixture(api=API){
  const document={createElement(tag){return new Element(this,tag);}};document.body=new Element(document,'body');
  document.activeElement={name:'existing-input'};
  const popup=api.create({document}),region=document.body.children[0],live=region.children[0],card=region.children[1];
  return {document,popup,region,live,card,icon:card.children[0].children[0],title:card.children[0].children[1],message:card.children[1],dismissButton:card.children[2].children[0],quietButton:card.children[2].children[1]};
}
const context=(patch={})=>({actor:'synthetic-member',workspace:'synthetic-workspace',session:'synthetic-session',epoch:7,source:'a'.repeat(64),version:3,language:'nl',...patch});
const receipt=(patch={})=>{const {language,...binding}=context();return {...binding,receiptId:'receipt-1',requestId:'request-1',action:'checkin_saved',outcome:'confirmed',readback:'matched',...patch};};
function ready(){const f=fixture();f.popup.setContext(context());return f;}
test('CommonJS and browser UMD export same concrete API without DOM side effects',()=>{
  const scope={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'reward_feedback.js'),'utf8'),scope);
  a.equal(typeof scope.FMZRewardFeedback.create,'function');const f=fixture(scope.FMZRewardFeedback);
  f.popup.setContext(context());a.equal(f.popup.notify(receipt()).status,'shown');a.equal(f.message.textContent,'Check-in opgeslagen.');
});
for(const language of ['nl','en','de'])test(language+' supports only six fixed confirmed-action labels',()=>{
  const f=fixture();f.popup.setContext(context({language}));
  for(const [index,action]of API.ACTIONS.entries()){
    a.equal(f.popup.notify(receipt({action,receiptId:'receipt-'+index,requestId:'request-'+index})).status,'shown');
    a.ok(f.message.textContent.length>8);a.equal(f.card.hidden,false);a.equal(f.live.textContent,f.title.textContent+'. '+f.message.textContent);
    a.doesNotMatch(f.message.textContent,/first|eerste|streak|points|punten|badge|subscription|Pro|AI/);
  }
  a.equal(f.region.lang,language);a.ok(f.quietButton.textContent);a.ok(f.dismissButton.textContent);
});
test('nonmodal polite live region, dismiss button and no focus movement',()=>{
  const f=ready(),focused=f.document.activeElement;
  a.equal(f.live.getAttribute('role'),'status');a.equal(f.live.getAttribute('aria-live'),'polite');a.equal(f.live.getAttribute('aria-atomic'),'true');
  a.equal(f.region.getAttribute('aria-modal'),null);a.equal(f.card.hidden,true);
  f.popup.notify(receipt());a.equal(f.document.activeElement,focused);a.equal(f.dismissButton.type,'button');
  f.dismissButton.click();a.equal(f.card.hidden,true);a.equal(f.live.textContent,'');a.equal(f.document.activeElement,focused);
});
for(const [field,value]of [['actor','other'],['workspace','other'],['session','other'],['epoch',6],['source','b'.repeat(64)],['version',2]])test('rejects stale/foreign '+field,()=>{
  const f=ready();a.deepEqual(f.popup.notify(receipt({[field]:value})),{status:'rejected',reason:'context_mismatch'});a.equal(f.card.hidden,true);a.equal(f.live.textContent,'');
});
test('pending/error/unknown and unmatched readback never popup or consume valid receipt',()=>{
  const f=ready();
  for(const outcome of ['pending','error','unknown',true,null])a.equal(f.popup.notify(receipt({outcome})).status,'rejected');
  for(const readback of ['failed','unknown',false,null])a.equal(f.popup.notify(receipt({readback})).status,'rejected');
  a.equal(f.card.hidden,true);a.equal(f.popup.notify(receipt()).status,'shown');
});
test('malformed context clears previous feedback and denies new feedback',()=>{
  for(const value of [null,{},context({source:null}),context({version:null}),context({language:'xx'}),{...context(),token:'never-display'}]){
    const f=ready();f.popup.notify(receipt());a.equal(f.popup.setContext(value).status,'cleared');a.equal(f.card.hidden,true);a.equal(f.popup.notify(receipt()).status,'rejected');
  }
});
test('malformed or unsupported receipt never renders supplied content',()=>{
  const f=ready();
  for(const value of [null,{},receipt({action:'first_workout'}),receipt({action:'<img onerror=alert(1)>'}),receipt({receiptId:null}),{...receipt(),message:'SECRET'},receipt({session:'ey.token.secret'})])a.equal(f.popup.notify(value).status,'rejected');
  a.equal(f.region.textContent.includes('SECRET'),false);a.equal(f.card.hidden,true);
  const r=receipt();Object.defineProperty(r,'outcome',{get(){throw Error('must not evaluate');},enumerable:true});a.equal(f.popup.notify(r).status,'rejected');
});
test('exact receipt/action dedupe persists after dismiss, clear and context refresh',()=>{
  const f=ready();a.equal(f.popup.notify(receipt()).status,'shown');f.popup.dismiss();
  a.equal(f.popup.notify(receipt()).status,'duplicate');a.equal(f.card.hidden,true);
  f.popup.clear();f.popup.setContext(context());a.equal(f.popup.notify(receipt()).status,'duplicate');
  for(const patch of [{action:'meal_logged'},{receiptId:'new-receipt'},{requestId:'new-request'}])a.equal(f.popup.notify(receipt(patch)).reason,'receipt_conflict');
});
test('quiet is session-local, consumes receipts without replay and is not persisted',()=>{
  const f=ready();f.popup.notify(receipt());f.quietButton.click();a.equal(f.card.hidden,true);
  const second=receipt({receiptId:'second',requestId:'second'});a.equal(f.popup.notify(second).status,'suppressed');
  f.popup.setContext(context({language:'en'}));a.equal(f.popup.notify(receipt({receiptId:'third',requestId:'third'})).status,'suppressed');
  f.popup.setQuiet(false);a.equal(f.popup.notify(second).status,'duplicate');a.equal(f.card.hidden,true);
  f.popup.setQuiet(true);f.popup.setContext(context({session:'new-session'}));
  a.equal(f.popup.notify(receipt({session:'new-session'})).status,'shown');
  a.equal(f.popup.setQuiet('true').status,'rejected');
});
test('context changes hide popup, late completion denied, immutable input snapshots',()=>{
  const f=ready(),c=context(),r=receipt(),before=JSON.stringify([c,r]);f.popup.setContext(c);f.popup.notify(r);
  a.equal(JSON.stringify([c,r]),before);c.actor='mutated';r.action='meal_logged';
  a.equal(f.popup.notify(receipt()).status,'duplicate');
  f.popup.setContext(context({source:'b'.repeat(64),version:4}));a.equal(f.card.hidden,true);a.equal(f.popup.notify(receipt()).reason,'context_mismatch');
});
test('language refresh relabels current popup without granting another notification',()=>{
  const f=ready();f.popup.notify(receipt());f.popup.setContext(context({language:'de'}));
  a.equal(f.message.textContent,'Check-in gespeichert.');a.equal(f.popup.notify(receipt()).status,'duplicate');
});
test('capacity fails closed without eviction that could replay old receipts',()=>{
  const f=ready();f.popup.setQuiet(true);
  for(let i=0;i<1024;i++)a.equal(f.popup.notify(receipt({receiptId:'r-'+i,requestId:'q-'+i})).status,'suppressed');
  a.equal(f.popup.notify(receipt({receiptId:'overflow',requestId:'overflow'})).reason,'dedupe_capacity');
  a.equal(f.popup.notify(receipt({receiptId:'r-0',requestId:'q-0'})).status,'duplicate');
});
test('destroy removes only own nodes/listeners; later calls cannot show anything',()=>{
  const document={createElement(tag){return new Element(this,tag);}};document.body=new Element(document,'body');
  const sibling=new Element(document,'span');document.body.appendChild(sibling);
  const popup=API.create({document,container:document.body}),region=document.body.children[1],button=region.children[1].children[2].children[0];
  popup.setContext(context());popup.notify(receipt());popup.destroy();popup.destroy();
  a.deepEqual(document.body.children,[sibling]);a.equal(button.listeners.click,undefined);a.equal(popup.notify(receipt()).reason,'destroyed');a.equal(popup.setContext(context()).reason,'destroyed');
});
test('theme/mobile/reduced-motion CSS contract and no timed/sound/network dependencies',()=>{
  const css=fs.readFileSync(path.join(__dirname,'reward_feedback.css'),'utf8');
  for(const pattern of [/prefers-reduced-motion:\s*reduce/,/animation:\s*none/,/var\(--surface/,/var\(--fg/,/min-height:\s*44px/,/safe-area-inset-bottom/,/\[hidden\]/,/forced-colors/])a.match(css,pattern);
  const js=fs.readFileSync(path.join(__dirname,'reward_feedback.js'),'utf8');a.doesNotMatch(js,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|setTimeout|Audio|confetti)\s*[.(]/);
});
test('invalid document and foreign host denied',()=>{
  a.throws(()=>API.create(),/feedback_document/);const f=fixture();a.throws(()=>API.create({document:f.document,container:{appendChild(){},ownerDocument:{}}}),/feedback_container/);
});
for(const [language,title,label]of [['nl','Goed gedaan','Actie bevestigd'],['en','Well done','Action confirmed'],['de','Gut gemacht','Aktion bestätigt']])test(language+' positive heading and labelled checkmark only accompany confirmed feedback',()=>{
  const f=fixture();f.popup.setContext(context({language}));a.equal(f.card.hidden,true);
  f.popup.notify(receipt({outcome:'unknown'}));a.equal(f.card.hidden,true);a.equal(f.live.textContent,'');
  f.popup.notify(receipt());a.equal(f.title.textContent,title);a.equal(f.icon.textContent,'✓');a.equal(f.icon.getAttribute('role'),'img');a.equal(f.icon.getAttribute('aria-label'),label);
  a.equal(f.live.textContent,title+'. '+f.message.textContent);
  f.quietButton.click();a.equal(f.card.hidden,true);a.equal(f.live.textContent,'');
});
const badgeReceipt=(patch={})=>{const {action,...rest}=receipt();return {...rest,badgeId:'workouts:1',...patch};};
test('badge display IDs exactly match all eleven accepted ledger positions',()=>{
  const ledger=require('./rewards_ledger.cjs');a.deepEqual(API.BADGES,ledger.view(ledger.initial({actor:'synthetic-member',zone:null}),Date.UTC(2026,11,8)).badges.map(b=>b.id));a.equal(API.BADGES.length,11);
});
for(const [language,heading,example]of [['nl','Nieuwe badge!','1 afgeronde training'],['en','New badge!','1 completed workout'],['de','Neues Abzeichen!','1 abgeschlossenes Training']])test(language+' fixed badge titles, accessible announcement and stable selectors',()=>{
  const f=fixture();f.popup.setContext(context({language}));
  for(const [i,badgeId]of API.BADGES.entries()){
    a.equal(f.popup.notifyBadge(badgeReceipt({badgeId,receiptId:'b'+i,requestId:'q'+i})).status,'shown');
    a.equal(f.title.textContent,heading);a.equal(f.card.getAttribute('data-reward-kind'),'badge');a.equal(f.card.getAttribute('data-reward-badge'),badgeId);
    a.equal(f.live.textContent,heading+' '+f.message.textContent);a.ok(f.message.textContent.startsWith(badgeId.split(':')[1]+' '));
    if(badgeId==='workouts:1')a.equal(f.message.textContent,example);
  }
});
test('badge rejects arbitrary IDs/labels, mixed action schema and unconfirmed or foreign evidence',()=>{
  const f=ready();
  for(const patch of [{badgeId:'workouts:2'},{badgeId:'streak:7'},{badgeId:'meals:100'},{badgeId:null},{badgeId:'<b>award</b>'},{action:'applied'},{label:'EXTRA'},{outcome:'unknown'},{readback:'failed'},{actor:'foreign'},{workspace:'foreign'},{session:'foreign'},{epoch:1},{source:'b'.repeat(64)},{version:2}]){
    a.equal(f.popup.notifyBadge(badgeReceipt(patch)).status,'rejected');a.equal(f.card.hidden,true);a.equal(f.live.textContent,'');
  }
});
test('badge and action share dedupe: only one notification per original request',()=>{
  const f=ready();a.equal(f.popup.notifyBadge(badgeReceipt()).status,'shown');a.equal(f.popup.notifyBadge(badgeReceipt()).status,'duplicate');
  a.equal(f.popup.notify(receipt()).reason,'receipt_conflict');a.equal(f.popup.notifyBadge(badgeReceipt({badgeId:'checkins:1'})).reason,'receipt_conflict');
  const g=ready();g.popup.notify(receipt());a.equal(g.popup.notifyBadge(badgeReceipt()).reason,'receipt_conflict');
});
test('badge selectors clear on normal action, dismiss, quiet and context loss',()=>{
  const f=ready();f.popup.notifyBadge(badgeReceipt());f.popup.notify(receipt({receiptId:'normal',requestId:'normal'}));
  a.equal(f.card.getAttribute('data-reward-kind'),null);a.equal(f.card.getAttribute('data-reward-badge'),null);
  for(const [i,clear]of [()=>f.popup.dismiss(),()=>f.popup.setQuiet(true),()=>f.popup.clear()].entries()){
    f.popup.setContext(context());f.popup.setQuiet(false);f.popup.notifyBadge(badgeReceipt({receiptId:'b'+i,requestId:'b'+i}));clear();
    a.equal(f.card.getAttribute('data-reward-kind'),null);a.equal(f.card.getAttribute('data-reward-badge'),null);a.equal(f.card.hidden,true);
  }
});
test('quiet consumes badge receipt without delayed award popup; language change keeps fixed badge identity',()=>{
  const f=ready();f.popup.setQuiet(true);a.equal(f.popup.notifyBadge(badgeReceipt()).status,'suppressed');f.popup.setQuiet(false);
  a.equal(f.popup.notifyBadge(badgeReceipt()).status,'duplicate');a.equal(f.card.hidden,true);
  f.popup.notifyBadge(badgeReceipt({receiptId:'new',requestId:'new'}));f.popup.setContext(context({language:'de'}));
  a.equal(f.title.textContent,'Neues Abzeichen!');a.equal(f.card.getAttribute('data-reward-badge'),'workouts:1');
  a.equal(f.document.activeElement.name,'existing-input');
});
