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

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { TEXTS } from '../js/i18n.js';
import { KANA, KANA_SETS, KANA_TABLES } from '../js/kana.js';
import { KATAKANA_OFFSET, MAX_CHOICES, Quiz, normalizeAnswer, questionPool, readings } from '../js/quiz.js';
import { sanitize } from '../js/settings.js';
import { dailyDone, dailyPlan } from '../js/daily.js';
import { addAnswer, dayNumber, kanaLevel, knownKana, loadStats, recentScore, sanitizeStats, weakKana } from '../js/stats.js';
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
    /* the web version also accepts "o" for を, as it is pronounced */
    const expected = [...table.matchAll(/"([^"]*)"/g)].map((m) => (m[1] === 'wo' ? 'wo,o' : m[1]));
    assert.deepEqual(KANA.flat(), expected);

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

test('no wrong choice is as good as the answer', () => {
    const kana = (sign) => KANA.findIndex((entry) => entry.includes(sign));
    const all = questionPool(KANA_SETS[0].kanas, 'mixed');
    const katakana = (sign) => kana(sign) + KATAKANA_OFFSET;
    for (const [one, other] of [['じ', 'ぢ'], ['ず', 'づ'], ['お', 'を']].flatMap(([a, b]) =>
        [[kana(a), kana(b)], [katakana(a), katakana(b)]]).concat([[kana('へ'), katakana('へ')]])) {
        for (const [asked, rival] of [[one, other], [other, one]]) {
            /* few enough that every allowed choice is shown */
            const choicePool = [asked, rival, kana('か'), kana('き')];
            const choices = new Quiz({ pool: [asked], choicePool, repeat: 'none' }).choices();
            assert.deepEqual(sorted(choices), sorted([asked, kana('か'), kana('き')]));
        }
    }
    assert.equal(new Quiz({ pool: [kana('じ')], choicePool: all, repeat: 'none' }).choices().length, MAX_CHOICES);
});

test('を can be typed as wo or o', () => {
    const wo = KANA.findIndex(([, hiragana]) => hiragana === 'を');
    for (const text of ['wo', 'o']) assert.equal(quizOf({ kanas: [wo] }).answerText(text), true, text);
});

test('every kana has a sound of its own, except ず and づ', () => {
    const clips = new Map();
    KANA.forEach(([, hiragana], i) => {
        const clip = readFileSync(new URL(`../assets/kana/${String(i).padStart(3, '0')}.mp3`, import.meta.url), 'base64');
        clips.set(clip, (clips.get(clip) ?? '') + hiragana);
    });
    assert.deepEqual([...clips.values()].filter((signs) => signs === 'ずづ' || !KANA.some(([, hiragana]) => hiragana === signs)), ['ずづ']);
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

test('a second round never repeats the question just asked', () => {
    for (let i = 0; i < 50; i++) {
        const quiz = quizOf({ again: [0, 1, 2] });
        assert.equal(quiz.total, 6);
        assert.notEqual(quiz.questions[2], quiz.questions[3]);
    }
});

test('a kana is known after three right answers, not after one', () => {
    const stats = sanitizeStats(null);
    const levels = [true, true, true, false].map((correct) => {
        addAnswer(stats, 0, correct);
        return kanaLevel(stats, 0);
    });
    assert.deepEqual([kanaLevel(stats, 1), ...levels], ['unasked', 'learning', 'learning', 'known', 'weak']);
});

test('daily practice: starts with five new kana, asked twice', () => {
    const plan = dailyPlan(sanitizeStats(null), 'katakana');
    assert.deepEqual(plan.fresh, [0, 1, 2, 3, 4].map((kana) => kana + KATAKANA_OFFSET));
    assert.deepEqual([plan.pool, plan.again], [plan.fresh, plan.fresh]);
    assert.ok(plan.choicePool.length >= MAX_CHOICES);
});

test('daily practice: weak first, then the most overdue', () => {
    const stats = sanitizeStats(null);
    for (let kana = 0; kana < 104; kana++) addAnswer(stats, kana, true, 100);       /* due after 1 day */
    addAnswer(stats, 7, false, 110);
    for (let i = 0; i < 4; i++) addAnswer(stats, 8, true, 100);                     /* due after 14 days */
    for (let kana = 20; kana < 38; kana++) addAnswer(stats, kana, true, 80);        /* due after 2 days, 30 ago */
    const { pool, fresh } = dailyPlan(stats, 'hiragana', 110);
    assert.equal(fresh.length, 0);
    assert.equal(pool.length, 20);
    assert.equal(pool[0], 7);
    assert.ok(!pool.includes(8));
    for (let kana = 20; kana < 38; kana++) assert.ok(pool.includes(kana), `kana ${kana}`);
});

test('daily practice: no new kana while many are weak', () => {
    const stats = sanitizeStats(null);
    for (let kana = 0; kana < 10; kana++) addAnswer(stats, kana, false);
    const { pool, fresh } = dailyPlan(stats, 'hiragana');
    assert.deepEqual([pool.length, fresh.length], [10, 0]);
});

test('someone who practises every day learns all kana', () => {
    for (const kanaMode of ['hiragana', 'mixed']) {
        const stats = sanitizeStats(null);
        const all = questionPool(KANA_SETS[0].kanas, kanaMode);
        let day = 100;
        for (; all.some((number) => kanaLevel(stats, number) !== 'known') && day < 300; day++) {
            const plan = dailyPlan(stats, kanaMode, day);
            const asked = [...plan.pool, ...plan.again];
            assert.ok(asked.length <= 20);
            asked.forEach((number) => addAnswer(stats, number, true, day));
        }
        assert.ok(day - 100 < all.length / 5 + 15, `${kanaMode}: ${day - 100} days`);
    }
});

test('daily practice is done until midnight, for each kind of kana', () => {
    const date = new Date(2026, 11, 16, 23, 59);
    const stats = { kana: {}, tests: [{ date: date.getTime(), set: 'daily', kanaMode: 'hiragana' }] };
    assert.ok(dailyDone(stats, 'hiragana', dayNumber(new Date(2026, 11, 16, 0, 0))));
    assert.ok(!dailyDone(stats, 'katakana', dayNumber(date)));
    assert.ok(!dailyDone(stats, 'hiragana', dayNumber(new Date(2026, 11, 17, 0, 0))));
});

test('statistics and options stored under the old name are still read', () => {
    const stored = { 'kanatest.stats': JSON.stringify({ kana: { 5: [3, 2, '110', 20000] }, tests: [] }) };
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => stored[key] ?? null } });
    try {
        assert.deepEqual(loadStats().kana[5], [3, 2, '110', 20000]);
    } finally {
        if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
    }
    assert.match(readFileSync(new URL('../js/settings.js', import.meta.url), 'utf8'), /'kanatest\.settings'/);
});

test('the old name appears only in the credits', () => {
    const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const page = read('index.html').replace(/<!--[\s\S]*?-->/g, '')
        .replace(/.*data-i18n="creditOriginal".*/, '')
        .replaceAll('github.com/ilhamsetiawan/kanatest-web', '');
    assert.doesNotMatch(page, /kanatest/i);
    assert.doesNotMatch(read('manifest.webmanifest'), /kanatest/i);
    for (const texts of Object.values(TEXTS)) {
        for (const [key, text] of Object.entries(texts)) {
            if (key !== 'aboutText') assert.doesNotMatch(String(text), /kanatest/i, key);
        }
    }
});

test('damaged statistics are dropped, good ones kept', () => {
    const good = { date: 1, set: '0', kanaMode: 'mixed', testMode: 'normal', total: 5, right: 4, seconds: 9 };
    const stats = sanitizeStats({
        kana: { 5: [3, 2, '110'], 1005: [1, 1, '1'], 104: [1, 1, '1'], 2000: [1, 1, '1'], x: [1, 1, '1'], 6: [1, 2, '1'], 7: 'no', 8: [1, 1, '<b>'] },
        tests: [good, null, { ...good, total: 0 }, { ...good, right: 9 }, { ...good, kanaMode: undefined }, 'x'],
    });
    assert.deepEqual(Object.keys(stats.kana), ['5', '1005']);
    assert.deepEqual(stats.kana[5], [3, 2, '110', 0]);      /* stored before 0.4.0 */
    assert.deepEqual(stats.tests, [good]);
    for (const junk of [null, 1, 'x', [], { kana: 1, tests: 1 }]) {
        assert.deepEqual(sanitizeStats(junk), { kana: {}, tests: [] });
    }
});
