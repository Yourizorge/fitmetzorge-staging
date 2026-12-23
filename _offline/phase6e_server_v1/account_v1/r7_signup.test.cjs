'use strict';
// R7 (juridische check 2026-12-23, punt 6 en 17): Account maken asks two required boxes, both off: "Ik ben 18 jaar of ouder"
// and the terms + privacy statement (links to the real PDFs on www.fitmetzorge.com). The server refuses without them
// (hosted_backend.py consent_required, test_hosted_backend.py). Here: the page sends them and explains the refusal.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
test('two required boxes, off by default, sent as true to /api/signup',()=>{
 assert.match(src,/check\('adult'/);assert.match(src,/check\('terms'/);
 assert.match(src,/type:'checkbox',required:true/);assert.doesNotMatch(src,/type:'checkbox'[^}]*checked:true/);
 assert.match(src,/adult:f\.querySelector\('input\[name="adult"\]'\)\.checked===true/);
 assert.match(src,/terms:f\.querySelector\('input\[name="terms"\]'\)\.checked===true/);
});
test('links to the real terms and privacy PDFs (new tab), and a clear sentence for consent_required (nl/en/de)',()=>{
 for(const u of ['https://www.fitmetzorge.com/documenten/Algemene_voorwaarden_FitMetZorge_v1.1.pdf','https://www.fitmetzorge.com/documenten/Privacyverklaring_FitMetZorge_v1.1.pdf'])
  assert.ok(src.includes(u),u);
 // The website gets v1.1 from branch claude/r7-juridisch; check it there when present (main still has v1.0 until Youri fills in his details).
 const site=path.join(__dirname,'..','..','..','..','..','website-r7-juridisch','documenten');
 if(fs.existsSync(site))for(const f of ['Algemene_voorwaarden_FitMetZorge_v1.1.pdf','Privacyverklaring_FitMetZorge_v1.1.pdf'])assert.ok(fs.existsSync(path.join(site,f)),f+' exists on the website');
 assert.match(src,/target:'_blank',rel:'noopener'/);
 assert.match(src,/code==='consent_required'\?t\('consentRequired'\)/);
 for(const s of ['Ik ben 18 jaar of ouder','I am 18 or older','Ich bin mindestens 18 Jahre alt','algemene voorwaarden','privacyverklaring','Datenschutzerklärung'])assert.ok(src.includes(s),s);
});
