# Bevestigde actie: herbruikbare popup

Actuele aanvulling: de owner heeft daarna exact 11 badges en correctie-/streak-
gedrag geaccepteerd. Zie [PRODUCT_REWARD_RULES_20261208.md](PRODUCT_REWARD_RULES_20261208.md)
voor de nieuwe ledger, `notifyBadge`, actuele hashes en de oorspronkelijke
56/56 selectie (33 popup + 23 ledger), gevolgd door de gerichte klokcorrectie.
De finale integratierun staat afzonderlijk in `PRODUCT_REWARDS_INTEGRATION_20261208.md`.
Onderstaande 25-testcheckpoint beschrijft
de eerdere gewone actiepopup. `notify` en de overige bestaande API's blijven
behouden; alleen de nieuwe, gesloten `notifyBadge`-route kan een badge tonen.

8 december 2026. **Lokale component gereed; 25/25 pure/DOM-double-tests PASS.**
Geen browser-/screenreader-/PG/Auth-uitvoering en nog geen hostkoppeling.

Ten tijde van de eerste versie accepteerde de owner rewards als richting en
zichtbare feedback; exacte badges/streaks waren toen nog niet vastgesteld. De
gewone `notify`-route van deze component
meldt uitsluitend een reeds bevestigde eigen actie. Hij berekent geen beloning,
punten, eerste keer, reeks, niveau, trial of entitlement.

## Bestanden en API voor Main

Nieuwe bestanden in `_offline/phase6e_server_v1/`:

- `reward_feedback.js`: UMD, browserglobal `FMZRewardFeedback`, CommonJS-export.
- `reward_feedback.css`: uitsluitend `.fmz-reward-feedback`-selectors.
- `reward_feedback.test.cjs`: pure DOM-doubles en browser-UMD-load in Node VM.

Main beheert mounts, inventarissen en de werkelijke readback-hooks. Er is niets
gewijzigd aan gedeelde UI, bestaande regels, runtime assets of frozen bronnen.

```js
const feedback = FMZRewardFeedback.create({document}); // optioneel container
feedback.setContext({
  actor, workspace, session, epoch,
  source: verifiedAfterSourceSha256,
  version: verifiedAfterVersion,
  language: 'nl'
});

// Alleen NA succesvolle actie én onafhankelijke, passende eigen readback.
feedback.notify({
  actor, workspace, session, epoch,
  source: verifiedAfterSourceSha256,
  version: verifiedAfterVersion,
  receiptId: originalReceiptId,
  requestId: originalRequestId,
  action: 'checkin_saved',
  outcome: 'confirmed',
  readback: 'matched'
});

feedback.dismiss();      // sluit zichtbare popup, behoudt dedupe/context
feedback.setQuiet(true); // in-memory quiet voor huidige actor/workspace/sessie
feedback.setQuiet(false);
feedback.clear();        // verliest context; geen nieuwe melding tot setContext
feedback.destroy();      // verwijdert eigen DOM/listeners; definitief onbruikbaar
```

`create({document, container?})` mount één eigen section in de gekozen host,
standaard `document.body`. Andere kinderen van de container blijven staan.
Roep create pas aan als de host bestaat. Geen automatische browserinitialisatie.

`setContext` accepteert exact de getoonde zeven velden. Actor/workspace/session
zijn niet-lege opaque IDs, maximaal 128 tekens, letters/cijfers/underscore/colon/
koppelteken. **Session is een niet-geheim sessie-ID, nooit access-/refresh-token.**
Epoch en versie zijn niet-negatieve veilige integers; source is lowercase SHA256;
taal exact `nl`, `en` of `de`. Caller kopieert hiervoor alleen de minimaal nodige
identiteit uit zijn reeds gevalideerde context. Geen volledig Auth-object meesturen.

Een contextwisseling wist de zichtbare melding. Taalwijziging binnen dezelfde
binding vertaalt de huidige melding. Verkeerde/null context sluit de component
tot een nieuwe geldige context. Bij logout, verlopen sessie, ingetrokken toegang
of onbekende identiteit moet Main `clear()` of `setContext(null)` aanroepen.
De component leest geen klok of sessieprovider en ontdekt intrekking niet zelf.

`notify` accepteert exact de getoonde velden. Alle zes bindingsvelden moeten
gelijk zijn aan de actuele context. Laat binnenkomende oude asyncresultaten nooit
eerst de actuele context terugzetten. Main bewaakt de nieuwste context/epoch en
de eigen action-specific readback vóór het doorgeven van deze bevestiging.

| Actiecode | Betekenis, zonder extra drempelclaim |
|---|---|
| `workout_finished` | Training afgerond |
| `own_workout_saved` | Eigen training opgeslagen |
| `meal_logged` | Maaltijd geregistreerd |
| `recipe_saved` | Recept opgeslagen |
| `checkin_saved` | Check-in opgeslagen |
| `applied` | Plan toegepast |

Een generieke HTTP-2xx of succesvolle voorstel-save bewijst geen afgeronde
training/toegepast plan. Main mag een code alleen koppelen aan de werkelijk
bevestigde domeinactie. Een nog ontbrekende productactie krijgt geen fictieve hook.
Fout, timeout, onbekende commit, onvolledige readback of afwijkende bron mag nooit
worden omgezet naar `confirmed`/`matched`. Deze literals zijn een callercontract,
geen cryptografisch bewijs en geen nieuwe Auth-/serverautorisatie.

## Dedupe en gedrag

`notify` retourneert alleen gesloten `{status, reason}`-metadata. Mogelijke
statussen: `shown`, `duplicate`, `suppressed` of `rejected`. Geen ruwe receipt,
ID, fouttekst of persoonsgegevens komen in DOM, returnmetadata of logging.
De zichtbare tekst komt alleen uit de vaste vertaaltabel; geen HTML-injectiepad.

Exact dezelfde bevestiging verschijnt binnen de instance één keer. Zowel
receipt-ID als request-ID zijn gebonden aan actor/workspace/sessie en de volledige
actie/bron/versie/epoch. Hergebruik met afwijkende velden is `receipt_conflict`.
Dismiss, clear en opnieuw instellen van dezelfde context wissen dedupe niet.
Na maximaal 1.024 unieke bevestigingen sluit `dedupe_capacity` nieuwe meldingen;
geen eviction die oude receipts opnieuw zou laten verschijnen. Dit is een lokale
geheugencapaciteit, geen productdaglimiet of rewardpolicy.

Quiet is uitsluitend geheugen van de huidige instance/sessie, niet een opgeslagen
productvoorkeur. Quiet consumeert geldige receipts zonder popup; later unmute haalt
niets in. Bron-/taalrefresh behoudt quiet; andere actor/workspace/sessie of clear
reset quiet. Destroy/paginalaad verliest alle lokale toestand. De host hoort oude
receipts niet bij reload opnieuw als nieuwe acties aan te bieden. Geen duurzame
of cross-tab-idempotencyclaim.

Er is hoogstens één zichtbare popup. Een nieuwe geldige actie vervangt de tekst;
de controls blijven dezelfde nodes. Geen wachtrij, timeout of focus-aanroep.
De melding blijft beschikbaar tot sluiten, quiet, contextverlies of vervanging.

## Toegankelijkheid en visuele grenzen

Nonmodal, `role=status`, `aria-live=polite`, `aria-atomic=true`; alleen de tekst
wordt aangekondigd. Vaste vertaalde sluit-/quietknoppen liggen buiten de live
region. Geen focusverplaatsing, focus trap, modal, geluid of confetti. De gewone
zichtbare tekst is aria-hidden om dubbele aankondiging naast de live tekst te
voorkomen. Knoppen blijven bereikbaar via de normale toetsenbordvolgorde.

De zichtbare kop is nu `Goed gedaan` / `Well done` / `Gut gemacht`, met een
vinkje met vertaald `role=img`-label en een subtiele accentlijn. De live tekst
bevat kop plus bevestigde actie. Het vinkje betekent uitsluitend bevestiging,
geen toegekende badge. Quiet, ontbrekende bevestiging en fouten onderdrukken
ook deze positieve presentatie. Geen nieuwe animatie of geluid toegevoegd.

CSS hergebruikt de bestaande `--surface`, `--fg`, `--bg`, `--line`-themakleuren,
met fallbackkleuren. Maximaal viewportbreedte minus 24px, safe-area-insets,
wrapping, 44px-controls, scrollbare hoogte en forced-colors. De kleine opacity/
translate-animatie gaat uit bij `prefers-reduced-motion: reduce`.
De vaste hoekplaatsing moet Main nog met werkelijke hostdialogen, telefoon,
zoom, toetsenbord en schermlezer controleren; DOM-doubles bewijzen dat niet.

## Testuitvoering en bronfreeze

Vanuit productroot:

```powershell
node --test _offline/phase6e_server_v1/reward_feedback.test.cjs
```

Eerdere selectie vóór de positieve kop: 22/22 PASS, 213,6719 ms.
Werkelijke finale lokale uitkomst: **25 tests, 25 PASS, 0 FAIL, 0 skips**,
162,8619 ms. De drie extra tests controleren per taal de kop, het toegankelijke
vinkje en onderdrukking bij onbekende uitkomst/quiet.
Getest: beide UMD-laadpaden, zes acties in drie talen, alle bindingsvelden,
pending/error/unknown/readbackfail, contextverlies, malformed invoer, exacte
dedupe/conflicten, quiet zonder inhalen, bronrefresh, taalwissel, capaciteit,
inputbehoud, cleanup, geen focus/HTML-injectie en CSS-contracten. Geen gedeelde
testsuite, browser, netwerk, stack, CI, grant of billing uitgevoerd.

| Bestand | SHA256 |
|---|---|
| `reward_feedback.js` | `77baac79bf267593ac3f36c631b2aec70d740b2ec693b4bb203e415953cd0924` |
| `reward_feedback.css` | `d1a87e333cec11bbeb1ab86d9b46b6c21d58d0fc295c9ba9611addd3c909dc66` |
| `reward_feedback.test.cjs` | `9a1b97e0ade7a2160bbeb924d3199da957ffb5b62d828ca6dca2315240680161` |

De echte backendtoelating blijft pending. Geen nieuwe trial of uitvoeringspoging
geautoriseerd door dit werk. Main integreert en beoordeelt de echte readback-hooks;
de popup zelf levert geen ontbrekend serverbewijs.
