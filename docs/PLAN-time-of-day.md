# Plan: elementy zależne od godziny w Pixel Flotilla

Status: etapy 1-4 wdrożone 2026-11-20 (niezacommitowane). Każdy etap to osobna sesja i osobny branch/PR.
Kolejność: 1, 2, 3, 4. Etapy 2-4 zakładają, że istnieje `time.js` z etapu 1.

## Wspólny kontekst (przeczytaj na starcie każdej sesji)

- Rysujemy tylko na pasie moda `mods/pixel-flotilla` (blok `flotilla`). Duża planeta za
  terminalami to `art/bg.png`, tło okna; mod jej nie zmienia.
- Planeta macierzysta: `art/station.png` (246x246, compact 186x186), rysowana w `main.js`
  w `render()` z ujemnym `left/top`, widać tylko jej prawy fragment. Generuje ją
  `station()` w `tools/gen_sprites.py` (Ziemia oświetlona z prawej góry, szum `_noise`).
  Na planecie miga już złoty punkt (`C.gold`, `loop("opacity")`), wyłączany w trybie `calm`.
- Kolejność warstw w `render()`: tło `band.png`, gwiazdy, eventy nieba (`sky.js`), planeta,
  kamienie, drony, eskorty, efekty `fx.js`, statki. Kometa z `:00` kończy lot za planetą.
- Czas lokalny liczymy jak w `sky.js` (`getTimezoneOffset`). Bez `setTimeout`; tylko
  `cx.timer.every`. Timery działają też w ukrytym bloku, więc odświeżanie rzadkie (minuty).
- Nowy kod czasu idzie do nowego modułu `mods/pixel-flotilla/time.js` (jak `fx.js`, `sky.js`),
  `main.js` tylko go woła.
- Tryb demo: props `{"demo": "time"}` przewija dobę (i miesiąc dla księżyca) w ~30 s,
  do oglądania i zrzutów. Tryb `calm` ma wyłączać ruch, ale nie sam stan (np. klatka planety
  zostaje zgodna z godziną).
- gpui-kit ma `overflow_hidden()` (`~/.config/herdr-app/gpui-kit.d.ts`, ok. linii 13575),
  ale nie sprawdzaliśmy, jak przycina elementy `absolute` - dlatego etap 1 idzie klatkami.

Weryfikacja po każdym etapie (wg `AGENTS.md`):
`herdr-app check ~/.config/herdr-app/mods/pixel-flotilla` (kod 0), `herdr-app status`,
brak `*.error`, zrzut `herdr-app shot <scratchpad>/shot.png` w zwykłym i compact layoucie,
podgląd w `{"demo": "time"}`. Po zmianie zachowania: aktualizacja `RECIPE.md` i `README.md`
(po angielsku).

## Etap 1: planeta macierzysta obraca się z dobą - zrobione

Wykonanie: 48 klatek w `art/station/`, `station.png` usunięty. Terminator stały, obraca się
powierzchnia (szum 3D z hashem w `gen_sprites.py`, żeby klatki były spójne), 120 miast
z projekcją na klatkę. Ta sama grafika skalowana dla compact. Złoty migający punkt na
planecie został bez zmian. Timer zegara co 60 s, render tylko przy zmianie.

Co widać: kontynenty przesuwają się, jeden obrót na 24 h czasu lokalnego (o tej samej
godzinie zawsze ten sam widok). Terminator dzień/noc: strona oświetlona od prawej, od floty.
Na nocnej części kilka ciepłych punktów miast.

Jak zrobić:
- `gen_sprites.py`: `station()` przyjmuje kąt obrotu; mapa powierzchni jako cylindryczna
  tekstura z `_noise`, rzutowana na kulę z przesunięciem długości geograficznej. 48 klatek
  (co 30 min) do `art/station/station-NN.png`, osobno rozmiar compact, jeśli skalowanie
  w aplikacji psuje piksele.
- `time.js`: `planetFrame(now)` zwraca numer klatki; timer co ~5 min wywołuje `cx.notify()`
  tylko gdy klatka się zmieniła.
- Do decyzji w sesji: czy terminator ma się przesuwać (słońce krąży), czy stoi, a obraca się
  tylko powierzchnia. Propozycja: terminator stały, obraca się powierzchnia; miasta
  zapalają się na nocnej stronie.
- Sprawdzić wagę: 48 PNG po kilka KB, akceptowalne; jeśli za dużo, 24 klatki.

Gotowe, gdy: w demo planeta robi płynny obrót, w trybie normalnym klatka zgadza się
z godziną (sprawdzić dla dwóch godzin przez podmianę `now`), check przechodzi, kometa
nadal chowa się za planetą.

## Etap 2: księżyc z prawdziwą fazą - zrobione

Wykonanie i odstępstwa od planu: sprite 27 px (dysk 7 px + ciemny obrys, bo bez obrysu zlewał
się z kremowymi chmurami). Oświetlenie wg prawdziwej fazy (półkula północna), nie wg słońca
planety. Orbita leży nad widocznym wycinkiem planety, nie wokół jej środka (środek jest poza
pasem): wschodzi z lewej krawędzi, najniżej w momencie górowania (południe przy nowiu, północ
przy pełni), zachodzi za prawą krawędź planety; tylna połowa pod planetą. Demo: doba 20 s,
miesiąc 4 doby demo (nie 30 s, bo przy równym tempie księżyc stałby w miejscu).
Zgodność fazy: zaćmienia 2017-08-21, 2024-04-08, 2024-04-23, 2025-03-14 trafione z błędem
do ok. 0,7 dnia.

Co widać: mały księżyc (ok. 14-20 px) na orbicie wokół planety macierzystej, w widocznej
części pasa. Pozycja na orbicie zależy od godziny, faza (nów, kwadra, pełnia) od daty.

Jak zrobić:
- Faza z cyklu synodycznego 29,530588853 dnia od znanego nowiu (np. 2000-01-06 18:14 UTC).
  Wzór lokalny, bez sieci. Sprawdzić wynik z kalendarzem faz dla 2-3 dat.
- `gen_sprites.py`: 8 sprite'ów faz (`art/moon/moon-0..7.png`), oświetlenie z tej samej
  strony co planeta.
- Orbita: elipsa wokół środka planety; w tylnej połowie księżyc rysowany pod planetą
  (osobna warstwa przed `station.png`), w przedniej nad nią. Nie może wchodzić na dok
  (`DOCK_X = 144`) ani na etykiety statków.
- W nowiu księżyc prawie niewidoczny, to zamierzone.

Gotowe, gdy: faza dla dzisiejszej daty zgadza się z kalendarzem, księżyc nie zasłania
statków w doku w żadnej pozycji orbity, demo pokazuje pełen cykl faz.

## Etap 3: odległa planeta wędruje przez pas - zrobione

Wykonanie: cała doba (nie okno 8-18), żeby x dało się czytać jak zegar: prawa krawędź
o północy, środek w południe, za dokiem i planetą macierzystą późnym wieczorem. Płytki łuk
(top 36 o północy, 6 w południe; compact 24 i 3). Sprite 51x33, kolory `smoke` i
przygaszone złoto, warstwa zaraz po gwiazdach. Pozycja w `timeState`, więc ten sam timer
co 60 s; przeliczana też po zmianie szerokości pasa.

Co widać: mała planeta z pierścieniem w tle przesuwa się z prawej do lewej raz na dobę;
jej x pozwala odczytać porę dnia.

Jak zrobić:
- Sprite z `gen_sprites.py` (`art/far-planet.png`), przyciemniony, warstwa zaraz po
  gwiazdach, pod eventami nieba i statkami.
- `x = w - frac(dnia) * (w + rozmiar)`. Do decyzji w sesji: cała doba czy okno 8-18
  (poza nim planeta za krawędzią).
- Odświeżanie z timera z etapu 1 (co ~5 min wystarczy, przesunięcie i tak jest powolne).
- Ryzyko: konkuruje z kamieniami i patrolem. Trzymać niski kontrast i mały rozmiar;
  sprawdzić na zrzucie z flotą w demo `{"demo": true}`.

Gotowe, gdy: pozycja zgadza się z godziną, nie myli się ze statkiem ani kamieniem na
zrzucie, nie zasłania etykiet.

## Etap 4: odcień nieba zależny od pory dnia - zrobione

Wykonanie: wysokość słońca liczona dla daty i miejsca (52N 19E, props `lat`/`lon`), nie sztywne
godziny. Noc: ciemna warstwa do 0,4. Świt/zmierzch: gradient od dolnej krawędzi
(`window.paint_path` + `Background.linear_gradient`), szczyt przy -2 stopniach, różowy rano,
pomarańczowy wieczorem. Obie warstwy pod gwiazdami. Dodatkowe gwiazdy nocą pominięte:
przyciemnienie pod gwiazdami i tak je wyostrza.
Przy okazji: pole `this.place` przesłoniło metodę `place()` i wywracało render (naprawione,
`this.sunAt`); planeta migała przy zmianie klatki (naprawione, poprzednia klatka pod spodem).

Co widać: o świcie i zmierzchu delikatna ciepła poświata (kolory z palety `C` w `sky.js`:
`orange`, `red`, `smoke`), w nocy ciemniej i nieco więcej gwiazd, w dzień neutralnie.

Jak zrobić:
- Nakładka `div` na całą szerokość pasa nad `band.png` z kolorem i `opacity` liczonymi
  z godziny (krzywa: maksimum ok. 6-7 i 19-20, płynne przejścia). Do decyzji: sztywne
  godziny czy przybliżony wschód/zachód słońca dla daty (bez lokalizacji: stała szerokość
  geograficzna, np. Polska).
- Ewentualnie dodatkowe gwiazdy nocą: zmiana `opacity` istniejących, nie nowe elementy.
- Musi współgrać z błyskiem komety (`veil` w `sky.js`) i z motywem terminala.

Gotowe, gdy: na zrzutach o 4 porach (przez demo albo podmianę `now`) różnica jest widoczna,
ale tekst etykiet statków pozostaje czytelny.

## Poza zakresem

- Zmiana `bg.png` (tła okna) zależnie od godziny - mod tego nie potrafi.
- Pobieranie danych z sieci (pogoda, prawdziwe efemerydy) - mod ma działać offline.
