# Youri AI als personal trainer in de hele app — ontwerp (16 december 2026)

Status: **ONTWERP + eerste bouwstap (lokaal, synthetisch)**. Dit document is geen
owner-acceptatie, geen release en geen toestemming voor echte AI-aanroepen.
Alles wat hier gebouwd is draait alleen in de lokale preview met nepgegevens.

Lezers: Youri (eigenaar, personal trainer) voor de hoofdstukken 1–13; ontwikkelaars
voor de technische bijlage (hoofdstuk 14).

---

## 1. In het kort

Youri AI moet aanvoelen als een echte personal trainer die overal in de app
meedenkt. Dat betekent:

- **Meedenken op elk scherm.** Youri AI kijkt (met toestemming) naar wat je plant,
  doet, eet en hoe je herstelt. Ziet hij een kans of een probleem, dan biedt hij
  hulp aan.
- **Altijd een voorstel, jij beslist.** Youri AI verandert nooit zelf iets. Hij doet
  een voorstel met uitleg; het lid bevestigt of weigert. Bij leden met een eigen
  trainer (Route A) keurt de trainer grotere wijzigingen eerst goed.
- **Motiveren zonder te pushen.** Korte, persoonlijke berichten in de app en als
  pushmelding op de telefoon, binnen strikte limieten die het lid zelf instelt.
- **"Weinig tijd vandaag".** Het lid zegt hoeveel minuten hij heeft; Youri AI
  houdt de belangrijkste oefeningen over en legt per oefening uit waarom.
  **Deze functie is als eerste stap gebouwd** (zie hoofdstuk 8 en de bijlage).
- **Veilig en eerlijk.** Geen diagnoses, geen medicatie-advies, nooit zwaarder dan
  het plan, en bij gezondheidsklachten stopt Youri AI met trainingsvoorstellen.
- **Alleen voor wie ervoor betaalt.** Persoonlijke Youri AI hoort bij AI Coach, de
  proefperiode van 30 dagen of Personal Coaching. Gratis gebruikers krijgen af en
  toe een algemene tip zonder AI-kosten.

## 2. Besluiten van de owner (16 december 2026)

Deze punten zijn door Youri besloten (doorgegeven via de coördinator in de chat)
en gelden als vastgesteld:

| # | Besluit |
|---|---------|
| OB-1 | **Autonomie:** Youri AI doet altijd een **voorstel**; het lid bevestigt. Bij PT-klanten (Route A) moeten grotere wijzigingen (nieuw schema, progressie) eerst door de trainer worden goedgekeurd. Ook aanpassingen voor één dag zijn voorstellen en worden nooit automatisch toegepast. |
| OB-2 | **Meldingskanalen:** in de app **en** pushmeldingen op de telefoon (PWA web push). **Geen e-mail.** |
| OB-3 | **Toon:** zoals Youri zelf coacht: persoonlijk, eerlijk en direct, met een topsportmentaliteit die haalbaar blijft. Motiverend zonder te pushen. In de taal die het lid kiest (NL/EN/DE). |
| OB-4 | **Gratis gebruikers:** af en toe een niet-persoonlijke Youri AI-tip met een knop "probeer 30 dagen gratis". Voor gratis gebruikers geen echte LLM-kosten. Persoonlijke AI alleen met AI Coach, de proefperiode of Personal Coaching. |
| OB-5 | **Meldingslimieten (sluit V3):** kanalen alleen in de app + pushmelding op de telefoon (PWA web push), geen e-mail. **Maximaal 3 Youri AI-meldingen per lid per lokale dag**, over alle categorieën samen. **Stille uren 22:00–07:00** lokale tijd. Een expliciete tijdzone van het lid is verplicht; zonder tijdzone wordt niets ingepland. De bestaande regels blijven: per categorie uit te zetten, maximaal één per categorie per lokale dag, standaard alles uit tot het lid het aanzet, klokwissel-gaten en dubbele tijden worden niet stilzwijgend verschoven. |
| OB-6 | **Hulpaanbod in de app (sluit V3):** mag vaker verschijnen dan meldingen, maar er is **maximaal één tegelijk zichtbaar**, altijd met een knop **"Niet nu"**. |
| OB-7 | **Toon van meldingen:** zoals Youri coacht: persoonlijk, eerlijk, direct, motiverend zonder te pushen; NL/EN/DE. |
| OB-8 | **Gratis tip (sluit V4):** maximaal **1 niet-persoonlijke tip per dag**, **alleen op Vandaag**, wegklikbaar. Na **3 keer wegklikken een week rust**. **Geen push** voor gratis tips. Met een knop **"Probeer 30 dagen gratis"**; die start nog geen echte proefperiode (er is nog geen koppeling met een toegangsuitgever) en wordt getoond als duidelijk niet-werkend voorbeeld. |

Eerdere vastgestelde regels blijven gelden. De belangrijkste:

- **Aanbieder en modellen.** OpenAI is de enige aanbieder. Er zijn twee vaste routes: `gpt-5.6-luna` (normaal) en `gpt-5.6-terra` (complex). Er is geen automatische terugval op een ander model (Decision 0035).
- **Technische eisen.** `store:false` en sleutels alleen op de server (PHASE6B, Decision 0007).
- **Testbudget.** Maximaal EUR 5 voor synthetische tests.
- **Budget per AI-gebruiker per maand.** EUR 3 inbegrepen, een waarschuwing bij 80% en een harde stop bij EUR 4 (PHASE6A).
- **Toestemming.** Aparte toestemmingen met versienummer en alleen voor volwassenen (18+) (PHASE6A, Decision 0036).
- **Privé-chat.** De privé-chat is nooit zichtbaar voor trainers (Decision 0033/0036).
- **Geen medisch advies.** Geen diagnose en geen medicatieadvies. Bij gezondheidsklachten volgt een harde stop (Decision 0033, PHASE6E0 D1–D12).
- **Route A.** Geen goedkeuring van de trainer betekent geen planwijziging (Decision 0046). Youri AI mag voor Route A niet zelf een regel kiezen (Decision 0047 W1).
- **Herinneringen (OWNER_DECISIONS_20261203).**
  - Er zijn drie categorieën: training, voeding en check-in. Elke categorie is apart uit te zetten.
  - Per categorie is er maximaal één herinnering per lokale kalenderdag.
  - Er is een expliciete tijdzone nodig. Zonder betrouwbare zone wordt niets ingepland.
  - Standaard staat alles uit.

## 3. Wat er al bestaat (inventaris)

| Onderdeel | Waar | Status |
|---|---|---|
| Youri AI Edge-functie (provider-contract, OpenAI-adapter, mock, 6B/6C/6D-handlers) | `supabase/functions/youri-ai/*` | Gebouwd en getest. Echte leden zijn geblokkeerd tot de privacy-poort open is (ZDR, DPA, DPIA, EU-route). De testvlag staat uit. Van het testbudget is EUR 4,99 over. |
| Privé AI-chat (6C) | `assets/phase6c-private-ai-chat.js`, `docs/PHASE6C_PRIVATE_AI_CHAT.md` | Bevroren. Er is een aparte toestemming voor de privé-chat, de chat is nooit leesbaar voor trainers en er is een harde stop bij gezondheidssignalen. |
| Analyses (6D: dag, na training, week) | `phase6d-handler.ts`, Decision 0038 | Contract klaar. Luna voor dag- en trainingsanalyses, Terra voor de weekanalyse. |
| Proactieve signalen en opties (6E-13/14) | `proactive-signals-demo/`, `docs/PHASE6E13_*`, `PHASE6E14_*` | Geaccepteerd en bevroren, alleen offline/synthetisch. Er is maximaal één actueel signaal, zonder push. |
| Kandidaat-app (Vandaag, Training, Voeding, Herstel, Voortgang, Account) | `_offline/phase6e_server_v1/` (`domain.cjs`, `panels.js`, `ui.js`, extensies) | Lokale synthetische kandidaat. Bevat het proposal → bevestigen → toepassen-patroon met Route A-goedkeuring van de trainer. |
| Herinneringsregels en meldingen in de app | `reminder_policy.cjs`, `reminder_ui.js`, `outbox.py` | De synthetische regels zijn geaccepteerd. Er is nog geen echte push- of achtergrondbezorging. |
| Toegangsregels (Free/Pro/AI, proefperiode van 30 dagen) | `access_policy.cjs`, `account_center.cjs`, `parallel_access_v1/adapter.cjs` | Alleen-lezen projectie. Een onbekende bron betekent UNKNOWN, nooit gratis toegang. Deze code maakt nooit zelf een proefperiode of betaling aan. |
| Avatar | `assets/youri-ai-avatar-3d-v3-256.webp` | Goedgekeurd beeld, nu gebruikt op de Youri AI-kaart. |
| **Nieuw: "Weinig tijd vandaag"** | `_offline/phase6e_server_v1/youri_ai_v1/` | **Stap 1 van dit ontwerp. Gebouwd en getest; alleen lokaal en synthetisch.** |

## 4. Basisprincipes voor Youri AI overal in de app

1. **Voorstel → bevestigen (→ trainer bij Route A).** Elke actie die iets aan je training, voeding of planning verandert, is een voorstel met een duidelijke knop "Ja" en "Nee". Niets gebeurt vanzelf (OB-1).
2. **Nooit zwaarder dan je plan zonder jouw ja.**
   - Aanpassingen voor één dag mogen alleen gelijk blijven of lichter worden.
   - Zwaarder maken (progressie) is altijd een apart voorstel.
   - Bij PT-klanten moet de trainer progressie eerst goedkeuren.
3. **Uitleg bij elk voorstel.** Kort en in de toon van Youri: wat verandert er, waarom, en wat blijft gelijk.
4. **Veiligheid boven alles.** Meldt het lid een gezondheidsklacht, dan doet Youri AI geen trainingsvoorstellen meer. Hij verwijst naar hulp (112 bij nood) en stelt geen diagnose.
5. **Privacy.**
   - Youri AI gebruikt alleen gegevens van het lid zelf, alleen wat nodig is, en alleen met de juiste toestemming.
   - De privé-chat gaat nooit naar de trainer.
   - Een trainer krijgt hooguit beperkte samenvattingen, en alleen met aparte toestemming.
6. **Toegang wordt op de server gecontroleerd.** Is de toegang onbekend of verlopen, dan staat Youri AI op slot. Er wordt nooit stilzwijgend toegang gegeven.
7. **Eerst vaste regels, AI alleen waar het iets toevoegt.**
   - Rekenen, plannen, limieten en veiligheid doet de app met vaste, testbare regels.
   - Het taalmodel (LLM) helpt alleen met uitleg in gewone taal, gesprekken en samenvattingen.
   - Het taalmodel bepaalt nooit zelf de sets, het gewicht of de calorieën.

## 5. Wat Youri AI per onderdeel van de app doet

Per onderdeel: wat Youri AI doet, wat hij proactief aanbiedt en hoe het gebouwd
wordt. **D** = vaste regels in de app (geen AI-kosten). **LLM** = taalmodel op de
server, alleen met AI-toegang, toestemming en budget.

### 5.1 Vandaag
- **Dagkaart van Youri.** Wat staat er vandaag? Eén zin met de belangrijkste focus en één concrete actie. De inhoud komt uit vaste regels (D); de formulering kan later met Luna (LLM).
- **"Weinig tijd vandaag?"** **Gebouwd in stap 1** (D). Zie hoofdstuk 8.
- **Hulp aanbieden.** Voorbeelden:
  - "Je training staat nog open en het is al laat. Wil je een korte versie?"
  - "Je hebt je check-in nog niet gedaan."
  - Maximaal één aanbod tegelijk, en het lid kan het wegklikken (D).
- **Na de training.** Een korte, persoonlijke terugblik. Dit bestaat al als 6D-contract (LLM Luna).

### 5.2 Training
- **Voorbereiding.** Per oefening de doelen uit het schema (sets, herhalingen, RIR/RPE, rust), en "waarom deze oefening" (D).
- **Tijdens de training.** Rusttimer en invoer bestaan al. Youri AI geeft daarbij alleen een korte aanmoediging (D-teksten), geen nieuwe belasting.
- **Weinig tijd of geen apparatuur.** Het lid kan zijn training inkorten of oefeningen overslaan waarvoor de spullen ontbreken. **Gebouwd in stap 1** (D). Vervangende oefeningen kiezen is een open vraag (V8).
- **Gemiste sessie.** Youri AI stelt voor om de training te verplaatsen binnen de week, met het bestaande voorsteltype `reschedule_training` (D). Zie hoofdstuk 9.
- **Progressie.** Is iets een paar keer goed gelukt, dan stelt Youri AI een kleine stap omhoog voor, binnen de regels van het schema. Dat blijft altijd een voorstel. Bij Route A keurt de trainer het eerst goed (OB-1, Decision 0046).

### 5.3 Voeding
- **Aanbieden.**
  - Bijvoorbeeld: "Je eiwit blijft deze week achter. Wil je een alternatief uit je eigen lijst?"
  - Youri AI kiest daarbij alleen uit bestaande voedingsmiddelen, porties en ruilopties (D).
- **Geen nieuwe calorienormen.**
  - Een calorie-aanpassing is alleen mogelijk via het bestaande, begrensde voorsteltype: maximaal 10% en maximaal 300 kcal.
  - Het blijft altijd een voorstel.
  - Bij Route A keurt de trainer het eerst goed (Decision 0033 en 0046).
- **Uitleg in gewone taal.** Waarom een maaltijd past bij je doel (LLM Luna, optioneel).

### 5.4 Herstel en check-in
- **Herinnering voor de check-in.** Via de bestaande herinneringsregels (D).
- **Laag herstel** (slecht geslapen, veel stress).
  - Youri AI kan een **lichtere dag als voorstel** aanbieden. De vorm is dezelfde als bij "weinig tijd": minder sets, nooit zwaarder.
  - Er zijn nog geen drempelwaarden en de app verzint die niet zelf (Decision 0043/0044). Open vraag V6.
- **Gezondheidsklacht.** Harde stop voor trainingsvoorstellen. Youri AI verwijst naar hulp en gebruikt de bestaande veiligheidstekst. Er is geen diagnose en er wordt niets automatisch gedeeld (D, PHASE6E0 D1/D7).

### 5.5 Voortgang
- **Feiten zonder oorzaakclaims.** Bijvoorbeeld: "4 van 4 trainingen gedaan deze week." Dit bestaat al als vergelijkingsvenster en feitenlijst (D).
- **Wekelijkse terugblik.** Een persoonlijke samenvatting met één focuspunt voor volgende week (LLM Terra, bestaand 6D-weekcontract).
- **Mijlpalen en streaks.** Felicitatie in de app en, als het lid dat wil, een pushmelding (D).

### 5.6 Doelen
- **Bij het instellen.** Youri AI toetst of het doel haalbaar is, en zegt het eerlijk als een doel onrealistisch is (MASTER_BUILD_PLAN "Onboarding And Goal Engine"). De controle is D; de toelichting kan LLM zijn.
- **Onderweg.** Loopt het lid duidelijk achter of voor op het doel, dan stelt Youri AI een tussendoel of een aangepaste planning voor. Altijd als voorstel; bij Route A eerst goedkeuring van de trainer.

### 5.7 Account
- **Instellingen voor Youri AI.**
  - Toestemmingen: AI-verwerking, en apart de privé-chat.
  - Meldingen per categorie aan of uit, met tijdzone.
  - Hoe vaak Youri AI hulp mag aanbieden (open vraag V3).
- **Toegang en proefperiode.**
  - Status bekijken via de bestaande projectie.
  - De bestaande meldingen voor de proefperiode gaan 7 dagen en 1 dag voor het einde, en op de laatste dag.
  - Het lid kan zijn gegevens exporteren of verwijderen; dat blijft altijd mogelijk, ook zonder AI.

## 6. Proactieve hulp: "help aanbieden" zonder te storen

- **Wanneer.**
  - Youri AI biedt hulp aan bij een duidelijke aanleiding: een training die open staat, een gemiste sessie, een check-in die ontbreekt, een afwijking in herstel of voeding, of een mijlpaal.
  - Dit sluit aan op 6E-13/14: een nieuwe, complete bron geeft maximaal één actueel signaal.
- **Hoeveel.**
  - Maximaal één aanbod tegelijk per scherm.
  - Een weggeklikt aanbod komt niet terug zolang de aanleiding niet verandert.
  - Het exacte aantal per dag is een open vraag (V3).
- **Hoe.**
  - Een kaart met de avatar, één zin uitleg en twee knoppen: "Laat zien" en "Niet nu".
  - Pas bij "Laat zien" maakt Youri AI een voorstel. Pas bij "Ja" verandert er iets.
- **Wie.** Alleen leden met AI-toegang. Gratis gebruikers zien af en toe een algemene tip met de knop "probeer 30 dagen gratis" (OB-4). Die tip bevat geen persoonlijke gegevens en kost geen AI-geld.

## 7. Motivatie- en herinneringsmeldingen

- **Kanalen.** In de app en via web push op de telefoon. Geen e-mail (OB-2).
- **Bestaande regels blijven gelden.**
  - Per categorie apart uit te zetten.
  - Maximaal één melding per categorie per lokale kalenderdag.
  - Een expliciete IANA-tijdzone, anders wordt niets ingepland.
  - Standaard staat alles uit.
  - Gemiste meldingen worden niet ingehaald.
- **Inhoud van een melding.** Kort en persoonlijk, in de gekozen taal en in de toon van Youri (OB-3). Een melding bevat nooit medische of privé-chatinhoud (Decision 0048 K3).
  - Voorbeeld: "Je hebt vandaag 20 minuten? Dan pakken we de basis. Open de app voor je korte training."
- **Limieten (OB-5).** Maximaal 3 Youri AI-meldingen per lid per lokale dag over alle categorieën samen; stille uren 22:00–07:00 lokale tijd.
- **Teksten.**
  - Motivatieteksten komen standaard uit een vaste tekstenbank (D, geen AI-kosten). De concrete teksten moeten nog door Youri worden goedgekeurd (V11).
  - Een persoonlijke variant via Luna kan later, binnen het budget per lid.

### 7.1 Stap "meldingen" — gebouwd (lokaal, synthetisch)

**Categorieën** (elk apart aan/uit, standaard uit):

| Categorie | Wanneer | Wanneer niet |
|---|---|---|
| Training-herinnering | Op een dag met een training: 1 uur vóór het tijdstip van de afspraak, of 17:00 als alleen het weekschema de dag noemt. | Geen training vandaag; training al aantoonbaar gedaan. |
| Check-in | 20:00. | Check-in van vandaag al ingevuld. |
| Mijlpaal | Op het eerstvolgende kwartier nadat vandaag een nieuwe badge is gehaald (bestaande beloningen). | Geen nieuwe badge vandaag. |
| Motivatie | 08:30, één korte zin (trainingsdag of rustdag). | — |

**Regels (vaste code, getest).**
- Rangorde bij de daglimiet: training → check-in → mijlpaal → motivatie. Wat er al ingepland of bezorgd is, telt mee; een vierde categorie wordt "overgeslagen (daglimiet)".
- Valt een tijdstip in de stille uren, dan wordt het **overgeslagen**, niet verschoven. Een ingeplande melding wordt in de stille uren nooit bezorgd; na 2 uur of na middernacht heet hij "niet verstuurd" en wordt niet ingehaald.
- Tijdstippen die al voorbij zijn op het moment van plannen worden overgeslagen.
- Klokwissel: een tijdstip dat niet bestaat of twee keer voorkomt, wordt overgeslagen met die reden (het bestaande `reminder_policy.resolveLocal`).
- Wordt een categorie uitgezet, de tijdzone gewijzigd, de toegang/toestemming kwijtgeraakt of een gezondheidsklacht gemeld, dan worden nog niet bezorgde meldingen geannuleerd.
- **Ontbrekende gegevens zijn "onbekend", nooit "niet getraind".** Geen enkele tekst zegt of suggereert dat iemand iets heeft gemist. Tests controleren de tekstenbank op beschuldigende en medische woorden.
- **Alleen met AI-toegang** (proef, AI Coach, Personal Coaching — ook Route A). Onbekende toegang = geen persoonlijke meldingen.
- **Tijdzone** = de bestaande herinneringsvoorkeur (Herstel → "Herinneringen in deze app"). Op Account kiest het lid een zone; die wordt ingevuld in het bestaande formulier en het lid bevestigt in het bestaande controlevenster. Er is geen tweede tijdzonebron.

**Hulpaanbod (OB-6).** Op Vandaag maximaal één Youri-kaart: eerst een ongelezen bericht ("Gelezen"), anders één hulpaanbod ("Laat zien" / "Niet nu"): training staat open na 12:00 → korte versie; check-in staat expliciet open → naar Herstel. "Niet nu" verbergt dat aanbod voor die dag. Geen push.

**Gratis tip (OB-8).** Alleen voor leden zonder bevestigde AI-toegang, alleen op Vandaag, één vaste tip per lokale dag uit 7 algemene tips, "Wegklikken"; na 3 keer een week rust (dag 1–7 na de derde keer niets, dag 8 weer). Zonder tijdzone geldt voor deze in-app-limiet de UTC-kalenderdag (er wordt niets ingepland). De knop "Probeer 30 dagen gratis" is gemarkeerd als "voorbeeld · nog niet actief" en toont alleen uitleg; er wordt niets gestart, betaald of vrijgegeven.

**Push (lokaal klaar, niet echt verstuurd).**
- Service worker `youri_ai_v1/push_sw.js`, geserveerd op `/youri-push/sw.js` met een eigen scope `/youri-push/` (vervangt de bestaande offline-worker op `/` niet). Hij toont alleen meldingen (`push`-event en een lokaal `message`-event van de eigen pagina), heeft geen fetch-handler en opent bij klikken de app.
- "Dit apparaat aanmelden" vraagt browsertoestemming en registreert de worker. Zonder VAPID-sleutel (standaard) wordt een **lokaal gesimuleerd apparaat** opgeslagen. Met `FMZ_YOURI_TEST_VAPID=1` maakt de server bij het starten een wegwerp-P-256-testsleutelpaar in het geheugen; alleen de publieke sleutel wordt bewaard (de privésleutel wordt direct weggegooid, dus er kan niets echt verstuurd worden). Let op: `pushManager.subscribe` neemt dan contact op met de pushdienst van de browser; dat is daarom niet de standaard.
- Bij bezorging met push aan + aangemeld apparaat komt een rij in een **aparte push-outbox** (`queued`). "Lokale testmelding tonen" zet die rijen op `simulated_local` en geeft de inhoud aan de eigen service worker van de pagina. Er wordt niets extern verstuurd.

**Wat nodig is voor echte pushmeldingen op telefoons (nog niet gedaan).**
1. Een echt VAPID-sleutelpaar; de privésleutel alleen als Supabase-secret (bijv. `YOURI_VAPID_PRIVATE_KEY`, plus `VAPID_SUBJECT`), de publieke sleutel in de frontend-config. Nooit in de repo.
2. Supabase-tabellen voor instellingen, meldingen, dismissals, abonnementen en push-outbox (vorm: `youri_ai_v1/migrations/20261216_youri_notifications.sql`), met RLS: alleen het eigen lid leest/schrijft, de sender via service role.
3. Een Edge Function + cron (bijv. elke 5 min via `pg_cron`/Scheduled Functions) die per lid `reconcile → plan → deliver` draait (dezelfde regels als `notify_planner.cjs`), en een sender die `queued` rijen met Web Push (aes128gcm, VAPID-JWT) naar het opgeslagen endpoint stuurt, met statussen `sent`/`failed`, opruimen bij HTTP 404/410 en een retry-limiet binnen de stille-urenregels.
4. Server-side entitlementcontrole in de cron (geen push na verlopen proefperiode).
5. **iPhone:** web push werkt alleen als de app als PWA op het beginscherm staat (iOS/iPadOS 16.4+), met een web app manifest (`display: standalone`) en toestemming gevraagd na een tik van het lid. Android/desktop-Chrome werken ook vanuit de browser.
6. Owner-akkoord op de teksten (V11) en een privacytekst over pushmeldingen.

## 8. "Weinig tijd vandaag" (stap 1, gebouwd)

**Wat het lid ziet** (tab Vandaag en tab Training):

1. Een kaart **Youri AI — "Weinig tijd vandaag?"** met de goedgekeurde avatar.
2. Het lid kiest welke training hij vandaag doet, hoeveel minuten hij heeft (10, 15, 20, 30 of 45) en welke spullen hij bij de hand heeft.
3. Hij klikt op **"Maak voorstel"**. Youri AI laat zien:
   - welke oefeningen blijven, met sets × herhalingen, rust en gewicht;
   - per oefening een korte uitleg, bijvoorbeeld: "Sets 4 → 2; herhalingen, gewicht en inspanning blijven gelijk. Waarom deze blijft: basisoefening voor meerdere spiergroepen; past bij je doel.";
   - welke oefeningen vandaag afvallen, en waarom;
   - dat opwarmen gelijk blijft;
   - de mededeling: "Voorstel — er verandert niets totdat jij bevestigt."
4. Het lid kiest **"Ja, dit doe ik vandaag"** of **"Nee, bedankt"**. Na "Ja" staat er: "Bevestigd voor vandaag. Je trainingsplan zelf is niet gewijzigd."

**Hoe Youri AI kiest.** Dit gebeurt met vaste regels; het is altijd hetzelfde en elke stap is getest.

1. **Volgorde van belangrijkheid:**
   1. door de trainer gemarkeerde prioriteit;
   2. hoofdoefening;
   3. basisoefening (compound);
   4. past bij het doel;
   5. favoriet van het lid;
   6. volgorde in het schema.
2. **Inkorten, stap voor stap.** Youri AI stopt zodra de training past.
   1. Minder sets bij aanvullende oefeningen.
   2. Aanvullende oefeningen laten vallen.
   3. Rust bij hoofdoefeningen inkorten, maar nooit korter dan de ondergrens van het schema.
   4. Minder sets bij hoofdoefeningen, gelijkmatig verdeeld, tot minimaal 2.
   5. Minst belangrijke hoofdoefening laten vallen.
   6. Alleen als het echt niet anders kan: naar 1 set.
3. **Nooit:**
   - meer sets dan gepland;
   - andere herhalingen;
   - meer gewicht;
   - een hogere RIR/RPE-inspanning;
   - extra of vervangende oefeningen;
   - minder opwarmen.
4. **Geen voorstel in deze gevallen:**
   - Past zelfs de belangrijkste oefening niet, dan zegt Youri AI dat eerlijk ("kies meer minuten") en verzint hij geen kortere variant.
   - Past de training al, dan zegt hij: "geen aanpassing nodig".

**Wie het krijgt.**

- Alleen leden van wie de toegang op de server bevestigd is als AI: AI Coach, de proefperiode of Personal Coaching.
- Bij onbekende toegang staat de functie op slot, met uitleg.
- Ook bij ingetrokken toestemming of een gemelde gezondheidsklacht doet Youri AI geen voorstel.
- PT-klanten (Route A) krijgen in stap 1 nog niets: hun schema bevat geen tijdsregels en Youri AI mag voor hen geen regel kiezen (Decision 0047 W1). Hoe het straks voor hen werkt, is open vraag V1.

**Bekende beperkingen van stap 1.**

- **Plan en registratie blijven ongewijzigd.** Een bevestiging verandert het plan en de registratievakjes niet. Het lid registreert gewoon de sets die hij doet (open vraag V9).
- **Synthetische voorbeeldtraining.** Het synthetische schema in de preview is erg kort (ongeveer 8 minuten), dus elke keuze past al. Daarom staat er een duidelijk gemarkeerde **synthetische voorbeeldtraining van ongeveer 43 minuten** bij, om het inkorten te laten zien.
- **Toegang in de preview.** Alleen voor de nepaccounts `member2` (AI-proefperiode) en `routea` (Personal Coaching) is synthetische toegang ingesteld. Alle andere accounts hebben geen bron en staan dus op slot.
- **Uitleg uit vaste teksten.** De uitleg komt uit vaste teksten in NL, EN en DE. Er wordt geen AI aangeroepen.

## 9. Bijsturen bij gemiste sessies, laag herstel en reizen

| Situatie | Wat Youri AI voorstelt | Grenzen |
|---|---|---|
| Gemiste training | Verplaatsen naar een vrije dag deze week (`reschedule_training`), of de volgende sessie gewoon laten staan. Niet alles inhalen. | Een voorstel. Het lid bevestigt. Bij Route A gaat het via de trainer wanneer het schema verandert. Of verplaatsen een "grotere wijziging" is, staat in V5. |
| Meerdere gemiste weken | Een rustige herstart met minder volume. Hiervoor zijn bestaande regeltypes nodig (afname > 20% alleen met reden `deload`/`fatigue`, contracts.ts). | De drempels en de herstartregel zijn een open vraag (V5). Er worden geen medische hervattingscriteria verzonnen (Decision 0043/0044). |
| Laag herstel (slaap of stress in de check-in) | Een lichtere dag in dezelfde vorm als "weinig tijd": minder sets, nooit zwaarder. | De drempelwaarden zijn een open vraag (V6). Bij een gezondheidsklacht volgt altijd een harde stop. |
| Op reis of zonder apparatuur | Oefeningen zonder de beschikbare spullen vallen af (**gebouwd**). Later komen er vervangers uit de catalogus binnen dezelfde regel. | Vervangen is een open vraag (V8). Route A mag geen eigen regelkeuze maken. |
| Weinig tijd | **Gebouwd** (hoofdstuk 8). | Zie hoofdstuk 8. |

## 10. Gegevens en toestemming

- **Welke gegevens Youri AI gebruikt.**
  - Alleen gegevens van het lid zelf: het actieve plan, registraties, check-ins, doelen, voorkeuren, beschikbare tijd en spullen.
  - Geen vrije notities.
  - Geen privé-chat in analyses (Decision 0037/0038).
- **Vaste regels (D) op de server.** Daarvoor gelden de gewone verwerkingstoestemming en de toegangscontrole. Of er ook een aparte AI-toestemming nodig is, is open vraag V2.
- **Het taalmodel (LLM).** Daarvoor is altijd nodig:
  - de aparte, versiegebonden toestemming voor AI-verwerking;
  - een volwassen lid (18+);
  - AI-toegang;
  - een budget dat niet geblokkeerd is;
  - een open privacy-poort voor echte leden.
- **Wat er naar het taalmodel gaat.** Een beperkte samenvatting, zonder naam en zonder ruwe privétekst. Het taalmodel krijgt alleen de uitkomst van de vaste regels om te verwoorden.
- **Trainer (Route A).** De trainer ziet alleen wat het lid apart toestaat. De trainer krijgt nooit de privé-chat.

## 11. Toegang en kostenbeheersing

| Wie | Wat |
|---|---|
| Gratis | Af en toe een algemene tip uit vaste teksten met de knop "probeer 30 dagen gratis" (OB-4). Geen persoonlijke AI, EUR 0 aan AI-kosten. Hoe vaak, is open vraag V4. |
| Pro | Pro bevat geen persoonlijke AI. Wel dezelfde algemene tip met de proefknop. |
| AI Coach / proefperiode van 30 dagen / Personal Coaching | Volledige Youri AI. De functies met vaste regels (zoals "weinig tijd") kosten geen AI-geld. LLM-functies vallen binnen het budget: EUR 3 per maand, een waarschuwing bij 80%, maximaal EUR 1 extra alleen met Luna, en een harde stop bij EUR 4. |
| Onbekend, verlopen of ongeldig | Op slot, met uitleg. Geschiedenis, export en verwijderen blijven beschikbaar. |

**Kosten laag houden.**

- Eerst vaste regels.
- Luna voor korte teksten; Terra alleen voor de weekanalyse.
- Geen LLM bij weergave, alleen bij een expliciete gebeurtenis of een expliciete vraag.
- Uitleg wordt hergebruikt zolang de invoer niet verandert, via een hash van die invoer.

## 12. Wat zijn vaste regels en wat heeft het taalmodel nodig?

| Taak | Vaste regels (D) | Taalmodel (LLM) |
|---|---|---|
| Training inkorten, oefeningen laten vallen, rust en sets | Ja (gebouwd) | Nee |
| Uitleg bij een voorstel | Standaardtekst (gebouwd) | Optioneel: herformuleren in de toon van Youri (Luna). Cijfers worden opnieuw gecontroleerd. |
| Toegang, toestemming, veiligheidsstop | Ja (gebouwd/bestaand) | Nooit |
| Herinneringen en limieten | Ja (bestaand) | Nee |
| Inhoud van motivatieberichten | Tekstenbank | Optioneel persoonlijk (Luna, binnen budget) |
| Gemist, laag herstel, verplaatsen | Ja (regels nog te bepalen) | Alleen voor de uitleg |
| Dag- en trainingsanalyse | De feiten | Luna (contract 6D bestaat) |
| Weekanalyse | De feiten | Terra (contract 6D bestaat) |
| Chatten met Youri | Veiligheidsclassificatie | Luna (6C bestaat) |
| Haalbaarheid van doelen | De controle | Optioneel de toelichting |

## 13. Bouwvolgorde

1. **Stap 1, gereed (lokaal):** "Weinig tijd vandaag": vaste regels, voorstel en bevestiging, toegangsslot, avatar en tests.
2. **Stap 2:** Vervangende oefeningen bij ontbrekende spullen of op reis, uit de catalogus en binnen dezelfde regel (na V8). Daarbij de bevestigde dagversie koppelen aan de registratie (na V9).
3. **Stap 3:** De dagkaart en het hulpaanbod op Vandaag, met limieten (na V3). Tegelijk de tekstenbank in de toon van Youri, met de teksten ter goedkeuring bij Youri.
4. **Stap 4:** Gemiste sessies en de lichtere dag bij laag herstel (na V5/V6).
5. **Stap 5, lokaal gebouwd:** meldingenplanner, instellingen, berichtenlijst, hulpaanbod en push-voorbereiding (service worker, abonnement, aparte outbox, lokale simulatie). Nog niet: echte bezorging aan de serverkant (zie 7.1).
6. **Stap 6, lokaal gebouwd:** de gratis tip; de knop voor de proefperiode is een niet-werkend voorbeeld tot de levenscyclus van de proefperiode (Phase 7) er is.
7. **Stap 7:** LLM-verrijking van de uitleg via de bestaande Edge-functie (Luna, `store:false`). Pas nadat de privacy-poort voor echte leden open is en Youri dat heeft geactiveerd.
8. **Stap 8:** Route A-varianten met trainergoedkeuring en zichtbaarheid voor de trainer (na V1/V10).

## 14. Open vragen voor de owner

Deze punten zijn **niet** besloten. Het ontwerp verzint hier geen beleid.

- **V1 — PT-klanten en dagaanpassingen.** Volgens OB-1 hebben alleen grotere wijzigingen de trainer nodig. Mag een PT-klant een ingekorte training voor één dag dus zelf bevestigen? Moet de trainer daarvan een (beperkte) melding krijgen? En wie zet bij Route A de tijdsregels in het schema: de trainer?
- **V2 — Toestemming voor functies met vaste regels.** Hebben Youri AI-functies zonder taalmodel ook de aparte toestemming voor AI-verwerking nodig, of is de gewone verwerkingstoestemming genoeg?
- ~~**V3 — Meldingen en hulpaanbod.**~~ **Gesloten op 16 december 2026 door OB-5/OB-6** (max 3 per dag, stille uren 22:00–07:00, hulpaanbod maximaal één tegelijk met "Niet nu"). De gebouwde categorieën zijn training-herinnering, check-in, mijlpaal en motivatie (hoofdstuk 7.1).
- ~~**V4 — Gratis tip.**~~ **Gesloten op 16 december 2026 door OB-8** (1 per dag, alleen Vandaag, wegklikbaar, week rust na 3 keer, geen push). Wie de tipteksten goedkeurt valt onder V11.
- **V13 — Dubbele herinneringen (nieuw).** De bestaande herinneringscategorieën "training" en "check-in" en de Youri AI-categorieën met dezelfde naam zijn nu twee aparte systemen. Moet Youri AI de bestaande herinnering vervangen als beide aan staan, of mogen er twee zijn?
- **V5 — Gemiste sessies.**
  - Mag Youri AI binnen de week verplaatsen?
  - Wanneer is iets een "herstart"?
  - Welke volumeverlaging hoort daarbij?
  - Telt verplaatsen als een "grotere wijziging" voor Route A?
- **V6 — Laag herstel.** Bij welke check-inwaarden mag Youri AI een lichtere dag voorstellen? Er bestaan nog geen goedgekeurde drempels.
- **V7 — Volgorde bij inkorten.** Klopt de gekozen trainerslogica: liever minder oefeningen met minimaal 2 sets dan veel oefeningen met 1 set, en rust inkorten tot de ondergrens van het schema? Of wil Youri het rustinkorten helemaal niet?
- **V8 — Vervangen van oefeningen.** Mag Youri AI bij ontbrekende spullen een vervangende oefening voorstellen uit dezelfde catalogusregel (Route B)? En hoe werkt dat bij Route A?
- **V9 — Registratie.** Moet een bevestigde, ingekorte dagtraining de registratievakjes van die dag aanpassen, of alleen als advies naast het plan staan zoals nu?
- **V10 — Zichtbaarheid voor de trainer.** Welke (beperkte) Youri AI-signalen ziet een trainer van zijn PT-klanten, en onder welke toestemming?
- **V11 — Teksten en toon.** De toon is besloten (OB-3). Wie keurt de concrete teksten in NL, EN en DE goed? Is een taal- of juridische check nodig voor de veiligheidsteksten (PHASE6B_MEDICAL_SAFETY_COPY is nog DRAFT)?
- **V12 — Prijzen.** Decision 0005 en het Addendum noemen andere prijzen voor AI Coach. De definitieve publieksprijs staat nog open.

---

## 15. Technische bijlage

### 15.1 Bestanden (nieuw)

Alles staat in `_offline/phase6e_server_v1/youri_ai_v1/`:

| Bestand | Rol |
|---|---|
| `little_time.cjs` | Pure, deterministische module. `shorten(workout, {minutes, equipment}, lang)` geeft een `status` terug: `proposal`, `fits`, `too_short` of `no_exercise`. Verder `checkNoIncrease()` voor de invarianten, `fromRouteBSession(state, i)` als adapter van het Route B-plan met catalogus- en tijdbinding, en `rank()`. |
| `entitlement.cjs` | `gate({view, envelope, expected, now})`. Hergebruikt `parallel_access_v1/adapter.project` → `account_center.access` → `access_policy.view`. Alleen `PROJECTED_SYNTHETIC` met tier `ai` geeft `available`. Volgorde: lid, workspace-scope, toegang, consent, `healthLatch`, route. |
| `fixtures.cjs` | De synthetische `DEMO_WORKOUT` (7 oefeningen, 2568 s) en `entitlementFor(account, view)`: alleen `member2` (proefperiode van 30 dagen) en `routea` (personal_coaching) krijgen een synthetische envelope met een sha256-binding. |
| `sidecar.cjs` | Proces-geheugen voor voorstellen. Operaties: `youri_little_time_read`, `youri_little_time_propose` en `youri_little_time_decide`. |
| `provider.cjs` | De provider-naad voor latere LLM-aanroepen. Zie 15.4. |
| `ui.js`, `ui.css` | De browserkaart `FMZYouriAI.create({document, host, language, read, propose, decide})`. |
| `little_time.test.cjs`, `sidecar.test.cjs` | Tests voor de node test runner. |

**Werking van de sidecar.** Een voorstel is gebonden aan actor, workspace, domeinversie en input-hash. Een nieuwer voorstel zet het vorige op `superseded`. Verandert de domeinversie, dan wordt het voorstel `stale` en geeft confirm `version_conflict`. Een besluit (`confirm`/`decline`) is idempotent per `requestId`; dezelfde `requestId` met een andere payload geeft `duplicate_conflict`. Een besluit wijzigt nooit `state`, `active`, `records` of `audit`.

### 15.2 Kleine integratiepunten (bewust minimaal, makkelijk te mergen)

1. **`product_extensions.cjs`**
   - `ASSETS` krijgt `youri_ai_v1/ui.js` en `youri_ai_v1/ui.css`, vóór `product_extensions_ui.js`.
   - Nieuwe export `STATIC` (`/youri-ai-avatar.webp` → `assets/youri-ai-avatar-3d-v3-256.webp`).
   - `read()` stuurt `youri_*`-operaties door naar `Y.forModel(model).read()`.
   - De bestaande `access`-operatie gebruikt dezelfde synthetische fixture. Accounts zonder fixture blijven `UNKNOWN`, zoals voorheen.
2. **`meal_moment_preview.cjs`** (2 regels): `extensions.STATIC` wordt geserveerd en `.webp` krijgt het type `image/webp`.
3. **`product_extensions_ui.js`** (1 blok): de kaart wordt gemount op de tabs `today` en `training` voor leden met `registration12===false`. Op Vandaag staat de kaart direct na `.summary`.

Er zijn **geen** wijzigingen aan `domain.cjs`, `server.py`, `store.py`, `outbox.py`, migraties of de Supabase-functies.

### 15.3 Invarianten (`checkNoIncrease`, bij elk resultaat uitgevoerd)

- `sets ≤ gepland` en `sets ≥ 1`. Herhalingen, load, RIR en RPE zijn identiek aan het plan.
- `rust ≤ gepland`. Een kortere rust mag alleen als `rest_min` bekend is, en nooit lager dan `rest_min`.
- Alleen oefeningen uit het plan. Elke oefening is precies één keer kept of dropped.
- Bij `proposal` geldt `proposed_seconds ≤ minutes×60`. De opwarm-overhead wordt nooit verlaagd.
- De tijdsformule is gelijk aan `training-rules-demo/model.js seconds()`. De adapter faalt bij een mismatch met de opgeslagen `seconds` (`time_binding`).

### 15.4 Provider-interface (voor later, nu zonder netwerk)

`provider.cjs` exporteert:

- `deterministic` en `disabledLlm`: beide `external:false`, en `enrich()` geeft altijd `ok:false`.
- `deterministicExplanation(result)`: synchroon. Dit is wat de kandidaat nu serveert.
- `explain(provider, result, lang)`: de async-naad.

Een toekomstige server-adapter (Edge, `supabase/functions/youri-ai`) implementeert `enrich({purpose:'little_time_explanation', language, proposal})` en geeft `{ok:true, summary, texts:{[exerciseId]:string}}` terug. `explain()` accepteert dat alleen als precies dezelfde oefening-id's terugkomen en de teksten ≤ 400 tekens zijn. Anders valt hij terug op de deterministische teksten.

Het taalmodel mag alleen herformuleren. De cijfers komen altijd uit `shorten()`.

De vereisten volgen PHASE6B:

- route `gpt-5.6-luna`, `store:false`, geen tools, een strict JSON-schema en geen fallback;
- sleutels alleen op de server;
- consent, 18+, entitlement, budget en de privacy-poort.

Een test controleert statisch dat er geen URL's, `OPENAI_API_KEY` of netwerk-`require` in de Youri AI-bestanden staan. `fetch` mag alleen in de browser-UI richting `/api/extensions`.

### 15.5 Preview

```powershell
node _offline/phase6e_server_v1/product_extensions_preview.cjs --port=18781
```

- Open `http://127.0.0.1:18781`. Het wachtwoord voor alle nepaccounts is `fixture-only`.
- `member2@example.invalid`: de AI-proefperiode is actief. Op Vandaag (onder de samenvatting) of op Training staat de kaart "Youri AI — Weinig tijd vandaag?". Kies "Synthetische voorbeeldtraining", 15 minuten → "Maak voorstel" → "Ja, dit doe ik vandaag".
- `member@example.invalid`: de kaart staat op slot (toegang onbekend).
- `routea@example.invalid`: PT-klant; stap 1 is nog niet beschikbaar.

### 15.6 Tests

```powershell
cd _offline/phase6e_server_v1
node --test youri_ai_v1/little_time.test.cjs youri_ai_v1/sidecar.test.cjs
```

De volledige kandidaat-suite (alle `*.test.cjs` in deze map) is vóór en na de wijziging gedraaid. De resultaten staan in het opleverrapport.

### 15.7 Meldingen (stap 5/6) — bestanden en integratie

Nieuw in `_offline/phase6e_server_v1/youri_ai_v1/`:

| Bestand | Rol |
|---|---|
| `notify_planner.cjs` | Puur en deterministisch: `gate`, `facts`, `reconcile`, `plan`, `deliver`, `helpOffer`, `freeTip`, constanten (`DAILY_CAP=3`, `QUIET=22:00–07:00`, tijdsloten). Geeft alleen store-mutaties terug. |
| `notify_copy.cjs` | Tekstenbank NL/EN/DE (meldingen, hulpaanbod, 7 gratis tips). |
| `notify_store.cjs` | Mutatiecontract + geheugen-driver (preview) + `remote(call)` voor de duurzame app. Geen netwerkmodule. |
| `notify_service.cjs` | Operaties voor `/api/extensions`: `youri_notify_read`, `_settings`, `_seen`, `youri_offer_dismiss`, `youri_tip_dismiss`, `youri_push_subscribe`, `_unsubscribe`, `_simulate`. Draait per aanroep reconcile → plan → deliver (lui, want er is lokaal geen achtergrondproces). `pushConfig()` voor de optionele test-VAPID-sleutel. |
| `notify_ui.js`, `notify_ui.css` | Browserkaart (Vandaag) en instellingen/lijst/apparaat (Account). Alle serveraanroepen via de geïnjecteerde `request()`. |
| `push_sw.js` | Service worker (alleen tonen). |
| `notify_store.py`, `migrations/20261216_youri_notifications.sql` | PostgreSQL-opslag in een **eigen schema `fmz_youri_local`** (members, notifications, dismissals, push_subscriptions, push_outbox, eigen migratieboekhouding). |
| `*.test.cjs`, `test_notify_store.py` | Tests. |

Waarom een eigen tabel en niet de bestaande outbox: `fmz6e_integration_private.outbox` is gebonden aan werkruimterevisies, heeft een gesloten `kind`-check (`records_changed`, `proposal_pending`) en een audittrigger die een domein-request vereist. Die bevroren migratie aanpassen is groter en riskanter dan een gescheiden schema dat alleen deze functie gebruikt.

Kleine integratiepunten (gemarkeerd met commentaar):
- `product_extensions.cjs`: assets `notify_ui.*`, STATIC `/youri-push/sw.js`, doorsturen van de notify-operaties naar de geheugenservice, export `youriBadges`.
- `product_rewards.cjs`: `forModel(model)` zodat mijlpalen de bestaande badges lezen.
- `product_extensions_ui.js`: één mount-blok (Vandaag + Account) en hergebruik van het bestaande herinneringsformulier voor de tijdzone.
- `durable_local_front.cjs`: notify-operaties naar de PostgreSQL-service; store-verzoeken als JSON-regels over de bestaande privé stdin/stdout-pipe van de backend (geen extra poort, zodat `test_durable_local` precies één luisterpoort blijft zien).
- `durable_local.py`: de stdin-wachter leest nu regels en geeft Youri-verzoeken door aan `notify_store.py`; EOF stopt de backend zoals voorheen.

Bekijken:
- Preview (geheugen): `node _offline/phase6e_server_v1/product_extensions_preview.cjs --port=18786`.
- Duurzaam: eenmalig `py -3.13 durable_local.py bootstrap --database fmz_staging_lokaal_meldingen`, daarna `$env:FMZ_PG_DATABASE='fmz_staging_lokaal_meldingen'; node durable_local_front.cjs --port=18787` (in `_offline/phase6e_server_v1`). De databasenaam moet met `fmz_staging_lokaal` beginnen (bestaande beveiliging in `durable_local.py`).
- `member2@example.invalid` / `fixture-only` (AI-proef): Account → "Youri AI berichten" → tijdzone kiezen → bevestigen in "Herinneringskeuzes controleren" → terug naar Account → categorieën aanvinken → "Keuzes opslaan" → "Vandaag" toont de planning. Vandaag toont één Youri-kaart (bericht of hulpaanbod).
- `member@example.invalid` (toegang onbekend): Vandaag toont de gratis tip met "Probeer 30 dagen gratis" (voorbeeld) en "Wegklikken"; op Account staan de persoonlijke berichten op slot.

Klokken: de toegangsfixture blijft gebonden aan de synthetische domeinklok (zoals stap 1); de meldingsplanning gebruikt de echte serverklok.
