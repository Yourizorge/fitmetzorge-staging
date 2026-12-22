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
  'olijfolie':I(['Olijfolie','Olive oil','Olivenöl'],'Olijfolie','vegan','voorraad',{unit:'ml'})
 });
 const S=(nl,en,de)=>Object.freeze([nl,en,de]);
 // ing: grams for one portion. cheap: cheap ingredients only. min: total time in minutes.
 const Rc=(id,name,min,cheap,ing,steps)=>Object.freeze({id,name:Object.freeze(name),min,cheap,ing:Object.freeze(ing),steps:Object.freeze(steps)});
 const RECIPES=Object.freeze([
  Rc('havermout-banaan-kwark',['Havermout met banaan en kwark','Oatmeal with banana and quark','Haferbrei mit Banane und Quark'],10,true,{'havermout':50,'halfvolle-melk':200,'banaan':100,'magere-kwark':100},[
   S('Breng de melk met de havermout aan de kook en laat 3 minuten zachtjes pruttelen.','Bring the milk and oats to the boil and simmer gently for 3 minutes.','Milch und Haferflocken aufkochen und 3 Minuten leise köcheln lassen.'),
   S('Schep in een kom en roer de kwark erdoor.','Spoon into a bowl and stir in the quark.','In eine Schüssel geben und den Quark unterrühren.'),
   S('Snijd de banaan in plakjes en leg ze erop.','Slice the banana and put it on top.','Die Banane in Scheiben schneiden und darauflegen.')]),
  Rc('overnight-oats-skyr',['Overnight oats met skyr en blauwe bessen','Overnight oats with skyr and blueberries','Overnight Oats mit Skyr und Heidelbeeren'],5,false,{'havermout':50,'skyr':150,'halfvolle-melk':100,'blauwe-bessen':75},[
   S('Meng havermout, skyr en melk in een pot of bakje.','Mix the oats, skyr and milk in a jar or tub.','Haferflocken, Skyr und Milch in einem Glas oder einer Dose mischen.'),
   S('Zet het afgedekt een nacht in de koelkast.','Cover and leave in the fridge overnight.','Abgedeckt über Nacht in den Kühlschrank stellen.'),
   S('Doe de blauwe bessen erop en eet het koud.','Add the blueberries and eat it cold.','Die Heidelbeeren darauf geben und kalt essen.')]),
  Rc('brood-ei-tomaat',['Volkorenbrood met ei en tomaat','Wholemeal bread with egg and tomato','Vollkornbrot mit Ei und Tomate'],10,true,{'volkorenbrood':70,'ei':110,'tomaat':100},[
   S('Kook de eieren 8 minuten en spoel ze koud af.','Boil the eggs for 8 minutes and rinse them under cold water.','Die Eier 8 Minuten kochen und kalt abschrecken.'),
   S('Pel en snijd de eieren en de tomaat in plakjes.','Peel and slice the eggs and the tomato.','Eier schälen und Eier und Tomate in Scheiben schneiden.'),
   S('Beleg de twee sneetjes brood en maak af met peper en zout.','Top the two slices of bread and season with pepper and salt.','Die zwei Scheiben Brot belegen und mit Pfeffer und Salz würzen.')]),
  Rc('omelet-spinazie-kaas',['Omelet met spinazie en kaas','Omelette with spinach and cheese','Omelett mit Spinat und Käse'],15,true,{'ei':165,'spinazie':100,'kaas':30,'olijfolie':5,'volkorenbrood':35},[
   S('Laat de spinazie in een pan met de olie kort slinken.','Wilt the spinach briefly in a pan with the oil.','Den Spinat in einer Pfanne mit dem Öl kurz zusammenfallen lassen.'),
   S('Klop de eieren los met peper en zout en giet ze over de spinazie.','Beat the eggs with pepper and salt and pour them over the spinach.','Die Eier mit Pfeffer und Salz verquirlen und über den Spinat gießen.'),
   S('Strooi de geraspte kaas erover en bak op laag vuur gaar.','Sprinkle with the grated cheese and cook on low heat until set.','Den geriebenen Käse darüberstreuen und bei schwacher Hitze stocken lassen.'),
   S('Eet het met een sneetje volkorenbrood.','Eat it with a slice of wholemeal bread.','Mit einer Scheibe Vollkornbrot essen.')]),
  Rc('kwark-appel-walnoot',['Kwark met appel en walnoten','Quark with apple and walnuts','Quark mit Apfel und Walnüssen'],5,true,{'magere-kwark':250,'appel':150,'walnoten':15},[
   S('Schep de kwark in een kom.','Spoon the quark into a bowl.','Den Quark in eine Schüssel geben.'),
   S('Snijd de appel in blokjes en hak de walnoten grof.','Dice the apple and roughly chop the walnuts.','Den Apfel würfeln und die Walnüsse grob hacken.'),
   S('Doe alles op de kwark, eventueel met wat kaneel.','Put everything on the quark, with a little cinnamon if you like.','Alles auf den Quark geben, nach Wunsch mit etwas Zimt.')]),
  Rc('havermout-soja-pindakaas',['Havermout met sojadrink en pindakaas','Oatmeal with soy drink and peanut butter','Haferbrei mit Sojadrink und Erdnussbutter'],10,true,{'havermout':60,'sojadrink':250,'pindakaas':15,'banaan':100},[
   S('Verwarm de sojadrink met de havermout 3 tot 4 minuten.','Heat the soy drink with the oats for 3 to 4 minutes.','Den Sojadrink mit den Haferflocken 3 bis 4 Minuten erhitzen.'),
   S('Roer de pindakaas erdoor.','Stir in the peanut butter.','Die Erdnussbutter unterrühren.'),
   S('Maak af met plakjes banaan.','Finish with slices of banana.','Mit Bananenscheiben abschließen.')]),
  Rc('wrap-kip-groente',['Wraps met kip en groente','Wraps with chicken and vegetables','Wraps mit Hähnchen und Gemüse'],15,false,{'volkoren-wrap':120,'kipfilet':100,'paprika':75,'komkommer':50,'griekse-yoghurt':50},[
   S('Snijd de kipfilet in reepjes en bak hem in 6 tot 8 minuten gaar.','Cut the chicken into strips and fry for 6 to 8 minutes until cooked.','Die Hähnchenbrust in Streifen schneiden und 6 bis 8 Minuten durchbraten.'),
   S('Snijd paprika en komkommer in reepjes.','Cut the pepper and cucumber into strips.','Paprika und Gurke in Streifen schneiden.'),
   S('Smeer de yoghurt op de wraps, beleg ze met kip en groente en rol ze op.','Spread the yoghurt on the wraps, add chicken and vegetables and roll them up.','Den Joghurt auf die Wraps streichen, mit Hähnchen und Gemüse belegen und aufrollen.')]),
  Rc('tonijnsalade-brood',['Tonijnsalade op volkorenbrood','Tuna salad on wholemeal bread','Thunfischsalat auf Vollkornbrot'],10,true,{'tonijn':110,'griekse-yoghurt':50,'komkommer':50,'volkorenbrood':70},[
   S('Laat de tonijn goed uitlekken.','Drain the tuna well.','Den Thunfisch gut abtropfen lassen.'),
   S('Prak de tonijn met de yoghurt, peper en wat citroensap.','Mash the tuna with the yoghurt, pepper and a little lemon juice.','Den Thunfisch mit Joghurt, Pfeffer und etwas Zitronensaft zerdrücken.'),
   S('Snijd de komkommer fijn, roer erdoor en smeer het op het brood.','Finely chop the cucumber, stir it in and spread it on the bread.','Die Gurke fein schneiden, unterrühren und auf das Brot streichen.')]),
  Rc('linzensoep',['Linzensoep met brood','Lentil soup with bread','Linsensuppe mit Brot'],30,true,{'linzen':200,'ui':50,'wortel':100,'tomatenblokjes':100,'olijfolie':5,'volkorenbrood':35},[
   S('Fruit de gesnipperde ui in de olie en bak de wortelblokjes 3 minuten mee.','Fry the chopped onion in the oil and add the diced carrot for 3 minutes.','Die gehackte Zwiebel im Öl anschwitzen und die Karottenwürfel 3 Minuten mitbraten.'),
   S('Voeg linzen, tomatenblokjes en 300 ml water met een bouillonblokje toe.','Add the lentils, chopped tomatoes and 300 ml water with a stock cube.','Linsen, gehackte Tomaten und 300 ml Wasser mit einem Brühwürfel dazugeben.'),
   S('Laat 15 minuten zachtjes koken en pureer de helft als je hem dikker wilt.','Simmer for 15 minutes and blend half if you like it thicker.','15 Minuten leise kochen lassen und die Hälfte pürieren, wenn du sie dicker magst.'),
   S('Eet de soep met een sneetje volkorenbrood.','Eat the soup with a slice of wholemeal bread.','Die Suppe mit einer Scheibe Vollkornbrot essen.')]),
  Rc('kikkererwtensalade',['Kikkererwtensalade met komkommer en tomaat','Chickpea salad with cucumber and tomato','Kichererbsensalat mit Gurke und Tomate'],10,true,{'kikkererwten':200,'komkommer':100,'tomaat':100,'ui':25,'olijfolie':10},[
   S('Spoel de kikkererwten af en laat ze uitlekken.','Rinse the chickpeas and let them drain.','Die Kichererbsen abspülen und abtropfen lassen.'),
   S('Snijd komkommer, tomaat en een beetje rode ui klein.','Chop the cucumber, tomato and a little red onion.','Gurke, Tomate und etwas rote Zwiebel klein schneiden.'),
   S('Meng alles met de olie, citroensap, peper en zout.','Mix everything with the oil, lemon juice, pepper and salt.','Alles mit Öl, Zitronensaft, Pfeffer und Salz mischen.')]),
  Rc('boerenkool-gehakt',['Boerenkoolstamppot met mager gehakt','Kale mash with lean minced beef','Grünkohl-Stampf mit magerem Hack'],35,true,{'aardappelen':250,'boerenkool':150,'rundergehakt':100,'halfvolle-melk':50},[
   S('Kook de aardappelen 10 minuten, leg de boerenkool erop en kook nog 10 minuten.','Boil the potatoes for 10 minutes, put the kale on top and cook for another 10 minutes.','Die Kartoffeln 10 Minuten kochen, den Grünkohl darauflegen und weitere 10 Minuten kochen.'),
   S('Bak intussen het gehakt rul met peper en paprikapoeder.','Meanwhile fry the mince until crumbly with pepper and paprika.','Inzwischen das Hack mit Pfeffer und Paprikapulver krümelig braten.'),
   S('Giet af en stamp met de warme melk tot een smeuïge stamppot.','Drain and mash with the warm milk until smooth.','Abgießen und mit der warmen Milch zu einem cremigen Stampf zerstampfen.'),
   S('Schep het gehakt erdoor of erover.','Stir the mince through or put it on top.','Das Hack unterheben oder darauf geben.')]),
  Rc('hutspot-kip',['Hutspot met kipfilet','Hotchpotch with chicken breast','Hutspot mit Hähnchenbrust'],35,true,{'aardappelen':200,'wortel':150,'ui':75,'kipfilet':120},[
   S('Kook aardappelen, wortel en ui samen in 20 minuten gaar.','Boil the potatoes, carrot and onion together for 20 minutes until soft.','Kartoffeln, Karotten und Zwiebel zusammen 20 Minuten weich kochen.'),
   S('Bak de kipfilet in een pan met wat peper en zout gaar.','Fry the chicken breast in a pan with some pepper and salt until cooked.','Die Hähnchenbrust in einer Pfanne mit etwas Pfeffer und Salz durchbraten.'),
   S('Giet de groente af, stamp grof en eet het met de kip.','Drain the vegetables, mash roughly and eat with the chicken.','Das Gemüse abgießen, grob stampfen und mit dem Hähnchen essen.')]),
  Rc('zuurkool-tempeh',['Zuurkoolstamppot met tempeh','Sauerkraut mash with tempeh','Sauerkraut-Stampf mit Tempeh'],30,true,{'aardappelen':250,'zuurkool':150,'tempeh':100,'olijfolie':5},[
   S('Kook de aardappelen in 20 minuten gaar; verwarm de zuurkool in een pannetje.','Boil the potatoes for 20 minutes; warm the sauerkraut in a small pan.','Die Kartoffeln 20 Minuten kochen; das Sauerkraut in einem kleinen Topf erwärmen.'),
   S('Snijd de tempeh in blokjes en bak ze goudbruin in de olie.','Dice the tempeh and fry it golden brown in the oil.','Den Tempeh würfeln und im Öl goldbraun braten.'),
   S('Stamp de aardappelen met een scheutje kookvocht en meng de zuurkool erdoor.','Mash the potatoes with a splash of cooking water and mix in the sauerkraut.','Die Kartoffeln mit etwas Kochwasser stampfen und das Sauerkraut untermischen.'),
   S('Leg de tempeh erop.','Put the tempeh on top.','Den Tempeh darauflegen.')]),
  Rc('spinaziestamppot-ei',['Spinaziestamppot met gekookt ei','Spinach mash with boiled egg','Spinat-Stampf mit gekochtem Ei'],30,true,{'aardappelen':250,'spinazie':150,'ei':110,'halfvolle-melk':50},[
   S('Kook de aardappelen in 20 minuten gaar en kook de eieren 8 minuten.','Boil the potatoes for 20 minutes and the eggs for 8 minutes.','Die Kartoffeln 20 Minuten und die Eier 8 Minuten kochen.'),
   S('Stamp de aardappelen met de warme melk.','Mash the potatoes with the warm milk.','Die Kartoffeln mit der warmen Milch stampfen.'),
   S('Roer de rauwe spinazie erdoor; die slinkt vanzelf. Breng op smaak met nootmuskaat.','Stir in the raw spinach; it wilts by itself. Season with nutmeg.','Den rohen Spinat unterrühren; er fällt von selbst zusammen. Mit Muskat abschmecken.'),
   S('Eet het met de gehalveerde eieren.','Eat it with the halved eggs.','Mit den halbierten Eiern essen.')]),
  Rc('kip-rijst-broccoli',['Kip met rijst en broccoli','Chicken with rice and broccoli','Hähnchen mit Reis und Brokkoli'],25,true,{'kipfilet':130,'rijst':180,'broccoli':150,'olijfolie':5},[
   S('Kook de rijst volgens de verpakking.','Cook the rice as the package says.','Den Reis nach Packungsangabe kochen.'),
   S('Snijd de kip in blokjes en bak ze gaar in de olie met peper, zout en paprikapoeder.','Dice the chicken and fry it in the oil with pepper, salt and paprika until cooked.','Das Hähnchen würfeln und im Öl mit Pfeffer, Salz und Paprikapulver durchbraten.'),
   S('Kook of stoom de broccoli 5 minuten en eet alles samen.','Boil or steam the broccoli for 5 minutes and eat everything together.','Den Brokkoli 5 Minuten kochen oder dämpfen und alles zusammen essen.')]),
  Rc('zalm-zoete-aardappel',['Zalm met zoete aardappel en sperziebonen','Salmon with sweet potato and green beans','Lachs mit Süßkartoffel und grünen Bohnen'],30,false,{'zalm':125,'zoete-aardappel':200,'sperziebonen':150,'olijfolie':5},[
   S('Snijd de zoete aardappel in blokjes, meng met de olie en rooster 25 minuten op 200 °C.','Dice the sweet potato, toss with the oil and roast for 25 minutes at 200 °C.','Die Süßkartoffel würfeln, mit dem Öl mischen und 25 Minuten bei 200 °C rösten.'),
   S('Leg de zalm de laatste 12 minuten bij de aardappel in de oven.','Add the salmon to the oven for the last 12 minutes.','Den Lachs für die letzten 12 Minuten mit in den Ofen legen.'),
   S('Kook de sperziebonen in 6 minuten beetgaar.','Boil the green beans for 6 minutes until just tender.','Die grünen Bohnen 6 Minuten bissfest kochen.')]),
  Rc('kabeljauw-aardappel-wortel',['Kabeljauw met aardappelen en worteltjes','Cod with potatoes and carrots','Kabeljau mit Kartoffeln und Karotten'],25,false,{'kabeljauw':150,'aardappelen':250,'wortel':150,'olijfolie':10},[
   S('Kook de aardappelen en de wortel in 15 tot 20 minuten gaar.','Boil the potatoes and carrots for 15 to 20 minutes until soft.','Die Kartoffeln und Karotten 15 bis 20 Minuten weich kochen.'),
   S('Dep de vis droog, bestrooi met peper en zout en bak hem 3 minuten per kant in de olie.','Pat the fish dry, season with pepper and salt and fry for 3 minutes on each side in the oil.','Den Fisch trocken tupfen, mit Pfeffer und Salz würzen und je Seite 3 Minuten im Öl braten.'),
   S('Eet het samen, eventueel met wat citroen.','Eat it together, with a little lemon if you like.','Zusammen essen, nach Wunsch mit etwas Zitrone.')]),
  Rc('pasta-bolognese',['Volkoren pasta bolognese','Wholewheat pasta bolognese','Vollkornnudeln Bolognese'],25,true,{'volkoren-pasta':200,'rundergehakt':100,'tomatenblokjes':150,'ui':50,'champignons':75},[
   S('Kook de pasta volgens de verpakking.','Cook the pasta as the package says.','Die Nudeln nach Packungsangabe kochen.'),
   S('Bak het gehakt rul met de gesnipperde ui en de gesneden champignons.','Fry the mince until crumbly with the chopped onion and sliced mushrooms.','Das Hack mit der gehackten Zwiebel und den geschnittenen Champignons krümelig braten.'),
   S('Voeg de tomatenblokjes en Italiaanse kruiden toe en laat 10 minuten pruttelen.','Add the chopped tomatoes and Italian herbs and simmer for 10 minutes.','Die gehackten Tomaten und italienische Kräuter dazugeben und 10 Minuten köcheln lassen.'),
   S('Schep de saus over de pasta.','Spoon the sauce over the pasta.','Die Soße über die Nudeln geben.')]),
  Rc('linzenbolognese',['Pasta met linzenbolognese','Pasta with lentil bolognese','Nudeln mit Linsen-Bolognese'],25,true,{'volkoren-pasta':200,'linzen':150,'tomatenblokjes':150,'ui':50,'wortel':75},[
   S('Kook de pasta volgens de verpakking.','Cook the pasta as the package says.','Die Nudeln nach Packungsangabe kochen.'),
   S('Fruit de ui en de geraspte wortel 4 minuten in een scheutje water of bouillon.','Soften the onion and grated carrot for 4 minutes in a splash of water or stock.','Zwiebel und geriebene Karotte 4 Minuten in etwas Wasser oder Brühe dünsten.'),
   S('Voeg linzen, tomatenblokjes en Italiaanse kruiden toe en laat 10 minuten pruttelen.','Add the lentils, chopped tomatoes and Italian herbs and simmer for 10 minutes.','Linsen, gehackte Tomaten und italienische Kräuter dazugeben und 10 Minuten köcheln lassen.'),
   S('Meng de saus met de pasta.','Mix the sauce with the pasta.','Die Soße mit den Nudeln mischen.')]),
  Rc('chili-sin-carne',['Chili sin carne met rijst','Chili sin carne with rice','Chili sin Carne mit Reis'],30,true,{'kidneybonen':150,'rijst':150,'tomatenblokjes':150,'paprika':100,'ui':50},[
   S('Kook de rijst volgens de verpakking.','Cook the rice as the package says.','Den Reis nach Packungsangabe kochen.'),
   S('Bak ui en paprika 5 minuten met komijn, paprikapoeder en een snufje chilipoeder.','Fry the onion and pepper for 5 minutes with cumin, paprika and a pinch of chilli powder.','Zwiebel und Paprika 5 Minuten mit Kreuzkümmel, Paprikapulver und einer Prise Chilipulver braten.'),
   S('Voeg de bonen en tomatenblokjes toe en laat 15 minuten pruttelen.','Add the beans and chopped tomatoes and simmer for 15 minutes.','Bohnen und gehackte Tomaten dazugeben und 15 Minuten köcheln lassen.'),
   S('Eet de chili met de rijst.','Eat the chili with the rice.','Das Chili mit dem Reis essen.')]),
  Rc('tofu-roerbak',['Roerbak met tofu, groente en rijst','Stir-fry with tofu, vegetables and rice','Pfannengericht mit Tofu, Gemüse und Reis'],20,false,{'tofu':150,'rijst':150,'paprika':100,'broccoli':100,'olijfolie':10},[
   S('Kook de rijst volgens de verpakking.','Cook the rice as the package says.','Den Reis nach Packungsangabe kochen.'),
   S('Dep de tofu droog, snijd in blokjes en bak hem krokant in de olie.','Pat the tofu dry, dice it and fry until crisp in the oil.','Den Tofu trocken tupfen, würfeln und im Öl knusprig braten.'),
   S('Roerbak paprika en broccoli 4 minuten mee en maak af met sojasaus en knoflook.','Stir-fry the pepper and broccoli for 4 minutes and finish with soy sauce and garlic.','Paprika und Brokkoli 4 Minuten mitbraten und mit Sojasoße und Knoblauch abschmecken.')]),
  Rc('couscous-kikkererwten',['Couscous met kikkererwten en paprika','Couscous with chickpeas and pepper','Couscous mit Kichererbsen und Paprika'],15,true,{'couscous':150,'kikkererwten':125,'paprika':100,'komkommer':75,'olijfolie':10},[
   S('Giet kokend water met een bouillonblokje over de couscous en laat 5 minuten staan.','Pour boiling water with a stock cube over the couscous and leave for 5 minutes.','Kochendes Wasser mit einem Brühwürfel über den Couscous gießen und 5 Minuten stehen lassen.'),
   S('Snijd paprika en komkommer in blokjes en spoel de kikkererwten af.','Dice the pepper and cucumber and rinse the chickpeas.','Paprika und Gurke würfeln und die Kichererbsen abspülen.'),
   S('Maak de couscous los met een vork en meng alles met de olie en citroensap.','Fluff the couscous with a fork and mix everything with the oil and lemon juice.','Den Couscous mit einer Gabel auflockern und alles mit Öl und Zitronensaft mischen.')]),
  Rc('bloemkoolcurry',['Bloemkoolcurry met kikkererwten','Cauliflower curry with chickpeas','Blumenkohl-Curry mit Kichererbsen'],30,false,{'bloemkool':200,'kikkererwten':125,'kokosmelk':100,'rijst':150,'ui':50},[
   S('Kook de rijst volgens de verpakking.','Cook the rice as the package says.','Den Reis nach Packungsangabe kochen.'),
   S('Fruit de ui met 1 eetlepel kerriepoeder en voeg de bloemkoolroosjes toe.','Soften the onion with 1 tablespoon of curry powder and add the cauliflower florets.','Die Zwiebel mit 1 Esslöffel Currypulver anschwitzen und die Blumenkohlröschen dazugeben.'),
   S('Giet de kokosmelk en een scheut water erbij en laat 12 minuten zachtjes koken.','Pour in the coconut milk and a splash of water and simmer for 12 minutes.','Kokosmilch und etwas Wasser dazugießen und 12 Minuten leise kochen lassen.'),
   S('Roer de kikkererwten erdoor, warm 3 minuten mee en eet met de rijst.','Stir in the chickpeas, heat for 3 minutes and eat with the rice.','Die Kichererbsen unterrühren, 3 Minuten mit erwärmen und mit dem Reis essen.')]),
  Rc('eieren-tomatensaus',['Eieren in tomatensaus met brood','Eggs in tomato sauce with bread','Eier in Tomatensoße mit Brot'],20,true,{'ei':110,'tomatenblokjes':200,'paprika':100,'ui':50,'olijfolie':5,'volkorenbrood':70},[
   S('Fruit ui en paprika 5 minuten in de olie.','Soften the onion and pepper in the oil for 5 minutes.','Zwiebel und Paprika 5 Minuten im Öl anschwitzen.'),
   S('Voeg tomatenblokjes, komijn en paprikapoeder toe en laat 5 minuten pruttelen.','Add the chopped tomatoes, cumin and paprika and simmer for 5 minutes.','Gehackte Tomaten, Kreuzkümmel und Paprikapulver dazugeben und 5 Minuten köcheln lassen.'),
   S('Maak twee kuiltjes, breek de eieren erin en laat ze met de deksel op de pan 6 minuten garen.','Make two hollows, crack the eggs into them and cook with the lid on for 6 minutes.','Zwei Mulden machen, die Eier hineinschlagen und mit Deckel 6 Minuten garen.'),
   S('Eet het met het brood.','Eat it with the bread.','Mit dem Brot essen.')])
 ]);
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
 const FILTERS=Object.freeze(['goedkoop','vegan','vega','snel','eiwit']);
 const filter=(list,on)=>!on||!on.length?list:list.filter(r=>{const t=tags(r);return on.every(x=>t.includes(x));});
 // One portion as one diary entry: values per 100 g of the dish (the store's food_add rules).
 function logItem(r,lang){
  const n=nutrition(r),per=x=>r1(x/n.grams*100);
  return {name:r.name[lang]||r.name[0],grams:n.grams,kcal:Math.round(n.kcal/n.grams*100),protein:per(n.protein),carbs:per(n.carbs),fat:per(n.fat)};
 }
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
  f_goedkoop:['Goedkoop','Budget','Günstig'],f_vegan:['Vegan','Vegan','Vegan'],f_vega:['Vegetarisch','Vegetarian','Vegetarisch'],f_snel:['Snel (≤ 15 min)','Quick (≤ 15 min)','Schnell (≤ 15 Min.)'],f_eiwit:['Veel eiwit','High protein','Viel Eiweiß'],
  none:['Geen recept met deze filters. Zet er eentje uit.','No recipe with these filters. Turn one off.','Kein Rezept mit diesen Filtern. Schalte einen aus.'],
  more:['Meer recepten ({n})','More recipes ({n})','Mehr Rezepte ({n})'],less:['Minder tonen','Show less','Weniger zeigen'],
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
 const SHOW=6,GROUPS=['groente','koeling','brood','voorraad'];
 function section(c){
  const {h}=c,m=c.mem('recepten');m.on=m.on||[];
  const box=h('section',{class:'kaart recepten','aria-labelledby':'rc-titel'},h('h2',{class:'vraag',id:'rc-titel',style:'margin:0'},t(c,'title')),h('p','label',t(c,'lead')));
  box.append(h('div',{class:'chips rc-filters',role:'group','aria-label':t(c,'title')},...FILTERS.map(f=>h('button',{type:'button','aria-pressed':String(m.on.includes(f)),
   on:{click:()=>{m.on=m.on.includes(f)?m.on.filter(x=>x!==f):[...m.on,f];m.all=false;c.rerender();}}},t(c,'f_'+f)))));
  const list=filter(RECIPES,m.on);
  if(!list.length)box.append(h('p','leeg',t(c,'none')));
  const shown=m.all?list:list.slice(0,SHOW);
  for(const r of shown){
   const n=nutrition(r),open=m.open===r.id;
   box.append(h('div',{class:'rc-recept'+(open?' open':'')},
    h('button',{type:'button',class:'rc-kop','aria-expanded':String(open),on:{click:()=>{m.open=open?null:r.id;m.portions=1;c.rerender();}}},
     h('span','t',h('b',null,r.name[c.lang]),h('span','label',t(c,'min',{n:r.min})+' · '+n.kcal+' kcal · '+K(n.protein)+' g '+t(c,'protein'))),c.icon('pijl','chev')),
    open?detail(c,r,n,m):null));
  }
  if(list.length>SHOW)box.append(h('button',{type:'button',class:'link',on:{click:()=>{m.all=!m.all;c.rerender();}}},m.all?t(c,'less'):t(c,'more',{n:list.length-SHOW})));
  return box;
 }
 const K=x=>String(Math.round(x));
 function detail(c,r,n,m){
  const {h}=c,busy=m.busy===r.id;
  const macro=(k,v)=>h('div',null,h('b',null,(k==='kcal'?String(v):K(v)+' g')),h('span','label',k==='kcal'?'kcal':t(c,k)));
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
    const ok=await c.food.add(it,it.grams);m.busy=null;if(ok)c.toast(t(c,'added',{n:it.name}));else{c.toast(c.K.W.notSaved[c.lang],true);c.rerender();}}}},c.icon('plus'),t(c,'addToday')),
   h('p',{class:'label',style:'margin:12px 0 6px'},t(c,'portions')),
   h('div',{class:'chips',role:'group','aria-label':t(c,'portions')},...[1,2,3,4].map(p=>h('button',{type:'button','aria-pressed':String((m.portions||1)===p),on:{click:()=>{m.portions=p;c.rerender();}}},String(p)))),
   h('button',{type:'button',class:'knop rand',style:'margin-top:10px',disabled:busy?'':null,on:{click:async()=>{
    m.busy=r.id;c.rerender();let ok=false;try{const res=await c.req('member_shop_add',{recipe:r.id,portions:m.portions||1});ok=!!res?.ok;if(ok)c.d.member=res;}catch{}
    m.busy=null;if(ok){c.mem('boodschappen').open=true;c.toast(t(c,'listed'));}else c.toast(c.K.W.notSaved[c.lang],true);c.rerender();}}},c.icon('lijn'),t(c,'toList')));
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
 return Object.freeze({INGR,RECIPES,FILTERS,SHOP,T,byId,nutrition,tags,filter,logItem,itemsFor,amountText,check,apply,view,section,listCard});
});
