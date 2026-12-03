# Native verbindingsregistratie aansluiten

Voortzetting vanaf productcommit `e094cc2210f0387ca035f8faba674e5d319b4a7d`.
Uitsluitend lokale kandidaatcode en pure tests. Geen nieuwe componentpoging,
databaseverbinding, Auth-aanvraag, CI-dispatch of hosted handeling.

## Wat verandert

De bestaande `Store` en `RegistrationStore` kunnen nu expliciet een optionele
`lifecycle_observer` ontvangen. Hun werkelijke lees-/schrijfmethoden geven die
door aan de bestaande `protocol.transaction`. De scoped registratie-meetadapter
doet hetzelfde. Zonder observer blijft de bestaande SQL-eventinterface behouden;
oude factories zonder constructorattribuut blijven bruikbaar. Geen nieuwe
endpoint, rol, query, timeout of database-instelling.

`NativeObservation` koppelt gebeurtenissen aan één run-ID, actie-ID en bronhash.
Iedere gebeurtenis wordt afzonderlijk via het bestaande exclusieve, fsync- en
readback-gecontroleerde `Journal.save` bewaard. Een opname bevat uitsluitend
gesloten metadata: verbindingsfase, sessie-UUID, SQL-templatehash, volgnummer,
driveruitkomst en duur. Geen SQL-tekst, parameters, token, adres of inhoud.
Opeenvolgende bestanden verwijzen met SHA256 naar hun voorganger. Twee gelijktijdige
sessies behouden afzonderlijke identiteiten en één geregistreerde volgorde.

Ontbrekende opslag of een verkeerde hash maakt de recorder blijvend onvolledig.
Een volgende opslag gebruikt geen eerder onzeker bestandsnummer opnieuw. De
bestaande protocolcode probeert altijd de eigen verbinding te sluiten; een
primaire SQL-fout blijft behouden als opname, rollback of sluiten daarnaast faalt.
Een mislukte bewijsschrijfhandeling kan rollbackregistratie verhinderen: dat
wordt expliciet geen bewijs van serverrollback of databehoud.

`read_original` leest de oorspronkelijke bestanden terug tegen afzonderlijk
aangeleverde bron-/run-/actieankers, summaryhash en verwachte sessie-inventaris.
Verkeerde volgorde, ontbrekende bytes, extra velden, gewijzigde bron, gewijzigde
hash of een niet-verwachte sessie geeft geen geldige opname. Het maakt geen
vervangende receipts en opent geen netwerkverbinding.

## Bewijsgrens

Resultaat blijft **OBSERVATIONS_ONLY / READY=false**. Een teruggekeerde driver-call
bewijst geen zelfstandig servercommit, volledige Auth-afhandeling, resource-afwezigheid,
WAL-dekking of interne SQL-bovengrens. Een onbekende commit blijft onbekend na een
teruggekeerde rollback. De externe originele bewijsgates blijven noodzakelijk.

De recorder is een lokale aansluiting; geen vervanging van de verplichte
`protocol_terminal`-gate. Ook bewijs van opgenomen kanaalvolgorde is geen bewijs
dat een onafhankelijke producer alle gebeurtenissen heeft geleverd. De afzonderlijke
booleans blijven daarom gesloten.

## Controle actuele documentatie

De officiële [Supabase-changelog](https://supabase.com/changelog.md) en
[verbindingsdocumentatie](https://supabase.com/docs/guides/database/connecting-to-postgres)
zijn read-only bekeken. Er wordt geen SDK/CLI-upgrade, poolermodus of hosted
verbindingswijziging doorgevoerd. De kandidaat blijft beperkt tot zijn bestaande
loopbackcontrole, geconfigureerde lokale CA en `verify-full`; geen uitbreiding van
Auth-, RLS- of netwerkbevoegdheid.

## Finale lokale verificatie

Main legt de voltooide brongebonden eindselectie vast in het gezamenlijke
masterplancheckpoint. Voorbereid zijn oorspronkelijke-bestandsteruglezing,
ontbrekende/corrupte bestanden, verkeerde bindingen, connect-/commitfouten,
opslaguitval, capaciteit, primaire-foutbehoud, twee gelijktijdige sessies en
doorgifte via de echte Store-/registratie-entrypoints met pure driverdoubles.
Geen van deze doubles telt als PostgreSQL/Auth- of hosted uitvoering.

## Afgesloten lokale aansluiting

`LocalBackend` heeft nu optionele `native_lifecycle_observer` en `native_sql_observer` callbacks. Een expliciet aanwezige ongeldige callback stopt vóór attach-neveneffecten. App-native SQL wordt eerst geteld en daarna doorgestuurd; recorderuitval boekt een onzekere dispatch niet terug. Admin-accounting blijft op de bestaande aparte observer. Store, beide RegistrationStore-varianten en de geselecteerde RLS-read gebruiken dezelfde optionele aansluiting. Dit maakt geen verplichte admissiongate groen.

Finale bronstabiele lokale selectie: 293 tests PASS (contracten/security/protocol/native/registratie), daarnaast 63 source-/release-/securitycontroles PASS. De eerdere 73 native/protocolcontroles overlappen deze selectie en worden niet opgeteld. Originele lokale receipts: `supabase/.temp/product-continuation-20261203/masterplan-contracts-r3/receipt.json` en `masterplan-inventory-r2/receipt.json`. Geen echte PG/Auth/hosted uitvoering.
