# Verwerkingsregister FitMetZorge

**Register van verwerkingsactiviteiten (artikel 30 lid 1 AVG)**

Versie 1.0 (concept) · 23 december 2026 · intern document, niet voor de website

| | |
|---|---|
| Verwerkingsverantwoordelijke | Youri Zorge, eenmanszaak FitMetZorge (Fit Met Zorge) |
| KvK / btw-id | 42111099 / NL005501576B24 |
| Adres | Stompe Torenlaan 1A, 4634 VS Woensdrecht |
| Contact privacy | info@fitmetzorge.com · 06 3042 2117 |
| Functionaris gegevensbescherming | Geen (niet verplicht). *Te bevestigen door Youri / jurist.* |
| Diensten | App appfmz.nl (met Youri AI) en website www.fitmetzorge.com |
| Bron | Broncode branch claude/r8-dpia, `deploy/render.yaml`, privacyverklaring v1.1 (23 december 2026). Zie ook `DPIA-FitMetZorge.md`. |

> **Uitleg.** Eén regel per verwerking. Waar de code niets zegt staat **"te bevestigen door Youri"**. "Na r8" betekent: de situatie na de wijziging waarbij de websiteformulieren via de app-server en Brevo gaan in plaats van via FormSubmit.

## Vaste verwerkers en waar ze zitten

| Verwerker | Wat | Locatie | Doorgifte buiten EER en waarborg |
|---|---|---|---|
| Supabase | Database en inloggen | Frankfurt (EU) | Amerikaans bedrijf; toegang vanuit de VS mogelijk (support). DPF en/of SCC in DPA. *DPA te bevestigen door Youri.* |
| Render | App-server | Frankfurt (EU), `region: frankfurt` | Amerikaans bedrijf. DPF en/of SCC in DPA. *Te bevestigen door Youri.* |
| Cloudflare | Netwerk vóór de app-server (via Render) | Wereldwijd | VS mogelijk. DPF en/of SCC. *Te bevestigen door Youri.* |
| Anthropic (Claude) | Youri AI | VS | SCC in de DPA van Anthropic (contractpartij Anthropic Ireland), waar van toepassing DPF. *DPA te bevestigen door Youri.* |
| Stripe | Betalingen (nu testmodus) | EU-entiteit, VS mogelijk | DPF en SCC. Deels zelf verantwoordelijk. |
| Brevo | E-mail | EU (Frankrijk) | Geen doorgifte bekend. *DPA te bevestigen door Youri.* |
| GitHub Pages | Hosting website | VS | DPF en/of SCC. *Te bevestigen door Youri.* |
| Pushdiensten (Apple, Google, Mozilla) | Afleveren push (nu nog uit) | Buiten EER mogelijk | Inhoud bevat geen persoonsgegevens; wel technisch abonnementsadres en IP. |

## Register

| Nr | Naam en doel | Grondslag | Betrokkenen | Persoonsgegevens (bijzondere vet) | Ontvangers / verwerkers | Buiten EER + waarborg | Bewaartermijn | Beveiliging |
|---|---|---|---|---|---|---|---|---|
| 1 | **Websiteformulieren** (contact, gratis intake, pakket aanmelden): vraag beantwoorden, intake plannen. **Na r8:** via app-server naar Brevo naar info@. | Stappen vóór overeenkomst (6.1b) | Websitebezoekers | Naam, e-mail, telefoon, doel, voorkeur dag/tijd, opmerking. **Mogelijk gezondheid** als iemand dat zelf in "Opmerkingen" zet (hulptekst noemt nu nog "blessures"). IP-adres. | Render, Cloudflare, Brevo, mailbox info@ (*mailprovider te bevestigen door Youri*). GitHub ziet het bezoek. | Render/Cloudflare/GitHub: VS mogelijk, DPF/SCC. Brevo: EU. (Vóór r8: FormSubmit, VS.) | Zonder vervolg max. 3 maanden na laatste contact (privacyverklaring). *Opruimen mailbox te bevestigen door Youri.* | HTTPS; honeypot tegen spam; rate limit mailroutes (10 per 10 min per adres + totaalplafond). *Details r8 te bevestigen.* |
| 2 | **Account en inloggen**: account maken, inloggen, sessies, 18+ en akkoord voorwaarden vastleggen | Overeenkomst (6.1b) | Leden, PT-klanten | Naam, e-mail, gebruikersnaam, wachtwoord (gehasht bij Supabase), account-ID, rol, taal, akkoord-versie (`AV-v1.1+privacy-v1.1`), bevestiging 18+ | Supabase (Auth), Render, Brevo (login- en herstelmails via SMTP van Supabase) | Zie vaste verwerkers | Zolang account loopt. Zelf verwijderd: direct. Zonder toegang: wissen na 90 dagen niet gebruikt (melding dag 76). Sessies 30 dagen. | RLS; cookie `__Host-fmz` HttpOnly/Secure/SameSite=Lax; sessietokens AES-GCM versleuteld; CSRF-token; HSTS; TLS verify-full naar database |
| 3 | **Training, voeding en trackers**: schema's, trainingslogs, maaltijden, water, stappen, records, doelen | Overeenkomst (6.1b) | Leden | Intake (doel, niveau, plek, minuten, dagen, dieet), geslacht, leeftijd, lengte, schema's, sets/herhalingen/gewichten, maaltijden, kcal/macro's, wat je niet eet, **allergieën** | Supabase, Render | Zie vaste verwerkers | Zolang account loopt; daarna direct (zelf wissen) of na 90 dagen zonder toegang | RLS en security definer-functies; alleen eigen gegevens; geen gezondheidsgegevens in localStorage |
| 4 | **Lichaam, herstel en check-in**: gewicht, omtrekmaten, streefgewicht, slaap, spierpijn, wekelijkse check-in (energie, slaap, stress, honger) | Nu: overeenkomst (6.1b). *Of uitdrukkelijke toestemming (9.2a) nodig is: te bevestigen door jurist (zie DPIA R5).* | Leden | **Gewicht, maten, slaap, spierpijn, energie, stress** (gezondheid). Stappen/slaap mogelijk uit Apple/Google-koppeling (*live? te bevestigen*). | Supabase, Render; naar Anthropic alleen met Youri AI-toestemming (zie 7) | Zie vaste verwerkers | Zolang account loopt. Check-ins gewist bij intrekken AI-toestemming (behalve bij PT-klant). | Als 3 |
| 5 | **Gezondheidsvragen en blessures**: veilig trainen (bijv. lagere maximale inspanning) | Uitdrukkelijke toestemming (6.1a + 9.2a), eigen vinkje, versie `2026-12-23` | Leden die toestemming geven | **Hoge bloeddruk, hart, diabetes, medicijnen, zwanger of net bevallen (met details), pijn en blessure** | Supabase, Render; naar Anthropic alleen met deze toestemming én Youri AI-toestemming | Zie vaste verwerkers; Anthropic SCC | Tot intrekken; dan direct gewist (ook gezondheidsregels uit chats). Anders als 3. | Zonder toestemming niet bewaard; regels gebruiken dan de voorzichtige standaard; filter op gezondheidsregels in chat (`gezondheid_toestemming.cjs`) |
| 6 | **Fotocheck**: Youri AI vergelijkt voortgangsfoto's (voor, zij, achter) | Uitdrukkelijke toestemming (9.2a): fotocheck-vinkje (`fotocheck-1`) én foto-vinkje bij Youri AI | Youri AI-leden (niet PT-klanten) | **Voortgangsfoto's** (max. 90 KB per foto, max. 12 sets), datum, AI-beoordeling | Supabase, Render, Anthropic (alleen de foto's, geen naam of ID) | Anthropic VS: SCC | Direct gewist bij intrekken; 30 dagen na einde Youri AI; 30 dagen na start PT; oudste set weg boven 12 sets | AES-256-GCM per lid (HKDF-sleutel, lid-ID als AAD); sleutel alleen op server; geen sleutel = functie uit |
| 7 | **Youri AI-coach**: chat, schema-voorstellen, aanpassen, weekupdate-tekst, bijsturen, duwtjes | Uitdrukkelijke toestemming (6.1a + 9.2a), AI-vinkje versie `2026-12-23`; alleen 18+ | Leden met Youri AI-pakket of proef | Vragen en antwoorden (max. 20 berichten), voorstellen, geslacht, leeftijd, lengte, **gewicht, streefgewicht, taille**, intake, **allergieën**, schema's, trackers en dagboek 7 dagen, records, PT-status. **Gezondheidsantwoorden alleen met toestemming 5.** Geen naam, e-mail of ID. | Anthropic (Claude Sonnet 5.5), Supabase, Render | Anthropic VS: SCC (*DPA te bevestigen door Youri*) | Chat in app: tot zelf wissen of intrekken (dan direct). Bij Anthropic: standaard 30 dagen (*te bevestigen*). | Toestemmings-poort (`consent_required`); vaste pijnroute; veiligheidsregels; regelcontrole op voorstellen; niets zonder "Ja"; sleutel alleen op server; AI-kosten met harde grens |
| 8 | **Eten uitlezen**: tekst of foto van een maaltijd wordt een voorstel met producten | *Bedoeld: toestemming Youri AI. In de code nu alleen AI-pakket gecontroleerd (zie DPIA R4). Te regelen ("AI later").* | Leden met AI-pakket | Tekst over eten (max. 300 tekens) of **foto van een bord** (max. 90 KB). Geen naam of ID. | Anthropic (Claude Haiku 5.5), Render | Anthropic VS: SCC | Foto en tekst niet bewaard; alleen het bevestigde voorstel komt in het voedingslog (zie 3) | Controle type, grootte en "magic bytes"; één tegelijk per lid; tegoed pas na geldig antwoord. *Nog niet in privacyverklaring.* |
| 9 | **Personal Coaching**: Youri ziet gegevens van PT-klanten, keurt AI-schema's, ontvangt foto's, agenda, notities; PT-assistent en sparren met Claude | Overeenkomst (6.1b); gegevens delen met Youri en "laatst actief" op toestemming (6.1a); via Claude alleen met AI-toestemming klant én deel-toestemming | PT-klanten | Als 3, 4 (en 5 met toestemming), afspraken, notities, check-ins, **foto's voor Youri** (max. 90 KB), "laatst actief" | Supabase, Render; Anthropic voor sparren/concepten (alleen met beide toestemmingen) | Anthropic VS: SCC | Zolang de relatie loopt; daarna als 2. *Termijn foto's voor Youri na einde PT: te bevestigen door Youri.* | Alleen eigenaar-account; zonder deel-toestemming geen app-gegevens zichtbaar. **Foto's voor Youri nu niet extra versleuteld** (alleen opslag Supabase; zie DPIA R6). |
| 10 | **Abonnementen, AI-tegoed en betalingen** | Overeenkomst + wettelijke plicht (6.1b/c) | Betalende leden | Pakket, start/eind, opzegging, bedragen, betaalstatus, AI-gebruik per maand, tegoedpakketten, toestemmingsbewijs. Kaartgegevens alleen bij Stripe. Stripe-klant met account-ID in metadata. | Stripe (nu testmodus), Supabase, Render | Stripe: DPF en SCC | 7 jaar (fiscaal); na wissen account alleen gekoppeld aan anoniem account-nummer | Stripe-sleutel alleen op server; webhooks met handtekeningcontrole, status altijd opnieuw bij Stripe opgehaald; eerst Stripe stoppen vóór wissen |
| 11 | **Facturen en administratie PT** | Overeenkomst + wettelijke plicht (6.1b/c) | PT-klanten | Naam, afspraken, facturen, betalingen | Bank, boekhouder (*te bevestigen door Youri*) | *Te bevestigen* | 7 jaar | *Te bevestigen door Youri (waar staan facturen?)* |
| 12 | **Servicemails** (bevestiging opzeggen/herroepen, herinnering verlenging) | Overeenkomst (6.1b) | Leden | E-mail, pakket, data, bedragen. Geen gezondheidsgegevens. | Brevo | EU | Verstuurd binnen 3 dagen; mail-lijst geleegd bij wissen account | Max. 3 pogingen; logs tonen nooit volledig e-mailadres; alleen echt als KvK en adres zijn ingevuld |
| 13 | **Meldingen en push**: bel in de app, herinneringen, weekupdate; optioneel push naar telefoon | Overeenkomst (bel); toestemming (push aanzetten) | Leden | Pushabonnement (endpoint en sleutels, max. 5 apparaten), meldingsinstellingen. Pushinhoud alleen `{lang, topic}`. | Apple, Google of Mozilla pushdienst (alleen technisch). **Nu nog uit:** geen VAPID-sleutels online. | Buiten EER mogelijk; geen inhoud | Tot uitzetten, uitloggen of wissen account | Rustige uren 22:00-07:00; max. 3 per dag; geen persoonsgegevens in push |
| 14 | **Gebruikstellingen ("Cijfers")** en opzegredenen | Gerechtvaardigd belang (6.1f) | Alle leden | Tijdelijke weekcode per lid, anonieme aantallen, opzegreden zonder naam | Supabase, Render | Zie vaste verwerkers | Weekcodes 1 week; aantallen anoniem blijvend | Geen aantallen onder 5, geen percentages onder 20 leden |
| 15 | **Beveiliging en logging**: misbruik voorkomen, fouten zoeken | Gerechtvaardigd belang (6.1f) | Alle gebruikers en bezoekers | IP-adres, browser, tijdstip, foutmeldingen | Render, Cloudflare, Supabase (eigen logs) | VS mogelijk, DPF/SCC | IP voor rate limit: 10 minuten in geheugen. Logs leveranciers: privacyverklaring zegt max. 30 dagen. *Te bevestigen door Youri.* | Logs zonder sleutels (Claude-sleutel wordt gemaskeerd), zonder volledig e-mailadres |
| 16 | **Privacyrechten**: export, verwijderen, automatisch opruimen, logboek wissingen | Wettelijke plicht (6.1c) | Alle leden | Alle eigen gegevens (export); logboek: tijd, account-ID, wie, ontbrekende stappen | Supabase, Render, Stripe (stoppen abonnement) | Zie vaste verwerkers | Logboek wissingen: *termijn te bevestigen door Youri* | Bevestigingswoord; rate limits; eigenaar alleen met extra vinkje; export zonder geheimen |
| 17 | **Back-ups** | Gerechtvaardigd belang (6.1f) | Alle leden | Kopie van de database | Supabase | Frankfurt | Privacyverklaring zegt max. 30 dagen. *Te bevestigen door Youri.* | Versleuteld bij Supabase (*te bevestigen*); bij herstel verwijderingen opnieuw uitvoeren |
| 18 | **Spraakinvoer chat** | Toestemming (lid kiest zelf inspreken) | Leden die inspreken | Stem (bij de browser), tekst | Spraakdienst van de browser (Google, Apple) | Buiten EER mogelijk; voorwaarden browser | Niet bij FitMetZorge bewaard behalve de tekst in de chat (zie 7) | Alleen na actie van het lid |

## Algemene beveiligingsmaatregelen (art. 32)

- Versleutelde verbindingen (HTTPS met HSTS, database TLS verify-full).
- Toegang per lid via row level security en security definer-functies.
- Sessies in een HttpOnly/Secure-cookie, tokens versleuteld, CSRF-bescherming.
- Fotocheck-foto's AES-256-GCM per lid.
- Alle API-sleutels alleen als omgevingsvariabele op de server (Render), niet in git of op de telefoon.
- Geen gezondheidsgegevens in de opslag van de browser.
- Rate limits op export, verwijderen en mailroutes.
- Export, verwijderen en automatisch opruimen na 90 dagen zonder toegang.
- Beveiligingsscan december 2026.

## Wijzigingen

| Versie | Datum | Wat |
|---|---|---|
| 1.0 concept | 23-12-2026 | Eerste volledige register uit de code. Vervangt deel 1 van `docs/privacy/Verwerkingsregister_en_DPIA_v1.0_concept.html` (19-12-2026; daarin stond de database nog in Ierland). Websiteformulieren beschreven na wijziging r8. |

*Bijgehouden door: Youri Zorge · Laatst gecontroleerd: ____________*
