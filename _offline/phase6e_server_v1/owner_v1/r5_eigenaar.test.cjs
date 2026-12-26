'use strict';
// Testronde 4 (eigenaar): agenda first load 503, contrast in the agenda strip and dark theme, App-leden width.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const U=require('./ui.js');
const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');

test('a read that answers 503 (transport "unavailable") is asked once more, then succeeds',async()=>{
 let n=0;const waits=[];
 const request=async()=>{n++;if(n===1)throw Error('unavailable');return {ok:true,rows:[]};};
 const r=await U.ask(request,'agenda_list',{from:'2026-12-21',to:'2026-12-27'},ms=>{waits.push(ms);return Promise.resolve();});
 assert.deepEqual(r,{ok:true,rows:[]});assert.equal(n,2);assert.equal(waits.length,1);
});
test('a read is retried at most once',async()=>{
 let n=0;const request=async()=>{n++;throw Error('unavailable');};
 await assert.rejects(U.ask(request,'agenda_types',{},()=>Promise.resolve()),/unavailable/);assert.equal(n,2);
});
test('a write is never retried automatically',async()=>{
 for(const op of ['agenda_create','agenda_cancel','agenda_attendance','geld_invoice_send','owner_revoke','owner_grant']){
  let n=0;const request=async()=>{n++;throw Error('unavailable');};
  await assert.rejects(U.ask(request,op,{},()=>Promise.resolve()),/unavailable/);assert.equal(n,1,op);
 }
});
test('an answer from the app (ok:false with a code) is not retried',async()=>{
 let n=0;const request=async()=>{n++;return {ok:false,code:'store_conflict'};};
 await assert.rejects(U.ask(request,'agenda_list',{},()=>Promise.resolve()),e=>e.code==='store_conflict');assert.equal(n,1);
});
test('the read list only holds reads',()=>{
 for(const op of U.READS)assert.match(op,/_(read|list|types|people|overview|mode|lijst|members|afhakers|waiting|plans|thread|codes|meldingen)$/,op);
 for(const op of ['agenda_list','agenda_types','agenda_people'])assert.ok(U.READS.has(op),op);
});

// --- contrast (WCAG AA 4.5:1) ---
const hex=h=>{h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));};
const lum=c=>{const [r,g,b]=hex(c).map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;});return 0.2126*r+0.7152*g+0.0722*b;};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+0.05)/(y+0.05);};
// Variables per theme from ui.css (light = .ow-shell, dark = the dark block).
function vars(selector){
 const out={};const re=new RegExp('(?:^|\\n)'+selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*\\{([^}]*)\\}','g');let m;
 while((m=re.exec(css)))for(const d of m[1].matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})/g))out[d[1]]=d[2];
 return out;}

const light=vars('.ow-shell'),dark={...light,...vars('body[data-theme=dark] .ow-shell')};
test('agenda: the selected day (also when it is today) shows its weekday name, light and dark',()=>{
 assert.match(css,/\.ow-shell \.ag-sday\[aria-current=date\] \.ag-wd\{color:var\(--ow-mist\)\}/);
 // light: mist on fjord; the old today-rule (accent) was the same colour as the background (1:1)
 assert.equal(light['ow-mist'],'#C9DAE1');assert.equal(light['ow-fjord'],'#30566A');
 assert.ok(ratio(light['ow-mist'],light['ow-fjord'])>=4.5);
 assert.ok(ratio('#C9DAE1','#23414F')>=4.5); // dark rule: #C9DAE1 on #23414F
 // the selected rule must win from .ag-sday.ag-now .ag-wd (0,3,0): ours is (0,4,0)
});
test('dark: soft surfaces and hovers use the dark --ow-zacht, not the light --ow-snow',()=>{
 for(const sel of ['.ow-settings-row:hover','.ow-settings-row:focus-visible','.yi-proposal','.bc-item:hover','.bc-bel.lid','.lw-concept','.vz-verzoek','.vz-sure'])
  assert.ok(new RegExp('body\\[data-theme=dark\\] \\.ow-shell :is\\([^)]*'+sel.replace(/[.:()]/g,c=>'\\'+c)).test(css),sel);
 assert.equal(dark['ow-zacht'],'#22343C');
 for(const fg of ['ow-ink','ow-muted','ow-head','ow-accent'])assert.ok(ratio(dark[fg],dark['ow-zacht'])>=4.5,fg);
 assert.ok(ratio(dark['ow-ink'],'#F7F8F6')<2,'the old hover was unreadable');
});
test('dark: focus rings in the light accent (>= 3:1 on page and card)',()=>{
 assert.match(css,/body\[data-theme=dark\] \.ow-shell :is\(a,button,input,select,textarea,summary,\.bc-item,h2\):focus-visible\{outline:3px solid var\(--ow-accent\)/);
 for(const b of ['ow-bg','ow-card','ow-zacht'])assert.ok(ratio(dark['ow-accent'],dark[b])>=3,b);
});
test('dark: Berichten selected thread and Geld open tab keep 4.5:1',()=>{
 assert.ok(ratio('#C9DAE1','#2F5466')>=4.5);assert.match(css,/\.bc-item\.aan :is\(\.bc-tijd,\.bc-laatste\)\{color:#C9DAE1\}/);
 assert.ok(ratio('#FFFFFF','#3E6E84')>=4.5);assert.match(css,/body\[data-theme=dark\] \.ow-shell \.fmz-geld \.fg-tabon\{background:#3E6E84;border-color:#3E6E84;color:#fff\}/);
});
test('App-leden on a computer: the table is the page width minus its 40px margins, Sinds steps aside below 1280px',()=>{
 assert.match(css,/\.ow-page>:not\(\.ow-head\)\{margin-left:40px;margin-right:40px/);
 assert.match(css,/@media \(min-width:768px\)\{\n \.ow-page>\.ow-table\.ow-wide\{width:calc\(100% - 80px\)\}/);
 assert.match(css,/@media \(min-width:768px\) and \(max-width:1279px\)\{\n \.ow-table\.ow-wide :is\(th,td\):nth-child\(3\)\{display:none\}/);
 assert.equal(U.T.ledenCols[2],'Sinds');
});
