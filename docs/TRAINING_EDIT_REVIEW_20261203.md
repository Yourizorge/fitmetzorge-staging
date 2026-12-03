# Training-edit: review- en herleesbinding

Status: **OFFLINE_HELPER_TESTED / UI_INTEGRATION_PENDING**. Geen browser-, HTTP-,
PG/Auth-, CI- of containeruitvoering. Geen extra poging of uitvoeringsrecht.
De helper wijzigt geen domeinregels, UI, panels, server, inventories of planstate.
Main sluit de gebruikersflow afzonderlijk aan; deze tests bewijzen niet dat de
knoppen al deze route gebruiken.

Nieuwe bronnen onder `_offline/phase6e_server_v1/`:

| Bestand | SHA256 bij sourcefreeze |
| --- | --- |
| training_edit_review.js | fbd1efae52481825909bfaa288e0548c8932089a9fcfc83009ad265d3d291d97 |
| training_edit_review.test.cjs | 9d103e7d4148b4fc0092801bfefd9743f575fcb7c797fdaae93670f72d92fcf9 |

## Bestaande regels, geen tweede calculator

De helper gebruikt rechtstreeks `training-rules-demo/model.js`: `catalog`,
`intake`, `validatePlan`, `selectRule`, `eligible`, `historical` en `seconds`.
De veldtoewijzing volgt uitsluitend de bestaande `domain.cjs`-takken
`training_session` en `training_exercise`. De sessietijd bestaat uit de bestaande
catalogusoverhead plus de door dat model berekende rijtijden. Grenzen, stappen,
keuzes en historische waarden worden niet nieuw bedacht.

RIR en RPE blijven onafhankelijk. Een leeg nullable veld blijft null; RIR 0
blijft 0. De frozen validator vereist veilige gehele getallen en de actuele
catalogusrange/stap. Daarom is RPE 7,5 ongeldig, ook wanneer een bestaande
HTML-input een halve stap aanbiedt. De helper verandert die HTML niet.

De source-pintest bindt deze bestaande, ongewijzigde bestanden:

| Bron | SHA256 |
| --- | --- |
| training-rules-demo/model.js | ca345fa6f73d215cd625a0534ddee101ea85196486937b3a4e1782dd2814c736 |
| training-rules-demo/catalog.js | 450c25900acb8fe7594e2d02ace169d46f527065a73a4b50777d85540b633ee3 |
| coach-review-demo/catalog.js | e5c30f57e88edcb3b4e8205dbfd8b90ca0397e2bb9117fc4db348bbc1fe83479 |
| independent-intake-demo/data.js | c757bfffde8d88644c5dd9730028cda86acb8edcba3b9bc9ae8db63e8fb2f9bc |
| _offline/phase6e_server_v1/domain.cjs | cc9647a2beab3fdf8c0fa9e25746a70e93ee2a4f91f8d56930d1c183d08ddd11 |

## API voor Main/Mencius

Browserglobal: `FMZTrainingEditReview`; CommonJS exporteert dezelfde API.

| Methode | Contract |
| --- | --- |
| `binding(view, selection, epoch)` | Opaque, onveranderbare binding of null. `selection` is exact `{domain:'training_session',session}` of `{domain:'training_exercise',session,index}`. |
| `current(binding, view, epoch)` | Controleert dezelfde actor/workspace, versie, volledige state, capabilities en sessie-epoch. |
| `input(binding, formValues)` | Exacte edit-data of null. Sessie: `{day}`. Oefening: exact `{exercise,sets,reps,rest,rir,rpe}`; strings uit formvelden zijn toegestaan, booleans/ongeldige numerieke invoer niet. |
| `changed(binding, data)` | True bij een werkelijk ander target; false bij gelijke inhoud; null bij ongeldige binding/data. Dit doet geen verzending. |
| `await confirmed(binding, receivedView, epoch, data)` | Valideert een kopie van het ontvangen snapshot tegen de gevraagde wijziging. Alleen bool, geen fouttekst of ruwe content. |

Binding vereist de bestaande Route B membercontext, consent, geen healthLatch,
geldig bronvenster, passende catalogus/intake/plan en dezelfde gekozen rij.
Een gekopieerde of nagebouwde binding werkt niet; de oorspronkelijke snapshot
staat privé in een WeakMap. De helper verleent geen serverautorisatie.

De bevestiging controleert onafhankelijk het volledige verwachte reviewtarget:
de gekozen sessie/oefening, uitsluitend de gevraagde velden, exacte berekende
tijden, rule/catalogusbinding, voorstelbron, planbasis en ingetrokken approvals.
Het actieve plan, planhistorie, registraties, completion en alle overige niet
toegestane statewijzigingen blijven gelijk. De bestaande sourcehash wordt met
WebCrypto gecontroleerd op de exacte `invalidate()`-tuple; de door `domain.view`
toegevoegde record-sourcevelden worden eerst gevalideerd en daarna alleen voor
die hash verwijderd. Dit vervangt geen database-audit of serverreceipt.

Caller-verplichtingen bij UI-wiring:

1. Leg binding en invoer vast vóór review; gebruik de bestaande navigatie-/dirty-
   formbeslissing. De helper gooit geen andere formulierinhoud weg.
2. Controleer `current` vlak vóór de bestaande verzending; gebruik het bestaande
   request-ID/retry/auth-preflightcontract. Geen automatische nieuwe request bij
   een onbekende uitkomst.
3. Beoordeel de ontvangen view met `confirmed`. De WebCrypto-call is async:
   controleer na await opnieuw de **live** sessie-epoch, actor/workspace en dat
   dit nog de actuele refresh/response is. Het resultaat betreft de gekopieerde
   response bij binnenkomst, niet een later gewijzigde UI-state.
4. Meld alleen een passend teruggelezen voorstel. Bevestigen/apply blijft apart.
   Bij mismatch blijven input en onzeker verzoek behouden; geen save-PASS of
   stil herstel. Gebruik `current` niet op de nieuwe versie als bewijs dat een
   oude binding nog actueel is: die methode hoort juist de oude versie te weigeren.

De bestaande browserdependencies moeten vóór de helper geladen zijn:
coachcatalogus (`FMZ8Catalog`) → trainingcatalogus (`FMZ16Catalog`), intake-data
(`FMZ15Data`) → trainingsmodel (`FMZ16Model`) → helper. Main verzorgt de mounts en
HTML-volgorde. De pure VM-test voert exact deze vier originele bronbestanden en
de helper uit; ontbrekend model of WebCrypto geeft geen succesvolle bevestiging.

## Testbewijs

**62 PASS, 0 FAIL, 0 skips**, 5,915 s. Pure Node/VM-tests gebruiken echte frozen
domeintransities en de bestaande bronmodellen. Geen socket of netwerk.

```text
node --test --test-reporter=tap _offline/phase6e_server_v1/training_edit_review.test.cjs
```

Originele lokale stdout en hashreceipt:
`supabase/.temp/checkin-integration-20261203/agent/training-r3/`.
Stdout-SHA256:
`5f89fb585b0706327e45583ac66d549e46d2968b555c541843fe6f3f7e539d9a`.
Helper/test-bytes waren vóór en na gelijk. Eerdere r1/r2-uitvoer blijft bewaard;
r1 bevatte een pure fixture die anders dan de echte JSON-wire nog undefined
displayvelden bevatte. De testfixture volgt nu de bestaande JSON-serialisatie.

Gedekt: beide editvormen, wijziging van al bevestigd voorstel, alle vier
RIR/RPE-instellingen, null/0/ongeldige invoer, eligible cataloguskeuzes, bestaande
range-/dagregels, actor/workspace/source/epoch-drift, verval en ontbrekende bron,
verkeerde responsevelden, historische mutatie, ongevraagde targets, sourcehash,
audit, timing, browserglobals en ontbrekende afhankelijkheden.

Nog niet bewezen: aangesloten gebruikersflow, echte sessie/transport,
persistente servertransactie, SQL/Auth/WAL/lifecycle/cleanup of runtimekosten.
Die kosten blijven onbekend; dit levert geen nieuwe grant of poging op.
