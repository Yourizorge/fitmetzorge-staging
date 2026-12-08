'use strict';
// Metadata-only synthetic request planning. No account export/deletion route,
// credentials, filesystem, network, grants or legal/retention policy.
const {createHash}=require('node:crypto');
const CATEGORIES=Object.freeze(['training','nutrition','recovery','plans','preferences']);
const fail=code=>{throw new Error(code);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).sort().join('|')===[...keys].sort().join('|');
const id=v=>typeof v==='string'&&/^synthetic-[a-z0-9-]{1,60}$/.test(v);
const number=v=>Number.isSafeInteger(v)&&v>=0;
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const canonical=v=>JSON.stringify(v===null||typeof v!=='object'?v:Array.isArray(v)?
  v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])));
const hash=v=>createHash('sha256').update(canonical(v)).digest('hex');
function checked(inventory,authority,now){
  if(!number(now))fail('clock');
  if(!exact(authority,['synthetic_only','actor','subject','revision','session_expires','can_export'])||
    authority.synthetic_only!==true||!id(authority.actor)||authority.actor!==authority.subject||
    !number(authority.revision)||authority.revision<1||!number(authority.session_expires)||
    typeof authority.can_export!=='boolean')fail('authority');
  if(authority.session_expires<=now||!authority.can_export)fail('access_unavailable');
  if(!exact(inventory,['synthetic_only','subject','revision','generated_at','expires_at','resources'])||
    inventory.synthetic_only!==true||inventory.subject!==authority.subject||!number(inventory.revision)||
    inventory.revision<1||!number(inventory.generated_at)||!number(inventory.expires_at)||
    inventory.generated_at>now||inventory.expires_at<=now||inventory.generated_at>=inventory.expires_at||
    !Array.isArray(inventory.resources)||inventory.resources.length>100)fail('inventory');
  const seen=new Set();
  for(const row of inventory.resources){
    if(!exact(row,['id','subject','category','revision','count','snapshot_sha256'])||
      !id(row.id)||seen.has(row.id)||row.subject!==authority.subject||!CATEGORIES.includes(row.category)||
      !number(row.revision)||row.revision<1||!number(row.count)||!digest(row.snapshot_sha256))fail('resource');
    seen.add(row.id);
  }
  return {inventory_sha256:hash(inventory),authority_sha256:hash(authority)};
}
function planExport(inventory,authority,selection,now){
  const binding=checked(inventory,authority,now);
  if(!Array.isArray(selection)||selection.length===0||selection.length>CATEGORIES.length||
    new Set(selection).size!==selection.length||selection.some(v=>!CATEGORIES.includes(v)))fail('selection');
  const categories=[...selection].sort();
  const resources=inventory.resources.filter(r=>categories.includes(r.category)).map(r=>({
    id:r.id,category:r.category,revision:r.revision,count:r.count,snapshot_sha256:r.snapshot_sha256
  })).sort((a,b)=>a.id.localeCompare(b.id,'en'));
  const missing=categories.filter(c=>!resources.some(r=>r.category===c));
  return {format:'synthetic-own-data-plan-v1',status:missing.length?'sources_missing':'preview_only',
    synthetic_only:true,execution_allowed:false,download_available:false,subject:authority.subject,
    evaluated_at:now,binding,categories,resources,missing,
    deletion:{execution_allowed:false,status:'policy_and_reauthentication_required',
      unresolved:['retention_by_purpose','legal_exceptions','reauthentication','session_revocation',
        'storage_and_database_scope','idempotent_delete_and_verification']}};
}
function revalidate(plan,inventory,authority,now){
  if(!plan||plan.format!=='synthetic-own-data-plan-v1'||!Array.isArray(plan.categories))fail('plan');
  // Rebuild every output field; a caller-supplied digest or success flag is not proof.
  const original=planExport(inventory,authority,plan.categories,plan.evaluated_at);
  if(canonical(original)!==canonical(plan))fail('changed_plan_or_source');
  checked(inventory,authority,now);
  if(now<plan.evaluated_at)fail('clock');
  return {status:plan.missing.length?'sources_missing':'preview_current',execution_allowed:false,download_available:false};
}
const COPY={
  nl:{preview_only:'Controleer welke eigen gegevens je wilt exporteren.',sources_missing:'Een gekozen gegevensbron ontbreekt. Dit overzicht is niet volledig.',preview_current:'De gekozen bronnen en versies zijn nog gelijk.',deletion:'Accountverwijdering is nog niet beschikbaar: bewaarbeleid en de veilige verwijderroute ontbreken.',simulation:'Synthetische voorbereiding: er wordt niets geëxporteerd of verwijderd.'},
  en:{preview_only:'Review which of your own data you want to export.',sources_missing:'A selected data source is missing. This overview is incomplete.',preview_current:'The selected sources and versions are unchanged.',deletion:'Account deletion is not available yet: retention policy and a safe deletion flow are missing.',simulation:'Synthetic preparation: nothing is exported or deleted.'},
  de:{preview_only:'Prüfe, welche deiner eigenen Daten du exportieren möchtest.',sources_missing:'Eine gewählte Datenquelle fehlt. Diese Übersicht ist unvollständig.',preview_current:'Die gewählten Quellen und Versionen sind unverändert.',deletion:'Die Kontolöschung ist noch nicht verfügbar: Aufbewahrungsregeln und ein sicherer Löschablauf fehlen.',simulation:'Synthetische Vorbereitung: Es werden keine Daten exportiert oder gelöscht.'}
};
function text(status,language){if(!Object.hasOwn(COPY,language)||!Object.hasOwn(COPY[language],status))fail('copy');return COPY[language][status];}
module.exports={planExport,revalidate,text};
