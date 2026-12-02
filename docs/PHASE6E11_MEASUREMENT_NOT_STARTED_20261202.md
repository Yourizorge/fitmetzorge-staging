# Microproef niet gestart; workflow gesloten

Uitkomst: **INCOMPLETE — NOT_STARTED / READY=false**. Dit sluit geen van de
47 kostenposten of de ontbrekende WAL-dekking. Geen hosted Supabase-handeling.

De exacte goedgekeurde kandidaat `3829da6f11da041aad5ba567530760c35ad9da56`
is ongewijzigd. De installatie in de private bewijsrepository wees naar commit
`7785dd1b62b0e7cb69ce7c968046278a41bde278`. Er is geen handmatige dispatch
verstuurd en geen dispatch-intent gemaakt. De microproef, PG en Auth zijn niet
gestart. Dit is geen meetresultaat of admission-PASS.

## Vastgestelde bronfout en bewijsgrens

In `_offline/phase6e11/measurement_v1/workflow.candidate.yml:36` staat onder
`jobs.measurement.env`:

```yaml
MEASURE_WORK: ${{ runner.temp }}/fmz-measure-work
```

De officiële contexttabel staat `runner` niet toe voor `jobs.<job_id>.env`,
maar wel voor `jobs.<job_id>.steps.env`. Main heeft die documentatie op
2026-12-02 gecontroleerd. De bronlocatie is hier onafhankelijk lokaal gelezen.
Zie [GitHub: context availability](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability).

Dit is een concrete statische contextfout. Er is **geen originele GitHub-annotatie
gelezen** die deze fout aan de waargenomen run koppelt. Daarom wordt niet beweerd
dat dit GitHubs gerapporteerde of enige afwijsreden is. Voor de eerder geopperde
property `github.event.repository.private` is geen concrete fout vastgesteld.

De workflowbytes hebben SHA256
`a3bd6eb42cdb6dfe70b1c01d0f28b8ac4770ae9c7d6ffecbee4f34212ef00678`.
Het afzonderlijke bronmanifest heeft SHA256
`27957ea2ac89920bf8d1ecb050536ea2f0beb46c54ee8a9c2995fd38e7a5f0f5`.
Alle elf geïnstalleerde blobs (negen manifestbronnen, manifest en workflowkopie)
zijn tegen de exacte goedgekeurde bytes gecontroleerd. De repository bleef privé
en de ingestelde artefactretentie bleef 90 dagen; er zijn geen meetartefacten
geproduceerd om terug te lezen of op te slaan.
Er is geen YAML-/Actions-validator of nieuwe testsuite uitgevoerd voor dit rapport.
De eerdere pure kandidaat-tests bewezen deze workflowcontext niet.

## Afsluiting uit originele metadata

Main heeft workflow `438528109` uitgeschakeld. De lokale originele receipt
`closure-20261202-go/agent1/close-unstarted.json` is onafhankelijk gelezen:

| Onderdeel | Vastgelegd resultaat |
|---|---|
| Workflow | `disabled_manually`, GET-readback na PUT 204 |
| Push-validatierun | `46918420644`; Main classificeerde deze als push failure |
| Jobs / artifacts van die run | 0 / 0 |
| Handmatige dispatches | 0 |
| Componentuitvoering | `NOT_STARTED` |
| Closureverzoeken | 7 GETs + 1 disable-PUT; alle antwoorden bevestigd |

[Originele private push-validatierun](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/46918420644).
Zonder jobs bestaat geen uitgevoerde containercleanup om als PASS te claimen.
De veiligheidsafsluiting betreft uitsluitend het bevestigde uitschakelen van de
exact geïnstalleerde workflow. De staging-hoofdbranch en Pages zijn niet gewijzigd.

Receipt-SHA256:
`12f5adf0e29f963193d682abed15dfb0f28181b224c7a95bd3b8074250a27294`.
De voorafgaande `dispatch.json` bevat uitsluitend vijf succesvolle GETs en
`BLOCKED_OR_UNKNOWN`, geen POST. SHA256:
`735e188baecbb14dcd143b712c194a2a0a02b8daae949b6b5a1d32f8b5565688`.
De originele receipts blijven lokaal; dit document bevat alleen gesaneerde metadata.

## Minimale correctie als voorstel, niet toegepast

Verwijder de ene job-envregel en zet dezelfde `MEASURE_WORK`-expressie uitsluitend
in de step-env van de drie bestaande gebruikers: de measurement-stap,
`check-export` en `read-export`. De laatste heeft al een env-map. Dit behoudt
dezelfde padwaarde en vereist geen nieuwe stap, rechten, account, guardbypass
of wijziging aan meetcode. De bestaande artifact-paden blijven gelijk.

Een eventuele nieuwe kandidaat vereist eerst expliciete owner-GO, review van
deze kleine wijziging, gerichte workflowcontextcontrole en nieuwe consistente
workflow-/manifesthashes. De goedgekeurde kandidaat wordt hier niet gerepareerd,
opnieuw geïnstalleerd of gestart. Geen retry is toegestaan door dit rapport.

De bestaande poging is niet door een geaccepteerde handmatige dispatch verbruikt;
dat verleent geen nieuwe dispatchautorisatie voor gewijzigde bytes. De grens
2349 en alle onbekende interne startup-/Auth-/shutdown-/WAL-kosten blijven
ongewijzigd. Er zijn geen nieuwe kostmetingen of volledige ketenbewijzen.
