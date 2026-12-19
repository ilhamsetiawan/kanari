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

/* Sound effects and kana pronunciation through Web Audio. Every failure
 * (no Web Audio, missing clip, blocked playback) just means silence. */

const base = new URL('../assets/', import.meta.url);
const effectUrl = (name) => new URL(`sounds/${name}.mp3`, base).href;
const kanaUrl = (index) => new URL(`kana/${String(index).padStart(3, '0')}.mp3`, base).href;

let context = null;
const buffers = new Map();              /* url -> Promise<AudioBuffer | null> */
const channels = {
    effect: { source: null, request: 0 },
    kana: { source: null, request: 0 },
};

/* Browsers only allow sound after a tap or key press: call this from one. */
export function unlockAudio() {
    try {
        context ??= new (window.AudioContext ?? window.webkitAudioContext)();
        if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
        context = null;
    }
}

function load(url) {
    if (!buffers.has(url)) {
        const loading = fetch(url)
            .then((response) => {
                if (!response.ok) throw new Error(`${response.status} ${url}`);
                return response.arrayBuffer();
            })
            .then((data) => context.decodeAudioData(data))
            .catch(() => {
                buffers.delete(url);    /* try again next time */
                return null;
            });
        buffers.set(url, loading);
    }
    return buffers.get(url);
}

function stop(channel) {
    channel.request++;
    try {
        channel.source?.stop();
    } catch {
        /* already finished */
    }
    channel.source = null;
}

async function play(channel, url) {
    if (!context) return;
    unlockAudio();                      /* iOS suspends it after a call etc. */
    stop(channel);

    const request = channel.request;
    const buffer = await load(url);
    if (!buffer || request !== channel.request) return;

    channel.source = context.createBufferSource();
    channel.source.buffer = buffer;
    channel.source.connect(context.destination);
    channel.source.start();
}

export function preload(kanaIndexes) {
    if (!context) return;
    ['correct', 'correct_short', 'wrong'].map(effectUrl).forEach(load);
    kanaIndexes.map(kanaUrl).forEach(load);
}

export const playEffect = (name) => play(channels.effect, effectUrl(name));
export const playKana = (index) => play(channels.kana, kanaUrl(index));
export const stopKana = () => stop(channels.kana);
