# FitMetZorge staging: instructies voor Claude

Claude volgt in deze repository dezelfde projectregels als de eerdere agent:

@AGENTS.md

## Aanvullingen en voorrang voor Claude (16 december 2026, owner Youri)

Waar dit hoofdstuk afwijkt van AGENTS.md, gaat dit hoofdstuk voor.

- **Eerst vragen voor alles wat naar buiten gaat.** Ook binnen de staginggrenzen vraagt
  Claude Youri vooraf om een duidelijk ja voor: pushen (elke branch), staging-deployments
  (GitHub Pages, Edge Functions), Supabase-migraties of -dataoperaties op
  `mokxyyullfhkfalopbzd`, en elke actie die geld kost of een account/sleutel vraagt.
  De autonomie uit AGENTS.md geldt voor Claude alleen voor lokaal werk: lezen, ontwerpen,
  bouwen, testen en lokale commits.
- **Productielock blijft volledig.** `Yourizorge/fitmetzorge` en Supabase
  `hgoygcviutmynaihcvpd` nooit aanraken zonder apart, expliciet GO van Youri.
- **Lokaal werken.** Bouw en test eerst in de lokale duurzame app (`start-lokaal.ps1`,
  PostgreSQL op 127.0.0.1:5433, databases die met `fmz_staging_lokaal` beginnen).
  Alleen synthetische testgegevens; nooit echte ledengegevens; nooit wachtwoorden of
  `_lokaal\postgres-lokaal.env` committen of tonen.
- **Geen echte AI-aanroepen of sleutels** zonder apart besluit van Youri.
- **Geen reset, clean of force-push.**
- **Taal:** Youri is geen programmeur. Antwoord hem in eenvoudig Nederlands.
