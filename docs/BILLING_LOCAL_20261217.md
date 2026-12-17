# Abonnementen, proefperiode en betalen: lokaal testen (17-12-2026)

Alles draait **lokaal** op deze laptop. Stripe is **nagebootst**: er gaat geen echt geld rond, er is geen Stripe-account of sleutel nodig, en er worden geen echte e-mails verstuurd.

## Starten

```powershell
.\start-lokaal.ps1
```

Open daarna http://127.0.0.1:18780/

| Account | Wachtwoord | Wat |
|---|---|---|
| `member@example.invalid` | `fixture-only` | lid zonder toegang: proef starten, betalen |
| `member2/3/4@example.invalid` | `fixture-only` | oude demo-toegang (proef/gratis) tot ze een abonnement krijgen |
| `youri@example.invalid` | `fixture-only` | **owner**: het beheerscherm |

## Als lid (Instellingen → Abonnement)

- **Probeer Youri AI 30 dagen gratis**: start de proef, één keer per account. Dit kan ook via de tip op *Vandaag*.
- **Kies je abonnement**: Youri AI (€19,99/mnd, €199,90/jr) of Pro (€9,99/mnd, €99,90/jr), alles incl. 21% btw. Kortingscode is optioneel.
- Het vinkje "direct starten" is verplicht (14 dagen herroepingsrecht). Daarna ga je naar de **betaalpagina** en kom je automatisch terug. De app zegt dat vooraf.
- Na betalen: melding "Betaling gelukt", plus een pop-up **Zet de app op je beginscherm**:
  - Android: één knop;
  - iPhone: twee stappen met plaatjes;
  - in Instagram of WhatsApp: "open in Safari/Chrome".
- **Abonnement opzeggen** (met bevestiging), **Toch niet opzeggen**, **Herroepen (geld terug)** binnen 14 dagen, en **Betaalmethode en facturen**.
- Jaarabonnement na het eerste jaar: opzeggen stopt aan het einde van de lopende maand.
- **Personal Coaching aanvragen**: doel, dagen, toelichting en toestemming voor contact. Youri ziet het in Beheer en in zijn mail-uitbak.

## Als Youri (Instellingen → Beheer)

- **Aanvragen Personal Coaching**: accepteren (geeft Youri AI via Personal Coaching) of afwijzen.
- **Leden**: per lid het niveau en waar het vandaan komt, plus waarschuwingen (bijv. "Betaalt én heeft gratis toegang"). Je kunt intrekken, Personal Coaching geven of het betaalde abonnement stoppen.
- **Gratis toegang geven**: via het e-mailadres van het lid, met een niveau, een einddatum en een reden.
- **Kortingscodes**: percentage of bedrag; eenmalig, een aantal maanden of altijd; een maximum aantal keer; een einddatum; voor welk abonnement. Pauzeren kan.
- **Verstuurde e-mails**: alle mails aan jou en aan leden. Ze worden alleen lokaal getoond.
- **Testen**: laat de tijd +7, +30 of +365 dagen vooruitlopen, of laat de volgende betaling mislukken.

## Nog niet echt (voor later)

- Echte Stripe-testmodus en daarna live: daarvoor is een Stripe-account nodig, en Youri beslist eerst.
- Een echte mailservice.
- Wat "Pro" precies ontgrendelt: dit staat nog open.
- Het nieuwe fjord-logo als app-icoon. Nu is het nog het oude logo.
