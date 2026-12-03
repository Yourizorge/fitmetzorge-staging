# Vierrollen-Auth en integratievoorbereiding

**Offline voorbereiding PASS; echte nieuwe uitvoering wacht op één owner-GO.**
De kernapp is nog niet klaar voor een bewezen duurzame telefoontest. Er is geen
nieuwe hosted of private PG/Auth-poging uitgevoerd.

De concrete ontbrekende vierrollenproducent is gebouwd. Hij beheert uitsluitend
A-lid, B-lid, trainer en buitenstaander, zonder stil een vijfde owneraccount te
maken en weg te filteren. Aanmaak, serveridentiteit, sessies en eigen cleanup
hebben afzonderlijke vooraf begrote stappen. Onbekende create/delete-uitkomsten
blijven onbekend. De oorspronkelijke fout blijft bestaan bij extra
cleanup-/bewijsfouten. Geen retry, accountadoptie of delete op een adresprefx.

De echte metadatareader leest alleen noodzakelijke tellingen/booleans voor
vooraf geregistreerde synthetische adressen, actor-UUID's en sessies. Geen
persoonlijke inhoud of tokens. De concrete private proef gebruikt dezelfde
Bootstrap-code met een begrensde psql-provider op de eigen wegwerpstack.

Ook een integratiegat is hersteld: de werkelijke bronmanifestfunctie van de
205-stappenrunner bevat nu de contextadapter, vierrollenproducent,
metadatareader, witnessreader en diens dynamisch geladen vaste bronbestanden.
Alle andere runnerlogica, tien gates en 205 stappen blijven gelijk.
CI-/release-inventories en gerichte regressiecommando's nemen de nieuwe
offline modules mee; geen runtimeflag of pakket wordt daarmee geactiveerd.

## Bewijs en correcties

| Controle | Definitieve uitkomst | Wat dit bewijst |
|---|---:|---|
| Kandidaat, dispatch-/fout-/export-/private-readbacktests | 29/29 PASS | Werkelijke orchestration met gesimuleerde transporten |
| Bootstrap, metadata, contextadapter, protocol, bestaande runner/backend | 160/160 PASS | Lokale contracten; geen PG/Auth-uitvoering |
| CI-, release-, security- en behoudinventories | 86/86 PASS | Broninventories en bestaande releasegrenzen |
| Afzonderlijke begrotingsplanner | 20/20 PASS | Rekenkundige expliciete dispatchbegroting |
| Actions-contextvalidatie | actionlint 1.7.12 PASS | Workflowbron; geen geaccepteerde dispatch |
| PG17-queryparser | 1 SELECT, 9 parameters; PASS | Syntax; geen database-uitvoering |

De groepen worden afzonderlijk gerapporteerd; eerdere runs worden niet bij deze
aantallen opgeteld. De Bootstrap-tests bevatten veertig synthetische
fout-stopposities. De originele lokale stdout, source-before/after-hashes en
receipthashes staan in de begeleidende JSON. Tests met doubles zijn geen
authentieke Auth-, WAL- of opslagbewijzen.

Gevonden en hersteld vóór deze kandidaat:

- De nieuwe SQL-evidencevelden werden aanvankelijk door de export geweigerd.
  Nu zijn precies deze gesloten metadatafields toegestaan, geen vrije payload.
- Een testsupport-constante ontbrak op de tiende readinesspoging. Het rode
  resultaat blijft bewaard; de echte proef is niet uitgevoerd.
- De cutoff vóór nieuwe Auth-writes was alleen een voorafcontrole. Nu geldt
  dezelfde deadline ook voor de echte HTTP-/Dockerdispatch.
- De exportvalidator liet onterechte volledigheidsclaims toe en vergeleek niet
  elke rolreceipt met de buitenste runbinding. Beide punten zijn hersteld,
  negatief getest en onafhankelijk herreviewd.
- De geselecteerde runner miste bronbestanden in zijn echte manifest-unie.
  De nieuwe broncontrole gebruikt de werkelijke manifestfunctie, geen patch.

## Exacte kandidaat en grens

Kandidaat: _offline/phase6e11/four_role_probe_v1; negentien gebonden bronbestanden.

- Manifest-SHA256: 77b3d20553541734e4b4e0ba221728c73262efd6e7d8724ac30455fb00d9496f
- Workflow-SHA256: 1febb0bde24a134e6306baf048880c6a77acba0baa42c9a475ad3a31e29816b7
- Voorgestelde poging: phase6e11-four-role-probe-20261203.
- Eerdere poging 47133974075: verbruikt en ongewijzigd.
- Nieuwe dispatches: nul. Private installatie: niet uitgevoerd.
- Private repository-ID 1479036277: zichtbaarheid opnieuw als private bevestigd.
- Workflow bewaart 90 dagen; werkelijke artefact-expiry wordt bij uitvoering
  gecontroleerd, niet uit deze voorbereiding afgeleid.

Zie [de concrete toestemmingsscope](SELECTED_FOUR_ROLE_PROBE_APPROVAL_20261203.md).
Maximaal 21 Auth-aanvragen, vier accounts, 26 psql-dispatches/120 expliciete
SQL-slots; 128 Dockerwerkcommando's en aparte cleanupbank24; 300+120 seconden.
Het normale Dockerpad is maximaal103. Interne SQL en volledige WAL blijven
onbekend. De latere integrale grens2349 blijft gelijk; nul van de47 integrale
kostenposten wordt alleen door deze voorbereiding extra gesloten.

## Wat nog openstaat voor de app

De vierrolidentiteiten moeten eerst met de nieuwe kandidaat echt worden
uitgevoerd. Daarna ontbreken nog de bewezen loopback-/native koppeling naar de
appcontext en de oorspronkelijke semantische producenten voor Auth-row-events,
request/transactie, beschermd-databehoud, terminaliteit, kosten en volledige
vereiste IO/WAL-dekking. Een geschreven PASS, bytehash of contextfixture vervangt
die producenten niet.

De voorbereide minimale Store-suffix in de planner heeft twaalf bestaande
handelingen: A/B lezen, juiste trainerrelatie, vreemde toegang weigeren,
voorkeur opslaan, bevestigde aanvraag idempotent herlezen en met verse
verbinding teruglezen. Hij is nog **CORE_UNJOINED / INTEGRATION-PENDING**:
appschema/fixture/native lifecycle-/cleanupkosten zijn niet volledig toegelaten.
Deze component-GO geeft geen toestemming om hem of alle205 stappen mee te
starten. De volledige registratie-/voorstel-/goedkeurings-/toepassingsreis
heeft daarna nog actuele duurzame same-source/same-run bewijzen nodig.

Geen main-merge, Pageswijziging, Supabase/JIT/migration/Edge/fixturehandeling,
owneracceptatie of freeze. Pakket21 blijft uit. De152 runtime-assets,
vijf oorspronkelijke wijzigingen, historische bronnen en40 gecontroleerde
historische receipts zijn behouden. Product- en bewijsbranches blijven apart.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
