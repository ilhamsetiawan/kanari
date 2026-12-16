/* Drives the page in headless Firefox: npm run test:browser
 *
 * No packages needed, only "firefox" and "python3" in the PATH. Talks
 * WebDriver BiDi over a WebSocket. Key presses do not activate buttons in
 * headless Firefox, so buttons are clicked. */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KANA } from '../js/kana.js';

const PAGE_PORT = 8731;
const BIDI_PORT = 9333;
const page = `http://127.0.0.1:${PAGE_PORT}/`;

const profile = mkdtempSync(join(tmpdir(), 'kanatest-'));
writeFileSync(join(profile, 'user.js'), 'user_pref("focusmanager.testmode", true);\n');

const server = spawn('python3', ['-m', 'http.server', PAGE_PORT, '--bind', '127.0.0.1'],
    { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'ignore' });
const firefox = spawn('firefox', ['--headless', '--no-remote', '--profile', profile,
    '--remote-debugging-port', BIDI_PORT, 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function until(check, ms = 5000) {
    for (const end = Date.now() + ms; Date.now() < end;) {
        if (await check()) return;
        await sleep(25);
    }
    throw new Error(`timed out: ${check}`);
}

/*--------------------------------------------------------------------*/

let socket;
let context;
let lastId = 0;
const pending = new Map();
const problems = [];

async function connect() {
    for (let attempt = 0; attempt < 60 && !socket; attempt++) {
        socket = await new Promise((resolve) => {
            const candidate = new WebSocket(`ws://127.0.0.1:${BIDI_PORT}/session`);
            candidate.onopen = () => resolve(candidate);
            candidate.onerror = () => resolve(null);
        });
        if (!socket) await sleep(500);
    }
    assert.ok(socket, 'Firefox did not start');
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.method === 'log.entryAdded') problems.push(message.params.text);
        const { resolve, reject } = pending.get(message.id) ?? {};
        if (message.type === 'error') reject?.(new Error(message.message)); else resolve?.(message.result);
    };
    await send('session.new', { capabilities: {} });
    await send('session.subscribe', { events: ['log.entryAdded'] });
    context = (await send('browsingContext.getTree', {})).contexts[0].context;
}

const send = (method, params) => new Promise((resolve, reject) => {
    pending.set(++lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params }));
});

/* Runs an expression in the page and returns its value. */
async function run(expression) {
    const { result, exceptionDetails } = await send('script.evaluate', {
        expression: `(async () => JSON.stringify(await (${expression})) ?? 'null')()`,
        target: { context },
        awaitPromise: true,
    });
    if (exceptionDetails) throw new Error(`${exceptionDetails.text} in ${expression}`);
    return JSON.parse(result.value);
}

async function resize(width, height) {
    await send('browsingContext.setViewport', { context, viewport: { width, height } });
    await sleep(150);
}

const open = () => send('browsingContext.navigate', { context, url: page, wait: 'complete' });

async function openWith(options) {
    await run(`localStorage.setItem('kanatest.settings', '${JSON.stringify(options)}')`);
    await open();
}

const KEYS = { Enter: '', Escape: '' };

const press = (keys) => send('input.performActions', { context, actions: [{
    type: 'key', id: 'keyboard',
    actions: (KEYS[keys] ? [KEYS[keys]] : [...keys]).flatMap((value) =>
        [{ type: 'keyDown', value }, { type: 'keyUp', value }]),
}] });

async function click(selector) {
    const [x, y] = await run(`(() => {
        const element = document.querySelector('${selector}');
        element.scrollIntoView({ block: 'nearest' });
        const box = element.getBoundingClientRect();
        return [box.x + box.width / 2, box.y + box.height / 2].map(Math.round);
    })()`);
    await send('input.performActions', { context, actions: [{
        type: 'pointer', id: 'mouse',
        actions: [{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }],
    }] });
}

const text = (id) => run(`document.getElementById('${id}').textContent`);
const visible = (id) => run(`document.getElementById('${id}').checkVisibility()`);
const focused = () => run('document.activeElement.id');
const state = () => run(`document.getElementById('quiz').dataset.state ?? ''`);
const readingOf = (sign) => KANA.find((kana) => kana.includes(sign))[0].split(',')[0];

async function answer(given) {
    await press(given ?? readingOf(await text('sign')));
    await press('Enter');
}

/* index of the right (or a wrong) choice */
const choice = async (right) => {
    const prompt = await text('sign');
    const column = (await text('reading')) === 'Katakana' ? 2 : 1;
    const kana = KANA.find(([romaji]) => romaji.split(',').join(', ') === prompt)[column];
    const signs = await run(`[...document.querySelectorAll('#choices button')].map((b) => b.textContent)`);
    return signs.findIndex((s) => (s === kana) === right);
};

/*--------------------------------------------------------------------*/

const QUIET = { lang: 'en', kanaSet: '2', sound: 'off', voice: 'off' };

const tests = {
    async 'typing: right answers, Enter only'() {
        await openWith({ lang: 'en', kanaSet: '2' });
        await press('Enter');
        assert.equal(await focused(), 'answer');
        for (let i = 1; i <= 5; i++) {
            assert.equal(await text('count'), `${i}/5`);
            await answer();
            assert.equal(await state(), 'right');
            if (i === 2) {              /* typing on skips the pause and keeps the letter */
                await press('z');
                assert.equal(await run(`document.getElementById('answer').value`), 'z');
                await press('Escape');
            } else {
                await until(async () => (await state()) === '' || !(await visible('quiz')));
            }
        }
        assert.equal(await text('result-ratio'), '100%');
        await click('#result-dialog [value=close]');
        assert.ok(await visible('home'));
    },

    async 'typing: a wrong answer is shown long enough, input waits'() {
        await openWith({ lang: 'en', kanaSet: '2' });
        await press('Enter');
        await answer('xx');
        const start = Date.now();
        await press('q');
        assert.equal(await run(`document.getElementById('answer').value`), '');
        assert.equal(await state(), 'wrong');
        await until(async () => (await state()) === '');
        assert.ok(Date.now() - start > 1700);
        assert.equal(await focused(), 'answer');
    },

    async 'picking: clicks, and the continuing click never answers'() {
        await openWith({ lang: 'en', kanaSet: '13', kanaMode: 'mixed', testMode: 'reverse' });
        await press('Enter');
        for (let i = 1; i <= 3; i++) {
            const button = `#choices button:nth-child(${await choice(true) + 1})`;
            await click(button);
            assert.equal(await state(), 'right');
            await click(button);
            assert.equal(await state(), '');
            assert.equal(await text('count'), `${i + 1}/66`);
        }
    },

    async 'picking: number keys, focus stays among the choices'() {
        await openWith({ ...QUIET, testMode: 'reverse', timeout: '0' });
        await press('Enter');
        await press(String(await choice(true) + 1));
        assert.equal(await text('count'), '2/5');
        await press('6');               /* there are only five choices */
        assert.equal(await text('count'), '2/5');
        await run(`document.querySelector('#choices button:nth-child(3)').focus()`);
        await press(String(await choice(false) + 1));
        assert.equal(await text('count'), '3/5');
        assert.equal(await run(`[...document.querySelector('#choices').children].indexOf(document.activeElement)`), 2);
    },

    async 'picking: question and choices are close together on a phone'() {
        await openWith({ ...QUIET, testMode: 'reverse' });
        for (const [width, height] of [[360, 640], [390, 844], [430, 932]]) {
            await resize(width, height);
            if (await visible('home')) await press('Enter');
            const gap = await run(`document.getElementById('choices').getBoundingClientRect().top
                - document.getElementById('reading').getBoundingClientRect().bottom`);
            assert.ok(gap >= 8 && gap < 72, `${width}x${height}: ${gap}px`);
        }
        await resize(360, 640);
    },

    async 'the back button asks before stopping a test'() {
        await openWith(QUIET);
        await press('Enter');
        await run('history.back()');
        await until(() => visible('stop-dialog'));
        assert.ok(await visible('quiz'));
        await run('history.back()');
        await until(async () => !(await visible('stop-dialog')));
        assert.ok(await visible('quiz'));
        await run('history.back()');
        await until(() => visible('stop-dialog'));
        await click('#stop-dialog [value=yes]');
        await until(() => run('history.state === null'));
        assert.ok(await visible('home'));
        assert.equal(await visible('result-dialog'), false);
    },

    async 'one mistake is never 100%'() {
        await openWith({ ...QUIET, kanaSet: '0', kanaMode: 'mixed', timeout: '0' });
        await press('Enter');
        await answer('xx');
        while (!(await visible('result-dialog'))) await answer();
        assert.equal(await text('result-total'), '208');
        assert.equal(await text('result-ratio'), '99%');
    },

    async 'statistics: missed list, repeat, practice, reset'() {
        await run('localStorage.clear()');
        await openWith({ ...QUIET, timeout: '0' });
        assert.equal(await visible('start-weak'), false);
        await press('Enter');
        for (let i = 0; i < 5; i++) await answer('あい'.includes(await text('sign')) ? 'xx' : undefined);
        assert.equal(await run(`document.querySelectorAll('#missed-list button').length`), 2);
        await click('#result-retry');
        assert.equal(await text('count'), '1/2');
        await answer();
        await answer();
        await click('#result-dialog [value=close]');
        assert.equal(await text('start-weak'), 'Practise weak kana (2)');
        await click('#start-weak');
        assert.equal(await text('count'), '1/2');
        await press('Escape');
        await click('#stop-dialog [value=yes]');

        await press('s');
        assert.equal(await run(`document.querySelectorAll('#stats-tables .weak').length`), 2);
        await click('#stats-reset');
        await click('#reset-dialog [value=yes]');
        assert.ok(await visible('stats-empty'));
        assert.equal(await visible('start-weak'), false);
    },

    async 'daily practice: new kana, done for today, chart levels'() {
        await run('localStorage.clear()');
        await openWith({ ...QUIET, timeout: '0', repeat: 'all' });
        assert.equal(await text('daily-detail'), '10 questions · 5 new kana');
        await click('#start-daily');
        assert.equal(await run(`document.querySelectorAll('#new-list button').length`), 5);
        await click('#new-dialog [value=cancel]');
        assert.ok(await visible('home'));
        await press('d');
        await click('#new-dialog [value=start]');
        assert.equal(await focused(), 'answer');
        await answer('xx');             /* comes back at the end, whatever the options say */
        for (let i = 0; i < 10; i++) {
            assert.ok(await visible('quiz'));
            await answer();
        }
        assert.equal(await text('result-total'), '11');
        await click('#result-dialog [value=close]');
        assert.equal(await text('daily-detail'), 'Done for today. Tap to practise more.');
        await press('c');
        assert.deepEqual(await run(`[...document.querySelectorAll('#chart-legend li')].map((li) => li.textContent)`),
            ['Known: 0', 'Learning: 4', 'Often wrong: 1', 'Not asked yet: 99']);
        await press('Escape');
    },

    async 'kana chart: all kana, sound, both scripts'() {
        await openWith({ lang: 'en', kanaMode: 'mixed' });
        await run(`(() => {
            window.played = [];
            const { start } = AudioBufferSourceNode.prototype;
            AudioBufferSourceNode.prototype.start = function () { played.push(this.buffer.duration); start.call(this); };
        })()`);
        await press('c');
        assert.ok(await visible('chart-dialog'));
        const signs = (view) => run(`(() => {
            document.querySelector('[name=chartView][value=${view}]').click();
            return [...document.querySelectorAll('#chart-tables button b')].map((b) => b.textContent);
        })()`);
        assert.deepEqual(await signs('hiragana'), KANA.map((kana) => kana[1]));
        assert.deepEqual(await signs('katakana'), KANA.map((kana) => kana[2]));
        assert.deepEqual(await signs('both'), KANA.map((kana) => `${kana[1]} ${kana[2]}`));
        await click('#chart-tables button');
        assert.equal(await text('chart-detail'), 'あ ア · a');
        await until(() => run('played.length === 1'));
    },

    async 'options survive a reload'() {
        await openWith({});
        for (const [name, value] of [['theme', 'dark'], ['lang', 'id'], ['voice', 'wrong']]) {
            await run(`(() => {
                const select = document.querySelector('[name=${name}]');
                select.value = '${value}';
                select.dispatchEvent(new Event('change', { bubbles: true }));
            })()`);
        }
        await open();
        assert.equal(await run('document.documentElement.dataset.theme'), 'dark');
        assert.equal(await run('document.documentElement.lang'), 'id');
        assert.equal(await run(`document.querySelector('[name=voice]').value`), 'wrong');
    },
};

let failed = 0;
try {
    await connect();
    await resize(360, 640);
    await open();
    for (const [name, test] of Object.entries(tests)) {
        try {
            await test();
            assert.deepEqual(problems.splice(0), []);
            console.log(`✔ ${name}`);
        } catch (error) {
            failed++;
            console.log(`✖ ${name}\n  ${error.stack}`);
        }
    }
} finally {
    firefox.kill();
    server.kill();
    await sleep(1000);
    rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
