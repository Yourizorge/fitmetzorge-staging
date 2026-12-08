# Parallelle appintegratie en zichtbare beloningsfeedback — 8 december 2026

Historisch checkpoint `d3b58bc`: onderstaande badgevraag was toen nog open.
De owner heeft daarna de concrete regels, dagelijkse openingsstreak en
trofeeënkast geaccepteerd. Zie `PRODUCT_REWARDS_INTEGRATION_20261208.md` voor
de huidige uitwerking en het afzonderlijke, nieuwe verificatiebewijs.

Status: **LOCAL SYNTHETIC APP INTEGRATION — TECHNICAL PASS**.
Productbranch `product-parallel-next`, start `c08fe0ae84296c83969d6aa6cdddfe4702fcd47f`.
Vier agents en Main, afzonderlijke schrijfgebieden. Main integreert en publiceert
uitsluitend deze branch. Geen nieuwe PG/Auth-poging, main-merge of Pages-release.

## Ownersturing en concrete nieuwe bediening

De owner accepteert de brede beloningsrichting en vraagt korte meldingen die in
beeld verschijnen. Dit is geen akkoord op exacte badge-/streakdrempels of
correctiebeleid. Die vraag is gebundeld voorgelegd; geen willekeurige badgeledger.

De eerdere vier modules zijn nu aangesloten in dezelfde bestaande coachkandidaat,
met dezelfde `meal_moment_preview.createModel('cohesion')`, views en reviewflow.
De optionele uitbreiding start met `product_extensions_preview.cjs --port=18779`.
Dit is een loopback HTTP/Auth-simulatie met procesgeheugen. Refresh en opnieuw
inloggen lezen diezelfde geheugenstaat zolang het proces loopt; een processtop
verliest haar. Geen nieuwe duurzame opslag of actuele PostgreSQL-integratie bewezen.

- **Voeding:** zoeken op naam, exact synthetisch barcodenummer, recent en bestaande
  favoriete voorkeuren. Product, planregel en grammen kiezen; daarna dezelfde
  bestaande voedingsreview. Annuleren bewaart de invoer. Bevestigen maakt slechts
  een voorstel: afzonderlijke bevestiging en toepassing blijven bestaan.
- **Trainer:** op het huidige cliënt-/voorstelscherm zijn de bestaande actieve en
  voorgestelde setwaarden, aparte goedkeuringsstatus en bronversies te openen.
  Geen privéchat, medische inhoud of voedingsdossier wordt toegevoegd.
- **Account:** ontbrekende abonnementsbron blijft UNKNOWN, geen verzonnen Free.
  Een selecteerbaar overzicht toont uitsluitend eigen synthetische bronmetadata.
  Ontbrekende categorieën blijven expliciet. Geen exportdownload of deleteactie.
- **Beloningsfeedback:** een positieve, sluitbare popup na exact bevestigde
  workoutafronding, herstel/check-inregistratie of afzonderlijke toepassing.
  Voorstellen en mislukte/onzekere opslag worden niet als uitgevoerd gevierd.
  NL/EN/DE, licht/donker, geen geluid/focusovername, reduced-motion en sessie-mute.

De presentatiemodule kent ook teksten voor maaltijd-, recept- en eigen-workoutopslag,
maar die zijn **niet gekoppeld aan fictieve successen**: de overeenkomstige actuele
saveketens ontbreken of vallen onder de ongeaccepteerde brede Package21-registratie.
Er worden geen eerste-keer-/punten-/streak-/badgeclaims uit een popup afgeleid.

## Aansluiting en behoud

`product_extensions.cjs` voegt uitsluitend opt-in read-only projecties toe aan de
bestaande loopback fixture. Browserpayload kan geen actor of trainerrelatie kiezen:
de fixture leidt die af uit haar geregistreerde fictieve cookieaccount en gekoppelde
werkruimte. Dit is uitdrukkelijk geen echte Auth-beveiligingsverklaring. Workspace,
versie, inputvelden en bestaande modulebinding worden opnieuw gecontroleerd.

`product_extensions_ui.js` mount de componenten in de bestaande tabs. Contextwissel
vernietigt oude controllers; late antwoorden verschijnen niet bij een ander account.
Componentknoppen vallen niet door naar de algemene `data-action`-dispatcher.
Voedingsselectie overschrijft geen bestaande onbewaarde invoer in dezelfde planregel.

Rewardfeedback volgt `submitRequest` pas na zijn bestaande exacte readback. Voor
`finish12` wordt bovendien de onafhankelijke snapshot-/registratiecontrole hergebruikt.
De idempotency-request-ID is de sleutel van de bestaande fixture-receiptmap; er is
geen nieuwe authentieke serverreceipt verzonnen. Een SHA256 van de actuele synthetische
staat bindt de presentatie; die hash is geen Auth-bewijs. Een feedbackfout mag het
bevestigde opslagresultaat niet vervangen. Logout/intrekking wist zichtbare feedback.

De metadata-inventaris gebruikt `synthetic-<exacte fixtureactor>` en een eengebaseerde
inventarisversie (`domainrevision + 1`). Aanvragen blijven aan de oorspronkelijke
workspace-/domainversie gebonden. Geen voedingsinname uit geplande maaltijden afgeleid.

De oorspronkelijke `ui.js`, HTML, domainregels, runtime-assets en frozen bronnen
zijn ongewijzigd. De nieuwe scripts/styles worden alleen door de expliciete fixtureoptie
ingeladen. Normale bestaande previewprofielen blijven ongewijzigd. Geen publieke
maplisting, SQL-bron, secrets of private bewijsbestanden worden aangeboden.

## Verificatie en oorspronkelijke fouten

- Main: **230/230** definitieve lokale controles, exit 0. De vier componenttests,
  compositie-/feedbacktests, bestaande Route A en lazy-fixturebehoud. Agentselecties
  overlappen hiermee en worden niet opgeteld.
- De eerste browserrun liep vast op een verouderde testselector na de lokale
  namespacingcorrectie (`data-action` naar `data-account-tools-action`).
- De tweede browserrun behield terecht het Account-tabblad na een workspaceswitch;
  de test zocht daar onterecht een workoutknop. De test opent nu expliciet Training.
  Geen appregel veranderd om dat testprobleem te verbergen.
- Voorlopige derde browserronde: **108 controles PASS**, zes combinaties. Niet als
  bewijs van de finale gewijzigde positieve kop/volledige matrix geclaimd.
- Onafhankelijke review vond een kort zichtbaar oude-werkruimtebericht tijdens
  de asynchrone fingerprint. `mount` verbergt dit nu synchroon; een extra test met
  een nooit aflopende fingerprint bevestigt dat. Reviewer bevestigde herstel.
- Finale browserronde `final-r2`: **216 controles PASS**, alle 12 combinaties
  NL/EN/DE × licht/donker × 390/1440 px. Geen consolefouten; popup zichtbaar,
  keyboard-sluiten, reduced-motion, accountwisseling en invoerbehoud gecontroleerd.
  245 bronbestanden voor/na bytegelijk. [Gesaneerde bronreceipt](PRODUCT_PARALLEL_UI_TEST_RECEIPT_20261208.json).
  Manifest SHA256 `57ae15252d8832342cc49e47aabe255b08c7a910d82b4e156be52fa86f92037d`.
  Originele lokale screenshots/uitvoer blijven in de genegeerde testmap bewaard.
- Behoud: 152 runtime-assets per werkboom, vijf oorspronkelijke canonical
  wijzigingen, 40 historische receipthashes en oude meetmanifesten gelijk.

## Demo op dezelfde computer

Open `http://127.0.0.1:18779/`. Alleen fictieve login: `member@example.invalid`,
fixturewaarde `fixture-only` (geen geheim of echt account).

1. Voeding → Product zoeken → `potato` → Kiezen → passende planregel → controleren.
   De bestaande review opent; er is nog niets toegepast.
2. Account → kies Plannen en Voeding → metadataoverzicht. Plannen zijn aanwezig;
   voedingsinname ontbreekt. Geen volledige export of verwijdering beschikbaar.
3. Kies de historische workoutwerkruimte → Training → expliciet afronden → bevestigen.
   De popup volgt alleen de bevestigde afsluiting. Sluiten of sessie-mute is mogelijk.
4. Uitloggen → `trainer@example.invalid` met dezelfde expliciete fixturewaarde →
   huidige cliëntdetails openen. Alleen het gekoppelde fictieve Route A-voorstel.

Een localhostlink is geen gepubliceerde telefoonlink. Browsermaten zijn geëmuleerd;
geen fysieke ownertelefoontest of owneracceptatie geclaimd.

## Werkelijke resterende grenzen

- Actuele echte vierrollen-Auth/PG-/integratietoelating blijft open. Poging
  `47179389002` blijft verbruikt/INCOMPLETE; geen nieuwe dispatch gedaan.
- 6E-11 READY=false; geen hosted owner-testvenster of nieuwe serverrelease.
- Exacte blijvende badge-/streakregels nog niet afgeleid uit de presentatieacceptatie.
- Retentie/uitzonderingen, veilige daadwerkelijke export/deletion, betalingsprovider,
  externe bronnen en afzonderlijke wearable/media/privacy-/deskundige beoordeling
  blijven hun bestaande grenzen houden. Geen nieuwe medische of voedingsnormen.
- Package21 blijft ongeaccepteerd/default-off. Geen echte leden-AI.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
