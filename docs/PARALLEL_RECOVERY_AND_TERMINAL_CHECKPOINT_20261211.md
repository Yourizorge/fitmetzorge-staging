# Parallel vervolg: herstelhistorie en serverterminalcontrole

Werkbasis: `d28eb064d169e3b5b5dd9b38d9fd0da78add462c`,
uitsluitend `product-parallel-next`. Hoofdthread en één hergebruikte agent
werkten in gescheiden bestanden; alleen de hoofdthread integreert en publiceert.
Geen nieuwe private of hosted poging gebruikt.

## Wat een lid extra kan

In Herstel staat nu één leesbaar overzicht van opgeslagen slaap- en
herstelwaarden en hun correcties. Selecteren, sluiten en Escape behouden de
huidige formulierinvoer. Oorspronkelijke waarden, echte nulwaarden en ontbrekende
registraties blijven onderscheiden. De historische schemaversie blijft staan,
ook als het actuele schema verandert. Dubbele snapshots worden niet dubbel
als correctie getoond. De trainer krijgt deze privégegevens niet.

Dit is geïntegreerd in de bestaande opt-in productkandidaat, niet een nieuwe
losse fixturepagina. De oorspronkelijke opslag- en bevestigingsroute is
ongewijzigd. Zie `PRODUCT_RECOVERY_HISTORY_20261211.md` en de brongebonden receipt.

## Wat de tweede werkstroom oplevert

`BackendTerminal` controleert via één nieuwe expliciete read-only transactie
één exact vooraf gebonden PostgreSQL-backend. Verkeerde PID/starttijd,
cluster/database/rol, verborgen metadata, nog actieve/idle backend, onbekende
dispatch of ontbrekend oorspronkelijk bewijs blokkeert de uitkomst.
Fouten tijdens rollback, close of bewijsopslag vervangen de oorspronkelijke
fout niet.

Deze lokale adapter is geen volledige terminalprovider voor de bestaande
cleanupketen. Zijn positieve uitspraak is alleen afwezigheid van de
oorspronkelijke doelbackend op het meetmoment. Hij bewijst geen commit,
wijzigingsresultaat of eigen observerafsluiting. De oorspronkelijke
vóór-dispatchbinding, sealverificatie, concrete deadlineproviders en de
aansluiting van de echte native events zijn nog vereist. Deze gaten zijn
niet vervangen door zelfgeschreven PASS-bewijzen.

De begroting vermeldt de nieuwe component expliciet als **ongepland**:
vier expliciete SQL-commando's, één connect/close per target, met rollbackreserve.
Het aantal targets, interne SQL, oorspronkelijke providerkosten en volledige
WAL zijn onbekend. Daarom wordt niets stilzwijgend als nul of inbegrepen
opgeteld bij de bestaande illustratieve 351/385-deelprojectie. De grens van
2.349 is niet veranderd en volledige admission blijft geweigerd.

## Definitieve lokale controles

| Selectie | Resultaat | Grenzen |
|---|---:|---|
| App unit/HTTP/regressies | 247 PASS | 24 nieuwe projectietests; overige relevante bestaande tests inbegrepen |
| Nieuwe historie-browsermatrix | 12 / 269 assertions PASS | NL/EN/DE, licht/donker, 390/1440 px, keyboard en foutpaden |
| Bestaande productbrowsermatrix | 12 / 504 assertions PASS | Opt-in kandidaat, geen echte server |
| Bestaande herstelbrowsermatrix | 6 / 337 assertions PASS | Opslagreview, draft-/foutafhandeling, synthetische HTTP/Auth |
| Samengestelde hostadapterselectie | 214 PASS | 188 bestaande + 25 nieuwe terminaltests + 1 registertest; driver/provider-doubles |

Assertions zijn geen extra testgevallen. Overlappende historische runs worden
niet bij elkaar opgeteld. De receipts bevatten de exacte bronhashes en
oorspronkelijke genegeerde lokale outputs. Alle definitieve selecties hebben
ongewijzigde begin-/eindbronhashes. De rode eerste historie-browserrun
blijft behouden; de aangetroffen Tab-focusfout is hersteld en opnieuw getest.

## Eerstvolgende concrete technische stappen

1. De originele targetverbinding vóór SQL aan PID/backend-start/cluster binden,
   met onafhankelijk gecontroleerde producer-/sealvolgorde; geen achteraf
   verzonnen ontbrekende events.
2. Concrete begrensde connect-, query-, afsluit- en opslagproviders koppelen
   en de eindige onafhankelijke observerafsluiting aantonen.
3. Het complete target-/meetplan, subject-deleteobserver, Auth-writes,
   protected-control, WAL en volledige fout-/cleanupreserve sluiten.
4. Pas een compleet toegelaten bronpakket kan een nieuwe begrensde echte proef
   rechtvaardigen. De eerdere private poging blijft verbruikt.
5. De nieuwe UI-historie aan die echte duurzame serverbron koppelen; lokaal
   procesgeheugen en gesimuleerde Auth zijn geen duurzame opslag of RLS-bewijs.

**6E-11 / gehele app: READY=false.** Geen ownertelefoontest, owneracceptatie,
freeze, mainmerge, Pages-runtimewijziging of hosted Supabase-handeling.
Package 21 blijft uit. De 152 bestaande runtime-assets, frozen/executed bronnen,
oorspronkelijke vijf werkboomwijzigingen en historische receipts blijven behouden.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
