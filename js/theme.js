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

/* Light or dark. A classic script in <head>, not a module: it has to run
 * before the page is first drawn, or a dark page would flash white. */

(() => {
    const COLORS = { light: '#e9ecdc', dark: '#16211b' };   /* --ground in style.css */
    const system = matchMedia('(prefers-color-scheme: dark)');
    let preference = '';

    function apply() {
        const theme = preference || (system.matches ? 'dark' : 'light');
        document.documentElement.dataset.theme = theme;
        document.querySelector('meta[name=theme-color]').content = COLORS[theme];
    }

    /* preference: 'light', 'dark', or '' to follow the device */
    window.setTheme = (value) => {
        preference = value;
        apply();
    };

    system.addEventListener('change', apply);

    try {
        /* same key as in settings.js */
        const stored = JSON.parse(localStorage.getItem('kanatest.settings'))?.theme;
        if (stored === 'light' || stored === 'dark') preference = stored;
    } catch {
        /* nothing usable stored: follow the device */
    }
    apply();
})();
