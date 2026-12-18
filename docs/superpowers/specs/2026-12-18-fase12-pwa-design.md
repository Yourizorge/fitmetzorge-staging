# Fase 12 - PWA-afwerking (ontwerp)

Datum: 2026-12-18. Lokale staging-app (`_offline/phase6e_server_v1`), branch `claude/fase12-pwa`.
Masterplan: "Phase 12 - Final PWA Polish". Youri was niet beschikbaar; keuzes staan onderaan.

## Wat we vonden (audit op 375 px, synthetisch lid + synthetische eigenaar)
Gemeten met een nieuwe preview (`pwa_v1/preview.cjs`: de echte durable front met geheugenopslag
achter een nep-backend, poort 18793). Geen PostgreSQL, geen `_lokaal`.

| # | Ernst | Probleem |
|---|-------|----------|
| 1 | P1 | Vandaag: tweede rij tegels (Slaap "6u 00 vannacht") steekt rechts buiten het scherm (379 px). |
| 2 | P1 | Geïnstalleerde app offline starten toont niets bruikbaars: `start_url` is `/?bron=beginscherm`, de service worker vangt alleen `/` zonder query af. |
| 3 | P1 | Offlinepagina is ontwikkelaarstaal ("Toegang geblokkeerd", "lokale server") in groene stijl, niet in de huisstijl. |
| 4 | P1 | Nieuwe leden-app heeft geen offline-melding (de oude statusregel zit onder de laag). |
| 5 | P1 | Invoer kan verloren gaan: stappen worden gewist vóór het opslaan lukt; meetwaarden (gewicht/maten) staan niet in het geheugen en verdwijnen bij een herteken. |
| 6 | P1 | App-icoon is het oude goud-op-wit logo; geen maskable-icoon, geen favicon (404). |
| 7 | P1 | Paginatitel is "FitMetZorge \| Lokale coachkandidaat" (ontwikkelaarstekst, ook in de taakwisselaar). |
| 8 | P2 | Tikdoelen onder 44 px: waterglazen 31x38, tabjes 40, Youri AI-suggesties 40, barcodeknop 42, schakelaar 50x30, `.pil` 36. Eigenaar: Geld-knoppen 36-41 px. |
| 9 | P2 | Focusring #E8A54B op lichte achtergrond heeft 1,99:1 contrast (eis 3:1 voor niet-tekst). |
| 10 | P2 | Cijfers (eigenaar): verborgen tabel voor schermlezers maakt het scherm horizontaal scrollbaar. |
| 11 | P2 | `env(safe-area-inset-*)` werkt niet zonder `viewport-fit=cover`; verouderde meta `apple-mobile-web-app-capable` zonder `mobile-web-app-capable`. |
| 12 | P2 | Prestaties: alle bestanden `Cache-Control: no-store`, dus ~60 scripts, lettertypen en foto's worden bij elke start opnieuw volledig gedownload. |

Taalcontrole NL/EN/DE: alle woordenlijsten van `member_v1` (kit W, screens X, ai A, fotocheck T) hebben drie
gevulde talen; schermen in EN en DE doorgelopen zonder Nederlandse resten. Wel: de offlinepagina en de
paginatitel. Het eigenaar-menu is bewust alleen Nederlands (zie keuzes).

Contrast: alle tekstkleurparen van de fjord-palet halen 4,5:1 (laagste: grijs op zacht 5,71:1).

## Aanpak
Een kleine nieuwe module `pwa_v1` (zelfde patroon als de andere `*_v1`-modules) plus gerichte CSS- en
codefixes in `member_v1` (niet `kit.js`, niet `oefening*`), `owner_v1` en de offline shell.

1. **Installeerbaar**: nieuw manifest `pwa_v1/manifest.webmanifest` (id, scope, start_url, maskable icoon,
   snelkoppelingen Vandaag/Training/Voeding), nieuwe fjord-iconen (180/192/512/512-maskable/favicon-32)
   met het sneeuwlogo. De oude billing-iconen blijven staan maar worden niet meer geserveerd.
2. **Offline**: service worker herkent ook de beginscherm-start (`/?bron=beginscherm`), cache-naam v2.
   Offlinepagina in huisstijl met gewone taal: "Je bent offline". Privacyregel blijft: nooit accountgegevens
   of app-scripts cachen.
3. **Offline-melding in de app** (`pwa_v1/pwa.js`): een smalle balk bovenaan (fjord-diep, sneeuwtekst,
   `role=status`) zodra de telefoon offline is: "Je bent offline. Wat je invult blijft staan; opslaan lukt
   weer zodra je verbinding hebt." Bij terugkomst kort "Weer online". NL/EN/DE volgt de app-taal.
4. **Geen dataverlies**: stappen pas wissen na geslaagd opslaan; meetformulier bewaart getypte waarden
   in het schermgeheugen (overleeft hertekenen en een mislukte poging).
5. **Navigatie**: paginatitel volgt het scherm ("Voeding · Fit Met Zorge"), `viewport-fit=cover` zodat de
   onderbalk de iPhone-thuisbalk ontwijkt.
6. **Toegankelijkheid**: alle genoemde tikdoelen naar minimaal 44 px; tweekleurige focusring (amber buiten,
   inktkleur binnen) die op licht én fjord minimaal 3:1 haalt; Cijfers-tabel echt verborgen.
7. **Prestaties**: statische bestanden krijgen `ETag` + `Cache-Control: no-cache` (altijd vers, maar 304 als
   niets veranderde); lettertypen en iconen 7 dagen cache. HTML en API blijven `no-store`.
8. **Push (alleen ontwerp + mock)**: `pwa_v1/push_hook.cjs` met `subscribe/unsubscribe/deliver`. Modus
   `mock` bewaart alleen in het geheugen wat er verstuurd *zou* worden; modus `real` weigert altijd
   (`provider_not_configured`). Payload is altijd algemeen ("Je hebt een nieuwe melding"), nooit
   gezondheids- of persoonsgegevens. Service worker kan zo'n melding tonen en opent bij tikken de app op
   `#lid/meldingen`. Niet gekoppeld aan een echte dienst; geen sleutels.
9. **Release hardening**: lijst P0/P1 met status en herstelnotities in `docs/FASE12_RELEASE_NOTES.md`.

## Niet in deze fase
- Echte push (VAPID-sleutels, provider, toestemmingsvraag van de browser).
- Eigenaar-menu vertalen naar EN/DE.
- Wachtrij die offline-invoer later zelf verstuurt (bewust niet: eerdere besluiten zeggen "er wordt niets
  automatisch verzonden").
- Oefeninganimaties (andere branch).

## Keuzes die Youri nog moet bevestigen
1. **Nieuw app-icoon**: fjordblauw vlak met het witte logo (i.p.v. goud op wit).
2. **Offline niets automatisch versturen**: invoer blijft staan, het lid tikt zelf opnieuw op Opslaan.
3. **Eigenaar-menu blijft alleen Nederlands.**
4. **Push-meldingen bevatten nooit details**, alleen "Je hebt een nieuwe melding"; de inhoud zie je pas in de app.
5. **Snelkoppelingen** bij lang indrukken van het icoon: Vandaag, Training, Voeding.
6. **Offlinetekst**: "Je bent offline. Wat je invult blijft staan; opslaan lukt weer zodra je verbinding hebt."
