# Fase 9C — Agenda in het Eigenaar-menu (lokaal)

Datum: 17 december 2026 · Werkmap: `staging-werk/samen` (branch `claude/staging-samen`) · Alleen lokaal, synthetische data.

## Waarom
Youri plant zijn PT-sessies, intakes en check-ins nu in appfmz. In de nieuwe app moet alles in het Eigenaar-menu staan
(besluit 17-12-2026), dus de agenda komt erbij: afspraken maken, herhalen, herinneren en aanwezigheid bijhouden, zichtbaar op
het dashboard en in het PT-dossier. Leden zien hun eigen afspraken in de app. Masterplan 9C: "afspraken, herhalen,
herinneringen, aanwezigheid; afspraken in het dossier en op het dashboard".

## Doelen
- Menu-item **Agenda** met week-, dag- en lijstweergave (telefoon: lijst/dag), vorige/volgende/vandaag.
- **Nieuwe afspraak** (ook door op een leeg tijdvak te klikken): lid, soort, datum, tijd, duur, locatie, bericht voor het lid,
  privénotitie (alleen Youri), herhalen (niet / wekelijks / elke 2 weken / maandelijks → 12 losse afspraken, zoals appfmz),
  herinnering voor het lid (geen / 1 uur / 1 dag vooraf, standaard 1 dag). Waarschuwing bij overlap.
- **Afspraak openen**: bewerken (verzetten), annuleren (deze of deze en alle volgende van de reeks), aanwezigheid
  (Geweest / Niet verschenen / Afgezegd).
- **Dashboard → Vandaag**: de afspraken van vandaag; taak "Aanwezigheid invullen" voor voorbije afspraken zonder aanwezigheid
  (laatste 14 dagen).
- **PT-klanten**: kolom "Volgende afspraak". **Dossier**: tab "Agenda" (komende afspraken + deze maand: geweest / niet
  verschenen / afgezegd).
- **Lid**: kaart "Je afspraken" bovenaan Vandaag (komende 8 weken + afgelopen 2 weken, met status). Meldingen bij nieuwe,
  verzette en geannuleerde afspraken en een herinnering vooraf (bestaande meldingen uit fase 8).

## Niet nu
- Leden boeken zelf (later). Afspraaksoorten bewerken (vaste 7 soorten uit appfmz; aanpassen in 9D/Instellingen).
- Groepsafspraken, push buiten de app, factureren vanuit de agenda (9D), migratie uit appfmz (9D).

## Anti-doelen
- Een lid ziet nooit Youri's privénotitie of afspraken van anderen.
- Geen gezondheidsgegevens in de agenda; een afspraak mag met elk app-lid (ook zonder PT, bv. intake).

## Aanpak (gekozen: A)
- **A. Eigen tabel `fmz_coach_local.appointments`** (rij per afspraak, opvragen per periode), net als de foto's in 9B.
  Groeit niet mee in het trainer-document (2 MB-grens), en is per datum op te vragen.
- B. Afspraken in het coach-document: simpel, maar het document loopt vol over de jaren. Afgewezen.
- C. appfmz-agendamodule overnemen: gebouwd op Supabase-RPC's en een andere opbouw. Afgewezen; alleen de regels
  (12 herhalingen, statussen, soorten) nemen we over.

## Regels (mijn keuzes)
- Datum `JJJJ-MM-DD` en tijd `UU:MM` in Amsterdamse tijd; duur 15–240 min (stap 5); soort ≤40, locatie ≤80, bericht ≤500,
  privénotitie ≤1000 tekens. Maximaal 2000 afspraken per trainer per jaar is ruim; per opvraag maximaal 62 dagen.
- Elke afspraak heeft een `revision`; bewerken met een oude revision geeft `store_conflict` ("elders gewijzigd").
- Herhalen maakt 12 concrete afspraken met hetzelfde `series`-id; verzetten geldt voor één afspraak.
- Herinnering: de bestaande klok (`tick`) draait elke 5 minuten en zet een melding als de afspraak binnen de gekozen tijd
  begint; de meldingsleutel per afspraak voorkomt dubbele meldingen.
- "Testen" (tijdreizen) verschuift afspraken niet: het zijn kalenderdatums (zelfde keuze als foto's).
- Kleuren per soort: donkere tinten die bij fjord passen en witte tekst met contrast ≥4,5:1.
