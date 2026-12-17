# Zdjęcia produktów

Tu są dwa rodzaje zdjęć: **nasze własne** (robi je zespół) i kopie zdjęć z **Open Beauty Facts**
(CC BY-SA, z podpisem w aplikacji). **Nie pobieramy zdjęć ze sklepów** (prawa autorskie, regulaminy).

## Jak dodać własne zdjęcie

1. Znajdź produkt w `PHOTO-SLOTS.md` — jest tam gotowa nazwa pliku.
2. Wrzuć plik do tego katalogu i uruchom `pnpm catalog:attach-images`.
3. Placeholder w aplikacji znika. Własne zdjęcie zawsze wygrywa ze zdjęciem z Open Beauty Facts.

## Nazwy plików

| Plik | Co to jest |
| --- | --- |
| `5901234123457.jpg` | przód produktu z kodem EAN-13 / EAN-8 |
| `nivea-blackberry-shine.jpg` | przód produktu z naszego katalogu bez kodu: marka + nazwa |
| `…-sklad.jpg` | zdjęcie składu z opakowania („Zdjęcie składu” na ekranie produktu) |
| `…-v2.jpg`, `…-sklad-v2.jpg` | nowa wersja (stary plik usuń) |
| `5901234123457-obf.jpg` | kopia zdjęcia z Open Beauty Facts — tworzy ją skrypt, nie człowiek |

- Nazwa „marka-nazwa” powstaje z danych produktu: małe litery, bez polskich znaków, wszystko poza
  literami i cyframi zamienione na `-`. Jest taka sama w każdej bazie. Po zmianie nazwy produktu
  zmienia się też nazwa pliku — skrypt to zgłosi, a nowa będzie w `PHOTO-SLOTS.md`.
- `id-42.jpg` (id produktu) nadal działa, ale id jest inne w każdej bazie, więc go nie używamy.

## Zasady

- JPEG, PNG albo WebP, do 5 MB (najlepiej ok. 1000 px, < 500 kB), produkt na jasnym tle.
- `pnpm catalog:attach-images` łączy pliki z produktami, usuwa powiązania plików, których już nie
  ma, wypisuje, czego nie dopasował, i odświeża raporty oraz `PHOTO-SLOTS.md`.
- Podmieniając zdjęcie, nadaj mu nową nazwę (`-v2`) — aplikacje trzymają zdjęcia w pamięci przez
  tydzień. API serwuje je pod `/v1/product-images/<plik>`.

## Zdjęcia z Open Beauty Facts

`pnpm catalog:fetch-obf-photos` szuka zdjęć tylko po kodzie EAN i zapisuje ich adresy w
`data/obf-photos.json`. Autorzy: użytkownicy Open Beauty Facts, licencja CC BY-SA; źródło każdego
pliku `<EAN>-obf.jpg` to `https://world.openbeautyfacts.org/product/<EAN>`.

## Pliki wstrzymane

`unconfirmed.sha256` i `.gitignore` obejmują zdjęcia dro1–dro43, których pochodzenia nie
potwierdziliśmy (DECISIONS D-83): nie trafiają do repozytorium ani do aplikacji. Plik rozpoznajemy po
zawartości, więc nowe zdjęcie pod tą samą nazwą zadziała. Trzeba tylko usunąć jego wiersz z
`.gitignore`, inaczej git go pominie (skrypt o tym przypomni).
