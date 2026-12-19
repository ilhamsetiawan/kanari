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

/* Quiz logic only: no DOM, no sound, no timers. Ported from src/test.c. */

import { KANA } from './kana.js';

/* A question is a kana index, plus KATAKANA_OFFSET when it is the katakana
 * form (MIXED_SEPARATOR in the desktop version). */
export const KATAKANA_OFFSET = 1000;
export const MAX_CHOICES = 6;

export const kanaIndex = (number) => number % KATAKANA_OFFSET;
export const isKatakana = (number) => number >= KATAKANA_OFFSET;
export const kanaSign = (number) => KANA[kanaIndex(number)][isKatakana(number) ? 2 : 1];
export const readings = (number) => KANA[kanaIndex(number)][0].split(',');

/* へ and ヘ look the same in most fonts. */
const HE = KANA.findIndex(([, hiragana]) => hiragana === 'へ');

/* Would this wrong choice be just as good an answer? So for じ and ぢ, both
 * "ji". The same sound in the other script is fine: the question names it. */
function isRival(choice, answer) {
    if (choice === answer) return false;
    if (isKatakana(choice) !== isKatakana(answer)) {
        return kanaIndex(choice) === HE && kanaIndex(answer) === HE;
    }
    return readings(choice).some((reading) => readings(answer).includes(reading));
}

/* Phone keyboards like to add capitals and trailing spaces; Japanese ones
 * may produce full-width letters. None of that makes an answer wrong. */
export const normalizeAnswer = (text) =>
    text.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

export function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

/* kana indexes -> questions; kanaMode: hiragana | katakana | mixed */
export function questionPool(kanas, kanaMode) {
    const katakana = kanas.map((k) => k + KATAKANA_OFFSET);
    return kanaMode === 'hiragana' ? [...kanas]
        : kanaMode === 'katakana' ? katakana
        : [...kanas, ...katakana];
}

export class Quiz {
    /* pool: the questions; again: those asked a second time afterwards;
     * choicePool: where the wrong choices come from; repeat: none | wrong | all */
    constructor({ pool, again = [], choicePool = pool, repeat, random = Math.random }) {
        this.pool = [...pool];
        this.again = [...again];
        this.choicePool = [...choicePool];
        this.missed = new Set();        /* answered wrong at least once */
        this.repeat = repeat;
        this.random = random;
        this.position = 0;
        this.right = 0;
        this.wrong = 0;
        this.#deal();
    }

    #deal() {
        const first = shuffle(this.pool, this.random);
        const second = shuffle(this.again, this.random);
        /* never the same question twice in a row */
        if (second.length > 1 && second[0] === first.at(-1)) second.push(second.shift());
        this.questions = [...first, ...second];
        this.solved = this.questions.map(() => false);
    }

    get total() { return this.questions.length; }
    get answered() { return this.right + this.wrong; }
    get current() { return this.questions[this.position]; }

    /* how many questions of this round are behind us */
    get done() {
        return this.repeat === 'wrong'
            ? this.solved.filter(Boolean).length
            : this.position;
    }

    #record(correct) {
        if (correct) {
            this.right++;
            this.solved[this.position] = true;
        } else {
            this.wrong++;
            this.missed.add(this.current);
        }
        return correct;
    }

    answerText(text) {
        return this.#record(readings(this.current).includes(normalizeAnswer(text)));
    }

    answerChoice(number) {
        return this.#record(number === this.current);
    }

    /* Moves to the next question. Returns false when the test is over. */
    advance() {
        if (this.repeat === 'wrong') {
            for (let step = 1; step <= this.total; step++) {
                const next = (this.position + step) % this.total;
                if (!this.solved[next]) {
                    this.position = next;
                    return true;
                }
            }
            return false;
        }

        if (this.position + 1 < this.total) {
            this.position++;
            return true;
        }
        if (this.repeat === 'all') {
            this.position = 0;
            this.#deal();
            return true;
        }
        return false;
    }

    /* Reverse mode: up to MAX_CHOICES distinct kana, the right one included. */
    choices() {
        const others = this.choicePool.filter((number) =>
            number !== this.current && !isRival(number, this.current));
        const picked = shuffle(others, this.random).slice(0, MAX_CHOICES - 1);
        return shuffle([this.current, ...picked], this.random);
    }
}
