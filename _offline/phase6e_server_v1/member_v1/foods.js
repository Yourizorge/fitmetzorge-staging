'use strict';
// member_v1 food list: common basic foods with typical values per 100 g
// (kcal, protein, carbs, fat in grams). Guide values for logging, not a
// brand database; members add packaged products themselves via the barcode.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZFoods=api;})(globalThis,()=>{
 const f=(name,kcal,protein,carbs,fat,group)=>Object.freeze({name,kcal,protein,carbs,fat,group});
 return Object.freeze([
  // granen en brood
  f('Havermout',370,13.5,59,7,'graan'),f('Volkorenbrood',240,10,40,3,'graan'),f('Witbrood',260,8.5,48,3,'graan'),
  f('Rijst wit, gekookt',130,2.7,28,0.3,'graan'),f('Rijst zilvervlies, gekookt',120,2.6,25,0.9,'graan'),
  f('Pasta, gekookt',150,5.5,30,0.9,'graan'),f('Volkoren pasta, gekookt',140,5.8,26,1.1,'graan'),
  f('Couscous, gekookt',115,3.8,23,0.2,'graan'),f('Quinoa, gekookt',120,4.4,21,1.9,'graan'),
  f('Aardappelen, gekookt',80,1.9,17,0.1,'graan'),f('Zoete aardappel, gekookt',90,1.6,20,0.1,'graan'),
  f('Rijstwafel',390,8,82,2.8,'graan'),f('Muesli',370,9.5,64,6.5,'graan'),
  // vlees, vis, ei
  f('Kipfilet, gebakken',150,31,0,2.5,'eiwit'),f('Kalkoenfilet',110,24,0,1.5,'eiwit'),f('Rundergehakt mager, gebakken',200,26,0,10.5,'eiwit'),
  f('Biefstuk, gebakken',160,28,0,5,'eiwit'),f('Zalm',200,20,0,13,'eiwit'),f('Tonijn in water',110,25,0,1,'eiwit'),
  f('Kabeljauw',80,18,0,0.7,'eiwit'),f('Garnalen',90,19,0,1.3,'eiwit'),f('Ei, gekookt',140,12.5,0.7,10,'eiwit'),
  f('Tofu',120,13,1.5,7,'eiwit'),f('Kipfilet beleg',100,21,1,1.5,'eiwit'),
  // zuivel
  f('Magere kwark',60,10,3.8,0.2,'zuivel'),f('Griekse yoghurt 0%',55,10,3.6,0.2,'zuivel'),f('Griekse yoghurt vol',120,5,3.8,10,'zuivel'),
  f('Halfvolle melk',46,3.5,4.7,1.5,'zuivel'),f('Magere yoghurt',35,4.3,4,0.1,'zuivel'),f('Kaas 30+',290,32,0,17,'zuivel'),
  f('Kaas 48+',360,25,0,29,'zuivel'),f('Cottage cheese',95,12,3,4,'zuivel'),f('Skyr',60,11,4,0.2,'zuivel'),
  // groente en fruit
  f('Broccoli',35,2.8,4,0.4,'groente'),f('Sperziebonen',30,1.8,4.5,0.2,'groente'),f('Spinazie',25,2.9,1.4,0.4,'groente'),
  f('Paprika',30,1,5,0.3,'groente'),f('Tomaat',20,0.9,3,0.2,'groente'),f('Komkommer',12,0.6,1.9,0.1,'groente'),
  f('Wortel',35,0.8,7,0.2,'groente'),f('Banaan',90,1.1,20,0.3,'fruit'),f('Appel',55,0.3,12,0.2,'fruit'),
  f('Blauwe bessen',57,0.7,12,0.3,'fruit'),f('Aardbeien',35,0.7,6,0.3,'fruit'),f('Sinaasappel',45,0.9,9,0.1,'fruit'),
  f('Kiwi',60,1.1,11,0.5,'fruit'),
  // peulvruchten, noten, vetten
  f('Kidneybonen',100,7.5,13,0.5,'peulvrucht'),f('Kikkererwten',120,7,16,2.4,'peulvrucht'),f('Linzen, gekookt',115,9,16,0.4,'peulvrucht'),
  f('Pindakaas',620,25,12,50,'vet'),f('Amandelen',610,21,7,53,'vet'),f('Walnoten',680,15,7,65,'vet'),
  f('Olijfolie',900,0,0,100,'vet'),f('Avocado',190,1.9,2,19,'vet'),f('Roomboter',740,0.6,0.6,82,'vet'),
  // overig
  f('Wheyshake (poeder)',380,75,8,5,'overig'),f('Pure chocolade',550,7,45,36,'overig'),f('Honing',320,0.4,79,0,'overig'),
  f('Hummus',300,8,13,24,'overig'),f('Jam',240,0.4,59,0.1,'overig')
 ]);
});
