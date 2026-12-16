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

/* Interface texts. Both languages must have the same keys (see tests). */

export const TEXTS = {
    en: {
        tagline: 'Japanese kana flashcards',
        kana: 'Kana',
        hiragana: 'Hiragana',
        katakana: 'Katakana',
        mixed: 'Mixed',
        direction: 'Question type',
        normal: 'Type the reading',
        reverse: 'Pick the kana',
        kanaSet: 'Kana set',
        'All kanas': 'All kana',
        'Basic kanas': 'Basic kana',
        'Combo letters (part 1)': 'Combo letters (part 1)',
        'Combo letters (part 2)': 'Combo letters (part 2)',
        start: 'Start',
        options: 'Options',
        about: 'About',
        stop: 'Stop test',
        replay: 'Replay pronunciation',
        romaji: 'Reading in romaji',
        answer: 'Answer',
        yourAnswer: 'You answered: {0}',
        correct: 'Correct',
        continueHint: 'Tap or press any key to continue',
        progress: 'Progress',
        repeat: 'Questions',
        repeatNone: 'Ask each kana once',
        repeatWrong: 'Repeat wrong answers until correct',
        repeatAll: 'Repeat forever',
        timeout: 'Show the correct answer for',
        timeout0: 'Do not show',
        timeout1: '1 second',
        timeout2: '2 seconds',
        timeout3: '3 seconds',
        timeoutKey: 'Until I tap or press a key',
        sound: 'Sound effects',
        on: 'On',
        off: 'Off',
        voice: 'Pronounce kana',
        voiceWrong: 'Only after wrong answers',
        voiceAlways: 'After every answer',
        language: 'Language',
        langAuto: 'Same as browser',
        close: 'Close',
        stopQuestion: 'Stop this test?',
        stopYes: 'Stop test',
        stopNo: 'Keep going',
        finished: 'Test finished',
        totalQuestions: 'Questions answered',
        rightAnswers: 'Correct',
        wrongAnswers: 'Wrong',
        ratio: 'Score',
        time: 'Time',
        minSec: '{0} min {1} s',
        again: 'Try again',
        aboutText: 'An unofficial web port of Kanatest, the kana flashcard program by Tomasz Mąka.',
        credits: 'Credits',
        creditOriginal: 'Original program',
        creditPort: 'Web port, sounds, pronunciation',
        creditReverse: 'Reverse mode',
        creditArt: 'Artwork',
        creditVoice: 'Voice',
        license: 'Free software under the GNU GPL, version 2 or later. It comes with no warranty.',
        licenseLink: 'Read the license',
        sourceLink: 'Source code',
        shortcuts: 'Keyboard',
        keyEnter: 'Start the test, submit an answer',
        keySpace: 'Replay the last pronunciation',
        keyEsc: 'Clear the answer, or stop the test',
        keyLetters: 'Options, About',
    },
    id: {
        tagline: 'Kartu latihan kana Jepang',
        kana: 'Kana',
        hiragana: 'Hiragana',
        katakana: 'Katakana',
        mixed: 'Campuran',
        direction: 'Jenis soal',
        normal: 'Ketik bacaannya',
        reverse: 'Pilih kananya',
        kanaSet: 'Kelompok kana',
        'All kanas': 'Semua kana',
        'Basic kanas': 'Kana dasar',
        'Combo letters (part 1)': 'Huruf kombinasi (bagian 1)',
        'Combo letters (part 2)': 'Huruf kombinasi (bagian 2)',
        start: 'Mulai',
        options: 'Pengaturan',
        about: 'Tentang',
        stop: 'Hentikan tes',
        replay: 'Ulangi pelafalan',
        romaji: 'Bacaan dalam romaji',
        answer: 'Jawab',
        yourAnswer: 'Jawabanmu: {0}',
        correct: 'Benar',
        continueHint: 'Ketuk atau tekan tombol apa saja untuk lanjut',
        progress: 'Kemajuan',
        repeat: 'Soal',
        repeatNone: 'Tiap kana satu kali',
        repeatWrong: 'Ulangi yang salah sampai benar',
        repeatAll: 'Ulangi terus-menerus',
        timeout: 'Tampilkan jawaban benar selama',
        timeout0: 'Jangan tampilkan',
        timeout1: '1 detik',
        timeout2: '2 detik',
        timeout3: '3 detik',
        timeoutKey: 'Sampai saya ketuk atau tekan tombol',
        sound: 'Efek suara',
        on: 'Aktif',
        off: 'Mati',
        voice: 'Pelafalan kana',
        voiceWrong: 'Hanya setelah jawaban salah',
        voiceAlways: 'Setelah setiap jawaban',
        language: 'Bahasa',
        langAuto: 'Ikuti browser',
        close: 'Tutup',
        stopQuestion: 'Hentikan tes ini?',
        stopYes: 'Hentikan tes',
        stopNo: 'Lanjutkan',
        finished: 'Tes selesai',
        totalQuestions: 'Soal dijawab',
        rightAnswers: 'Benar',
        wrongAnswers: 'Salah',
        ratio: 'Nilai',
        time: 'Waktu',
        minSec: '{0} mnt {1} dtk',
        again: 'Coba lagi',
        aboutText: 'Versi web tidak resmi dari Kanatest, program kartu latihan kana buatan Tomasz Mąka.',
        credits: 'Kredit',
        creditOriginal: 'Program asli',
        creditPort: 'Versi web, suara, pelafalan',
        creditReverse: 'Mode Reverse',
        creditArt: 'Gambar',
        creditVoice: 'Suara',
        license: 'Perangkat lunak bebas dengan lisensi GNU GPL versi 2 atau lebih baru, tanpa jaminan apa pun.',
        licenseLink: 'Baca lisensi',
        sourceLink: 'Kode sumber',
        shortcuts: 'Keyboard',
        keyEnter: 'Mulai tes, kirim jawaban',
        keySpace: 'Ulangi pelafalan terakhir',
        keyEsc: 'Hapus jawaban, atau hentikan tes',
        keyLetters: 'Pengaturan, Tentang',
    },
};

let active = 'en';

/* preference: 'en', 'id', or '' to follow the browser */
export function setLanguage(preference, browserLanguage = navigator.language) {
    active = preference || (/^(id|in)\b/i.test(browserLanguage ?? '') ? 'id' : 'en');
    return active;
}

/* Names without a translation (A-I-U-E-O, ...) are the same everywhere. */
export const t = (key, ...values) =>
    (TEXTS[active][key] ?? key).replace(/\{(\d)\}/g, (_, i) => values[i]);
