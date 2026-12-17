# Fase 9D Nieuw geldsysteem Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native, zoals fase 7–9C). Steps use checkbox syntax.

**Goal:** geld_v1 uitbreiden met bank afvinken, bezittingen, jaaroverzicht en een nieuw, overzichtelijk Geld-scherm.
**Architecture:** Pure rekenmodules (`geld_v1/bank.cjs`, `geld_v1/year.cjs`) + nieuwe ops in `geld_v1/service.cjs`, nieuwe lijsten in de documenten van `geld_v1/store.cjs` (geen SQL-migratie: de Python-opslag bewaart het hele document). Scherm in `geld_v1/ui.js`/`ui.css`.
**Tech Stack:** Node (CommonJS), vanilla JS/CSS, node:test; Python-opslag ongewijzigd.
**Spec:** docs/superpowers/specs/2026-12-18-fase9d-geld-nieuw-design.md

## Global Constraints
- Bedragen in hele centen; datums 'YYYY-MM-DD'. Alleen eigenaar (`owner_only`). Fouten als `{ok:false,code}` uit KNOWN.
- Bankbestand ≤ 2 MB en ≤ 3000 regels; bank per jaar ≤ 20000; rules ≤ 300; assets ≤ 500.
- Afgesloten kwartaal → `period_closed` bij nieuwe regel.
- Geen echte gegevens in tests; niets naar buiten.

## Review Focus
1. Hetzelfde bankbestand twee keer inlezen → niets dubbel.
2. Bedragen met duizendtallen/komma's ("1.234,56", "-12,50", "+12.50") en datums (YYYYMMDD, DD-MM-YYYY, YYYY-MM-DD).
3. Koppelen aan factuur die intussen gecrediteerd is → geweigerd.
4. Ongedaan maken van een bank-koppeling herstelt factuur/regel exact.
5. Afschrijving in eerste jaar gekocht in december; verkocht halverwege.

### Task 1: bank.cjs — inlezen en voorstellen
**Files:** Create `geld_v1/bank.cjs`, Test `geld_v1/bank.test.cjs`
**Produces:** `parse(text) -> {ok:true,format,rows:[{date,amount,name,text,account}]}|{ok:false,code:'bank_format'}`; `hashOf(row,seq)`; `guess(row,{rules,categories}) -> {category,part}|null`; `suggest(row,{invoices,entries,rules}) -> [{kind:'invoice'|'entry'|'transfer'|'new',id?,category?,part?,strong:boolean}]`.
- [ ] Tests: ING-, Rabobank-, ABN-, bunq- en algemeen bestand; bedragen/datums uit Review Focus 2; onbekend → bank_format; voorstellen (factuur sterk via nummer, entry ±5 dagen, stripe → transfer, regel uit rules, woordenlijst).
- [ ] RED → implementeren → GREEN.

### Task 2: opslag + service-ops bank
**Files:** Modify `geld_v1/store.cjs`, `geld_v1/service.cjs`; Test `geld_v1/store.test.cjs`, `geld_v1/service.test.cjs`
**Produces:** year doc `bank:[{id,date,amount,name,text,account,status,link,at}]`, settings `rules:[{match,category,part}]`; ops `geld_bank_import {text}`→`{ok,added,skipped,format}`, `geld_bank_link {id,action:'invoice'|'entry'|'new'|'private'|'transfer',target?,category?,part?,remember?}`, `geld_bank_undo {id}`; `geld_read` geeft `bank:{open,rows}` (rows met `suggest`) en `todo`.
- [ ] Tests (Review Focus 1,3,4), dan bouwen.

### Task 3: bezittingen + jaaroverzicht
**Files:** Create `geld_v1/year.cjs` + test; Modify store/service.
**Produces:** `depreciation(asset,year)`, `value(asset,date)`, `report({years docs, assets, settings, year})`; ops `geld_asset_save`, `geld_asset_delete`, `geld_year {year}`, `geld_year_export {year}`.
- [ ] Tests (Review Focus 5, winst = omzet − kosten − afschrijving − km), dan bouwen.

### Task 4: nieuw Geld-scherm
**Files:** Modify `geld_v1/ui.js`, `geld_v1/ui.css`.
- [ ] Hero "Over voor jou" + maandstaafjes + Te doen; tabbladen Overzicht · Bank · Facturen · Bezittingen · Jaar · Btw; bank-afvinklijst; bezittingenformulier; jaarscherm. Browsercheck 1440/768/390, foto's.

### Task 5: afronden
- [ ] Volledige Node + Python suites, review door frisse reviewer, docs, commit, foto's naar Youri.
