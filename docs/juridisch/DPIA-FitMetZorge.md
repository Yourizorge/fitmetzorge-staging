# DPIA FitMetZorge-app en website

**Gegevensbeschermingseffectbeoordeling (artikel 35 AVG)**

Versie 1.0 (concept) · 23 december 2026 · intern document, niet voor de website

| | |
|---|---|
| Verwerkingsverantwoordelijke | Youri Zorge, eenmanszaak FitMetZorge (Fit Met Zorge) |
| KvK / btw-id | 42111099 / NL005501576B24 |
| Adres | Stompe Torenlaan 1A, 4634 VS Woensdrecht |
| Contact privacy | info@fitmetzorge.com · 06 3042 2117 |
| Diensten | App appfmz.nl (met Youri AI) en website www.fitmetzorge.com |
| Opgesteld door | Claude (AI-assistent), op basis van de broncode (branch claude/r8-dpia) en de privacyverklaring v1.1 |
| Vast te stellen door | Youri Zorge, eventueel na controle door een jurist |
| Functionaris gegevensbescherming | Niet verplicht (kleine onderneming, geen grootschalige verwerking als kernactiviteit). Youri is het aanspreekpunt. *Te bevestigen door Youri / jurist.* |

> **Leeswijzer.** Dit document volgt het model van de Autoriteit Persoonsgegevens (AP): 1) wat we doen en waarom, 2) is het nodig en in verhouding, 3) welke risico's lopen leden, 4) wat doen we eraan, 5) wat blijft er over en is overleg met de AP nodig. Alles is gecontroleerd in de code. Waar de code het niet zegt, staat **"te bevestigen door Youri"**. Een vorige korte versie staat in `docs/privacy/Verwerkingsregister_en_DPIA_v1.0_concept.html` (19 december). Deze versie vervangt die. Let op: die oude versie noemde de database in Ierland; volgens de privacyverklaring v1.1 en de opdracht staat die in Frankfurt.

---

## 1. Waarom een DPIA?

Een DPIA is verplicht als een verwerking waarschijnlijk een hoog risico geeft voor mensen. De AP en de Europese richtlijnen (WP248) noemen criteria. Bij FitMetZorge spelen er twee:

1. **Bijzondere persoonsgegevens: gezondheid.** De app verwerkt antwoorden op gezondheidsvragen (hoge bloeddruk, hart, diabetes, medicijnen, zwanger of net bevallen), pijn en blessures, gewicht, lichaamsmaten, slaap, spierpijn, energie en stress, voeding en voortgangsfoto's.
2. **Nieuwe technologie: AI.** Youri AI (Claude van Anthropic) gebruikt ledengegevens om vragen te beantwoorden, schema's voor te stellen, foto's te beoordelen en maaltijden uit te lezen.

Twee criteria samen betekent: een DPIA doen. De verwerking is **niet grootschalig** (één personal trainer, een beperkt aantal leden) en er worden **geen besluiten met rechtsgevolgen** automatisch genomen. Leden kiezen altijd zelf.

---

## 2. Beschrijving van de verwerking

### 2.1 Doelen

| Nr | Doel | Wie |
|---|---|---|
| D1 | Account, inloggen en toegang tot de app | Alle leden en PT-klanten |
| D2 | Trainen en voeding bijhouden: schema's, logs, maaltijden, trackers (water, stappen, slaap, spierpijn, gewicht, maten) | Leden |
| D3 | Veilig trainen met gezondheidsgegevens (intake-gezondheidsvragen, pijn/blessure) | Leden die daarvoor apart toestemming geven |
| D4 | Youri AI: chat, voorstellen voor schema's, weekupdate en check-in, bijsturen | Leden met Youri AI-pakket en aparte AI-toestemming |
| D5 | Fotocheck: Youri AI vergelijkt voortgangsfoto's | Youri AI-leden met apart foto-vinkje (niet PT-klanten) |
| D6 | Eten uitlezen: tekst of foto van een maaltijd wordt een voorstel met producten | Leden met Youri AI-pakket |
| D7 | Personal Coaching: Youri ziet gegevens, keurt AI-concepten, ontvangt foto's, maakt afspraken; PT-assistent maakt concepten voor Youri | PT-klanten die gegevens delen met Youri |
| D8 | Abonnementen, AI-tegoed, betalingen en administratie | Betalende leden |
| D9 | Servicemails (bevestiging opzeggen, herroepen, verlengen) | Leden |
| D10 | Meldingen in de app en optionele pushmeldingen | Leden die ze aanzetten |
| D11 | Anonieme gebruikstellingen ("Cijfers") | Alle leden |
| D12 | Beveiliging, misbruik voorkomen, fouten zoeken (logs, rate limits) | Alle gebruikers |
| D13 | Privacyrechten: export, verwijderen, opruimen na 90 dagen zonder toegang | Alle leden |
| D14 | Website: contact- en intakeformulier, aanmelding pakket | Websitebezoekers |

### 2.2 Gegevens en betrokkenen

**Betrokkenen:** leden (18+), PT-klanten, websitebezoekers die een formulier invullen, eventuele noodcontacten.

**Gewone persoonsgegevens:** naam, e-mail, gebruikersnaam, account-ID (UUID), taal, intake (doel, niveau, plek, minuten, dagen, dieet, wens), geslacht, leeftijd, lengte, schema's, trainingslogs, maaltijden, abonnement en betaalstatus, toestemmingsbewijs (versie en tijd), technische gegevens (IP-adres, browser, tijdstip).

**Bijzondere persoonsgegevens (gezondheid, art. 9 AVG):**

| Gegeven | Waar in de code | Toestemming in de code |
|---|---|---|
| Gezondheidsvragen intake (bloeddruk, hart, diabetes, medicijnen, zwanger/net bevallen) | `member_v1/gezondheid_toestemming.cjs` | Eigen vinkje, versie `2026-12-23`. Zonder vinkje niet bewaard en niet naar Claude. Intrekken wist de antwoorden (`member_v1/store.cjs`, `health_consent`). |
| Pijn en blessure (vorm "pijn/blessure" in de chat) | `youri_coach_v1/service.cjs` | Alleen met `consent: true` in het formulier |
| Gewicht, omtrekmaten, streefgewicht | `member_v1`, `youri_coach_v1/service.cjs` | **Geen apart gezondheidsvinkje** voor opslaan. Naar Claude alleen met Youri AI-toestemming. Zie risico R5. |
| Slaap, spierpijn, energie, stress, honger (check-in) | `member_v1/store.cjs`, `youri_coach_v1/weekupdate.cjs` | Geen apart vinkje voor opslaan. Check-in naar AI alleen met Youri AI-toestemming. |
| Stappen en slaap uit Apple/Google (koppeling) | `member_v1/store.cjs` (bron `apple`, `google`, `opdracht`) | *Te bevestigen door Youri of de koppeling al live is.* |
| Voortgangsfoto's fotocheck | `fotocheck_v1/` | Apart vinkje (`fotocheck-1`) én foto-vinkje bij Youri AI-toestemming |
| Foto's voor Youri (PT-klanten) | `coach_v1/service.cjs` | Via "gegevens delen met Youri" (relatie-toestemming), geen apart foto-vinkje. Zie risico R6. |
| Maaltijdfoto (eten uitlezen) | `member_v1/maaltijd_lezen.cjs` | Niet bewaard. Alleen AI-pakket gecontroleerd, **niet** de Youri AI-toestemming. Zie risico R4. |

### 2.3 Systemen en ontvangers

| Partij | Rol | Wat | Waar |
|---|---|---|---|
| Supabase | Verwerker | Database (alle app-gegevens), inloggen (Supabase Auth) | Frankfurt (EU). Amerikaans bedrijf. |
| Render | Verwerker | App-server (Docker), `deploy/render.yaml`: `region: frankfurt` | Frankfurt (EU). Amerikaans bedrijf. |
| Cloudflare | Verwerker | Staat vóór de app-server (via Render), ziet IP-adres | Wereldwijd netwerk. Amerikaans bedrijf. *Rol te bevestigen door Youri.* |
| Anthropic (Claude) | Verwerker | Youri AI: chat, PT-sparren en PT-assistent, weekupdate-tekst, fotocheck, eten uitlezen. Modellen in de code: Claude Sonnet 5.5 (chat, foto's), Claude Haiku 5.5 (eten uitlezen). | VS. Contractpartij volgens privacyverklaring: Anthropic Ireland, Limited. |
| Stripe | Verwerker en deels zelf verantwoordelijk | Betalingen abonnement en AI-tegoed. Nu in testmodus. | EU-entiteit (Stripe Payments Europe), doorgifte VS mogelijk |
| Brevo | Verwerker | Login- en herstelmails (SMTP van Supabase Auth), servicemails uit de app, en (na wijziging r8) de websiteformulieren | EU (Frankrijk) |
| Pushdiensten (Apple, Google, Mozilla) | Ontvanger (technisch) | Afleveren pushmelding. Inhoud is alleen `{lang, topic}`, geen persoonsgegevens. Nu nog uit: geen VAPID-sleutels online (`pwa_v1/push_hook.cjs`, mock). | Buiten EER mogelijk |
| GitHub Pages | Verwerker | Hosting website, ziet IP-adres | VS |
| Spraakherkenning browser | Derde (browser) | Alleen als een lid in de chat inspreekt | Afhankelijk van browser |

### 2.4 Gegevensstroom Youri AI (wat gaat er naar Claude)

Uit `youri_coach_v1/service.cjs` (functie `summary`) en `claude_chat.cjs`:

- **Wel:** de vraag van het lid en maximaal 20 eerdere berichten; geslacht, leeftijd, lengte, gewicht, streefgewicht; intake (doel, niveau, plek, minuten, dagen, dieet, wens); wat het lid niet eet en allergieën; huidige schema's; trackers laatste 7 dagen (water, stappen, spierpijn); dagboek laatste 7 dagen (trainingen, extra eten); voortgang (records, gewicht en taille sinds start); of het lid PT-klant is.
- **Alleen met gezondheidstoestemming:** de antwoorden op de gezondheidsvragen. Zonder toestemming staat er `"not shared"` en gebruiken de regels de voorzichtige standaard. Gezondheidsregels uit oude chatberichten worden eruit gefilterd (`chatWithoutHealth`).
- **Alleen met apart foto-vinkje:** voortgangsfoto's voor de fotocheck (zonder naam of ID).
- **Nooit:** naam, e-mailadres, account-ID, adres. De systeeminstructie zegt dat Claude nooit om naam of adres mag vragen.
- **PT-klant:** gegevens gaan voor sparren of PT-assistent alleen mee met de AI-toestemming van de klant **én** diens toestemming om gegevens met Youri te delen.

### 2.5 Bewaartermijnen (uit de code)

| Gegevens | Termijn | Bron |
|---|---|---|
| Account zelf verwijderd (of op verzoek via Youri) | Direct gewist: database, login, foto's, app-gegevens, meldingen. Lopend abonnement eerst gestopt. | `privacy_v1/service.cjs` (`wipe`) |
| Account zonder toegang (geen abonnement, proef, gratis toegang of PT) | Melding in de app op dag 76 zonder gebruik; gewist op dag 90 en minstens 14 dagen na de melding | `privacy_v1/service.cjs` (`tick`, `INACTIVE_DAYS=90`, `WARN_DAYS=14`) |
| Betaal- en abonnementsgegevens, toestemmingsbewijs | 7 jaar (fiscaal), alleen gekoppeld aan het anonieme account-nummer; mails, verzoeken, sessies en PT-codes worden bij wissen leeggemaakt | `privacy_v1`, `billing_v1/store.cjs` (`privacy_strip`) |
| Gesprekken Youri AI | Tot het lid ze wist of de AI-toestemming intrekt (dan direct, ook check-ins tenzij PT-klant) | `youri_coach_v1/service.cjs` (`coach_consent`) |
| Gezondheidsantwoorden | Gewist bij intrekken | `member_v1/store.cjs` |
| Fotocheck-foto's | Max. 12 sets; direct weg bij intrekken (cascade); 30 dagen na einde Youri AI; 30 dagen na start PT | `fotocheck_v1/rules.cjs`, migratie |
| Maaltijdfoto eten uitlezen | Niet bewaard (alleen in het geheugen) | `member_v1/maaltijd_lezen.cjs` |
| Sessies (inlog) | 30 dagen | `hosted_sessions.py` (`TTL`) |
| IP-adres voor rate limit | 10 minuten, alleen in het geheugen | `durable_local_front.cjs` |
| Weekcodes gebruikstellingen | 1 week; daarna alleen anonieme aantallen (min. 5) | `cijfers_v1/rules.cjs` |
| Pushabonnement | Max. 5 apparaten; weg bij uitloggen of wissen | `pwa_v1/push_hook.cjs` |
| Gegevens bij Anthropic | Standaard binnen 30 dagen gewist (volgens privacyverklaring) | *Te bevestigen door Youri (DPA bewaren)* |
| Technische logs (Render, Cloudflare, Supabase) | Privacyverklaring zegt max. 30 dagen. Staat niet in de code. | *Te bevestigen door Youri* |
| Back-ups Supabase | Privacyverklaring zegt max. 30 dagen. Staat niet in de code. | *Te bevestigen door Youri (abonnement Supabase)* |
| Websiteformulier (na wijziging r8) | Mail in de mailbox info@; zonder vervolg max. 3 maanden (privacyverklaring) | *Te bevestigen door Youri (handmatig opruimen mailbox)* |

---

## 3. Noodzaak en evenredigheid

### 3.1 Grondslagen

| Verwerking | Grondslag |
|---|---|
| Account, schema's, logs, trackers (D1, D2) | Uitvoering overeenkomst (art. 6.1b) |
| Gezondheidsvragen, pijn/blessure (D3) | Uitdrukkelijke toestemming (art. 6.1a + 9.2a), eigen vinkje |
| Youri AI (D4, D6) | Uitdrukkelijke toestemming (art. 6.1a + 9.2a), eigen AI-vinkje (versie `2026-12-23`) |
| Fotocheck (D5) | Uitdrukkelijke toestemming (art. 9.2a), eigen foto-vinkjes |
| Personal Coaching (D7) | Overeenkomst; gegevens delen met Youri en "laatst actief" op toestemming |
| Betalingen en administratie (D8) | Overeenkomst + wettelijke plicht (art. 6.1b en c) |
| Servicemails (D9) | Overeenkomst (art. 6.1b) |
| Pushmeldingen (D10) | Toestemming (aanzetten in de app/browser) |
| Gebruikstellingen (D11) | Gerechtvaardigd belang (art. 6.1f), anoniem na 1 week |
| Beveiliging en logs (D12) | Gerechtvaardigd belang (art. 6.1f) |
| Privacyrechten (D13) | Wettelijke plicht (art. 6.1c, art. 15-20) |
| Websiteformulier (D14) | Stappen vóór een overeenkomst (art. 6.1b) |

Bij aanmelding vinkt het lid twee verplichte vakjes aan: "18 jaar of ouder" en akkoord met algemene voorwaarden en privacyverklaring (v1.1, `TERMS_VERSION='AV-v1.1+privacy-v1.1'` in `hosted_backend.py`). Dat akkoord is **geen** toestemming voor gezondheid of AI: die staan apart.

### 3.2 Dataminimalisatie

- Naam, e-mail en account-ID gaan niet naar Claude of naar de fotocheck.
- Alleen de laatste 7 dagen trackers en dagboek, max. 20 chatberichten van max. 1200 tekens.
- Gezondheidsantwoorden alleen met eigen toestemming; anders `"not shared"`.
- Pushmeldingen bevatten alleen taal en onderwerp; de inhoud lees je pas na inloggen.
- Foto's max. 90 KB per foto, max. 12 sets fotocheck.
- Maaltijdfoto wordt niet bewaard.
- Export bevat nooit sleutels, tokens, Stripe-nummers of pushadressen (`privacy_v1`, `SECRET`).
- Gebruikstellingen tonen geen aantallen onder 5 en geen percentages onder 20 leden.
- Kaartgegevens voert het lid in bij Stripe; FitMetZorge ziet ze niet.

### 3.3 Evenredigheid en alternatieven

Gezondheidsgegevens zijn nodig om veilig te trainen (bijvoorbeeld een lagere maximale inspanning bij hoge bloeddruk of na een bevalling). Zonder toestemming werkt de app met een voorzichtige standaard. Youri AI is een keuze: zonder toestemming werkt de rest van de app. Een AI-aanbieder in de EU zonder doorgifte naar de VS is bekeken (`docs/privacy/PHASE6B_TRANSFER_EU_ROUTE_CHECKLIST.md`), maar Youri heeft op 18 december 2026 gekozen voor Claude. Daarom zijn de waarborgen bij doorgifte belangrijk (zie R1).

### 3.4 Rechten van leden

- **Inzage en overdraagbaarheid:** knop "Mijn gegevens downloaden" (JSON, art. 15 en 20), max. 3 keer per uur.
- **Verwijderen:** in de app met het bevestigingswoord VERWIJDER; Youri kan het ook doen op verzoek (met extra vinkje). Logboek van wissingen voor Youri.
- **Intrekken:** gezondheid, Youri AI, fotocheck, gegevens delen met Youri: elk apart in de app.
- **Correctie, bezwaar, klacht:** via info@fitmetzorge.com; klacht bij de AP.

---

## 4. Risico's voor betrokkenen

Kans en impact: **laag / middel / hoog**. Score vóór maatregelen.

| Nr | Risico | Kans | Impact | Score |
|---|---|---|---|---|
| R1 | Gezondheids- en lichaamsgegevens komen bij een Amerikaans bedrijf (Anthropic) en zijn daar opvraagbaar voor overheden of lekken | Middel | Hoog | **Hoog** |
| R2 | Verkeerd of gevaarlijk AI-advies (blessure, te weinig eten, eetstoornis, zwangerschap, medicijnen) | Middel | Hoog | **Hoog** |
| R3 | Onbevoegde toegang tot het dossier (ander lid, hacker, gestolen sessie) | Laag | Hoog | **Middel** |
| R4 | Eten uitlezen stuurt een tekst of foto naar Claude zonder dat de Youri AI-toestemming wordt gecontroleerd, en staat niet in de privacyverklaring | Middel | Middel | **Middel** |
| R5 | Gewicht, maten, slaap, spierpijn, energie en stress worden opgeslagen zonder aparte gezondheidstoestemming; de privacyverklaring (h. 5) suggereert dat wel | Hoog | Middel | **Middel** |
| R6 | Foto's voor Youri (PT) staan zonder extra versleuteling in de database en hebben geen eigen foto-vinkje; de privacyverklaring zegt "foto's worden versleuteld bewaard" en "aparte toestemming" | Middel | Hoog | **Middel/hoog** |
| R7 | Lid denkt met de echte Youri te praten (AI niet herkend) | Middel | Laag | **Laag/middel** |
| R8 | Minderjarige gebruikt de app (alleen een vinkje "18+") | Laag | Middel | **Laag/middel** |
| R9 | Gegevens blijven te lang bewaard (inactieve accounts, logs, back-ups, mailbox) | Middel | Middel | **Middel** |
| R10 | Gezondheidsinformatie via het websiteformulier: het veld "Opmerkingen" zegt "bijvoorbeeld blessures" | Middel | Middel | **Middel** |
| R11 | Pushmelding op vergrendelscherm verraadt iets | Laag | Laag | **Laag** |
| R12 | Lid kan rechten niet uitoefenen (export of wissen mislukt half) | Laag | Middel | **Laag** |
| R13 | Onverwachte kosten van AI-tegoed | Laag | Laag | **Laag** |
| R14 | Spraakinvoer gaat via de spraakdienst van de browser (Google/Apple) | Laag | Middel | **Laag** |

---

## 5. Maatregelen

### 5.1 Technisch (gecontroleerd in de code)

- **Toegang per lid:** row level security (RLS) in de database (21 migraties met `enable row level security`) en toegang via `security definer`-functies (ruim 180 keer in `supabase/migrations/`). Elk lid ziet alleen zijn eigen gegevens. PT-gegevens alleen voor Youri en alleen met toestemming van de klant.
- **Versleutelde verbindingen:** HTTPS met HSTS (`Strict-Transport-Security`), database via TLS `verify-full` met eigen CA (`hosted_backend.py`).
- **Sessies:** cookie `__Host-fmz` met `HttpOnly; Secure; SameSite=Lax`; sessie-ID alleen als hash in de database; Supabase-tokens versleuteld met AES-GCM (`hosted_sessions.py`); 30 dagen geldig.
- **CSRF:** CSRF-token per sessie, vergeleken met `timingSafeEqual`; Origin- en Host-controle in de backend.
- **Foto's fotocheck:** AES-256-GCM met een eigen sleutel per lid (HKDF), lid-ID als extra controle (`fotocheck_v1/crypto.cjs`). Geen sleutel = functie uit.
- **Sleutels alleen op de server:** Claude, Stripe, Brevo, foto-sleutel en sessiesleutel staan als omgevingsvariabelen bij Render (`sync: false`), nooit in de app of in git.
- **Geen gezondheidsgegevens in localStorage:** op het apparaat staan alleen voorkeuren (taal, tekstgrootte) en kleine vlaggen (zoals "intake later"). Export en eten uitlezen houden niets op het apparaat.
- **Toestemmings-poort voor AI:** zonder AI-toestemming geen chat (`consent_required`); zonder gezondheidstoestemming geen gezondheidsantwoorden naar Claude; gezondheidsregels uit oude berichten weggefilterd; foto's alleen met foto-vinkje; PT-gegevens alleen met beide toestemmingen. Bij intrekken: chat direct gewist.
- **AI-veiligheid:** vaste pijnroute vóór en naast Claude (`youri_coach_v1/veilig.cjs`); veiligheidsregels in de systeeminstructie (geen diagnose, geen medicijnadvies, verwijzen naar huisarts of Youri, geen doping); vaste ondergrens calorieën; elk voorstel wordt door regels gecontroleerd (`rules.cjs`); niets verandert zonder "Ja" van het lid; bij PT-klanten keurt Youri eerst.
- **Export en wissen:** `privacy_v1` (export zonder geheimen; wissen stopt eerst Stripe, dan database, login, foto's, app, meldingen; ontbrekende stappen worden gelogd).
- **Opruimen na 90 dagen:** dagelijkse controle, melding op dag 76, wissen op dag 90. Nooit het eigenaarsaccount, nooit leden met toegang.
- **Rate limits:** export 3 per uur, verwijderen 5 per uur, mailroutes 10 per 10 minuten per adres plus een totaalplafond.
- **Mails:** geen gezondheidsgegevens in servicemails (alleen pakket, data en bedragen); logs tonen nooit een volledig e-mailadres.
- **Push:** inhoud alleen `{lang, topic}`; rustige uren 22:00-07:00; max. 3 per dag. Nu nog niet actief online.
- **AI-kosten:** nooit automatisch bijkopen; harde maandgrens.

### 5.2 Organisatorisch

- Privacyverklaring v1.1 en algemene voorwaarden v1.1 op de website; aanvullende voorwaarden App en Youri AI.
- Aparte toestemmingen met versie en tijd vastgelegd; nieuwe tekstversie = opnieuw vragen.
- Youri leest AI-gesprekken niet mee (alleen bij concrete aanwijzing van misbruik; vastleggen).
- Label "AI-coach, geen mens" en uitleg in het toestemmingsscherm (AI-verordening art. 50). *Te bevestigen door Youri dat het label in de chat staat.*
- Datalekprocedure en datalekregister (privacyverklaring h. 14). *Te bevestigen door Youri dat het register bestaat.*
- Verwerkersovereenkomsten met alle verwerkers (zie open punten).
- Beveiligingsscan uitgevoerd in december 2026 (vorige DPIA-versie).
- Deze DPIA elk jaar opnieuw bekijken, en eerder bij een nieuwe AI-functie, een ander model of een incident.

### 5.3 Maatregel per risico

| Nr | Maatregelen | Restrisico |
|---|---|---|
| R1 | Apart AI-vinkje; geen naam/e-mail/ID; alleen samenvatting 7 dagen; gezondheid alleen met eigen vinkje; Anthropic traint niet op zakelijke data; SCC in DPA (contractpartij Anthropic Ireland); 30 dagen bewaring; intrekken altijd mogelijk. **Voorwaarde:** DPA met SCC aantoonbaar geaccepteerd en bewaard. | **Middel** |
| R2 | Vaste pijnroute; veiligheidsregels; calorie-ondergrens; regelcontrole op elk voorstel; "Ja" van het lid nodig; Youri keurt bij PT; disclaimer "geen medisch advies"; voorzichtige standaard zonder gezondheidsgegevens. | **Middel** |
| R3 | RLS, security definer, versleutelde sessies, CSRF, HSTS, TLS, rate limits, sleutels alleen op de server, foto's versleuteld (fotocheck). | **Laag** |
| R4 | Foto niet bewaard, geen naam/ID mee, lid drukt zelf op de knop. **Nog nodig:** controle op AI-toestemming toevoegen en eten uitlezen noemen in de privacyverklaring (bewust uitgesteld: "AI later"). | **Middel** tot het is opgelost, daarna **laag** |
| R5 | Opslag hoort bij het bijhouden van training (overeenkomst); naar Claude alleen met AI-toestemming. **Nog nodig:** jurist laten kiezen: of gewicht/slaap/check-in onder de gezondheidstoestemming brengen, of de privacyverklaring h. 3/5 duidelijker maken. | **Middel** |
| R6 | Alleen voor PT-klanten met relatie en toestemming om te delen; database versleuteld bij Supabase (standaard schijfversleuteling, *te bevestigen*). **Nog nodig:** dezelfde AES-versleuteling als de fotocheck, en een eigen foto-vinkje of de tekst in de privacyverklaring aanpassen. | **Middel** |
| R7 | Label en uitleg; Youri AI spreekt als "Youri AI". | **Laag** |
| R8 | Verplicht vinkje 18+; voorwaarden en privacyverklaring alleen voor 18+; melden = verwijderen. | **Laag** |
| R9 | Automatisch opruimen na 90 dagen; direct wissen; chat wissen bij intrekken; sessies 30 dagen; IP 10 minuten. **Nog nodig:** logs, back-ups en mailbox-termijnen bevestigen. | **Laag/middel** |
| R10 | Privacyverklaring zegt: zet geen gezondheidsinformatie in het formulier. Na wijziging r8 gaat het formulier via de eigen server en Brevo (EU) in plaats van FormSubmit (VS). **Nog nodig:** de hulptekst "bijvoorbeeld blessures" weghalen. | **Laag/middel** |
| R11 | Alleen "Je hebt een nieuwe melding" of vast onderwerp; inhoud pas na inloggen. | **Laag** |
| R12 | Export en wissen in de app; ontbrekende stappen gelogd; Youri kan het afmaken. | **Laag** |
| R13 | Meldingen bij 80% en op; nooit automatisch bijkopen. | **Laag** |
| R14 | Alleen als het lid zelf inspreekt; genoemd in de privacyverklaring. | **Laag** |

---

## 6. Restrisico en conclusie

**Restrisico.** Na de maatregelen is geen enkel risico meer "hoog". Het hoogste restrisico is **middel**: doorgifte naar Anthropic in de VS (R1), verkeerd AI-advies (R2), en drie punten waar code en privacyverklaring nog niet helemaal gelijk lopen (R4, R5, R6).

**Voorafgaande raadpleging AP (art. 36)?** Die is alleen verplicht als er na de maatregelen nog een **hoog** restrisico overblijft dat niet te verkleinen is. Dat is hier niet zo: de risico's zijn bekend, er zijn maatregelen, en de open punten zijn op te lossen met een contract (DPA), een kleine codewijziging en een tekstaanpassing. Eerlijk gezegd: die conclusie geldt **alleen als** de open punten hieronder zijn afgerond vóór de app live gaat met echte leden en echte betalingen. Vooral:

1. de DPA met Anthropic (met SCC) is aantoonbaar geaccepteerd en bewaard;
2. eten uitlezen controleert de AI-toestemming en staat in de privacyverklaring;
3. de tekst over foto's en gezondheidsgegevens in de privacyverklaring klopt met wat de app doet (of de app wordt aangepast).

Lukt punt 1 niet (geen geldige doorgiftewaarborg), dan is het restrisico voor R1 hoog. Dan Youri AI niet aanzetten voor echte leden, of eerst overleggen met een jurist of de AP.

**Conclusie (concept):** met de maatregelen en na afronding van de open punten is het restrisico aanvaardbaar. Voorafgaande raadpleging van de AP is dan niet nodig. Opnieuw bekijken: bij een nieuwe AI-functie, een ander AI-model of andere aanbieder, als push echt aangaat, als de Apple/Google-koppeling live gaat, bij een datalek, en in elk geval eens per jaar (volgende keer uiterlijk december 2027).

---

## 7. Open punten voor Youri

Dit zijn dingen die alleen Youri kan regelen of bevestigen.

1. **Anthropic:** controleer dat je account onder de Commercial Terms valt met de Data Processing Addendum (DPA) en de standaardcontractbepalingen (SCC), met Anthropic Ireland als contractpartij. Download en bewaar beide als PDF. Bevestig dat er geen training op je gegevens plaatsvindt en dat de bewaartermijn 30 dagen is.
2. **Supabase:** DPA ondertekenen of downloaden via het dashboard en bewaren. Bevestig de regio Frankfurt voor het productieproject. Bevestig hoe lang back-ups bewaard blijven (privacyverklaring zegt max. 30 dagen) en dat de schijf versleuteld is.
3. **Render:** DPA accepteren en bewaren. Bevestig regio Frankfurt voor productie. Zoek op hoe lang Render logs bewaart bij jouw abonnement (privacyverklaring zegt max. 30 dagen).
4. **Cloudflare:** bevestig of Cloudflare echt vóór de app staat (via Render) en onder welke voorwaarden/DPA. Bewaar die.
5. **Stripe:** bij live gaan de DPA (onderdeel van de Stripe Services Agreement) bewaren. Nu staat Stripe in testmodus.
6. **Brevo:** DPA accepteren en bewaren (login-, service- en straks formuliermails). Productie nog instellen; vul daar ook KvK en adres in voor de voettekst van mails.
7. **GitHub (website):** bevestig dat je de voorwaarden van GitHub accepteert voor de hosting van de website (DPA via GitHub-voorwaarden).
8. **FormSubmit stoppen:** na wijziging r8 de oude FormSubmit-koppeling opzeggen en FormSubmit uit de privacyverklaring halen (h. 7, 8 en 10 en de privacy-pagina van de website).
9. **Websiteformulier:** de hulptekst "bijvoorbeeld blessures" bij Opmerkingen weghalen (strijdig met "zet geen gezondheidsinformatie in het formulier").
10. **Mailbox info@:** opruimen van formulierberichten zonder vervolg na 3 maanden. Bevestig hoe je dat doet (bijvoorbeeld een vaste maandelijkse controle).
11. **Eten uitlezen (AI, later):** laten bouwen dat eten uitlezen de Youri AI-toestemming controleert, en het noemen in de privacyverklaring (h. 7 en 12). Tot die tijd: niet live aanzetten voor echte leden, of bewust besluiten.
12. **Foto's voor Youri (PT):** kiezen: deze foto's ook versleutelen zoals de fotocheck en een eigen foto-vinkje toevoegen, of de privacyverklaring aanpassen. Leg je keuze vast.
13. **Gewicht, maten, slaap, check-in:** met een jurist kiezen of dit onder de aparte gezondheidstoestemming valt of onder de overeenkomst. Pas daarna de app of de privacyverklaring (h. 3 en 5) aan.
14. **Apple/Google-koppeling (stappen, slaap):** bevestig of die al live is. Zo ja: noemen in de privacyverklaring en in deze DPIA.
15. **Label "AI-coach, geen mens":** bevestig dat dit zichtbaar in de chat staat.
16. **Datalekregister:** bevestig dat je een datalekregister bijhoudt (een simpel document is genoeg) en weet hoe je binnen 72 uur meldt bij de AP.
17. **Beroeps- en bedrijfsaansprakelijkheidsverzekering:** bevestig of je verzekering ook online coaching en de app (AI-advies) dekt. Eventueel een cyberverzekering overwegen.
18. **Functionaris gegevensbescherming:** bevestig (eventueel met een jurist) dat een FG niet verplicht is.
19. **Pushmeldingen:** zodra je VAPID-sleutels online zet, gaan er echte pushberichten via Apple/Google/Mozilla. Laat deze DPIA dan even nalopen.
20. **Vaststellen:** deze DPIA lezen, eventueel laten controleren door een jurist, en vaststellen met datum en handtekening. Daarna een jaarlijkse herinnering zetten.

---

*Vastgesteld door: ______________________ (Youri Zorge) · Datum: ____________*
