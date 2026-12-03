# Nieuwe ownerbesluiten — lokale synthetische reminders

3 december 2026. Vastlegging door Agent4; Main integreert. Dit registreert het
expliciete productakkoord, geen owneracceptatie van de nog te testen implementatie.
Geen bestaande frozen bron is hiervoor gewijzigd.

## Expliciet ownerakkoord

De owner antwoordde: **“Akkoord met dit synthetische pakket”** op het gebundelde
voorstel met onderstaande drie keuzes. Dit is het werkelijk ontvangen antwoord;
het impliceert geen deskundige beoordeling of fysieke acceptatie van deze nieuwe
implementatie.

De technische defaults — categorieën uit en tijdzone niet gekozen — zijn een
conservatieve implementatiekeuze. Er worden geen afspraken/datums toegevoegd
wanneer de bestaande bron die niet bevat. Dit zijn technische uitwerkingen,
geen afzonderlijke geciteerde ownerinstructies.

Daarmee zijn drie nieuwe keuzes geaccepteerd:

1. Afzonderlijke in-appherinneringen voor training, voeding en check-in; elk uit
   te schakelen, maximaal één per categorie per lokale kalenderdag. Bestaande
   voorstel-/goedkeuringsmeldingen en hun outbox blijven ongewijzigd.
2. Expliciete IANA-tijdzone voor planning. Bestaande UTC-afspraken/historie
   behouden hun instant. Nieuwe niet-bestaande lokale tijden worden niet
   verschoven; bij dubbele lokale tijden is een expliciete keuze nodig.
3. De vastgelegde 30-dagenduur en exacte eindtijd blijven behouden. Een
   laatste-dagbericht is alleen zichtbaar op de laatste lokale kalenderdag
   waarin het proefrecht nog actief is, tot de exacte exclusieve eindtijd.
   Bij eindtijd precies middernacht is dat de voorafgaande actieve kalenderdag.
   Zonder betrouwbare zone geen geplande verzending.

D1–D12, O1–O5, de frozen 6B-providerkeuze, bestaande catalogi/goedkeuringsroutes
en alle eerdere acceptaties blijven staan. Geen nieuwe reminderretentie:
de ledger is synthetische technische toestand, geen uitbreiding van O5.
Geen nieuwe medische norm, slaapgrens, calorieformule of trainingsadvies.

## Uitvoerbare lokale contracten

Nieuwe bestanden in `_offline/phase6e_server_v1/`:

- `reminder_policy.cjs`: pure validatie/evaluatie, geen klok lezen, transport,
  opslag, push/e-mail, Auth of scheduler.
- `reminder_adapter.cjs`: koppeling aan de bestaande synthetische domeinstaat.
- `reminder_policy.test.cjs`: pure tests met vaste UTC-klokken en echte bestaande
  synthetische domeinfixtures; geen browser/HTTP/PG/Auth-uitvoering.

### Adapter voor Main

`init(s)` retourneert de namespace voor `state.reminders` met versie 1,
synthetische persoon/link/route, alle categorieën uit, zone null, lege ledger.
Hij wijzigt `s` niet. Afwezigheid van de namespace wordt in reads lazy als deze
standaard behandeld; een aanwezige ongeldige namespace wordt niet hersteld of
gereset. Gebruik geen truthy-fallback die null/false tot een geldige staat maakt.

`preferences(s,data)` accepteert exact:

```json
{"zone":null,"enabled":{"training":false,"nutrition":false,"checkin":false}}
```

Zone mag een geldige expliciete IANA-zone zijn; Intl normaliseert bekende aliases.
De functie retourneert uitsluitend een nieuwe namespace. Een genormaliseerde
no-op houdt haar namespaceversie; een verandering verhoogt die exact met één.
Ledger, oorspronkelijke UTC en fysieke plannen blijven behouden. Main bezit
de aparte member-only `reminder_preferences`-transitie, outer revision/audit,
consentcontrole, idempotency en vóór-adoptiecontrole.

`view(s,{entitlementSource=null})` retourneert een berekende projectie voor
**top-level `view.reminders`**, niet een nieuw veld in de frozen/domainview:
`preferences`, `version`, `status`, `candidates`, `outcomes`, `origins`, `missing`,
`trial`, gesaneerde `ledger`, en expliciete integratiegrenzen. GET consumeert
geen daglimiet en schrijft geen namespace. Ontbrekende entitlementbron is
zichtbaar als ontbrekend; er wordt geen proefrecht gemaakt of aangenomen.

`shown(s,{key})` evalueert de kandidaat opnieuw tegen de huidige klok, voorkeuren,
bron en ledger. Alleen een beschikbare kandidaat levert een nieuwe namespace
met exact één extra ledgerregel en versie +1. Main moet die via de afzonderlijke
member-only `reminder_seen`-transitie atomair opslaan. Een tweede consume van
dezelfde kandidaat wordt geweigerd. Pure functies alleen bewijzen geen concurrency
of duurzame idempotency; daarvoor blijven de bestaande server-/storepoorten nodig.

De accountnamen uit `s.person`/`s.link` zijn uitsluitend synthetische aliassen,
geen Auth-UUID's of rechtenbewijs. Serverprojectie bindt later de echte bevoegde
synthetische actor/workspace. De UI gebruikt die outer binding en geeft geen
browserrol autoriteit. Namespace mag niet naar een andere persoon/link/route
worden gekopieerd. Ingetrokken bestaande toestemming blokkeert nieuwe kandidaat-
verwerking en writes; eerdere minimale ledgergegevens zijn los daarvan historie.

### Bron en tijd

De adapter gebruikt uitsluitend bestaande `recovery.agenda.nextTraining` en
`recovery.agenda.checkin`, met de expliciete actieve cadence-tijd waar van
toepassing. De oorspronkelijke datum/tijd is volgens het bestaande `planning.py`
contract UTC. De adapter projecteert exact die UTC-instant naar de gekozen zone;
ook in een DST-overlap kiest hij die reeds bekende instant, geen nieuwe afspraak.
De hash bindt agenda, bronvaliditeit, actieve planversie/cadence en oorspronkelijke
UTC. Geldigheid/deadline wordt niet verlengd: de vroegste bestaande bronvervalgrens
van recovery/pair blijft gelden. Een historische/pas later geplande afspraak
buiten dat venster blijft geblokkeerd.

Er bestaat geen expliciete gedateerde voedingsafspraak in dit domeincontract.
Voeding krijgt daarom `dated_nutrition_occurrence_missing`; een maaltijdmoment
wordt niet met vandaag of een verzonnen dag gecombineerd. Een latere concrete
bronadapter kan een expliciet gedateerde, versiegebonden afspraak aanleveren.

De pure policy accepteert exact bron-id/versie/categorie/zone/datum/tijd,
toegestane tijden, synthetische scope, reference-id/versie/SHA256/uitgifte/verval
en deadline. Nieuwe lokale planning gebruikt `resolveLocal`: ontbrekende tijd
levert geen kandidaat; dubbele tijd vereist één van de exact gevonden UTC-instants.
Een andere selectie wordt geweigerd. Niets herschrijft oude bronnen automatisch.

Daglimieten tellen getoond-op-UTC opnieuw in de expliciet huidige zone, zodat
een zone- of bronversiewijziging dezelfde lokale dag niet simpelweg leegmaakt.
De opgeslagen oorspronkelijke zone/datum/UTC blijven intact. Er is geen nieuwe
rollende 24-uurslimiet: de owner koos lokale kalenderdagen, inclusief DST.
Niet getoonde afspraken van een vorige lokale dag worden niet alsnog ingehaald.
Bij meerdere due-afspraken van dezelfde categorie kiest de technische presentatie
stabiel op tijd en id; dit is geen keuze van een optimale training of nieuw plan.

Proefperiode: `finalTrialDay` hergebruikt de bestaande `access_policy.cjs`-validatie
voor 30 × 24 uur en verandert geen grant, package, zeven-/één-dagbericht of
vervalgedrag. Het laatste-dagbericht is een afzonderlijke zichtbaarheidstoestand,
geen vierde trainingscategorie en geen automatisch uitgegeven entitlement.

## Kosten, bewijs en resterende grenzen

Voor elke lokale tijdresolutie maximaal 3.121 minuutposities binnen ±26 uur;
geen zoekretry of tijdverschuiving. Technisch ondersteund: minuutprecisie,
2000–2100, expliciete IANA-zone via de Intl/tzdata van de uitvoerende runtime.
Maximaal 24 bronafspraken en 1.000 ledgerregels per synthetische evaluatie.
Deze grenzen zijn capaciteit, geen retentiebeleid. Bij volle ledger geen
automatische verwijdering; nieuwe consume stopt. Geen SQL-/Auth-commando's.
Voor identieke tijdzoneresultaten moet de integratie dezelfde Intl/tzdata binden.

Historische checkpoints blijven afzonderlijk: R1 50/50 PASS; R2 53/53 PASS na
lazy namespace en gerichte DST-/historische-UTC-controles. Deze aantallen worden
niet opgeteld. De laatste selectie na gesaneerde ledgerprojectie wordt hieronder
afzonderlijk geregistreerd; geen huidige browser-/backend-PASS hieruit afleiden.

Finale Agent4-selectie R3: **54/54 PASS**, 0 skips, 2.930 s; bronhashes vóór/na
gelijk, inclusief de toenmalige `domain.cjs` en `access_policy.cjs`-dependencies.
Originele lokale logs/receipt:
`supabase/.temp/reminder-policy-agent4-20261203/tests-r3.txt` en `receipt-r3.json`.
De oudere R1/R2-logs blijven behouden. Geen van deze selecties start een stack.

| Bron | SHA256 bij R3 |
|---|---|
| `reminder_policy.cjs` | `7de750b1bd536471a48dba6fa510ae2913f2c3c806c664a45d760c0af616819b` |
| `reminder_adapter.cjs` | `46b96787f1e815dfc7362dc593bd828fefc1f131b6b08afaf99fb2cb9a4197e0` |
| `reminder_policy.test.cjs` | `1af2a4d913c9aa624459233d6347117f6d9f18cfadfc23e84f24e74fe91e32ff` |
| bestaande `domain.cjs` | `bd00cbeb6b58cb415d407d20a115111a62892ead16c79f35500d179aadec3554` |
| bestaande `access_policy.cjs` | `a8c044807b50cceff32a94fa7e7527b471749fe5dc938b014c146ff680b6f20b` |

Main integreert de UI, domeinacties, storeprojectie, readback en eigen inventaris.
Agent4 wijzigt die gedeelde bestanden niet. Werkelijke PG/Auth, duurzame ledger,
concurrente daglimiet/CAS, outboxworker en bezorging blijven **INTEGRATION-PENDING**.
Alle functies zijn uitsluitend lokaal/synthetisch; geen provider- of deskundige
vrijgave. Geen ownerfreeze van deze implementatie.

## Aanvullende domeinaansluiting — R4

Na Main's domeinaansluiting bevat de eigen selectie zes extra tests tegen de
werkelijke pure `domain.transition`/`domain.reminders`-code. Uitkomst R4:
**59/60 PASS, 1 FAIL**, 2.986 s. Oorspronkelijk log:
`supabase/.temp/reminder-policy-agent4-20261203/tests-r4.txt`.
De fout is de truthy-fallback in Main's `domain.cjs::reminderState`: aanwezige
null/false/0/lege-string namespaces worden als afwezig geïnitialiseerd. Dat
maskeert ongeldige opgeslagen toestand. De adapter zelf sluit deze invoer;
alleen een werkelijk afwezig veld hoort lazy defaults te krijgen. Main bezit
de gedeelde correctie. Geen huidige gecombineerde PASS zolang dit niet is
hersteld en gericht opnieuw getest; R3 blijft uitsluitend zijn eerdere bewijs.

De vijf overige nieuwe domeincontroles slagen: toegestane namespace-/auditmutatie,
no-op zonder write, gescheiden berekende view zonder GET-write, member/consent-
grenzen en exact één expliciete ledgerconsume met behoud van fysieke historie.

## Canonieke nieuwe reminderfixtures en finale R6

Main heeft de R4-fallback gecorrigeerd met `Object.hasOwn`. R4 blijft een rode
historische uitkomst; de nieuwe selectie sluit de concrete fout afzonderlijk.

`reminder_fixture.cjs` exporteert `seed(s,accountName)` en `ACCOUNT_SCENARIOS`.
Alleen de 24 exacte nieuwe previewnamen zijn toegestaan:
`reminderdue1..6`, `remindertrialfinal1..6`, `remindertrialbefore1..6`,
`remindertrialexpired1..6`. Het argument `s` moet exact de onaangeroerde
synthetische Route B-`D.initial` zijn. Een bestaande/gewijzigde accountstaat,
Route A, reseed of onbekende naam wordt geweigerd. De helper registreert zelf
geen account: Main bezit de expliciete previewallowlist en outer actor/workspace.

De nieuwe scenario's declareren 1 oktober 2026 19:00 UTC als klok en check-in,
met bronvenster 18:00 UTC tot 2 oktober 00:00 UTC. De bestaande 19:00-cadence,
fysieke plannen, regels, herstelwaarden, registraties, oorspronkelijke initial-
snapshot en historie veranderen niet. Agenda-/bronversies, bron-generatie en
hash maken de nieuwe declaratie expliciet. De oude `D.initial` met check-in op
30 september en bronwindow 1 oktober 10:00–11:00 blijft onaangeroerd en is nog
steeds een negatieve controle. Geen vroeger mislukt resultaat is herschreven.

Na expliciete voorkeurenopslag ontstaat precies één check-in-kandidaat. De
bestaande training van 5 oktober valt buiten het venster en blijft geblokkeerd;
er is geen nieuw trainingstijdstip. Voeding blijft zonder expliciete datum
ontbrekend. Defaults blijven alle categorieën uit en zone null. In Amsterdam
wordt de oorspronkelijke check-in van 19:00 UTC als 21:00 weergegeven.

Alleen de trialprofielen krijgen `accessSource` in het bestaande
`access_policy.cjs`-formaat: exact 30 dagen, eindtijd final op 1 oktober 21:00 UTC,
before op 2 oktober 21:00 UTC, expired op 1 oktober 19:00 UTC. Geen echte grant,
AI-recht of account wordt uitgegeven. `reminderdue` heeft geen entitlementbron.

Deze nieuwe kalenderfixture is specifiek voor reminders. Zij is geen bewijs
dat frozen 6E-19's oorspronkelijke harde kalenderfixture, een medische analyse,
fysieke planvorming of een volledige productintegratierun is uitgevoerd of
gevalideerd. Bronvensters zijn nieuwe synthetische declaraties, geen verlenging
van bewaarde echte of historische bronnen.

R5: 72/72 PASS met de eerste naamgeving. Na de uitsluitend noodzakelijke
lowercase-accountcorrectie is **R6 72/72 PASS**, 0 skips, 6.389 s, bronhashes
vóór/na gelijk. Beide originele logs blijven behouden; aantallen niet optellen.
Log: `supabase/.temp/reminder-policy-agent4-20261203/tests-r6.txt`;
binding: `receipt-r6.json` in dezelfde map. Dit zijn pure Node/domein/fixture-
controles; geen HTTP, browser, PG/Auth, CI of hosted uitvoering.

| Bron | SHA256 bij R6 |
|---|---|
| `reminder_fixture.cjs` | `b1b059d30ca7fdc99097e7f46cb3be4eb9baa8ce894e38b87489b048173acd3b` |
| `reminder_fixture.test.cjs` | `f47bc51a3842360dc2104fca4c8b60ac9cc010ef758aacb2aa8f3f03915be886` |
| `reminder_policy.test.cjs` | `a0f8dcbe4b5738caa431c3ea3b2e51e41066bc0b19ff30c008905711874e6d2c` |
| Main `domain.cjs` | `5955b6c7ce439add776013effddd4c556dd09be6f4c60e23aa67a3620fe2d080` |

Policy-/adapter-/access-policyhashes zijn ongewijzigd ten opzichte van R3.
Agent4's code en tests zijn na R6 bronvast voor Main's integratie.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.
