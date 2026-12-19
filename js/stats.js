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

/* Statistics, kept in localStorage.
 *
 * {
 *   kana:  { "<question number>": [asked, right, "1101...", day] },   last answers, 1 = right
 *   tests: [ { date, set, kanaMode, testMode, total, right, seconds } ]   newest first
 * }
 *
 * day is when the kana was last asked, see dayNumber; 0 in data from before 0.4.0.
 */

import { KANA } from './kana.js';
import { KATAKANA_OFFSET, isKatakana } from './quiz.js';

/* the old name of the program: changing it would lose what people have stored */
const STORAGE_KEY = 'kanatest.stats';
const MAX_TESTS = 200;

/* Only the latest answers decide whether a kana needs practice, so old
 * mistakes are forgotten once it is known. */
const RECENT = 10;
const WEAK_BELOW = 0.8;
/* One lucky answer does not make a kana known. */
const KNOWN_ANSWERS = 3;

/* Days since 1970 in local time: a new day starts at midnight here. */
export const dayNumber = (date = new Date()) =>
    Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);

const isCount = (value) => Number.isInteger(value) && value >= 0;

/* Keeps what is usable of stored data and drops the rest. */
export function sanitizeStats(stored) {
    const stats = { kana: {}, tests: [] };

    for (const [number, entry] of Object.entries(stored?.kana ?? {})) {
        const index = Number(number) % KATAKANA_OFFSET;
        if (!isCount(Number(number)) || index >= KANA.length || Number(number) >= 2 * KATAKANA_OFFSET) continue;
        if (!Array.isArray(entry)) continue;
        const [asked, right, recent, day] = entry;
        if (!isCount(asked) || !isCount(right) || right > asked || !/^[01]{1,10}$/.test(recent)) continue;
        stats.kana[number] = [asked, right, recent, isCount(day) ? day : 0];
    }

    if (Array.isArray(stored?.tests)) {
        stats.tests = stored.tests.filter((test) => isCount(test?.date) && isCount(test.total)
            && test.total > 0 && isCount(test.right) && test.right <= test.total
            && isCount(test.seconds) && typeof test.set === 'string'
            && ['hiragana', 'katakana', 'mixed'].includes(test.kanaMode)
            && ['normal', 'reverse'].includes(test.testMode)).slice(0, MAX_TESTS);
    }
    return stats;
}

/* Read every time: another tab may have added something. */
export function loadStats() {
    try {
        return sanitizeStats(JSON.parse(localStorage.getItem(STORAGE_KEY)));
    } catch {
        return sanitizeStats(null);
    }
}

function save(stats) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
        /* private mode or full storage: practising still works */
    }
}

export function addAnswer(stats, number, correct, day = dayNumber()) {
    const [asked, right, recent] = stats.kana[number] ?? [0, 0, ''];
    stats.kana[number] = [asked + 1, right + Number(correct), (recent + Number(correct)).slice(-RECENT), day];
    return stats;
}

export function recordAnswer(number, correct) {
    save(addAnswer(loadStats(), number, correct));
}

export function recordTest(test) {
    const stats = loadStats();
    stats.tests = [test, ...stats.tests].slice(0, MAX_TESTS);
    save(stats);
}

export function resetStats() {
    save(sanitizeStats(null));
}

/* Share of right answers among the latest ones, or null if never asked. */
export function recentScore(stats, number) {
    const recent = stats.kana[number]?.[2];
    return recent ? [...recent].filter((answer) => answer === '1').length / recent.length : null;
}

const isWeak = (score) => score !== null && score < WEAK_BELOW;

/* From least to best known. */
export const LEVELS = ['unasked', 'weak', 'learning', 'known'];

export function kanaLevel(stats, number) {
    const score = recentScore(stats, number);
    if (score === null) return 'unasked';
    if (isWeak(score)) return 'weak';
    return stats.kana[number][2].length < KNOWN_ANSWERS ? 'learning' : 'known';
}

/* Kana asked before, of the chosen kind. */
export const knownKana = (stats, kanaMode) =>
    Object.keys(stats.kana).map(Number).filter((number) =>
        kanaMode === 'mixed' || isKatakana(number) === (kanaMode === 'katakana'));

/* Those that need practice, worst first. */
export const weakKana = (stats, kanaMode) =>
    knownKana(stats, kanaMode)
        .filter((number) => isWeak(recentScore(stats, number)))
        .sort((a, b) => recentScore(stats, a) - recentScore(stats, b));
