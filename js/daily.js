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

/* Today's practice: what to ask, chosen from the statistics. */

import { KANA_SETS, KANA_TABLES } from './kana.js';
import { MAX_CHOICES, questionPool } from './quiz.js';
import { dayNumber, knownKana, weakKana } from './stats.js';

const QUESTIONS = 20;
const NEW_KANA = 5;
/* with this many weak kana, learn those first */
const TOO_MANY_WEAK = 10;
/* longest time in days before a kana is asked again */
const MAX_INTERVAL = 14;

/* How urgently a kana should be asked again; 1 = right on time. The wait
 * doubles with every right answer in a row: 1, 2, 4, 8, 14 days. */
function urgency([, , recent, lastDay], today) {
    const streak = recent.length - 1 - recent.lastIndexOf('0');
    return Math.max(0, today - lastDay) / Math.min(MAX_INTERVAL, 2 ** Math.max(0, streak - 1));
}

/* Basic sounds first, in the usual order. */
const learningOrder = (kanaMode) =>
    KANA_TABLES.flatMap(({ kanas }) => questionPool(kanas.filter((kana) => kana !== null), kanaMode));

/* A plan for startTest. Weak kana come first, then those not seen for the
 * longest time; new ones are asked twice. fresh: the new ones. */
export function dailyPlan(stats, kanaMode, today = dayNumber()) {
    const asked = knownKana(stats, kanaMode);
    const weak = weakKana(stats, kanaMode);
    const fresh = weak.length >= TOO_MANY_WEAK ? []
        : learningOrder(kanaMode).filter((number) => !(number in stats.kana)).slice(0, NEW_KANA);
    const others = asked.filter((number) => !weak.includes(number))
        .sort((a, b) => urgency(stats.kana[b], today) - urgency(stats.kana[a], today));
    const review = [...weak, ...others].slice(0, QUESTIONS - 2 * fresh.length);
    const seen = [...asked, ...fresh];

    return {
        pool: [...review, ...fresh],
        again: fresh,
        choicePool: seen.length >= MAX_CHOICES ? seen : questionPool(KANA_SETS[1].kanas, kanaMode),
        repeat: 'wrong',
        set: 'daily',
        fresh,
    };
}

/* Finished a daily practice of this kind today? */
export const dailyDone = (stats, kanaMode, today = dayNumber()) =>
    stats.tests.some((test) => test.set === 'daily' && test.kanaMode === kanaMode
        && dayNumber(new Date(test.date)) === today);
