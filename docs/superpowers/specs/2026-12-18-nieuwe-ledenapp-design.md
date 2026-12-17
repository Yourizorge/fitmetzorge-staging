# Nieuwe leden-app (ontwerp)

Datum: 2026-12-18. Lokale staging-app (`_offline/phase6e_server_v1`), branch `claude/staging-samen`.
Goedgekeurd door Youri op basis van 10 vergelijkingsfoto's (`docs/screens/ledenapp-voorstel/`):
"Top ik vindt het geweldig!! doe dit zo maken hoe de fotos eruit zien" en daarna "Alles in één keer".

## Waarom
De huidige leden-app is een lange, technische formulier-app met ontwikkelaarstekst. Leden moeten een app
krijgen die eruitziet als de FitMetZorge-website (fjord-kleuren, Zilla Slab + Figtree, pill-knoppen,
afgeronde kaarten, schuine "piste") en die met één hand op de telefoon makkelijk werkt.

## Doelen
- Een nieuw schermvullend leden-scherm, precies zoals de mockups `ontwerp/app.html`:
  Vandaag, Training (+ training bezig), Voeding, Herstel, Voortgang, Profiel, Youri AI, Chat met Youri.
- Onderbalk met 5 plekken: Vandaag, Training, **Youri AI** (ronde knop met Youri's foto + sterretje, midden),
  Voeding, Voortgang. Herstel via Vandaag/Voortgang. Profiel achter de ronde letter rechtsboven.
- Nieuw bijhouden: water (glazen/ml), stappen (zelf invoeren), spierpijn (0–10), gewicht en maten
  (gewicht, taille, borst, heup) door het lid zelf.
- Barcode scannen in Voeding: camera (BarcodeDetector van de browser) of code intypen; zoekt in de
  bestaande voedingsbron (`nutrition_read` mode `barcode`).
- Youri AI-chat: chatvorm rond de bestaande vaste-regel-voorstellen (`youri_day_*`): weinig tijd, laag
  herstel, andere spullen, training gemist. Typen of inspreken (spraak naar tekst van de browser).
  Altijd voorstel + lid kiest ("Gebruik deze versie" / "Aanpassen"). Zonder Youri AI-abonnement: uitleg +
  "Probeer 30 dagen gratis" (bestaande `billing_trial_start`).
- Chat met Youri (de echte persoon): alleen voor PT-klanten (actieve coach-relatie). Lid stuurt tekst;
  Youri leest en antwoordt in het eigenaar-menu (nieuwe pagina "Berichten"). Lid krijgt een melding.
- Oude schermen blijven bereikbaar via Profiel → "Uitgebreide weergave" (voor intake, plan-voorstel,
  historie, herstellen, export), zodat er niets verdwijnt.

## Niet-doelen
- Geen echte AI/LLM, geen API-sleutels, geen externe productdatabase (Open Food Facts e.d. pas na Youri's ja).
- Geen automatische stappen uit de telefoon (een web-app kan de stappenteller niet lezen): handmatig.
- Geen e-mail. Geen wijziging aan appfmz/productie. Geen push naar GitHub.

## Anti-doelen
- Knoppen die niets doen. Ontwikkelaarstekst ("synthetisch", ids, versies) zichtbaar voor leden.
- Iets wat de oude app kapotmaakt: de bestaande tests (3377) moeten groen blijven.

## Aanpak (gekozen)
1. **Nieuw scherm bovenop de bestaande app (gekozen).** Zoals het eigenaar-menu: `member_v1/ui.js` legt een
   schermvullende laag over de oude app, leest `current/views` en schrijft via de bestaande `act()` en
   `/api/extensions`. Alle controles (CSRF, versie, readback) blijven werken. Nieuwe gegevens in een eigen
   module `member_v1` met eigen PostgreSQL-schema, net als `achieve_v1`.
2. De oude `ui.js` herschrijven: te riskant (zeer veel tests en readback-logica).
3. Een aparte nieuwe app: dubbel werk, twee logins.

## Gegevens (member_v1)
Eén JSON-document per lid (sleutel = actor-uuid), schema `fmz_member_local`:
`{revision, water:{dag:ml}, steps:{dag:aantal}, sore:{dag:0..10}, body:[{day,weight,waist,chest,hips}],
goals:{water:ml, steps:aantal}, messages:[{id,from:'lid'|'youri',text,at,seen}]}`.
Limieten: 400 dagen per tracker, 400 metingen, 1000 berichten (oudste eruit), tekst ≤ 1000 tekens.
Water 0..10000 ml per dag, stappen 0..100000, gewicht 20..400 kg, maten 20..300 cm.

## Operaties
Lid: `member_read`, `member_water` {day,ml}, `member_steps` {day,steps}, `member_sore` {day,value},
`member_body` {day,weight,waist,chest,hips} (null mag behalve gewicht óf één maat), `member_goals` {water,steps},
`member_chat_read`, `member_chat_send` {text} (alleen PT-klant, anders `no_relation`), `member_chat_seen`.
Eigenaar: `member_chat_list`, `member_chat_thread` {member}, `member_chat_reply` {member,text}.
Antwoord van Youri → melding voor het lid via `achieve.notice` (categorie afspraak, titel "Bericht van Youri").
Nieuw bericht van lid → telt mee in het eigenaar-dashboard ("N nieuwe berichten").

## Wat aan de bouwer is overgelaten
Exacte opmaak per kaart volgt `ontwerp/app.html`; teksten in NL/EN/DE.
