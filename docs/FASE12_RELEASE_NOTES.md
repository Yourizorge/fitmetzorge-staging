# Fase 12 - release hardening en herstelnotities

Branch `claude/fase12-pwa`, alleen lokaal. Spec: `docs/superpowers/specs/2026-12-18-fase12-pwa-design.md`.
Gemeten op 375 x 812 met `pwa_v1/preview.cjs` (echte durable front, geheugenopslag, nep-backend, synthetisch).

## P0 / P1-lijst

Geen P0 gevonden (geen dataverlies op de server, geen lek van account- of gezondheidsgegevens, geen kapotte login).

| # | Ernst | Probleem | Status |
|---|-------|----------|--------|
| 1 | P1 | Tegels Vandaag steken rechts buiten het scherm (375 px) | Opgelost (`minmax(0,1fr)`, eenheid op eigen regel) |
| 2 | P1 | Geïnstalleerde app offline starten (`/?bron=beginscherm`) gaf de browser-foutpagina | Opgelost (`offline_sw.js`) |
| 3 | P1 | Offlinepagina in ontwikkelaarstaal en verkeerde stijl | Opgelost (huisstijl, gewone taal NL/EN/DE) |
| 4 | P1 | Geen offline-melding in de nieuwe leden-app | Opgelost (`pwa_v1/pwa.js`) |
| 5 | P1 | Stappen en metingen gingen verloren bij een mislukte opslag of herteken | Opgelost (`member_v1/screens.js`) |
| 6 | P1 | Oud goud-icoon, geen maskable, favicon 404 | Opgelost (`pwa_v1/icons`) |
| 7 | P1 | Paginatitel "Lokale coachkandidaat" | Opgelost ("Vandaag · Fit Met Zorge") |
| 8 | P2 | Tikdoelen < 44 px (leden-app en eigenaar-menu op telefoon) | Opgelost; uitzondering: dagknoppen van de agenda-week (64 px hoog, ~33 px breed, anders past de week niet) en tekstlinks midden in een zin |
| 9 | P2 | Focusring 1,99:1 op licht | Opgelost (tweekleurig, >= 3:1 op licht, fjord en donker) |
| 10 | P2 | Cijfers: verborgen tabel maakte het scherm zijwaarts scrollbaar | Opgelost (`owner_v1/ui.css`) |
| 11 | P2 | Safe-area werkte niet; verouderde meta | Opgelost (`viewport-fit=cover`, `mobile-web-app-capable`) |
| 12 | P2 | Elke start ~1,7 MB opnieuw downloaden | Opgelost: ETag/304; opnieuw openen 1745 KB -> 354 KB |

### Bekend, niet opgelost (geen release-blokker)
- P2: eigenaar-menu is alleen Nederlands (bewuste keuze, zie samenvatting).
- P2: synthetische voedingsnamen in de testdata tonen "(Test)" en "Gemuese"/"Oel" zonder umlaut; dat is fixture-data, geen app-tekst.
- P3: in de preview geven `/api/extensions`-oproepen voor meldingen/Youri AI 503, omdat de preview geen database heeft. In de echte lokale app (met PostgreSQL) niet.
- Echte push is niet gebouwd (alleen mock-haak `pwa_v1/push_hook.cjs`).
- Taalcontrole in de browser is gedaan voor alle leden-schermen met de data van één synthetisch lid; schermen die alleen met andere data verschijnen (bijv. fotocheck-resultaat) zijn via de woordenlijsten gecontroleerd, niet visueel.

## Wat is er veranderd aan opgeslagen toestand?
Niets op de server: geen database-migraties, geen nieuwe tabellen, geen wijziging aan gegevens.
Wel op de telefoon van een lid:
- De service worker `offline_sw.js` is gewijzigd (zelfde cache-naam `fmz-local-offline-shell-v1`). De browser
  installeert hem vanzelf opnieuw bij het volgende bezoek en vult de cache opnieuw met de nieuwe offlinepagina.
- Browsercache: scripts/stijlen worden voortaan met ETag opnieuw gecontroleerd; lettertypen en afbeeldingen
  (`.woff2`, `.png`, `.webp`) mogen 7 dagen in de cache blijven.
- Wie de app al op het beginscherm had, houdt het oude icoon tot de telefoon het manifest opnieuw ophaalt
  (Android doet dat zelf binnen enkele dagen; iPhone pas na opnieuw toevoegen).

## Herstel (terugdraaien)
Alles zit in losse commits op `claude/fase12-pwa`; terugdraaien kan per onderdeel met `git revert <commit>`.
- Icoon/manifest terug: in `durable_local_front.cjs` de regels onder "Fase 12 (pwa_v1): fjord manifest" weer naar
  `billing_v1/manifest.webmanifest` en `billing_v1/icons/` laten wijzen (die bestanden staan er nog).
- Offline-balk uit: `'pwa_v1/pwa.css','pwa_v1/pwa.js'` uit `BILLING_ASSETS` halen.
- Cache terug naar altijd vers: in `cachePolicy()` altijd `null` teruggeven (dan weer overal `no-store`).
  Wordt een afbeelding vervangen terwijl de 7-dagencache actief is: geef het bestand een nieuwe naam of zet
  `.png/.webp` tijdelijk op `no-cache`.
- Service worker terug: `git revert` van de offline-commit; de browser haalt de oude versie bij het volgende bezoek
  (de worker wordt zelf altijd met `no-store` geserveerd, dus nooit uit de cache).
- Geen database-herstel nodig.

## Testen
- `node --test` vanuit `_offline/phase6e_server_v1` (volledige suite, zie samenvatting voor het aantal).
- Nieuw: `pwa_v1/*.test.cjs` (preview, installatie, service worker, offline-balk, toegankelijkheid/CSS, cache,
  push-haak) en `member_v1/screens_retry.test.cjs`.
- Handmatig/browser: audit op 375 px van alle leden-schermen en eigenaar-pagina's (geen zijwaarts scrollen,
  tikdoelen >= 44 px op de uitzonderingen na), offline/online-wissel, NL/EN/DE.
