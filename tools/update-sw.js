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

/* Writes the list of files to keep offline, and a hash of their contents,
 * into sw.js. Run "npm run build" after changing any file of the page;
 * the tests fail if this was forgotten. */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const worker = new URL('sw.js', root);

const list = (folder) => readdirSync(new URL(`${folder}/`, root)).sort().map((name) => `${folder}/${name}`);

const groups = {
    APP: ['index.html', 'manifest.webmanifest', 'COPYING', ...list('css'), ...list('js'),
        'assets/logo.webp', ...list('assets/icons')],
    AUDIO: [...list('assets/sounds'), ...list('assets/kana')].filter((file) => !file.endsWith('CREDITS')),
};

function hash(files) {
    const sum = createHash('sha256');
    for (const file of files) sum.update(`${file}\0`).update(readFileSync(new URL(file, root)));
    return sum.digest('hex').slice(0, 12);
}

export function generate(source) {
    const lines = Object.entries(groups).map(([name, files]) => {
        /* the page itself is requested as "./" */
        const urls = files.map((file) => (file === 'index.html' ? './' : file));
        return `const ${name} = ${JSON.stringify({ cache: `${name.toLowerCase()}-${hash(files)}`, urls }, null, 4)};`;
    });
    return source.replace(/(\/\* BEGIN GENERATED.*?\*\/\n)[\s\S]*?(\/\* END GENERATED)/,
        (_, begin, end) => `${begin}${lines.join('\n')}\n${end}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    writeFileSync(worker, generate(readFileSync(worker, 'utf8')));
}
