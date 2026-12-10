# Dopasowanie katalogu do Open Beauty Facts

Wygenerowano: 2026-12-10 12:46 UTC · skrypt `pnpm catalog:match-obf`

Źródło: lokalny zrzut Open Beauty Facts (`data/raw/`), rekordy naszych marek: 19.
Zdjęcia OBF: licencja CC BY-SA — w aplikacji podpis „Zdjęcie: Open Beauty Facts”.
Nic nie jest pobierane ze sklepów.

**Wynik 0–100:** nazwa (bez marki) 70 pkt · pojemność 20 (zgodna) / 5 (brak danych) / 0 (inna) ·
zgodność składu INCI 10 (brak listy w OBF = 5). **Pewne** = nazwa ≥ 75%, ta sama pojemność i —
jeśli OBF ma skład — co najmniej 60% wspólnych składników. Inna pojemność to zwykle inny EAN,
więc taki wynik nigdy nie jest pewny.

## Dopasowane (0) — zapisane w `data/barcodes.json`

Brak — żaden kandydat nie spełnił wszystkich warunków.

## Niepewne (4) — do potwierdzenia

Żeby zastosować: dopisz `{ "name": "<nasz produkt>", "ean": "<EAN>" }` do
`data/curated-obf-confirmed.json`, potem `pnpm catalog:match-obf` i `pnpm import:catalog`.

| Nasz produkt | Wynik | EAN OBF | Nazwa w OBF | Pojemność OBF | Nazwa | Rozmiar | Skład | Zdjęcie |
| --- | ---: | --- | --- | --- | ---: | --- | ---: | --- |
| Nacomi Moisturizing Cream | 73 | `5902539722536` | Nacomi Krem Intens N Nawilżający | 40 ml | 100% | inna | 30% | nie |
| SKIN1004 Centella Serum | 75 | `8809576261172` | Centella ampule | 100ml | 100% | inna | — | nie |
| SKIN1004 Hyalu-Cica SPF50 | 58 | `8809913830450` | Madagascar Centella Hyalu-Cica Water-Fit Sun Serum SPF 50+ | 50 ml | 75% | inna | — | nie |
| SKIN1004 Hyalu-Cica SPF50 | 40 | `8809576261059` | SKIN1004 Madagascar Centella Hyalu-Cica Blue Serum | 30ml | 50% | inna | — | nie |
| SKIN1004 Centella Cream | 38 | `8809576261592` | centella sun cream | 50ml | 50% | inna | 32% | nie |

## Nie znaleziono (38)

Brak rekordu tej marki z podobną nazwą (zgodność nazwy < 50%). Kod i zdjęcie trzeba dodać ręcznie
(własne zdjęcie: `data/images/`, D-80).

- Bielenda Hydro Lipidium Emulsion
- Bielenda Hydro Lipidium Barrier Cream — ten sam typ, inna linia: `5904879006819` Hair Removal Cream (100 ml)
- Bielenda Hydro Lipidium SPF50
- Bielenda Hydro Lipidium Serum
- Bielenda Skin Clinic Hyaluronic Serum
- Bielenda Skin Clinic Niacinamide Serum
- Bielenda Skin Clinic Vitamin C Serum
- Bielenda Skin Clinic Soothing Cream — ten sam typ, inna linia: `5904879006819` Hair Removal Cream (100 ml)
- Nacomi Antibacterial Gel
- Nacomi Cleansing Emulsion
- Nacomi Micellar Water Sensitive
- Nacomi Acne Cream — ten sam typ, inna linia: `5902539722536` Nacomi Krem Intens N Nawilżający (40 ml)
- Nacomi Dry Skin Toner
- Nacomi Oily Skin Toner
- Nacomi Salicylic Acid Serum — ten sam typ, inna linia: `5902539716054` Serum Retinol 0,25% (30 ml)
- Nacomi Peptides Serum — ten sam typ, inna linia: `5902539716054` Serum Retinol 0,25% (30 ml)
- Nacomi Azeloglycine Serum — ten sam typ, inna linia: `5902539716054` Serum Retinol 0,25% (30 ml)
- SKIN1004 Centella Cleansing Oil
- SKIN1004 Centella Foam
- SKIN1004 Poremizing Serum — ten sam typ, inna linia: `8809576261059` SKIN1004 Madagascar Centella Hyalu-Cica Blue Serum (30ml); `8809576261172` Centella ampule (100ml); `8809913830450` Madagascar Centella Hyalu-Cica Water-Fit Sun Serum SPF 50+ (50 ml)
- SKIN1004 Probio-Cica Serum — ten sam typ, inna linia: `8809913830450` Madagascar Centella Hyalu-Cica Water-Fit Sun Serum SPF 50+ (50 ml); `8809576261059` SKIN1004 Madagascar Centella Hyalu-Cica Blue Serum (30ml); `8809576261172` Centella ampule (100ml)
- SKIN1004 Probio-Cica Cream — ten sam typ, inna linia: `8809576261592` centella sun cream (50ml)
- SKIN1004 Poremizing Cream — ten sam typ, inna linia: `8809576261592` centella sun cream (50ml)
- SKIN1004 PHA Toner — ten sam typ, inna linia: `8809576260120` Madagascar centella toning toner (1)
- SKIN1004 Hyalu-Cica Toner — ten sam typ, inna linia: `8809576260120` Madagascar centella toning toner (1)
- SKIN1004 Probio-Cica Toner — ten sam typ, inna linia: `8809576260120` Madagascar centella toning toner (1)
- SKIN1004 Poremizing Toner — ten sam typ, inna linia: `8809576260120` Madagascar centella toning toner (1)
- Pharmaceris PURI-SEBOGEL
- Pharmaceris PURI-SEBOSTATIC
- Pharmaceris PURI-SEBOTONIQUE
- Pharmaceris T Comedo Acne
- Pharmaceris Physiopuric-Gel
- Pharmaceris Puri-Sensilium
- Pharmaceris Corneo-Sensilium
- Pharmaceris Vita-Sensilium SPF30
- Pharmaceris R Puri-Rosalgin
- Pharmaceris R Lipo-Rosalgin
- Pharmaceris R Calm-Rosalgin
