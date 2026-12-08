'use strict';
// Read-only synthetic projection of the accepted Phase5 dashboard's active rows.
// No network, state, clock, entitlement inference, BMI, trend or target calculation.
const {createHash}=require('node:crypto');
const CONTRACT='20260901-phase5-unit-switch1',ID='phase5-body-progress-v1';
// Exact existing assets/phase5-progress.js constants; independent tests bind them.
const KG_TO_LB=2.2046226218,CM_TO_IN=1/2.54;
const MEASURE_FIELDS=Object.freeze(['waist_cm','chest_cm','hips_cm','upper_arm_left_cm','upper_arm_right_cm','thigh_left_cm','thigh_right_cm']);
// Existing schema constraints, not new medical limits or recommendations.
const RANGES={weight_kg:[25,400],waist_cm:[30,250],chest_cm:[40,250],hips_cm:[40,250],
  upper_arm_left_cm:[10,120],upper_arm_right_cm:[10,120],thigh_left_cm:[20,150],thigh_right_cm:[20,150]};
const LABELS={
  ok:['Beschikbaar','Available','Verfügbar'],empty:['Geen metingen in dit bronvenster','No measurements in this source window','Keine Messungen in diesem Quellzeitraum'],
  history_locked:['Dit historie-venster is niet beschikbaar','This history window is unavailable','Dieser Verlaufszeitraum ist nicht verfügbar'],
  source_missing:['Meetbron ontbreekt','Measurement source missing','Messquelle fehlt'],
  source_invalid:['Meetbron is onvolledig of ongeldig','Measurement source is incomplete or invalid','Messquelle ist unvollständig oder ungültig'],
  scope:['Alleen de synthetische eigen meetbron','Own synthetic measurement source only','Nur eigene synthetische Messquelle'],
  actor:['Account of werkruimte wijkt af','Account or workspace mismatch','Konto oder Arbeitsbereich stimmt nicht überein'],
  stale:['Sessie of bronversie gewijzigd','Session or source version changed','Sitzung oder Quellversion geändert'],
  consent:['Toestemming ontbreekt of is ingetrokken','Consent missing or withdrawn','Einwilligung fehlt oder wurde widerrufen'],
  units:['Eenheid ontbreekt of wijkt af','Unit missing or mismatched','Einheit fehlt oder stimmt nicht überein'],
  time:['Datum, tijdzone of brontijd wijkt af','Date, time zone or source time mismatch','Datum, Zeitzone oder Quellzeit stimmt nicht überein'],
  conflict:['Conflicterende meetrijen','Conflicting measurement rows','Widersprüchliche Messzeilen'],
  window:['Meting valt buiten het bronvenster','Measurement is outside the source window','Messung liegt außerhalb des Quellzeitraums'],
  capacity:['Meetbron overschrijdt de adaptergrens','Measurement source exceeds adapter capacity','Messquelle überschreitet die Adaptergrenze'],
  payload:['Ongeldige leesaanvraag','Invalid read request','Ungültige Leseanfrage']
};
const fail=reason=>{throw Error(reason);};
const string=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const positive=x=>integer(x)&&x>0;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function canonical(x,depth=0){
  if(depth>32)fail('source_invalid');
  if(x===null||typeof x==='string'||typeof x==='boolean')return JSON.stringify(x);
  if(typeof x==='number'){if(!Number.isFinite(x))fail('source_invalid');return JSON.stringify(x);}
  if(Array.isArray(x))return '['+Array.from(x,v=>canonical(v,depth+1)).join(',')+']';
  if(!x||typeof x!=='object'||Object.getPrototypeOf(x)!==Object.prototype||Reflect.ownKeys(x).length!==Object.keys(x).length)fail('source_invalid');
  return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k],depth+1)).join(',')+'}';
}
function sourceHash(source){return createHash('sha256').update(canonical(source)).digest('hex');}
function day(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail('time');
  const [y,m,d]=value.split('-').map(Number);
  const max=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
  if(y<1||m<1||m>12||d<1||d>max)fail('time');
  return Date.parse(value+'T00:00:00Z')/86400000;
}
function time(value){
  if(typeof value!=='string')fail('time');
  const m=value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/);
  if(!m||Number(m[2])>23||Number(m[3])>59||Number(m[4])>59)fail('time');
  day(m[1]);const milliseconds=Date.parse(value);if(!Number.isSafeInteger(milliseconds))fail('time');
  // Keep PostgreSQL sub-millisecond precision for the snapshot-time comparison.
  return BigInt(milliseconds)*1000n+BigInt((m[5]||'').padEnd(6,'0').slice(3));
}
function localDay(at,zone){
  if(typeof zone!=='string'||zone.length>64||!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(zone))fail('time');
  try{
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at).map(p=>[p.type,p.value]));
    return parts.year+'-'+parts.month+'-'+parts.day;
  }catch{fail('time');}
}
function value(raw,field,nullable){
  if(nullable&&raw===null)return null;
  const [min,max]=RANGES[field];
  if(typeof raw!=='number'||!Number.isFinite(raw)||raw<min||raw>max||Number(raw.toFixed(2))!==raw)fail('source_invalid');
  return raw;
}
function cell(raw,kind,options){
  const imperial=options.unitSystem==='imperial',unit=kind==='weight'?(imperial?'lb':'kg'):(imperial?'in':'cm');
  if(raw===null)return {value:null,unit,text:null};
  const converted=imperial?raw*(kind==='weight'?KG_TO_LB:CM_TO_IN):raw;
  const formatted=new Intl.NumberFormat({nl:'nl-NL',en:'en-GB',de:'de-DE'}[options.language],{maximumFractionDigits:1,minimumFractionDigits:1}).format(converted);
  return {value:converted,unit,text:formatted+' '+unit};
}
function rows(input,kind,source,options,range){
  if(!Array.isArray(input))fail('source_missing');if(input.length>366)fail('capacity');
  const fields=kind==='weight'?['weight_kg']:MEASURE_FIELDS,ids=new Set(),dates=new Set();
  const required=['id','log_date','updated_at',...fields];
  const allowed=[...required,'notes',...(kind==='weight'?['trend_kg']:[])];
  return input.map(row=>{
    if(!row||typeof row!=='object'||!required.every(k=>Object.hasOwn(row,k))||Object.keys(row).some(k=>!allowed.includes(k)))fail('source_invalid');
    if(!uuid(row.id))fail('source_invalid');
    const id=row.id.toLowerCase(),date=day(row.log_date);
    if(ids.has(id)||dates.has(row.log_date))fail('conflict');ids.add(id);dates.add(row.log_date);
    if(date<range.start||date>range.end)fail('window');
    if(time(row.updated_at)>BigInt(source.observedAt)*1000n)fail('time');
    if(row.notes!==undefined&&row.notes!==null&&(typeof row.notes!=='string'||row.notes.length>500))fail('source_invalid');
    if(kind==='weight'&&row.trend_kg!==undefined)value(row.trend_kg,'weight_kg',true);
    const raw=Object.fromEntries(fields.map(f=>[f,value(row[f],f,kind!=='weight')]));
    if(kind!=='weight'&&Object.values(raw).every(x=>x===null))fail('source_invalid');
    return {id:row.id,log_date:row.log_date,updated_at:row.updated_at,source_version:source.version,
      raw,projected:Object.fromEntries(fields.map(f=>[f,cell(raw[f],kind,options)]))};
  }).sort((a,b)=>a.log_date<b.log_date?-1:a.log_date>b.log_date?1:0);
}
function read(source,expected,options){
  const flags={synthetic_only:true,read_only:true,active_rows_only:true,revision_history_available:false};
  const language=['nl','en','de'].includes(options?.language)?options.language:'nl';
  const result=(ok,reason,fields={})=>({...flags,ok,reason,label:LABELS[reason][['nl','en','de'].indexOf(language)],
    binding:null,source:null,unitSystem:['metric','imperial'].includes(options?.unitSystem)?options.unitSystem:null,weightRows:[],measurementRows:[],...fields});
  try{
    if(!exact(options,['unitSystem','language'])||!['nl','en','de'].includes(options.language))fail('payload');
    if(!['metric','imperial'].includes(options.unitSystem))fail('units');
    if(!exact(expected,['actor','workspace','session','viewVersion','sourceVersion','sourceHash','now','consent'])||
      ![expected.actor,expected.workspace,expected.session].every(string)||!integer(expected.viewVersion)||!positive(expected.sourceVersion)||
      typeof expected.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(expected.sourceHash)||!integer(expected.now))fail('payload');
    if(expected.consent!==true)fail('consent');
    if(source===null||source===undefined)fail('source_missing');
    if(source.synthetic_only!==true||source.role!=='member'||source.id!==ID||source.contract!==CONTRACT)fail('scope');
    if(source.actor!==expected.actor||source.workspace!==expected.workspace)fail('actor');
    if(source.consent!==true)fail('consent');
    if(source.session!==expected.session||source.viewVersion!==expected.viewVersion||source.version!==expected.sourceVersion)fail('stale');
    if(!integer(source.observedAt)||source.observedAt>expected.now)fail('time');
    if(sourceHash(source)!==expected.sourceHash)fail('stale');
    const d=source.dashboard;if(!d||typeof d!=='object')fail('source_missing');
    if(!['metric','imperial'].includes(d.unit_system))fail('units');
    if(!['full','free'].includes(d.access)||typeof d.history_locked!=='boolean')fail('source_invalid');
    const today=day(d.today),start=day(d.window_start),end=day(d.window_end);
    if(localDay(source.observedAt,d.timezone_name)!==d.today||end>today)fail('time');
    if(d.access==='free'){
      if(d.history_window_days!==30||start!==today-29)fail('window');
      if(d.history_locked?end!==start-1:end<start)fail('window');
    }else if(d.history_window_days!==null||d.history_locked||end<start||end-start+1<7||end-start+1>3650)fail('window');
    const weightRows=rows(d.weights,'weight',source,options,{start,end});
    const measurementRows=rows(d.measurements,'length',source,options,{start,end});
    const reason=d.history_locked?'history_locked':weightRows.length||measurementRows.length?'ok':'empty';
    return result(true,reason,{binding:{actor:source.actor,workspace:source.workspace,viewVersion:source.viewVersion,sourceVersion:source.version,sourceHash:expected.sourceHash},
      source:{id:source.id,version:source.version,contract:source.contract,observedAt:source.observedAt,timezone_name:d.timezone_name,today:d.today,
        window_start:d.window_start,window_end:d.window_end,access:d.access,history_window_days:d.history_window_days,history_locked:d.history_locked,unit_system:d.unit_system},
      weightRows,measurementRows});
  }catch(error){return result(false,Object.hasOwn(LABELS,error?.message)?error.message:'source_invalid');}
}
module.exports=Object.freeze({read,sourceHash,MEASURE_FIELDS});
