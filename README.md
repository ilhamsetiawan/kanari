# Kanatest Web

An unofficial web port of [Kanatest](https://kanatest.sourceforge.io), the Japanese kana
flashcard program by Tomasz Mąka. It runs in phone and desktop browsers. There is no
server part: options stay in the browser.

## Run

The page uses JavaScript modules, so it has to come from a web server; opening
`index.html` directly from disk does not work.

    python3 -m http.server 8000

Then open <http://localhost:8000>. To try it on a phone in the same network, open
`http://<address of this computer>:8000` there. Stop the server with Ctrl+C.

## Test

    node --test

## What is included

- Hiragana, katakana or both; 14 kana sets
- Typing the reading, or picking the kana (Reverse mode)
- Sound effects and pronunciation
- English and Indonesian interface

Not ported yet: statistics, graph, kana chart, user-defined lessons, offline use.

One intended difference from the desktop program: capitals and spaces in an answer are
ignored, because phone keyboards add them on their own.

## Layout

| Path | Contents |
|---|---|
| `js/kana.js` | kana table and sets, taken from `src/test.c` |
| `js/quiz.js` | quiz logic, without any user interface |
| `js/app.js` | user interface, timing, keyboard |
| `js/audio.js`, `js/settings.js`, `js/i18n.js` | sound, stored options, texts |

## License

GNU General Public License, version 2 or (at your option) any later version; see `COPYING`.

- Original program: Copyright (C) 2001-2020 Tomasz Mąka and contributors
- Web port, sound effects and pronunciation: Copyright (C) 2026 Ilham Setiawan
- Pronunciation clips (`assets/kana`): generated with Open JTalk and the HTS voice "Mei",
  (c) Nagoya Institute of Technology / MMDAgent Project Team, licensed under
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); see `assets/kana/CREDITS`
