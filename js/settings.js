/*
 * Kanari - kana practice for the browser, based on Kanatest
 *
 * Copyright (C) 2001-2004, 2006 Tomasz Maka <pasp@users.sourceforge.net>
 *
 * Copyright (C) 2026 Ilham Setiawan
 *   (December 2026: ported from C/GTK to JavaScript for the browser)
 *
 * This program is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 2 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 */

/* Options, kept in localStorage. Defaults match src/prefs.c. */

import { KANA_SETS } from './kana.js';

/* the old name of the program: changing it would lose what people have stored */
const STORAGE_KEY = 'kanatest.settings';

const DEFAULTS = {
    lang: '',               /* '' = follow the browser */
    theme: '',              /* '' = follow the device; also read by theme.js */
    kanaMode: 'hiragana',
    testMode: 'normal',
    kanaSet: '0',
    repeat: 'none',
    timeout: '1',           /* seconds; 0 = disabled, key = until a key/tap */
    sound: 'on',
    voice: 'always',
};

const ALLOWED = {
    lang: ['', 'en', 'id'],
    theme: ['', 'light', 'dark'],
    kanaMode: ['hiragana', 'katakana', 'mixed'],
    testMode: ['normal', 'reverse'],
    kanaSet: KANA_SETS.map((_, i) => String(i)),
    repeat: ['none', 'wrong', 'all'],
    timeout: ['0', '1', '2', '3', 'key'],
    sound: ['on', 'off'],
    voice: ['off', 'wrong', 'always'],
};

/* Anything unknown or damaged falls back to its default. */
export function sanitize(stored) {
    const result = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) {
        if (ALLOWED[key].includes(stored?.[key])) result[key] = stored[key];
    }
    return result;
}

function load() {
    try {
        return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY)));
    } catch {
        return sanitize(null);
    }
}

export const settings = load();

export function setSetting(key, value) {
    if (!ALLOWED[key]?.includes(value)) return;
    settings[key] = value;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        /* private mode or full storage: the choice lasts for this visit */
    }
}
