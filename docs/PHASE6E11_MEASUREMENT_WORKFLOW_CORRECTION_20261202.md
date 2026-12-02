# Gerichte Actions-contextcorrectie

Op expliciete owner-GO, vanaf `f7c6ff46d0e9a43015085f4b9c6d83774ceee692`.
De oorspronkelijke meetkandidaat blijft historisch terugvindbaar op
`3829da6f11da041aad5ba567530760c35ad9da56`.

Exacte wijziging: verwijder `MEASURE_WORK: ${{ runner.temp }}/fmz-measure-work`
uit `jobs.measurement.env`; plaats dezelfde waarde uitsluitend in de bestaande
step-envs van `measure`, `check-export` en `read-export`. Alleen de bijbehorende
workflowhash in `sources.json` wijzigt daarnaast. Alle acht andere manifestbronnen,
meetcode, rechten, containers, Auth-acties, limieten en cleanup zijn byte-identiek.

Actionlint **1.7.12** controleerde de gehele workflow, inclusief Actions-contexten:
de oude bron geeft uitsluitend de runner-contextfout; de gecorrigeerde bron geeft
exit 0 en lege stdout/stderr. ShellCheck/Pyflakes-integraties waren uitgeschakeld;
dit is geen claim van afzonderlijke shell- of Pythonlint. De bestaande gerichte
voorbereiding: **24 tests PASS, nul skips**. Geen PG/Auth- of runtime-PASS afgeleid.

- [Officiële contextregels](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability)
- [Validatorrelease](https://github.com/rhysd/actionlint/releases/tag/v1.7.12)
- Validatorbinary SHA256: `54ca21be3de4c7cfa26914aa8b61bd76bf573ef3caac5f80d110558cdf241718`.
- Workflow SHA256: `ded63f4369c9862a840177e2c128f18da097204b341f1154ae70ebbe271f937f`.
- Manifest SHA256: `32c1fb14eb863f5dfef6e34072d93db2704feeba91a42af8b6ff8c8206316d4d`.

Originele lokale validator- en testreceipts: `closure-20261202-corrected/agent1/`.
De bestaande push-validatiefout 46918420644 blijft bewaard, zonder jobs of
geaccepteerde handmatige dispatch. Alleen een geaccepteerde nieuwe handmatige
dispatch verbruikt de bestaande componentpoging. Geen retry of productintegratierun.

De private installatie en uitvoering krijgen afzonderlijke bron-/runbinding en
rapportage. Uitkomsten blijven OBSERVATIONS_ONLY of INCOMPLETE; `READY=false`,
onbekende interne SQL, onvolledige WAL en de latere grens 2.349 blijven behouden.
Geen mainmerge, gewijzigde Pages-runtime of hosted Supabase-toestemming.
