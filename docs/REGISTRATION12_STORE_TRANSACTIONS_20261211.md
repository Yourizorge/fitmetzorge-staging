# Registratie12 — oorspronkelijke lees- en schrijfketen

Status: **LOCAL ORIGINAL STORE PASS / INTEGRATION-PENDING**.
Vervolg op productcommit `b173a90fc057440f843da669667cc272b7568c27`.
Geen nieuwe private PG/Auth-, CI- of hosted uitvoering. READY blijft false.

## Werkende aansluiting

De opt-in Store-adapter observeert nu ook de oorspronkelijke registratie,
dezelfde-aanvraagreplay en geplande rollback. Zonder de vier expliciete
schrijfproviders blijft de adapter read-only. De bestaande Store, autorisatie,
sessiecontrole, versiecontrole, audit, commit/rollback en domeinregels zijn
ongewijzigd. Er wordt geen tweede doeltransactie om de Store heen gemaakt.

Voor schrijven zijn oorspronkelijke toelating, terugleesverificatie en
terminalobservatie verplicht. De technische scope bindt workspace, aanvraag,
verwachte versie, payloadhash, bron/register/run en operatie. Registratie-inhoud
en tokens worden niet aan deze bewijsproviders doorgegeven. Package21 blijft uit.

Dezelfde werkende HTTP-/consumerketen is bovendien getest met de oorspronkelijke
Node-worker en frozen registratie12-regels: registratie, feitenreflectie,
herladen/heraanmelden, replay en rollback gebruiken hun echte domeinimplementatie.
De database-, Auth- en bewijsproviders zijn daarbij expliciete doubles.
Dit bewijst geen PostgreSQL-atomiciteit, RLS, duurzame opslag of echte login.

## Gevonden en herstelde fouten

- Een gesorteerde JSON-kopie veranderde de invoervolgorde vóór de oorspronkelijke
  statehash. Dat gaf terecht een registratieverschil. De adapter behoudt nu de
  originele volgorde; uitsluitend de bestaande idempotency-payloadhash gebruikt
  gesorteerde canonicalisatie. De oorspronkelijke hashregels zijn niet aangepast.
- Tussen broncontrole en daadwerkelijke uitvoering kon een provider een methode
  of configuratie wijzigen. De read- én write-aansluiting controleren die opnieuw
  direct vóór oorspronkelijke autorisatie/connect. Beide negatieve tests slagen.
- Bij onbekende commit blijft de uitkomst onbekend. Geen seal of cleanup wordt
  verzonnen. Een fout ná bevestigde gemodelleerde commit wist de nieuwe toestand
  niet en start geen retry. De oorspronkelijke fout blijft primair.

De historische rode uitvoer en vorige read-only receipt blijven behouden.

## Definitief lokaal bewijs

**303/303 hostadaptertests PASS**, bronhashes vóór/na gelijk, 30,485 seconden.
Dit is één samengestelde selectie, inclusief de eerdere 269 tests:

- 19 aanvullende schrijfadaptertests;
- 6 bron-/kostenregistertests;
- 8 oorspronkelijke HTTP-/write-attachmenttests;
- 1 aanvullende oorspronkelijke domeinworker-test.

Verkeerde versie, auditactor, ontbrekende toelating, onbekende commit, falende
nameting, configuratiewijziging, replay en gedeeltelijke witness zijn getest.
Een beperkte terminalwaarneming kan niet als complete consumer-witness gelden.

De normale gemodelleerde volledige HTTP-keten telt 13 targettransacties:
111 oorspronkelijke target-SQL, 52 prebinding-SQL, 52 terminal-SQL en
44 onafhankelijke sample-SQL = **259 expliciete modelcommando's**.
Daarnaast 29 Auth-double-aanroepen. Dit is geen volledige runbegroting.
De test sluit zijn eigen loopbacklistener; er zijn geen echte accounts verwijderd.

De nieuwe brongebonden kostenprojectie bevat alle tien oorspronkelijke reads en
drie writes. Observer-SQL wordt afzonderlijk geteld; target-SQL niet dubbel.
De algemene schrijfadapter reserveert voor elk pad 13 targetcommando's,
dus zes extra capaciteit boven de oorspronkelijke specifieke 13/9/11.
Het bekende deel komt op **455 normaal / 495 capaciteit / 50 Auth**.
Providerkosten, interne SQL, volledige WAL en veilige totale cleanupreserve
blijven onbekend. De grens 2.349 en verbruikte pogingen zijn niet gewijzigd.

## Bewaring en volgende grens

Receipt: `REGISTRATION12_STORE_TRANSACTIONS_RECEIPT_20261211.json`.
Deze bevat bronhashes en hashes van originele lokale outputs; geen ruwe Authdata.
De 215 eerder geteste app-/model-JS/CJS/CSS-bestanden zijn ongewijzigd;
hun afzonderlijke browserbewijs blijft geldig voor die bronset.

Nog nodig: authentieke volledige bewijsproviders, observerafsluiting,
beschermde controle, subject-delete-/Auth-writebewijs, volledige kosten/WAL,
en een afzonderlijk toegelaten echte PG/Auth-uitvoering op dezelfde bron.
Geen complete toelating, telefoonvrijgave, owneracceptatie of freeze.

Geen mainmerge, Pageswijziging, hosted Supabase, productie, APPFMZ, website,
JARVIS, echte ledengegevens of externe AI/kosten.
