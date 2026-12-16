/*
 * Kanatest Web - unofficial web port of Kanatest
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

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { TEXTS } from '../js/i18n.js';
import { KANA, KANA_SETS, KANA_TABLES } from '../js/kana.js';
import { KATAKANA_OFFSET, MAX_CHOICES, Quiz, normalizeAnswer, questionPool, readings } from '../js/quiz.js';
import { sanitize } from '../js/settings.js';
import { addAnswer, knownKana, recentScore, sanitizeStats, weakKana } from '../js/stats.js';
import { generate } from '../tools/update-sw.js';

const sorted = (list) => [...list].sort((a, b) => a - b);
const quizOf = ({ kanas = [0, 1, 2], kanaMode = 'hiragana', ...options } = {}) =>
    new Quiz({ pool: questionPool(kanas, kanaMode), repeat: 'none', ...options });
const answerRight = (quiz) => quiz.answerText(readings(quiz.current)[0]);

/* Only where the desktop sources are next to this folder. */
const source = new URL('../../kanatest/src/test.c', import.meta.url);

test('kana table and sets match the desktop program', { skip: !existsSync(source) }, () => {
    const c = readFileSync(source, 'utf8');
    const table = c.split('gchar *kana_signs[] = {')[1].split('};')[0].replace(/\/\*[\s\S]*?\*\//g, '');
    assert.deepEqual(KANA.flat(), [...table.matchAll(/"([^"]*)"/g)].map((m) => m[1]));

    for (let i = 1; i < KANA_SETS.length; i++) {
        const set = c.split(`kana_signs_set_${i}_idx[] = {`)[1].split('};')[0].replace(/\/\*[\s\S]*?\*\//g, '');
        assert.deepEqual(KANA_SETS[i].kanas, set.match(/\d+/g).map(Number), KANA_SETS[i].name);
    }
});

test('there are 104 kana, 14 sets and a clip for every kana', () => {
    assert.equal(KANA.length, 104);
    assert.equal(KANA_SETS.length, 14);
    assert.equal(KANA_SETS[0].kanas.length, 104);
    KANA.forEach((_, i) => {
        const clip = new URL(`../assets/kana/${String(i).padStart(3, '0')}.mp3`, import.meta.url);
        assert.ok(existsSync(clip), clip.href);
    });
});

test('every question is asked, in all kana modes', () => {
    const { kanas } = KANA_SETS[1];
    const katakana = kanas.map((k) => k + KATAKANA_OFFSET);
    for (const [kanaMode, expected] of [['hiragana', kanas], ['katakana', katakana], ['mixed', [...kanas, ...katakana]]]) {
        const quiz = quizOf({ kanas, kanaMode });
        const asked = [];
        do asked.push(quiz.current); while (quiz.advance());
        assert.deepEqual(sorted(asked), sorted(expected));
    }
});

test('repeat none: ends after one round, even with mistakes', () => {
    const quiz = quizOf();
    quiz.answerText('x');
    assert.equal(quiz.advance(), true);
    answerRight(quiz);
    assert.equal(quiz.advance(), true);
    answerRight(quiz);
    assert.equal(quiz.advance(), false);
    assert.deepEqual([quiz.right, quiz.wrong, quiz.answered], [2, 1, 3]);
});

test('repeat wrong: comes back to mistakes until all are correct', () => {
    const quiz = quizOf({ repeat: 'wrong' });
    const missed = quiz.current;
    quiz.answerText('x');
    quiz.advance();
    answerRight(quiz);
    quiz.advance();
    answerRight(quiz);
    assert.equal(quiz.advance(), true);
    assert.equal(quiz.current, missed);
    quiz.answerText('x');
    assert.equal(quiz.advance(), true);
    assert.equal(quiz.current, missed);
    answerRight(quiz);
    assert.equal(quiz.advance(), false);
    assert.equal(quiz.done, 3);
});

test('repeat all: never ends', () => {
    const quiz = quizOf({ repeat: 'all' });
    for (let i = 0; i < 10; i++) {
        answerRight(quiz);
        assert.equal(quiz.advance(), true);
    }
    assert.equal(quiz.right, 10);
});

test('all readings count; capitals, spaces and full-width letters do not matter', () => {
    const di = KANA.findIndex(([romaji]) => romaji === 'di,ji');
    for (const text of ['di', 'ji', 'Ji ', ' DI', 'ｊｉ']) {
        assert.equal(quizOf({ kanas: [di] }).answerText(text), true, text);
    }
    for (const text of ['di,ji', 'zi', 'j']) {
        assert.equal(quizOf({ kanas: [di] }).answerText(text), false, text);
    }
    assert.equal(normalizeAnswer('  '), '');
});

test('choices are distinct and always include the answer', () => {
    for (const { kanas } of KANA_SETS) {
        for (const kanaMode of ['hiragana', 'katakana', 'mixed']) {
            const quiz = quizOf({ kanas, kanaMode });
            do {
                const choices = quiz.choices();
                assert.equal(choices.length, Math.min(MAX_CHOICES, quiz.total));
                assert.equal(new Set(choices).size, choices.length);
                assert.ok(choices.includes(quiz.current));
            } while (quiz.advance());
        }
    }
});

test('both languages have the same texts, and the page uses no others', () => {
    assert.deepEqual(Object.keys(TEXTS.en), Object.keys(TEXTS.id));
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) {
        assert.ok(key in TEXTS.en, key);
    }
});

test('sw.js is up to date (if not: npm run build)', () => {
    const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    assert.equal(worker, generate(worker));
});

test('damaged stored options fall back to the defaults', () => {
    assert.deepEqual(sanitize(null), sanitize({ kanaSet: '99', voice: 5, junk: 1 }));
    assert.equal(sanitize({ voice: 'off' }).voice, 'off');
});

test('the tables show every kana once', () => {
    const shown = KANA_TABLES.flatMap(({ kanas }) => kanas).filter((kana) => kana !== null);
    assert.deepEqual(shown, KANA_SETS[0].kanas);
});

test('missed questions are remembered once', () => {
    const quiz = quizOf({ repeat: 'wrong' });
    const first = quiz.current;
    quiz.answerText('x');
    quiz.answerText('x');
    quiz.advance();
    answerRight(quiz);
    assert.deepEqual([...quiz.missed], [first]);
});

test('wrong choices can come from a larger pool', () => {
    const choices = quizOf({ kanas: [3], choicePool: KANA_SETS[1].kanas }).choices();
    assert.equal(choices.length, MAX_CHOICES);
    assert.ok(choices.includes(3));
});

test('weak kana: worst first, by kind, forgotten after enough right answers', () => {
    const stats = sanitizeStats(null);
    const answers = (number, text) => [...text].forEach((a) => addAnswer(stats, number, a === '1'));
    answers(0, '1111');
    answers(1, '10');
    answers(2, '0');
    answers(KATAKANA_OFFSET, '0');
    assert.deepEqual(weakKana(stats, 'hiragana'), [2, 1]);
    assert.deepEqual(weakKana(stats, 'katakana'), [KATAKANA_OFFSET]);
    assert.equal(weakKana(stats, 'mixed').length, 3);
    assert.equal(knownKana(stats, 'hiragana').length, 3);

    answers(2, '111');
    assert.ok(weakKana(stats, 'hiragana').includes(2));
    answers(2, '1');
    assert.ok(!weakKana(stats, 'hiragana').includes(2));

    answers(1, '0000000000' + '1111111111');
    assert.equal(recentScore(stats, 1), 1);
    assert.deepEqual(stats.kana[1].slice(0, 2), [22, 11]);
    assert.equal(recentScore(stats, 50), null);
});

test('damaged statistics are dropped, good ones kept', () => {
    const good = { date: 1, set: '0', kanaMode: 'mixed', testMode: 'normal', total: 5, right: 4, seconds: 9 };
    const stats = sanitizeStats({
        kana: { 5: [3, 2, '110'], 1005: [1, 1, '1'], 104: [1, 1, '1'], 2000: [1, 1, '1'], x: [1, 1, '1'], 6: [1, 2, '1'], 7: 'no', 8: [1, 1, '<b>'] },
        tests: [good, null, { ...good, total: 0 }, { ...good, right: 9 }, { ...good, kanaMode: undefined }, 'x'],
    });
    assert.deepEqual(Object.keys(stats.kana), ['5', '1005']);
    assert.deepEqual(stats.tests, [good]);
    for (const junk of [null, 1, 'x', [], { kana: 1, tests: 1 }]) {
        assert.deepEqual(sanitizeStats(junk), { kana: {}, tests: [] });
    }
});
