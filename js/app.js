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

/* User interface and test flow. Ported from src/gui.c. */

import { KANA_SETS, KANA_TABLES } from './kana.js';
import {
    KATAKANA_OFFSET, MAX_CHOICES, Quiz, isKatakana, kanaIndex, kanaSign, normalizeAnswer, questionPool, readings,
} from './quiz.js';
import { playEffect, playKana, preload, stopKana, unlockAudio } from './audio.js';
import { setSetting, settings } from './settings.js';
import {
    LEVELS, kanaLevel, knownKana, loadStats, recentScore, recordAnswer, recordTest, resetStats, weakKana,
} from './stats.js';
import { dailyDone, dailyPlan } from './daily.js';
import { setLanguage, t } from './i18n.js';

const $ = (id) => document.getElementById(id);

/* after a wrong answer: let the buzzer (audible for ~0.72 s) finish first */
const WRONG_VOICE_DELAY = 1050;
/* time the answer stays visible once pronunciation starts */
const VOICE_HOLD = 900;
/* after a correct answer, with pronunciation */
const CONFIRM_VOICE_DELAY = 200;
const CONFIRM_TIME = 900;
/* practising weak kana should not take forever */
const MAX_WEAK = 20;

let quiz = null;                /* null = no test running */
let plan = null;                /* what the current or last test asks */
let lastMissed = new Set();     /* wrong answers of the last test */
let waiting = null;             /* null | 'confirm' | 'timeout' | 'key' */
let waitTimer = 0;
let voiceTimer = 0;
let lastKana = -1;

/*--------------------------------------------------------------------*/
/* drilling time; does not count while the page is in the background */

const clock = {
    elapsed: 0, since: 0, interval: 0,
    get ms() { return this.elapsed + (this.since ? performance.now() - this.since : 0); },
    start() {
        this.elapsed = 0;
        this.resume();
        this.interval = setInterval(showTime, 250);
        showTime();
    },
    pause() { this.elapsed = this.ms; this.since = 0; },
    resume() { if (!this.since) this.since = performance.now(); },
    stop() { this.pause(); clearInterval(this.interval); },
};

const minSec = () => {
    const seconds = Math.floor(clock.ms / 1000);
    return [Math.floor(seconds / 60), seconds % 60];
};

const duration = (seconds) => (seconds < 60
    ? t('sec', seconds)
    : t('minSec', Math.floor(seconds / 60), seconds % 60));

function showTime() {
    $('timer').textContent = minSec().map((n) => String(n).padStart(2, '0')).join(':');
}

document.addEventListener('visibilitychange', () => {
    if (!quiz) {
        if (!document.hidden) showPractice();       /* it may be another day now */
        return;
    }
    if (document.hidden) clock.pause(); else clock.resume();
});

/*--------------------------------------------------------------------*/
/* drawing */

function translatePage() {
    document.documentElement.lang = setLanguage(settings.lang);
    for (const element of document.querySelectorAll('[data-i18n]')) {
        element.textContent = t(element.dataset.i18n);
    }
    for (const element of document.querySelectorAll('[data-i18n-label]')) {
        element.setAttribute('aria-label', t(element.dataset.i18nLabel));
        if (element.tagName === 'BUTTON') element.title = t(element.dataset.i18nLabel);
    }
    const sets = document.querySelector('[name=kanaSet]');
    sets.replaceChildren(...KANA_SETS.map(({ name }, i) => new Option(t(name), i)));
    sets.value = settings.kanaSet;
    showPractice();
}

function showSign(text, isKana) {
    $('sign').textContent = text;
    $('sign').lang = isKana ? 'ja' : 'en';
    $('sign').classList.toggle('long', text.length > 1);
}

/* state: '' | 'right' | 'wrong' */
function showFeedback(state, text = '') {
    $('quiz').dataset.state = state;
    $('feedback').textContent = text;
}

function showQuestion() {
    const number = quiz.current;

    showFeedback('');
    $('progress').max = quiz.total;
    $('progress').value = quiz.done;
    $('count').textContent = `${Math.min(quiz.done + 1, quiz.total)}/${quiz.total}`;

    if (settings.testMode === 'normal') {
        showSign(kanaSign(number), true);
        $('reading').textContent = '';
        $('answer').focus({ preventScroll: true });
    } else {
        showSign(readings(number).join(', '), false);
        $('reading').textContent = t(isKatakana(number) ? 'katakana' : 'hiragana');
        /* keyboard users stay at the same place among the choices */
        const focused = [...$('choices').children].indexOf(document.activeElement);
        $('choices').replaceChildren(...quiz.choices().map((choice) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.lang = 'ja';
            button.textContent = kanaSign(choice);
            button.dataset.number = choice;
            return button;
        }));
        $('choices').children[focused]?.focus({ preventScroll: true });
    }
}

function showAnswer(number) {
    showSign(kanaSign(number), true);
    $('reading').textContent = readings(number).join(', ');
}

/*--------------------------------------------------------------------*/
/* test flow */

/* A plan: { pool, choicePool, set }, optionally { again, repeat }, see Quiz;
 * set names it in the history. */

const setPlan = () => {
    const pool = questionPool(KANA_SETS[settings.kanaSet].kanas, settings.kanaMode);
    return { pool, choicePool: pool, set: settings.kanaSet };
};

function weakPlan() {
    const stats = loadStats();
    const known = knownKana(stats, settings.kanaMode);
    return {
        pool: weakKana(stats, settings.kanaMode).slice(0, MAX_WEAK),
        choicePool: known.length >= MAX_CHOICES ? known : questionPool(KANA_SETS[0].kanas, settings.kanaMode),
        set: 'weak',
    };
}

/* New kana are shown before they are asked. */
function startDaily() {
    const daily = dailyPlan(loadStats(), settings.kanaMode);
    if (daily.fresh.length === 0) return startTest(daily);
    $('new-list').replaceChildren(...daily.fresh.map((number) => kanaButton(number, readings(number).join(', '))));
    openDialog('new-dialog');
    plan = daily;
}

function startTest(newPlan) {
    if (newPlan.pool.length === 0) return;
    plan = newPlan;

    unlockAudio();
    preload(plan.pool.map(kanaIndex));

    quiz = new Quiz({ repeat: settings.repeat, ...plan });
    lastKana = -1;
    $('replay').disabled = true;
    $('answer').value = '';

    $('home').hidden = true;
    $('quiz').hidden = false;
    $('quiz').dataset.mode = settings.testMode;
    if (!history.state?.test) history.pushState({ test: true }, '');
    $('answer-form').hidden = settings.testMode !== 'normal';
    $('choices').hidden = settings.testMode === 'normal';

    clock.start();
    showQuestion();     /* focuses the input inside the tap, so phones open the keyboard */
}

/* back to the first screen, optionally with the summary */
function endTest(withSummary) {
    const { answered, right, wrong, missed } = quiz;

    cancelWait();
    clearTimeout(voiceTimer);
    clock.stop();
    quiz = null;
    if (history.state?.test) history.back();
    $('answer').blur();
    $('quiz').hidden = true;
    $('home').hidden = false;
    if ($('stop-dialog').open) $('stop-dialog').close('no');

    if (!withSummary || answered === 0) {
        showPractice();
        stopKana();
        return;
    }

    const [minutes, seconds] = minSec();
    $('result-ratio').textContent = percent(right / answered);
    $('result-total').textContent = answered;
    $('result-right').textContent = right;
    $('result-wrong').textContent = wrong;
    $('result-time').textContent = duration(minutes * 60 + seconds);
    lastMissed = missed;
    $('result-missed').hidden = $('result-retry').hidden = missed.size === 0;
    $('missed-list').replaceChildren(...[...missed].map((number) => kanaButton(number, readings(number).join(', '))));
    recordTest({
        date: Date.now(),
        set: plan.set,
        kanaMode: settings.kanaMode,
        testMode: settings.testMode,
        total: answered,
        right,
        seconds: minutes * 60 + seconds,
    });
    showPractice();
    openDialog('result-dialog');
}

function nextQuestion() {
    if (quiz.advance()) showQuestion(); else endTest(true);
}

function scheduleVoice(number, delay) {
    clearTimeout(voiceTimer);
    lastKana = kanaIndex(number);
    $('replay').disabled = false;
    if (settings.voice !== 'off') {
        voiceTimer = setTimeout(playKana, delay, lastKana);
    }
}

function cancelWait() {
    clearTimeout(waitTimer);
    waiting = null;
}

function finishWait() {
    cancelWait();
    nextQuestion();
}

function afterAnswer(correct, number, given) {
    const soundOn = settings.sound === 'on';

    clearTimeout(voiceTimer);
    stopKana();

    if (correct) {
        const confirm = settings.voice === 'always';

        if (soundOn) playEffect(confirm ? 'correct_short' : 'correct');
        if (!confirm) return nextQuestion();

        showAnswer(number);
        showFeedback('right', t('correct'));
        scheduleVoice(number, soundOn ? CONFIRM_VOICE_DELAY : 0);
        waiting = 'confirm';
        waitTimer = setTimeout(finishWait, CONFIRM_TIME);
        return;
    }

    if (soundOn) playEffect('wrong');
    if (settings.timeout === '0') return nextQuestion();

    const voiceDelay = soundOn ? WRONG_VOICE_DELAY : 0;

    showAnswer(number);
    showFeedback('wrong', t('yourAnswer', given));
    scheduleVoice(number, voiceDelay);

    if (settings.timeout === 'key') {
        $('feedback').textContent += ` · ${t('continueHint')}`;
        waiting = 'key';
        return;
    }
    waiting = 'timeout';
    waitTimer = setTimeout(finishWait, Math.max(
        settings.timeout * 1000,
        settings.voice === 'off' ? 0 : voiceDelay + VOICE_HOLD,
    ));
}

function submitText() {
    const given = normalizeAnswer($('answer').value);
    if (!given) return;

    const number = quiz.current;
    const correct = quiz.answerText(given);
    recordAnswer(number, correct);
    $('answer').value = '';
    afterAnswer(correct, number, given);
}

function submitChoice(button) {
    const number = quiz.current;
    const chosen = Number(button.dataset.number);
    const correct = quiz.answerChoice(chosen);
    recordAnswer(number, correct);

    for (const other of $('choices').children) {
        if (Number(other.dataset.number) === number) other.classList.add('right');
        other.setAttribute('aria-disabled', 'true');
    }
    if (!correct) button.classList.add('wrong');
    afterAnswer(correct, number, kanaSign(chosen));
}

/* A key or tap while an answer is shown. Returns true if it moved on. */
function skipWait() {
    if (waiting !== 'confirm' && waiting !== 'key') return false;
    clearTimeout(voiceTimer);
    stopKana();
    finishWait();
    return true;
}

function replay() {
    if (lastKana >= 0) {
        clearTimeout(voiceTimer);
        playKana(lastKana);
    }
}

/*--------------------------------------------------------------------*/
/* input */

$('setup').addEventListener('submit', (event) => {
    event.preventDefault();
    startTest(setPlan());
});

$('start-daily').addEventListener('click', startDaily);
$('start-weak').addEventListener('click', () => startTest(weakPlan()));

$('answer-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!quiz) return;
    if (waiting) skipWait(); else submitText();
});

/* Phone keyboards often report no usable key codes, so typing during a
 * pause is handled here, on the text itself, and not in keydown. */
$('answer').addEventListener('input', (event) => {
    const input = event.target;

    if (!quiz) return;
    if (event.data === ' ') replay();
    if (/\s/.test(input.value)) input.value = input.value.replace(/\s+/g, '');

    if (waiting === 'confirm') {
        if (input.value) skipWait();    /* the typed letter belongs to the next question */
    } else if (waiting) {
        input.value = '';
        if (event.data !== ' ') skipWait();
    }
});

/* Taps outside the input must not close the phone's keyboard. */
$('quiz').addEventListener('mousedown', (event) => {
    if (event.target !== $('answer')) event.preventDefault();
});

/* Capture phase, so the tap that continues cannot also press a choice. */
$('quiz').addEventListener('click', (event) => {
    if (!waiting || event.target.closest('#stop, #replay')) return;
    /* a submit click synthesized by Enter is handled by the form itself */
    if (event.target.closest('#answer-form') && event.detail === 0) return;
    event.stopPropagation();
    event.preventDefault();
    skipWait();
}, true);

$('choices').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button && quiz && !waiting) submitChoice(button);
});

$('stop').addEventListener('click', () => openDialog('stop-dialog'));
$('replay').addEventListener('click', replay);

/* The back button (or gesture) during a test asks before stopping it. The
 * test has a history entry of its own for this, see startTest. */
if (history.state?.test) history.replaceState(null, '');    /* reloaded during a test */
window.addEventListener('popstate', () => {
    if (!quiz) return;
    history.pushState({ test: true }, '');
    if ($('stop-dialog').open) $('stop-dialog').close(); else openDialog('stop-dialog');
});

document.addEventListener('keydown', (event) => {
    const { key, target } = event;

    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    if (document.querySelector('dialog[open]')) return;

    if (!quiz) {
        if (key === 'Enter' && !target.closest('button, select, a')) {
            event.preventDefault();
            if (!event.repeat) startTest(setPlan());
        } else if (!target.closest('select')) {
            if (key === 'o') openDialog('options-dialog');
            if (key === 'a') openDialog('about-dialog');
            if (key === 's') openStats();
            if (key === 'c') openChart();
            if (key === 'd') startDaily();
        }
        return;
    }

    if (target.closest('#stop')) return;

    if (key === ' ') {
        event.preventDefault();
        if (!event.repeat) replay();
        return;
    }

    if (waiting) {
        if (['Shift', 'CapsLock', 'Tab', 'Unidentified', 'Process'].includes(key)) return;
        /* letters typed during a confirmation go on to the input handler */
        if (waiting === 'confirm' && target === $('answer') && !['Enter', 'Escape'].includes(key)) return;
        event.preventDefault();
        if (!event.repeat) skipWait();
        return;
    }

    if (key === 'Escape') {
        event.preventDefault();
        if ($('answer').value) $('answer').value = ''; else openDialog('stop-dialog');
    } else if (settings.testMode === 'reverse' && /^[1-6]$/.test(key)) {
        const button = $('choices').children[key - 1];
        if (button && !event.repeat) submitChoice(button);
    } else if (settings.testMode === 'normal' && key.length === 1 && target !== $('answer')) {
        $('answer').focus();            /* typing always lands in the answer */
    }
});

/*--------------------------------------------------------------------*/
/* kana in buttons and tables */

/* A kana with notes below it; pressing it plays its sound. */
function kanaButton(number, ...notes) {
    const button = document.createElement('button');
    const sign = document.createElement('b');

    button.type = 'button';
    button.dataset.number = number;
    sign.lang = 'ja';
    sign.textContent = kanaSign(number);
    button.append(sign, ...notes.map((note) => {
        const line = document.createElement('span');
        line.textContent = note;
        return line;
    }));
    return button;
}

function playPressed(event) {
    const button = event.target.closest('[data-number]');
    if (!button) return null;
    unlockAudio();
    playKana(kanaIndex(Number(button.dataset.number)));
    return Number(button.dataset.number);
}

/* All kana in their usual order; cell makes the button for a kana index. */
const kanaTables = (cell) => KANA_TABLES.map(({ name, columns, kanas }) => {
    const section = document.createElement('section');
    const title = document.createElement('h3');
    const table = document.createElement('div');

    title.textContent = t(name);
    table.className = 'kana-table';
    table.style.setProperty('--columns', columns);
    table.append(...kanas.map((kana) => (kana === null ? document.createElement('i') : cell(kana))));
    section.append(title, table);
    return section;
});

/*--------------------------------------------------------------------*/
/* kana chart */

function showChart() {
    const view = document.querySelector('[name=chartView]:checked').value;
    const stats = loadStats();
    const counts = Object.fromEntries(LEVELS.map((level) => [level, 0]));

    $('chart-detail').textContent = t('chartHint');
    $('chart-tables').replaceChildren(...kanaTables((kana) => {
        const button = kanaButton(view === 'katakana' ? kana + KATAKANA_OFFSET : kana, readings(kana).join(', '));
        if (view === 'both') button.firstChild.textContent += ` ${kanaSign(kana + KATAKANA_OFFSET)}`;
        /* for both together, the one that is known less counts */
        const numbers = questionPool([kana], view === 'both' ? 'mixed' : view);
        const level = LEVELS.find((name) => numbers.some((number) => kanaLevel(stats, number) === name));
        button.classList.add(level);
        button.title = t(level);
        counts[level]++;
        return button;
    }));
    $('chart-legend').hidden = Object.keys(stats.kana).length === 0;
    $('chart-legend').replaceChildren(...[...LEVELS].reverse().map((level) => {
        const item = document.createElement('li');
        item.className = level;
        item.textContent = `${t(level)}: ${counts[level]}`;
        return item;
    }));
}

function openChart() {
    const view = settings.kanaMode === 'mixed' ? 'both' : settings.kanaMode;
    document.querySelector(`[name=chartView][value=${view}]`).checked = true;
    showChart();
    openDialog('chart-dialog');
}

$('open-chart').addEventListener('click', openChart);
for (const radio of document.querySelectorAll('[name=chartView]')) radio.addEventListener('change', showChart);

$('chart-tables').addEventListener('click', (event) => {
    const number = playPressed(event);
    if (number === null) return;
    const kana = kanaIndex(number);
    $('chart-tables').querySelector('.pressed')?.classList.remove('pressed');
    event.target.closest('button').classList.add('pressed');
    $('chart-detail').textContent = `${kanaSign(kana)} ${kanaSign(kana + KATAKANA_OFFSET)} · ${readings(kana).join(', ')}`;
});

/*--------------------------------------------------------------------*/
/* statistics */

/* 100% only for a perfect result, not for 207 out of 208 */
const percent = (share) => `${share < 1 ? Math.min(99, Math.round(share * 100)) : 100}%`;

/* the practice buttons on the first screen */
function showPractice() {
    const stats = loadStats();
    const count = weakKana(stats, settings.kanaMode).length;
    const { pool, again } = dailyPlan(stats, settings.kanaMode);

    $('daily-detail').textContent = dailyDone(stats, settings.kanaMode) ? t('dailyDone')
        : t(again.length ? 'dailyNew' : 'dailyReview', pool.length + again.length, again.length);
    $('start-weak').hidden = count === 0;
    $('start-weak').textContent = t('practiceWeak', Math.min(count, MAX_WEAK));
}

function kanaCell(stats, number) {
    const score = recentScore(stats, number);
    const button = kanaButton(number, readings(number)[0], score === null ? '–' : percent(score));
    button.className = kanaLevel(stats, number);
    return button;
}

const PRACTICE_NAMES = { daily: 'daily', weak: 'setWeak', retry: 'setRetry' };
const testSetName = (set) => t(PRACTICE_NAMES[set] ?? KANA_SETS[set]?.name ?? '');

function testRow(test) {
    const row = document.createElement('li');
    const score = document.createElement('b');
    const title = document.createElement('span');
    const detail = document.createElement('small');
    const date = new Date(test.date).toLocaleString(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });

    score.textContent = percent(test.right / test.total);
    title.textContent = [testSetName(test.set), t(test.kanaMode), t(test.testMode)].join(' · ');
    detail.textContent = [date, `${test.right}/${test.total}`, duration(test.seconds)].join(' · ');
    row.append(score, title, detail);
    return row;
}

function showStats() {
    const view = document.querySelector('[name=statsView]:checked').value;
    const stats = loadStats();
    const isEmpty = Object.keys(stats.kana).length === 0;

    $('stats-detail').textContent = '';
    $('stats-empty').hidden = !isEmpty;
    $('stats-reset').hidden = isEmpty;
    $('stats-kana').hidden = isEmpty || view === 'tests';
    $('stats-tests').hidden = isEmpty || view !== 'tests';

    if (view === 'tests') {
        $('tests-none').hidden = stats.tests.length > 0;
        $('tests-list').replaceChildren(...stats.tests.map(testRow));
        return;
    }

    const offset = view === 'katakana' ? KATAKANA_OFFSET : 0;
    $('stats-tables').replaceChildren(...kanaTables((kana) => kanaCell(stats, kana + offset)));
}

function openStats() {
    const view = settings.kanaMode === 'katakana' ? 'katakana' : 'hiragana';
    document.querySelector(`[name=statsView][value=${view}]`).checked = true;
    showStats();
    openDialog('stats-dialog');
}

$('open-stats').addEventListener('click', openStats);
for (const radio of document.querySelectorAll('[name=statsView]')) radio.addEventListener('change', showStats);

for (const id of ['missed-list', 'new-list']) $(id).addEventListener('click', playPressed);
$('stats-tables').addEventListener('click', (event) => {
    const number = playPressed(event);
    if (number === null) return;
    const [asked, right] = loadStats().kana[number] ?? [0, 0];
    $('stats-detail').textContent = `${kanaSign(number)} ${readings(number).join(', ')}: ${
        asked ? t('detail', right, asked) : t('neverAsked')}`;
});

$('stats-reset').addEventListener('click', () => openDialog('reset-dialog'));
$('reset-dialog').addEventListener('submit', (event) => {
    if (event.submitter?.value !== 'yes') return;
    resetStats();
    showStats();
    showPractice();
});

/*--------------------------------------------------------------------*/
/* dialogs and options */

function openDialog(id) {
    const dialog = $(id);
    if (dialog.open) return;
    dialog.returnValue = '';            /* Esc must not repeat the last choice */
    dialog.showModal();
}

$('open-options').addEventListener('click', () => openDialog('options-dialog'));
$('open-about').addEventListener('click', () => openDialog('about-dialog'));

/* These react to the buttons and not to "close", which arrives too late for
 * phones to accept it as the tap that opens the keyboard. */
$('stop-dialog').addEventListener('submit', (event) => {
    event.preventDefault();
    $('stop-dialog').close();
    if (!quiz) return;
    if (event.submitter?.value === 'yes') endTest(quiz.repeat === 'all');
    else if (settings.testMode === 'normal') $('answer').focus();
});

$('new-dialog').addEventListener('submit', (event) => {
    event.preventDefault();
    $('new-dialog').close();
    if (event.submitter?.value === 'start') startTest(plan);
});

$('result-dialog').addEventListener('submit', (event) => {
    event.preventDefault();
    $('result-dialog').close();
    if (event.submitter?.value === 'again') startTest(plan);
    if (event.submitter?.value === 'retry') startTest({ ...plan, pool: [...lastMissed], again: [], set: 'retry' });
});

for (const control of document.querySelectorAll('#setup [name], #options-dialog [name]')) {
    if (control.type === 'radio') control.checked = control.value === settings[control.name];
    else if (control.name !== 'kanaSet') control.value = settings[control.name];

    control.addEventListener('change', () => {
        setSetting(control.name, control.value);
        if (control.name === 'kanaMode') showPractice();
        if (control.name === 'lang') translatePage();
        if (control.name === 'theme') window.setTheme(control.value);
    });
}

/*--------------------------------------------------------------------*/
/* Keep the test inside the part of the screen the keyboard leaves free.
 * iOS does not resize the page for its keyboard, it only says so here. */

function fitViewport() {
    const { width, height, offsetTop, scale } = window.visualViewport;
    if (scale > 1.01) return;           /* pinch zoom, not a keyboard */
    $('quiz').style.height = `${height}px`;
    $('quiz').style.top = `${offsetTop}px`;
    /* a phone on its side with the keyboard open: kana beside the input */
    $('quiz').classList.toggle('flat', height < 260 && width > height * 1.5);
}

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitViewport);
    window.visualViewport.addEventListener('scroll', fitViewport);
    fitViewport();
}

/*--------------------------------------------------------------------*/
/* Offline use, see sw.js. Off on localhost, where it would hide edits;
 * open /?sw there to try it. */

async function registerWorker() {
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    if (!('serviceWorker' in navigator) || (local && !location.search.includes('sw'))) return;

    /* A new version has taken over: show it, but never interrupt anything. */
    let hadWorker = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadWorker && !quiz && !document.querySelector('dialog[open]')) location.reload();
        hadWorker = true;
    });

    try {
        const registration = await navigator.serviceWorker.register('sw.js');
        /* an installed program may stay open for days without a page load */
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) registration.update().catch(() => {});
        });
    } catch {
        /* works without, just not offline */
    }
}

translatePage();
registerWorker();
