# Barcodescanner voor iPhone en Android, alleen Pro / Youri AI

Ontwerp goedgekeurd door Youri op 2026-12-22 ("Ja klopt, download het en bouw het").

## Ontwerp
- Scannen werkt op elke telefoon: eerst de ingebouwde BarcodeDetector (Chrome op Android); anders de meegeleverde zxing-wasm 3.1.9 (MIT, `member_v1/vendor/zxing/`), pas geladen bij de eerste tik op scannen. De wasm komt van onze eigen server, nooit van een CDN.
- Mag scannen: Pro, Youri AI (ook de 30 dagen proef), Personal Coaching en de eigenaar. Gratis leden zien het scan-icoon met slotje; tikken toont "Barcode scannen zit in Pro en Youri AI" met "Bekijk abonnementen".
- De server weigert `member_product_save` voor gratis leden (`scan_locked`).
- Niet: automatisch voedingswaarden ophalen (Open Food Facts).

## Taken
1. `kit.js`: `canScan(billing)` (puur) + woorden; test in `kit.test.cjs`.
2. `service.cjs`: optie `canScan(actor)`; `member_product_save` → `scan_locked` als false; test in `service.test.cjs`.
3. `durable_local_front.cjs`: `canScan` koppelen aan billing (`R.summary`), vendor-bestanden serveren (+ `.wasm` als `application/wasm`).
4. `ui.js`/`screens.js`: slot in de UI, zxing-terugval met canvas, elke 300 ms een frame lezen.
5. Tests draaien, lokaal bekijken, na Youris ja pushen en deployen.
