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
- **Nieuwe categorieën**, zoals "motivatie", "Youri AI-check-in" en "mijlpalen".
  - Elke nieuwe categorie is apart aan of uit te zetten en staat standaard uit.
  - Welke categorieën er komen, en de stille uren, zijn open vragen (V3).
- **Teksten.**
  - Motivatieteksten komen standaard uit een vaste, door Youri goedgekeurde tekstenbank (D, geen AI-kosten).
  - Een persoonlijke variant via Luna kan later, binnen het budget per lid.
- **Push is nog niet gebouwd.** Hiervoor zijn nodig:
  - toestemming voor meldingen in de browser;
  - een opslag voor de abonnementen;
  - een plan voor de achtergrondbezorging (Phase 8/12 in het masterplan).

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
5. **Stap 5:** Push via PWA web push: toestemming voor meldingen, opslag van abonnementen, bezorging aan de serverkant, stille uren (na V3).
6. **Stap 6:** De gratis tip met de knop voor de proefperiode (na V4). Dit hangt af van de levenscyclus van de proefperiode (Phase 7).
7. **Stap 7:** LLM-verrijking van de uitleg via de bestaande Edge-functie (Luna, `store:false`). Pas nadat de privacy-poort voor echte leden open is en Youri dat heeft geactiveerd.
8. **Stap 8:** Route A-varianten met trainergoedkeuring en zichtbaarheid voor de trainer (na V1/V10).

## 14. Open vragen voor de owner

Deze punten zijn **niet** besloten. Het ontwerp verzint hier geen beleid.

- **V1 — PT-klanten en dagaanpassingen.** Volgens OB-1 hebben alleen grotere wijzigingen de trainer nodig. Mag een PT-klant een ingekorte training voor één dag dus zelf bevestigen? Moet de trainer daarvan een (beperkte) melding krijgen? En wie zet bij Route A de tijdsregels in het schema: de trainer?
- **V2 — Toestemming voor functies met vaste regels.** Hebben Youri AI-functies zonder taalmodel ook de aparte toestemming voor AI-verwerking nodig, of is de gewone verwerkingstoestemming genoeg?
- **V3 — Meldingen en hulpaanbod.**
  - Welke nieuwe categorieën komen er (motivatie, Youri AI-check-in, mijlpalen)?
  - Hoeveel meldingen mogen er maximaal per dag zijn over alle categorieën samen?
  - Welke stille uren gelden?
  - Hoe vaak mag Youri AI per dag hulp aanbieden?
- **V4 — Gratis tip.** Hoe vaak verschijnt de tip, op welke schermen, en wie schrijft en keurt de teksten?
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
