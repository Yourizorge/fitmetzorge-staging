'use strict';
// Bronnen: waar het advies in de app op rust (App Review 1.4.1, 2026-12-26). Elke bron is nagekeken (titel, jaar, link).
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberBronnen=api;})(globalThis,()=>{
 const doi=x=>'https://doi.org/'+x;
 const GROEPEN=Object.freeze([
  {titel:['Bewegen, cardio en stappen','Exercise, cardio and steps','Bewegung, Cardio und Schritte'],items:[
   ['Gezondheidsraad, Beweegrichtlijnen 2017','https://www.gezondheidsraad.nl/documenten/adviezen/2017/08/22/beweegrichtlijnen-2017'],
   ['WHO, Guidelines on physical activity and sedentary behaviour (2020)','https://www.who.int/publications/i/item/9789240015128'],
   ['Paluch e.a., Daily steps and all-cause mortality, The Lancet Public Health (2022)',doi('10.1016/S2468-2667(21)00302-9')]]},
  {titel:['Krachttraining, zwaarte en lichte week','Strength training, effort and light week','Krafttraining, Anstrengung und leichte Woche'],items:[
   ['American College of Sports Medicine, Progression Models in Resistance Training for Healthy Adults (2009)',doi('10.1249/MSS.0b013e3181915670')],
   ['Schoenfeld e.a., Weekly resistance training volume and muscle mass, Journal of Sports Sciences',doi('10.1080/02640414.2016.1210197')],
   ['Zourdos e.a., Rating of Perceived Exertion Scale Measuring Repetitions in Reserve (2016)',doi('10.1519/JSC.0000000000001049')],
   ['Bell e.a., Integrating Deloading into Training Programmes, Sports Medicine - Open (2023)',doi('10.1186/s40798-023-00633-0')]]},
  {titel:['Voeding, eiwit en calorieën','Nutrition, protein and calories','Ernährung, Eiweiß und Kalorien'],items:[
   ['Voedingscentrum, Schijf van Vijf','https://www.voedingscentrum.nl/nl/gezond-eten-met-de-schijf-van-vijf.aspx'],
   ['Morton e.a., Protein supplementation and resistance training, British Journal of Sports Medicine',doi('10.1136/bjsports-2017-097608')],
   ['Jäger e.a., ISSN Position Stand: protein and exercise (2017)',doi('10.1186/s12970-017-0177-8')],
   ['Kreider e.a., ISSN Position Stand: creatine (2017)',doi('10.1186/s12970-017-0173-z')],
   ['Mifflin e.a., A new predictive equation for resting energy expenditure (1990)',doi('10.1093/ajcn/51.2.241')]]},
  {titel:['Slaap en herstel','Sleep and recovery','Schlaf und Erholung'],items:[
   ['Watson e.a., Recommended Amount of Sleep for a Healthy Adult, SLEEP (2015)',doi('10.5665/sleep.4716')]]},
  {titel:['Producten en streepjescodes','Products and barcodes','Produkte und Barcodes'],items:[
   ['Open Food Facts contributors, productgegevens (licentie ODbL)','https://nl.openfoodfacts.org/'],
   ['Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS) 4.0: basisproducten, namen vertaald (licentie CC BY 4.0)','https://doi.org/10.25826/Data20251217-134202-0'],
   ['Creative Commons BY 4.0','https://creativecommons.org/licenses/by/4.0/'],
   ['Open Database License (ODbL) 1.0','https://opendatacommons.org/licenses/odbl/1-0/'],
   ['Onze bewerkte productlijst opvragen (mag je onder dezelfde licentie gebruiken)','https://fitmetzorge.com/']]}]);
 const T={title:['Bronnen','Sources','Quellen'],sub:['Waar de adviezen op gebaseerd zijn','What the advice is based on','Worauf die Ratschläge beruhen'],
  lead:['De uitleg, schema’s en adviezen in de app zijn gebaseerd op deze richtlijnen en onderzoeken, samen met de ervaring van Youri als personal trainer.','The explanations, plans and advice in the app are based on these guidelines and studies, together with Youri’s experience as a personal trainer.','Die Erklärungen, Pläne und Ratschläge in der App beruhen auf diesen Leitlinien und Studien, zusammen mit Youris Erfahrung als Personal Trainer.'],
  arts:['De app geeft geen medisch advies en stelt geen diagnose. Heb je klachten, een aandoening of gebruik je medicijnen, overleg dan eerst met je huisarts.','The app does not give medical advice or a diagnosis. If you have complaints, a condition or take medication, talk to your doctor first.','Die App gibt keinen medizinischen Rat und stellt keine Diagnose. Bei Beschwerden, einer Erkrankung oder Medikamenten sprich zuerst mit deinem Arzt.'],
  see:['Bekijk de bronnen','See the sources','Quellen ansehen']};
 const link=c=>c.h('a',{class:'link',href:c.K.href('bronnen')},T.see[c.lang]);
 function row(c){const {h}=c;return h('a',{class:'r',href:c.K.href('bronnen')},h('span','ico',c.icon('info')),h('span','t',h('b',null,T.title[c.lang]),h('span',null,T.sub[c.lang])),c.icon('pijl','chev'));}
 function screen(c,{kop}){
  const {h}=c,l=c.lang;
  return [kop(c,{title:T.title[l],back:c.K.href('profiel')}),h('div','wrap',h('section','kaart',h('p',null,T.lead[l]),h('p',{class:'oef-let',role:'note'},T.arts[l])),
   ...GROEPEN.map(g=>h('section','kaart',h('h2',{class:'vraag',style:'margin:0 0 6px'},g.titel[l]),h('ul','bronnen',...g.items.map(([naam,url])=>h('li',null,h('a',{href:url,target:'_blank',rel:'noopener'},naam)))))))];
 }
 return Object.freeze({GROEPEN,T,link,row,screen});
});
