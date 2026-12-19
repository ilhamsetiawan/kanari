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

/* romaji | hiragana | katakana. The index is also the clip number in
 * assets/kana/NNN.mp3, and the key of the stored statistics: add new kana only
 * at the end. Several accepted readings are separated by commas. */
export const KANA = [
    ['a', 'あ', 'ア'], ['i', 'い', 'イ'], ['u', 'う', 'ウ'],
    ['e', 'え', 'エ'], ['o', 'お', 'オ'], ['ka', 'か', 'カ'],
    ['ki', 'き', 'キ'], ['ku', 'く', 'ク'], ['ke', 'け', 'ケ'],
    ['ko', 'こ', 'コ'], ['sa', 'さ', 'サ'], ['shi', 'し', 'シ'],
    ['su', 'す', 'ス'], ['se', 'せ', 'セ'], ['so', 'そ', 'ソ'],
    ['ta', 'た', 'タ'], ['chi', 'ち', 'チ'], ['tsu', 'つ', 'ツ'],
    ['te', 'て', 'テ'], ['to', 'と', 'ト'], ['na', 'な', 'ナ'],
    ['ni', 'に', 'ニ'], ['nu', 'ぬ', 'ヌ'], ['ne', 'ね', 'ネ'],
    ['no', 'の', 'ノ'], ['ha', 'は', 'ハ'], ['hi', 'ひ', 'ヒ'],
    ['fu', 'ふ', 'フ'], ['he', 'へ', 'ヘ'], ['ho', 'ほ', 'ホ'],
    ['ma', 'ま', 'マ'], ['mi', 'み', 'ミ'], ['mu', 'む', 'ム'],
    ['me', 'め', 'メ'], ['mo', 'も', 'モ'], ['ya', 'や', 'ヤ'],
    ['yu', 'ゆ', 'ユ'], ['yo', 'よ', 'ヨ'], ['ra', 'ら', 'ラ'],
    ['ri', 'り', 'リ'], ['ru', 'る', 'ル'], ['re', 'れ', 'レ'],
    ['ro', 'ろ', 'ロ'], ['wa', 'わ', 'ワ'], ['wo,o', 'を', 'ヲ'],
    ['n', 'ん', 'ン'], ['ga', 'が', 'ガ'], ['gi', 'ぎ', 'ギ'],
    ['gu', 'ぐ', 'グ'], ['ge', 'げ', 'ゲ'], ['go', 'ご', 'ゴ'],
    ['za', 'ざ', 'ザ'], ['ji', 'じ', 'ジ'], ['zu', 'ず', 'ズ'],
    ['ze', 'ぜ', 'ゼ'], ['zo', 'ぞ', 'ゾ'], ['da', 'だ', 'ダ'],
    ['di,ji', 'ぢ', 'ヂ'], ['du,zu', 'づ', 'ヅ'], ['de', 'で', 'デ'],
    ['do', 'ど', 'ド'], ['ba', 'ば', 'バ'], ['bi', 'び', 'ビ'],
    ['bu', 'ぶ', 'ブ'], ['be', 'べ', 'ベ'], ['bo', 'ぼ', 'ボ'],
    ['pa', 'ぱ', 'パ'], ['pi', 'ぴ', 'ピ'], ['pu', 'ぷ', 'プ'],
    ['pe', 'ぺ', 'ペ'], ['po', 'ぽ', 'ポ'], ['kya', 'きゃ', 'キャ'],
    ['kyu', 'きゅ', 'キュ'], ['kyo', 'きょ', 'キョ'], ['sha', 'しゃ', 'シャ'],
    ['shu', 'しゅ', 'シュ'], ['sho', 'しょ', 'ショ'], ['cha', 'ちゃ', 'チャ'],
    ['chu', 'ちゅ', 'チュ'], ['cho', 'ちょ', 'チョ'], ['nya', 'にゃ', 'ニャ'],
    ['nyu', 'にゅ', 'ニュ'], ['nyo', 'にょ', 'ニョ'], ['hya', 'ひゃ', 'ヒャ'],
    ['hyu', 'ひゅ', 'ヒュ'], ['hyo', 'ひょ', 'ヒョ'], ['mya', 'みゃ', 'ミャ'],
    ['myu', 'みゅ', 'ミュ'], ['myo', 'みょ', 'ミョ'], ['rya', 'りゃ', 'リャ'],
    ['ryu', 'りゅ', 'リュ'], ['ryo', 'りょ', 'リョ'], ['gya', 'ぎゃ', 'ギャ'],
    ['gyu', 'ぎゅ', 'ギュ'], ['gyo', 'ぎょ', 'ギョ'], ['ja', 'じゃ', 'ジャ'],
    ['ju', 'じゅ', 'ジュ'], ['jo', 'じょ', 'ジョ'], ['bya', 'びゃ', 'ビャ'],
    ['byu', 'びゅ', 'ビュ'], ['byo', 'びょ', 'ビョ'], ['pya', 'ぴゃ', 'ピャ'],
    ['pyu', 'ぴゅ', 'ピュ'], ['pyo', 'ぴょ', 'ピョ'],
];

const range = (first, last) =>
    Array.from({ length: last - first + 1 }, (_, i) => first + i);

/* Table layout: five columns (a i u e o), or three for the ya-yu-yo sounds.
 * null is an empty place. */
export const KANA_TABLES = [
    { name: 'tableBasic', columns: 5, kanas: [...range(0, 35), null, 36, null, 37, ...range(38, 43), null, null, null, 44, 45] },
    { name: 'tableVoiced', columns: 5, kanas: range(46, 70) },
    { name: 'tableCombined', columns: 3, kanas: range(71, 103) },
];

/* names are translated through i18n.js */
export const KANA_SETS = [
    { name: 'All kanas', kanas: range(0, 103) },
    { name: 'Basic kanas', kanas: range(0, 45) },
    { name: 'A-I-U-E-O', kanas: range(0, 4) },
    { name: 'KA-KI-KU-KE-KO', kanas: range(5, 9) },
    { name: 'SA-SHI-SU-SE-SO', kanas: range(10, 14) },
    { name: 'TA-CHI-TSU-TE-TO', kanas: range(15, 19) },
    { name: 'NA-NI-NU-NE-NO', kanas: range(20, 24) },
    { name: 'HA-HI-FU-HE-HO', kanas: range(25, 29) },
    { name: 'MA-MI-MU-ME-MO', kanas: range(30, 34) },
    { name: 'YA-YU-YO', kanas: range(35, 37) },
    { name: 'RA-RI-RU-RE-RO', kanas: range(38, 42) },
    { name: 'WA-WO-N', kanas: range(43, 45) },
    { name: 'Combo letters (part 1)', kanas: range(46, 70) },
    { name: 'Combo letters (part 2)', kanas: range(71, 103) },
];
