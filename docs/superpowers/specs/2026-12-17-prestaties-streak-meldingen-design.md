# Fase 8: prestaties, weekstreak en meldingen (lokale duurzame app)

Datum: 17-12-2026. Eigenaar: Youri Zorge. Masterplan: Phase 8 - Gamification + Notifications.
Alleen de lokale duurzame app (127.0.0.1:18780, PG17 lokaal). Geen productie, geen echte push-provider,
geen echte AI.

## Waarom

Leden blijven trainen (en betalen) omdat ze hun eigen voortgang zien en op tijd een duwtje krijgen,
niet omdat de app ze lastigvalt. Masterplan: "Avoid childish XP mechanics", streaks moeten
vakantie/rust respecteren, meldingen nuttig en niet spammy, met voorkeuren en frequentielimiet.

## Besluiten van Youri (17-12-2026)

- **Weekstreak (optie A).** Een week telt als het lid minstens één keer echt traint (zelfde definitie als
  de loyaliteitskorting: dag in het growth_v1-trainingslogboek, ≥3 sets, servertijd).
- **Pauze**: het lid zet zelf vakantie/blessure aan, maximaal 4 weken per kalenderjaar; de streak staat
  dan stil in plaats van te breken.
- **Prestaties die blijven** (duurzaam opgeslagen): eerste training; 10 / 25 / 50 / 100 trainingen;
  4 / 12 / 26 / 52 weken op rij; eerste trainingsmaand (= eerste getelde maand van de loyaliteitskorting).
- **Meldingen voor alle leden**, niet alleen Youri AI: prestatie behaald; "je streak loopt gevaar"
  (zondag, als de week nog geen training heeft); loyaliteitsbeloning gekregen; proefperiode of
  abonnement loopt bijna af. In-app standaard aan, push opt-in, elke soort los uit te zetten.
  Stille uren 22:00-07:00, en samen met de Youri AI-meldingen maximaal 3 per dag.
- **Beheer**: per lid de streak en de prestaties, zodat Youri ziet wie afhaakt.

## Doelen en niet-doelen

- Doel: één duurzame bron voor streak en prestaties, gevoed door het bestaande trainingslogboek.
- Doel: één meldingeninbox voor alle leden, met dezelfde regels als de Youri AI-meldingen.
- Niet: punten/XP, ranglijsten, openbare feed, vergelijken met andere leden.
- Niet: echte pushbezorging (blijft de bestaande lokale simulatie); geen e-mail.
- Niet nu: **doel-mijlpalen 25/50/75/100%**. De huidige doelen zijn soorten (fitter, spieren, sterker)
  zonder meetbaar eindpunt. Komt terug zodra Progressie (fase 5) meetbare doelen heeft. (Notitie aan Youri.)
- Anti-doel: een melding die schuld aanpraat, een streak die breekt door ziekte/vakantie, meer dan
  3 meldingen op een dag, meldingen 's nachts.

## Regels

### Week en streak
- Een week = maandag 00:00 t/m zondag 23:59 Amsterdamse tijd (kalenderweek), op basis van de dagstrings
  van het trainingslogboek (geen milliseconden-blokken; zie fase 7 minor M1).
- Streak = aantal opeenvolgende weken met een training, terugtellend vanaf de laatste afgesloten week.
  De lopende week telt mee zodra er een training in zit; zonder training breekt hij nog niet (pas na zondag).
- Een pauzeweek telt niet mee en breekt niets. Pauze wordt per hele week gezet (de lopende of een
  volgende week), maximaal 4 weken per kalenderjaar; in een pauzeweek trainen mag en telt dan gewoon mee.
- Langste streak ooit wordt bewaard.

### Prestaties
- Vast lijstje (zie besluiten). Eenmaal behaald blijft behaald, ook als een bron later wijzigt.
- Elk behaald item heeft datum (servertijd) en wordt één keer gemeld.

### Meldingen
- Soorten: `prestatie`, `streak`, `beloning`, `abonnement`. Per soort aan/uit; in-app standaard aan,
  push standaard uit (opt-in, via de bestaande lokale pushsimulatie).
- Gedeelde daglimiet met de Youri AI-meldingen: samen maximaal 3 per lokale dag. Bij krapte gaat
  `abonnement` voor, dan `streak`, `beloning`, `prestatie`; wat niet past vervalt (geen inhaal).
- Stille uren 22:00-07:00 lokaal: niets plannen of tonen-als-nieuw; een prestatie behaald 's nachts
  verschijnt om 07:00.
- Max één melding per soort per dag. "Streak loopt gevaar" alleen op zondag 18:00, alleen bij een streak ≥2
  en geen training en geen pauze die week.
- Abonnement: 3 dagen voor einde proefperiode, en 3 dagen voor een geplande opzegging.
- Teksten in Youri's toon, kort, Nederlands (NL/EN/DE waar de app dat al doet).

## Aanpak (gekozen)

Nieuwe duurzame module (zelfde opbouw als growth_v1/geld_v1: pure regels, store met mutaties,
Python-pijp met eigen tag, eigen schema, service, front, ui). Bron: het growth_v1-trainingslogboek,
de growth-loyaliteit en billing (proef/abonnement). De bestaande procesgeheugen-trofeeënkast blijft
in de oude preview; in de duurzame app vervangt het nieuwe scherm hem.

Overwogen en niet gekozen:
- De bestaande `rewards_ledger`/trofeeënkast duurzaam maken: telt andere bronnen (maaltijden,
  check-ins) en is procesgeheugen-gebouwd; ombouwen is meer werk dan opnieuw op het logboek.
- Alles in de Youri AI-meldingen stoppen: die zijn alleen voor AI-leden en standaard uit.

## Besluit van Youri na de bouwerscheck (17-12-2026)

- **Blessure/gezondheidsmelding = automatische pauze (optie A).** Zolang het lid in de app een
  blessure/gezondheidsklacht heeft aanstaan (de bestaande gezondheidsschakelaar, `healthLatch` in de
  member-view), breekt de streak niet, telt die week niet mee voor de 4 pauzeweken en komt er geen
  "streak loopt gevaar". Een week geldt als gezondheidspauze als de schakelaar in die week op enig moment
  aan stond (vastgelegd door de server bij elke tick/actie, want de schakelaar zelf heeft geen historie).
  Prestatie-, beloning- en abonnementsmeldingen gaan gewoon door.

## Keuzes na de bouwerscheck (Claude, 17-12-2026)

- **Tijd en planning:** alle nieuwe regels in vaste tijdzone Europe/Amsterdam, ook zonder zone-voorkeur.
  Klok = de billing-simulatieklok (zoals growth_v1), dus "Testen → dagen vooruit" schuift weekgrenzen,
  zondag 18:00 en stille uren mee via de bestaande `afterAge`-hook. Meldingen worden gepland door een
  eigen uurlijkse tick (plus bij elke relevante actie), niet alleen bij het openen van de app, zodat
  "streak loopt gevaar" ook komt bij wie de app niet opent.
- **Voor wie:** alleen leden (member-rol), zowel Route A (PT) als B. Niet voor eigenaar/trainer-accounts.
  Abonnementsmeldingen altijd (als de soort aan staat); de rest volgt de gezondheidsregel hieronder.
- **Daglimiet over twee systemen:** wie het eerst geplaatst is vult de dag; een nieuwe melding verdringt
  nooit een al geplande of getoonde. Geteld worden geplande, geleverde en geziene meldingen van beide
  systemen samen (≤3). Binnen dezelfde tick gaat `abonnement` > `streak` > `beloning` > `prestatie`.
- **Terugwerkend:** bij de eerste berekening worden streak en prestaties uit de bestaande logdagen
  berekend, **stil** (geen meldingen voor wat vóór de start al behaald was).
- **Pauze:** alleen voor de lopende of een toekomstige week, niet achteraf; intrekken kan alleen voor een
  week die nog niet begonnen is. De 4-weken-limiet telt per jaar van de maandag van die week.
- **Gewijzigde logdag:** streak wordt altijd opnieuw berekend; prestaties zijn definitief.
- **Abonnement:** proef-einde en geplande opzegging zijn aparte triggers, elk één keer; een betalend lid
  zonder opzegging krijgt geen abonnementsmelding.

## Aan de bouwer

- Hoe de gedeelde daglimiet met de Youri AI-meldingen technisch telt (een gezamenlijke teller of
  het ene systeem leest het andere), zolang het totaal ≤3 per dag is en het testbaar is.
- Waar precies op het scherm (Vandaag: streak-regel; Instellingen: meldingen + pauze; Beheer: overzicht),
  in de bestaande fjord-stijl; volledige vormgeving is fase 12.
- Eigenaar "Testen → dagen vooruit" moet ook deze data meeschuiven.
