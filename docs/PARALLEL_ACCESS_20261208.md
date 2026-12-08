# Accessbron controleren vóór de bestaande projectie

8 december 2026; basis `product-parallel-next` / `66d6121`.
Status: **lokaal/synthetisch geïmplementeerd, 21 tests PASS**. Geen actuele
servertoelating, nieuwe trial, backendkoppeling of uitgevoerde PG/Auth-integratie.

## Concrete toevoeging

`_offline/phase6e_server_v1/parallel_access_v1/adapter.cjs` controleert een
afzonderlijk geselecteerde bronbinding vóór de bestaande accessprojectie.
`account_center.cjs::access` berekent al tiers/trial/fallback;
`access_policy.cjs::view` bezit de bestaande prioriteit, 30-daagse duur en
vervalregels. `reminder_policy.cjs::finalTrialDay` bezit de geaccepteerde lokale
laatste-dagregel. Geen van deze drie bestanden is gewijzigd of gekopieerd.

De nieuwe grens voorkomt dat alleen `verified: true` op een willekeurige
synthetische bron voldoende is voor een projectie: actor, workspace, bron-id,
exact geselecteerde versie, volledige inhoudshash en bronvenster moeten passen.
Deze consistentiecontrole bewijst zelf geen issuer of authenticatie. Een caller
die zowel bron als verwachte hash uit hetzelfde onbevoegde verzoek overneemt,
heeft geen onafhankelijke bronbinding. De adapter verleent ook dan geen rechten.

## Bestaande besluiten

`MASTER_BUILD_PLAN.md:759–762` legt Pro EUR 9,99/99,90, AI EUR 19,99/199,90 en
de 30-daagse trial zonder betaalgegevens/automatische verlenging vast. Dit werk
stelt die besluiten niet opnieuw ter discussie en implementeert geen billing.
`DECISIONS.md` Decision 0004 vereist server-enforced entitlements; UI/projectie
vervangt die eis niet. `OWNER_DECISIONS_20261203.md` bepaalt de laatste actieve
lokale trialdag met exclusieve eindtijd, zonder verzending bij ontbrekende zone.

Geen bestaande Pro-grant: de verlopen trial valt volgens de bestaande policy
terug naar Free. Een nog geldige reeds aangeleverde Pro-grant blijft Pro.
Historie wordt niet verwijderd; er wordt geen retentiebeleid toegevoegd.
Reward-/badgevoorwaarden en Main's export-/verwijderverzoekplanner blijven buiten
dit bestand. Geen nieuwe badgegrens of beloning wordt als grant aangemaakt.

## Concrete callerinterface

Vanuit een toekomstige afzonderlijk beoordeelde lokale caller:

```js
const access = require('./parallel_access_v1/adapter.cjs');
const result = access.project({
  envelope: selectedSnapshot,
  expected: independentlySelectedBinding,
  now: controlledUtcMilliseconds,
  preferences: existingReminderPreferences
});
// Render alleen. Geen Store/autorisatiebesluit uit result.tier afleiden.
```

`envelope` is gewone JSON-data met exact deze velden:

```text
scope: {synthetic_only:true, actor, workspace}
issuedAt, expiresAt: expliciete UTC-milliseconden, expiresAt exclusief
source: {id, version, synthetic_only:true, verified:true, grants}
grant: {id, kind, tier, start, end, revoked}
```

`expected` is exact `{actor, workspace, sourceId, version, sha256}`, afzonderlijk
door de caller geselecteerd. `digest(envelope)` retourneert de SHA256 van de
canonieke volledige envelope inclusief scope, geldigheid en alle grantvelden.
Deze utility is voor een fixture/producer; hij maakt geen vertrouwde registry.
Objectsleutelvolgorde is irrelevant; arrayvolgorde blijft onderdeel van de hash.
Onbekende velden, getters, inherited/non-enumerable schemavelden en sparse grants
worden geweigerd. De API is voor gewone JSON-data, geen sandbox voor Proxies/code.

Technische invoercapaciteit: maximaal 64 grants, identifier maximaal 128 tekens,
positieve veilige integer-versie, de bestaande reminderkalender 2000–2100.
Dit zijn parsergrenzen, geen beperking van een abonnement of retentiebeleid.
Er wordt geen standaard-TTL, browserklok, stale-cachefallback of nieuwe klok
gelezen. Elke projectie vraagt opnieuw expliciete tijd en geselecteerde binding.

| Invoer/toestand | Uitkomst |
|---|---|
| Bron ontbreekt/null | `UNKNOWN / source_missing`, tier null |
| Verwachte binding ontbreekt/ongeldig | `UNKNOWN / expected_binding_missing_or_invalid` |
| Verkeerde actor/workspace/bron | afzonderlijke `actor_mismatch`, `workspace_mismatch`, `source_id_mismatch` |
| Oudere/nieuwere dan geselecteerde versie | `source_stale` / `source_version_unselected` |
| Zelfde versie, gewijzigde inhoud | `source_content_conflict` |
| Bron nog niet geldig / precies verlopen | `source_not_yet_valid` / `source_expired`; geen Free aanname |
| Conflicterende grants/trials of afwijkende trialduur | `entitlement_policy_invalid` |
| Geldige gebonden lege grantlijst | synthetische Free-projectie uit bestaande policy |
| Geldige bron, trial vervallen | bestaande actuele Free/Pro-fallback |
| Zone ontbreekt/ongeldig | laatste-dagbericht onzichtbaar; geen verzonnen zone |

Geldige uitkomst: `PROJECTED_SYNTHETIC`, `projection` (bestaande accountprojectie)
en `trial_notice` (bestaande reminderprojectie). Een toekomstige fallback is
expliciet een berekening over deze snapshot; die mag geen verse broncontrole op
de toekomstige datum vervangen. Alle resultaten zijn detached/frozen. Rechten,
externe AI, betalingen, trialcreatie, automatische verlenging en writes blijven
expliciet false. UNKNOWN heeft geen gecachte projectie of tier.

## Gerichte verificatie en bronfreeze

Uit productroot; daadwerkelijk getest met Node v24.19.0:

```powershell
node --test --test-reporter=tap _offline/phase6e_server_v1/parallel_access_v1/adapter.test.cjs
```

Werkelijke finale selectie: **21/21 PASS**, 0 skips, 415,6527 ms. Originele stdout,
exact uitvoerbaar pad/runtimeversie, opdracht en hashes vóór/na staan in
`_offline/phase6e_server_v1/parallel_access_v1/test-receipt.json`.
Alle zes gemeten code-/manifestbronnen waren vóór/na gelijk. Dit is uitsluitend
pure lokale/synthetische testuitvoering; geen HTTP/browser/PG/Auth.

De tests vergelijken de uitkomst rechtstreeks met de bestaande policy/reminder;
controleren trial-eindgrens en Pro→Free; actor/workspace/stale/conflict/null;
bronverval versus grantverval; dubbele trials; revoked/future grants;
malformed/hidden velden; volledige digestdekking en ongewijzigde input/historie.

| Nieuw bronbestand | SHA256 |
|---|---|
| `adapter.cjs` | `c3fb3a3dbde387482066acd4db9d827bf0c123dc69fa118f79e90c7386c3f43e` |
| `adapter.test.cjs` | `112fb866d8fe6e361b1cfef5b00b1be693cf19b530fe2f8dce5172398fcf9225` |
| `sources.json` | `5c987b9ed96b16129cd5e21cabea2de8f3ae59f34cd01135b965f7908062e32c` |

`sources.json` bindt de drie ongewijzigde bestaande dependencies aan hun exacte
raw SHA256; de test controleert die. Dit is een reviewed/tested bronmanifest,
geen runtimecode-loader of cryptografisch ondertekend serverbewijs.

## Nog ontbrekend serverbewijs

Er is geen bestaande servercaller aangepast of automatisch gekoppeld. Main kan
de nieuwe lokale adapter afzonderlijk inventariseren. Voor werkelijk gebruik
blijven nodig: bevoegde issuer en onafhankelijk geselecteerde actuele versie/hash,
authentieke actor/workspace/sessie, serverklok/geldigheidsvenster, actuele
intrekking en trial-eligibility/abusecontrole. Handhaving van features/datarechten
blijft bij de bestaande servergrens; deze projectie kan die niet overnemen.

Geen trial-/billing-/AI-acties, databeheeroperaties, geselecteerde 205-stappen,
oude componentresultaten of frozen bronnen gewijzigd. Werkelijke SQL/Auth/WAL- en
integratiekosten blijven onbekend; de lokale tests leveren daarvoor geen nulgrens.
Dataretentie, export en verwijderen vereisen hun eigen bestaande besluiten en
uitvoeringsbewijs. Tierverlies wordt hier uitsluitend geprojecteerd en wist niets.
