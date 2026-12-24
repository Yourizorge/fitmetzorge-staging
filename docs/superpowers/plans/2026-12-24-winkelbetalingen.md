# Winkelbetalingen: bouwplan

> **Voor uitvoerders:** voer dit uit met superpowers:executing-plans (Native). Een frisse reviewer kijkt aan het eind de hele branch na.

- **Doel:** Pro en Youri AI kopen in de apps via Apple en Google. De server controleert elke aankoop en geeft dan toegang.
- **Spec:** `docs/superpowers/specs/2026-12-24-winkelbetalingen-design.md`
- **Techniek:** Node (CommonJS, `node:test`, `node:crypto` X509Certificate/ES256/RS256), Capacitor 8 (Swift, StoreKit 2), Trusted Web Activity met Play Billing (Digital Goods API).

## Globale regels
- App-map: `_offline/phase6e_server_v1`. Tests: `node --test winkel_v1/*.test.cjs billing_v1/*.test.cjs`.
- Product-ID's: `fmz_pro_maand`, `fmz_pro_jaar`, `fmz_ai_maand`, `fmz_ai_jaar`. Bundle en pakket: `nl.fitmetzorge.app`.
- `FMZ_BETALEN`: `stripe` is de standaard en verandert live niets.
- Geheimen alleen via env of `_lokaal`, nooit in git.

## Review-aandacht

Waar de reviewer vooral op let:
1. **Vervalste of andermans aankoop:** een JWS van een andere app, een verkeerde keten of het appAccountToken van een ander lid geeft geen toegang.
2. **Dezelfde aankoop twee keer insturen:** dat mag geen tweede record of verlenging opleveren (`id` = originalTransactionId of purchaseToken-hash).
3. **Terugbetaling of intrekking:** de toegang stopt direct.
4. **Al een Stripe-abonnement:** dan krijgt het lid geen winkel-koopknop.
5. **Melding voor een onbekend lid:** wordt genegeerd met 200, zodat de winkel niet blijft herhalen.

## Taak 1: opslag en regels (billing_v1)
- **store.cjs:**
  - `store_sub_put` met de controle op de vorm van het record.
  - `empty()` krijgt `store_subs: []`.
  - Limiet: 50.
- **rules.cjs:** `grantsFor` geeft voor een store_sub met status active of grace een grant met `kind: 'subscription'`, `id: 'store-'+id` en `end: period_end`.
- **rules.cjs:** `summary.subscription` valt terug op het nieuwste store_sub met toegang (`{id, plan, interval, status, store, periodEnd, accessUntil, cancelAtPeriodEnd: !auto_renew}`).
- **Test** `billing_v1/winkel_abonnement.test.cjs`:
  - active geeft tier ai;
  - expired en revoked geven free;
  - grace geeft nog toegang;
  - een fout record wordt geweigerd.

## Taak 2: Apple-controle (`winkel_v1/apple.cjs`)
- `verifyJws(jws, {roots, now})`:
  - controleert de keten x5c[2] tegen de vastgepinde root, x5c[1] en x5c[0] met hun handtekeningen;
  - leaf-OID `1.2.840.113635.100.6.11.1`, intermediate-OID `1.2.840.113635.100.6.2.1`;
  - ES256 (ieee-p1363);
  - geeft de payload terug.
- `fromTransaction(payload, {bundle, environments, token})`: geeft `{id: originalTransactionId, product, plan, interval, status, period_end, environment}` terug of gooit een fout.
- `fromNotification(signedPayload)`: geeft het type en de transactie terug, plus `autoRenewStatus` uit de renewal-info.
- Root: `winkel_v1/AppleRootCA-G3.cer` (gedownload van apple.com/certificateauthority), met de SHA-256 vastgepind in de test.
- **Test:** een test-CA die met openssl in de test wordt gemaakt, plus een vervalste keten, verkeerde bundle, verlopen, ingetrokken en ander token.

## Taak 3: Google-controle (`winkel_v1/google.cjs`)
- `create({serviceAccount, pakket, fetch, now})` levert:
  - `check(token)`: haalt subscriptionsv2 op en geeft het record terug;
  - `acknowledge(product, token)`.
- Token-cache voor de OAuth access token.
- Status:
  - `SUBSCRIPTION_STATE_ACTIVE` → active;
  - `IN_GRACE_PERIOD` → grace;
  - `ON_HOLD`, `PAUSED`, `EXPIRED` → expired;
  - `CANCELED` → active tot de verloopdatum, `auto_renew: false`;
  - een terugbetaling → revoked.
- **Test:** een nagebootste fetch.

## Taak 4: service en routes (`winkel_v1/service.cjs`)
- `koppelId(actor)`.
- Ops voor het lid:
  - `winkel_info` (mode, products, koppelId);
  - `winkel_apple` ({jws});
  - `winkel_google` ({product, token});
  - `winkel_herstel` ({jws[]} voor Apple).
- Elk op schrijft via `store.apply` een `store_sub_put`.
- Routes zonder inlog:
  - `POST /api/winkel/apple` ({signedPayload});
  - `POST /api/winkel/google?k=…`.
  - Het lid wordt gevonden via het koppel-ID of het bestaande store_sub-id.
- `billing_checkout_start` met `FMZ_BETALEN=winkels` geeft `store_only` terug.
- Aansluiten in `durable_local_front.cjs` en de ops-lijst.
- **Test:** volledig pad met geheugenopslag.

## Taak 5: app (client)
- `winkel_v1/winkel.js` (browser):
  - herkent iOS-Capacitor (`Capacitor.isNativePlatform()`) of Android-TWA (`getDigitalGoodsService` bestaat);
  - toont de prijzen van de winkel;
  - koopt, stuurt de aankoop naar de server en ververst het abonnementsscherm.
- `billing_v1/ui.js`:
  - in de app de winkelknoppen in plaats van Stripe;
  - op het web met `store_only` het blok "Download de app";
  - met een winkelabonnement: "Beheren in de App Store / Play Store".
- iOS: Swift-plugin `FmzWinkel` (products, purchase(appAccountToken), current, manage), geregistreerd in de ViewController.
- Android: `twa-manifest` `features.playBilling.enabled = true`, project opnieuw genereren, ondertekening opnieuw toevoegen en bouwen.

## Taak 6: afronden
- Volledige testreeks en een frisse reviewer.
- README in `_winkel` bijwerken: welke sleutels Youri moet aanmaken (App Store Connect, Play-service-account) en welke meldings-URL's in te vullen.
