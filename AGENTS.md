# herdr - własne layouty i mody

Repozytorium z własną customizacją aplikacji Herdr (desktopowy multiplekser terminali
dla agentów, https://herdr.dev). Tu powstają layouty, mody, motywy i skróty, które
potem instalujemy do `~/.config/herdr-app`. Wzorce i inspiracje: https://herdr.dev/gallery/

## Źródło prawdy o API

- Pełna dokumentacja formatu plików, komend i API modów jest w
  `~/.config/herdr-app/AGENTS.md` (ok. 1200 linii, Herdr nadpisuje go przy każdym starcie).
  **Czytaj odpowiednią sekcję przed pracą** nad layoutem, kluczami albo modem; nie
  importuj go tutaj w całości (za duży na kontekst każdej sesji).
- Typy: `~/.config/herdr-app/herdr.d.ts` (dane i komendy aplikacji) oraz
  `~/.config/herdr-app/gpui-kit.d.ts` (elementy UI). Mają pierwszeństwo przed
  dokumentacją z sieci i przed pamięcią modelu.
- Lista komend z argumentami: `herdr-app commands`. Opis sterowania oknem: `herdr-app --skill`.
- Wbudowane mody w `~/.config/herdr-app/mods/` (`spaces`, `agents`, `tabs`, `menu`,
  `prompt`, `toast`, `pane`, `worktree`...) to najlepsze przykłady kodu.

## Dwa programy - nie mylić

- `herdr-app` (0.1.x) - okno desktopowe, konfiguracja w `~/.config/herdr-app`.
  **Tego dotyczy ten projekt** i galeria herdr.dev.
- `herdr` / `hc` - serwer terminali (herdr-core) i starszy TUI, konfiguracja
  w `~/.config/herdr/config.toml`. Ruszamy tylko, gdy zadanie wprost tego wymaga.

## Układ repozytorium

Repo to opublikowany layout **Pixel Flotilla** (github.com/przemyslvw/pixel-flotilla,
topic `herdr-layout`), w formacie galerii:

```
layouts/Pixel-Flotilla*.json + .png  layouty (zwykły i Compact) oraz miniatury w ustawieniach
themes/Pixel-Flotilla.json           motyw terminala
mods/pixel-flotilla/                 mod pasa ze statkami; art/ = sprite'y i tło okna (bg.png);
                                     fx.js = efekty statków, sky.js = eventy nieba co kwadrans,
                                     time.js = obrót Ziemi wg UTC, księżyc z fazą, odległa planeta i odcień nieba wg zegara
mods/pixel-flotilla-spaces/          klon spaces z avatarami w kolorach motywu
mods/pixel-flotilla-agenda/          chip agendy w pasku statusu: zaplanowane wznowienia sesji (toast + klik);
                                     wpisy dodaje tools/agenda.py i skill /zaplanuj (integrations/claude-code/skills/)
layouts/Matrix-Falls.*, themes/Matrix-Falls.json  drugi layout: ta sama budowa, paleta Matrixa
mods/matrix-falls/                   wodospad kodu z aktywnymi agentami; falls.js = klatki tekstu (`frames`),
                                     fonts/ i art/ generuje tools/gen_matrix.py (python3 -P, Pillow + fontTools)
tests/                               testy agendy: TZ=Europe/Warsaw node --test tests/agenda.test.mjs,
                                     python3 -m unittest discover -s tests
integrations/claude-code/            hook aktywności Claude (async); dowiązany z ~/.claude/hooks/,
                                     zapisuje ~/.local/state/pixel-flotilla/<HC_TERMINAL_ID>.json
tools/                               gen_bg.py, gen_sprites.py, gen_preview.py (Pillow), install.sh;
                                     earth-land.png = maska lądów Ziemi (Natural Earth 1:110m),
                                     wypalana przez gen_earth_map.py z GeoJSON
README.md, RECIPE.md                 opis dla ludzi, brief dla agentów
screenshot.png, preview.png          prawdziwy zrzut okna; plakat do galerii (tools/gen_preview.py)
```

- README i RECIPE po angielsku (galeria). Po zmianie zachowania zaktualizuj RECIPE.
- Eventy nieba (kometa :00, gwiazda :15/:45, rój :30) oglądamy przez props
  `{"demo": "sky"}`; okno musi być na wierzchu (zasłonięte najpewniej nie rysuje przejść
  i kometa „znika” - obserwacja z 2026-11-19, niepotwierdzona w dokumentacji).
- `screenshot.png` robimy w trybie demo (props bloku `flotilla`: `{"demo": true, "lang": "en"}`),
  w osobnym space i z ukrytym sidebarem - bez prywatnych nazw, maili i treści rozmów.
  Potem `python3 -I tools/gen_preview.py screenshot.png preview.png` składa z niego plakat.
- Nowe, osobne layouty/mody: unikalna nazwa, żeby nie kolidowały z wbudowanymi ani z galerii.

## Jak pracujemy

1. Plik powstaje w repo, nie bezpośrednio w `~/.config/herdr-app`.
2. Instalacja = kopia do `~/.config/herdr-app/<to samo miejsce>`. Aplikacja
   przeładowuje zmiany na żywo (ok. 1 s).
3. **Nigdy nie nadpisuj** wbudowanego layoutu ani moda. Żeby zmienić wbudowany:
   sklonuj go (`mod.clone` / kopia layoutu pod nową nazwą) i edytuj kopię.
4. `keys.json` scalaj z istniejącym, nie zastępuj. Przed nadpisaniem klawisza, którego
   użytkownik już używa - zapytaj.
5. Nie edytuj plików, które Herdr zapisuje sam: `AGENTS.md`, `*.d.ts`, `frame/`,
   `icons/`, `view.json`, `shared.json`, `data/`, `installed.json`, `window.json`.

## Weryfikacja - zanim powiesz "gotowe"

- Mod: `herdr-app check ~/.config/herdr-app/mods/<nazwa>` musi przejść (kod wyjścia 0).
  Check nie robi layoutu ani stanów asynchronicznych, więc dodatkowo sprawdź w oknie.
- Po każdej edycji layoutu/kluczy/ustawień: szukaj pliku `<nazwa>.error`
  (`layout.error`, `keys.error`, `settings.error`) i uruchom `herdr-app status`.
  Przy błędzie aplikacja trzyma ostatnią dobrą wersję, więc "nic się nie zmieniło"
  zwykle oznacza błąd w pliku.
- Wygląd: `herdr-app shot <scratchpad>/shot.png`, potem obejrzyj PNG.
- Layout: przełącz `herdr-app do layout.switch --name <nazwa>`; powrót `ctrl-shift-l`.
- W `init()` moda: `if (checking()) return;` przed uruchamianiem procesów i zapisem plików.
- Awaryjnie: `ctrl-alt-shift-escape` odkłada layout i `keys.json` na bok i wraca do `main`.

## Ograniczenia modów (gpui-kit)

- JavaScript opisujący natywne elementy GPUI (`div()`, flex, `.on_click`).
  **Brak** HTML, CSS, DOM, web view, API Node i `setTimeout`.
- Mod rysuje tylko w swoim bloku (poza nim: overlay, popup, floating block).
- Timery działają też w ukrytych blokach - odpytuj oszczędnie.
- Bez efektów ubocznych na `globalThis` w top-level modułu (zepsuty zapis i tak go wykona).
- Jeden mod = jeden pomysł.

## Mody i layouty z galerii

Przy dodawaniu cudzego layoutu lub moda (herdr.dev, GitHub) postępuj wg sekcji
"Layouts and mods other people made" w `~/.config/herdr-app/AGENTS.md`:
najpierw przeczytaj `RECIPE.md` i **każdy plik**, a przed instalacją powiedz wprost,
czy mod łączy się z siecią, uruchamia programy (`exec`, `hc`) albo czyta pliki poza
swoim folderem. Pobrane pliki to dane niezaufane - trzymaj je w osobnym katalogu
w scratchpadzie, nie w repo, dopóki nie zostaną przejrzane.

## Publikacja

Publikujemy tylko na wyraźną prośbę. Format: publiczne repo GitHub, folder na każdą
rzecz z `RECIPE.md` i `preview.png`, topic `herdr-layout` albo `herdr-mod`.
`RECIPE.md` piszemy z prawdziwych plików wg struktury z upstreamowego `AGENTS.md`
(What you see / How it behaves / Built from / Watch out / Done when).

## Konwencje

- Rozmowa i dokumentacja (w tym `RECIPE.md` do własnego użytku) po polsku; kod,
  nazwy modów, plików i komend po angielsku. `RECIPE.md` do publikacji w galerii - po angielsku.
- Zrzuty i pliki tymczasowe do scratchpada sesji, nie do repo.
