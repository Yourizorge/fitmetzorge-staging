'use strict';
// member_v1: Recepten met boodschappenlijst (Youri 2026-12-22). A fixed set of simple recipes (Dutch kitchen),
// filters (goedkoop, vegan, vegetarisch, snel <= 15 min, veel eiwit >= 25 g), kcal and macros per portion added up
// from the ingredients (values per 100 g from member_v1/foods.js where the ingredient is in it, otherwise common
// NEVO-like guide values). "Toevoegen aan vandaag" logs one portion as one diary entry (member_food_add);
// "Op boodschappenlijst" adds the ingredients to the member's own shopping list (server, member document).
// Pure parts (RECIPES, nutrition, filter, logItem, shop check/apply) are used by member_v1/store.cjs and service.cjs;
// section() is the Voeding card.
(function(root,factory){const api=factory(root.FMZFoods||(typeof require==='function'?require('./foods.js'):[]));if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberRecepten=api;})(globalThis,FOODS=>{
 const food=n=>(FOODS||[]).find(f=>f.name===n)||null;
 // key: [nl,en,de], values per 100 g (or foods.js name), diet, shop group, unit, piece weight (g) when bought per piece.
 const I=(name,v,diet,group,extra={})=>{const f=typeof v==='string'?food(v):null;
  const [kcal,protein,carbs,fat]=f?[f.kcal,f.protein,f.carbs,f.fat]:v;
  return Object.freeze({name:Object.freeze(name),kcal,protein,carbs,fat,diet,group,unit:extra.unit||'g',piece:extra.piece||null,src:f?'foods':'richtwaarde'});};
 const INGR=Object.freeze({
  'havermout':I(['Havermout','Oats','Haferflocken'],'Havermout','vegan','voorraad'),
  'halfvolle-melk':I(['Halfvolle melk','Semi-skimmed milk','Fettarme Milch'],'Halfvolle melk','vega','koeling',{unit:'ml'}),
  'sojadrink':I(['Sojadrink ongezoet','Soy drink, unsweetened','Sojadrink ungesüßt'],[39,3.3,2.5,1.8],'vegan','koeling',{unit:'ml'}),
  'banaan':I(['Banaan','Banana','Banane'],'Banaan','vegan','groente',{piece:120}),
  'appel':I(['Appel','Apple','Apfel'],'Appel','vegan','groente',{piece:150}),
  'blauwe-bessen':I(['Blauwe bessen','Blueberries','Heidelbeeren'],'Blauwe bessen','vegan','groente'),
  'magere-kwark':I(['Magere kwark','Low-fat quark','Magerquark'],'Magere kwark','vega','koeling'),
  'skyr':I(['Skyr','Skyr','Skyr'],'Skyr','vega','koeling'),
  'griekse-yoghurt':I(['Griekse yoghurt 0%','Greek yoghurt 0%','Griechischer Joghurt 0 %'],'Griekse yoghurt 0%','vega','koeling'),
  'kaas':I(['Kaas 30+','Cheese 30+','Käse 30+'],'Kaas 30+','vega','koeling'),
  'ei':I(['Eieren','Eggs','Eier'],'Ei, gekookt','vega','koeling',{piece:55}),
  'volkorenbrood':I(['Volkorenbrood','Wholemeal bread','Vollkornbrot'],'Volkorenbrood','vegan','brood'),
  'volkoren-wrap':I(['Volkoren wraps','Wholemeal wraps','Vollkorn-Wraps'],[300,9,48,7],'vegan','brood',{piece:60}),
  'rijst':I(['Zilvervliesrijst (gekookt gewicht)','Brown rice (cooked weight)','Naturreis (gekocht gewogen)'],'Rijst zilvervlies, gekookt','vegan','voorraad'),
  'volkoren-pasta':I(['Volkoren pasta (gekookt gewicht)','Wholewheat pasta (cooked weight)','Vollkornnudeln (gekocht gewogen)'],'Volkoren pasta, gekookt','vegan','voorraad'),
  'couscous':I(['Couscous (gekookt gewicht)','Couscous (cooked weight)','Couscous (gekocht gewogen)'],'Couscous, gekookt','vegan','voorraad'),
  'aardappelen':I(['Aardappelen','Potatoes','Kartoffeln'],'Aardappelen, gekookt','vegan','groente'),
  'zoete-aardappel':I(['Zoete aardappel','Sweet potato','Süßkartoffel'],'Zoete aardappel, gekookt','vegan','groente'),
  'kipfilet':I(['Kipfilet','Chicken breast','Hähnchenbrust'],'Kipfilet, gebakken','vlees','koeling'),
  'rundergehakt':I(['Mager rundergehakt','Lean minced beef','Mageres Rinderhack'],'Rundergehakt mager, gebakken','vlees','koeling'),
  'zalm':I(['Zalmfilet','Salmon fillet','Lachsfilet'],'Zalm','vis','koeling'),
  'tonijn':I(['Tonijn in water (uitgelekt)','Tuna in water (drained)','Thunfisch in Wasser (abgetropft)'],'Tonijn in water','vis','voorraad'),
  'kabeljauw':I(['Kabeljauwfilet','Cod fillet','Kabeljaufilet'],'Kabeljauw','vis','koeling'),
  'tofu':I(['Tofu','Tofu','Tofu'],'Tofu','vegan','koeling'),
  'tempeh':I(['Tempeh','Tempeh','Tempeh'],[170,18,5,8],'vegan','koeling'),
  'linzen':I(['Linzen (blik, uitgelekt)','Lentils (tin, drained)','Linsen (Dose, abgetropft)'],'Linzen, gekookt','vegan','voorraad'),
  'kikkererwten':I(['Kikkererwten (blik, uitgelekt)','Chickpeas (tin, drained)','Kichererbsen (Dose, abgetropft)'],'Kikkererwten','vegan','voorraad'),
  'kidneybonen':I(['Kidneybonen (blik, uitgelekt)','Kidney beans (tin, drained)','Kidneybohnen (Dose, abgetropft)'],'Kidneybonen','vegan','voorraad'),
  'tomatenblokjes':I(['Tomatenblokjes (blik)','Chopped tomatoes (tin)','Gehackte Tomaten (Dose)'],[25,1.2,4,0.2],'vegan','voorraad'),
  'broccoli':I(['Broccoli','Broccoli','Brokkoli'],'Broccoli','vegan','groente'),
  'sperziebonen':I(['Sperziebonen','Green beans','Grüne Bohnen'],'Sperziebonen','vegan','groente'),
  'spinazie':I(['Spinazie','Spinach','Spinat'],'Spinazie','vegan','groente'),
  'paprika':I(['Paprika','Bell pepper','Paprika'],'Paprika','vegan','groente',{piece:150}),
  'tomaat':I(['Tomaten','Tomatoes','Tomaten'],'Tomaat','vegan','groente',{piece:100}),
  'komkommer':I(['Komkommer','Cucumber','Gurke'],'Komkommer','vegan','groente'),
  'wortel':I(['Winterpeen of wortels','Carrots','Karotten'],'Wortel','vegan','groente'),
  'ui':I(['Uien','Onions','Zwiebeln'],[35,1.2,7,0.1],'vegan','groente',{piece:100}),
  'champignons':I(['Champignons','Mushrooms','Champignons'],[22,3,0.5,0.3],'vegan','groente'),
  'boerenkool':I(['Boerenkool','Kale','Grünkohl'],[40,3.5,3,0.6],'vegan','groente'),
  'zuurkool':I(['Zuurkool','Sauerkraut','Sauerkraut'],[20,1.2,1.5,0.3],'vegan','koeling'),
  'bloemkool':I(['Bloemkool','Cauliflower','Blumenkohl'],[25,2,3,0.3],'vegan','groente'),
  'kokosmelk':I(['Kokosmelk light','Light coconut milk','Kokosmilch light'],[75,0.7,2,7],'vegan','voorraad',{unit:'ml'}),
  'pindakaas':I(['Pindakaas','Peanut butter','Erdnussbutter'],'Pindakaas','vegan','voorraad'),
  'walnoten':I(['Walnoten','Walnuts','Walnüsse'],'Walnoten','vegan','voorraad'),
  'olijfolie':I(['Olijfolie','Olive oil','Olivenöl'],'Olijfolie','vegan','voorraad',{unit:'ml'}),
  // ---- uitbreiding 2026-12-22 (200 recepten) ----
  // zuivel en ei
  'magere-yoghurt':I(['Magere yoghurt','Low-fat yoghurt','Magerjoghurt'],'Magere yoghurt','vega','koeling'),
  'griekse-yoghurt-vol':I(['Griekse yoghurt (vol)','Greek yoghurt (full fat)','Griechischer Joghurt (vollfett)'],'Griekse yoghurt vol','vega','koeling'),
  'cottage-cheese':I(['Cottage cheese','Cottage cheese','Hüttenkäse'],'Cottage cheese','vega','koeling'),
  'kaas-48':I(['Kaas 48+','Cheese 48+','Käse 48+'],'Kaas 48+','vega','koeling'),
  'mozzarella-light':I(['Mozzarella light','Light mozzarella','Mozzarella light'],[160,18,1,9],'vega','koeling'),
  'feta':I(['Feta','Feta','Feta'],[260,15,1,21],'vega','koeling'),
  'parmezaan':I(['Parmezaanse kaas','Parmesan','Parmesan'],[400,33,0,29],'vega','koeling'),
  'roomkaas-light':I(['Roomkaas light','Light cream cheese','Frischkäse light'],[150,8,4,11],'vega','koeling'),
  'roomboter':I(['Roomboter','Butter','Butter'],'Roomboter','vega','koeling'),
  'eiwit':I(['Eiwit (los, uit pak)','Egg whites (carton)','Eiklar (aus dem Karton)'],[50,11,0.7,0.2],'vega','koeling',{unit:'ml'}),
  'whey':I(['Wheypoeder','Whey powder','Whey-Pulver'],'Wheyshake (poeder)','vega','voorraad'),
  // vlees en vis
  'kalkoenfilet':I(['Kalkoenfilet','Turkey breast','Putenbrust'],'Kalkoenfilet','vlees','koeling'),
  'biefstuk':I(['Biefstuk','Steak','Rindersteak'],'Biefstuk, gebakken','vlees','koeling'),
  'kipfilet-beleg':I(['Kipfilet (beleg)','Sliced chicken','Hähnchenbrust (Aufschnitt)'],'Kipfilet beleg','vlees','koeling'),
  'varkenshaas':I(['Varkenshaas','Pork tenderloin','Schweinefilet'],[120,22,0,3.5],'vlees','koeling'),
  'kipdij':I(['Kippendijfilet','Chicken thigh fillet','Hähnchenschenkelfilet'],[180,25,0,9],'vlees','koeling'),
  'kipgehakt':I(['Kipgehakt','Minced chicken','Hähnchenhack'],[150,20,0,8],'vlees','koeling'),
  'ham':I(['Magere ham','Lean ham','Magerer Schinken'],[110,20,1,3],'vlees','koeling'),
  'garnalen':I(['Garnalen','Prawns','Garnelen'],'Garnalen','vis','koeling'),
  'gerookte-makreel':I(['Gerookte makreel','Smoked mackerel','Geräucherte Makrele'],[230,20,0,17],'vis','koeling'),
  'gerookte-zalm':I(['Gerookte zalm','Smoked salmon','Räucherlachs'],[180,23,0,10],'vis','koeling'),
  'haring':I(['Haring','Herring','Hering'],[200,16,0,15],'vis','koeling'),
  'witvis':I(['Witvis (koolvis of pangasius)','White fish (pollock or pangasius)','Weißfisch (Seelachs oder Pangasius)'],[80,17,0,1.2],'vis','koeling'),
  // plantaardig eiwit, noten en zaden
  'zwarte-bonen':I(['Zwarte bonen (blik, uitgelekt)','Black beans (tin, drained)','Schwarze Bohnen (Dose, abgetropft)'],[90,7,13,0.5],'vegan','voorraad'),
  'witte-bonen':I(['Witte bonen (blik, uitgelekt)','White beans (tin, drained)','Weiße Bohnen (Dose, abgetropft)'],[95,6.5,15,0.5],'vegan','voorraad'),
  'edamame':I(['Edamame (diepvries)','Edamame (frozen)','Edamame (TK)'],[125,11,7,5],'vegan','koeling'),
  'plantaardig-gehakt':I(['Plantaardig gehakt','Plant-based mince','Pflanzliches Hack'],[180,18,5,9],'vegan','koeling'),
  'sojayoghurt':I(['Sojayoghurt ongezoet','Soy yoghurt, unsweetened','Sojajoghurt ungesüßt'],[45,4,2,2.3],'vegan','koeling'),
  'soja-skyr':I(['Plantaardige skyr (soja)','Plant-based skyr (soy)','Pflanzlicher Skyr (Soja)'],[60,8,4,1.5],'vegan','koeling'),
  'havermelk':I(['Haverdrink','Oat drink','Haferdrink'],[45,1,7,1.5],'vegan','koeling',{unit:'ml'}),
  'vegan-eiwitpoeder':I(['Plantaardig eiwitpoeder (erwt)','Plant protein powder (pea)','Pflanzliches Proteinpulver (Erbse)'],[380,75,5,7],'vegan','voorraad'),
  'amandelen':I(['Amandelen','Almonds','Mandeln'],'Amandelen','vegan','voorraad'),
  'cashewnoten':I(['Cashewnoten','Cashew nuts','Cashewkerne'],[600,18,27,48],'vegan','voorraad'),
  'zonnebloempitten':I(['Zonnebloempitten','Sunflower seeds','Sonnenblumenkerne'],[590,21,12,50],'vegan','voorraad'),
  'tahin':I(['Tahin (sesampasta)','Tahini','Tahin (Sesammus)'],[600,18,20,52],'vegan','voorraad'),
  'hummus':I(['Hummus','Hummus','Hummus'],'Hummus','vegan','koeling'),
  // brood, granen en deeg
  'witbrood':I(['Witbrood','White bread','Weißbrot'],'Witbrood','vegan','brood'),
  'volkoren-pita':I(['Volkoren pitabroodjes','Wholemeal pitta','Vollkorn-Pita'],[250,9,48,1.5],'vegan','brood',{piece:70}),
  'krentenbol':I(['Krentenbollen','Currant buns','Rosinenbrötchen'],[280,8,50,5],'vega','brood',{piece:60}),
  'beschuit':I(['Volkoren beschuit','Wholemeal rusks','Vollkorn-Zwieback'],[400,13,70,6],'vega','brood',{piece:10}),
  'volkoren-crackers':I(['Volkoren crackers','Wholemeal crackers','Vollkorn-Cracker'],[400,12,65,8],'vegan','voorraad'),
  'rijstwafel':I(['Rijstwafels','Rice cakes','Reiswaffeln'],'Rijstwafel','vegan','voorraad',{piece:8}),
  'muesli':I(['Muesli (zonder suiker)','Muesli (no added sugar)','Müsli (ohne Zucker)'],'Muesli','vegan','voorraad'),
  'rijst-wit':I(['Witte rijst (gekookt gewicht)','White rice (cooked weight)','Weißer Reis (gekocht gewogen)'],'Rijst wit, gekookt','vegan','voorraad'),
  'pasta':I(['Pasta (gekookt gewicht)','Pasta (cooked weight)','Nudeln (gekocht gewogen)'],'Pasta, gekookt','vegan','voorraad'),
  'quinoa':I(['Quinoa (gekookt gewicht)','Quinoa (cooked weight)','Quinoa (gekocht gewogen)'],'Quinoa, gekookt','vegan','voorraad'),
  'bulgur':I(['Bulgur (gekookt gewicht)','Bulgur (cooked weight)','Bulgur (gekocht gewogen)'],[85,3,18,0.2],'vegan','voorraad'),
  'mie':I(['Mie (gekookt gewicht)','Egg noodles (cooked weight)','Mie-Nudeln (gekocht gewogen)'],[140,5,26,1.5],'vega','voorraad'),
  'rijstnoedels':I(['Rijstnoedels (gekookt gewicht)','Rice noodles (cooked weight)','Reisnudeln (gekocht gewogen)'],[110,1.8,25,0.2],'vegan','voorraad'),
  'gnocchi':I(['Gnocchi','Gnocchi','Gnocchi'],[150,4,32,0.5],'vegan','koeling'),
  'bloem':I(['Bloem','Plain flour','Weizenmehl'],[350,10,72,1.5],'vegan','voorraad'),
  // groente
  'courgette':I(['Courgette','Courgette','Zucchini'],[20,1.5,2.5,0.3],'vegan','groente',{piece:300}),
  'aubergine':I(['Aubergine','Aubergine','Aubergine'],[22,1,3.5,0.2],'vegan','groente',{piece:300}),
  'sla':I(['Sla','Lettuce','Salat'],[15,1.3,1.8,0.2],'vegan','groente'),
  'prei':I(['Prei','Leek','Lauch'],[30,1.5,5,0.3],'vegan','groente'),
  'andijvie':I(['Andijvie','Endive','Endivie'],[15,1.5,1.5,0.2],'vegan','groente'),
  'rode-kool':I(['Rode kool','Red cabbage','Rotkohl'],[30,1.5,5,0.2],'vegan','groente'),
  'spitskool':I(['Spitskool','Pointed cabbage','Spitzkohl'],[25,1.5,4,0.2],'vegan','groente'),
  'doperwten':I(['Doperwten (diepvries)','Peas (frozen)','Erbsen (TK)'],[75,5.5,10,0.5],'vegan','koeling'),
  'mais':I(['Maïs (blik, uitgelekt)','Sweetcorn (tin, drained)','Mais (Dose, abgetropft)'],[95,3,17,1.5],'vegan','voorraad'),
  'rode-biet':I(['Rode bieten (gekookt)','Beetroot (cooked)','Rote Bete (gekocht)'],[40,1.5,8,0.1],'vegan','groente'),
  'pompoen':I(['Pompoen','Pumpkin','Kürbis'],[30,1,6,0.1],'vegan','groente'),
  'tauge':I(['Taugé','Bean sprouts','Sojasprossen'],[30,3,4,0.2],'vegan','groente'),
  'paksoi':I(['Paksoi','Pak choi','Pak Choi'],[15,1.5,1.5,0.2],'vegan','groente'),
  'wokgroente':I(['Wokgroente (mix)','Stir-fry vegetables (mix)','Wokgemüse (Mischung)'],[30,1.5,5,0.3],'vegan','groente'),
  'knoflook':I(['Knoflook','Garlic','Knoblauch'],[130,6,26,0.5],'vegan','groente'),
  'tomatenpuree':I(['Tomatenpuree','Tomato purée','Tomatenmark'],[80,4.5,13,0.5],'vegan','voorraad'),
  'avocado':I(['Avocado','Avocado','Avocado'],'Avocado','vegan','groente',{piece:150}),
  // fruit
  'aardbeien':I(['Aardbeien','Strawberries','Erdbeeren'],[35,0.7,7,0.3],'vegan','groente'),
  'sinaasappel':I(['Sinaasappel','Orange','Orange'],'Sinaasappel','vegan','groente',{piece:180}),
  'kiwi':I(['Kiwi','Kiwi','Kiwi'],'Kiwi','vegan','groente',{piece:80}),
  'peer':I(['Peer','Pear','Birne'],[55,0.4,12,0.1],'vegan','groente',{piece:170}),
  'mango':I(['Mango','Mango','Mango'],[65,0.7,15,0.3],'vegan','groente'),
  'rood-fruit':I(['Rood fruit (diepvries)','Mixed berries (frozen)','Beerenmischung (TK)'],[45,1,9,0.3],'vegan','koeling'),
  'ananas':I(['Ananas','Pineapple','Ananas'],[50,0.5,11,0.1],'vegan','groente'),
  'rozijnen':I(['Rozijnen','Raisins','Rosinen'],[300,3,70,0.5],'vegan','voorraad'),
  'dadels':I(['Dadels','Dates','Datteln'],[280,2.5,67,0.4],'vegan','voorraad'),
  'citroen':I(['Citroen (sap)','Lemon (juice)','Zitrone (Saft)'],[30,1,6,0.3],'vegan','groente'),
  // smaakmakers en zoet
  'honing':I(['Honing','Honey','Honig'],'Honing','vega','voorraad'),
  'ahornsiroop':I(['Ahornsiroop','Maple syrup','Ahornsirup'],[260,0,67,0],'vegan','voorraad'),
  'jam':I(['Jam','Jam','Marmelade'],'Jam','vegan','voorraad'),
  'pure-chocolade':I(['Pure chocolade','Dark chocolate','Zartbitterschokolade'],'Pure chocolade','vegan','voorraad'),
  'cacao':I(['Cacaopoeder','Cocoa powder','Kakaopulver'],[330,20,15,20],'vegan','voorraad'),
  'pesto':I(['Pesto','Pesto','Pesto'],[450,5,5,45],'vega','voorraad'),
  'sojasaus':I(['Sojasaus','Soy sauce','Sojasoße'],[60,8,6,0.1],'vegan','voorraad',{unit:'ml'}),
  'currypasta':I(['Currypasta','Curry paste','Currypaste'],[150,2,10,11],'vegan','voorraad'),
  // ---- uitbreiding 2026-12-27 (pasta, aardappelen-groente-vlees, rijst) ----
  'kookroom-light':I(['Kookroom light','Light cooking cream','Kochsahne light'],[75,3.5,5.5,4.3],'vega','koeling',{unit:'ml'}),
  'ricotta':I(['Ricotta','Ricotta','Ricotta'],[145,9.5,3.5,10.5],'vega','koeling'),
  'hamburger-mager':I(['Magere hamburger (rund)','Lean beef burger','Magerer Rindfleischburger'],[190,21,2,11],'vlees','koeling'),
  'stoofvlees':I(['Runderstoofvlees (mager)','Lean stewing beef','Mageres Rindergulasch'],[140,24,0,5],'vlees','koeling'),
  'rookworst-mager':I(['Magere rookworst','Lean smoked sausage','Magere Räucherwurst'],[190,16,3,13],'vlees','koeling'),
  'karbonade':I(['Karbonade (mager)','Lean pork chop','Mageres Schweinekotelett'],[165,24,0,7.5],'vlees','koeling'),
  'spruitjes':I(['Spruitjes','Brussels sprouts','Rosenkohl'],[40,3.7,4.3,0.5],'vegan','groente'),
  'witlof':I(['Witlof','Chicory','Chicorée'],[17,1.1,2.4,0.2],'vegan','groente'),
  'asperges':I(['Asperges','Asparagus','Spargel'],[20,2.2,2,0.2],'vegan','groente'),
  'snijbonen':I(['Snijbonen','Runner beans','Stangenbohnen'],[28,2,3.4,0.3],'vegan','groente'),
  'savooiekool':I(['Savooiekool','Savoy cabbage','Wirsing'],[28,2.4,3.2,0.3],'vegan','groente'),
  'venkel':I(['Venkel','Fennel','Fenchel'],[24,1.2,3.5,0.2],'vegan','groente'),
  'mosterd':I(['Mosterd','Mustard','Senf'],[120,7,6,7],'vegan','voorraad'),
  'ketjap':I(['Ketjap manis','Sweet soy sauce (kecap manis)','Süße Sojasoße (Ketjap Manis)'],[240,4,55,0.1],'vegan','voorraad',{unit:'ml'}),
  'appelmoes':I(['Appelmoes (zonder suiker)','Apple sauce (no added sugar)','Apfelmus (ohne Zucker)'],[50,0.3,11.5,0.1],'vegan','voorraad'),
  'olijven':I(['Olijven','Olives','Oliven'],[150,1,1,16],'vegan','voorraad')
 });
 // The recipes live in data files (member_v1/recepten_data_1.js ... _8.js, ~40-50 each), loaded before this file in the
 // browser (globalThis.FMZReceptenData) and required here on the server. Tuple: [id,[nl,en,de],meal,min,prijs,{ing:g},[[nl,en,de],...]].
 const MEALS=Object.freeze(['ontbijt','lunch','avond','snack','toetje']);
 const DATA=typeof module==='object'&&module.exports&&typeof require==='function'?[1,2,3,4,5,6,7,8].flatMap(n=>{try{return require('./recepten_data_'+n+'.js');}catch(e){if(e.code==='MODULE_NOT_FOUND')return [];throw e;}})
  :(globalThis.FMZReceptenData||[]);
 const fz=a=>Object.freeze(a.map(x=>Object.freeze([...x])));
 // cheap: estimated price per portion below EUR 2.50.
 const RECIPES=Object.freeze(DATA.map(([id,name,meal,min,prijs,ing,steps])=>Object.freeze({id,name:Object.freeze([...name]),meal,min,prijs,cheap:prijs<2.5,ing:Object.freeze({...ing}),steps:fz(steps)})));
 const byId=id=>RECIPES.find(r=>r.id===id)||null;
 const r1=x=>Math.round(x*10)/10;
 // Per portion: grams, kcal (whole) and protein, carbs, fat (one decimal).
 function nutrition(r){
  let g=0,k=0,p=0,c=0,f=0;
  for(const [key,gr] of Object.entries(r.ing)){const i=INGR[key];g+=gr;k+=i.kcal*gr/100;p+=i.protein*gr/100;c+=i.carbs*gr/100;f+=i.fat*gr/100;}
  return {grams:g,kcal:Math.round(k),protein:r1(p),carbs:r1(c),fat:r1(f)};
 }
 const isVegan=r=>Object.keys(r.ing).every(k=>INGR[k].diet==='vegan');
 const isVega=r=>Object.keys(r.ing).every(k=>INGR[k].diet==='vegan'||INGR[k].diet==='vega');
 function tags(r){const out=[];if(r.cheap)out.push('goedkoop');if(isVegan(r))out.push('vegan');if(isVega(r))out.push('vega');if(r.min<=15)out.push('snel');if(nutrition(r).protein>=25)out.push('eiwit');return out;}
 // Soort (Youri 2026-12-27: "veel soorten pasta, aardappelen groente vlees, rijst"): follows from the ingredients.
 const SOORTEN=Object.freeze(['pasta','rijst','aardappel']);
 const SOORT_ING={pasta:['pasta','volkoren-pasta','gnocchi'],rijst:['rijst','rijst-wit'],aardappel:['aardappelen','zoete-aardappel']};
 const soort=r=>SOORTEN.find(s=>SOORT_ING[s].some(k=>Object.hasOwn(r.ing,k)))||null;
 const FILTERS=Object.freeze(['goedkoop','vegan','vega','snel','eiwit']);
 const filter=(list,on)=>!on||!on.length?list:list.filter(r=>{const t=tags(r);return on.every(x=>t.includes(x));});
 // Search by name in all three languages; case and accents ignored.
 const fold=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const NAMES=new Map(RECIPES.map(r=>[r.id,fold(r.name.join(' | '))]));
 // Testronde 4: the list follows the member's diet (intake) and the foods they do not eat (Youri AI profile, also
 // "without chicken and fish"): a vegetarian saw chicken, tuna, salmon, cod and mince.
 const DIET_OK={vegetarisch:['vegan','vega'],flexitarisch:['vegan','vega'],veganistisch:['vegan']};
 const DAIRY=['melk','kwark','yoghurt','kaas','skyr','room','milk','quark','yogurt','yoghurt','cheese','cream','milch','joghurt','käse','sahne'];
 const WORDS={vlees:{diet:'vlees'},meat:{diet:'vlees'},fleisch:{diet:'vlees'},vis:{diet:'vis'},fish:{diet:'vis'},fisch:{diet:'vis'},
  kip:['kip','chicken','hähnchen'],chicken:['kip','chicken','hähnchen'],hähnchen:['kip','chicken','hähnchen'],ei:['eieren','egg','eier'],egg:['eieren','egg','eier'],eggs:['eieren','egg','eier'],eier:['eieren','egg','eier'],
  melk:DAIRY,zuivel:DAIRY,lactose:DAIRY,milk:DAIRY,dairy:DAIRY,noten:['noten','nuts','nüsse','amandel','almond','walnoot','walnut','cashew'],nuts:['noten','nuts','nüsse','amandel','almond','walnoot','walnut','cashew'],
  pinda:['pinda','peanut','erdnuss'],peanut:['pinda','peanut','erdnuss'],gluten:['brood','pasta','wrap','couscous','tarwe','bread','wheat','brot','nudeln'],soja:['soja','tofu','tempeh','soy'],
  schaaldieren:['garnalen','prawns','garnelen'],shellfish:['garnalen','prawns','garnelen']};
 // Allergy groups by ingredient key (2026-12-27): feta, mozzarella, flour and soy sauce do not name what is in them.
 const GROEP=[
  {re:/^(?:koe)?melk(?!.*vrij)|lactose|laktose|zuivel|dairy|^(?:cow'?s? ?)?milk|^(?:kuh)?milch/,keys:['halfvolle-melk','magere-kwark','skyr','griekse-yoghurt','griekse-yoghurt-vol','magere-yoghurt','kaas','kaas-48','cottage-cheese','mozzarella-light','feta','parmezaan','roomkaas-light','roomboter','ricotta','kookroom-light','whey','pesto','krentenbol','beschuit']},
  {re:/gluten|coeliak|celiac|coeliac|zöliak|tarwe|wheat|weizen/,keys:['havermout','muesli','volkorenbrood','witbrood','volkoren-wrap','volkoren-pita','krentenbol','beschuit','volkoren-crackers','volkoren-pasta','pasta','couscous','bulgur','mie','gnocchi','bloem','sojasaus','ketjap','rookworst-mager','hamburger-mager','plantaardig-gehakt','havermelk']},
  {re:/^(?:noot|noten|nuts?|nüsse|nuss)|notenallergie|nut allergy|nussallergie|cashew/,keys:['amandelen','walnoten','cashewnoten','pesto','muesli']},
  {re:/^(?:soja|soya?)/,keys:['sojadrink','sojayoghurt','soja-skyr','tofu','tempeh','edamame','sojasaus','ketjap','plantaardig-gehakt']}];
 const NEG=/^(?:(?:zonder|geen|niet|without|no|not|ohne|keine?[nms]?|nicht)\s+)+/i;
 const words=list=>[...new Set((list||[]).flatMap(x=>String(x).toLowerCase().split(/[,;\/\n.!?]|\s+(?:en|and|und|of|or|oder|&)\s+/)).map(x=>x.trim().replace(NEG,'').trim()).filter(x=>x.length>=2))];
 function blocked(r,list){
  for(const w of words(list)){const g=WORDS[w];
   if(GROEP.some(x=>x.re.test(w)&&x.keys.some(k=>Object.hasOwn(r.ing,k))))return true;
   for(const k of Object.keys(r.ing)){const i=INGR[k],n=i.name.join(' | ').toLowerCase();
    if(g&&g.diet?i.diet===g.diet:(Array.isArray(g)?g:[w]).some(x=>x.length<=3?new RegExp('(^|[^\\p{L}])'+x+'($|[^\\p{L}])','u').test(n):n.includes(x)))return true;}}
  return false;
 }
 const forMember=c=>({diet:c?.d?.member?.intake?.food&&DIET_OK[c.d.member.intake.food]?c.d.member.intake.food:null,excluded:[...(c?.d?.coach?.profile?.excluded||[])]});
 function pick(list,{meal,soort:kind=null,on,q,diet=null,excluded=[]}={}){
  let out=meal?list.filter(r=>r.meal===meal):list;
  if(kind)out=out.filter(r=>soort(r)===kind);
  if(DIET_OK[diet])out=out.filter(r=>Object.keys(r.ing).every(k=>DIET_OK[diet].includes(INGR[k].diet)));
  if(excluded?.length)out=out.filter(r=>!blocked(r,excluded));
  out=filter(out,on);
  const w=fold(q);
  return w?out.filter(r=>(NAMES.get(r.id)??fold(r.name.join(' | '))).includes(w)):out;
 }
 // One portion as one diary entry: values per 100 g of the dish (the store's food_add rules).
 function logItem(r,lang){
  const n=nutrition(r),per=x=>r1(x/n.grams*100);
  return {name:r.name[lang]||r.name[0],grams:n.grams,kcal:Math.round(n.kcal/n.grams*100),protein:per(n.protein),carbs:per(n.carbs),fat:per(n.fat),meal:SLOT[r.meal]||null};
 }
 // What the screen shows per portion: the same numbers the diary gets from logItem (testronde 3: recipe 437 kcal / 61 g,
 // diary 436 / 60). Whole kcal like the diary (K.foodKcal), macros from the stored values per 100 g.
 function perPortion(r){
  const it=logItem(r,0),g=it.grams,of=x=>x*g/100;
  return {grams:g,kcal:Math.round(it.kcal*g/100),protein:of(it.protein),carbs:of(it.carbs),fat:of(it.fat)};
 }
 // Recipe meal -> the diary meal it is added to (testronde 3: a lunch recipe went to "Tussendoor").
 const SLOT=Object.freeze({ontbijt:'ontbijt',lunch:'lunch',avond:'avond',snack:'tussendoor',toetje:'tussendoor'});
 // ---- shopping list: store contract (member_v1/store.cjs calls check/apply for shop_add / shop_tick / shop_clear) ----
 const SHOP=Object.freeze({items:80,recipes:30,grams:20000});
 const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
 const known=k=>typeof k==='string'&&Object.hasOwn(INGR,k);
 function check(m){
  if(!m||typeof m!=='object')return false;
  if(m.op==='shop_add')return exact(m,['op','recipe','items'])&&!!byId(m.recipe)&&Array.isArray(m.items)&&m.items.length>=1&&m.items.length<=20
   &&m.items.every(i=>exact(i,['key','grams'])&&known(i.key)&&Number.isSafeInteger(i.grams)&&i.grams>=1&&i.grams<=SHOP.grams);
  if(m.op==='shop_tick')return exact(m,['op','key','done'])&&known(m.key)&&typeof m.done==='boolean';
  if(m.op==='shop_clear')return exact(m,['op','which'])&&['all','done'].includes(m.which);
  return false;
 }
 const shopOf=s=>s.shop||(s.shop={items:[],recipes:[]});
 function apply(s,m){
  const sh=shopOf(s);
  if(m.op==='shop_add'){
   for(const it of m.items){const cur=sh.items.find(x=>x.key===it.key);
    if(cur){cur.grams=Math.min(SHOP.grams,cur.grams+it.grams);cur.done=false;}
    else{if(sh.items.length>=SHOP.items)throw Error('store_capacity');sh.items.push({key:it.key,grams:it.grams,done:false});}}
   const r=sh.recipes.find(x=>x.id===m.recipe);if(r)r.n+=1;else{sh.recipes.push({id:m.recipe,n:1});if(sh.recipes.length>SHOP.recipes)sh.recipes.shift();}
  }
  if(m.op==='shop_tick'){const cur=sh.items.find(x=>x.key===m.key);if(cur)cur.done=m.done;}
  if(m.op==='shop_clear'){if(m.which==='all'){sh.items=[];sh.recipes=[];}else sh.items=sh.items.filter(x=>!x.done);if(!sh.items.length)sh.recipes=[];}
 }
 const view=s=>{const sh=s.shop||{items:[],recipes:[]};return {items:sh.items.map(x=>({...x})),recipes:sh.recipes.map(x=>({...x}))};};
 // Ingredients for p portions (rounded to whole grams).
 const itemsFor=(r,p)=>Object.entries(r.ing).map(([key,g])=>({key,grams:Math.round(g*p)}));
 // How much to buy: pieces where you buy per piece (eggs, wraps, fruit), else grams/ml rounded up to 10.
 const PIECES=['stuks','pieces','Stück'],PIECE=['stuk','piece','Stück'];
 function amountText(it,lang){
  const i=INGR[it.key];if(!i)return it.grams+' g';
  if(i.piece){const n=Math.max(1,Math.round(it.grams/i.piece));return n+' '+(n===1?PIECE:PIECES)[lang]||'';}
  return Math.ceil(it.grams/10)*10+' '+i.unit;
 }

 // ---------- screen: Recepten + Boodschappenlijst (Voeding) ----------
 const T={
  title:['Recepten','Recipes','Rezepte'],
  lead:['Simpele gerechten met de kcal en macro\'s per portie. Zet ze op je dag of op je boodschappenlijst.','Simple dishes with kcal and macros per portion. Add them to your day or your shopping list.','Einfache Gerichte mit kcal und Makros pro Portion. Trag sie in deinen Tag oder auf deine Einkaufsliste ein.'],
  m_ontbijt:['Ontbijt','Breakfast','Frühstück'],m_lunch:['Lunch','Lunch','Mittag'],m_avond:['Avond','Dinner','Abend'],m_snack:['Snack','Snack','Snack'],m_toetje:['Toetje','Dessert','Dessert'],
  meals:['Maaltijd','Meal','Mahlzeit'],kinds:['Soort gerecht','Kind of dish','Art des Gerichts'],s_pasta:['Pasta','Pasta','Nudeln'],s_rijst:['Rijst','Rice','Reis'],s_aardappel:['Aardappelen','Potatoes','Kartoffeln'],search:['Zoek een recept','Search a recipe','Rezept suchen'],count:['{n} recepten','{n} recipes','{n} Rezepte'],
  f_goedkoop:['Goedkoop','Budget','Günstig'],f_vegan:['Vegan','Vegan','Vegan'],f_vega:['Vegetarisch','Vegetarian','Vegetarisch'],f_snel:['Snel (≤ 15 min)','Quick (≤ 15 min)','Schnell (≤ 15 Min.)'],f_eiwit:['Veel eiwit','High protein','Viel Eiweiß'],
  none:['Geen recept met deze filters of zoekwoorden. Zet een filter uit of zoek anders.','No recipe with these filters or words. Turn a filter off or search differently.','Kein Rezept mit diesen Filtern oder Suchwörtern. Schalte einen Filter aus oder suche anders.'],
  more:['Meer tonen ({n})','Show more ({n})','Mehr zeigen ({n})'],
  min:['{n} min','{n} min','{n} Min.'],perPortion:['Per portie','Per portion','Pro Portion'],protein:['eiwit','protein','Eiweiß'],carbs:['koolhydraten','carbs','Kohlenhydrate'],fat:['vet','fat','Fett'],
  ingredients:['Ingrediënten (1 portie)','Ingredients (1 portion)','Zutaten (1 Portion)'],steps:['Zo maak je het','How to make it','So geht es'],herbs:['Peper, zout en kruiden naar smaak tellen niet mee.','Pepper, salt and herbs to taste are not counted.','Pfeffer, Salz und Kräuter nach Geschmack zählen nicht mit.'],
  addToday:['Toevoegen aan vandaag','Add to today','Zu heute hinzufügen'],added:['{n} staat bij vandaag.','{n} is added to today.','{n} ist bei heute eingetragen.'],
  toList:['Op boodschappenlijst','Add to shopping list','Auf die Einkaufsliste'],listed:['Op je boodschappenlijst gezet.','Added to your shopping list.','Auf deine Einkaufsliste gesetzt.'],
  portions:['Porties voor de lijst','Portions for the list','Portionen für die Liste'],close:['Sluiten','Close','Schließen'],
  list:['Boodschappenlijst','Shopping list','Einkaufsliste'],listEmpty:['Nog leeg. Tik bij een recept op "Op boodschappenlijst".','Still empty. Tap "Add to shopping list" on a recipe.','Noch leer. Tippe bei einem Rezept auf „Auf die Einkaufsliste".'],
  from:['Voor: {x}','For: {x}','Für: {x}'],clearDone:['Afgevinkte wissen','Clear ticked items','Abgehakte löschen'],clearAll:['Lijst wissen','Clear list','Liste löschen'],
  clearAsk:['De hele boodschappenlijst wissen?','Clear the whole shopping list?','Die ganze Einkaufsliste löschen?'],
  g_groente:['Groente en fruit','Fruit and vegetables','Obst und Gemüse'],g_koeling:['Koeling','Chilled','Kühlregal'],g_brood:['Brood','Bread','Brot'],g_voorraad:['Voorraadkast','Cupboard','Vorratsschrank'],
  open:['{n} open','{n} to get','{n} offen'],values:['Richtwaarden uit de productlijst; je echte portie kan iets verschillen.','Guide values from the product list; your real portion may differ a little.','Richtwerte aus der Produktliste; deine echte Portion kann etwas abweichen.']
 };
 const t=(c,k,vars)=>{let s=(T[k]||[k])[c.lang]||T[k]?.[0]||k;if(vars)for(const [a,b] of Object.entries(vars))s=s.split('{'+a+'}').join(String(b));return s;};
 // A phone shows 20 recipes at a time; "Meer tonen" adds 20. Any filter or search change starts at 20 again.
 const PAGE=20,GROUPS=['groente','koeling','brood','voorraad'];
 function section(c){
  const {h}=c,m=c.mem('recepten');m.on=m.on||[];m.n=m.n||PAGE;
  const reset=()=>{m.n=PAGE;m.open=null;};
  const box=h('section',{class:'kaart recepten','aria-labelledby':'rc-titel'},h('h2',{class:'vraag',id:'rc-titel',style:'margin:0'},t(c,'title')),h('p','label',t(c,'lead')));
  box.append(h('form',{class:'zoek rc-zoek',role:'search',on:{submit:ev=>ev.preventDefault()}},c.icon('zoek'),
   h('input',{type:'search',value:m.q||'',placeholder:t(c,'search'),'aria-label':t(c,'search'),enterkeyhint:'search',autocomplete:'off',
    on:{input:ev=>{m.q=ev.target.value;reset();c.rerender();}}})));
  box.append(h('div',{class:'chips rc-filters rc-maaltijd',role:'group','aria-label':t(c,'meals')},...MEALS.map(x=>h('button',{type:'button','aria-pressed':String(m.meal===x),
   on:{click:()=>{m.meal=m.meal===x?null:x;reset();c.rerender();}}},t(c,'m_'+x)))));
  box.append(h('div',{class:'chips rc-filters rc-soort',role:'group','aria-label':t(c,'kinds')},...SOORTEN.map(x=>h('button',{type:'button','aria-pressed':String(m.soort===x),
   on:{click:()=>{m.soort=m.soort===x?null:x;reset();c.rerender();}}},t(c,'s_'+x)))));
  box.append(h('div',{class:'chips rc-filters',role:'group','aria-label':t(c,'title')},...FILTERS.map(f=>h('button',{type:'button','aria-pressed':String(m.on.includes(f)),
   on:{click:()=>{m.on=m.on.includes(f)?m.on.filter(x=>x!==f):[...m.on,f];reset();c.rerender();}}},t(c,'f_'+f)))));
  const list=pick(RECIPES,{meal:m.meal,soort:m.soort,on:m.on,q:m.q,...forMember(c)});
  box.append(h('p',{class:'label rc-aantal','aria-live':'polite'},t(c,'count',{n:list.length})));
  if(!list.length)box.append(h('p','leeg',t(c,'none')));
  const shown=list.slice(0,m.n);
  for(const r of shown){
   const n=perPortion(r),open=m.open===r.id;
   box.append(h('div',{class:'rc-recept'+(open?' open':'')},
    h('button',{type:'button',class:'rc-kop','aria-expanded':String(open),on:{click:()=>{m.open=open?null:r.id;m.portions=1;c.rerender();}}},
     h('span','t',h('b',null,r.name[c.lang]),h('span','label',t(c,'min',{n:r.min})+' · '+c.K.thousands(n.kcal,c.lang)+' kcal · '+K(n.protein)+' g '+t(c,'protein')+' · ± € '+r.prijs.toFixed(2).replace('.',c.lang===1?'.':','))),c.icon('pijl','chev')),
    open?detail(c,r,n,m):null));
  }
  if(list.length>m.n)box.append(h('button',{type:'button',class:'knop rand rc-meer',on:{click:()=>{m.n+=PAGE;c.rerender();}}},t(c,'more',{n:list.length-m.n})));
  return box;
 }
 const K=x=>String(Math.round(x));
 function detail(c,r,n,m){
  const {h}=c,busy=m.busy===r.id;
  const macro=(k,v)=>h('div',null,h('b',null,(k==='kcal'?c.K.thousands(v,c.lang):K(v)+' g')),h('span','label',k==='kcal'?'kcal':t(c,k)));
  return h('div','rc-detail',
   h('p',{class:'label',style:'margin:8px 0 4px'},t(c,'perPortion')+' · '+n.grams+' g'),
   h('div','rc-macro',macro('kcal',n.kcal),macro('protein',n.protein),macro('carbs',n.carbs),macro('fat',n.fat)),
   h('h3','rc-sub',t(c,'ingredients')),
   h('ul','rc-ing',...Object.entries(r.ing).map(([k,g])=>h('li',null,h('span',null,INGR[k].name[c.lang]),h('span','label',g+' '+INGR[k].unit)))),
   h('h3','rc-sub',t(c,'steps')),
   h('ol','rc-stappen',...r.steps.map(s=>h('li',null,s[c.lang]))),
   h('p','notitie',c.icon('info'),t(c,'herbs')+' '+t(c,'values')),
   h('button',{type:'button',class:'knop vol',style:'margin-top:12px',disabled:busy?'':null,on:{click:async()=>{
    m.busy=r.id;c.rerender();const it=logItem(r,c.lang);
    const ok=await c.food.add(it,it.grams,it.meal);m.busy=null;if(ok)c.toast(t(c,'added',{n:it.name}));else{c.toast(c.K.W.notSaved[c.lang],true);c.rerender();}}}},c.icon('plus'),t(c,'addToday')),
   h('p',{class:'label',style:'margin:12px 0 6px'},t(c,'portions')),
   h('div',{class:'chips',role:'group','aria-label':t(c,'portions')},...[1,2,3,4].map(p=>h('button',{type:'button','aria-pressed':String((m.portions||1)===p),on:{click:()=>{m.portions=p;c.rerender();}}},String(p)))),
   h('button',{type:'button',class:'knop rand',style:'margin-top:10px',disabled:busy?'':null,on:{click:async()=>{
    m.busy=r.id;c.rerender();let ok=false;try{const res=await c.req('member_shop_add',{recipe:r.id,portions:m.portions||1});ok=!!res?.ok;if(ok)c.d.member=res;}catch{}
    m.busy=null;if(ok){c.mem('boodschappen').open=true;c.toast(t(c,'listed'));}else c.toast(c.K.W.notSaved[c.lang],true);c.rerender();}}},c.icon('lijst'),t(c,'toList')));
 }
 function listCard(c){
  const {h}=c,sh=c.d.member?.shop||{items:[],recipes:[]},open=sh.items.filter(i=>!i.done).length;
  const box=h('section',{class:'kaart boodschappen','aria-labelledby':'bl-titel'},
   h('div','rij',h('h2',{class:'vraag',id:'bl-titel',style:'margin:0'},t(c,'list')),sh.items.length?h('span','pil',t(c,'open',{n:open})):null));
  if(!sh.items.length){box.append(h('p','label',t(c,'listEmpty')));return box;}
  if(sh.recipes.length)box.append(h('p','label',t(c,'from',{x:sh.recipes.map(x=>(byId(x.id)?.name[c.lang]||x.id)+(x.n>1?' ×'+x.n:'')).join(', ')})));
  const send=async(op,input)=>{try{const r=await c.req(op,input);if(r?.ok){c.d.member=r;c.rerender();return;}}catch{}c.toast(c.K.W.notSaved[c.lang],true);};
  for(const g of GROUPS){
   const its=sh.items.filter(i=>INGR[i.key]?.group===g);if(!its.length)continue;
   box.append(h('h3','rc-sub',t(c,'g_'+g)),h('ul','bl-lijst',...its.map(i=>h('li',null,h('button',{type:'button',role:'checkbox','aria-checked':String(i.done),class:'bl-item'+(i.done?' klaar':''),
    on:{click:()=>send('member_shop_tick',{key:i.key,done:!i.done})}},h('span','bl-vak',i.done?c.icon('vink'):null),h('span','t',INGR[i.key].name[c.lang]),h('span','label',amountText(i,c.lang)))))));
  }
  box.append(h('div','bl-knoppen',
   sh.items.some(i=>i.done)?h('button',{type:'button',class:'knop rand klein',on:{click:()=>send('member_shop_clear',{which:'done'})}},t(c,'clearDone')):null,
   h('button',{type:'button',class:'knop rand klein',on:{click:()=>{if(globalThis.confirm(t(c,'clearAsk')))send('member_shop_clear',{which:'all'});}}},t(c,'clearAll'))));
  return box;
 }
 return Object.freeze({INGR,RECIPES,MEALS,PAGE,FILTERS,SOORTEN,soort,SLOT,pick,forMember,SHOP,T,byId,nutrition,perPortion,tags,filter,logItem,itemsFor,amountText,check,apply,view,section,listCard});
});
