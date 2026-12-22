'use strict';
// Fase 12: accessibility and phone-width contract for the member app and the owner menu CSS.
// Touch targets >= 44 px, no grid blow-out at 375 px, a focus ring that is visible on light
// and fjord backgrounds (>= 3:1), and text colour pairs >= 4.5:1.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const css=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
const MEMBER=css('member_v1/ui.css'),OWNER=css('owner_v1/ui.css'),PWA=css('pwa_v1/pwa.css');

// Declarations of every rule whose selector list contains exactly `sel` (later rules win).
function decl(src,sel){
 const out={};const re=/([^{}]+)\{([^{}]*)\}/g;let m;
 while((m=re.exec(src))){
  if(!m[1].split(',').map(s=>s.trim()).includes(sel))continue;
  for(const d of m[2].split(';')){const i=d.indexOf(':');if(i>0)out[d.slice(0,i).trim()]=d.slice(i+1).trim();}
 }
 return out;
}
const px=v=>{const n=/^(\d+(?:\.\d+)?)px$/.exec(String(v||''));return n?Number(n[1]):0;};
const tall=d=>Math.max(px(d['min-height']),px(d.height));

test('member touch targets are at least 44 px',()=>{
 for(const sel of ['.lm .glazen button','.lm .tabjes button','.lm .suggesties button','.lm button.pil'])
  assert.ok(tall(decl(MEMBER,sel))>=44,sel+' '+JSON.stringify(decl(MEMBER,sel)));
 const scan=decl(MEMBER,'.lm .zoek .scan');assert.ok(px(scan.width)>=44&&px(scan.height)>=44,'scan');
 // Switch: drawn 52x32; testronde 3: the button itself is >= 44 px (a transparent border, not a pseudo element).
 const sw=decl(MEMBER,'.lm .toggle'),edge=/^(\d+)px solid transparent/.exec(sw.border||'');
 assert.ok(px(sw.width)>=44);assert.equal(sw['box-sizing'],'content-box');assert.equal(sw['background-clip'],'padding-box');
 assert.ok(edge&&px(sw.height)+2*Number(edge[1])>=44,'toggle tap area');
});

test('water glasses wrap into rows instead of shrinking below a finger',()=>{
 const g=decl(MEMBER,'.lm .glazen');
 assert.equal(g.display,'grid');assert.match(g['grid-template-columns'],/repeat\(4,\s*minmax\(44px,\s*1fr\)\)/);
});

test('two-column tiles never push past a 375 px screen',()=>{
 assert.match(decl(MEMBER,'.lm .duo')['grid-template-columns'],/repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
 assert.equal(decl(MEMBER,'.lm .tegel')['min-width'],'0');
 // A long value ("6u 00 vannacht") puts its unit on the next line on phones instead of being cut off;
 // the number itself never breaks ("6u 00" stays together).
 assert.notEqual(decl(MEMBER,'.lm .tegel .waarde')['white-space'],'normal');
 assert.match(MEMBER,/@media \(max-width:400px\)\{\.lm \.tegel \.waarde small\{display:block;margin-top:2px\}\}/);
 assert.equal(decl(MEMBER,'.lm .tegel .rijtje>div')['min-width'],'0');
});

test('owner menu controls are 44 px on phones; the screen-reader table never scrolls the page',()=>{
 assert.match(PWA,/@media \(pointer:coarse\),\(max-width:600px\)\{[^}]*\.ow-shell \.ow-main :is\(button,select,input:not\(\[type=checkbox\]\):not\(\[type=radio\]\),a\.ow-chip\)\{min-height:44px;min-width:44px\}/);
 assert.match(PWA,/\.ow-shell \.ow-main \.ag-strip button\.ag-sday\{min-width:0\}/,'agenda week strip keeps 7 days on one line');
 const sr=decl(OWNER,'table.ow-sr');assert.equal(sr.display,'block');
 const base=decl(OWNER,'.ow-sr');assert.equal(base.left,'0');assert.equal(base.top,'0');
});

// WCAG relative luminance contrast.
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};

test('focus ring is two-tone: amber outside, ink inside, so it shows on light and fjord',()=>{
 const f=decl(MEMBER,'.lm :focus-visible');
 assert.match(f.outline,/3px solid #E8A54B/);assert.match(f['box-shadow'],/#1C2E37/);
 assert.ok(ratio('#E8A54B','#30566A')>=3,'amber on fjord');
 assert.ok(ratio('#1C2E37','#F7F8F6')>=3,'ink on snow');assert.ok(ratio('#1C2E37','#FFFFFF')>=3,'ink on white');
 assert.ok(ratio('#E8A54B','#121C21')>=3,'amber on dark theme');
 // The badge used a fjord ring that vanished in dark mode.
 assert.doesNotMatch(MEMBER,/\.lm \.badge:focus-visible\{outline:2px solid var\(--fjord\)/);
});

test('member palette text pairs meet 4.5:1 (light and dark)',()=>{
 const hex=v=>v.length===4?'#'+[...v.slice(1)].map(c=>c+c).join(''):v;
 const vars=src=>Object.fromEntries([...src.matchAll(/--([a-z]+):(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3})\b/g)].map(m=>[m[1],hex(m[2])]));
 const light=vars(/\.lm\{([^}]*)\}/.exec(MEMBER)[1]),dark={...light,...vars(/body\[data-theme=dark\] \.lm\{([^}]*)\}/.exec(MEMBER)[1])};
 for(const t of [light,dark])for(const [fg,bg] of [['inkt','sneeuw'],['inkt','wit'],['grijs','sneeuw'],['grijs','wit'],['grijs','zacht'],['let','wit']])
  assert.ok(ratio(t[fg],t[bg])>=4.5,fg+' on '+bg+' '+ratio(t[fg],t[bg]).toFixed(2));
 for(const [fg,bg] of [['fjord','sneeuw'],['fjord','zacht'],['goed','wit']])assert.ok(ratio(light[fg],light[bg])>=4.5,fg+' on '+bg);
 assert.ok(ratio('#F7F8F6','#30566A')>=4.5&&ratio('#C9DAE1','#30566A')>=4.5,'header text on fjord');
 assert.ok(ratio('#F7F8F6','#23414F')>=4.5&&ratio('#F7F8F6','#2F6B4F')>=4.5,'offline bar text');
});
