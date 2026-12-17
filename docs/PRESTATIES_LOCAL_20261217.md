# Prestaties, streak en meldingen (lokale app)

Alleen in de lokale testapp (http://127.0.0.1:18780). Geen echte pushberichten, geen echte ledengegevens.
Ontwerp: `docs/superpowers/specs/2026-12-17-prestaties-streak-meldingen-design.md`. Code: `_offline/phase6e_server_v1/achieve_v1`.

## Streak (weken op rij)

- Een week (maandag t/m zondag, Nederlandse tijd) telt als je **minstens één training** hebt afgerond
  (dezelfde training als bij de loyaliteitskorting: minstens 3 sets, datum van de server).
- Lid ziet bovenaan **Vandaag**: "7 weken op rij getraind" en "Langste: 12 weken".
- De lopende week breekt de streak nooit: die telt pas mee als je traint, of als hij voorbij is.

## Pauze (vakantie of blessure)

- In **Instellingen → Pauze**: "Pauze deze week" of "Pauze volgende week". Een pauzeweek telt niet mee
  en breekt de streak niet.
- Maximaal **4 pauzeweken per jaar**. Een geplande pauze kun je intrekken zolang die week nog niet begonnen is.
- **Blessure of ziek gemeld in de app?** Dan staat die week vanzelf op pauze, zonder dat het
  van de 4 pauzeweken afgaat.

## Prestaties (blijven voor altijd)

Eerste training · 10 / 25 / 50 / 100 trainingen · 4 / 12 / 26 / 52 weken op rij · Eerste trainingsmaand.
Lijst met datum in **Instellingen → Mijn prestaties**, met daaronder wat nog te behalen is.
Wat een lid al gehaald had vóór deze functie, verschijnt stil (zonder melding).

## Meldingen

- Soorten: **Prestaties**, **Streak** (zondag 18:00–22:00 als je deze week nog niet trainde en je streak
  minstens 2 weken is), **Beloningen** (loyaliteitskorting, uitnodiging), **Abonnement**
  (3 dagen voor het einde van de proefperiode of van een opgezegd abonnement).
- Nooit tussen 22:00 en 07:00 (komt dan om 07:00), elke soort hooguit 1 per dag, en samen met
  Youri AI-meldingen **hooguit 3 per dag**. Volgorde als er te veel zijn: abonnement, streak, beloning, prestatie.
- Elke soort kan uit in **Instellingen → Meldingen**. "Ook als pushbericht" wordt bewaard,
  maar echte pushberichten naar de telefoon komen pas met de app-installatie (fase 12).

## Voor Youri

- **Beheer → Streaks en prestaties**: per lid de huidige streak, langste streak, laatste training en
  aantal prestaties. Leden zonder streak staan bovenaan (rood), zodat je ziet wie een duwtje kan gebruiken.
- Testen met **Testen → tijd vooruit**: weken, pauzes en meldingen schuiven mee.
- De oude prijzenkast blijft alleen in de oude preview; de lokale app toont "Mijn prestaties".
