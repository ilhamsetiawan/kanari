# Kanatest Web

Japanese kana flashcards for phone and desktop browsers, made by Ilham Setiawan and based
on [Kanatest](https://kanatest.sourceforge.io) by Tomasz Mąka. This is not an official
release by the original author. Try it at <https://kana.ilhamset.id>.

There is no server part: options and statistics stay in the browser.

## Run

The page uses JavaScript modules, so it has to come from a web server; opening
`index.html` directly from disk does not work.

    python3 -m http.server 8000

Then open <http://localhost:8000>. To try it on a phone in the same network, open
`http://<address of this computer>:8000` there. Stop the server with Ctrl+C.

## Test

    node --test             # quiz logic, data, texts
    npm run test:browser    # the page itself, in headless Firefox

## After changing a file

    npm run build

This updates the file list and version in `sw.js`. Without it, browsers that already
have the page keep showing the old version; `node --test` fails if it was forgotten.
The offline cache is off on localhost; open <http://localhost:8000/?sw> to try it.

## What is included

- Hiragana, katakana or both; 14 kana sets
- Today's practice: weak kana, kana not seen for a while, and a few new ones
- Typing the reading, or picking the kana (Reverse mode)
- Sound effects and pronunciation
- Kana chart with sound, showing how well each kana is known
- Statistics per kana, list of past tests, and a test of the kana you often get wrong
- English and Indonesian interface; light and dark theme
- Installable, works offline after the first visit (needs HTTPS)

Not ported yet: statistics graph, user-defined lessons.

One intended difference from the desktop program: capitals and spaces in an answer are
ignored, because phone keyboards add them on their own.

## Layout

| Path | Contents |
|---|---|
| `js/kana.js` | kana table and sets, taken from `src/test.c` |
| `js/quiz.js` | quiz logic, without any user interface |
| `js/app.js` | user interface, timing, keyboard |
| `js/stats.js` | statistics |
| `js/daily.js` | chooses the questions of today's practice |
| `js/audio.js`, `js/settings.js`, `js/i18n.js`, `js/theme.js` | sound, stored options, texts, light/dark |
| `sw.js`, `tools/update-sw.js` | offline cache and its generated file list |
| `tools/convert-audio.sh` | makes the MP3 clips from the WAV files of the desktop program (needs ffmpeg) |

## License

GNU General Public License, version 2 or (at your option) any later version; see `COPYING`.

- Original program: Copyright (C) 2001-2020 Tomasz Mąka and contributors
- Web port, sound effects and pronunciation: Copyright (C) 2026 Ilham Setiawan
- Pronunciation clips (`assets/kana`): generated with Open JTalk and the HTS voice "Mei",
  (c) Nagoya Institute of Technology / MMDAgent Project Team, licensed under
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); see `assets/kana/CREDITS`
