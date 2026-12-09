// ==UserScript==
// @name         VERDICT — быстрые ответы для администрации Black Russia
// @namespace    verdict.br.forum
// @version      1.11.90
// @description  Готовые ответы над полем ввода, смена статуса темы, свои шаблоны и фоны для форума Black Russia.
// @author       Максим Паль!?
// @match        https://forum.blackrussia.online/*
// @match        https://logs.blackrussia.online/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_info
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      speller.yandex.net
// @connect      unsplash.com
// @connect      images.unsplash.com
// @connect      201-10-74-8.sslip.io
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @connect      raw.githubusercontent.com
// @connect      prnt.sc
// @connect      prntscr.com
// @connect      ibb.co
// @connect      imgbb.com
// @connect      postimg.cc
// @connect      postimages.org
// @connect      yapx.ru
// @connect      imgur.com
// @connect      skr.sh
// @connect      gyazo.com
// @connect      iimg.su
// @connect      imgbox.com
// @connect      radikal.cloud
// @connect      fastpic.org
// @connect      cloud-api.yandex.net
// @connect      cloud.mail.ru
// @connect      freeimage.host
// @connect      catbox.moe
// @connect      api.pixhost.to
// @connect      pixhost.to
// @connect      assets.mixkit.co
// @connect      images.pexels.com
// @connect      upload.wikimedia.org
// @connect      i.ytimg.com
// @connect      www.youtube.com
// @connect      *
// @run-at       document-start
// @noframes
// @updateURL    https://raw.githubusercontent.com/Jeredpoi/Br-script/main/verdict.meta.js
// @downloadURL  https://raw.githubusercontent.com/Jeredpoi/Br-script/main/verdict.user.js
// @license      Proprietary, © VERDICT. Копирование и выдача за своё запрещены.
// ==/UserScript==

// собирается из src/*.js через build.sh
// телеметрии нет, данные лежат локально; наружу: спеллер Яндекса (по кнопке), фото с Unsplash,
// почта разработчика (только обращения из вкладки «Связь» и ответы на них)

(function () {
'use strict';
// ядро
const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
if (W.__verdictLoaded) return;
W.__verdictLoaded = true;

const BRAND = Object.freeze({
    name: 'VERDICT',
    author: 'Максим Паль!?', // должен совпадать с @author в шапке скрипта
    tagline: 'Быстрые ответы · Black Russia',
    namespace: 'verdict.br.forum',
    version: '1.11.90', // подставляет build.sh из @version
    // откуда ставятся обновления (build.sh, UPDATE_BASE)
    update: 'https://raw.githubusercontent.com/Jeredpoi/Br-script/main',
    build: 'VRD-7Q4K-2026',
    // mail: адрес почты разработчика (Google Apps Script из server/), telegram и vk для ссылок во вкладке «Связь»
    dev: {
        // srv: сервер владельца (тот же формат, что у Apps Script) — основной путь; mail (Google) — запасной
        srv: 'https://201-10-74-8.sslip.io/api/mail',
        mail: 'https://script.google.com/macros/s/AKfycbytX0c4kEDYpUj_6-gMYPcuMeTQr79idfeeR0RTe3jd0StcKkJ-DGAaPppysbUx7aLmUA/exec',
        telegram: '',
        vk: ''
    },
    // фоны от разработчика во вкладке «Темы»: { name, url, accent, accent2, fx }
    gallery: []
});

// хранилище: GM_*, если нет, то localStorage
const Store = {
    // фото с картинками весят мегабайты, их разбираем один раз
    _big: {},
    get(key, def) {
        if (key === 'photos') return this._big.photos || (this._big.photos = this.read(key, def));
        return this.read(key, def);
    },
    read(key, def) {
        try {
            if (typeof GM_getValue === 'function') {
                const raw = GM_getValue('vd.' + key);
                if (raw === undefined || raw === null) return def;
                return typeof raw === 'string' ? JSON.parse(raw) : raw;
            }
        } catch {
            /* ignore */
        }
        try {
            const raw = localStorage.getItem('vd.' + key);
            return raw === null ? def : JSON.parse(raw);
        } catch {
            return def;
        }
    },
    set(key, value) {
        if (key === 'photos') this._big.photos = value;
        const raw = JSON.stringify(value);
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue('vd.' + key, raw);
                return;
            }
        } catch {
            /* ignore */
        }
        try {
            localStorage.setItem('vd.' + key, raw);
        } catch {
            // без GM всё лежит в localStorage форума: переполнилось — говорим, а не теряем молча после перезагрузки
            if (!this._full) {
                this._full = true;
                setTimeout(() => typeof toast === 'function' && toast('Не хватило места в браузере: последнее изменение не сохранится. Удали лишние фото фонов', 'err'), 0);
            }
        }
    }
};

const VERDICTS = {
    approve: { label: 'Одобрено', tail: 'Одобрено.', icon: 'check', color: '#2fbf71' },
    deny: { label: 'Отказано', tail: 'Отказано.', icon: 'x', color: '#e5484d' },
    review: {
        label: 'На рассмотрении',
        tail: 'На рассмотрении.',
        icon: 'clock',
        color: '#f5a524'
    },
    close: { label: 'Закрыто', tail: 'Закрыто.', icon: 'lock', color: '#8b8f9a' },
    tech: { label: 'Тех. специалисту', tail: 'Передано техническому специалисту.', icon: 'wrench', color: '#3aa0ff' },
    ga: { label: 'ГА', tail: 'Передано Главному администратору.', icon: 'crown', color: '#ff7a45' },
    kp: { label: 'КП', tail: 'Передано Команде проекта.', icon: 'users', color: '#a970ff' },
    watched: { label: 'Рассмотрено', tail: 'Рассмотрено.', icon: 'eye', color: '#22b8a8' },
    zga: { label: 'ЗГА', tail: 'Передано Заместителю Главного администратора.', icon: 'star', color: '#ff9f43' },
    cur: { label: 'Куратору', tail: 'Передано куратору.', icon: 'badge', color: '#f5c542' },
    spec: {
        label: 'Спец. администратору',
        tail: 'Передано Специальному администратору.',
        icon: 'shield',
        color: '#ef5da8'
    },
    none: { label: 'Без статуса', tail: '', icon: 'pen', color: '#c9ccd3' }
};
const VERDICT_ORDER = [
    'approve',
    'deny',
    'review',
    'close',
    'watched',
    'tech',
    'cur',
    'zga',
    'ga',
    'spec',
    'kp',
    'none'
];
// цвет итоговой строки для статусов, которых нет в палитрах ответа
// итоговая строка зависит от раздела: «жалоба одобрена», «заявка отклонена»…
const KIND_TAILS = {
    complaint: { approve: 'Жалоба одобрена.', deny: 'В жалобе отказано.' },
    appeal: { approve: 'Обжалование одобрено.', deny: 'В обжаловании отказано.' },
    app: { approve: 'Заявка одобрена.', deny: 'Заявка отклонена.' },
    bio: { approve: 'Биография одобрена.', deny: 'Биография отклонена.' },
    rps: { approve: 'RP-ситуация одобрена.', deny: 'RP-ситуация отклонена.' },
    org: { approve: 'Организация одобрена.', deny: 'В создании организации отказано.' }
};
// разделы, для которых итоговую строку можно задать отдельно
const TAIL_KINDS = { complaint: 'Жалобы', appeal: 'Обжалования', app: 'Заявки', bio: 'Биографии', rps: 'RP-ситуации', org: 'Неоф. организации' };
// итоговая строка: своя для раздела → своя общая → стандартная для раздела → стандартная
const Tails = {
    std(kind, v) {
        return (KIND_TAILS[kind] && KIND_TAILS[kind][v]) || (VERDICTS[v] || VERDICTS.none).tail;
    },
    get(kind, v) {
        const own = Settings.get().answer.tails;
        const t = (kind && own[kind + '.' + v]) || own[v];
        if (!t) return this.std(kind, v);
        return t.trim() === '-' ? '' : t;
    }
};
// строгие формулировки передачи: старые и свои варианты («Передали ГА», «Передано Главному Администратору») приводятся к ним
const STRICT_TAILS = [
    [/^переда\S*\s+(тему\s+|жалобу\s+|обращение\s+)?(на\s+рассмотрение\s+)?(главному\s+администратору|га)\.?$/i, 'Передано Главному администратору.'],
    [/^переда\S*\s+(тему\s+|жалобу\s+|обращение\s+)?(на\s+рассмотрение\s+)?(заместителю\s+главного\s+администратора|зга)\.?$/i, 'Передано Заместителю Главного администратора.'],
    [/^переда\S*\s+(тему\s+|жалобу\s+|обращение\s+)?(на\s+рассмотрение\s+)?(тех\.?\s*|техническому\s+)специалисту\.?$/i, 'Передано техническому специалисту.'],
    [/^переда\S*\s+(тему\s+|жалобу\s+|обращение\s+)?(на\s+рассмотрение\s+)?(команде\s+проекта|кп)\.?$/i, 'Передано Команде проекта.'],
    [/^переда\S*\s+(тему\s+|жалобу\s+|обращение\s+)?(на\s+рассмотрение\s+)?(спец\.?\s*|специальному\s+)администратору\.?$/i, 'Передано Специальному администратору.']
];
const strictTail = t => {
    const s = String(t || '').trim();
    const hit = STRICT_TAILS.find(([re]) => re.test(s));
    return hit ? hit[1] : t;
};
const VERDICT_BASE = { watched: 'approve', zga: 'ga', cur: 'review', spec: 'ga' };
// префиксы тем форума (prefix_id → название), как в фильтре «prefix_id=…»
const PREFIX_NAMES = {
    1: 'Важно',
    2: 'На рассмотрении',
    4: 'Отказано',
    5: 'Реализовано',
    6: 'Решено',
    7: 'Закрыто',
    8: 'Одобрено',
    9: 'Рассмотрено',
    10: 'Команде проекта',
    11: 'Специальному администратору',
    12: 'Главному администратору',
    13: 'Техническому специалисту',
    14: 'Ожидание',
    15: 'Проверено'
};
// передача теперь — только префикс темы, без ответа: кому → как называется в списке
const FORWARD_TO = {
    tech: 'Техническому специалисту',
    cur: 'Куратору',
    zga: 'Заместителю ГА',
    ga: 'Главному администратору',
    spec: 'Специальному администратору',
    kp: 'Команде проекта'
};
// другие префиксы из того же меню: меняется только префикс, открытие и закреп темы не трогаем
const OTHER_PREFIXES = [14, 1, 6, 15, 5];

const DEFAULT_SETTINGS = {
    accent: '#e5484d',
    theme: {
        enabled: true,
        wall: { kind: 'gen', gen: 'nightroad', seed: 1907 },
        rotate: 'off', // off | visit | hour
        dim: 0.55,
        blur: 0, // размытие под блоками красиво, но на слабых ПК прокрутка падает в разы
        glass: 0.3, // плотность блоков форума (1 — непрозрачные)
        menuGlass: 0.82, // плотность меню и окон
        perf: 'auto', // auto | quality | fast — см. Perf
        grain: true,
        fx: { effect: 'none', intensity: 0.6, tod: 'auto', lightning: true },
        liveSpeed: 1
    },
    answer: {
        style: 'classic', // classic | card | strict | compact
        palette: 'classic',
        font: 'Verdana',
        size: '4',
        greet: true,
        mention: true,
        signature: '',
        banner: '',
        tails: {} // свои итоговые строки: 'approve' для всех разделов, 'complaint.approve' только для жалоб
    },
    status: {
        apply: true, // менять статус темы после отправки ответа
        confirmInstant: true,
        map: {
            approve: { prefix: 8, open: false, sticky: false },
            deny: { prefix: 4, open: false, sticky: false },
            review: { prefix: 2, open: false, sticky: true },
            close: { prefix: 7, open: false, sticky: false },
            tech: { prefix: 13, open: false, sticky: true },
            ga: { prefix: 12, open: false, sticky: true },
            kp: { prefix: 10, open: false, sticky: true },
            watched: { prefix: 9, open: false, sticky: false },
            zga: { prefix: 12, open: false, sticky: true },
            cur: { prefix: 2, open: false, sticky: true },
            spec: { prefix: 11, open: false, sticky: true }
        }
    },
    colors: { accent2: '', header: '', blocks: '', border: '', buttons: '', links: '', gradients: true },
    role: '', // уровень: ga | curator | deputy | senior | watcher | admin | jmod | custom
    roleDir: '', // направление: admin | orgs | ap | forum
    roleOrg: '', // фракция для направления «Организаций»
    packVis: {}, // ручные правки видимости разделов поверх должности
    verdictVis: {}, // ручные правки видимости вердиктов
    hiddenItems: [], // ответы, скрытые кнопкой «глаз»
    autograph: { style: 'classic', custom: '' },
    threadAge: true, // сколько прошло с создания темы
    nickCopy: true, // ники Имя_Фамилия в постах подсвечены и копируются по клику
    imgPreview: true, // ссылки на фото открываются в окне быстрого просмотра
    move: { servers: '' }, // «Переместить темы»: какие серверы показывать («49, 12», «все»); пусто — сервер раздела
    skipLeave: true, // без страницы «Пожалуйста, будьте осторожны» перед внешними ссылками
    qnav: { on: true, counts: true, place: 'top', items: [], groups: [] }, // быстрая навигация в шапке: { id, name, url, group }
    reports: { nick: '', level: '', position: '' }, // норма и доп. репорт: что подставлять в отчёт
    stats: true, // анонимная отметка «скрипт запущен» раз в день, видна разработчику как число пользователей
    permCheck: true, // прятать панель в разделах, где нет прав модератора
    openOn: 'hover', // hover — списки открываются при наведении, click — только по нажатию
    barStyle: 'docked', // docked — панель встроена в редактор, card — отдельной карточкой
    hints: true,
    // проверять, открываются ли ссылки-доказательства в жалобах
    proofs: true,
    // тема VERDICT и на сайте логов
    logsTheme: true,
    shortcodes: true,
    hotkeys: true,
    launcher: true
};

function deepMerge(base, over) {
    if (Array.isArray(base)) return Array.isArray(over) ? over : base;
    // значение другого типа (битый или подделанный файл) не принимаем
    if (over !== undefined && over !== null && base !== null && typeof base !== 'object' && typeof over !== typeof base)
        return base;
    if (base && typeof base === 'object') {
        const out = {};
        for (const k of Object.keys(base)) out[k] = deepMerge(base[k], over ? over[k] : undefined);
        if (over && typeof over === 'object') for (const k of Object.keys(over)) if (!(k in base)) out[k] = over[k];
        return out;
    }
    return over === undefined ? base : over;
}

const Settings = {
    _v: null,
    get() {
        return (
            this._v ||
            (this._v = this.clean(deepMerge(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), Store.get('settings', {}))))
        );
    },
    // цвета и префиксы попадают в HTML и CSS, поэтому из хранилища и импорта берём только корректные
    clean(s) {
        const hex = /^#[0-9a-f]{3,8}$/i;
        if (!hex.test(s.accent)) s.accent = DEFAULT_SETTINGS.accent;
        for (const k of Object.keys(s.colors))
            if (k !== 'gradients' && s.colors[k] && !hex.test(s.colors[k])) s.colors[k] = '';
        for (const v of Object.keys(s.status.map)) {
            const m = s.status.map[v];
            if (!VERDICTS[v] || !m || typeof m !== 'object') {
                delete s.status.map[v];
                continue;
            }
            m.prefix = Math.max(0, parseInt(m.prefix, 10) || 0);
            m.open = !!m.open;
            m.sticky = !!m.sticky;
        }
        const rp = s.reports && typeof s.reports === 'object' ? s.reports : {};
        s.reports = Object.fromEntries(Object.keys(DEFAULT_SETTINGS.reports).map(k => [k, typeof rp[k] === 'string' ? rp[k].slice(0, 300) : '']));
        delete s.norm;
        const q = s.qnav;
        if (!q || typeof q !== 'object') s.qnav = { on: true, items: [], groups: [] };
        else {
            q.on = q.on !== false;
            q.counts = q.counts !== false;
            if (q.place === 'staff') q.place = 'top';
            if (!['top', 'nav', 'sub'].includes(q.place)) q.place = 'top';
            const str = v => (typeof v === 'string' ? v : '');
            q.items = (Array.isArray(q.items) ? q.items : [])
                .filter(i => i && typeof i === 'object')
                .map(i => ({
                    id: str(i.id) || 'q' + U.uid(),
                    name: str(i.name).slice(0, 40),
                    url: str(i.url),
                    group: str(i.group)
                }));
            q.groups = [
                ...new Set(
                    (Array.isArray(q.groups) ? q.groups : [])
                        .filter(g => typeof g === 'string' && g.trim())
                        .map(g => g.trim().slice(0, 24))
                )
            ];
        }
        const t = s.answer.tails;
        if (!t || typeof t !== 'object' || Array.isArray(t)) s.answer.tails = {};
        else
            for (const k of Object.keys(t)) {
                const v = k.split('.').pop();
                if (!VERDICTS[v] || typeof t[k] !== 'string') delete t[k];
                else t[k] = t[k].slice(0, 200);
            }
        const w = s.theme.wall;
        if (!w || typeof w !== 'object' || (w.kind === 'url' && !/^(https:|data:image\/)/.test(String(w.url))))
            s.theme.wall = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.theme.wall));
        return s;
    },
    save() {
        Store.set('settings', this._v);
        Bus.emit('settings');
    },
    // свежая копия из хранилища: изменения в соседней вкладке не затираются
    patch(fn) {
        this._v = null;
        fn(this.get());
        this.save();
    }
};

// экономный режим: без blur, погода и живой фон в низком разрешении; auto включает сам при лагах
// идёт прокрутка: анимации фона и погоды на это время замирают — все силы на плавный скролл
const Scrolling = { on: false, _t: 0, subs: [], set(v) { this.on = v; document.documentElement.classList.toggle('vd-scrolling', v); this.subs.forEach(f => { try { f(v); } catch { /* ignore */ } }); } };
addEventListener(
    'scroll',
    () => {
        if (!Scrolling.on) Scrolling.set(true);
        clearTimeout(Scrolling._t);
        Scrolling._t = setTimeout(() => Scrolling.set(false), 160);
    },
    { passive: true, capture: true }
);

const Perf = {
    light() {
        const p = Settings.get().theme.perf;
        if (p === 'fast') return true;
        if (p === 'quality') return false;
        return Store.get('perfAuto', '') === 'fast';
    },
    // время кадров в покое и при первых прокрутках (blur тормозит на скролле)
    probe(onSlow) {
        if (Settings.get().theme.perf !== 'auto' || Store.get('perfAuto', '')) return;
        const weak = (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2;
        if (weak) return this.decide(true, onSlow);
        const slow = times => {
            times.sort((a, b) => a - b);
            return times[Math.floor(times.length * 0.75)] > 24;
        };
        const sample = (count, done) => {
            const times = [];
            let last = 0;
            const tick = now => {
                // кадры при свёрнутой вкладке не считаем
                if (last && !document.hidden && now - last < 500) times.push(now - last);
                last = now;
                if (times.length < count) requestAnimationFrame(tick);
                else done(times);
            };
            requestAnimationFrame(tick);
        };
        setTimeout(
            () =>
                sample(120, idle => {
                    if (slow(idle)) return this.decide(true, onSlow);
                    // кадры считаем только пока идёт прокрутка; без прокрутки цикл не крутится
                    const moving = [];
                    let lastScroll = 0,
                        running = false;
                    const loop = prev => now => {
                        if (now - lastScroll > 150) {
                            running = false;
                            return;
                        }
                        if (prev && !document.hidden && now - prev < 500) moving.push(now - prev);
                        if (moving.length >= 90) {
                            removeEventListener('scroll', onScroll);
                            this.decide(slow(moving), onSlow);
                            return;
                        }
                        requestAnimationFrame(loop(now));
                    };
                    const onScroll = () => {
                        lastScroll = performance.now();
                        if (!running) {
                            running = true;
                            requestAnimationFrame(loop(0));
                        }
                    };
                    addEventListener('scroll', onScroll, { passive: true });
                }),
            2500
        );
    },
    decide(isSlow, onSlow) {
        if (Settings.get().theme.perf !== 'auto') return;
        Store.set('perfAuto', isSlow ? 'fast' : 'quality');
        if (isSlow) onSlow();
    },
    reset() {
        Store.set('perfAuto', '');
    }
};

const Bus = {
    _h: {},
    on(ev, fn) {
        (this._h[ev] = this._h[ev] || []).push(fn);
    },
    off(ev, fn) {
        this._h[ev] = (this._h[ev] || []).filter(f => f !== fn);
    },
    emit(ev, data) {
        (this._h[ev] || []).forEach(fn => {
            try {
                fn(data);
            } catch (e) {
                console.error('[VERDICT]', e);
            }
        });
    }
};

const U = {
    esc(s) {
        return String(s == null ? '' : s).replace(
            /[&<>"']/g,
            c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
        );
    },
    uid() {
        return Math.random().toString(36).slice(2, 9);
    },
    debounce(fn, ms) {
        let t;
        return (...a) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...a), ms);
        };
    },
    ready(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
        else fn();
    },
    h(html) {
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    },
    norm(s) {
        return String(s || '')
            .toLowerCase()
            .replace(/ё/g, 'е');
    },
    // нечёткий поиск: символы запроса по порядку, бонус за начало слова
    fuzzy(query, text) {
        const q = U.norm(query).replace(/\s+/g, ''),
            t = U.norm(text);
        if (!q) return 1;
        if (t.includes(U.norm(query).trim())) return 100 - t.indexOf(U.norm(query).trim());
        let ti = 0,
            score = 0;
        for (const ch of q) {
            const idx = t.indexOf(ch, ti);
            if (idx < 0) return 0;
            score += idx === 0 || t[idx - 1] === ' ' ? 3 : 1;
            ti = idx + 1;
        }
        return score;
    },
    hexA(hex, a) {
        const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
        if (!m) return `rgba(229,72,77,${a})`;
        const n = parseInt(m[1], 16);
        return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
    }
};

// Иконки 24×24, обводка 1.8
const ICONS = {
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
    wrench: '<path d="M14.5 5.5a4 4 0 00-5 5L4.5 15.5a2.1 2.1 0 003 3l5-5a4 4 0 005-5l-2.5 2.5-2.5-.5-.5-2.5z"/>',
    crown: '<path d="M4 17.5h16M5 15l-1-8 5 4 3-6 3 6 5-4-1 8z"/>',
    users: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><path d="M15.5 6.2a3 3 0 010 5.6M17.5 14.8c1.6.6 2.7 2 3 4.2"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    book: '<path d="M5 5.5A2 2 0 017 3.5h11.5v14H7a2 2 0 00-2 2z"/><path d="M5 19.5a2 2 0 002 2h11.5v-4"/><path d="M9 8h6M9 11h4"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 00-2-2H6.5a2 2 0 00-2 2v7a2 2 0 002 2h2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/><circle cx="15" cy="9" r="1.1" fill="currentColor"/><circle cx="9" cy="15" r="1.1" fill="currentColor"/>',
    crop: '<path d="M7 3v14h14M3 7h14v14"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
    send: '<path d="M4 12l16-7.5L13.5 20l-2.5-6.5z"/><path d="M11 13.5l9-9"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    bulb: '<path d="M9 17.5h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0012 3z"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    chat: '<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    palette:
        '<path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a3.5 3.5 0 003.5-3.5c0-5.2-3.8-9.5-8.5-9.5z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7.3" r="1.2" fill="currentColor"/><circle cx="14.5" cy="7.3" r="1.2" fill="currentColor"/>',
    forward: '<path d="M14 5l6 6-6 6"/><path d="M20 11H9a5 5 0 00-5 5v3"/>',
    tag: '<path d="M3.5 12.2V4.5a1 1 0 011-1h7.7l8.3 8.3a1 1 0 010 1.4l-7.3 7.3a1 1 0 01-1.4 0z"/><circle cx="8" cy="8" r="1.4"/>',
    heart: '<path d="M12 19.5S4 15 4 9.5A4 4 0 0112 7a4 4 0 018 2.5C20 15 12 19.5 12 19.5z"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.6A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-3 3.7M6.6 6.7C4 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
    badge: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><circle cx="12" cy="10" r="2.6"/><path d="M8 16.5c.7-1.6 2.2-2.4 4-2.4s3.3.8 4 2.4"/>',
    cloud: '<path d="M7 18.5h10a4 4 0 00.6-8A6 6 0 006.2 9.7 4.4 4.4 0 007 18.5z"/>',
    storm: '<path d="M7 15.5a4.3 4.3 0 01-.8-8.5 6 6 0 0111.4 1.1 3.8 3.8 0 01-.1 7.4"/><path d="M12.5 12l-2.5 4h3.5l-2.5 4.5"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
    moon: '<path d="M19.5 14.5A7.5 7.5 0 019.5 4.5a7.5 7.5 0 1010 10z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    logo: '<path d="M4 5l8 14 8-14" stroke-width="2.4"/><path d="M8.6 5L12 11l3.4-6" stroke-width="1.6" opacity=".55"/>'
};
function icon(name, size = 16) {
    return `<svg class="vi" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// <color>, чтобы переменные цветов анимировались
(function registerColorProps() {
    if (!window.CSS || !CSS.registerProperty) return;
    [
        '--acc',
        '--acc2',
        '--vd-acc',
        '--vd-acc2',
        '--vd-head',
        '--vd-block',
        '--vd-border',
        '--vd-btn',
        '--vd-link'
    ].forEach(name => {
        try {
            // начальные значения как у стандартной темы: при выключенной теме var(--vd-acc, …) иначе давал прозрачный цвет
            const init = {
                '--vd-block': '#16181f',
                '--vd-head': '#16181f',
                '--vd-border': '#2a2d36',
                '--vd-link': '#7cb7ff'
            };
            CSS.registerProperty({ name, syntax: '<color>', inherits: true, initialValue: init[name] || '#e5484d' });
        } catch {
            /* ignore */
        }
    });
})();
const hsl = {
    from(hex) {
        const n = parseInt(hex.slice(1), 16),
            r = (n >> 16) / 255,
            g = ((n >> 8) & 255) / 255,
            b = (n & 255) / 255;
        const mx = Math.max(r, g, b),
            mn = Math.min(r, g, b),
            l = (mx + mn) / 2,
            d = mx - mn;
        let h = 0,
            s = 0;
        if (d) {
            s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
            h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h *= 60;
        }
        return [h, s, l];
    },
    to(h, s, l) {
        h = ((h % 360) + 360) % 360;
        const k = n => (n + h / 30) % 12,
            a = s * Math.min(l, 1 - l);
        const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
        return (
            '#' +
            [f(0), f(8), f(4)]
                .map(x =>
                    Math.round(x * 255)
                        .toString(16)
                        .padStart(2, '0')
                )
                .join('')
        );
    },
    rotate(hex, deg, dl = 0) {
        const [h, s, l] = this.from(hex);
        return this.to(h + deg, s, Math.max(0.15, Math.min(0.85, l + dl)));
    }
};

// база ответов
// пак = набор ответов для раздела форума
//   match: регулярка по крошкам и заголовку темы
//   kind:  complaint | appeal | app | bio | any
//   hint:  признак анализатора (noproof, form, late...), cue: слова в тексте
// переменные в тексте: {greeting} {user} {nick} {admin} {date} {time} {target} {cursor}
// вердикты передачи: ответ — только строка «Передано …», без приветствия, тема помечается префиксом
const TRANSFER_VERDICTS = ['tech', 'ga', 'kp', 'cur', 'zga', 'spec'];
const it = (verdict, title, text, extra) => Object.assign({ verdict, title, text }, extra || {});

// слова-подсказки (cue) для ответов: сленг, сокращения, опечатки. Текст уже нормализован:
// строчные, ё→е, латиница-двойник в русских словах → кириллица, ники и ссылки вырезаны (Match.prep)
// B — начало слова, E — конец слова; [^.\n]{0,N} — «рядом в одном предложении»
const CUE = (() => {
    const B = String.raw`(^|[^а-яa-z])`,
        E = String.raw`([^а-яa-z]|$)`,
        near = n => String.raw`[^.\n]{0,${n}}`;
    // родные (без «семья» — это игровая семья, без «бабки» — деньги)
    const KINW = String.raw`родн(ых|ым|ыми|ю|и|я|е|ые|ей)(?![а-я])|родственник[а-я]*|мам(а|у|ы|е|ой|аш[а-я]*|к[а-я]*|ул[а-я]*|очк[а-я]*)?(?![а-я])|мат(ь|ери|ерью|ух[а-я]*|ушк[а-я]*)(?![а-я])|отц(а|у|ом|е)?(?![а-я])|отец|пап(а|у|ы|е|ой|аш[а-я]*)(?![а-я])|бат(я|ю|е|ей)(?![а-я])|сестр(а|у|ы|е|ой)(?![а-я])|бабушк[а-я]*|род(?![а-я])|родн(ий|ию)(?![а-я])`;
    const KIN = `${B}(${KINW})`;
    // «MQ», «rnq» (по правилам — упоминание родных), «про м», «твою м»
    const MQ = `${B}(mq|мq|мкью|rnq)${E}|${B}(про|о|за|твою|твоей|твоя|ебал|ебу)\\s+м(q|к)?${E}`;
    // оскорбление (глаголы и частые слова, которые цитируют в жалобах)
    const INSV = String.raw`оскорб|оск(?![а-я])|оски(?![а-я])|обозвал|обзыв|назвал меня|послал|посылал|материл|матом|матами|нецензурн|униж`;
    const SLUR = String.raw`дебил|даун|идиот|чмо|лох(?![а-я])|урод|мраз|твар|сук[аи](?![а-я])|пидор|пидр|гандон|гондон|хуесос|долбо?[её]б|далба[её]б|еблан|уеб(ан|ок)|шлюх|дур(ак|а)(?![а-я])|клоун|нищеброд|бомж|хач|чурк|хохл|хохол|жид(?![а-я])|негр|нигер`;
    const INS = `${B}(${INSV})|${B}(${SLUR})`;
    // оскорбление именно родных: глагол-оскорбление рядом с родными, грубость прямо о родных
    // «сын шлюхи», «сирота»: оскорбление родителей без слова «мать»
    const KINSLUR = String.raw`${B}(сын|дочь|дочк[а-я]*|сынок|выродок|ублюдок|отпрыск)[а-я]*${near(12)}(шлюх|свин|собак|сук|мраз|тварь|проститут|бляд|гандон|лох|урод)|${B}(сирот|безотц|безродн|тухум)`;
    const KINHARSH = String.raw`ебал|выеб|ебу|шлюх|сдох|умер|могил|в рот|проститут|сук`;
    const KININS = `(${B}(оскорб|оск|обозвал|обзыв|послал|покрыл|матом|материл|униж)|${KINHARSH})[а-я]*${near(40)}(${KIN}|${MQ})|${KIN}${near(25)}(${B}(оскорб|оск|обозвал|послал)|${KINHARSH}|${B}(${SLUR}))|${KINSLUR}`;
    // упоминание родных: «упомянул/писал/про/твою/мою + мать», MQ, просто «родных»
    const KINMENT = `${MQ}|(оскорб|оск(?![а-я]))[а-я]*${near(6)}сем(ью|ье|ьи)(?![а-я])|(упом|упамин|писал|сказал|говорил|затронул|задел|трогал|оскверн)[а-я]*${near(30)}${KIN}|${B}(про|о|об|за|твою|твоей|твоя|твой|твоих|мо(ю|их|ей|его|ему))\\s+(${KINW})|${B}(родн(ых|ым|ыми|ю|и|я|е|ые)|родственник[а-я]*)(?![а-я])|${B}упом${E}`;
    // политика, религия, нация (в т. ч. «сво», национальные прозвища)
    const POLIT = String.raw`полит|религ|нацио|наци(я|и|ю|ей|ст[а-я]*|зм[а-я]*)(?![а-я])|${B}(сво|zov)${E}|путин|зеленск|навальн|украин|хохл|хохол|${B}хач|чурк|чурок|${B}жид(?![а-я])|москал|русн[яи]|кацап|укроп|${B}негр|нигер|nigg|фашис|фашиз|гитлер|свастик|зиг ?хайл|расис|расизм|расов|ислам|мусульман|христиан|православ|аллах|коран`;
    // оскорбление религии/нации/политики — это 3.18, а не обычная оскорбительная речь
    const POLITINS = `${B}(${INSV})[а-я]*${near(30)}(религ|национальн|национ|полит|вер[уыа](?![а-я]))|(религ|национальн|национ|полит)[а-я]*${near(20)}${B}(${INSV})`;
    const KILL = String.raw`(убил|убива|убийств|застрел|пристрел|расстрел|завалил|грохнул|ранил|стрел(ял|ять|ьб)|нанес[а-я]* урон|урон|избил)`;
    return { B, E, near, KINW, KIN, MQ, INS, KININS, KINMENT, POLIT, POLITINS, KILL };
})();

const DEFAULT_PACKS = [
    {
        id: 'common',
        name: 'Общие',
        match: '',
        kind: 'any',
        items: [
            it('none', 'Приветствие и свой текст', '{cursor}', { key: 'текст' }),
            it(
                'review',
                'Взято на рассмотрение',
                'Тема на рассмотрении.',
                { key: 'рас' }
            ),
            it(
                'tech',
                'Передано техническому специалисту',
                '',
                {
                    key: 'тех',
                    cue: '(^|[^а-яa-z])баг|не работает|пропал[аио]?([^а-яa-z]|$)|вылет|техническ|не начислил|не пришл'
                }
            ),
            it(
                'ga',
                'Передано Главному администратору',
                '',
                { key: 'га' }
            ),
            it(
                'kp',
                'Передано Команде проекта',
                '',
                { key: 'кп' }
            ),
            it(
                'close',
                'Не тот раздел',
                'Тема создана не в том разделе.',
                { key: 'раздел' }
            ),
            it(
                'close',
                'Дубликат темы',
                'Дубликат темы.',
                { key: 'дуб' }
            ),
            it('close', 'Тема не по назначению', 'Тема не относится к разделу.', {
                key: 'оффтоп'
            }),
            it('close', 'Закрыто по просьбе автора', 'Закрыто по просьбе автора.', { key: 'просьба' }),
            it(
                'deny',
                'Не по форме',
                'Обращение не по форме. Форма — в закреплённой теме раздела.',
                { key: 'форма', hint: 'form' }
            ),
            it(
                'cur',
                'Передано куратору организаций',
                '',
                { key: 'курорг', tail: 'Передано куратору организаций.' }
            ),
            it(
                'cur',
                'Передано куратору администрации',
                '',
                { key: 'куради', tail: 'Передано куратору администрации.' }
            ),
            it(
                'cur',
                'Передано куратору АП',
                '',
                { key: 'курап', tail: 'Передано куратору АП.' }
            ),
            it(
                'zga',
                'Передано ЗГА',
                '',
                { key: 'зга' }
            ),
            it(
                'zga',
                'Передано ЗГА ГОСС и ОПГ',
                '',
                { key: 'згаопг', tail: 'Передано ЗГА по ГОСС и ОПГ.' }
            ),
            it(
                'spec',
                'Передано спец. администратору',
                '',
                { key: 'спец' }
            )
        ]
    },
    {
        id: 'players',
        name: 'Жалобы на игроков',
        match: 'жалоб[аы]? на игрок',
        kind: 'complaint',
        items: [
            it(
                'approve',
                'DM — убийство без причины',
                'Игрок получит наказание: Jail на 90 минут. Нарушение пункта 2.19 правил сервера.',
                { key: 'дм', cue: `${CUE.KILL}|${CUE.B}(дм|dm|дмщик|дмил|дмит|дмшит|дмнул)${CUE.E}` }
            ),
            it(
                'approve',
                'Mass DM',
                'Игрок получит наказание: Warn. Нарушение пункта 2.20 правил сервера.',
                { key: 'мдм', cue: `${CUE.B}(масс? ?дм|mass ?dm|мдм)${CUE.E}|массов[а-я]* (убийств|дм)|(убил|положил|расстрелял|завалил)[а-я]*${CUE.near(20)}(трех|троих|четверых|пятерых|нескольких (игрок|человек)|всех подряд)` }
            ),
            it(
                'approve',
                'Mass DM — блокировка',
                'Игрок получит наказание: блокировка аккаунта на 3 дня. Нарушение пункта 2.20 правил сервера.',
                { key: 'мдмбан' }
            ),
            it(
                'approve',
                'DM / таран на работе',
                'Игрок получит наказание: блокировка аккаунта на 3 дня. Нарушение пункта 2.19 правил сервера.',
                { key: 'таран', cue: 'таран|дальнобо|автобус|водолаз|инкассатор' }
            ),
            it(
                'approve',
                'DB — урон транспортом',
                'Игрок получит наказание: Jail на 60 минут. Нарушение пункта 2.13 правил сервера.',
                { key: 'дб', cue: `(сбил|задавил|переехал|давил|убил|урон)[а-я]*${CUE.near(30)}(машин|авто|тачк|транспорт|колес|мото|байк)|(из|с) (машин|авто|тачк)[а-я]*${CUE.near(20)}(стрел|убил)|сбил|задавил|переехал|драйв ?бай|drive ?by|${CUE.B}(дб|db)${CUE.E}` }
            ),
            it(
                'approve',
                'TK — убийство своего',
                'Игрок получит наказание: Jail на 60 минут. Нарушение пункта 2.15 правил сервера.',
                { key: 'тк', cue: `${CUE.KILL}[а-я]*${CUE.near(40)}(своего|своих|союзн|сокоманд|напарник|коллег|члена (своей|нашей)|сотрудник)|тимкил|team ?kill|${CUE.B}tk${CUE.E}`, tcue: `${CUE.B}тк${CUE.E}` }
            ),
            it(
                'approve',
                'TK — два и более убийства',
                'Игрок получит наказание: Warn. Нарушение пункта 2.15 правил сервера.',
                { key: 'тк2' }
            ),
            it(
                'approve',
                'SK — убийство на спавне',
                'Игрок получит наказание: Jail на 60 минут. Нарушение пункта 2.16 правил сервера.',
                { key: 'ск', cue: `${CUE.KILL}[а-я]*${CUE.near(30)}(спавн|респ|на выходе из|титульн)|спавн ?кил|spawn ?kill|на спавне|на респе|${CUE.B}sk${CUE.E}`, tcue: `${CUE.B}ск${CUE.E}` }
            ),
            it(
                'approve',
                'SK — два и более убийства',
                'Игрок получит наказание: Warn. Нарушение пункта 2.16 правил сервера.',
                { key: 'ск2' }
            ),
            it(
                'approve',
                'PG — PowerGaming',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.01 правил сервера.',
                { key: 'пг', cue: `пауэр|павер|power ?gam|${CUE.B}(пг|pg)${CUE.E}|одной рукой|(отыгр|рп)[а-я]*${CUE.near(40)}(нереальн|невозможн|супер ?сил)` }
            ),
            it(
                'approve',
                'MG — MetaGaming',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 2.18 правил сервера.',
                { key: 'мг', cue: `метагейм|мета ?гейм|meta ?gam|${CUE.B}(мг|mg)${CUE.E}|(в ic|в ик|в рп)[- ]?чат[а-я]*${CUE.near(40)}(скин|донат|вирт|админ|репорт|ooc)` }
            ),
            it(
                'approve',
                'NonRP поведение',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.01 правил сервера.',
                { key: 'нрп', cue: `non[ -]?rp|нон ?рп|н[ео]н?[ -]?рп|${CUE.B}(нрп|nrp)${CUE.E}|неадекват|по крыш[ае]м?|на крыш[ае] (машин|авто|транспорт)|по столам`,
                    // «нон рп обман» — обман с нарушением RP, это п. 2.05, а не NonRP-поведение
                    cut: `(non[ -]?rp|нон ?рп|н[ео]н?[ -]?рп|нрп|nrp|n[ -]rp)[ -]*(обман|obman|обм${CUE.E}|кидал|кидок|скам|развод)[а-я]*` }
            ),
            it(
                'approve',
                'NonRP вождение',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.03 правил сервера.',
                { key: 'вожд', cue: `вожден|ездил|встречк|дрифт|(nonrp|нрп|нонрп|non rp) ?(drive|вожд|езд)|езд[аеуы]|авари` }
            ),
            it(
                'approve',
                'Поля на рабочем транспорте',
                'Игрок получит наказание: Jail на 60 минут. Нарушение пункта 2.47 правил сервера.',
                { key: 'поля', cue: 'по полю|по полям' }
            ),
            it(
                'approve',
                'Рабочий транспорт в личных целях',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.11 правил сервера.',
                { key: 'раб', cue: 'рабоч(ий|ем) (транспорт|машин)|фракционн(ый|ом) транспорт' }
            ),
            it(
                'approve',
                'Уход от RP',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.02 правил сервера.',
                { key: 'уход', cue: `уход[а-я]* от (рп|rp)|${CUE.B}урп${CUE.E}|ушел от (рп|rp|отыгр)|вышел (из|с) игры|ливнул|ливает|${CUE.B}лив(ал|ну)|${CUE.B}офф${CUE.E}|отключился|релог|перезашел|(ушел|убежал|забежал)${CUE.near(20)}(в интерьер|в инт|в зз|в зелен)`,
                    // «вышел из игры» после сделки — это обман, а не уход от RP
                    less: `${CUE.B}(обман|кинул|кидал|скам|развод)|obman|не отдал|не передал` }
            ),
            it(
                'approve',
                'Уход от RP — Warn',
                'Игрок получит наказание: Warn. Нарушение пункта 2.02 правил сервера.',
                { key: 'уходв' }
            ),
            it(
                'approve',
                'Уход от задержания',
                'Игрок получит наказание: Warn. Нарушение пункта 2.02 правил сервера.',
                { key: 'задерж', cue: `(при|во время|от) (задержан|арест)[а-я]*${CUE.near(30)}(вышел|ливнул|офф|ушел|релог|перезаш|афк)|(вышел|ливнул|офф|релог|перезаш)[а-я]*${CUE.near(40)}(задерж|арест|наручник|кпз|тюрьм)|от задержания|от ареста|ушел в афк` }
            ),
            it(
                'approve',
                'Помеха RP-процессу',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.01 правил сервера.',
                { key: 'помеха', cue: 'помех|мешал' }
            ),
            it(
                'approve',
                'Помеха игрокам (перекрытие)',
                'Игрок получит наказание: блокировка аккаунта на 3 дня. Нарушение пункта 2.04 правил сервера.',
                { key: 'перекр', cue: 'перекрыл|перекрыт|перекрывал|загородил|загораживал|перегородил|не давал (проехать|пройти)|заблокировал (проезд|проход|дорог)' }
            ),
            it(
                'approve',
                'AFK без ESC',
                'Игрок получит наказание: Kick. Нарушение пункта 2.07 правил сервера.',
                { key: 'афк', cue: 'афк|afk' }
            ),
            it(
                'approve',
                'Аморальные действия',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.08 правил сервера.',
                { key: 'аморал', cue: 'аморал|домогал|приставал|пошл|сексуал|изнасил|трахал|раздевал' }
            ),
            it(
                'approve',
                'Обман в /do',
                'Игрок получит наказание: Jail на 30 минут. Нарушение пункта 2.10 правил сервера.',
                {
                    key: 'обмандо',
                    cue: '(^|[^а-яa-z])/?do([^а-яa-z]|$).*(обман|соврал)|(обман|соврал).*(^|[^а-яa-z])/?do([^а-яa-z]|$)'
                }
            ),
            it(
                'approve',
                'Обман / мошенничество',
                'Игрок получит наказание: бессрочная блокировка аккаунта (PermBan). Нарушение пункта 2.05 правил сервера. Разблокировка — только после возврата имущества.',
                { key: 'обман', cue: `обман|obman|о[ьъ]ман|${CUE.B}обм${CUE.E}|кинул|кидал|кидок|развел|развод|скам|scam|мошен|наеб|(обмен|обменял|трейд|продал|купил)${CUE.near(80)}(нет|не было|пропал|не (получил|отдал|передал|пришл)|ничего не)|(взял|получил|забрал)${CUE.near(20)}(деньг|вирт|машин|скин|вещ)${CUE.near(30)}(ливнул|вышел|офф|ушел|пропал|скрылся|не отдал|ничего не)|не отдал|не передал`,
                    // «попытка обмана» — отдельный, более мягкий ответ
                    cut: `(попыт|пыта)[а-я]*${CUE.near(25)}(обман|obman|скам|кин|развест|развод)[а-я]*` }
            ),
            it(
                'approve',
                'Попытка обмана',
                'Игрок получит наказание: блокировка аккаунта на 15 дней. Нарушение пункта 2.05 правил сервера.',
                { key: 'попобман', cue: `(попыт|пыта)[а-я]*${CUE.near(25)}(обман|obman|скам|кин|развест|развод)|хотел[а-я]* (обмануть|кинуть|развести|заскамить)` }
            ),
            it(
                'approve',
                'Долг не возвращён',
                'Игрок получит наказание: блокировка аккаунта на 30 дней. Нарушение пункта 2.57 правил сервера.',
                { key: 'долг', cue: 'долг(?!о)|в долг|занял (у|деньг|мне)|не вернул|займ' }
            ),
            it(
                'approve',
                'Долг больше 5 млн',
                'Игрок получит наказание: бессрочная блокировка аккаунта (PermBan). Нарушение пункта 2.57 правил сервера.',
                { key: 'долг5' }
            ),
            it(
                'approve',
                'Слив склада',
                'Игрок получит наказание: блокировка аккаунта на 30 дней. Нарушение пункта 2.09 правил сервера.',
                { key: 'склад', cue: `склад|(слил|слив|выгнал|кикнул|исключил)[а-я]*${CUE.near(30)}(всех|из семьи|ресурс|патрон|материал)` }
            ),
            it(
                'approve',
                'Помеха медиа-лицам',
                'Игрок получит наказание: блокировка аккаунта на 7 дней. Нарушение пункта 2.12 правил сервера.',
                { key: 'стрим', cue: 'стрим|блогер|ютубер' }
            ),
            it(
                'approve',
                'Оскорбление',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.03 правил сервера.',
                { key: 'оск', cue: CUE.INS, cut: `${CUE.KININS}|${CUE.POLITINS}`,
                    // если упомянуты родные — точнее «упоминание родных»
                    less: `${CUE.KININS}|${CUE.KINMENT}` }
            ),
            it(
                'approve',
                'Токсичность в IC-чате',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.24 правил сервера.',
                { key: 'токс', cue: 'токсич|токсик|униж|издевал' }
            ),
            it(
                'approve',
                'Упоминание родных',
                'Игрок получит наказание: Mute на 300 минут. Нарушение пункта 3.04 правил сервера.',
                { key: 'родня', cue: CUE.KINMENT, tcue: CUE.KIN,
                    // оскорбили родных — это уже блокировка, а не «упоминание»
                    nocue: CUE.KININS }
            ),
            it(
                'approve',
                'Оскорбление родных',
                'Игрок получит наказание: блокировка аккаунта на 7 дней. Нарушение пункта 3.04 правил сервера.',
                { key: 'родняб', cue: CUE.KININS }
            ),
            it(
                'approve',
                'OOC-угрозы',
                'Игрок получит наказание: Mute на 120 минут. Нарушение пункта 2.37 правил сервера.',
                { key: 'угроз', cue: 'угрож|угроз' }
            ),
            it(
                'approve',
                'Угрозы жизни и здоровью',
                'Игрок получит наказание: блокировка аккаунта на 7 дней. Нарушение пункта 2.37 правил сервера.',
                { key: 'угрозб', cue: `(угрож|угроз|обещал)[а-я]*${CUE.near(40)}(жизн|здоров|убь|убит|зареж|вычисл|в реал|irl|в жизни|по (ip|айпи)|деанон|сват|родн|близк)|вычисл[а-я]*${CUE.near(20)}(по (ip|айпи)|в реал|адрес)|найд[а-я]* (тебя|меня) в (реал|жизни)` }
            ),
            it(
                'approve',
                'Оскорбление администрации',
                'Игрок получит наказание: Mute на 180 минут. Нарушение пункта 2.54 правил сервера.',
                { key: 'оскадм', cue: `(оскорб|обозвал|послал|оск|унизил|обмат|материл|обматюк|покрыл)[а-я]*${CUE.near(5)}(администратор|админ|адм|модер|следящ|хелпер)|(админ|адм|администраци)[а-я]*${CUE.near(5)}(клоун|идиот|дебил|дурак|урод|долбо)` }
            ),
            it(
                'approve',
                'Капс / флуд',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пунктов 3.02 / 3.05 правил сервера.',
                { key: 'флуд', cue: `капс|caps|флуд|${CUE.B}спам|(одно и то же|одинаков[а-я]*|повторяющ[а-я]*|повторял)${CUE.near(30)}(сообщ|писал|текст)` }
            ),
            it(
                'approve',
                'Злоупотребление символами',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.06 правил сервера.',
                { key: 'симв', cue: 'символ|знак[а-я]* (препин|вопрос|восклиц)' }
            ),
            it(
                'approve',
                'Транслит',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.20 правил сервера.',
                { key: 'трансл', cue: 'транслит|латиниц' }
            ),
            it(
                'approve',
                'Политика / религия в чате',
                'Игрок получит наказание: Mute на 180 минут. Нарушение пункта 3.18 правил сервера.',
                { key: 'полит', cue: CUE.POLIT }
            ),
            it(
                'approve',
                'Объявления в госучреждении',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.22 правил сервера.',
                { key: 'объяв', cue: `объявлен[а-я]*${CUE.near(40)}(больниц|мэри|госуч|правительств|полиц|фсб|армии)|(в|из) (больниц|мэри|правительств)[а-я]*${CUE.near(40)}(продам|куплю|объявлен)` }
            ),
            it(
                'approve',
                'Мат в VIP-чате',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.23 правил сервера.',
                { key: 'вип', cue: 'вип|vip' }
            ),
            it(
                'approve',
                'Музыка в голосовом чате',
                'Игрок получит наказание: Mute на 60 минут. Нарушение пункта 3.14 правил сервера.',
                { key: 'музыка', cue: 'музык|песн' }
            ),
            it(
                'approve',
                'Посторонние шумы',
                'Игрок получит наказание: Mute на 30 минут. Нарушение пункта 3.16 правил сервера.',
                { key: 'шум', cue: 'шум|орал|кричал|визжал|перебивал' }
            ),
            it(
                'approve',
                'Изменение голоса',
                'Игрок получит наказание: Mute на 60 минут. Нарушение пункта 3.19 правил сервера.',
                { key: 'голос', cue: 'голосов(ой|ую) (прог|измен)|(менял|изменял|изменени[а-я]*) голос|войс ?чейнджер|voice ?chang' }
            ),
            it(
                'approve',
                'Деструктив против проекта',
                'Игрок получит наказание: Mute на 300 минут. Нарушение пункта 2.40 правил сервера.',
                { key: 'дестр', cue: `деструктив|призыва[а-я]*${CUE.near(20)}(покинуть|уйти|не играть)|(сервер|проект)[а-я]* (говно|помойк|умер|сдох|мертв)` }
            ),
            it(
                'approve',
                'Реклама',
                'Игрок получит наказание: блокировка аккаунта на 7 дней. Нарушение пункта 2.31 правил сервера.',
                { key: 'рекл', cue: 'реклам|пиар|(другой|сторонн[а-я]*|свой) (сервер|проект)',
                    // «реклама промо» — это промокоды, п. 3.21
                    cut: `реклам[а-я]*${CUE.near(25)}${CUE.B}пром(о|ик)[а-я]*|${CUE.B}пром(о|ик)[а-я]*${CUE.near(25)}реклам[а-я]*` }
            ),
            it(
                'approve',
                'Реклама промокодов',
                'Игрок получит наказание: блокировка аккаунта на 15 дней. Нарушение пункта 3.21 правил сервера.',
                { key: 'промо', cue: `${CUE.B}пром(о|ик)|бонус ?код` }
            ),
            it(
                'approve',
                'Выдавал себя за администратора',
                'Игрок получит наказание: блокировка аккаунта на 7 дней и чёрный список сервера. Нарушение пункта 3.10 правил сервера.',
                { key: 'фейк', cue: `выдавал себя|выдает себя|представил(ся|ась)${CUE.near(10)}(администратор|админ)|притвор|(писал|сказал|говорил)${CUE.near(10)}что (он )?(админ|администратор)|фейк[а-я]* админ` }
            ),
            it(
                'approve',
                'Обман командами',
                'Игрок получит наказание: блокировка аккаунта на 15 дней. Нарушение пункта 3.11 правил сервера.',
                { key: 'команд', cue: '/pay|/sellmycar|введи(те)? /' }
            ),
            it(
                'approve',
                'Слив в глобальный чат',
                'Игрок получит наказание: бессрочная блокировка аккаунта (PermBan). Нарушение пункта 3.08 правил сервера.',
                { key: 'слив', cue: `(слив|слил)[а-я]*${CUE.near(40)}(глобал|в чат|/gov|рац|в общий)|(глобал|в общ[а-я]* чат)[а-я]*${CUE.near(40)}(слив|слил)` }
            ),
            it(
                'approve',
                'Продажа / покупка валюты',
                'Игрок получит наказание: бессрочная блокировка аккаунта (PermBan) с обнулением аккаунта и занесением в чёрный список проекта. Нарушение пункта 2.28 правил сервера.',
                { key: 'валюта', cue: `продаж[а-я]* вирт|(прода|куп)[а-я]*${CUE.near(10)}вирт|вирт[а-я]*${CUE.near(15)}за (рубл|реал|деньг|донат)|за реальные|за рубли` }
            ),
            it(
                'approve',
                'Задержание в казино / на аукционе',
                'Игрок получит наказание: Warn. Нарушение пункта 2.50 правил сервера.',
                { key: 'казино', cue: 'казино|аукцион' }
            ),
            it(
                'approve',
                'Неадекватные аксессуары',
                'Игрок получит наказание: обнуление аксессуаров. Нарушение пункта 2.52 правил сервера.',
                { key: 'акс', cue: 'аксессуар' }
            ),
            it(
                'approve',
                'Запрещённое название',
                'Игрок получит наказание: принудительная смена названия. Нарушение пункта 2.53 правил сервера.',
                { key: 'назв', cue: `назван[а-я]*${CUE.near(20)}(семь|бизнес|компан)|(семь|бизнес|компан)[а-я]*${CUE.near(20)}назван` }
            ),
            it(
                'approve',
                'Ник не по правилам',
                'Игрок получит наказание: устное замечание и смена никнейма. Нарушение пунктов 4.06–4.08 правил сервера.',
                { key: 'никнрп', cue: 'нрп ник|nonrp ник|ник[а-я]* (не по правил|не рп|нрп|nonrp|не по формат)' }
            ),
            it(
                'approve',
                'Оскорбительный ник',
                'Игрок получит наказание: бессрочная блокировка аккаунта (PermBan). Нарушение пункта 4.09 правил сервера.',
                { key: 'никоск', cue: `(оскорбительн|матерн|нецензурн)[а-я]* ник|ник[а-я]*${CUE.near(10)}(с мат|оскорб|матерн)` }
            ),
            it(
                'approve',
                'Передача имущества между аккаунтами',
                'Игрок получит наказание: Warn. Нарушение пункта 4.05 правил сервера.',
                { key: 'перед', cue: 'твинк|передал (дом|бизнес|азс|машин)' }
            ),
            it(
                'approve',
                'Ущерб экономике',
                'Игрок получит наказание: блокировка аккаунта на 30 дней. Нарушение пункта 2.30 правил сервера.',
                { key: 'эконом', cue: 'раздава' }
            ),
            it(
                'approve',
                'Злоупотребление нарушениями',
                'Игрок получит наказание: блокировка аккаунта на 7 дней. Нарушение пункта 2.39 правил сервера.',
                { key: 'злоуп' }
            ),
            it(
                'approve',
                'Стороннее ПО / читы',
                'Игрок получит наказание: блокировка аккаунта на 30 дней. Нарушение пункта 2.22 правил сервера.',
                { key: 'чит', cue: `${CUE.B}чит(ы|ов|ам|ами|ах|ер[а-я]*|ак[а-я]*|ил|ит|ует|ерит|ерил)?${CUE.E}|софт|${CUE.B}(аим|aim)(бот|bot)?${CUE.E}|${CUE.B}(вх|wh)${CUE.E}|сторон+[а-я]* (по|програм|софт|клиент)|использовани[а-я]* (по|софт|чит)|фулл ?(тык|хед|хэд)|${CUE.B}тыки|не промахива|через стен|телепорт|спидхак|speed ?hack|fly ?hack|${CUE.B}флай|airbrake|аирбрейк|макрос|клео|cleo|сквозь стен|летал по|бессмерт|god ?mode` }
            ),
            it(
                'approve',
                'Читы — PermBan',
                'Игрок получит наказание: бессрочная блокировка аккаунта (PermBan). Нарушение пункта 2.22 правил сервера.',
                { key: 'читпб' }
            ),
            it(
                'approve',
                'Багоюз',
                'Игрок получит наказание: Warn. Нарушение пункта 2.21 правил сервера.',
                { key: 'баг', cue: `${CUE.B}баг(?!аж)|багоюз|bug ?use` }
            ),
            it(
                'approve',
                'Багоюз — блокировка',
                'Игрок получит наказание: блокировка аккаунта на 15 дней. Нарушение пункта 2.21 правил сервера.',
                { key: 'багбан' }
            ),
            it(
                'approve',
                'Багоюз анимации',
                'Игрок получит наказание: Jail на 120 минут. Нарушение пункта 2.55 правил сервера.',
                { key: 'сбив', cue: `сбив|анимац|темп[а-я]* стрельб|${CUE.B}(\\+с|\\+c|\\+ц|плюс ?ц)${CUE.E}` }
            ),
            it(
                'deny',
                'Нет доказательств',
                'Нет доказательств.',
                { key: 'нд', hint: 'noproof' }
            ),
            it(
                'deny',
                'Недостаточно доказательств',
                'Недостаточно доказательств.',
                { key: 'недост' }
            ),
            it(
                'deny',
                'Нужны тайм-коды',
                'Нет тайм-кодов: видео длиннее 3 минут.',
                { key: 'тайм', hint: 'timecode' }
            ),
            it(
                'deny',
                'Доказательства обрезаны',
                'Доказательства обрезаны.',
                { key: 'обрез' }
            ),
            it('deny', 'Нет /time', 'На доказательствах нет /time.', {
                key: 'тайм2'
            }),
            it('deny', 'Нарушений не выявлено', 'Нарушений со стороны игрока нет.', {
                key: 'нн'
            }),
            it(
                'deny',
                'Срок подачи истёк',
                'Срок подачи жалобы (72 часа) истёк.',
                { key: 'срок', hint: 'late' }
            ),
            it(
                'deny',
                'Жалоба от третьего лица',
                'Жалобы от третьих лиц не принимаются.',
                { key: '3л', hint: 'thirdparty' }
            ),
            it(
                'deny',
                'Неверный ник нарушителя',
                'Ник нарушителя указан неверно.',
                { key: 'ник' }
            ),
            it(
                'deny',
                'Доказательства не на хостинге',
                'Доказательства нужно загрузить на хостинг (YouTube, Imgur, Яндекс Диск).',
                { key: 'хост' }
            ),
            it('deny', 'Игрок уже наказан', 'Игрок уже наказан за это нарушение.', {
                key: 'уже',
                cue: 'уже (наказан|получил|сидит)'
            }),
            it(
                'deny',
                'Не по форме',
                'Жалоба не по форме. Форма — в закреплённой теме раздела.',
                { key: 'форма', hint: 'form' }
            ),
            it(
                'review',
                'Запрошен ответ нарушителя',
                'Запрошено объяснение у второй стороны.',
                { key: 'запрос', open: true }
            ),
            it(
                'deny',
                'Нужна видеозапись',
                'Нужна видеозапись ситуации.',
                { key: 'фрапс', hint: 'screens' }
            ),
            it(
                'deny',
                'Доказательства отредактированы',
                'Доказательства отредактированы.',
                { key: 'ред' }
            ),
            it(
                'deny',
                'Плохое качество',
                'Доказательства плохого качества.',
                { key: 'кач' }
            ),
            it(
                'deny',
                'Ссылки не открываются',
                'Ссылки на доказательства не открываются.',
                { key: 'ссыл', hint: 'deadlink' }
            ),
            it(
                'deny',
                'Доказательства из соцсетей',
                'Доказательства из соцсетей не принимаются.',
                { key: 'соц', hint: 'social' }
            ),
            it(
                'deny',
                'Это в обжалования',
                'Для снижения наказания обратитесь в раздел «Обжалование наказаний».',
                { key: 'вобж', cue: 'снизить|снять наказ|согласен с наказ|обжал' }
            )
        ]
    },
    {
        id: 'admins',
        name: 'Жалобы на администрацию',
        match: 'жалоб[аы]? на (администрац|админ)',
        kind: 'complaint',
        items: [
            it(
                'approve',
                'Администратор будет наказан',
                'Администратор получит наказание.',
                { key: 'адмнак' }
            ),
            it('approve', 'Проведена беседа', 'С администратором будет проведена беседа.', {
                key: 'беседа'
            }),
            it('approve', 'Наказание будет снято', 'Наказание будет снято.', {
                key: 'снять'
            }),
            it('deny', 'Наказание выдано верно', 'Наказание выдано верно.', { key: 'верно' }),
            it('deny', 'Нарушений не выявлено', 'Нарушений со стороны администратора нет.', {
                key: 'нн'
            }),
            it(
                'deny',
                'Нет доказательств',
                'Нет доказательств.',
                { key: 'нд', hint: 'noproof' }
            ),
            it('deny', 'Не по форме', 'Жалоба не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it(
                'review',
                'Запрошен ответ администратора',
                'Запрошено объяснение у администратора.',
                { key: 'запрос', open: true }
            ),
            it(
                'close',
                'Не является администратором',
                'Игрок не является администратором.',
                { key: 'неадм' }
            ),
            it(
                'approve',
                'Беседа без снятия наказания',
                'Наказание остаётся в силе.',
                { key: 'беседа2' }
            ),
            it(
                'watched',
                'Администратор снят',
                'Администратор снят с должности.',
                { key: 'снят', tail: 'Рассмотрено.' }
            ),
            it(
                'deny',
                'Прошло больше 48 часов',
                'Срок подачи жалобы (48 часов) истёк.',
                { key: 'срок', hint: 'late' }
            ),
            it('deny', 'Нет /time', 'На доказательствах нет /time.', {
                key: 'тайм2'
            }),
            it(
                'deny',
                'Жалоба от третьего лица',
                'Жалобу подаёт только наказанный игрок.',
                { key: '3л', hint: 'thirdparty' }
            ),
            it(
                'deny',
                'Нужна видеозапись',
                'Нужна видеозапись ситуации.',
                { key: 'фрапс', hint: 'screens' }
            ),
            it(
                'deny',
                'Запись обрезана',
                'Запись обрезана.',
                { key: 'обрез' }
            ),
            it(
                'deny',
                'Доказательства отредактированы',
                'Доказательства отредактированы.',
                { key: 'ред' }
            ),
            it(
                'deny',
                'Плохое качество',
                'Доказательства плохого качества.',
                { key: 'кач' }
            ),
            it(
                'deny',
                'Ссылки не открываются',
                'Ссылки на доказательства не открываются.',
                { key: 'ссыл', hint: 'deadlink' }
            ),
            it(
                'deny',
                'Доказательства из соцсетей',
                'Доказательства из соцсетей не принимаются.',
                { key: 'соц', hint: 'social' }
            ),
            it(
                'deny',
                'Нужен скриншот блокировки',
                'Приложите скриншот окна блокировки.',
                { key: 'бан', hint: 'ban' }
            ),
            it(
                'deny',
                'Наказание от тех. специалиста',
                'Наказание выдано техническим специалистом. Обратитесь в раздел жалоб на технических специалистов.',
                { key: 'втех', cue: 'тех[.]? ?спец|техническ' }
            ),
            it(
                'deny',
                'Это в обжалования',
                'Для снижения наказания обратитесь в раздел «Обжалование наказаний».',
                { key: 'вобж', cue: 'снизить|согласен с наказ|обжал' }
            )
        ]
    },
    {
        id: 'leaders',
        name: 'Жалобы на лидеров',
        match: 'жалоб[аы]? на (лидер|руковод)',
        kind: 'complaint',
        items: [
            it('approve', 'Лидер будет наказан', 'Лидер получит наказание.', {
                key: 'лиднак'
            }),
            it('approve', 'Беседа с лидером', 'С лидером будет проведена беседа.', { key: 'беседа' }),
            it('deny', 'Нарушений не выявлено', 'Нарушений со стороны лидера нет.', { key: 'нн' }),
            it(
                'deny',
                'Нет доказательств',
                'Нет доказательств.',
                { key: 'нд', hint: 'noproof' }
            ),
            it(
                'deny',
                'Внутренний конфликт организации',
                'Вопрос решается руководством организации.',
                { key: 'внутр' }
            ),
            it(
                'review',
                'Запрошен ответ лидера',
                'Запрошено объяснение у лидера.',
                { key: 'запрос', open: true }
            )
        ]
    },
    {
        id: 'agents',
        name: 'Жалобы на агентов поддержки',
        match: 'агент|поддержк',
        kind: 'complaint',
        items: [
            it(
                'approve',
                'Агент будет наказан',
                'Агент поддержки получит наказание.',
                { key: 'агнак' }
            ),
            it('approve', 'Беседа с агентом', 'С агентом поддержки будет проведена беседа.', {
                key: 'беседа'
            }),
            it('approve', 'Агент будет снят', 'Агент поддержки будет снят с должности.', { key: 'снят' }),
            it('deny', 'Нарушений не выявлено', 'Агент поддержки ответил верно.', {
                key: 'нн'
            }),
            it(
                'deny',
                'Нет доказательств',
                'Нет доказательств.',
                { key: 'нд', hint: 'noproof' }
            ),
            it('deny', 'Не по форме', 'Жалоба не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it(
                'review',
                'Запрошен ответ агента',
                'Запрошено объяснение у агента поддержки.',
                { key: 'запрос', open: true }
            )
        ]
    },
    {
        id: 'points',
        name: 'Обменник баллов (агенты поддержки)',
        // в разделе агентов поддержки: тема обменника — только этот набор, без жалоб на агентов
        only: true,
        match: 'обменник|обмен\\S*\\s+балл|балл\\S*\\s+(?:на|обмен)|магазин\\s+балл',
        kind: 'app',
        items: [
            it(
                'approve',
                'Одобрено',
                'Ваша заявка на обмен баллов рассмотрена. Обмен будет произведён в ближайшее время, баллы спишутся с вашего счёта. Благодарим за работу в команде поддержки.',
                { key: 'од' }
            ),
            it('deny', 'Недостаточно баллов', 'На вашем счёте недостаточно баллов для выбранного обмена. Накопите необходимое количество и подайте заявку повторно.', {
                key: 'мало'
            }),
            it('deny', 'Неверно указан баланс', 'Указанное в заявке количество баллов не совпадает с действительным.', { key: 'баланс' }),
            it('deny', 'Нет в списке обмена', 'Выбранной награды нет в списке обмена. Актуальный список — в первом сообщении темы.', { key: 'нет' }),
            it('deny', 'Неверная стоимость', 'Стоимость в заявке указана неверно. Актуальные цены — в первом сообщении темы.', { key: 'цена' }),
            it('deny', 'Не по форме', 'Заявка составлена не по форме. Форма — в первом сообщении темы.', { key: 'форма', hint: 'form' }),
            it('deny', 'Повторная заявка', 'Заявка на этот обмен уже была рассмотрена ранее.', { key: 'повтор' }),
            it('deny', 'Подаёт не агент поддержки', 'Обмен баллов доступен только действующим агентам поддержки.', { key: 'неаг' })
        ]
    },
    {
        id: 'unpun',
        name: 'Снятие наказаний (агенты поддержки)',
        match: 'сняти\\S*\\s+наказани|снять\\s+наказани',
        only: true,
        kind: 'app',
        items: [
            it('approve', 'Наказание снято', 'Ваше наказание снято. Баллы за снятие будут списаны согласно таблице.', { key: 'снято' }),
            it('deny', 'Не прошло время', 'С момента получения наказания прошло недостаточно времени. Подайте заявку повторно, когда пройдёт минимальный срок.', { key: 'рано' }),
            it('deny', 'Недостаточно баллов', 'На вашем счёте недостаточно баллов для снятия наказания.', { key: 'мало' }),
            it(
                'deny',
                'Строгий выговор — через задание',
                'Строгий выговор снимается только через задание от Главного Следящего или его Заместителя. Для получения задания обратитесь в личные сообщения КАП/ЗКАП.',
                { key: 'строг' }
            ),
            it('deny', 'Наказание не найдено', 'Указанное наказание не найдено. Проверьте вид, дату и время получения наказания.', { key: 'нет' }),
            it('deny', 'Не по форме', 'Заявка составлена не по форме. Форма — в первом сообщении темы.', { key: 'форма', hint: 'form' }),
            it('deny', 'Повторная заявка', 'Заявка на снятие этого наказания уже была рассмотрена ранее.', { key: 'повтор' })
        ]
    },
    {
        id: 'appeals',
        name: 'Обжалования',
        match: 'обжалов',
        kind: 'appeal',
        items: [
            it('approve', 'Наказание снято', 'Наказание снято.', {
                key: 'снято'
            }),
            it('approve', 'Наказание снижено', 'Наказание снижено.', {
                key: 'сниж'
            }),
            it('deny', 'Наказание выдано верно', 'Наказание выдано верно.', {
                key: 'верно'
            }),
            it('deny', 'Не подлежит обжалованию', 'Наказание не подлежит обжалованию.', { key: 'непод' }),
            it('deny', 'Подаёт не владелец', 'Обжалование подаёт только владелец аккаунта.', { key: 'влад' }),
            it('deny', 'Нет доказательств', 'Нет доказательств.', {
                key: 'нд',
                hint: 'noproof'
            }),
            it('deny', 'Не по форме', 'Обжалование не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it(
                'review',
                'Запрошены доказательства',
                'Запрошены доказательства у администратора.',
                { key: 'запрос' }
            ),
            it(
                'review',
                'Прикрепите ВКонтакте',
                'Прикрепите ссылку на страницу ВКонтакте.',
                { key: 'вк', open: true, hint: 'novk' }
            ),
            it(
                'review',
                'Смена ника — разбан на 24 часа',
                'Аккаунт разблокирован на 24 часа: смените ник и пришлите доказательство в эту тему. Иначе блокировка вернётся без права обжалования.',
                {
                    key: 'ник',
                    open: true,
                    cue: 'смен[а-я]* ник|ник[а-я]* смен|оскорбительн[а-я]* ник|запрещенн[а-я]* ник|рп ник'
                }
            ),
            it('deny', 'Не готовы снизить', 'Оснований для снижения наказания нет.', {
                key: 'неснизим'
            }),
            it(
                'deny',
                'Сначала верните имущество',
                'Обжалование за обман рассматривается только после возврата имущества. Подаёт пострадавший.',
                { key: 'обман', cue: 'обман|вернул|верну|компенс|ущерб' }
            ),
            it(
                'deny',
                'Уже минимальное наказание',
                'Наказание уже минимальное.',
                { key: 'мин' }
            ),
            it(
                'deny',
                'Доказательства из соцсетей',
                'Доказательства из соцсетей не принимаются.',
                { key: 'соц', hint: 'social' }
            ),
            it(
                'deny',
                'Не согласны — в жалобы',
                'При несогласии с наказанием подайте жалобу на администратора.',
                { key: 'вжб', cue: 'не соглас|несправедлив|ошибочн|ни за что|без причины' }
            )
        ]
    },
    {
        id: 'apps',
        name: 'Заявки на должность',
        match: 'заявк',
        kind: 'app',
        items: [
            it(
                'approve',
                'Заявка одобрена',
                'Свяжитесь с руководством в игре.',
                { key: 'ок' }
            ),
            it(
                'approve',
                'Одобрено — собеседование',
                'Время собеседования будет назначено руководством.',
                { key: 'соб' }
            ),
            it(
                'deny',
                'Ссылки не открываются',
                'Ссылки на скриншоты не открываются.',
                { key: 'ссыл', hint: 'deadlink' }
            ),
            it('deny', 'Нет /time на скриншотах', 'На скриншотах нет /time.', {
                key: 'тайм'
            }),
            it('deny', 'Не подходит по уровню', 'Не хватает уровня или игрового стажа.', {
                key: 'лвл'
            }),
            it(
                'deny',
                'Проблемы с мед. картой / лицензиями',
                'Мед. карта или лицензии не подходят.',
                { key: 'мед' }
            ),
            it('deny', 'Есть активные наказания', 'Есть активное наказание.', {
                key: 'нак'
            }),
            it(
                'deny',
                'Слабая мотивация',
                'Мотивация раскрыта слишком коротко.',
                { key: 'мотив', hint: 'short' }
            ),
            it('deny', 'Не по форме', 'Заявка не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it('review', 'Заявка на рассмотрении', 'Заявка на рассмотрении.', { key: 'рас' })
        ]
    },
    {
        id: 'staff',
        name: 'Жалобы на состав организации',
        match: 'жалоб[аы]? на (старш[а-я]* |младш[а-я]* )?(состав|сотрудник)',
        kind: 'complaint',
        items: [
            it('approve', 'Выговор сотруднику', 'Сотрудник получит выговор.', {
                key: 'выговор'
            }),
            it('approve', 'Сотрудник понижен', 'Сотрудник будет понижен.', {
                key: 'пониж'
            }),
            it('approve', 'Сотрудник уволен', 'Сотрудник будет уволен.', { key: 'увол' }),
            it(
                'approve',
                'Беседа с сотрудником',
                'С сотрудником будет проведена беседа.',
                { key: 'беседа' }
            ),
            it(
                'deny',
                'Нарушений не выявлено',
                'Нарушений устава нет.',
                {
                    key: 'нн'
                }
            ),
            it(
                'deny',
                'Нет доказательств',
                'Нет доказательств.',
                { key: 'нд', hint: 'noproof' }
            ),
            it(
                'deny',
                'Нужна видеозапись',
                'Нужна видеозапись ситуации.',
                { key: 'фрапс', hint: 'screens' }
            ),
            it('deny', 'Нет /time', 'На доказательствах нет /time.', {
                key: 'тайм2'
            }),
            it(
                'deny',
                'Срок подачи истёк',
                'Срок подачи жалобы истёк.',
                { key: 'срок', hint: 'late' }
            ),
            it('deny', 'Жалоба от третьего лица', 'Жалобы от третьих лиц не принимаются.', {
                key: '3л',
                hint: 'thirdparty'
            }),
            it(
                'deny',
                'Не сотрудник организации',
                'Игрок не состоит в организации.',
                { key: 'несотр' }
            ),
            it('deny', 'Не по форме', 'Жалоба не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it(
                'review',
                'Запрошено объяснение сотрудника',
                'Запрошено объяснение у сотрудника.',
                { key: 'запрос', open: true }
            ),
            it(
                'cur',
                'Передано следящим',
                '',
                { key: 'след', tail: 'Передано следящим за организацией.' }
            )
        ]
    },
    {
        id: 'reports',
        name: 'Рапорты организации',
        match: '^(?!.*жалоб).*(рапорт|младший состав|старший состав|личный кабинет)',
        kind: 'any',
        items: [
            it(
                'approve',
                'Рапорт одобрен',
                'Обратитесь к руководству в игре.',
                { key: 'рап' }
            ),
            it(
                'approve',
                'Звание присвоено',
                'Звание будет присвоено.',
                { key: 'звание' }
            ),
            it(
                'approve',
                'Принят на стажировку',
                'Вы приняты на стажировку.',
                { key: 'стаж' }
            ),
            it(
                'approve',
                'Восстановлен в звании',
                'Звание будет восстановлено.',
                { key: 'восст' }
            ),
            it('approve', 'Перевод одобрен', 'Перевод одобрен.', {
                key: 'перевод'
            }),
            it('approve', 'Взыскание снято', 'Взыскание снято.', {
                key: 'взыск'
            }),
            it('approve', 'Сотрудник будет наказан', 'Сотрудник получит взыскание.', {
                key: 'сотрнак'
            }),
            it(
                'deny',
                'Не выполнены требования',
                'Требования для рапорта не выполнены.',
                { key: 'треб' }
            ),
            it(
                'deny',
                'Мало отыгранного времени',
                'Недостаточно отыгранного времени.',
                { key: 'время' }
            ),
            it('deny', 'Нет мест', 'Свободных мест нет.', {
                key: 'мест'
            }),
            it('deny', 'Есть взыскание', 'Есть действующее взыскание.', {
                key: 'есть'
            }),
            it('deny', 'Нарушений не выявлено', 'Нарушений устава нет.', {
                key: 'нн'
            }),
            it('deny', 'Не по форме', 'Рапорт не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it('review', 'Рапорт на рассмотрении', 'Рапорт на рассмотрении.', { key: 'рас' })
        ]
    },
    {
        id: 'bio',
        name: 'RP-биографии',
        match: 'биограф',
        kind: 'bio',
        items: [
            it('approve', 'Биография одобрена', 'Требования соблюдены.', { key: 'ок' }),
            it(
                'deny',
                'Мало информации',
                'Биография слишком короткая.',
                { key: 'мало', hint: 'short' }
            ),
            it('deny', 'Много ошибок', 'Много ошибок в тексте.', { key: 'ошиб' }),
            it('deny', 'Копирование', 'Биография скопирована из другого источника.', { key: 'копи' }),
            it('deny', 'Несоответствие дат и возраста', 'Даты не сходятся с возрастом персонажа.', {
                key: 'даты'
            }),
            it(
                'deny',
                'Нереалистичный сюжет',
                'Нереалистичный сюжет.',
                { key: 'нереал' }
            ),
            it('deny', 'Не по форме', 'Биография не по форме. Форма — в закреплённой теме раздела.', {
                key: 'форма',
                hint: 'form'
            }),
            it('review', 'Биография на рассмотрении', 'Биография на рассмотрении.', { key: 'рас' })
        ]
    },
    {
        id: 'rps',
        name: 'RP-ситуации',
        match: '(rp|рп)[\\s-]*ситуац',
        kind: 'rps',
        items: [
            it('approve', 'RP-ситуация одобрена', 'Требования соблюдены.', { key: 'ок' }),
            it('deny', 'Не по форме', 'RP-ситуация не по форме. Форма — в закреплённой теме раздела.', { key: 'форма', hint: 'form' }),
            it('deny', 'Название темы не по форме', 'Название темы должно быть по форме «[Краткое название события] Событие».', { key: 'назв' }),
            it('deny', 'Нет скриншотов или видео', 'RP-ситуацию должны сопровождать скриншоты или видеоматериалы с места событий.', { key: 'скрин', hint: 'noproof' }),
            it('deny', 'Нет ссылки на исходные материалы', 'В конце RP-ситуации нужна ссылка на исходные материалы, где видны RP-отыгровки.', { key: 'исход' }),
            it('deny', 'OOC-информация', 'В RP-ситуации должна быть только внутриигровая информация; на скриншотах — без OOC и интерфейса.', { key: 'оос' }),
            it('deny', 'Неправдоподобно', 'RP-ситуация должна быть правдоподобной и реалистичной, без сверхъестественных явлений.', { key: 'нереал' }),
            it('deny', 'Много ошибок', 'RP-ситуация должна быть составлена грамотно, с соблюдением правил орфографии и пунктуации.', { key: 'ошиб' }),
            it('deny', 'Шрифт', 'Минимальный размер шрифта — 15. Разрешённые шрифты: Verdana, Times New Roman.', { key: 'шрифт' }),
            it('deny', 'Копирование', 'Запрещено копировать чужие RP-ситуации.', { key: 'копи' }),
            it('deny', 'Противоречит логике', 'RP-ситуация противоречит игровой логике и здравому смыслу.', { key: 'логик' }),
            it('review', 'На доработку', '{cursor}\n\nНа внесение изменений даётся 24 часа. Если тема не будет исправлена за это время, она будет отказана.', { key: 'дораб' }),
            it('review', 'На рассмотрении', 'RP-ситуация на рассмотрении.', { key: 'рас' })
        ]
    },
    {
        id: 'org',
        name: 'Неофициальные RP-организации',
        match: 'неофиц|(rp|рп)[\\s-]*организац',
        kind: 'org',
        items: [
            it('approve', 'Организация одобрена', 'Требования соблюдены. Тема закреплена — лидер обязан публиковать отчёты о деятельности.', { key: 'ок' }),
            it('deny', 'Не по форме', 'Заявка не по форме. Форма — в закреплённой теме раздела.', { key: 'форма', hint: 'form' }),
            it('deny', 'Название темы не по форме', 'Название темы должно быть по шаблону «Неофициальная RP организация [Название]».', { key: 'назв' }),
            it('deny', 'Меньше 3 участников', 'Минимальный состав для создания неофициальной RP-организации — 3 человека.', { key: 'сост' }),
            it('deny', 'Нет фото или видео', 'Заявка на организацию должна сопровождаться фото- или видеоматериалами.', { key: 'фото', hint: 'noproof' }),
            it('deny', 'Госфракция', 'Запрещено создавать организации в форме государственных фракций.', { key: 'гос' }),
            it('deny', 'Нарушающая деятельность', 'Организация не может вести деятельность, нарушающую правила проекта.', { key: 'наруш' }),
            it('deny', 'Нет одобренной биографии лидера', 'Лидер должен иметь одобренную RP-биографию.', { key: 'био' }),
            it('deny', 'Нет истории или деятельности', 'Организация должна иметь чёткий род деятельности и свою историю.', { key: 'истор' }),
            it('deny', 'Копирование', 'Запрещено копировать чужие организации и воссоздавать ранее распущенные.', { key: 'копи' }),
            it('deny', 'Шрифт и грамотность', 'Описание должно быть грамотным и читабельным. Минимальный размер шрифта — 15. Разрешённые шрифты: Verdana, Times New Roman.', { key: 'шрифт' }),
            it('close', 'Распущена (нет отчётов)', 'В течение недели в теме не было активности от лидера — организация распущена, тема закрывается.', { key: 'расп' }),
            it('review', 'На доработку', '{cursor}\n\nНа внесение изменений даётся 24 часа. Если тема не будет исправлена за это время, она будет отказана.', { key: 'дораб' }),
            it('review', 'На рассмотрении', 'Заявка на рассмотрении.', { key: 'рас' })
        ]
    }
];

// паки пользователя, при первом запуске копия стандартных
const Packs = {
    _v: null,
    all() {
        if (this._v) return this._v;
        const saved = Store.get('packs', null);
        this._v = Array.isArray(saved) && saved.length ? saved : this.fresh();
        // сверка со стандартными ответами нужна только после обновления скрипта: на обычной странице не пишем ~30 КБ в хранилище
        if (saved && saved.length && Store.get('packsSyncV', '') === BRAND.version) return this._v;
        // разделы, появившиеся в обновлении; удалённые пользователем не возвращаем
        const seen = Store.get('packsSeen', null) || this._v.map(p => p.id);
        const fresh = this.fresh().filter(p => !seen.includes(p.id) && !this._v.some(x => x.id === p.id));
        if (fresh.length) {
            this._v.push(...fresh);
            Store.set('packs', this._v);
        }
        Store.set('packsSeen', [...new Set(seen.concat(DEFAULT_PACKS.map(p => p.id)))]);
        // передача: старые названия → новые, без дублей; текст «Ожидайте ответа…» убран — пишется только «Передано …»
        if (!Store.get('transferV2', false)) {
            const RENAME = [
                ['Передано тех. специалисту', 'Передано техническому специалисту'],
                ['Передано Главному Администратору', 'Передано Главному администратору'],
                ['Передано Команде Проекта', 'Передано Команде проекта']
            ];
            this._v.forEach(p => {
                RENAME.forEach(([from, to]) => {
                    const old = p.items.find(x => x.title === from);
                    if (!old) return;
                    const dup = p.items.find(x => x.title === to && x !== old);
                    const hidden = Settings.get().hiddenItems || [];
                    // копия под новым названием из 1.10.14: свою правку в ней не теряем
                    const dupEdited = dup && !['', 'Ожидайте ответа в этой теме.'].includes(String(dup.text || '').trim());
                    if (dup && dupEdited) {
                        p.items = p.items.filter(x => x !== old);
                        return;
                    }
                    if (dup) {
                        p.items = p.items.filter(x => x !== dup);
                        // старый был скрыт, а копия видна — значит, пользуется копией: ответ оставляем видимым
                        if (hidden.includes(old.id) && !hidden.includes(dup.id))
                            Settings.patch(x => (x.hiddenItems = x.hiddenItems.filter(id => id !== old.id)));
                    }
                    old.title = to;
                });
                p.items.forEach(x => {
                    if (TRANSFER_VERDICTS.includes(x.verdict) && String(x.text || '').trim() === 'Ожидайте ответа в этой теме.') x.text = '';
                });
            });
            Store.set('packs', this._v);
            Store.set('transferV2', true);
        }
        // то же для отдельных ответов внутри существующих разделов
        const sig = (pid, it) => pid + '::' + it.title;
        const allSigs = DEFAULT_PACKS.flatMap(p => p.items.map(i => sig(p.id, i)));
        const seenItems = Store.get('itemsSeen', null);
        if (seenItems) {
            let added = 0;
            DEFAULT_PACKS.forEach(dp => {
                const mine = this._v.find(p => p.id === dp.id);
                if (!mine) return;
                dp.items.forEach(i => {
                    if (seenItems.includes(sig(dp.id, i)) || mine.items.some(x => x.title === i.title)) return;
                    const copy = Object.assign(JSON.parse(JSON.stringify(i)), { id: dp.id + '-' + U.uid() });
                    // рядом с ответами того же вердикта, а не в конце списка
                    let at = -1;
                    mine.items.forEach((x, n) => {
                        if (x.verdict === copy.verdict) at = n;
                    });
                    if (at >= 0) mine.items.splice(at + 1, 0, copy);
                    else mine.items.push(copy);
                    added++;
                });
            });
            if (added) Store.set('packs', this._v);
        }
        Store.set('itemsSeen', [...new Set((seenItems || []).concat(allSigs))]);
        // тексты стандартных ответов, которые пользователь не менял, обновляем до новой версии
        const prevTexts = Store.get('defaultTexts', {});
        // итоговые строки стандартных ответов прошлой версии: свою строку пользователя при обновлении текста не трогаем
        const prevTails = Store.get('defaultTails', null);
        let updated = 0;
        DEFAULT_PACKS.forEach(dp => {
            const mine = this._v.find(p => p.id === dp.id);
            if (!mine) return;
            dp.items.forEach(d => {
                const prev = prevTexts[sig(dp.id, d)];
                const own = mine.items.find(x => x.title === d.title);
                if (own && prev !== undefined && own.text === prev && own.text !== d.text) {
                    own.text = d.text;
                    // вместе с текстом стандартного ответа обновляется и его итоговая строка, если она тоже стандартная
                    const k = sig(dp.id, d);
                    const stdTail = prevTails ? (own.tail || '') === (prevTails[k] || '') : own.tail === undefined;
                    if (stdTail) {
                        if (d.tail !== undefined) own.tail = d.tail;
                        else delete own.tail;
                    }
                    updated++;
                }
                // у неизменённых ответов обновляем и подсказку для подбора
                if (own && own.text === d.text && (own.cue || '') !== (d.cue || '')) {
                    if (d.cue) own.cue = d.cue;
                    else delete own.cue;
                    updated++;
                }
            });
        });
        Store.set(
            'defaultTexts',
            Object.fromEntries(DEFAULT_PACKS.flatMap(p => p.items.map(i => [sig(p.id, i), i.text])))
        );
        Store.set(
            'defaultTails',
            Object.fromEntries(DEFAULT_PACKS.flatMap(p => p.items.map(i => [sig(p.id, i), i.tail || ''])))
        );
        // деловой стиль итоговых строк: «Передали …» → «Передано …» (свои строки не трогаем)
        if (!Store.get('tailsBiz', false)) {
            this._v.forEach(p =>
                p.items.forEach(x => {
                    if (typeof x.tail === 'string' && /^Передали /.test(x.tail)) {
                        x.tail = x.tail.replace(/^Передали /, 'Передано ');
                        updated++;
                    }
                })
            );
            Store.set('tailsBiz', true);
        }
        // строгие формулировки передачи в шаблонах
        if (!Store.get('tailsStrict', false)) {
            this._v.forEach(p =>
                p.items.forEach(x => {
                    if (typeof x.tail === 'string' && strictTail(x.tail) !== x.tail) {
                        x.tail = strictTail(x.tail);
                        updated++;
                    }
                })
            );
            Store.set('tailsStrict', true);
        }
        // раздел для агентов поддержки убран
        if (!Store.get('dropSupport', false)) {
            this._v = this._v.filter(p => p.id !== 'support');
            Store.set('dropSupport', true);
            updated++;
        }
        if (updated) Store.set('packs', this._v);
        Store.set('packsSyncV', BRAND.version);
        return this._v;
    },
    // ответы, после которых автор должен дописать в теме: тему не закрываем
    keepsOpen(item) {
        if (item.open) return true;
        return DEFAULT_PACKS.some(p => p.items.some(d => d.open && d.title === item.title));
    },
    // пакеты из файла: только ожидаемые поля и типы
    clean(list) {
        const str = v => (typeof v === 'string' ? v : '');
        return (Array.isArray(list) ? list : [])
            .filter(p => p && typeof p === 'object' && str(p.id))
            .map(p => ({
                id: str(p.id),
                name: str(p.name) || 'Без названия',
                match: str(p.match),
                kind: str(p.kind) || 'any',
                items: (Array.isArray(p.items) ? p.items : [])
                    .filter(i => i && typeof i === 'object' && str(i.title))
                    .map(i => {
                        const out = {
                            id: str(i.id) || p.id + '-' + U.uid(),
                            verdict: VERDICTS[i.verdict] ? i.verdict : 'none',
                            title: str(i.title),
                            text: str(i.text)
                        };
                        if (str(i.key)) out.key = str(i.key);
                        if (typeof i.tail === 'string') out.tail = i.tail;
                        if (str(i.hint)) out.hint = str(i.hint);
                        if (str(i.cue)) out.cue = str(i.cue);
                        if (i.open === true) out.open = true;
                        return out;
                    })
            }));
    },
    fresh() {
        return JSON.parse(JSON.stringify(DEFAULT_PACKS)).map(p => {
            p.items.forEach(i => {
                i.id = p.id + '-' + U.uid();
            });
            return p;
        });
    },
    save() {
        Store.set('packs', this._v);
        Bus.emit('packs');
    },
    reset() {
        this._v = this.fresh();
        this.save();
    },
    find(id) {
        return this.all().find(p => p.id === id);
    },
    // стандартная версия ответа (если он есть в наборе по умолчанию)
    defaultOf(pack, item) {
        const dp = DEFAULT_PACKS.find(p => p.id === pack.id);
        return (dp && dp.items.find(i => i.title === item.title)) || null;
    },
    isEdited(pack, item) {
        const d = this.defaultOf(pack, item);
        return (
            !!d &&
            (d.text !== item.text ||
                d.verdict !== item.verdict ||
                (d.tail || '') !== (item.tail || '') ||
                (d.key || '') !== (item.key || ''))
        );
    },
    // ответ создан или изменён пользователем
    isMine(pack, item) {
        return !this.defaultOf(pack, item) || this.isEdited(pack, item);
    },
    item(id) {
        for (const p of this.all()) {
            const i = p.items.find(x => x.id === id);
            if (i) return { pack: p, item: i };
        }
        return null;
    },
    // паки под текущую страницу (без «Общих»)
    detect(text) {
        const t = U.norm(text);
        return this.all().filter(p => {
            if (!p.match) return false;
            try {
                return new RegExp(p.match, 'i').test(t);
            } catch {
                return false;
            }
        });
    }
};

// счётчик использований ответов
const Usage = {
    _v: Store.get('usage', {}),
    bump(id) {
        // перечитываем: счётчики других вкладок не затираются
        this._v = Store.get('usage', {}) || {};
        this._v[id] = (this._v[id] || 0) + 1;
        Store.set('usage', this._v);
    },
    count(id) {
        return this._v[id] || 0;
    }
};

// Действующие правила и окно просмотра (RulesView): общие правила серверов, RP-биографии, RP-ситуации, неофициальные RP-организации.
// Текст — с форумных тем (раздел «Правила серверов»); для общих правил учтены все правки «Было → Стало».
// Пункт: n — номер, text — формулировка, pun — наказание (несколько через « / »), notes — примечания: «Пример: …», «Примечание: …», «Исключение: …».
// Без n — строка без номера (термин, поле формы, критерий): title — заголовок, text — пояснение.
const RULES = {
    general: {
        title: 'Общие правила серверов',
        since: 'Действуют с 04.04.2026 · изменения от 14.11.2026',
        sections: [
        {
            title: 'Общая информация — основное положение',
            items: [
            { n: '1.01', text: 'BLACK RUSSIA — это многопользовательский проект для мобильных устройств на платформах "Android" и "iOS", в котором каждый игрок может выбрать подходящую себе роль и наслаждаться игровым процессом вместе с тысячами других игроков. Наша основная цель — это создание максимально комфортных игровых условий для всех пользователей.' },
            { n: '1.02', text: 'Вы автоматически соглашаетесь со всеми установленными правилами и обязуетесь их соблюдать в полной мере при регистрации своего игрового аккаунта на любом из серверов проекта.' },
            { n: '1.03', text: 'Правила действуют на всех игроков, независимо от их игрового статуса на проекте.', notes: [
                'Исключение: медийные личности проекта (для них составлен внутренний неразглашаемый регламент, который содержит в себе определенные штрафные и дисциплинарные санкции).'
            ] },
            { n: '1.04', text: 'Общие правила серверов могут подвергаться изменениям или корректировкам от ответственного лица. Подобные действия извещаются под темой в виде сообщения.' }
            ]
        },
        {
            title: 'Терминология',
            items: [
            { title: 'Устное замечание', text: '— устное замечание / предупреждение со стороны администратора, чтобы игрок обратил на это внимание и начал исправлять допущенную ошибку.' },
            { title: 'Kick', text: '— отключение игрока от сервера.' },
            { title: 'Mute', text: '— блокировка доступа к использованию текстового чата.' },
            { title: 'Voice mute', text: '— блокировка доступа к использованию голосового чата.' },
            { title: 'Jail', text: '— изоляция игрока в специально отведенном месте.' },
            { title: 'Warn', text: '— предупреждение игроку, которое накладывает определенные временные ограничения.', notes: [
                'Примечание: при получении предупреждения игрок автоматически увольняется из фракции, если он в ней состоял, а также накладывается временное ограничение на вступление во все фракции сроком на 10 дней. По истечению 10 дней игрок может вступить во фракцию, но предупреждение остается. При накоплении 3 предупреждений аккаунт автоматически блокируется сроком на 10 дней.'
            ] },
            { title: 'Ban', text: '— блокировка игрового аккаунта.' },
            { title: 'PermBan', text: '— бессрочная блокировка игрового аккаунта (навсегда).' },
            { title: 'Report Mute', text: '— блокировка использования функции подачи жалоб и вопросов (/report).' },
            { title: 'Обнуление аккаунта', text: '— сброс всего имущества игрока.', notes: [
                'Примечание: удаление всех денежных средств, номера телефона, скина персонажа, транспорта (включая номерные знаки), недвижимости, транспортной или строительной компании, бизнеса, АЗС, расформирование семьи, полная очистка инвентаря.'
            ] },
            { title: 'Зона повышенной криминальной активности (DM зона)', text: '— это территория, на которой регулярно, ежедневно происходят массовые перестрелки между игроками (например, магазин 24/7 при въезде в Арзамас).' },
            { title: 'Махинации', text: '— это грубые нарушения одного или нескольких правил проекта, повлёкшие за собой наказание игрока.', notes: [
                'Примечание: под грубыми нарушениями понимаются действия игрока, за которые предусмотрена как временная, так и перманентная блокировка аккаунта.',
                'Пример: игрок приобретает игровую валюту на одном аккаунте и передаёт её на другой свой аккаунт (например, через багажник автомобиля), тем самым нарушая несколько правил проекта, что приводит к блокировке за махинации.'
            ] },
            { title: 'Чёрный список проекта (ЧСП)', text: '— перечень игроков, которым запрещён доступ ко всем ресурсам проекта, за исключением игровых бесед, а также официального форума и Discord серверов.' }
            ]
        },
        {
            title: 'Правила игрового процесса',
            items: [
            { n: '2.01', text: 'Запрещено поведение, нарушающее нормы Role Play процессов', pun: 'Jail 30 минут', notes: [
                'Примечание: ездить на крышах транспортных средств, целенаправленная помеха в проведении различных собеседований и так далее.'
            ] },
            { n: '2.02', text: 'Запрещено целенаправленно уходить от RP (Role Play) процесса все различными способами', pun: 'Jail 30 минут / Warn', notes: [
                'Примечание: выходить из игры для избежание смерти, полное игнорирование отыгровок другого игрока, которые так или иначе могут коснуться Вашего персонажа. Уходить в интерьер или зеленую зону во время перестрелки с целью избежать смерти или уйти от RP процесса.',
                'Примечание: запрещено выходить из игры, уходить в AFK или намеренно провоцировать смерть своего персонажа с целью избежать задержания, ареста или тюремного заключения. Обычная погоня и попытка скрыться игровыми способами не считаются уходом от RP процесса | Warn / При повторном нарушении - Ban 3 дня'
            ] },
            { n: '2.03', text: 'Запрещён NonRP Drive — вождение любого транспортного средства в невозможных для него условиях, а также вождение в неправдоподобной манере', pun: 'Jail 30 минут', notes: [
                'Пример: намеренное создание аварийных ситуаций при передвижении. Передвижение по полям на любом транспорте, за исключением кроссовых мотоциклов и внедорожников.',
                'Исключение: передвижение по полям на начальном скутере не запрещено.'
            ] },
            { n: '2.04', text: 'Запрещены действия, создающие существенные помехи для других игроков или препятствующие игровому процессу', pun: 'Ban 3 дня (по согласованию с ГА, ЗГА)', notes: [
                'Пример: перекрытие транспортными средствами зоны сражения или прохода к ней, в результате которого другие игроки не имеют возможности попасть в зону.',
                'Примечание: использование транспортных средств в качестве преграды, укрытия или защиты не запрещено, при условии, что такие действия не приводят к фактической невозможности или существенному затруднению доступа других игроков к зоне сражения.',
                'Примечание: указанный пример не является единственным. Данный пункт правил может быть применен и за другие действия, создающие существенные помехи игровому процессу.'
            ] },
            { n: '2.05', text: 'Запрещены любые OOC-обманы и их попытки, а также любые IC-обманы с нарушением Role Play правил и логики', pun: '15–30 дней / PermBan', notes: [
                'Примечание: после IC договорённости получить денежные средства и сразу же выйти из игры с целью обмана игрока, или же, договорившись через OOC-чат (/n), точно так же получить денежные средства и сразу же выйти из игры, и аналогичные ситуации с игровыми ценностями.',
                'Примечание: разблокировка игрового аккаунта нарушителя будет возможна только в случае возврата полной суммы причинённого ущерба либо непосредственно самого имущества, которое было украдено. Способ возврата определяется обманутой стороной. Возврат имущества осуществляется без моральной компенсации.',
                'Примечание: перманентная блокировка выдаётся только по факту совершённого обмана. В случае попытки обмана, если он не был завершён и пострадавшая сторона не понесла ущерба, выдаётся временная блокировка.'
            ] },
            { n: '2.07', text: 'Запрещено нахождение в AFK без включенного ESC, создающее помеху другим игрокам', pun: 'Kick', notes: [
                'Примечание: созданием помехи считается уход в AFK на дороге, в дверном проёме, у метки вызова транспорта и т.п.'
            ] },
            { n: '2.08', text: 'Запрещена любая форма аморальных действий сексуального характера в сторону игроков', pun: 'Jail 30 минут / Warn', notes: [
                'Исключение: обоюдное согласие обеих сторон.'
            ] },
            { n: '2.09', text: 'Запрещено сливать склад фракции / семьи путем взятия большого количества ресурсов или превышая допустимый лимит, установленный лидером', pun: 'Ban 15 - 30 дней / PermBan', notes: [
                'Примечание: в описании семьи должны быть указаны условия взаимодействия со складом. Если лидер семьи предоставил неограниченный доступ к складу и забыл снять его, администрация не несет ответственности за возможные последствия. Жалобы по данному пункту правил принимаются только от лидера семьи.',
                'Примечание: исключение всех или части игроков из состава семьи без ведома лидера также считается сливом.'
            ] },
            { n: '2.10', text: 'Запрещено в любой форме обманывать в /do, даже если это в дальнейшем негативно скажется на Вашем игровом персонаже', pun: 'Jail 30 минут / Warn' },
            { n: '2.11', text: 'Запрещено использование рабочего или фракционного транспорта в личных целях', pun: 'Jail 30 минут' },
            { n: '2.12', text: 'Запрещена помеха в работе блогеров, стримеров (медиа лиц), которые находятся на официальном сотрудничестве с проектом', pun: 'Ban 7 дней', notes: [
                'Пример: спам в чат оскорблениями и провокационными сообщениями, мешая работе блогера в проведении трансляции и взаимодействии с аудиторией.',
                'Пример: игрок умышленно убивает стримера в игре, создавая помеху в процессе стрима.'
            ] },
            { n: '2.13', text: 'Запрещен DB (DriveBy) — намеренное убийство / нанесение урона без веской IC причины на любом виде транспорта', pun: 'Jail 60 минут', notes: [
                'Исключение: разрешается на территории проведения мероприятия по захвату упавшего семейного контейнера.'
            ] },
            { n: '2.15', text: 'Запрещен TK (Team Kill) — убийство члена своей или союзной фракции, организации без наличия какой-либо IC причины', pun: 'Jail 60 минут / Warn (за два и более убийства)' },
            { n: '2.16', text: 'Запрещен SK (Spawn Kill) — убийство или нанесение урона на титульной территории любой фракции / организации, на месте появления игрока, а также на выходе из закрытых интерьеров и около них', pun: 'Jail 60 минут / Warn (за два и более убийства)' },
            { n: '2.18', text: 'Запрещён MG (MetaGaming) — использование OOCинформации, которую ваш персонаж никак не мог получить в ICпроцессе', pun: 'Mute 30 минут', notes: [
                'Исключение: За однократное использование знаков «?» или «!», «))», а также отдельных слов (например, «скин», «донат», «вирты» и др.) в IC-чате, наказание не применяется.'
            ] },
            { n: '2.19', text: 'Запрещён DM (DeathMatch) — убийство или нанесение урона без веской IC-причины', pun: 'Jail 90 минут', notes: [
                'Примечание: разрешено нанесение урона в целях защиты или при конфликте между игроками, обязательно иметь видеодоказательства в случае наказания администрацией.',
                'Примечание: запрещен DM или умышленный таран игроков с целью создания им препятствий, выполняющих системную работу (например, дальнобойщик, водитель автобуса, водолаз) | Ban 3 дня',
                'Исключение: конфликт между игроками в игровом процессе, территории криминальных организаций, согласованные дуэли между игроками (если они не создают помеху другим игрокам), зона повышенной криминальной активности',
                'Примечание: на территориях повышенной криминальной активности допускается DM без IC-причины, однако:\n• запрещено создавать помехи игрокам, не вовлечённым в конфликт;\n• запрещён целенаправленный урон случайным игрокам (в том числе проезжающим мимо);\n• администрация оставляет за собой право вводить дополнительные ограничения или полностью приостанавливать действие зоны при поступлении массовых жалоб или выявлении злоупотреблений.'
            ] },
            { n: '2.20', text: 'Запрещен Mass DM (Mass DeathMatch) — убийство или нанесение урона без веской IC причины трем игрокам и более', pun: 'Warn / Ban 3 - 7 дней' },
            { n: '2.21', text: 'Запрещено пытаться обходить игровую систему или использовать любые баги сервера', pun: 'Warn / Ban 15 - 30 дней / PermBan (по согласованию с ГА, ЗГА, руководством тех. специалистов)', notes: [
                'Примечание: под игровой системой подразумеваются функции и возможности, которые реализованы в игре для взаимодействия между игроками, а также взаимодействия игроков с функциями, у которых есть свое конкретное предназначение.',
                'Пример: аптечка предназначена для пополнения уровня здоровья, доступна всем игрокам по фиксированной цене в любом магазине. Но она не предназначена для перепродажи по завышенной цене для передачи виртуальной валюты между игроками;\nАксессуары предназначены для украшения внешнего вида персонажа, не предназначены для передачи виртуальной валюты между игроками;\nБанк и личные счета, система трейда предназначены для передачи денежных средств между игроками;\nТранспортное средство предназначено для передвижения игроков, не предназначено для передачи денег тем или иным способом, включая обмен с завышенными доплатами.',
                'Примечание: в зависимости от степени нарушения администратор может ограничиться выдачей предупреждения (warn) без применения блокировки. Каждая ситуация рассматривается индивидуально. При принятии решения администратор должен опираться на правила проекта и имеющиеся доказательства.'
            ] },
            { n: '2.22', text: 'Запрещено хранить / использовать / распространять стороннее программное обеспечение или иные средства, позволяющие получить преимущество над другими игроками, включая макросы (в том числе с эмуляторов)', pun: 'Ban 15–30 дней / PermBan', notes: [
                'Примечание: запрещено внесение любых изменений в оригинальные файлы игры.',
                'Исключение: разрешено изменение шрифта, его размера и длины чата (кол-во строк).',
                'Исключение: блокировка за включённый счётчик FPS не выдаётся.'
            ] },
            { n: '2.23', text: 'Запрещено скрывать от администрации ошибки игровых систем, а также распространять их игрокам', pun: 'Ban 15 - 30 дней / PermBan', notes: [
                'Пример: игрок, зная об ошибке, дающей преимущество, при обращении администрации вводит её в заблуждение, чтобы сохранить ошибку в тайне.'
            ] },
            { n: '2.24', text: 'Запрещено скрывать от администрации нарушителей или злоумышленников', pun: 'Ban 15 - 30 дней / PermBan + ЧС проекта' },
            { n: '2.25', text: 'Запрещены попытки или действия, которые могут навредить репутации проекта', pun: 'PermBan + ЧС проекта' },
            { n: '2.26', text: 'Запрещено намеренно наносить вред ресурсам проекта (игровые серверы, форум, официальные Discord-серверы и так далее)', pun: 'PermBan + ЧС проекта' },
            { n: '2.27', text: 'Запрещено распространение информации и материалов, непосредственно связанных с деятельностью администрации проекта, которые могут повлиять на работу и систему администрации', pun: 'PermBan + ЧС проекта', notes: [
                'Пример: публикация внутренней переписки администрации, использование и распространение внутренней информации, распространение видеозаписей, а также другие аналогичные действия.'
            ] },
            { n: '2.28', text: 'Запрещена покупка/продажа внутриигровой валюты за реальные деньги в любом виде', pun: 'PermBan с обнулением аккаунта + ЧС проекта', notes: [
                'Примечание: любые попытки купить или продать внутриигровую валюту, интересоваться этим у других игроков или обсуждать это – наказуемо.',
                'Примечание: нельзя обменивать донат валюту (например, рубли, пополненные через сайт) на игровые ценности и наоборот.',
                'Пример: пополнение донат-счёта другого игрока в обмен на игровую валюту или другие ценности запрещено.',
                'Примечание: продавать или обменивать игровые ценности, которые были куплены за донат-валюту, не запрещено.',
                'Исключение: покупка игровой валюты или ценностей через официальный сайт разрешена.'
            ] },
            { n: '2.30', text: 'Запрещено пытаться нанести ущерб экономике сервера', pun: 'Ban 15 - 30 дней / PermBan', notes: [
                'Пример: имея достаточное количество денег и имущества игрок начинает раздавать денежные средства и имущество другим игрокам.'
            ] },
            { n: '2.31', text: 'Запрещено рекламировать на серверах любые проекты, серверы, сайты, сторонние Discord-серверы, YouTube-каналы и тому подобное', pun: 'Ban 7 дней / PermBan', notes: [
                'Примечание: если игрок не использует глобальный чат, чтобы дать свои контактные данные для связи, это не будет являться рекламой.'
            ] },
            { n: '2.32', text: 'Запрещено введение в заблуждение, обман администрации на всех ресурсах проекта', pun: 'Ban 7 - 15 дней', notes: [
                'Пример: подделка доказательств, искажение информации в свою пользу, предоставление неполной информации о ситуации.',
                'Примечание: по решению руководства сервера может быть выдана перманентная блокировка как на аккаунт, с которого совершен обман, так и на все аккаунты нарушителя. | PermBan',
                'Примечание: за предоставление услуг по прохождению обзвонов на различные должности, а также за услуги, облегчающие процесс обзвона, может быть выдан чёрный список проекта | PermBan + ЧС проекта'
            ] },
            { n: '2.33', text: 'Запрещено пользоваться уязвимостью правил', pun: 'Ban 15 - 30 дней / PermBan', notes: [
                'Примечание: игрок объясняет свою невиновность тем, что какой-либо пункт правил недостаточно расписан, но вина очевидна. Либо его действия формально не нарушают конкретного пункта, но всё же наносят ущерб другим игрокам или игровой системе.',
                'Пример: игрок сознательно берёт долг через трейд, не планируя его возвращать, считая, что по правилам это не считается долгом и наказания не будет.'
            ] },
            { n: '2.37', text: 'Запрещены OOC-угрозы, в том числе и завуалированные, а также угрозы наказанием со стороны администрации', pun: 'Mute 120 минут / Ban 7 - 15 дней', notes: [
                'Примечание: блокировка аккаунта выдаётся в случае, если есть прямые угрозы жизни, здоровью игрока или его близким. По решению главного администратора может быть выдана перманентная блокировка.'
            ] },
            { n: '2.38', text: 'Запрещено распространять личную информацию игроков и их родственников', pun: 'Ban 15 - 30 дней / PermBan + ЧС проекта', notes: [
                'Примечание: распространение личной информации пользователя без его согласия запрещено.'
            ] },
            { n: '2.39', text: 'Злоупотребление нарушениями правил сервера', pun: 'Ban 7 - 15 дней', notes: [
                'Примечание: неоднократное (от шести и более) нарушение правил серверов, которые были совершены за прошедшие 7 дней, с момента проверки истории наказаний игрока.',
                'Примечание: наказания выданные за нарушения правил текстовых чатов, помеху (kick) не учитываются.',
                'Исключение: пункты правил: 2.54, 3.04 учитываются в качестве злоупотребления нарушениями правил серверов.',
                'Пример: было получено пять наказаний за DM, шестое будет злоупотреблением. Если было получено одно наказание за упоминание родных, два наказания за DB и два наказания за DM, следующее будет считаться злоупотреблением.'
            ] },
            { n: '2.40', text: 'Запрещены совершенно любые деструктивные действия по отношению к проекту: неконструктивная критика, призывы покинуть проект, попытки нарушить развитие проекта или любые другие действия, способные привести к помехам в игровом процессе', pun: 'Mute 300 минут / Ban 30 дней (Ban выдается по согласованию с главным администратором)' },
            { n: '2.42', text: 'Попытка продажи любого игрового имущества или игрового аккаунта за реальные деньги', pun: 'PermBan' },
            { n: '2.43', text: 'Запрещена продажа / обмен / покупка поощрительной составляющей от лица проекта, будь то бонус-код, либо промокод, который выдается безвозмездно игрокам в целях промоакций', pun: 'Mute 120 минут' },
            { n: '2.45', text: 'Команде проекта, а также главной администрации разрешено выдавать наказание на своё усмотрение, но каждое наказание согласовывается со специальной администрацией.', notes: [
                'Исключение: команда проекта может не согласовывать подобные действия со специальной администрацией.',
                'Примечание: специальная администрация может выдавать наказания на своё усмотрение.'
            ] },
            { n: '2.47', text: 'Запрещено передвигаться по полям на рабочем грузовом транспорте, если это не обусловлено игровым процессом данной работы', pun: 'Jail 60 минут', notes: [
                'Пример: курьер ПВЗ, дальнобойщик и инкассатор не имеют права сокращать маршрут через поля. В случае, если на них совершено нападение, они могут использовать поле для попытки скрыться от преследования. Сотрудники МЧС имеют право передвигаться по полям при необходимости оперативного выполнения своих задач.'
            ] },
            { n: '2.48', text: 'Запрещена продажа, передача, трансфер или покупка репутации семьи любыми способами, скрытие нарушителей, читеров лидером семьи.', pun: 'Обнуление рейтинга семьи / Ban 15 - 30 дней / Обнуление игрового аккаунта лидера семьи', notes: [
                'Примечание: сокрытие информации о продаже репутации семьи приравнивается к пункту правил 2.24.'
            ] },
            { n: '2.50', text: 'Запрещены задержания, аресты, а также любые действия со стороны игроков, состоящих во фракциях, в интерьере аукциона, казино, а также во время системных мероприятий', pun: 'Warn / Ban 10 дней', notes: [
                'Примечание: наказание в виде блокировки аккаунта выдается в том случае, если игрок из-за данного нарушения понес ущерб, например, потерял ставку в казино.'
            ] },
            { n: '2.52', text: 'Запрещено неадекватное использование аксессуаров: их неестественное расположение (создающее непристойные образы) или чрезмерное увеличение размера, мешающее игровому процессу (огромные объекты, закрывающие персонажа)', pun: 'Обнуление аксессуаров / обнуление аксессуаров + Jail 30 минут (при повторном нарушении)', notes: [
                'Пример: слишком большие аксессуары на голове персонажа, имитация гитарой половых органов и тому подобное.'
            ] },
            { n: '2.53', text: 'Запрещено устанавливать названия для внутриигровых ценностей (семей, бизнесов, компаний и др.) с использованием нецензурной лексики, оскорблений, слов политической или религиозной направленности', pun: 'Принудительная смена названия семьи / Ban 1 день / При повторном нарушении – обнуление бизнеса', notes: [
                'Примечание: к данному пункту также приравнивается использование названий, которые содержат:\n• Любые виды рекламы: названия букмекерских контор, казино и игорных платформ;\n• Бренды и сервисы: названия реально существующих корпораций и сервисов;\n• Наименования и обозначения («администрация», «администрация сервера», «admins team» и др.), которые могут вводить игроков в заблуждение и создавать видимость принадлежности к игровой администрации сервера.\n• Администрация оставляет за собой право ограничивать упоминание любых организаций, если их деятельность связана с насилием, экстремизмом или может вызывать конфликты между игроками.'
            ] },
            { n: '2.54', text: 'Запрещено неуважительное обращение, оскорбление, неадекватное поведение, угрозы в любом их проявлении по отношению к администрации в любом из чатов', pun: 'Mute 180 / 300 минут (при повторном нарушении)', notes: [
                'Пример: оформление жалобы в игре с текстом: «Идиоты, когда работать будете?», «Ждите снятия клоуны. Меня тут ДБшат, я 3 жалобы уже подал!!!!!!!!», «МОЗГИ ВКЛЮЧИТЕ, Я УВОЛЮ ВАС ЩА» и аналогичные ситуации, а также при взаимодействии с другими игроками.'
            ] },
            { n: '2.55', text: 'Запрещается багоюз, связанный с анимацией в любых проявлениях', pun: 'Jail 120 минут', notes: [
                'Примечание: наказание применяется в случаях, когда, используя ошибку, игрок получает преимущество перед другими игроками.',
                'Пример: если игрок, используя баг, убирает ограничение на использование оружия в зелёной зоне, сбивает темп стрельбы или быстро перемещается используя баг анимации.',
                'Исключение: разрешается использование сбива темпа стрельбы в войне за бизнес при согласии обеих сторон и с предварительным уведомлением следящего администратора в соответствующей беседе.',
                'Исключение: на семейных активностях (например, захват завода, фермы Гарели и т. п.), а также в зонах криминальной активности допускается сбив анимации стрельбы.'
            ] },
            { n: '2.57', text: 'Запрещается брать в долг игровые ценности и не возвращать их', pun: 'Ban 30 дней / permban', notes: [
                'Примечание: займ может быть осуществлен только через зачисление игровых ценностей на банковский счет, максимальный срок займа 30 календарных дней, если займ не был возвращен, аккаунт должника блокируется;',
                'Примечание: при невозврате игровых ценностей общей стоимостью менее 5 миллионов включительно аккаунт будет заблокирован на 30 дней, если более 5 миллионов, аккаунт будет заблокирован навсегда;',
                'Примечание: жалоба на игрока, который занял игровые ценности и не вернул в срок, подлежит рассмотрению только при наличии подтверждения суммы и условий займа в игровом процессе, меры в отношении должника могут быть приняты только при наличии жалобы и доказательств. Жалоба на должника подается в течение 10 дней после истечения срока займа. Договоры вне игры не будут считаться доказательствами.'
            ] }
            ]
        },
        {
            title: 'Игровые чаты',
            items: [
            { n: '3.02', text: 'Запрещено использование верхнего регистра (Caps Lock) при написании любого текста в любом чате', pun: 'Mute 30 минут', notes: [
                'Пример: "ПрОдАм", "куплю МАШИНУ".'
            ] },
            { n: '3.03', text: 'Любые формы оскорблений, издевательств, расизма, дискриминации, религиозной враждебности, сексизма в OOC чате запрещены', pun: 'Mute 30 минут' },
            { n: '3.04', text: 'Запрещено оскорбление или косвенное упоминание родных вне зависимости от чата (IC или OOC)', pun: 'Mute 300 минут / Ban 7 дней', notes: [
                'Примечание: термины «MQ», «rnq» расцениваются как упоминание родных.',
                'Исключение: если упоминание родных было совершено в ходе Role Play процесса и не содержало в себе прямого или завуалированного оскорбления.'
            ] },
            { n: '3.05', text: 'Запрещен флуд — 3 и более повторяющихся сообщений от одного и того же игрока', pun: 'Mute 30 минут' },
            { n: '3.06', text: 'Запрещено злоупотребление знаков препинания и прочих символов', pun: 'Mute 30 минут', notes: [
                'Пример: «???????», «!!!!!!!», «Дааааааааааааааааааааааа» и так далее.'
            ] },
            { n: '3.08', text: 'Запрещены любые формы «слива» посредством использования глобальных чатов', pun: 'PermBan' },
            { n: '3.10', text: 'Запрещена выдача себя за администратора, если игрок таковым не является', pun: 'Ban 7–15 дней + ЧС сервера', notes: [
                'Примечание: наказание за данное нарушение применяется в случае, если игрок, притворяясь администратором, пытается получить выгоду или преимущество в игровом процессе.',
                'Пример: игрок, представившись администратором, угрожает блокировкой аккаунта с целью снижения цены при покупке чего-либо.'
            ] },
            { n: '3.11', text: 'Запрещено введение игроков проекта в заблуждение путем злоупотребления командами', pun: 'Ban 15 - 30 дней / PermBan', notes: [
                'Примечание: /me чтобы поднять кошелек введите /pay 228 5000. Для продажи автомобиля введите /sellmycar id 2828 (счёт в банке) цена.'
            ] },
            { n: '3.12', text: 'Запрещено подавать репорт: написанный транслитом; не по теме (Offtop); написанный с включённым Caps Lock; содержащий нецензурную брань; повторяющий обращение, на которое уже был дан ответ', pun: 'Report Mute 30 минут', notes: [
                'Примечание: наказание за нарушение любого из вышеперечисленных пунктов может быть выдано с причиной «Оффтоп в репорт».'
            ] },
            { n: '3.14', text: 'Запрещено включать музыку в Voice Chat', pun: 'Mute 60 минут' },
            { n: '3.16', text: 'Запрещено создавать посторонние шумы или звуки', pun: 'Устное предупреждение / Mute 30 минут', notes: [
                'Примечание: посторонние звуки на фоне речи, мешающие взаимодействию игроков посредством голосового чата. Сильное искажение звука, исходящее из микрофона. Намеренно портить игру другим игрокам (кричать, перебивать).'
            ] },
            { n: '3.18', text: 'Запрещены любые споры, конфликты и обсуждения на политические, религиозные, расовые и национальные темы, а также провокация игроков к коллективному флуду и токсичным беспорядкам в любом из чатов', pun: 'Mute 180 минут' },
            { n: '3.19', text: 'Запрещено использование сторонних программ для изменения голоса', pun: 'Mute 60 минут' },
            { n: '3.20', text: 'Запрещено использование транслита в любом из чатов', pun: 'Mute 30 минут', notes: [
                'Пример: «Privet», «Kak dela», «Narmalna».'
            ] },
            { n: '3.21', text: 'Запрещается реклама промокодов в игре в любом виде во всех чатах', pun: 'Ban 15 дней', notes: [
                'Исключение: промокоды, предоставленные разработчиками, а также распространяемые через официальные ресурсы проекта; сообщения, которые содержат промокод и написаны по просьбе другого игрока.'
            ] },
            { n: '3.22', text: 'Запрещено публиковать любые объявления в помещениях государственных организаций вне зависимости от чата (IC или OOC)', pun: 'Mute 30 минут', notes: [
                'Пример: в помещении центральной больницы писать в чат: "Продам эксклюзивную шапку дешево!!!"'
            ] },
            { n: '3.23', text: 'Запрещено использование нецензурных слов, в том числе завуалированных и литературных в VIP чате', pun: 'Mute 30 минут' },
            { n: '3.24', text: 'Запрещено токсичное поведение в IC чате направленное на унижение чести и достоинства личности игрока. В частности, запрещены оскорбления, затрагивающие половую принадлежность, физические или речевые особенности, в том числе в завуалированной форме', pun: 'Устное предупреждение / Mute 30 минут', notes: [
                'Примечание: токсичным поведением считается если оно:\n• носит навязчивый и регулярный характер (не разовая реплика, а поток оскорблений);\n• не обусловлено игровым процессом (не имеет IC-логики или сильно выходит за её рамки);\n• сопровождается обильным использованием нецензурной лексики;\n• направлено на унижение личности, а не отыгрыш ситуации;\n• продолжается после реакции/предупреждения со стороны других игроков или администрации;\n• создает дискомфорт и мешают игровому процессу окружающих.'
            ] }
            ]
        },
        {
            title: 'Правила игровых аккаунтов',
            items: [
            { n: '4.01', text: 'Создавая игровой аккаунт на нашем проекте, игрок автоматически соглашается со всеми правилами проекта.' },
            { n: '4.02', text: 'Администрация сервера не несет ответственности за аккаунты игроков, а также за содержащиеся на них или утерянные материальные игровые ценности в случаях взлома, обмана, невнимательности и других аналогичных ситуаций. лицам' },
            { n: '4.03', text: 'Передача своего личного игрового аккаунта третьим лицам', pun: 'PermBan', notes: [
                'Примечание: передачей аккаунта является предоставление третьим лицам паролей, пин-кодов и данных, которые дают доступ к игровому аккаунту.'
            ] },
            { n: '4.04', text: 'Разрешается зарегистрировать максимально только три игровых аккаунта на сервере', pun: 'PermBan', notes: [
                'Примечание: блокировке подлежат все аккаунты созданные после третьего твинка.'
            ] },
            { n: '4.05', text: 'Запрещена передача либо трансфер игровых ценностей между игровыми аккаунтами либо серверами, а также в целях удержания имущества', pun: 'Warn / Ban 15 - 30 дней', notes: [
                'Пример: передать бизнес, АЗС, дом или любые другие игровые материальные ценности с одного аккаунта игрока на другой / используя свой твинк / договорившись заранее с игроком и иные способы удержания.',
                'Примечание: в зависимости от степени нарушения администратор может ограничиться выдачей предупреждения (warn) без применения блокировки. Каждая ситуация рассматривается индивидуально. При принятии решения администратор должен опираться на правила проекта и имеющиеся доказательства.',
                'Примечание: помимо указанных выше наказаний, по данному пункту может быть выдана перманентная блокировка на любой из аккаунтов, участвовавших в передаче. Выдача перманентной блокировки возможна только по согласованию с руководством сервера, если наказание выдаёт администратор, либо с руководством технических специалистов, если наказание выдаёт технический специалист.'
            ] },
            { n: '4.06', text: 'Никнейм игрового аккаунта должен быть в формате "Имя_Фамилия" на английском языке', pun: 'Устное замечание + смена игрового никнейма', notes: [
                'Пример: John_Scatman — это правильный Role Play игровой никнейм, в котором не содержится ошибок.',
                'Пример: _scatman_John — это неправильный Role Play игровой никнейм, в котором содержатся определенные ошибки.'
            ] },
            { n: '4.07', text: 'В игровом никнейме запрещено использовать более двух заглавных букв', pun: 'Устное замечание + смена игрового никнейма', notes: [
                'Примечание: одна заглавная буква в первой букве имени, вторая заглавная буква в первой букве фамилии, большего быть не может.',
                'Исключение: приставки к фамилиям, например: DeSanta, MacWeazy и так далее.'
            ] },
            { n: '4.08', text: 'Запрещено использовать никнейм, который не соответствует реальным именам и фамилиям и не несет в себе абсолютно никакой смысловой нагрузки', pun: 'Устное замечание + смена игрового никнейма', notes: [
                'Пример: Super_Man , Vlados_Vidos , Machine_Killer — это неправильные Role Play игровой никнеймы, в которых содержатся определенные ошибки.'
            ] },
            { n: '4.09', text: 'Запрещено использовать никнейм, содержащий в себе матерные слова или оскорбления (в том числе завуалированные), а также слова политической или религиозной направленности.', pun: 'Устное замечание + смена игрового никнейма / PermBan' },
            { n: '4.10', text: 'Запрещено создавать никнейм, повторяющий или похожий на существующие никнеймы игроков или администраторов по их написанию', pun: 'Устное замечание + смена игрового никнейма / PermBan', notes: [
                'Пример: подменять букву i на L и так далее, по аналогии.'
            ] },
            { n: '4.11', text: 'Владеть бизнесами разрешается с одного основного аккаунта', pun: 'Обнуление твинк аккаунта' },
            { n: '4.14', text: 'Запрещено, имея транспортную или строительную компанию, не проявлять активность в игре', pun: 'Обнуление компании без компенсации', notes: [
                'Примечание: если не заходить в игру в течение 5 дней, не чинить транспорт в ТК, не проявлять активность в СК – компания обнуляется автоматически.'
            ] },
            { n: '4.15', text: 'Запрещено создавать промокод, идентичный промокоду блогера проекта, а также любой промокод, который не относится к рефералу и имеет возможность пассивного заработка.', notes: [
                'Наказание: перманентная блокировка аккаунта или …'
            ] }
            ]
        }
        ]
    },
    bio: {
        title: 'Правила составления RP биографии',
        since: 'Редакция от 04.09.2025',
        sections: [
        {
            title: '1. Правила составления RP биографии',
            items: [
            { n: '1.1', text: 'Заголовок RP биографии должен быть составлен по следующей форме: Биография | Nick_Name' },
            { n: '1.2', text: 'Биография должна быть составлена реалистично — ваш персонаж не может обладать сверхспособностями.' },
            { n: '1.3', text: 'Запрещено составлять биографию существующих людей.', notes: [
                'Пример: биография Бреда Питта, Аль Капоне и т. д.'
            ] },
            { n: '1.4', text: 'Запрещено копировать чужие RP биографии.' },
            { n: '1.5', text: 'Биография должна быть читабельна и не содержать грамматических или орфографических ошибок.' },
            { n: '1.6', text: 'Шрифт биографии должен быть Times New Roman либо Verdana, минимальный размер — 15.' },
            { n: '1.7', text: 'В биографии должны присутствовать фотографии и иные материалы, относящиеся к истории вашего персонажа.' },
            { n: '1.8', text: 'Запрещено включать в биографию факторы, позволяющие нарушать правила сервера.', notes: [
                'Пример: в итогах игрок описывает, что его персонаж стал психически больным и теперь убивает всех, кого видит.'
            ] },
            { n: '1.9', text: 'Минимальный объём RP биографии — 200 слов, максимальный — 600.' },
            { n: '1.10', text: 'В биографии не должно быть логических противоречий.', notes: [
                'Пример: в пункте «Возраст» вы указываете, что вам 16 лет, а дальше описываете, что окончили университет, открыли свой бизнес и зарабатываете миллионы рублей.'
            ] }
            ]
        },
        {
            title: 'Форма подачи RP биографии',
            items: [
            { title: 'Имя и фамилия персонажа:', text: 'укажите полное имя (можно придумать необычное, но реалистичное).' },
            { title: 'Пол:', text: 'мужской / женский.' },
            { title: 'Возраст:', text: 'реалистичный возраст, соответствующий опыту и занятиям персонажа.' },
            { title: 'Национальность:', text: 'укажите страну или народ, к которому принадлежит персонаж.' },
            { title: 'Образование:', text: 'опишите, где и чему учился персонаж: школа, колледж, университет, курсы или самообразование.' },
            { title: 'Описание внешности:', text: 'рост, телосложение, цвет волос, глаз, особенности (шрамы, татуировки, манера одеваться).' },
            { title: 'Характер:', text: 'опишите сильные и слабые стороны, темперамент, привычки.', notes: [
                'Пример: общительный и открытый, но быстро вспыхивает; спокойный и расчётливый, склонен к упрямству.'
            ] },
            { title: 'Детство:', text: 'кратко опишите семью, условия жизни, важные события в ранние годы (бедность, переезд, утрата, дружба).' },
            { title: 'Настоящее время:', text: 'чем персонаж занимается сейчас: работа, место жительства, социальный статус, круг общения.' },
            { title: 'Итог:', text: 'опишите, какие качества и цели сформировались у персонажа после всех событий. Это подводит итог всей биографии.' }
            ]
        },
        {
            title: '2. Правила рассмотрения RP биографии',
            items: [
            { n: '2.1', text: 'Срок рассмотрения RP биографии — 72 часа с момента подачи.' },
            { n: '2.2', text: 'Администратор может оставить RP биографию на доработку, если в ней есть небольшие недочёты. При этом он обязан указать, что именно нужно исправить.', notes: [
                'Пример: орфографические ошибки, недостаточный объем RP биографии.',
                'Примечание: на внесение изменений дается 24 часа, если игрок не отредактирует тему за это время, она будет отказана.'
            ] }
            ]
        }
        ]
    },
    rpsit: {
        title: 'Правила составления RP ситуации',
        since: 'Редакция от 04.09.2025',
        sections: [
        {
            title: 'Определение',
            items: [
            { title: 'RP ситуация', text: '— это внутриигровое событие, которое пережил персонаж либо группа персонажей, связанное с различными элементами игры.' }
            ]
        },
        {
            title: '1. Правила составления RP ситуации',
            items: [
            { n: '1.1', text: 'В RP ситуации должна быть отражена только внутриигровая информация.' },
            { n: '1.2', text: 'RP ситуация должна быть составлена грамотно, с соблюдением правил орфографии и пунктуации.' },
            { n: '1.3', text: 'RP ситуация должна быть правдоподобной и реалистичной; в ней не должно быть сверхъестественных явлений.' },
            { n: '1.4', text: 'RP ситуацию должны сопровождать скриншоты или видеоматериалы с места событий.' },
            { n: '1.5', text: 'Название темы с RP ситуацией оформляется по форме: [Краткое название события] Событие', notes: [
                'Пример: [Катастрофа] Взрыв на химическом заводе'
            ] },
            { n: '1.6', text: 'Скриншоты не должны содержать OOC-информацию и интерфейс, кроме того, который нельзя убрать системно.' },
            { n: '1.7', text: 'Администрация не выдает деньги или имущество за одобренную RP ситуацию.' },
            { n: '1.8', text: 'В конце RP ситуации игрок должен предоставить ссылку на исходные материалы, где видны RP отыгровки.' },
            { n: '1.9', text: 'RP ситуация должна быть читабельной. Минимальный размер шрифта — 15. Разрешенные шрифты: Verdana, Times New Roman.' },
            { n: '1.10', text: 'Запрещено копировать чужие RP ситуации.' },
            { n: '1.11', text: 'При составлении RP ситуации запрещено нарушать правила форума.' }
            ]
        },
        {
            title: 'Форма подачи',
            items: [
            { title: 'Название:', text: '' },
            { title: 'Пролог:', text: 'введение / предыстория' },
            { title: 'Сюжет:', text: 'основная часть RP ситуации' },
            { title: 'Эпилог:', text: 'заключение / итоги' },
            { title: 'Ссылка на исходные материалы с отыгровками:', text: '' }
            ]
        },
        {
            title: '2. Правила рассмотрения RP ситуации',
            items: [
            { n: '2.1', text: 'Срок рассмотрения RP ситуации — 72 часа.' },
            { n: '2.2', text: 'Администратор может отказать в одобрении RP ситуации, если она противоречит игровой логике и здравому смыслу.' },
            { n: '2.3', text: 'При отказе администратор обязан указать причину.' },
            { n: '2.4', text: 'Администратор может оставить RP ситуацию на доработку, если в ней есть небольшие недочёты. При этом он обязан указать, что именно нужно исправить.', notes: [
                'Примечание: на внесение изменений дается 24 часа, если игрок не отредактирует тему за это время, она будет отказана.'
            ] }
            ]
        }
        ]
    },
    org: {
        title: 'Правила создания неофициальной RP организации',
        since: 'Редакция от 04.09.2025',
        sections: [
        {
            title: 'Определение',
            items: [
            { title: 'Неофициальная RP организация', text: '— внутриигровое сообщество игроков, созданное лидером и имеющее чёткий род деятельности, историю, цели и задачи.' }
            ]
        },
        {
            title: 'Критерии для создания неофициальной RP организации',
            items: [
            { text: 'Минимальный состав участников для создания неофициальной RP организации — 3 человека.' },
            { text: 'Организация должна иметь чёткий род деятельности и свою историю.' },
            { text: 'Описание неофициальной RP организации должно быть составлено грамотно и читабельно, с соблюдением норм русского языка.' },
            { text: 'Минимальный размер шрифта — 15. Разрешённые шрифты: Verdana, Times New Roman.' },
            { text: 'Лидер должен иметь одобренную RP биографию.' },
            { text: 'У организации должна быть отличительная визуальная особенность.', notes: [
                'Пример: все члены организации носят аксессуар — маска зомби.'
            ] }
            ]
        },
        {
            title: '1. Правила неофициальных RP организаций',
            items: [
            { n: '1.1', text: 'Неофициальная RP организация не должна вести деятельность, нарушающую правила проекта.' },
            { n: '1.2', text: 'После одобрения организация получает собственную тему на форуме, которая остаётся открытой. Лидер обязан публиковать отчёты о её деятельности.', notes: [
                'Примечание: если в течение недели в теме не будет сообщений от лидера, организация считается распущенной, а тема закрывается.'
            ] },
            { n: '1.3', text: 'Раз в месяц лидер имеет право заморозить неофициальную RP организацию и не публиковать отчёты о её деятельности в течение двух недель, предварительно уведомив об этом в теме организации.' },
            { n: '1.4', text: 'При составлении заявки запрещено нарушать правила форума.' },
            { n: '1.5', text: 'Запрещено копировать чужие неофициальные RP организации, а также воссоздавать собственные ранее созданные неофициальные RP организации, которые были распущены.' },
            { n: '1.6', text: 'Запрещено создавать организации в форме государственных фракций.', notes: [
                'Пример: неофициальная RP организация «Росгвардия».'
            ] },
            { n: '1.7', text: 'Администрация сервера не спонсирует неофициальные RP организации.' },
            { n: '1.8', text: 'Название темы должно быть оформлено по шаблону: Неофициальная RP организация [Название]' },
            { n: '1.9', text: 'Название организации должно отражать её тематику.' },
            { n: '1.10', text: 'Заявка на организацию должна сопровождаться фото- или видеоматериалами.', notes: [
                'Примечание: скриншоты не должны содержать OOC-информацию и интерфейс (кроме тех элементов, которые невозможно убрать системно).'
            ] }
            ]
        },
        {
            title: 'Форма подачи заявки',
            items: [
            { title: 'Название вашей организации:', text: '' },
            { title: 'История создания:', text: '' },
            { title: 'Состав участников:', text: '' },
            { title: 'Устав:', text: '' },
            { title: 'Описание деятельности:', text: '' },
            { title: 'Отличительная визуальная особенность:', text: '' },
            { title: 'Как и где можно попасть в вашу организацию:', text: '' },
            { title: 'Ссылка на одобренную RP биографию:', text: '' }
            ]
        },
        {
            title: 'Форма отчёта о деятельности организации',
            items: [
            { title: 'Дата события:', text: '' },
            { title: 'Краткое описание события:', text: '' },
            { title: 'Состав участников события:', text: '' },
            { title: 'Доказательства:', text: '' }
            ]
        },
        {
            title: '2. Правила рассмотрения заявок',
            items: [
            { n: '2.1', text: 'Срок рассмотрения неофициальной RP организации — 72 часа.' },
            { n: '2.2', text: 'Администратор может отказать в одобрении организации, если она противоречит игровой логике или здравому смыслу.' },
            { n: '2.3', text: 'При отказе администратор обязан указать причину.' },
            { n: '2.4', text: 'При одобрении тема закрепляется, чтобы лидер мог вести отчётность.' },
            { n: '2.5', text: 'Если заявка содержит незначительные недочёты, администратор может оставить её на доработку и указать, что именно нужно исправить.', notes: [
                'Примечание: на внесение изменений дается 24 часа, если игрок не отредактирует тему за это время, она будет отказана.'
            ] },
            { n: '2.6', text: 'Если в течение недели в теме нет активности от лидера, тема закрывается и переносится, что означает роспуск организации.' }
            ]
        }
        ]
    }
};

// окно просмотра правил: оглавление, поиск по номеру и словам, выделение и копирование пунктов
const RULES_CSS = `
.rv { width: min(1040px, 100%); height: min(760px, 88vh); }
.rv-top { display: flex; flex-direction: column; gap: 10px; padding: 14px 18px 12px; border-bottom: 1px solid var(--line); }
.rv-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.rv-tabs { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; flex: 1; min-width: 0; }
.rv-tabs::-webkit-scrollbar, .rv-toc::-webkit-scrollbar { display: none; }
.rv-tab { flex: none; height: 30px; padding: 0 13px; border-radius: 999px; font-size: 12.5px; font-weight: 650; color: var(--tx-2); transition: background .15s, color .15s; }
.rv-tab:hover { background: rgba(255,255,255,.06); color: var(--tx); }
.rv-tab.on { background: var(--acc-a); color: var(--tx); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--acc) 45%, transparent); }
.rv-top .m-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rv-find { position: relative; flex: none; width: 250px; }
.rv-find .vi { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--tx-3); pointer-events: none; }
.rv-find input { width: 100%; height: 32px; padding: 0 10px 0 31px; border-radius: 10px; background: rgba(255,255,255,.05); border: 1px solid var(--line); outline: none; font-size: 13px; transition: border-color .15s, background .15s; }
.rv-find input:focus { border-color: color-mix(in srgb, var(--acc) 60%, transparent); background: rgba(255,255,255,.07); }
.rv-body { flex: 1; min-height: 0; display: flex; }
.rv-toc { width: 214px; flex: none; overflow-y: auto; padding: 12px 8px 16px 12px; border-right: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; scrollbar-width: none; }
.rv-toc[hidden] { display: none; }
.rv-toc button { text-align: left; padding: 7px 10px; border-radius: 8px; font-size: 12.5px; line-height: 1.3; color: var(--tx-2); transition: background .15s, color .15s; }
.rv-toc button:hover { background: rgba(255,255,255,.05); color: var(--tx); }
.rv-toc button.on { background: var(--acc-a); color: var(--tx); font-weight: 650; }
.rv-toc button small { color: var(--tx-3); font-size: 11px; margin-left: 4px; }
.rv-scroll { flex: 1; min-width: 0; overflow-y: auto; overflow-x: hidden; padding: 0 14px 24px 18px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.12) transparent; scroll-behavior: smooth; }
.rv-sec h3 { position: sticky; top: 0; z-index: 2; margin: 0 -14px 0 -18px; padding: 14px 18px 8px; font-size: 11.5px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: var(--tx-3); background: color-mix(in srgb, var(--bg-2) 100%, transparent); }
.rv-it { position: relative; display: grid; grid-template-columns: 50px minmax(0, 1fr); gap: 4px 12px; padding: 11px 40px 12px 8px; margin: 0 -8px; border-radius: 10px; transition: background .15s; }
.rv-it.nonum { grid-template-columns: minmax(0, 1fr); padding-left: 10px; }
.rv-it:hover { background: rgba(255,255,255,.028); }
.rv-n { align-self: start; justify-self: start; margin-top: 1px; padding: 2px 0; width: 50px; text-align: center; border-radius: 7px; font: 700 12.5px/1.5 ui-monospace, "SF Mono", Consolas, monospace; letter-spacing: .02em; color: var(--acc); background: var(--acc-a); }
.rv-main { min-width: 0; }
.rv-t { font-size: 14px; line-height: 1.55; color: var(--tx); overflow-wrap: anywhere; }
.rv-t b { font-weight: 700; }
.rv-pun { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.rv-chip { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 7px; font-size: 12px; font-weight: 700; line-height: 1; color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 32%, transparent); }
.rv-chip.perm { color: #ffd6d8; background: #7d1b22; box-shadow: none; }
.rv-chip.sm { height: 19px; padding: 0 7px; font-size: 11px; vertical-align: 1px; margin-left: 4px; }
.rv-notes { margin-top: 8px; display: flex; flex-direction: column; gap: 5px; }
.rv-note { font-size: 12.5px; line-height: 1.5; color: var(--tx-2); padding-left: 10px; border-left: 2px solid color-mix(in srgb, var(--c) 55%, transparent); white-space: pre-line; overflow-wrap: anywhere; }
.rv-lab { color: var(--c); font-weight: 750; margin-right: 2px; }
.rv-note.l-note { --c: #7d8294; }
.rv-note.l-ex { --c: #4cc38a; }
.rv-note.l-eg { --c: #6ea8ff; }
.rv-note.l-pun { --c: #f5a524; }
.rv-cp { position: absolute; top: 8px; right: 6px; height: 26px; min-width: 26px; padding: 0 7px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border-radius: 8px; font-size: 11.5px; font-weight: 650; color: var(--tx-2); background: rgba(255,255,255,.06); opacity: 0; transition: opacity .15s, background .15s, color .15s; user-select: none; -webkit-user-select: none; }
.rv-it:hover .rv-cp, .rv-cp:focus-visible { opacity: 1; }
.rv-cp:hover { background: rgba(255,255,255,.12); color: var(--tx); }
.rv-cp.done { opacity: 1; color: #2fbf71; background: rgba(47,191,113,.14); }
.rv, .rv .rv-scroll, .rv .rv-scroll * { user-select: text; -webkit-user-select: text; }
.rv-mark { background: color-mix(in srgb, var(--acc) 38%, transparent); color: inherit; border-radius: 3px; padding: 0 1px; }
.rv-none { padding: 48px 0; text-align: center; color: var(--tx-3); font-size: 13px; }
@media (hover: none) { .rv-cp { opacity: .75; height: 24px; min-width: 24px; top: 9px; } }
@media (max-width: 760px) {
  .rv { height: 94vh; width: 100%; }
  .rv-top { padding: 12px 12px 10px; gap: 8px; }
  .rv-row.r2 { flex-direction: column; align-items: stretch; }
  .rv-find { width: auto; }
  .rv-body { flex-direction: column; }
  .rv-toc { width: auto; flex-direction: row; overflow-x: auto; overflow-y: hidden; padding: 8px 12px; border-right: 0; border-bottom: 1px solid var(--line); gap: 4px; }
  .rv-toc button { flex: none; white-space: nowrap; padding: 6px 11px; background: rgba(255,255,255,.04); }
  .rv-scroll { padding: 0 8px 20px 12px; }
  .rv-sec h3 { margin: 0 -8px 0 -12px; padding: 12px 12px 6px; }
  .rv-it { grid-template-columns: 42px minmax(0, 1fr); gap: 3px 9px; padding: 10px 34px 11px 6px; margin: 0 -6px; }
  .rv-n { width: 42px; font-size: 12px; }
  .rv-t { font-size: 13.5px; }
  .rv-it.nonum { grid-template-columns: minmax(0, 1fr); }
}
  .rv.dock .rv-top { padding: 12px 12px 10px; gap: 8px; }
  .rv.dock .rv-row.r2 { flex-direction: column; align-items: stretch; }
  .rv.dock .rv-find { width: auto; }
  .rv.dock .rv-body { flex-direction: column; }
  .rv.dock .rv-toc { width: auto; flex-direction: row; overflow-x: auto; overflow-y: hidden; padding: 8px 12px; border-right: 0; border-bottom: 1px solid var(--line); gap: 4px; }
  .rv.dock .rv-toc button { flex: none; white-space: nowrap; padding: 6px 11px; background: rgba(255,255,255,.04); }
  .rv.dock .rv-scroll { padding: 0 8px 20px 12px; }
  .rv.dock .rv-sec h3 { margin: 0 -8px 0 -12px; padding: 12px 12px 6px; }
  .rv.dock .rv-it { grid-template-columns: 42px minmax(0, 1fr); gap: 3px 9px; padding: 10px 34px 11px 6px; margin: 0 -6px; }
  .rv.dock .rv-n { width: 42px; font-size: 12px; }
  .rv.dock .rv-t { font-size: 13.5px; }
  .rv.dock .rv-it.nonum { grid-template-columns: minmax(0, 1fr); }
.rv-dock { position: fixed; z-index: 2147482990; top: 8px; right: 6px; bottom: 8px; pointer-events: none; }
.rv.dock { width: 100%; height: 100%; border-radius: 14px; pointer-events: auto; animation: rv-in .3s var(--ease); box-shadow: var(--sh), 0 0 0 1px var(--line); }
.rv-dock.out .rv.dock { animation: rv-out .2s ease forwards; }
@keyframes rv-in { from { opacity: 0; transform: translateX(46px); } }
@keyframes rv-out { to { opacity: 0; transform: translateX(46px); } }
.rv-hint { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 8px 18px; border-bottom: 1px solid var(--line); font-size: 12px; font-weight: 650; color: var(--tx-3); }
.rv-hint[hidden] { display: none; }
.rv-hint button { height: 22px; padding: 0 9px; border-radius: 7px; font: 700 12.5px/22px ui-monospace, "SF Mono", Consolas, monospace; color: var(--acc); background: var(--acc-a); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--acc) 35%, transparent); transition: background .15s, transform .15s; }
.rv-hint button:hover { background: color-mix(in srgb, var(--acc) 28%, transparent); transform: translateY(-1px); }
.rv-it.flash { animation: rv-flash 1.8s ease-out; }
.rv-it.fit { background: color-mix(in srgb, var(--acc) 9%, transparent); box-shadow: inset 3px 0 0 var(--acc), 0 0 0 1px color-mix(in srgb, var(--acc) 22%, transparent); }
.rv-it.fit .rv-n { color: #fff; background: var(--acc); }
@keyframes rv-flash { 0%, 35% { background: color-mix(in srgb, var(--acc) 30%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--acc) 55%, transparent); } 100% { background: transparent; box-shadow: 0 0 0 1px transparent; } }
@media (max-width: 760px) { .rv-hint { padding: 7px 12px; } }
.rv.dock .rv-hint { padding: 7px 12px; }
`;
const RulesView = {
    TABS: [
        ['general', 'Общие'],
        ['bio', 'Биография'],
        ['rpsit', 'РП-ситуация'],
        ['org', 'Организация']
    ],
    // вид проверки (bio / rps / org) и раздел жалоб → набор правил
    kindOf(k) {
        return { bio: 'bio', rps: 'rpsit', org: 'org', complaint: 'general', general: 'general', rpsit: 'rpsit' }[k] || '';
    },
    cur: null,
    // «204» и «2.4» → «2.04»
    normNum(q) {
        let m = q.match(/^(\d)[.,\s]?(\d{1,2})$/);
        return m ? m[1] + '.' + m[2].padStart(2, '0') : '';
    },
    // подсветка найденных слов в уже безопасном для HTML тексте
    hl(text, terms) {
        const esc = U.esc(text);
        if (!terms.length) return esc;
        const re = new RegExp('(' + terms.map(t => U.esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
        return esc.replace(re, '<mark class="rv-mark">$1</mark>');
    },
    chips(pun, terms, small) {
        const parts = pun.split(/\s+\/\s+(?=[A-ZА-ЯЁ])/);
        return parts
            .map(p => {
                const cls = /perm/i.test(p) ? 'perm' : '';
                const c = /perm/i.test(p) ? '' : /\bban\b|дн(ей|я|ь)\b/i.test(p) ? '#ff5a5f' : /warn/i.test(p) ? '#ff8a3d' : /jail|mute|kick|минут/i.test(p) ? '#f5c542' : '#8f98ad';
                return `<span class="rv-chip ${cls} ${small ? 'sm' : ''}"${c ? ` style="--c:${c}"` : ''}>${this.hl(p, terms)}</span>`;
            })
            .join('');
    },
    note(n, terms) {
        const m = n.match(/^(Примечание|Пример|Исключение|Наказание):\s*([\s\S]*)$/);
        const cls = !m ? 'l-note' : { Пример: 'l-eg', Исключение: 'l-ex', Наказание: 'l-pun' }[m[1]] || 'l-note';
        let body = m ? m[2] : n,
            chip = '';
        // «… | Ban 3 дня» — наказание внутри примечания
        const k = body.lastIndexOf(' | ');
        if (k > 0) {
            chip = this.chips(body.slice(k + 3), terms, true);
            body = body.slice(0, k);
        }
        return `<div class="rv-note ${cls}">${m ? `<span class="rv-lab">${m[1]}:</span> ` : ''}${this.hl(body, terms)}${chip}</div>`;
    },
    // текст пункта для копирования
    plain(i) {
        const head = i.n ? `${i.n}. ${i.text}` : `${i.title ? i.title + ' ' : ''}${i.text}`.trim();
        return [head + (i.pun ? ' | ' + i.pun : '')].concat(i.notes || []).join('\n');
    },
    // пункт подходит под запрос: номер или все слова
    fits(i, q, num) {
        if (!q) return true;
        if (num) return i.n === num || (i.n || '').startsWith(q);
        const hay = ((i.n || '') + ' ' + (i.title || '') + ' ' + i.text + ' ' + (i.pun || '') + ' ' + (i.notes || []).join(' ')).toLowerCase();
        return q
            .toLowerCase()
            .split(/\s+/)
            .every(w => hay.includes(w));
    },
    render(scroll) {
        const set = RULES[this.kind],
            q = this.q.trim(),
            num = this.normNum(q);
        const terms = !q ? [] : num ? [num] : q.split(/\s+/).filter(Boolean);
        this._shown = [];
        let html = '',
            toc = '';
        set.sections.forEach((s, si) => {
            const items = s.items.filter(i => this.fits(i, q, num));
            if (!items.length) return;
            toc += `<button data-s="${si}"><span>${U.esc(s.title)}</span><small>${items.length}</small></button>`;
            html += `<section class="rv-sec" data-s="${si}"><h3>${U.esc(s.title)}</h3>`;
            items.forEach(i => {
                this._shown.push(i);
                const idx = this._shown.length - 1;
                const text = i.n ? this.hl(i.text, terms) : `${i.title ? `<b>${this.hl(i.title, terms)}</b> ` : ''}${this.hl(i.text, terms)}`;
                const fit = i.n && this.kind === 'general' && this.hint && this.hint.nums.includes(i.n) ? ' fit' : '';
                html += `<div class="rv-it ${i.n ? '' : 'nonum'}${fit}"${i.n ? ` data-n="${i.n}"` : ''}>${i.n ? `<span class="rv-n">${this.hl(i.n, terms)}</span>` : ''}<div class="rv-main"><div class="rv-t">${text}</div>${i.pun ? `<div class="rv-pun">${this.chips(i.pun, terms)}</div>` : ''}${
                    i.notes && i.notes.length ? `<div class="rv-notes">${i.notes.map(n => this.note(n, terms)).join('')}</div>` : ''
                }</div><button class="rv-cp" data-c="${idx}" title="Копировать пункт">${icon('copy', 13)}</button></div>`;
            });
            html += '</section>';
        });
        const r = this.root;
        r.querySelector('.rv-scroll').innerHTML = html || `<div class="rv-none">Ничего не найдено</div>`;
        r.querySelector('.rv-toc').innerHTML = toc;
        r.querySelector('.rv-toc').hidden = set.sections.filter(s => s.items.some(i => this.fits(i, q, num))).length < 2;
        this.scrollTo(scroll || 0);
        this.hintBar();
        r.querySelectorAll('.rv-tab').forEach(b => b.classList.toggle('on', b.dataset.k === this.kind));
        const tabs = r.querySelector('.rv-tabs'),
            tab = r.querySelector('.rv-tab.on');
        if (tab && tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: tab.offsetLeft - 12 });
        r.querySelector('.m-sub').textContent = set.since;
        r.querySelector('.m-title').textContent = set.title;
        this.spy();
    },
    // отметка раздела в оглавлении по положению прокрутки
    spy() {
        const sc = this.root.querySelector('.rv-scroll'),
            btns = [...this.root.querySelectorAll('.rv-toc button')];
        const secs = [...sc.querySelectorAll('.rv-sec')];
        let on = 0;
        secs.forEach((s, i) => {
            if (s.offsetTop - sc.offsetTop <= sc.scrollTop + 24) on = i;
        });
        btns.forEach((b, i) => b.classList.toggle('on', i === on));
        const cur = btns[on];
        const toc = this.root.querySelector('.rv-toc');
        if (cur && toc.scrollWidth > toc.clientWidth + 2 && toc.clientHeight < 80) toc.scrollTo({ left: cur.offsetLeft - 12, behavior: 'smooth' });
    },
    async copy(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try {
                ok = document.execCommand('copy');
            } catch {}
            ta.remove();
            return ok;
        }
    },
    // --- память и подсказка пункта ---
    _mem: null,
    mem() {
        if (!this._mem) {
            const m = Store.get('rulesMem', null);
            this._mem = m && typeof m === 'object' ? m : {};
            this._mem.sets = this._mem.sets && typeof this._mem.sets === 'object' ? this._mem.sets : {};
            this._mem.last = this._mem.last && typeof this._mem.last === 'object' ? this._mem.last : {};
            this._mem.seen = Array.isArray(this._mem.seen) ? this._mem.seen : [];
        }
        return this._mem;
    },
    save() {
        if (!this.cur || !this.cur.isConnected) return;
        const m = this.mem();
        this.q = this.root.querySelector('.rv-find input').value;
        m.sets[this.kind] = { scroll: Math.round(this.root.querySelector('.rv-scroll').scrollTop), q: this.q };
        m.last[this.origin] = this.kind;
        safe(() => Store.set('rulesMem', m));
    },
    has(num) {
        return RULES.general.sections.some(s => s.items.some(i => i.n === num));
    },
    scrollTo(top) {
        const sc = this.root.querySelector('.rv-scroll');
        sc.style.scrollBehavior = 'auto';
        sc.scrollTop = top;
        sc.style.scrollBehavior = '';
    },
    // строка «Подходит: 3.04» — только в общих правилах и только если подсказка есть
    hintBar() {
        const h = this.root.querySelector('.rv-hint'),
            nums = this.hint && this.kind === 'general' ? this.hint.nums : [];
        h.hidden = !nums.length;
        h.innerHTML = nums.length ? `<span>Подходит:</span>${nums.map(n => `<button data-n="${n}" title="Перейти к пункту ${n}">${n}</button>`).join('')}` : '';
    },
    // к пункту: плавная прокрутка и вспышка акцентом
    goto(num, instant) {
        const r = this.root;
        if (!r.querySelector(`.rv-it[data-n="${num}"]`)) {
            this.q = '';
            r.querySelector('.rv-find input').value = '';
            this.render();
        }
        const el = r.querySelector(`.rv-it[data-n="${num}"]`);
        if (!el) return;
        const sc = r.querySelector('.rv-scroll'),
            h3 = el.closest('.rv-sec').querySelector('h3');
        const top = sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - (h3 ? h3.offsetHeight : 0) - 8;
        if (instant) this.scrollTo(Math.max(0, top));
        else sc.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        el.classList.remove('flash');
        void el.offsetWidth;
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1900);
    },
    // сколько места справа от основного блока форума
    room() {
        const c = document.querySelector('.p-body-inner') || document.querySelector('.p-pageWrapper');
        if (!c) return 0;
        const rc = c.getBoundingClientRect();
        if (!rc.width) return 0;
        return Math.floor(document.documentElement.clientWidth - rc.right);
    },
    // боковая панель: свободное место справа от контента не меньше ~350 (с отступами 6 px), на телефоне — как раньше
    dockWidth() {
        if (window.matchMedia && matchMedia('(max-width: 760px)').matches) return 0;
        const w = Math.min(560, this.room() - 12);
        if (w >= 340) return w;
        // места справа мало (форум на всю ширину, масштаб, боковая панель браузера) — панель ложится поверх края форума
        return Math.round(Math.min(460, Math.max(360, document.documentElement.clientWidth * 0.32)));
    },
    toggle(kind, opts) {
        if (this.cur && this.cur.isConnected) return this.close();
        this.open(kind, '', opts);
    },
    close() {
        const el = this.cur;
        if (!el || !el.isConnected) return;
        this.save();
        document.removeEventListener('keydown', this._onKey, true);
        window.removeEventListener('resize', this._onResize);
        this.cur = null;
        if (el.classList.contains('rv-dock')) {
            el.classList.add('out');
            setTimeout(() => el.remove(), 200);
        } else el.remove();
    },
    open(kind, query, opts) {
        const origin = this.kindOf(kind) || 'general';
        if (opts && 'hint' in opts) this.hint = opts.hint && opts.hint.nums.length ? opts.hint : null;
        if (this.cur && this.cur.isConnected) {
            this.save();
            this.origin = origin;
            this.kind = origin;
            this.q = query || '';
            this.root.querySelector('.rv-find input').value = this.q;
            this.render();
            return;
        }
        const m = this.mem();
        this.origin = origin;
        this.kind = RULES[m.last[origin]] ? m.last[origin] : origin;
        const st = m.sets[this.kind] || {};
        this.q = query != null && query !== '' ? query : st.q || '';
        // подсказка при первом открытии в этой теме уступает памяти
        const first = this.hint && !m.seen.includes(this.hint.key);
        if (first) {
            this.kind = 'general';
            this.q = '';
        }
        this.mount(first ? null : (m.sets[this.kind] || {}).scroll || 0);
        if (first) {
            m.seen = m.seen.concat(this.hint.key).slice(-60);
            safe(() => Store.set('rulesMem', m));
            setTimeout(() => this.cur && this.goto(this.hint.nums[0], true), 350);
        }
    },
    mount(scroll) {
        const dock = this.dockWidth();
        const body = `<div class="modal rv${dock ? ' dock' : ''}">
            <div class="rv-top">
              <div class="rv-row"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('book', 16)}</span>
                <div style="min-width:0"><div class="m-title"></div><div class="m-sub"></div></div>
                <span style="flex:1"></span><button class="icon-btn" data-a="x" title="Закрыть (Esc)">${icon('x')}</button></div>
              <div class="rv-row r2"><div class="rv-tabs">${this.TABS.map(([k, t]) => `<button class="rv-tab" data-k="${k}">${t}</button>`).join('')}</div>
                <label class="rv-find">${icon('search', 14)}<input type="text" placeholder="Номер или слово: 2.04, DM, чат" autocomplete="off" spellcheck="false" value="${U.esc(this.q)}"></label></div>
            </div>
            <div class="rv-hint" hidden></div>
            <div class="rv-body"><nav class="rv-toc"></nav><div class="rv-scroll"></div></div></div>`;
        const scrim = Layer.add(
            U.h(dock ? `<div class="rv-dock" style="width:${dock}px"><style>${RULES_CSS}</style>${body}</div>` : `<div class="scrim"><style>${RULES_CSS}</style>${body}</div>`)
        );
        this.cur = scrim;
        this.root = scrim;
        const onKey = e => {
            if (e.key !== 'Escape') return;
            // поверх лежит другое окно — Esc закрывает его, а не правила
            if (dock && (Picker.cur || Layer.el().querySelector('.scrim'))) return;
            e.preventDefault();
            e.stopPropagation();
            this.close();
        };
        this._onKey = onKey;
        document.addEventListener('keydown', onKey, true);
        // пересчёт места при изменении размера окна
        let rt = 0;
        this._onResize = () => {
            clearTimeout(rt);
            rt = setTimeout(() => {
                if (!this.cur || !this.cur.isConnected) return;
                const w = this.dockWidth();
                if (!!w === this.cur.classList.contains('rv-dock')) {
                    if (w) this.cur.style.width = w + 'px';
                    return;
                }
                // модалка ↔ боковая панель: перестраиваем, место в списке то же
                this.save();
                const top = this.root.querySelector('.rv-scroll').scrollTop;
                document.removeEventListener('keydown', onKey, true);
                window.removeEventListener('resize', this._onResize);
                scrim.remove();
                this.mount(top);
            }, 120);
        };
        window.addEventListener('resize', this._onResize);
        scrim.querySelector('[data-a="x"]').onclick = () => this.close();
        if (!dock) scrim.addEventListener('mousedown', e => e.target === scrim && this.close());
        scrim.querySelectorAll('.rv-tab').forEach(b =>
            b.addEventListener('click', () => {
                this.save();
                this.kind = b.dataset.k;
                const st = this.mem().sets[this.kind] || {};
                this.q = st.q || '';
                scrim.querySelector('.rv-find input').value = this.q;
                this.render(st.scroll || 0);
            })
        );
        scrim.querySelector('.rv-hint').addEventListener('click', e => {
            const b = e.target.closest('button[data-n]');
            if (b) this.goto(b.dataset.n);
        });
        const inp = scrim.querySelector('.rv-find input');
        let raf = 0;
        inp.addEventListener('input', () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                this.q = inp.value;
                this.render();
            });
        });
        const sc = scrim.querySelector('.rv-scroll');
        let spy = 0,
            sv = 0;
        sc.addEventListener(
            'scroll',
            () => {
                cancelAnimationFrame(spy);
                spy = requestAnimationFrame(() => this.spy());
                clearTimeout(sv);
                sv = setTimeout(() => this.save(), 400);
            },
            { passive: true }
        );
        scrim.querySelector('.rv-toc').addEventListener('click', e => {
            const b = e.target.closest('button[data-s]');
            const s = b && sc.querySelectorAll('.rv-sec')[[...scrim.querySelectorAll('.rv-toc button')].indexOf(b)];
            if (s) sc.scrollTo({ top: s.offsetTop - sc.offsetTop, behavior: 'smooth' });
        });
        sc.addEventListener('click', async e => {
            const b = e.target.closest('.rv-cp');
            if (!b) return;
            const ok = await this.copy(this.plain(this._shown[+b.dataset.c]));
            b.classList.add('done');
            b.innerHTML = ok ? `${icon('check', 13)}Скопировано` : `${icon('x', 13)}Не вышло`;
            setTimeout(() => {
                b.classList.remove('done');
                b.innerHTML = icon('copy', 13);
            }, 1500);
        });
        this.render(scroll || 0);
        if (!dock && window.matchMedia && matchMedia('(hover: hover)').matches) inp.focus();
    }
};

// должности
// должность = уровень + направление. ручные packVis/verdictVis/hiddenItems важнее, свои паки видны всегда

const DIRECTIONS = {
    admin: { name: 'Администрации', packs: ['common', 'players', 'admins', 'appeals'] },
    orgs: { name: 'Организаций', packs: ['common', 'leaders', 'staff', 'reports', 'apps', 'players'] },
    ap: { name: 'АП', packs: ['common', 'agents', 'points', 'unpun', 'apps'], hint: 'агенты поддержки' },
    forum: { name: 'ЗГКФ', packs: ['common', 'players', 'bio', 'rps', 'org', 'apps'], hint: 'форум' }
};

const ORGS = { soc: 'Соц', crim: 'Крим', sil: 'Сил', law: 'Право', gibdd: 'ГИБДД', smi: 'СМИ', mo: 'МО' };

const LEVELS = {
    ga: { name: 'Главная администрация', icon: 'crown', packs: '*', hide: ['ga', 'zga'] },
    curator: { name: 'Куратор', icon: 'star', dirs: ['admin', 'orgs', 'ap', 'forum'], hide: [] },
    deputy: { name: 'Заместитель куратора', icon: 'users', dirs: ['admin', 'orgs', 'ap'], hide: ['kp'] },
    senior: { name: 'Старший следящий', icon: 'eye', dirs: ['orgs', 'ap'], hide: ['kp'] },
    watcher: { name: 'Следящий', icon: 'eye', dirs: ['orgs', 'ap'], hide: ['kp'] },
    admin: {
        name: 'Администратор',
        icon: 'shield',
        packs: ['common', 'players', 'bio', 'rps', 'org', 'apps'],
        hide: ['kp']
    },
    jmod: { name: 'Младший модератор', icon: 'badge', packs: ['common', 'players'], hide: ['ga', 'zga', 'spec', 'kp'] },
    custom: { name: 'Свой набор', icon: 'gear', packs: '*', hide: [] }
};

// роли из ранних сборок
const LEGACY_ROLES = {
    zga: { role: 'ga' },
    agent: { role: 'jmod' },
    leader: { role: 'watcher', roleDir: 'orgs' },
    curator: { role: 'curator', roleDir: 'admin' }
};

const Access = {
    migrate() {
        const s = Settings.get();
        if (LEGACY_ROLES[s.role] && !s.roleDir) Settings.patch(x => Object.assign(x, LEGACY_ROLES[s.role]));
    },
    level() {
        return LEVELS[Settings.get().role] || LEVELS.ga;
    },
    direction() {
        const L = this.level(),
            dir = Settings.get().roleDir;
        return L.dirs ? DIRECTIONS[L.dirs.includes(dir) ? dir : L.dirs[0]] : null;
    },
    // «Куратор Администрации», «Следящий · Крим», «Администратор»
    title() {
        const s = Settings.get(),
            L = this.level(),
            D = this.direction();
        if (!s.role) return '';
        if (!D) return L.name;
        if (s.roleDir === 'orgs' && ORGS[s.roleOrg]) return `${L.name} · ${ORGS[s.roleOrg]}`;
        return `${L.name} ${D.name}`;
    },
    defaultPacks() {
        const D = this.direction();
        return D ? D.packs : this.level().packs;
    },
    packVisible(p) {
        const s = Settings.get();
        if (p.id in s.packVis) return s.packVis[p.id];
        const packs = this.defaultPacks();
        if (packs === '*') return true;
        const isOwn = !DEFAULT_PACKS.some(d => d.id === p.id);
        return isOwn || packs.includes(p.id);
    },
    verdictVisible(v) {
        const s = Settings.get();
        if (v in s.verdictVis) return s.verdictVis[v];
        return !this.level().hide.includes(v);
    },
    itemVisible(item) {
        return !Settings.get().hiddenItems.includes(item.id) && this.verdictVisible(item.verdict);
    },
    hideItem(id) {
        Settings.patch(s => {
            if (!s.hiddenItems.includes(id)) s.hiddenItems.push(id);
        });
    },
    showItem(id) {
        Settings.patch(s => {
            s.hiddenItems = s.hiddenItems.filter(x => x !== id);
        });
    },
    setRole(role, roleDir = '', roleOrg = '') {
        Settings.patch(s => Object.assign(s, { role, roleDir, roleOrg, packVis: {}, verdictVis: {} }));
    }
};

// форум: контекст, анализ, отправка
const Page = {
    threadBase() {
        const m = location.pathname.match(/^(.*?\/threads\/[^/]+\/)/);
        return m ? m[1] : null;
    },
    isThread() {
        return !!this.threadBase();
    },
    // у модератора есть ссылка threads/x/edit или галочки inline-mod
    canModerate() {
        const base = this.threadBase();
        if (!base) return false;
        const id = (base.match(/\.(\d+)\/$/) || [])[1];
        const edit = [...document.querySelectorAll('a[href*="/threads/"][href*="/edit"]')].some(
            a => !id || a.getAttribute('href').includes('.' + id + '/')
        );
        return edit || !!document.querySelector('.js-inlineModToggle, [data-xf-init~="inline-mod"]');
    },
    crumbs() {
        const bc = document.querySelector('.p-breadcrumbs');
        return bc ? bc.textContent.replace(/\s+/g, ' ').trim() : '';
    },
    // раздел самой темы — последняя «крошка» (родительские разделы вроде «RP биографии и ситуации» не в счёт)
    section() {
        const items = [...document.querySelectorAll('.p-breadcrumbs > li, .p-breadcrumbs [itemprop="itemListElement"]')];
        const last = items.length ? items[items.length - 1] : null;
        const t = last ? last.textContent.replace(/\s+/g, ' ').trim() : '';
        return t || this.crumbs();
    },
    // заголовок без префикса: копия узла без .label и .label-append
    title() {
        const t = document.querySelector('.p-title-value');
        if (!t) return '';
        const copy = t.cloneNode(true);
        copy.querySelectorAll('.label, .label-append, .labelLink').forEach(n => n.remove());
        return copy.textContent.replace(/\s+/g, ' ').trim();
    },
    prefixLabel() {
        const l = document.querySelector('.p-title-value .label');
        return l ? l.textContent.trim() : '';
    },
    // кому отвечаем: автор поста, под которым нажали «Ответить» / «Цитата» (null — автор темы)
    replyTo: null,
    postAuthor(msg) {
        if (!msg) return null;
        const u = msg.querySelector('.message-name .username, .message-userDetails .username, .message-user .username');
        const name = (msg.dataset.author || (u && u.textContent) || '').trim();
        return name ? { id: (u && u.getAttribute('data-user-id')) || '0', name } : null;
    },
    author() {
        const el =
            document.querySelector('.p-description .username') ||
            document.querySelector('.message--post .message-name .username') ||
            document.querySelector('.message-inner .username');
        return el
            ? { id: el.getAttribute('data-user-id') || '0', name: el.textContent.trim() }
            : { id: '0', name: 'Пользователь' };
    },
    me() {
        const text = document.querySelector('.p-navgroup-link--user .p-navgroup-linkText');
        if (text && text.textContent.trim()) return text.textContent.trim();
        const img = document.querySelector('.p-navgroup-link--user img[alt]');
        return img ? img.getAttribute('alt').trim() : '';
    },
    firstPost() {
        if (/\/page-\d+/.test(location.pathname)) return null;
        return (
            document.querySelector('.message--post .message-body .bbWrapper') ||
            document.querySelector('.message-body .bbWrapper')
        );
    },
    // текст поста вместе со свёрнутыми спойлерами (innerText их пропускает)
    postText(body) {
        const c = body.cloneNode(true);
        c.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
        c.querySelectorAll('div, p, li, blockquote, tr').forEach(b => b.append('\n'));
        return c.textContent;
    },
    // картинки, видео и вложения файлами (они лежат рядом с текстом поста, а не внутри)
    postMedia(body) {
        const inPost = body.querySelectorAll('img.bbImage, video, .bbMediaWrapper').length;
        const msg = body.closest('.message');
        const files = msg ? msg.querySelectorAll('.message-attachments .attachmentList li').length : 0;
        return inPost + files;
    },
    token() {
        const i = document.querySelector('input[name="_xfToken"]');
        return i ? i.value : W.XF && W.XF.config ? W.XF.config.csrf : '';
    }
};

// пункты формы по разделам (по закреплённым формам и реальным темам); раздел — по «хлебным крошкам»
const FORM_F = {
    me: ['Ваш Nick_Name', /(ваш|мой)[^\n]{0,14}(nick|ник)|(^|\n)\s*(\d+\s*[.)]\s*)?(nick_?\s*name|ник(нейм)?)\s*:/i],
    adm: ['Nick_Name администратора', /(nick|ник)[^\n]{0,16}адм/i],
    lead: ['Nick_Name лидера', /(nick|ник)[^\n]{0,16}лидер/i],
    plr: ['Nick_Name игрока', /(nick|ник)[^\n]{0,16}(игрок|нарушител)/i],
    date: ['Дата наказания', /дат[аы]\s/i],
    gist: ['Суть', /суть|причин|описани|проблем|что\s+(нарушил|произошло|случилось)/i],
    proof: ['Доказательство', /доказател|https?:\/\//i]
};
const FORMS = [
    { re: /обжаловани/i, f: ['me', 'adm', 'date', 'gist', 'proof'] },
    { re: /жалоб\S*\s+на\s+администрац/i, f: ['me', 'adm', 'date', 'gist', 'proof'] },
    { re: /жалоб\S*\s+на\s+лидер/i, f: ['me', 'lead', 'gist', 'proof'] },
    { re: /жалоб\S*\s+на\s+игрок/i, f: ['me', 'plr', 'gist', 'proof'] }
];

// признаки темы; strong = почти точно этот ответ
const Analyzer = {
    // каких пунктов формы раздела нет в тексте; null — раздел без известной формы
    formMiss(text, numbered) {
        const cr = Page.crumbs();
        const form = FORMS.find(f => f.re.test(cr));
        if (!form) return null;
        const miss = form.f.filter(k => !FORM_F[k][1].test(text)).map(k => FORM_F[k][0]);
        // подписи пунктов стёрты, но ответы пронумерованы («1.Nick 2.Nick 3.…») — не уверены
        const sure = miss.length >= 2 && numbered < form.f.length - 1;
        return { miss, sure, bare: miss.length >= 2 && !sure };
    },
    run(packs) {
        const post = Page.firstPost();
        if (!post) return { hints: [], facts: [], tags: {}, text: '' };
        // цитаты чужих сообщений и подпись — не слова автора: в анализ не берём
        const body = post.cloneNode(true);
        body.querySelectorAll('.bbCodeBlock--quote, .message-signature').forEach(x => x.remove());
        const text = Page.postText(body);
        const links = [...body.querySelectorAll('a[href]')]
            .map(a => a.href)
            .concat(text.match(/https?:\/\/\S+/g) || []);
        const uniq = [...new Set(links.filter(h => !/forum\.blackrussia\.online\/(members|threads|forums)/.test(h)))];
        // встроенные видео XF превращает в iframe, ссылки на них в тексте уже нет
        const embeds = [...body.querySelectorAll('iframe[src], [data-media-site-id]')].map(
            e => e.getAttribute('src') || 'embed:' + e.getAttribute('data-media-site-id')
        );
        const videos = uniq
            .filter(h =>
                /youtu\.?be|rutube|vk\.com\/(video|clip)|vkvideo|vk\.com\/.*[?&]z=video|disk\.yandex|yadi\.sk|drive\.google|cloud\.mail|dzen\.ru|ok\.ru\/video|vimeo|twitch\.tv|streamable|dropbox|mega\.nz|files\.fm|\.(mp4|mov|webm|mkv)(\?|$)/i.test(h)
            )
            .concat(embeds);
        const kinds = new Set(packs.map(p => p.kind));
        // ссылка на свой ВК в обжаловании обязательна, это не соцсеть-доказательство
        const vkProfile = h => /vk\.com\/(?!wall|photo|album|video|clip)[\w.]+\/?(\?.*)?$/.test(h);
        const social = uniq.filter(
            h =>
                /(vk\.com|t\.me|instagram\.com|tiktok\.com|ok\.ru)\//.test(h) &&
                !videos.includes(h) &&
                !(kinds.has('appeal') && vkProfile(h))
        );
        const media = Page.postMedia(post);
        const numbered = (text.match(/^\s*\d{1,2}\s*[.)]/gm) || []).length;
        const words = (text.match(/[A-Za-zА-Яа-яЁё]{2,}/g) || []).length;
        const timecodes = /\b\d{1,2}:\d{2}\b/.test(text);
        const nicks = [...new Set(text.match(/\b[A-Z][a-z]{1,15}_[A-Z][a-z]{1,15}\b/g) || [])];
        const author = Page.author().name;
        const target = nicks.find(n => n !== author) || '';
        const facts = [],
            tags = {};
        const tag = (t, why, strong = false) => {
            tags[t] = { why, strong };
        };

        facts.push({ k: 'Ссылки', v: String(uniq.length + media) });
        if (nicks.length) facts.push({ k: 'Ники', v: nicks.slice(0, 3).join(', ') });
        facts.push({ k: 'Слов', v: String(words) });

        const evidence = ['complaint', 'appeal', 'app'].some(k => kinds.has(k));
        const proofs = uniq.length + media - social.length;
        if ((evidence || kinds.has('rps') || kinds.has('org')) && uniq.length + Page.postMedia(post) === 0) tag('noproof', 'В теме нет ни одной ссылки или вложения', true);
        if (kinds.has('complaint') && videos.length && !timecodes)
            tag('timecode', 'Есть видео, но не указаны тайм-коды (нужны, только если видео > 3 мин)');
        const needNumbered = kinds.has('app') ? 5 : kinds.has('complaint') || kinds.has('appeal') ? 4 : 0;
        const fm = kinds.has('complaint') || kinds.has('appeal') ? this.formMiss(text, numbered) : null;
        if (fm) {
            if (fm.miss.length)
                tag('form', fm.bare ? `Пункты пронумерованы, но без подписей формы (${fm.miss.join(', ')})` : `Нет ${fm.miss.length > 1 ? 'пунктов' : 'пункта'} формы: ${fm.miss.join(', ')}`, fm.sure);
        } else if (needNumbered && numbered < Math.min(needNumbered, 3))
            tag('form', `Найдено пунктов формы: ${numbered} из ~${needNumbered}`, true);
        if (kinds.has('bio') && words < 200) tag('short', `Всего ${words} слов — для биографии маловато`, true);
        if (evidence && social.length)
            tag('social', `Ссылка на соцсеть: ${social[0].replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}`, !proofs);
        const IMG = /imgur|yapx|ibb\.co|imgbb|prnt\.sc|prntscr|gyazo|lightshot|postimg|radikal|skr\.sh|\.(png|jpe?g|webp|gif|bmp)(\?|$)/i;
        // незнакомая ссылка (не картинка и не соцсеть) — может быть видео: «только скриншоты» не говорим
        const unknown = uniq.filter(h => !IMG.test(h) && !social.includes(h) && !videos.includes(h));
        if (kinds.has('complaint') && proofs > 0 && !videos.length && !unknown.length) tag('screens', 'Только скриншоты, видео нет');
        const age = this.daysSince(text);
        if (evidence && age > 2) tag('late', `Самая поздняя дата в теме — ${age} дн. назад`);
        if (
            /(мо(й|его|ему|ей|ю)|наш(его|ему)?)\s+(друг|брат|знаком|товарищ|напарник)|за друга|от лица друга|друга наказали/i.test(
                text
            )
        )
            tag('thirdparty', 'Похоже, жалоба подана за другого человека');
        if (/заблокир|(^|[^а-яё])бан($|[^а-яё])|забанил|блокировк/i.test(text)) tag('ban', 'Речь о блокировке аккаунта');
        if (kinds.has('appeal') && !uniq.some(vkProfile)) tag('novk', 'В обжаловании нет ссылки на ВКонтакте');
        const hints = Object.entries(tags)
            .filter(([, v]) => v.strong)
            .map(([t, v]) => ({ tag: t, why: v.why }));
        // «суть» жалобы/заявки — где автор описывает, что случилось: совпадения там весомее
        const g = text.match(/(суть[^:\n]{0,40}|описани[ея][^:\n]{0,20}|что (нарушил|произошло|случилось)[^:\n]{0,20}|причина[^:\n]{0,20}):?([\s\S]{0,1500}?)(\n\s*\d+\s*[.)]|доказ|$)/i);
        return { hints, facts, target, tags, text: U.norm(text), raw: text, gist: g ? U.norm(g[3]) : '', title: U.norm(Page.title()) };
    },

    // сколько дней назад была самая поздняя дата вида 01.10 / 01.10.2026 в тексте
    daysSince(text) {
        const now = new Date();
        let last = null;
        // с годом это точно дата; без года месяц двумя цифрами и не «в 10.05», «время 10.05», «1.5 км»
        for (const m of text.matchAll(/(^|[^\d.])(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?(?!\d)(?!\.\d)/g)) {
            const [, , dd, mm, yy] = m;
            if (!yy) {
                if (mm.length < 2) continue;
                const before = text.slice(Math.max(0, m.index - 12), m.index + m[1].length).toLowerCase();
                const after = text.slice(m.index + m[0].length, m.index + m[0].length + 6).toLowerCase();
                if (/(^|[^а-яё])(врем[а-яё]*:?\s*|в\s)$/.test(before)) continue;
                if (/^\s*(км|м(?![а-я])|ч(?![а-я])|час|мин|сек|млн|тыс|руб|%)/.test(after)) continue;
            }
            const d = +dd,
                mo = +mm - 1;
            if (d < 1 || d > 31 || mo < 0 || mo > 11) continue;
            let y = yy ? +yy : now.getFullYear();
            if (y < 100) y += 2000;
            let dt = new Date(y, mo, d);
            if (!yy && dt > now) dt = new Date(y - 1, mo, d);
            if (dt > now || now - dt > 400 * 864e5) continue;
            if (!last || dt > last) last = dt;
        }
        return last ? Math.floor((now - last) / 864e5) : 0;
    }
};

// подходит ли ответ к теме: по hint, по словам cue (в тексте и в заголовке темы) и по номеру пункта правил
const Match = {
    // латиница-двойник внутри русского слова («oск», «рoдни») → кириллица
    HOMO: { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у' },
    // слова названия своего ответа → понятие из словаря («Оск родных» → оскорбление рядом с родными)
    LEX: [
        [/^(оск|оскорб|обзыв|обозв|униж)/, CUE.INS],
        [/^(родн|родств|мам|мат[ьеи]|отц|отец|пап)/, `${CUE.KIN}|${CUE.MQ}`],
        [/^упом/, 'упом|упамин|писал|сказал|про|твою|твоей'],
        [/^(полит|религ|нац)/, CUE.POLIT],
        [/^(угроз|угрож)/, 'угрож|угроз'],
        [/^(обман|кидал|мошен)/, 'обман|кинул|кидал|развел|скам|мошен'],
        [/^(чит|софт)/, `${CUE.B}чит|софт|${CUE.B}(аим|вх)`]
    ],
    clean(s) {
        return U.norm(s)
            .replace(/https?:\/\/\S+|(www\.)?[a-z0-9-]+\.(com|ru|be|net|org|sh|sc|co|me|gg|su|link|cc)\/\S*/g, ' ')
            .replace(/(^|[^a-z0-9])[a-z0-9]+_[a-z0-9_]+/g, '$1 ')
            .replace(/[a-zа-я]+/g, w => (/[а-я]/.test(w) && /[a-z]/.test(w) ? w.replace(/[a-z]/g, c => this.HOMO[c] || c) : w))
            .replace(/([а-я])\1{2,}/g, '$1')
            // сокращение с точкой («оск. род.», «оск.родных»): точка не конец предложения
            .replace(/(^|[^а-яa-z])(оск|упом|нон|нрп|обм|угр|реклам)\.\s*/g, '$1$2 ');
    },
    // текст темы готовим один раз: без ников и ссылок, номера пунктов правил, на которые ссылается автор
    prep(an) {
        if (an._mp) return an._mp;
        const body = this.clean(an.text),
            title = this.clean(an.title);
        const points = new Set(
            [...(body + '\n' + title).matchAll(/(пункт[а-я]*|п\.|правил[а-я]*|нарушени[еяй])\s*(\d\.\d{2})(?!\d)/g)].map(m => m[2])
        );
        return (an._mp = { body, title, gist: this.clean(an.gist), points });
    },
    // все совпадения, кроме отрицаний («не оскорблял», «без мата»)
    hits(re, s) {
        if (!re || !s) return [];
        return [...s.matchAll(re)].filter(m => {
            const lead = /^[^а-яa-z]/.test(m[0]) ? 1 : 0;
            return !/(^|[^а-яa-z])(не|без|нет|ни)\s+$/.test(s.slice(Math.max(0, m.index - 6), m.index + lead));
        }).map(m => m[0].trim());
    },
    // ветки регулярки верхнего уровня: сочетание («a[^.]{0,40}b») точнее одного слова
    alts(cue) {
        const out = [];
        let depth = 0, cls = false, from = 0;
        for (let i = 0; i < cue.length; i++) {
            const c = cue[i];
            if (c === '\\') { i++; continue; }
            if (cls) { if (c === ']') cls = false; continue; }
            if (c === '[') cls = true;
            else if (c === '(') depth++;
            else if (c === ')') depth--;
            else if (c === '|' && !depth) { out.push(cue.slice(from, i)); from = i + 1; }
        }
        out.push(cue.slice(from));
        return out;
    },
    weight(cue, hit) {
        const a = this.alts(cue).find(x => { try { return new RegExp(`^(?:${x})$`, 'i').test(hit) || new RegExp(`^(?:${x})`, 'i').test(' ' + hit); } catch { return false; } });
        return a && /\{0,\d+\}/.test(a) ? 3 : /\s/.test(hit) ? 1 : 0;
    },
    of(item, pack, an) {
        if (!an || !an.tags) return null;
        // у старых сохранённых ответов hint/cue нет, берём из стандартных
        const d = pack && Packs.defaultOf(pack, item);
        // у стандартного ответа слова берём из текущей версии скрипта (в сохранённых наборах — старая копия)
        const hint = (d && d.hint) || item.hint;
        const t = hint && an.tags[hint];
        if (t) return { strong: t.strong, why: t.why };
        if (!an.text && !an.title) return null;
        const P = this.prep(an);
        const re = (src, f = 'gi') => { try { return src ? new RegExp(src, f) : null; } catch { return null; } };
        const nocue = re((d && d.nocue) || item.nocue, 'i');
        if (nocue && (nocue.test(P.body) || nocue.test(P.title))) return null;
        const cue = (d && d.cue) || item.cue || this.titleCue(item.title);
        // tcue — короткие сокращения («ТК», «СК»), которые надёжны только в заголовке
        const tcue = (d && d.tcue) || item.tcue;
        // cut — слова, которые уже покрыл более точный ответ («оск родни» — это не просто оскорбление)
        const cut = re((d && d.cut) || item.cut);
        // less — слова, при которых ответ остаётся в списке, но уступает более точному («оскорбил, затронул мать»)
        const less = re((d && d.less) || item.less, 'i');
        const own = s => (cut ? s.replace(cut, ' ') : s);
        const hits = this.hits(re(cue), own(P.body));
        const thits = this.hits(re(tcue ? `${cue}|${tcue}` : cue), own(P.title));
        // автор сам назвал пункт правил («нарушил п. 2.19»)
        const pts = (((d && d.text) || item.text || '').match(/\d\.\d{2}/g) || []).filter(x => P.points.has(x));
        const point = item.verdict === 'approve' && pts.length > 0;
        if (!hits.length && !thits.length && !point) return null;
        const gist = this.hits(re(cue), own(P.gist)).length > 0;
        const w = Math.max(0, ...hits.concat(thits).map(h => this.weight(cue + (tcue ? '|' + tcue : ''), h)));
        // вес: заголовок (жалобщики пишут суть в нём: «ОСК родни», «ДМ») > суть жалобы > просто текст
        const lessen = less && (less.test(P.body) || less.test(P.title)) ? 5 : 0;
        const score = (thits.length ? 5 : 0) + (gist ? 3 : hits.length ? 1 : 0) + Math.min(3, hits.length) + w + (point ? 4 : 0) - lessen;
        const why = thits.length
            ? `В заголовке: «${thits[0]}»`
            : hits.length
              ? `${gist ? 'В сути' : 'В тексте'}: «${hits[0]}»`
              : `Указан пункт ${pts[0]}`;
        return { strong: false, score, why };
    },
    // свой ответ без слов-подсказок: два первых значимых слова названия рядом в тексте
    // («Оск родных» → оскорбление … родные, со сленгом из словаря)
    titleCue(title) {
        const STOP = /^(нет|без|для|при|или|над|под|про|все|так|как|это|игрок[а-я]*|жалоб[а-я]*|ответ[а-я]*|отказ[а-я]*|одобрен[а-я]*|наказан[а-я]*)$/i;
        const w = U.norm(title).match(/[а-яa-z]{3,}/g);
        const st = (w || [])
            .filter(x => !STOP.test(x))
            .map(x => {
                const l = this.LEX.find(([r]) => r.test(x));
                return l ? `(${l[1]})` : `(^|[^а-яa-z])${x.slice(0, x.length > 5 ? 4 : 3)}`;
            });
        if (st.length < 2) return '';
        const [a, b] = st;
        return `${a}[^.\\n]{0,40}${b}|${b}[^.\\n]{0,40}${a}`;
    }
};

const ANSWER_PALETTES = {
    classic: {
        name: 'Классика',
        nick: '#4FA3FF',
        approve: '#00C853',
        deny: '#FF3B3B',
        review: '#FFB300',
        close: '#9E9E9E',
        tech: '#29B6F6',
        ga: '#FF7043',
        kp: '#B388FF',
        none: '#FFFFFF'
    },
    neon: {
        name: 'Неон',
        nick: '#00E5FF',
        approve: '#39FF14',
        deny: '#FF0055',
        review: '#FFEA00',
        close: '#B0BEC5',
        tech: '#00B0FF',
        ga: '#FF6D00',
        kp: '#E040FB',
        none: '#FFFFFF'
    },
    soft: {
        name: 'Пастель',
        nick: '#8AB4F8',
        approve: '#81C995',
        deny: '#F28B82',
        review: '#FDD663',
        close: '#BDC1C6',
        tech: '#78D9EC',
        ga: '#FCAD70',
        kp: '#C58AF9',
        none: '#FFFFFF'
    },
    strict: {
        name: 'Строгий',
        nick: '#D0D3DA',
        approve: '#2FBF71',
        deny: '#E5484D',
        review: '#F5A524',
        close: '#8B8F9A',
        tech: '#3AA0FF',
        ga: '#FF7A45',
        kp: '#A970FF',
        none: '#FFFFFF'
    },
    gold: {
        name: 'Золото',
        nick: '#FFD54F',
        approve: '#AEEA00',
        deny: '#FF5252',
        review: '#FFC400',
        close: '#BCAAA4',
        tech: '#4FC3F7',
        ga: '#FF9100',
        kp: '#EA80FC',
        none: '#FFFFFF'
    }
};

const ANSWER_STYLES = {
    classic: 'Классический (по центру)',
    card: 'Карточка (текст в цитате)',
    strict: 'Строгий (слева, с разделителем)',
    compact: 'Компактный (без приветствия)'
};

const CURSOR_MARK = '\u2063'; // место для курсора из {cursor}

const Answer = {
    greeting() {
        const h = new Date().getHours();
        if (h >= 5 && h < 12) return 'Доброе утро';
        if (h >= 12 && h < 17) return 'Добрый день';
        if (h >= 17 && h < 23) return 'Добрый вечер';
        return 'Доброй ночи';
    },
    vars(ctx) {
        const s = Settings.get().answer,
            pal = ANSWER_PALETTES[s.palette] || ANSWER_PALETTES.classic;
        const a = ctx.author || Page.author();
        const d = new Date();
        return {
            greeting: this.greeting(),
            nick: a.name,
            user:
                s.mention && a.id !== '0'
                    ? `[URL='${location.origin}/members/${a.id}/'][COLOR=${pal.nick}][B]${a.name}[/B][/COLOR][/URL]`
                    : `[COLOR=${pal.nick}][B]${a.name}[/B][/COLOR]`,
            admin: s.signature || Page.me() || 'Администрация',
            date: d.toLocaleDateString('ru-RU'),
            time: d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
            target: ctx.target || 'нарушитель',
            cursor: CURSOR_MARK
        };
    },
    fill(text, v) {
        return String(text || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
    },

    build(item, ctx = {}) {
        const s = Settings.get().answer,
            pal = ANSWER_PALETTES[s.palette] || ANSWER_PALETTES.classic;
        const v = this.vars(ctx);
        const body = this.fill(item.text, v).trim();
        const found = item.id && Packs.item(item.id);
        const kind =
            ctx.kind || (found && found.pack.kind) || ((m => (m ? m[1] : ''))(String(item.id || '').match(/^(bio|rps|org)-/)));
        const isTransfer = TRANSFER_VERDICTS.includes(item.verdict) && !body;
        let rawTail = item.tail !== undefined ? item.tail : Tails.get(kind, item.verdict);
        // у передачи без текста строка «Передано …» — весь ответ: «-» (без итоговой строки, в т.ч. общей) тут не годится
        if (isTransfer && /^-?$/.test(String(rawTail).trim())) rawTail = Tails.std(kind, item.verdict);
        const tailText = String(rawTail).trim() === '-' ? '' : this.fill(rawTail, v).trim();
        const tail = tailText
            ? `[COLOR=${pal[item.verdict] || pal[VERDICT_BASE[item.verdict]] || pal.none}][B]${tailText}[/B][/COLOR]`
            : '';
        // деловой стиль: всегда «Здравствуйте», без «доброй ночи»
        // передача — только строка «Передано …»: без приветствия, баннера и подписи
        const bare = isTransfer;
        const greet = s.greet && s.style !== 'compact' && !bare ? `Здравствуйте, ${v.user}.` : '';
        const sig = s.signature && !bare ? `[I]С уважением, ${s.signature}.[/I]` : '';
        const blocks = [];
        if (s.banner && !bare) blocks.push(`[IMG]${s.banner}[/IMG]`);

        if (s.style === 'card') {
            if (greet) blocks.push(greet);
            if (body) blocks.push(`[QUOTE]${body}[/QUOTE]`);
            if (tail) blocks.push(tail);
        } else if (s.style === 'strict') {
            if (greet) blocks.push(greet);
            blocks.push(body);
            if (tail) blocks.push(body ? `———————————\n${tail}` : tail);
        } else {
            if (greet) blocks.push(greet);
            blocks.push(body);
            if (tail) blocks.push(tail);
        }
        if (sig) blocks.push(sig);

        let out = blocks.filter(Boolean).join('\n\n');
        if (s.size && s.size !== '4') out = `[SIZE=${s.size}]${out}[/SIZE]`;
        if (s.font) out = `[FONT=${s.font}]${out}[/FONT]`;
        const align = s.style === 'strict' ? '' : s.style === 'compact' ? '' : 'CENTER';
        return align ? `[${align}]${out}[/${align}]` : out;
    },
    // BBCode вставляем как текст, XF разберёт при отправке
    toEditorHtml(bb) {
        return bb
            .split('\n')
            .map(line => U.esc(line) || '<br>')
            .map(l => `<p>${l}</p>`)
            .join('');
    }
};

const Editor = {
    forms() {
        return [...document.querySelectorAll('form.js-quickReply, form[action$="/add-reply"]')].filter(
            (f, i, a) => a.indexOf(f) === i
        );
    },
    froala(form) {
        try {
            const XF = W.XF;
            if (!XF || !XF.getEditorInContainer) return null;
            let ed = null;
            try {
                ed = XF.getEditorInContainer(form);
            } catch {
                /* ignore */
            }
            if (!ed && W.jQuery) ed = XF.getEditorInContainer(W.jQuery(form));
            return ed && ed.ed ? ed.ed : null;
        } catch {
            return null;
        }
    },
    parts(form) {
        const el = form.querySelector('.fr-element');
        // режим BBCode / без Froala: видимое поле message или message_html
        const tas = [...form.querySelectorAll('textarea[name="message"], textarea[name="message_html"]')];
        const ta = tas.find(t => t.offsetParent !== null) || tas[0] || null;
        const richVisible = el && el.offsetParent !== null;
        return { el, ta, rich: !!richVisible };
    },
    isEmpty(form) {
        const { el, ta, rich } = this.parts(form);
        if (rich) return !(el.innerText || '').trim() && !el.querySelector('img');
        return !(ta && ta.value.trim());
    },
    getText(form) {
        const { el, ta, rich } = this.parts(form);
        return rich ? el.innerText : ta ? ta.value : '';
    },
    insert(form, bb, { replace } = {}) {
        const { el, ta, rich } = this.parts(form);
        const fr = this.froala(form);
        const doReplace = replace || this.isEmpty(form);
        if (rich) {
            const html = Answer.toEditorHtml(bb);
            if (fr && fr.html) {
                try {
                    if (doReplace) fr.html.set(html);
                    else {
                        if (!this._caretIn(el)) this._caretToEnd(el);
                        fr.html.insert(html);
                    }
                    fr.undo && fr.undo.saveStep();
                } catch {
                    this._domInsert(el, html, doReplace);
                }
            } else this._domInsert(el, html, doReplace);
            this._placeCursor(el);
        } else if (ta) {
            const clean = bb;
            if (doReplace) ta.value = clean;
            else {
                const s = ta.selectionStart ?? ta.value.length,
                    e = ta.selectionEnd ?? s;
                ta.value = ta.value.slice(0, s) + clean + ta.value.slice(e);
            }
            const ci = ta.value.indexOf(CURSOR_MARK);
            ta.value = ta.value.split(CURSOR_MARK).join('');
            ta.focus();
            const pos = ci >= 0 ? ci : ta.value.length;
            ta.setSelectionRange(pos, pos);
            ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
    },
    _caretIn(el) {
        const sel = window.getSelection();
        return sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer);
    },
    _caretToEnd(el) {
        el.focus();
        const r = document.createRange(),
            sel = window.getSelection();
        r.selectNodeContents(el);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
    },
    _domInsert(el, html, replace) {
        if (!this._caretIn(el)) this._caretToEnd(el);
        el.focus();
        if (replace) el.innerHTML = html;
        else if (!document.execCommand('insertHTML', false, html)) el.insertAdjacentHTML('beforeend', html);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    },

    _placeCursor(el) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node,
            found = null;
        while ((node = walker.nextNode())) {
            const i = node.data.indexOf(CURSOR_MARK);
            if (i >= 0) {
                found = { node, i };
                break;
            }
        }
        el.focus();
        const sel = window.getSelection(),
            r = document.createRange();
        // лишние метки (несколько {cursor} в шаблоне) убираем, иначе уйдут в пост
        const extra = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let t;
        while ((t = extra.nextNode()))
            if (t !== (found && found.node) && t.data.includes(CURSOR_MARK))
                t.data = t.data.split(CURSOR_MARK).join('');
        if (found) {
            found.node.data = found.node.data.split(CURSOR_MARK).join('');
            // «текст {cursor} текст»: два пробела подряд браузер схлопнет и съест набранный пробел
            const data = found.node.data;
            if (data[found.i - 1] === ' ' && data[found.i] === ' ')
                found.node.data = data.slice(0, found.i) + '\u00a0' + data.slice(found.i + 1);
            r.setStart(found.node, found.i);
        } else {
            r.selectNodeContents(el);
            r.collapse(false);
        }
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
    },

    eraseBeforeCaret(n) {
        const sel = window.getSelection();
        if (!sel.rangeCount) return;
        const r = sel.getRangeAt(0);
        if (r.startContainer.nodeType !== 3 || r.startOffset < n) return;
        const del = document.createRange();
        del.setStart(r.startContainer, r.startOffset - n);
        del.setEnd(r.startContainer, r.startOffset);
        del.deleteContents();
    }
};

const Status = {
    async xf(url, fields) {
        const fd = new FormData();
        fd.append('_xfToken', Page.token());
        fd.append('_xfRequestUri', location.pathname + location.search);
        fd.append('_xfWithData', '1');
        fd.append('_xfResponseType', 'json');
        Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
        // keepalive: XenForo после ответа может сразу перейти на другую страницу — запрос всё равно дойдёт
        const res = await fetch(url, { method: 'POST', body: fd, credentials: 'same-origin', keepalive: true });
        let json = null;
        try {
            json = await res.clone().json();
        } catch {
            /* ignore */
        }
        if (!res.ok || (json && json.status === 'error')) {
            const msg = json && json.errors ? [].concat(json.errors).join(' ') : `HTTP ${res.status}`;
            throw new Error(msg);
        }
        return json;
    },
    // префикс, закрытие и закреп темы
    async apply(verdict, keepOpen = false) {
        const cfg = Settings.get().status.map[verdict];
        const base = Page.threadBase();
        if (!cfg || !base) return false;
        const title = Page.title();
        if (!title) throw new Error('не найден заголовок темы');
        await this.xf(base + 'edit', {
            prefix_id: String(cfg.prefix),
            title,
            discussion_open: cfg.open || keepOpen ? '1' : '0',
            sticky: cfg.sticky ? '1' : '0',
            // без _xfSet XenForo 2 не трогает галочки «открыта» и «закреплена»
            '_xfSet[discussion_open]': '1',
            '_xfSet[sticky]': '1'
        });
        return true;
    },
    // только префикс: без discussion_open/sticky и _xfSet XenForo оставляет тему как есть
    async prefix(id) {
        const base = Page.threadBase();
        if (!base) throw new Error('это не тема форума');
        const title = Page.title();
        if (!title) throw new Error('не найден заголовок темы');
        await this.xf(base + 'edit', { prefix_id: String(id), title });
    },
    async reply(bb) {
        const base = Page.threadBase();
        await this.xf(base + 'add-reply', { message: bb.replace(new RegExp(CURSOR_MARK, 'g'), '') });
    },

    async instant(item, ctx) {
        const bb = Answer.build(item, ctx);
        await this.reply(bb);
        Usage.bump(item.id);
        MyStats.add(item, ctx);
        // ответ уже в теме: ошибка статуса не должна выглядеть как неудачная отправка
        let statusError = null;
        if (Settings.get().status.apply && item.verdict !== 'none')
            await this.apply(item.verdict, Packs.keepsOpen(item)).catch(e => (statusError = e));
        if (statusError) {
            toast('Ответ отправлен, но статус не изменён: ' + statusError.message, 'err');
            setTimeout(() => location.reload(), 2500);
        } else location.reload();
    }
};

// предпросмотр
// рендер BBCode как в XF2, шрифт и цвета со страницы

const BB = {
    // [SIZE=1..7] в XenForo 2 = 9 / 10 / 12 / 15 / 18 / 22 / 26 px
    sizes: { 1: 9, 2: 10, 3: 12, 4: 15, 5: 18, 6: 22, 7: 26 },
    render(bb) {
        let s = U.esc(bb).replace(new RegExp(CURSOR_MARK, 'g'), '<span class="bb-cur"></span>');
        const rep = (re, fn) => {
            let prev;
            do {
                prev = s;
                s = s.replace(re, fn);
            } while (s !== prev);
        };
        const q = '(?:&#39;|&quot;)?';
        rep(/\[B\]([\s\S]*?)\[\/B\]/gi, '<b>$1</b>');
        rep(/\[I\]([\s\S]*?)\[\/I\]/gi, '<i>$1</i>');
        rep(/\[U\]([\s\S]*?)\[\/U\]/gi, '<u>$1</u>');
        rep(/\[S\]([\s\S]*?)\[\/S\]/gi, '<s>$1</s>');
        rep(/\[COLOR=(#[0-9a-f]{3,8}|[a-z]+)\]([\s\S]*?)\[\/COLOR\]/gi, '<span style="color:$1">$2</span>');
        rep(
            /\[SIZE=([1-7])\]([\s\S]*?)\[\/SIZE\]/gi,
            (m, n, t) => `<span style="font-size:${BB.sizes[n]}px">${t}</span>`
        );
        rep(/\[FONT=([\w\s-]+)\]([\s\S]*?)\[\/FONT\]/gi, '<span style="font-family:\'$1\'">$2</span>');
        rep(
            /\[(CENTER|LEFT|RIGHT)\]([\s\S]*?)\[\/\1\]/gi,
            (m, a, t) => `<div style="text-align:${a.toLowerCase()}">${t}</div>`
        );
        rep(
            new RegExp(`\\[URL=${q}([^\\]]*?)${q}\\]([\\s\\S]*?)\\[\\/URL\\]`, 'gi'),
            '<span class="bb-link">$2</span>'
        );
        rep(/\[URL\]([\s\S]*?)\[\/URL\]/gi, '<span class="bb-link">$1</span>');
        rep(/\[USER=\d+\]([\s\S]*?)\[\/USER\]/gi, '<span class="bb-link">@$1</span>');
        rep(
            new RegExp(`\\[QUOTE=${q}([^\\]]*?)${q}\\]([\\s\\S]*?)\\[\\/QUOTE\\]`, 'gi'),
            '<div class="bb-quote"><div class="bb-quote-head">$1 сказал(а):</div>$2</div>'
        );
        rep(/\[QUOTE\]([\s\S]*?)\[\/QUOTE\]/gi, '<div class="bb-quote">$1</div>');
        rep(
            new RegExp(`\\[SPOILER(?:=${q}([^\\]]*?)${q})?\\]([\\s\\S]*?)\\[\\/SPOILER\\]`, 'gi'),
            (m, t, body) =>
                `<div class="bb-spoiler"><span class="bb-spoiler-btn">Спойлер${t ? ': ' + t : ''}</span><div class="bb-spoiler-body">${body}</div></div>`
        );
        rep(/\[IMG(?:[^\]]*)\](https:\/\/[^\s[]+?)\[\/IMG\]/gi, '<img class="bb-img" src="$1" alt="">');
        return s
            .replace(/\n/g, '<br>')
            .replace(/(<\/div>)<br>/g, '$1')
            .replace(/<br>(<div)/g, '$1');
    }
};

const ForumLook = {
    _v: null,
    get() {
        if (this._v) return this._v;
        const body = document.querySelector('.message .bbWrapper');
        const msg = document.querySelector('.message-inner, .message');
        const css = el => (el ? getComputedStyle(el) : null);
        const b = css(body),
            m = css(msg);
        const solid = c => (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent' ? c : '');
        this._v = {
            font: b ? b.fontFamily : '',
            size: b ? b.fontSize : '15px',
            line: b ? b.lineHeight : '1.55',
            color: b ? b.color : '',
            bg: solid(m && m.backgroundColor)
        };
        return this._v;
    }
};

// проверка доказательств: открываются ли ссылки из жалобы (фото, видео, файлы) и сколько длится видео YouTube.
// Запросы идут прямо с компьютера модератора на сайты из ссылок, никуда больше
const ProofCheck = {
    MAX: 12,
    _cache: new Map(),

    // ссылки первого сообщения: из текста, карточек и встроенных видео (подпись и цитаты не считаем)
    links(body) {
        const out = [];
        const add = h => {
            if (!h || !/^https?:\/\//i.test(h)) return;
            try {
                const u = new URL(h);
                if (/(^|\.)blackrussia\.online$/i.test(u.hostname)) return;
            } catch {
                return;
            }
            if (!out.includes(h)) out.push(h);
        };
        body.querySelectorAll('a[href]').forEach(a => {
            if (a.closest('.bbCodeBlock--quote, .message-signature')) return;
            add(typeof Lightbox !== 'undefined' ? Lightbox.url(a) : a.href);
        });
        body.querySelectorAll('iframe[src]').forEach(f => add(f.getAttribute('src')));
        // XF может показать YouTube как заглушку без iframe: id лежит в data-атрибуте
        body.querySelectorAll('[data-media-site-id="youtube"][data-media-key]').forEach(e =>
            add('https://www.youtube.com/watch?v=' + e.getAttribute('data-media-key'))
        );
        return out.slice(0, this.MAX);
    },

    ytId(url) {
        const m = String(url).match(
            /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/i
        );
        return m ? m[1] : '';
    },

    kind(url) {
        if (this.ytId(url)) return 'video';
        if (/(rutube\.ru|vk\.com\/(video|clip)|vkvideo\.ru|vk\.ru\/(video|clip)|twitch\.tv|tiktok\.com)/i.test(url))
            return 'video';
        if (/(disk\.yandex|yadi\.sk|drive\.google|cloud\.mail\.ru|mega\.nz|dropbox\.com)/i.test(url)) return 'file';
        if (typeof Lightbox !== 'undefined' && Lightbox.resolve(url, false)) return 'photo';
        return 'link';
    },

    // GET с таймаутом; ответ: { status, text, final, headers } или null, если сайт не ответил
    get(url, method = 'GET') {
        return new Promise(resolve => {
            if (typeof GM_xmlhttpRequest !== 'function') return resolve(null);
            let done = false;
            const fin = v => {
                if (!done) ((done = true), resolve(v));
            };
            setTimeout(() => fin(null), 15000);
            try {
                GM_xmlhttpRequest({
                    method,
                    url,
                    timeout: 14000,
                    headers: { 'Accept-Language': 'ru-RU,ru;q=0.9' },
                    onload: r =>
                        fin({
                            status: r.status,
                            text: method === 'HEAD' ? '' : String(r.responseText || '').slice(0, 1500000),
                            final: r.finalUrl || url,
                            headers: r.responseHeaders || ''
                        }),
                    onerror: () => fin(null),
                    ontimeout: () => fin(null)
                });
            } catch {
                fin(null);
            }
        });
    },

    // заголовок страницы, без названия сайта
    title(html) {
        const m =
            html.match(/<meta[^>]+(?:property|name)=["'](?:og:title|title)["'][^>]+content=["']([^"']{1,200})/i) ||
            html.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
        if (!m) return '';
        const t = document.createElement('textarea');
        t.innerHTML = m[1];
        return t.value
            .replace(/\s+[-|–—]\s+(YouTube|RUTUBE|ВКонтакте|VK Видео|Яндекс[ .]Диск.*|Google Диск.*)$/i, '')
            .trim();
    },

    check(url) {
        if (!this._cache.has(url))
            this._cache.set(
                url,
                this.checkNow(url).catch(() => ({ state: 'unknown', why: 'не проверилось' }))
            );
        return this._cache.get(url).then(r => Object.assign({ url, kind: this.kind(url) }, r));
    },

    async checkNow(url) {
        const yt = this.ytId(url);
        if (yt) return this.youtube(yt);
        const kind = this.kind(url);
        if (kind === 'photo') return this.photo(url);
        const r = await this.get(url);
        if (!r) return { state: 'unknown', why: 'сайт не ответил' };
        if (r.status === 404 || r.status === 410)
            return { state: 'dead', why: 'страница не найдена (' + r.status + ')' };
        if (r.status === 401 || r.status === 403) return { state: 'private', why: 'нет доступа (' + r.status + ')' };
        if (r.status >= 400) return { state: 'dead', why: 'сайт вернул ошибку ' + r.status };
        // вход по ссылке перекинул на страницу логина — файл закрыт
        if (/accounts\.google\.com|passport\.yandex|login\.vk\.com|vk\.com\/login|\/login\?/i.test(r.final))
            return { state: 'private', why: 'файл закрыт — просит войти' };
        const title = this.title(r.text);
        const head = (title + ' ' + r.text.slice(0, 60000)).toLowerCase();
        if (
            /(файл|ссылка|видео(запись)?|страница|публикация)[^<]{0,40}(удал[её]н|не найден|был[аи]? удален|недоступн|заблокирован)|видео недоступно|video unavailable|file (not found|deleted)|this file does not exist|ресурс не найден/.test(
                head
            )
        )
            return { state: 'dead', why: 'на странице: удалено или недоступно', title };
        if (
            /доступ (к (файлу|видео|ссылке)\s*)?ограничен|видео доступно только|приватн|access denied|need permission|запросить доступ|request access/.test(
                head
            )
        )
            return { state: 'private', why: 'доступ ограничен', title };
        return { state: 'ok', why: '', title };
    },

    async youtube(id) {
        const r = await this.get(`https://www.youtube.com/watch?v=${id}&hl=ru`);
        if (r && r.status === 200 && r.text) {
            const st = (r.text.match(/"playabilityStatus":\{"status":"(\w+)"/) || [])[1] || '';
            const reason = (
                (r.text.match(/"playabilityStatus":\{[^{}]*?"reason":"([^"]{1,160})"/) || [])[1] || ''
            ).replace(/\\u0026/g, '&');
            const sec = +((r.text.match(/"lengthSeconds":"(\d+)"/) || [])[1] || 0);
            const title = this.title(r.text);
            if (st === 'OK') return { state: 'ok', why: '', title, dur: sec || 0 };
            if (st === 'LOGIN_REQUIRED')
                return { state: 'private', why: reason || 'нужен вход (18+ или ограниченный доступ)', title, dur: sec };
            if (st === 'ERROR' || st === 'UNPLAYABLE')
                return { state: 'dead', why: reason || 'видео недоступно', title };
            if (st === 'LIVE_STREAM_OFFLINE') return { state: 'ok', why: 'трансляция', title };
        }
        // страница не разобралась (согласие на cookies и т.п.) — спросим oEmbed: он знает, есть ли видео
        const o = await this.get(
            `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`
        );
        if (!o) return { state: 'unknown', why: 'YouTube не ответил' };
        if (o.status === 200) {
            let title = '';
            try {
                title = JSON.parse(o.text).title || '';
            } catch {
                /* пусто */
            }
            return { state: 'ok', why: '', title };
        }
        if (o.status === 401 || o.status === 403)
            return { state: 'private', why: 'видео закрыто (доступ по ссылке выключен)' };
        if (o.status === 404 || o.status === 400) return { state: 'dead', why: 'видео удалено или его нет' };
        return { state: 'unknown', why: 'YouTube ответил ' + o.status };
    },

    async photo(url) {
        let img = Lightbox.resolve(url);
        if (img && typeof img.then === 'function') img = await img;
        if (!img) {
            // страница хостинга не отдала картинку — сама страница открывается?
            const r = await this.get(url);
            if (!r) return { state: 'unknown', why: 'сайт не ответил' };
            if (r.status === 404 || r.status === 410)
                return { state: 'dead', why: 'скриншот удалён (' + r.status + ')' };
            if (r.status >= 400) return { state: 'dead', why: 'сайт вернул ошибку ' + r.status };
            // radikal.host и др.: проверка браузера — один раз открыть ссылку, дальше браузер помнит
            if (/проверяем браузер|just a moment|checking your browser|cf-challenge|включите javascript и cookie/i.test(r.text))
                return { state: 'unknown', why: 'сайт проверяет браузер — открой ссылку один раз и нажми «Проверить заново»' };
            return { state: 'unknown', why: 'картинку на странице не нашёл — открой вручную' };
        }
        // заглушки «картинка удалена» у хостингов
        if (
            /i\.imgur\.com\/removed\.png|st\.prntscr\.com\/[^"']*\/img\/0_173a7b_211be8ff|\/removed\.(png|jpg)|no_image|image-not-found/i.test(
                img
            )
        )
            return { state: 'dead', why: 'скриншот удалён с хостинга' };
        const r = await this.get(img, 'HEAD');
        if (!r) return { state: 'unknown', why: 'хостинг не ответил' };
        if (/removed\.png|\/removed|not[-_]?found/i.test(r.final))
            return { state: 'dead', why: 'скриншот удалён с хостинга' };
        if (r.status === 404 || r.status === 410) return { state: 'dead', why: 'скриншот удалён (' + r.status + ')' };
        // HEAD запрещён у части хостингов — это не значит, что картинки нет
        if (r.status === 405 || r.status === 403) return { state: 'ok', why: '', img };
        if (r.status >= 400) return { state: 'dead', why: 'хостинг вернул ошибку ' + r.status };
        return { state: 'ok', why: '', img };
    },

    // все ссылки темы; onProgress(results) вызывается по мере ответов
    run(body, onProgress) {
        const urls = this.links(body);
        const res = urls.map(url => ({ url, kind: this.kind(url), state: 'wait', why: '' }));
        if (!urls.length) return Promise.resolve(res);
        return Promise.all(
            urls.map((url, i) =>
                this.check(url).then(r => {
                    res[i] = r;
                    if (onProgress) onProgress(res.slice());
                })
            )
        ).then(() => res);
    },

    // что из этого следует для подсказок ответов
    tags(res, text) {
        const proofs = res.filter(r => r.kind !== 'link');
        const dead = proofs.filter(r => r.state === 'dead' || r.state === 'private');
        const tags = {};
        if (dead.length)
            tags.deadlink = {
                why: `Не открывается: ${dead
                    .slice(0, 2)
                    .map(r => this.short(r.url) + (r.why ? ` (${r.why})` : ''))
                    .join('; ')}`,
                strong: dead.length === proofs.length || dead.length >= 2
            };
        const vids = res.filter(r => r.dur);
        const long = vids.filter(r => r.dur > 180);
        const timecodes = /\b\d{1,2}:\d{2}\b/.test(text || '');
        if (long.length && !timecodes)
            tags.timecode = {
                why: `Видео ${this.dur(long[0].dur)} без тайм-кодов (нужны, если видео длиннее 3 минут)`,
                strong: true
            };
        // все видео известной длины и короче 3 минут — тайм-коды не нужны
        const allShort = vids.length && !long.length && vids.length === res.filter(r => r.kind === 'video').length;
        return { tags, allShort };
    },

    short(url) {
        return String(url)
            .replace(/^https?:\/\/(www\.)?/, '')
            .slice(0, 38);
    },
    dur(sec) {
        sec = Math.round(sec || 0);
        const h = Math.floor(sec / 3600),
            m = Math.floor((sec % 3600) / 60),
            s = sec % 60;
        return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
    }
};

// окно со списком проверенных ссылок
const ProofPanel = {
    open(bar) {
        const res = bar.proofs || [];
        const mark = {
            ok: ['check', '#2fbf71', 'открывается'],
            dead: ['x', '#e5484d', 'не открывается'],
            private: ['lock', '#f5a524', 'закрыто'],
            unknown: ['eye', '#8b8f9a', 'проверь вручную'],
            wait: ['clock', '#8b8f9a', 'проверяю…']
        };
        const kinds = { photo: 'Фото', video: 'Видео', file: 'Файл', link: 'Ссылка' };
        // открывшиеся фото — большим просмотром справа (на узком экране — снизу)
        const pics = res.filter(r => r.state === 'ok' && r.img);
        const rows = res.length
            ? res
                  .map(r => {
                      const [ic, c, lbl] = mark[r.state] || mark.unknown;
                      const extra = [r.dur ? 'длина ' + ProofCheck.dur(r.dur) : '', r.why].filter(Boolean).join(' · ');
                      const pi = pics.indexOf(r);
                      return `<div class="row${pi >= 0 ? ' vd-pf-pick' : ''}"${pi >= 0 ? ` data-pic="${pi}" style="cursor:pointer"` : ''}><span class="vic sm" style="--c:${c}">${icon(ic, 11)}</span>
                    <div class="lbl"><b>${kinds[r.kind] || 'Ссылка'}</b> · <a href="${U.esc(r.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--tx-2)">${U.esc(ProofCheck.short(r.url))}</a>
                    <small>${U.esc(lbl)}${r.title ? ' · «' + U.esc(r.title.slice(0, 80)) + '»' : ''}${extra ? ' · ' + U.esc(extra) : ''}</small></div></div>`;
                  })
                  .join('')
            : `<div class="row"><div class="lbl">В первом сообщении нет ссылок</div></div>`;
        const ok = res.filter(r => r.state === 'ok').length,
            bad = res.filter(r => r.state === 'dead' || r.state === 'private').length;
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm${pics.length ? ' vd-pf-wide' : ''}">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('shield', 16)}</span>
              <div><div class="m-title">Проверка доказательств</div>
                <div class="m-sub">ссылок ${res.length} · открываются ${ok}${bad ? ' · не открываются ' + bad : ''}</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane"><div class="vd-pf-grid"><div class="vd-pf-list">
              <div class="card">${rows}</div>
              <div class="btns" style="margin-top:14px">
                <button class="btn" data-a="again">${icon('spark', 14)}Проверить заново</button>
                <span style="flex:1"></span>
                ${bad ? `<button class="btn pri" data-a="dead">${icon('x', 14)}Ответ «ссылки не открываются»</button>` : ''}
              </div></div>
              ${pics.length ? `<a class="vd-pf-view" target="_blank" rel="noopener noreferrer"><img referrerpolicy="no-referrer" alt=""></a>` : ''}
            </div></div></div></div>`)
        );
        if (pics.length) {
            scrim.prepend(
                U.h(`<style>
.modal.sm.vd-pf-wide { width: min(1400px, 100%); }
.vd-pf-wide .vd-pf-grid { display: grid; grid-template-columns: minmax(280px, 380px) 1fr; gap: 16px; align-items: start; }
.vd-pf-wide .vd-pf-view { display: flex; align-items: center; justify-content: center; min-height: 240px; max-height: calc(88vh - 120px); border-radius: 14px; overflow: hidden; background: rgba(0,0,0,.35); border: 1px solid var(--line, rgba(255,255,255,.08)); }
.vd-pf-wide .vd-pf-view img { display: block; max-width: 100%; max-height: calc(88vh - 120px); object-fit: contain; cursor: zoom-in; }
.vd-pf-wide .vd-pf-pick.on { background: color-mix(in srgb, var(--acc) 12%, transparent); border-radius: 10px; }
@media (max-width: 820px) { .vd-pf-wide .vd-pf-grid { grid-template-columns: 1fr; } .vd-pf-wide .vd-pf-view, .vd-pf-wide .vd-pf-view img { max-height: 70vh; } }
</style>`)
            );
            const view = scrim.querySelector('.vd-pf-view');
            let img = view.querySelector('img');
            let cur = -1;
            const show = i => {
                cur = i;
                // своё img на каждое переключение — ожидание прокси от прошлого фото не мешает
                const n = img.cloneNode();
                n.onload = img.onload;
                img.replaceWith(n);
                img = n;
                Lightbox.loadImg(n, pics[i].img, () => cur === i && fail());
                view.href = pics[i].url;
                scrim.querySelectorAll('[data-pic]').forEach(x => x.classList.toggle('on', +x.dataset.pic === i));
            };
            // картинка не загрузилась в окне — обычный список без просмотра
            const modal = scrim.querySelector('.modal');
            img.onload = () => ((view.style.display = ''), modal.classList.add('vd-pf-wide'));
            const fail = () => ((view.style.display = 'none'), modal.classList.remove('vd-pf-wide'));
            scrim.querySelectorAll('[data-pic]').forEach(x =>
                x.addEventListener('click', e => {
                    if (e.target.closest('a')) return;
                    show(+x.dataset.pic);
                })
            );
            show(0);
        }
        const close = () => scrim.remove();
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        scrim.querySelector('[data-a="again"]').onclick = () => {
            close();
            (bar.proofs || []).forEach(r => ProofCheck._cache.delete(r.url));
            bar.checkProofs(true);
        };
        const dead = scrim.querySelector('[data-a="dead"]');
        if (dead)
            dead.onclick = () => {
                const e = bar.entries().find(x => {
                    const d = Packs.defaultOf(x.pack, x.item);
                    return (x.item.hint || (d && d.hint)) === 'deadlink';
                });
                close();
                if (e) bar.pick(e.item, false);
                else toast('В твоих разделах нет ответа «Ссылки не открываются»', 'err');
            };
    }
};

// проверка RP-биографий
// правила 1.1-1.10 и форма; копирование и реализм автоматом не проверить, там пометка «проверь сам»

const BIO_FORM = [
    'Имя и фамилия',
    'Пол',
    'Возраст',
    'Национальность',
    'Образование',
    'Описание внешности',
    'Характер',
    'Детство',
    'Настоящее время',
    'Итог'
];

// как причина звучит в ответе игроку
const BIO_REASONS = {
    1.1: 'заголовок должен быть по форме «Биография | Nick_Name»',
    1.2: 'персонаж не может обладать сверхспособностями',
    1.3: 'нельзя писать биографию реального человека',
    1.4: 'биография должна быть написана самостоятельно',
    1.5: 'в тексте есть ошибки, перечитайте и исправьте',
    1.6: 'текст должен быть набран шрифтом Times New Roman или Verdana, размером от 15',
    1.7: 'нужны фотографии или другие материалы о персонаже',
    1.8: 'в биографии не должно быть того, что даёт повод нарушать правила',
    1.9: 'объём от 200 до 600 слов',
    '1.10': 'в биографии не должно быть противоречий',
    форма: 'заполните все пункты формы подачи'
};

const BIO_LIMITS = { minWords: 200, maxWords: 600, minFont: 15, fonts: /times new roman|verdana/i };

const BIO_PATTERNS = {
    powers: /сверхспособн|сверхсил|суперсил|бессмерт|неуязвим|телепорт|телекинез|магическ|магией|колдун|ведьм|волшеб|супергеро|читает мысли|читать мысли|невидимк|вампир|оборотен|экстрасенс|предсказыва\S* будущ|воскрес|мутант|киборг|инопланет|пришел[ье]ц/i,
    famous: /б[рэе]+д[аеу]? питт|аль капоне|илон[аеу]? маск|джонни депп|путин|навальн|ленин|сталин|гитлер|моргенштерн|тимати|роналду|месси|джеки чан|шварценеггер|том[аеу]? круз|ди ?каприо|наполеон|пушкин|киркоров|бузов|маск[аеу]?\b/i,
    violation: /убива\S* всех|убива\S* (?:людей )?без причин|убива\S* просто так|маньяк|серийн\S* убийц|психическ\S* боль|ненавидит всех и убивает|сбива\S* (?:людей|прохожих)|давит людей|читер|чит(?:ы|ами)\b|баг\S* (?:игры|сервера)|террорист|взрыва\S* (?:людей|здани)/i,
    grownUp: /университет|высше[ем] образовани|свой бизнес|бизнесмен|миллион|служил|армии|женат|замужем|работал/i
};

const BioCheck = {
    words(text) {
        return (text.match(/[A-Za-zА-Яа-яЁё0-9-]{2,}/g) || []).length;
    },

    // доля текста, набранного разрешённым шрифтом не мельче 15px
    fontShare(body) {
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        const cache = new Map();
        let total = 0,
            good = 0,
            node;
        while ((node = walker.nextNode())) {
            const len = node.data.replace(/\s+/g, '').length;
            if (!len || node.parentElement.closest('.bbCodeBlock')) continue;
            const el = node.parentElement;
            if (!cache.has(el)) {
                const cs = getComputedStyle(el);
                const family = cs.fontFamily.split(',')[0].replace(/["']/g, '');
                cache.set(el, BIO_LIMITS.fonts.test(family) && parseFloat(cs.fontSize) >= BIO_LIMITS.minFont);
            }
            total += len;
            if (cache.get(el)) good += len;
        }
        return total ? good / total : 0;
    },

    run() {
        const body = Page.firstPost();
        if (!body) return null;
        const text = Page.postText(body);
        const title = Page.title();
        const res = [];
        const add = (rule, name, status, note) => res.push({ rule, name, status, note, reason: BIO_REASONS[rule] });

        const nick = title.match(/биография\s*\|\s*([A-Z][a-z]+[_ ][A-Z][a-z]+)/i);
        // ник из заголовка — тот же, что в «Имя и фамилия» (латиница или русскими буквами)
        const field = name => {
            const m = text.match(new RegExp(`${name}\\s*[:—–-]?\\s*([^\\n]*)`, 'i'));
            return m ? m[1].trim() : null;
        };
        const fio = field('Имя и фамилия') || '';
        const tr = w => {
            const T = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', c: 'к', y: 'и', x: 'кс', j: 'дж', w: 'в', q: 'к' };
            return w.toLowerCase().replace(/zh/g, 'ж').replace(/ch/g, 'ч').replace(/sh/g, 'ш').replace(/kh/g, 'х').replace(/ya/g, 'я').replace(/yu/g, 'ю').replace(/[a-z]/g, ch => T[ch] || ch);
        };
        const norm = w => String(w).toLowerCase().replace(/[ёеэ]/g, 'е').replace(/[йиы]/g, 'и').slice(0, 4);
        let nameNote = nick ? nick[1] : `сейчас «${title}»`,
            nameSt = nick ? 'ok' : 'fail';
        if (nick && fio) {
            const parts = nick[1].split(/[_ ]/);
            const fw = fio.split(/[\s_]+/).filter(Boolean);
            const same = parts.every(p => fw.some(f => norm(f) === norm(p) || norm(f) === norm(tr(p))));
            if (!same) (nameSt = 'warn'), (nameNote = `в заголовке ${nick[1]}, в анкете «${fio.slice(0, 40)}»`);
        }
        add('1.1', 'Заголовок «Биография | Nick_Name»', nameSt, nameNote);

        add(
            '1.2',
            'Без сверхспособностей',
            BIO_PATTERNS.powers.test(text) ? 'warn' : 'ok',
            BIO_PATTERNS.powers.test(text) ? `есть «${text.match(BIO_PATTERNS.powers)[0]}» — проверь` : ''
        );
        add(
            '1.3',
            'Не биография реального человека',
            BIO_PATTERNS.famous.test(text) ? 'warn' : 'ok',
            BIO_PATTERNS.famous.test(text) ? `упоминается «${text.match(BIO_PATTERNS.famous)[0]}»` : ''
        );
        // одно и то же предложение дважды — признак вставки кусками
        const sents = text.split(/[.!?\n]+/).map(x => x.replace(/\s+/g, ' ').trim().toLowerCase()).filter(x => x.split(' ').length >= 6);
        const dup = sents.filter((x, i) => sents.indexOf(x) !== i).length;
        add('1.4', 'Не скопирована', dup ? 'warn' : 'manual', dup ? `${dup} ${dup === 1 ? 'предложение повторяется' : 'предложения повторяются'} дословно` : 'на копирование проверь сам');

        const lowerStarts = (text.match(/[.!?]\s+[а-яё]/g) || []).length;
        const spaces = (text.match(/[^\s]\s+[,.!?;:](?!\d)/g) || []).length;
        const glued = (text.match(/[а-яё][,.!?;:][а-яё]/gi) || []).length;
        const caps = (text.match(/(?:^|[^А-ЯЁа-яё])[А-ЯЁ]{5,}(?![А-ЯЁа-яё])/g) || []).filter(w => !/ГИБДД|ФСБ|МВД|СМИ|ВУЗ|США|СССР|ЦРУ/.test(w)).length;
        const marks = (text.match(/[!?]{3,}|\.{4,}/g) || []).length;
        const mixed = (text.match(/[а-яё][a-z]|[a-z][а-яё]/gi) || []).length;
        const sloppy = lowerStarts + spaces + glued + caps + marks + mixed * 2;
        const why = [
            lowerStarts && `${lowerStarts} предл. с маленькой буквы`,
            spaces && `${spaces} пробелов перед знаками`,
            glued && `${glued} раз нет пробела после знака`,
            caps && `${caps} слов капсом`,
            marks && `${marks} раз «!!!»/«...»`,
            mixed && `${mixed} слов с латиницей внутри`
        ].filter(Boolean);
        add('1.5', 'Читабельно, без ошибок', sloppy > 6 ? 'warn' : 'ok', sloppy > 6 ? why.join(', ') : why.length ? 'мелочи: ' + why.join(', ') : 'грубых ошибок не видно');

        const share = this.fontShare(body);
        add(
            '1.6',
            'Times New Roman или Verdana, от 15',
            share >= 0.9 ? 'ok' : share >= 0.5 ? 'warn' : 'fail',
            share >= 0.9 ? '' : `так набрано ${Math.round(share * 100)}% текста`
        );

        // вложения — точно; ссылки на фотохостинги — «скорее всего есть» (жёлтым)
        mediaRule(body, add, '1.7', 'Есть фото или материалы');

        add(
            '1.8',
            'Нет поводов нарушать правила',
            BIO_PATTERNS.violation.test(text) ? 'warn' : 'ok',
            BIO_PATTERNS.violation.test(text) ? `есть «${text.match(BIO_PATTERNS.violation)[0]}»` : ''
        );

        const words = this.words(text);
        add(
            '1.9',
            `Объём ${BIO_LIMITS.minWords}–${BIO_LIMITS.maxWords} слов`,
            words >= BIO_LIMITS.minWords && words <= BIO_LIMITS.maxWords ? 'ok' : 'fail',
            `сейчас ${words}`
        );

        const age = +((text.match(/возраст\D{0,12}(\d{1,3})/i) || [])[1] || 0);
        const issues = [];
        if (!age) issues.push('возраст не найден');
        else {
            if (age < 14 || age > 90) issues.push(`возраст ${age} — нереалистично`);
            if (age < 18 && BIO_PATTERNS.grownUp.test(text)) issues.push(`${age} лет, но упоминается «${text.match(BIO_PATTERNS.grownUp)[0]}»`);
            // возраст и год / дата рождения: «родился в 1998 году», «Дата рождения: 12.05.1998»
            const by = text.match(/(?:родил\S*|рождени\S*)[^\n]{0,40}?\b(19[3-9]\d|20[0-2]\d)\b/i);
            if (by) {
                const yr = new Date().getFullYear() - Number(by[1]);
                if (Math.abs(yr - age) > 1) issues.push(`возраст ${age}, а по году рождения ${by[1]} — ${yr}`);
            }
            if (age < 22 && /окончил\S* (?:университет|институт|вуз|академи)|высше[ем] образовани/i.test(text)) issues.push(`${age} лет — рано для законченного высшего`);
            const kids = text.match(/(?:в|когда (?:ему|ей) было)\s+(\d{1,2})\s+(?:лет|год)/gi) || [];
            const over = kids.map(x => +x.match(/\d+/)[0]).filter(n => n > age);
            if (over.length) issues.push(`упоминается возраст ${over[0]} — больше, чем ему сейчас (${age})`);
        }
        // пол и «родился / родилась»
        const sex = (field('Пол') || '').toLowerCase();
        const he = (text.match(/\b(?:родился|вырос|окончил|переехал|решил|стал|начал)\b/gi) || []).length,
            she = (text.match(/\b(?:родилась|выросла|окончила|переехала|решила|стала|начала)\b/gi) || []).length;
        if (/^ж/.test(sex) && he > she + 1) issues.push('пол женский, а пишется «родился, вырос…»');
        if (/^м/.test(sex) && she > he + 1) issues.push('пол мужской, а пишется «родилась, выросла…»');
        add('1.10', 'Без противоречий', issues.length ? 'warn' : 'ok', issues.length ? issues.join('; ') : `возраст ${age}`);

        const missing = BIO_FORM.filter(f => !new RegExp(f.replace(/\s+/g, '\\s+'), 'i').test(text));
        // пункт есть, но пустой: «Пол:» и сразу следующий пункт
        const labels = BIO_FORM.map(f => f.replace(/\s+/g, '\\s+')).join('|');
        const empty = BIO_FORM.filter(f => !missing.includes(f)).filter(f => {
            const m = text.match(new RegExp(`${f.replace(/\s+/g, '\\s+')}\\s*[:—–-]?([\\s\\S]*?)(?=(?:${labels})\\s*[:—–-]|$)`, 'i'));
            return m && m[1].replace(/[\s:—–.-]+/g, '').length < 2;
        });
        add(
            'форма',
            'Все пункты формы',
            missing.length || empty.length ? 'fail' : 'ok',
            [missing.length && 'нет: ' + missing.join(', ').toLowerCase(), empty.length && 'пусто: ' + empty.join(', ').toLowerCase()].filter(Boolean).join('; ')
        );

        const count = st => res.filter(r => r.status === st).length;
        return { res, fails: count('fail'), warns: count('warn'), words, text };
    },

    reasons(report, statuses) {
        return report.res
            .filter(r => statuses.includes(r.status))
            .map(
                r =>
                    `• ${r.rule === 'форма' ? 'Форма' : 'Пункт ' + r.rule}: ${r.reason}${r.note ? ` (${r.note})` : ''}.`
            )
            .join('\n');
    },

    // ответы по итогам проверки, если ничего не нашлось, то {cursor} под свою причину
    answers(report) {
        const fails = this.reasons(report, ['fail']);
        const all = this.reasons(report, ['fail', 'warn']);
        return {
            deny: {
                id: 'bio-auto-deny',
                verdict: 'deny',
                title: 'Отказ по итогам проверки',
                text: `${fails || all || '{cursor}'}`
            },
            fix: {
                id: 'bio-auto-fix',
                verdict: 'review',
                title: 'На доработку',
                tail: 'На доработку — 24 часа.',
                open: true,
                text: `${all || '{cursor}'}\n\nНе исправлено за 24 часа — отказ.`
            },
            approve: {
                id: 'bio-auto-ok',
                verdict: 'approve',
                title: 'Биография одобрена',
                text: 'Требования соблюдены.'
            }
        };
    },

    // необязательная проверка орфографии через Яндекс.Спеллер (только по кнопке)
    spell(text) {
        return new Promise((resolve, reject) => {
            if (typeof GM_xmlhttpRequest !== 'function')
                return reject(new Error('менеджер скриптов не дал доступ к сети'));
            GM_xmlhttpRequest({
                method: 'POST',
                url: 'https://speller.yandex.net/services/spellservice.json/checkText',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                data: 'lang=ru,en&options=4&text=' + encodeURIComponent(text.slice(0, 9500)),
                timeout: 15000,
                onload: r => {
                    try {
                        resolve(JSON.parse(r.responseText));
                    } catch {
                        reject(new Error('непонятный ответ спеллера'));
                    }
                },
                onerror: () => reject(new Error('нет связи со спеллером')),
                ontimeout: () => reject(new Error('спеллер не ответил'))
            });
        });
    }
};

// проверка RP-ситуаций и неофициальных RP-организаций — по правилам разделов (как проверка биографий)

// фото и видео по ссылкам в посте (imgur, yapx, Диск, YouTube…): «скорее всего есть», если вложений нет
function postLinkMedia(body) {
    const out = { photo: [], video: [] };
    if (!body || typeof Lightbox === 'undefined') return out;
    const seen = new Set();
    body.querySelectorAll('a[href]').forEach(a => {
        if (a.closest('.bbCodeBlock--quote, .message-signature')) return;
        const u = Lightbox.url(a);
        if (seen.has(u)) return;
        seen.add(u);
        const r = Lightbox.resolve(u, false);
        if (!r) return;
        let host = '';
        try {
            host = new URL(u).hostname.replace(/^www\./, '');
        } catch {
            return;
        }
        const s = String(r);
        (s.startsWith(Lightbox.VID) || s.startsWith(Lightbox.EMB) || /youtu|rutube|vk(video)?\.|twitch|tiktok|vimeo/.test(host) ? out.video : out.photo).push(host);
    });
    return out;
}
// пункт «есть фото/видео»: вложения — точно, ссылки на фотохостинги — «скорее всего» (жёлтым), ничего — нет
function mediaRule(body, add, rule, name, wantVideo = true) {
    const media = Page.postMedia(body);
    const l = postLinkMedia(body);
    const links = l.photo.length + (wantVideo ? l.video.length : 0);
    const hosts = [...new Set([...l.photo, ...(wantVideo ? l.video : [])])].slice(0, 3).join(', ');
    if (media) add(rule, name, 'ok', `${media} шт. в посте${links ? ` + ${links} по ссылкам` : ''}`);
    else if (links) add(rule, name, 'warn', `скорее всего есть: ${links} ${links === 1 ? 'ссылка' : 'ссылки'} (${hosts}) — открой и проверь`);
    else add(rule, name, 'fail', 'ни вложений, ни ссылок на фото/видео');
}
// текст после подписи пункта формы до следующего пункта
function formPart(text, label, labels) {
    const i = text.search(new RegExp(label, 'i'));
    if (i < 0) return '';
    const rest = text.slice(i).replace(new RegExp('^.*?' + label + '[^:\\n]*:?', 'i'), '');
    const next = labels.map(l => rest.search(new RegExp(l, 'i'))).filter(x => x > 0);
    return next.length ? rest.slice(0, Math.min(...next)) : rest;
}
// небрежность: предложения с маленькой буквы и пробелы перед знаками; в коротком тексте хватает и двух
const sloppyOf = text => {
    const lowerStarts = (text.match(/[.!?]\s+[а-яё]/g) || []).length + (/^\s*[а-яё]/.test(text) ? 1 : 0);
    const spaces = (text.match(/\s[,.!?]/g) || []).length;
    const n = lowerStarts + spaces;
    const words = (text.match(/[A-Za-zА-Яа-яЁё]{2,}/g) || []).length;
    return { lowerStarts, spaces, n, bad: n > 6 || (n >= 2 && n > words / 60) };
};

// ---- RP-ситуация ----
const RPS_FORM = [
    ['Название', 'название'],
    ['Пролог', 'пролог'],
    ['Сюжет', 'сюжет'],
    ['Эпилог', 'эпилог'],
    ['Ссылка на исходные материалы', 'ссылк[аи]\\s+на\\s+исходн']
];
const RPS_REASONS = {
    1.1: 'в RP-ситуации должна быть только внутриигровая информация',
    1.2: 'RP-ситуация должна быть составлена грамотно, с соблюдением правил орфографии и пунктуации',
    1.3: 'RP-ситуация должна быть правдоподобной, без сверхъестественных явлений',
    1.4: 'RP-ситуацию должны сопровождать скриншоты или видеоматериалы с места событий',
    1.5: 'название темы — по форме «[Краткое название события] Событие»',
    1.6: 'на скриншотах не должно быть OOC-информации и интерфейса',
    1.7: 'администрация не выдаёт деньги и имущество за одобренную RP-ситуацию',
    1.8: 'в конце нужна ссылка на исходные материалы с RP-отыгровками',
    1.9: 'текст — шрифтом Verdana или Times New Roman, размером от 15',
    '1.10': 'запрещено копировать чужие RP-ситуации',
    форма: 'заполните все пункты формы подачи'
};
const OOC_RE = /(^|[^а-яё])(ooc|оос|ирл|irl|в реальной жизни|в реале|discord|дискорд|телеграм|вконтакт|админ(истратор)?\s+(сервера|проекта)|репорт|\/(me|do|try|b|n)\s)/i;
const POWERS_RE = /сверхспособн|сверхъестеств|бессмерт|телепорт|телекинез|магическ|магия|колдов|призрак|воскрес|супергеро|читает мысли|невидимк|инопланет|зомби|вампир/i;
const REWARD_RE = /(выда(ть|йте)|прошу|хочу|дайте|получить)\s+[^.!?]{0,30}(деньг|денег|денежн|вознагражд|награ|компенсац|имуществ|машин|авто|дом|бизнес)/i;

// ---- неофициальная RP-организация ----
const ORG_LABELS = ['название', 'истори', 'состав', 'устав', 'описани', 'отличительн'];
const ORG_FORM = [
    ['Название организации', 'название'],
    ['История создания', 'истори[яи]\\s+создани'],
    ['Состав участников', 'состав\\s+участник'],
    ['Устав', 'устав'],
    ['Описание деятельности', 'описани[ея]\\s+деятельност'],
    ['Отличительная визуальная особенность', 'отличительн']
];
const ORG_REASONS = {
    крит1: 'для создания организации нужно минимум 3 участника',
    крит2: 'у организации должен быть чёткий род деятельности и своя история',
    крит3: 'описание должно быть составлено грамотно и читабельно',
    крит4: 'текст — шрифтом Verdana или Times New Roman, размером от 15',
    крит5: 'лидер должен иметь одобренную RP-биографию',
    1.1: 'организация не должна вести деятельность, нарушающую правила проекта',
    1.5: 'запрещено копировать чужие организации и воссоздавать распущенные',
    1.6: 'запрещено создавать организации в форме государственных фракций',
    1.8: 'название темы — по шаблону «Неофициальная RP организация [Название]»',
    1.9: 'название организации должно отражать её тематику',
    '1.10': 'заявка должна сопровождаться фото- или видеоматериалами',
    форма: 'заполните все пункты формы подачи заявки'
};
const STATE_RE = /росгвард|(^|[^а-яё])мвд|умвд|полици|гибдд|дпс|фсб|фсин|мчс|армия|армии|воинск|военн\S* част|прокуратур|правительств|минздрав|больниц|сми(?![а-яё])|омон|спецназ|следственн\S* комитет/i;
const ORG_BAD_RE = /(продаж\S*|прода(ём|ем|ю))\s+[^.]{0,20}(вирт|аккаунт|ив(?![а-яё])|игров\S* валют)|(^|[^а-яё])чит(ы|ер|еры)(?![а-яё])|обман\S* игрок|слив\S* (организац|фракц)|багоюз/i;

const RpCheck = {
    // какой раздел: 'rps' — RP-ситуации, 'org' — неофициальные организации, '' — другое
    kind(packs) {
        const k = (packs || []).map(p => p.kind);
        if (k.includes('rps')) return 'rps';
        if (k.includes('org')) return 'org';
        const t = Page.section() + ' ' + Page.title();
        if (/rp\s*ситуац|рп\s*ситуац|ситуаци/i.test(t)) return 'rps';
        if (/неофиц|rp\s*организац|рп\s*организац/i.test(t)) return 'org';
        return '';
    },
    run(kind) {
        const body = Page.firstPost();
        if (!body) return null;
        const text = Page.postText(body);
        const title = Page.title();
        const res = [];
        const R = kind === 'org' ? ORG_REASONS : RPS_REASONS;
        const add = (rule, name, status, note) => res.push({ rule, name, status, note, reason: R[rule] });
        const sl = sloppyOf(text);
        const share = BioCheck.fontShare(body);
        const fontSt = share >= 0.9 ? 'ok' : share >= 0.5 ? 'warn' : 'fail';
        const fontNote = share >= 0.9 ? '' : `так набрано ${Math.round(share * 100)}% текста`;
        const words = BioCheck.words(text);
        if (kind === 'rps') {
            const ooc = text.match(OOC_RE);
            add('1.1', 'Только внутриигровая информация', ooc ? 'warn' : 'ok', ooc ? `есть «${ooc[0].trim()}» — проверь` : '');
            add('1.2', 'Грамотно', sl.bad ? 'warn' : 'ok', sl.bad ? `${sl.lowerStarts} предл. с маленькой буквы, ${sl.spaces} пробелов перед знаками` : 'грубых ошибок не видно');
            const pw = text.match(POWERS_RE);
            add('1.3', 'Правдоподобно, без сверхъестественного', pw ? 'warn' : 'ok', pw ? `есть «${pw[0]}» — проверь` : '');
            mediaRule(body, add, '1.4', 'Скриншоты или видео с места событий');
            const t = title.replace(/^\s*(на рассмотрении|одобрено|отказано|закрыто|на доработке)\s*/i, '');
            const okTitle = /^\s*\[[^\]]{2,60}\]\s*\S.{1,}/.test(t);
            add('1.5', 'Название «[Краткое название] Событие»', okTitle ? 'ok' : 'fail', okTitle ? '' : `сейчас «${title}»`);
            add('1.6', 'На скриншотах нет OOC и интерфейса', 'manual', 'открой скриншоты и посмотри');
            const rw = text.match(REWARD_RE);
            add('1.7', 'Не просит деньги или имущество', rw ? 'warn' : 'ok', rw ? `есть «${rw[0]}»` : '');
            const src = formPart(text, 'ссылк[аи]\\s+на\\s+исходн', []);
            const tailLinks = body.querySelectorAll('a[href]').length;
            const hasSrc = /https?:\/\/\S+/.test(src) || (src !== '' && tailLinks > 0 && /\S/.test(src));
            add('1.8', 'В конце ссылка на исходные материалы', hasSrc ? 'ok' : src !== '' ? 'fail' : 'fail', hasSrc ? '' : src !== '' ? 'пункт есть, ссылки после него нет' : 'пункта «Ссылка на исходные материалы» нет');
            add('1.9', 'Verdana или Times New Roman, от 15', fontSt, fontNote);
            add('1.10', 'Не скопирована', 'manual', 'автоматически не проверить');
            const miss = RPS_FORM.filter(([, re]) => !new RegExp(re, 'i').test(text)).map(x => x[0]);
            add('форма', 'Все пункты формы', miss.length ? 'fail' : 'ok', miss.length ? 'нет: ' + miss.join(', ').toLowerCase() : '');
        } else {
            const members = formPart(text, 'состав\\s+участник', ORG_LABELS.filter(x => x !== 'состав'));
            const nicks = [...new Set(members.match(/[A-Z][a-z]{1,15}_[A-Z][a-z]{1,15}/g) || [])];
            add('крит1', 'Минимум 3 участника', nicks.length >= 3 ? 'ok' : members && nicks.length ? 'fail' : 'warn', nicks.length ? `в составе ${nicks.length}: ${nicks.slice(0, 5).join(', ')}` : members ? 'ники в составе не найдены — проверь' : 'пункта «Состав участников» нет');
            const hist = formPart(text, 'истори[яи]\\s+создани', ORG_LABELS.filter(x => x !== 'истори'));
            const act = formPart(text, 'описани[ея]\\s+деятельност', ORG_LABELS.filter(x => x !== 'описани'));
            const hw = BioCheck.words(hist),
                aw = BioCheck.words(act);
            add('крит2', 'Чёткий род деятельности и история', hw >= 25 && aw >= 8 ? 'ok' : hw && aw ? 'warn' : 'fail', `история ${hw} сл., деятельность ${aw} сл.`);
            add('крит3', 'Грамотно и читабельно', sl.bad ? 'warn' : 'ok', sl.bad ? `${sl.lowerStarts} предл. с маленькой буквы, ${sl.spaces} пробелов перед знаками` : 'грубых ошибок не видно');
            add('крит4', 'Verdana или Times New Roman, от 15', fontSt, fontNote);
            add('крит5', 'У лидера одобренная RP-биография', 'manual', 'проверь в разделе биографий');
            const bad = text.match(ORG_BAD_RE);
            add('1.1', 'Деятельность не нарушает правила', bad ? 'warn' : 'ok', bad ? `есть «${bad[0].trim()}»` : '');
            add('1.5', 'Не копия и не распущенная ранее', 'manual', 'автоматически не проверить');
            const name = formPart(text, 'название', ORG_LABELS.filter(x => x !== 'название')).trim().split('\n')[0] || title;
            const st = (name + ' ' + title).match(STATE_RE);
            add('1.6', 'Не в форме госфракции', st ? 'warn' : 'ok', st ? `в названии «${st[0].trim()}»` : '');
            const t = title.replace(/^\s*(на рассмотрении|одобрено|отказано|закрыто|на доработке)\s*/i, '');
            const okTitle = /неофициальн\S*\s+(rp|рп)\s+организаци\S*\s*\S{2,}/i.test(t);
            add('1.8', 'Название «Неофициальная RP организация [Название]»', okTitle ? 'ok' : 'fail', okTitle ? '' : `сейчас «${title}»`);
            add('1.9', 'Название отражает тематику', 'manual', name ? `«${name.trim().slice(0, 50)}»` : '');
            mediaRule(body, add, '1.10', 'Фото- или видеоматериалы');
            const miss = ORG_FORM.filter(([, re]) => !new RegExp(re, 'i').test(text)).map(x => x[0]);
            add('форма', 'Все пункты формы', miss.length ? 'fail' : 'ok', miss.length ? 'нет: ' + miss.join(', ').toLowerCase() : '');
        }
        const count = s => res.filter(r => r.status === s).length;
        return { kind, res, fails: count('fail'), warns: count('warn'), words, text };
    },
    reasons(report, statuses) {
        return report.res
            .filter(r => statuses.includes(r.status))
            .map(r => `• ${r.rule === 'форма' ? 'Форма' : /^крит/.test(r.rule) ? 'Критерии' : 'Пункт ' + r.rule}: ${r.reason}${r.note ? ` (${r.note})` : ''}.`)
            .join('\n');
    },
    answers(report) {
        const what = report.kind === 'org' ? 'Организация' : 'RP-ситуация';
        const id = report.kind === 'org' ? 'org' : 'rps';
        const fails = this.reasons(report, ['fail']);
        const all = this.reasons(report, ['fail', 'warn']);
        return {
            deny: { id: id + '-auto-deny', verdict: 'deny', title: 'Отказ по итогам проверки', text: `${fails || all || '{cursor}'}` },
            fix: { id: id + '-auto-fix', verdict: 'review', title: 'На доработку', tail: 'На доработку — 24 часа.', open: true, text: `${all || '{cursor}'}\n\nНе исправлено за 24 часа — отказ.` },
            approve: { id: id + '-auto-ok', verdict: 'approve', title: `${what} одобрена`, text: 'Требования соблюдены.' }
        };
    }
};

// проверки разделов: биография, RP-ситуация, организация — у всех одно окно
const CHECKS = {
    bio: { title: 'биографии', run: () => BioCheck.run(), answers: r => BioCheck.answers(r) },
    rps: { title: 'RP-ситуации', run: () => RpCheck.run('rps'), answers: r => RpCheck.answers(r) },
    org: { title: 'организации', run: () => RpCheck.run('org'), answers: r => RpCheck.answers(r) }
};

// обменник баллов агентов поддержки: цены — из первого сообщения темы, в каждой заявке справа —
// хватает ли баллов на то, что агент просит
const Points = {
    // тема обменника: «Обменник баллов», «Обмен баллов», «Магазин баллов»…
    isThread() {
        const t = `${Page.title()} ${Page.section()}`;
        return Page.isThread() && /обменник|обмен\S*\s+балл|балл\S*\s+(?:на|обмен)|магазин\s+балл/i.test(t);
    },
    // показываем тем, кому виден набор ответов обменника (АП, главная администрация, свой набор)
    visible() {
        const p = DEFAULT_PACKS.find(x => x.id === 'points');
        return !!p && Access.packVisible(p);
    },
    num(s) {
        return Number(String(s).replace(/[\s .,]/g, ''));
    },
    // слово без окончания: «кейсы» и «кейс», «машину» и «машина» совпадут
    stem(w) {
        w = w.toLowerCase().replace(/ё/g, 'е');
        return w.length > 5 ? w.slice(0, w.length - 2) : w.length > 3 ? w.slice(0, w.length - 1) : w;
    },
    words(s) {
        return (String(s).toLowerCase().match(/[a-zа-яё0-9]{2,}/gi) || []).filter(w => !/^(бал+\S*|шт|за|на|из|до|от|по|или|для|все|всего|любой|любого)$/i.test(w)).map(w => this.stem(w));
    },
    // прайс из текста первого сообщения: «Название — 150 баллов», «150 баллов — Название», «Название: 150 б.»
    parsePrices(text) {
        const out = [];
        const UNIT = '(?:бал+\\S*|б\\.?|points?|pts)';
        String(text)
            .split('\n')
            .map(l => l.replace(/[•●▪►✅✔️⭐*]+/g, ' ').replace(/\s+/g, ' ').trim())
            .filter(l => l.length > 3 && l.length < 160)
            .forEach(l => {
                let m = l.match(new RegExp(`^(?:\\d{1,2}[.)]\\s*)?(.{2,90}?)\\s*[-—–:=|]+\\s*(\\d[\\d\\s.]*)\\s*${UNIT}`, 'i'));
                let name, price;
                if (m) (name = m[1]), (price = this.num(m[2]));
                else {
                    m = l.match(new RegExp(`^(?:\\d{1,2}[.)]\\s*)?(\\d[\\d\\s.]*)\\s*${UNIT}\\s*[-—–:=|]+\\s*(.{2,90})$`, 'i'));
                    if (m) (name = m[2]), (price = this.num(m[1]));
                }
                if (!name || !(price > 0) || price > 1e7) return;
                name = name.replace(/[«»"]/g, '').replace(/\s*[-—–:=|]+\s*$/, '').trim();
                // строки-правила и итоги — не товары
                if (/^(?:итого|всего)|баланс|у\s+вас|минимал|максимал|правил|срок/i.test(name) || this.words(name).length === 0) return;
                out.push({ name, price, w: this.words(name) });
            });
        return out;
    },
    // цены этой темы: с первой страницы сразу, иначе — подгружаем первую страницу (раз в 6 часов)
    async prices() {
        const base = Page.threadBase();
        if (!base) return [];
        const first = Page.firstPost();
        if (first) {
            const list = this.parsePrices(Page.postText(first));
            if (list.length) Store.set('pts2:' + base, { at: Date.now(), list });
            return list;
        }
        const c = Store.get('pts2:' + base, null);
        if (c && Date.now() - c.at < 6 * 3600e3) return c.list;
        try {
            const r = await fetch(base, { credentials: 'include' });
            const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
            const body = doc.querySelector('.message--post .message-body .bbWrapper, .message-body .bbWrapper');
            const list = body ? this.parsePrices(Page.postText(body)) : [];
            Store.set('pts2:' + base, { at: Date.now(), list });
            return list;
        } catch {
            return c ? c.list : [];
        }
    },
    // слова совпадают, если одно — начало другого: «баннера» и «баннер», «предупреждений» и «предупреждению»
    same(a, b) {
        if (a === b) return true;
        const n = Math.min(a.length, b.length);
        return n >= 4 && (a.startsWith(b.slice(0, n)) || b.startsWith(a.slice(0, n)));
    },
    // заявка: сколько баллов у агента и что он берёт (по форме «2. Ваше кол-во баллов: / 3. На что хотите обменять баллы:»)
    parseApp(text, prices) {
        const t = String(text);
        const NUM = '(\\d{1,3}(?:[ \\u00a0]\\d{3})+|\\d+)';
        // баланс — только из своей строки (иначе «85» и «3.» со следующей склеиваются в «853»); «балов» тоже бывает
        const balRe = [
            new RegExp(`(?:баланс|кол-?во\\s+бал+[а-яё]*|количество\\s+бал+[а-яё]*|накоплен\\S*|имеющ\\S*\\s+бал+[а-яё]*|мои\\s+бал+[а-яё]*)[^\\d\\n]{0,25}${NUM}`, 'i'),
            new RegExp(`(?:у\\s+меня|имею|имеется|накопил\\S*|на\\s+(?:счету|счёте|балансе))[^\\d\\n]{0,20}${NUM}\\s*(?:бал|б\\b)`, 'i'),
            new RegExp(`^[ \\t]*(?:\\d{1,2}[.)]\\s*)?бал+[а-яё]*[ \\t]*[:—–-][ \\t]*${NUM}`, 'im')
        ];
        let have = null;
        for (const re of balRe) {
            const m = t.match(re);
            if (m) {
                have = this.num(m[1]);
                break;
            }
        }
        // что берёт: пункт «На что хотите обменять» — его строка после двоеточия и следующие строки до «4. Дата»
        const lines = t.split('\n');
        let want = '';
        const at = lines.findIndex(l => /на\s+что\s+(?:хотите|хочу)|обменя\S*\s+(?:бал+\S*\s+)?на|что\s+хотите|хочу\s+(?:обменять|получить|приобрести)|желаю/i.test(l));
        if (at >= 0) {
            const head = lines[at];
            want = head.includes(':') ? head.slice(head.indexOf(':') + 1) : head.replace(/^.*?(?:хочу|желаю)\s+(?:обменять\s+(?:бал+\S*\s+)?на|получить|приобрести)?/i, '');
            for (let i = at + 1; i < lines.length && i < at + 6; i++) {
                if (/^\s*\d[.)]|дата|^\s*ник/i.test(lines[i])) break;
                want += '\n' + lines[i];
            }
        }
        // несколько позиций: «VIP и 100 000 рублей», через запятую, плюс или с новой строки
        const parts = want
            .split(/\n|,|;|\+|\sи\s/i)
            .map(x => x.replace(/[-—–]\s*\d[\d\s]*\s*бал+\S*\.?/gi, '').trim())
            .filter(x => this.words(x).length);
        const items = [];
        parts.forEach(part => {
            const ww = this.words(part).filter(w => !/^\d+$/.test(w));
            if (!ww.length) return;
            let best = null;
            prices.forEach(p => {
                const hits = ww.filter(w => p.w.some(x => this.same(w, x))).length;
                if (!hits) return;
                const cov = hits / ww.length,
                    score = cov + (hits / p.w.length) * 0.3;
                if ((cov >= 0.6 || (hits >= 2 && hits / p.w.length >= 0.5)) && (!best || score > best.score)) best = { p, score };
            });
            if (!best || items.some(x => x.name === best.p.name)) return;
            // количество: «2 шт», «x2», «2 раза»
            const qm = part.match(/(?:^|\s)(\d{1,2})\s*(?:шт\S*|раз\S*|x|х|×)|(?:x|х|×)\s*(\d{1,2})\b/i);
            const q = qm ? Math.max(1, Math.min(20, Number(qm[1] || qm[2]))) : 1;
            items.push({ name: best.p.name, price: best.p.price, q });
        });
        // сумма, которую агент указал сам: «Стоимость: 300 баллов», «Итого 300»
        const sm = t.match(new RegExp(`(?:стоимост\\S*|итого|сумм\\S*|цена|потрат\\S*|спиш\\S*)[^\\d\\n]{0,20}${NUM}`, 'i'));
        const need = items.length ? items.reduce((s, x) => s + x.price * x.q, 0) : sm ? this.num(sm[1]) : null;
        return { have, need, items, stated: sm ? this.num(sm[1]) : null, asked: want.trim() };
    },
    badge(r) {
        const f = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
        const what = r.items.length ? r.items.map(x => `${x.name}${x.q > 1 ? ' ×' + x.q : ''} — ${f(x.price * x.q)}`).join('\n') : r.asked ? `«${r.asked.slice(0, 80)}» — такого нет в прайсе первого сообщения` : 'Товар не указан';
        let cls, txt;
        if (r.need == null && r.have == null) return null;
        if (r.need == null) (cls = 'unk'), (txt = r.asked ? `Баланс ${f(r.have)} · нет в прайсе` : `Баланс ${f(r.have)} · товар не указан`);
        else if (r.have == null) (cls = 'unk'), (txt = `Нужно ${f(r.need)} · баланс не указан`);
        else if (r.have >= r.need) (cls = 'ok'), (txt = `Хватает: нужно ${f(r.need)}, есть ${f(r.have)}`);
        else (cls = 'no'), (txt = `Не хватает ${f(r.need - r.have)}: нужно ${f(r.need)}, есть ${f(r.have)}`);
        const warn = r.stated != null && r.need != null && r.items.length && r.stated !== r.need ? `\nАгент указал сумму ${f(r.stated)} — по прайсу ${f(r.need)}` : '';
        return { cls, txt, title: `${what}${warn}` };
    },
    async mark() {
        if (Unpun.isThread()) return Unpun.mark();
        if (!this.isThread() || !this.visible()) return;
        const prices = await this.prices();
        if (!prices.length) return;
        this.css();
        this.each(own => this.badge(this.parseApp(Page.postText(own), prices)));
    },
    // пометка справа в шапке каждого сообщения, кроме первого; цитаты чужих заявок не считаются
    each(fn) {
        const firstId = (() => {
            const f = Page.firstPost();
            const m = f && f.closest('.message');
            return m ? m.id : '';
        })();
        document.querySelectorAll('.message--post').forEach(msg => {
            if (msg.id && msg.id === firstId) return;
            if (msg.querySelector('.vd-pts')) return;
            const body = msg.querySelector('.message-body .bbWrapper');
            if (!body) return;
            const own = body.cloneNode(true);
            own.querySelectorAll('.bbCodeBlock--quote, blockquote').forEach(q => q.remove());
            const b = fn(own, msg);
            if (!b) return;
            const el = document.createElement('span');
            el.className = 'vd-pts ' + b.cls;
            el.title = b.title;
            el.textContent = (b.cls === 'ok' ? '✓ ' : b.cls === 'no' ? '✗ ' : '? ') + b.txt;
            const spot = msg.querySelector('.message-attribution-opposite') || msg.querySelector('.message-attribution');
            if (spot && spot.tagName === 'UL') {
                const li = document.createElement('li');
                li.appendChild(el);
                spot.prepend(li);
            } else if (spot) spot.prepend(el);
            else body.before(el);
        });
    },
    css() {
        if (!document.getElementById('vd-pts-css')) {
            const st = document.createElement('style');
            st.id = 'vd-pts-css';
            st.textContent = `.vd-pts { display: inline-flex; align-items: center; gap: 5px; margin: 0 8px; padding: 2px 9px; border-radius: 999px; font: 600 11.5px/1.5 system-ui, sans-serif; white-space: nowrap; cursor: help; }
.vd-pts.ok { color: #7ee2a8; background: rgba(47,191,113,.14); border: 1px solid rgba(47,191,113,.4); }
.vd-pts.no { color: #ff9b9e; background: rgba(229,72,77,.14); border: 1px solid rgba(229,72,77,.45); }
.vd-pts.unk { color: #c9cdd6; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); }
@media (max-width: 650px) { .vd-pts { white-space: normal; margin: 4px 0 0; } }`;
            document.head.appendChild(st);
        }
    }
};

// снятие наказаний агентам поддержки: правила (сколько ждать и сколько баллов) — из темы по ссылке в первом сообщении,
// в каждой заявке — можно ли уже снимать
const UNPUN_DEFAULT = [
    { k: 'warn', name: 'Предупреждение', re: /предупрежд/i, days: 1, cost: 25 },
    { k: 'rep', name: 'Выговор', re: /выговор/i, days: 2, cost: 35 },
    { k: 'strict', name: 'Строгий выговор', re: /строг\S*\s+выговор/i, task: true }
];
const Unpun = {
    isThread() {
        if (!Page.isThread() || !/сняти\S*\s+наказани|снять\s+наказани/i.test(`${Page.title()} ${Page.section()}`)) return false;
        const p = DEFAULT_PACKS.find(x => x.id === 'unpun');
        return !!p && Access.packVisible(p);
    },
    // правила из текста: «Для снятия предупреждения: … Минимальное время … - 1 день. … Стоимость …: 25 баллов»
    parseRules(text) {
        const out = UNPUN_DEFAULT.map(r => Object.assign({}, r));
        const blocks = String(text).split(/для\s+сняти\S*\s+/i).slice(1);
        blocks.forEach(b => {
            const head = b.slice(0, 40);
            const r = /строг/i.test(head) ? out[2] : /выговор/i.test(head) ? out[1] : /предупрежд/i.test(head) ? out[0] : null;
            if (!r) return;
            const d = b.match(/минимальн\S*\s+врем\S*[^\d\n]{0,40}(\d+)\s*(д|ч)/i);
            if (d) (r.days = d[2].toLowerCase() === 'ч' ? Number(d[1]) / 24 : Number(d[1])), (r.task = false);
            const c = b.match(/стоимост\S*[^\d\n]{0,40}(\d+)\s*бал/i);
            if (c) (r.cost = Number(c[1])), (r.task = false);
            if (/задани/i.test(b) && !d && !c) r.task = true;
        });
        return out;
    },
    async rules() {
        const base = Page.threadBase();
        const key = 'unpun:' + base;
        const c = Store.get(key, null);
        if (c && Date.now() - c.at < 6 * 3600e3) return c.list;
        let list = UNPUN_DEFAULT;
        try {
            // первое сообщение темы: ссылка «кликабельно» ведёт в тему с правилами
            let first = Page.firstPost();
            if (!first) {
                const r = await fetch(base, { credentials: 'include' });
                first = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('.message-body .bbWrapper');
            }
            const a = first && [...first.querySelectorAll('a[href*="/threads/"]')].find(x => !x.href.includes(base));
            if (a) {
                const r = await fetch(a.href, { credentials: 'include' });
                const body = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('.message-body .bbWrapper');
                if (body) list = this.parseRules(Page.postText(body));
            }
        } catch {
            /* нет связи — правила по умолчанию */
        }
        Store.set(key, { at: Date.now(), list: list.map(r => Object.assign({}, r, { re: undefined })) });
        return list;
    },
    // дата и время наказания из заявки → мс (время МСК)
    // дата и время наказания из заявки → мс (время МСК); { bad: 'как написано' }, если дату не разобрать
    when(text) {
        const line = (text.match(/дата[^\n\d]{0,40}([^\n]*)/i) || [])[1];
        if (!line || !/\d/.test(line)) return null;
        // «19.11.2026», «19.11.26», «19.11», «1911.2026» (без точки между днём и месяцем)
        const d = line.match(/(?:^|\D)(\d{2})(\d{2})[./\-](\d{4}|\d{2})(?!\d)/) || line.match(/(\d{1,2})[./\-\s](\d{1,2})(?:[./\-\s](\d{4}|\d{2})(?!\d))?/);
        const day = d && Number(d[1]),
            mon = d && Number(d[2]);
        if (!d || day < 1 || day > 31 || mon < 1 || mon > 12) return { bad: line.trim().slice(0, 20) };
        const y = !d[3] ? new Date().getFullYear() : d[3].length === 2 ? 2000 + Number(d[3]) : Number(d[3]);
        // время: подпись пункта бывает разорвана переносом («Время получения наказ\nания: 6:43»)
        const t = text.match(/время[^\d]{0,60}?(\d{1,2})[:.](\d{2})/i);
        return Date.UTC(y, mon - 1, day, t ? Number(t[1]) : 0, t ? Number(t[2]) : 0) - 3 * 3600e3;
    },
    check(text, posted, rules) {
        const kindLine = (text.match(/вид[^\n:]*[:—–-]?\s*([^\n]*)/i) || [])[1] || text;
        const R = k => rules.find(r => r.k === k);
        // с опечатками: «преупреждение», «выгавор», «пред», «варн»
        const r = /стр[оа]г/i.test(kindLine) ? R('strict') : /в[ыи]г[оа]в[оа]р/i.test(kindLine) ? R('rep') : /пр[еи]д?у?пр[еи]ж?д|пр[еи]дупр|упрежд|варн|warn|(?:^|[^а-яё])пред(?![а-яё])/i.test(kindLine) ? R('warn') : null;
        if (!r) return { cls: 'unk', txt: 'Вид наказания не понятен', title: `«${kindLine.trim().slice(0, 60)}»` };
        if (r.task) return { cls: 'no', txt: `${r.name} — только через задание КАП/ЗКАП`, title: 'Снимается строго через задание от Главного Следящего или его Заместителя' };
        const at = this.when(text);
        const cost = r.cost ? ` · ${r.cost} баллов` : '';
        if (at == null) return { cls: 'unk', txt: `${r.name}${cost} · дата не указана`, title: `Снимать можно через ${r.days} дн. после получения` };
        if (at.bad) return { cls: 'unk', txt: `${r.name}${cost} · дата с ошибкой: «${at.bad}»`, title: `Снимать можно через ${r.days} дн. после получения — проверь дату у агента` };
        const days = (posted - at) / 864e5;
        const shown = days < 0 ? 0 : Math.floor(days * 10) / 10;
        if (days >= r.days)
            return { cls: 'ok', txt: `Можно снять: прошло ${shown} дн. из ${r.days}${cost}`, title: `${r.name}: получено ${new Date(at + 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')} МСК, заявка подана через ${shown} дн.` };
        return { cls: 'no', txt: `Рано: прошло ${shown} дн., нужно ${r.days}${cost}`, title: `${r.name}: снимать можно не раньше чем через ${r.days} дн. после получения` };
    },
    async mark() {
        const rules = await this.rules();
        Points.css();
        Points.each((own, msg) => {
            const text = Page.postText(own);
            // заявка по форме: есть «вид … наказания»
            if (!/вид[^\n]{0,30}наказани|снимаем/i.test(text)) return null;
            const tm = msg.querySelector('.message-attribution time[datetime], time[data-time]');
            const posted = tm ? (tm.dataset.time ? Number(tm.dataset.time) * 1000 : Date.parse(tm.getAttribute('datetime'))) : Date.now();
            return this.check(text, posted, rules.map(r => Object.assign({}, r, { re: undefined })));
        });
    }
};

// генеративные обои
// фоны рисуются в canvas по seed, один seed = одна картинка
// в углу метка VERDICT
function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function noise2(seed) {
    const r = rng(seed),
        p = new Uint8Array(512),
        g = [];
    for (let i = 0; i < 256; i++) {
        p[i] = i;
        const a = r() * Math.PI * 2;
        g.push([Math.cos(a), Math.sin(a)]);
    }
    for (let i = 255; i > 0; i--) {
        const j = (r() * (i + 1)) | 0;
        [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const dot = (h, x, y) => {
        const v = g[h & 255];
        return v[0] * x + v[1] * y;
    };
    const n = (x, y) => {
        const X = Math.floor(x),
            Y = Math.floor(y),
            xf = x - X,
            yf = y - Y,
            xi = X & 255,
            yi = Y & 255;
        const u = fade(xf),
            v = fade(yf);
        const aa = p[p[xi] + yi],
            ab = p[p[xi] + yi + 1],
            ba = p[p[xi + 1] + yi],
            bb = p[p[xi + 1] + yi + 1];
        const x1 = dot(aa, xf, yf) + u * (dot(ba, xf - 1, yf) - dot(aa, xf, yf));
        const x2 = dot(ab, xf, yf - 1) + u * (dot(bb, xf - 1, yf - 1) - dot(ab, xf, yf - 1));
        return x1 + v * (x2 - x1);
    };
    return (x, y, oct = 4) => {
        let s = 0,
            amp = 0.5,
            f = 1;
        for (let o = 0; o < oct; o++) {
            s += amp * n(x * f, y * f);
            amp *= 0.5;
            f *= 2;
        }
        return s;
    };
}
const PALETTES = [
    ['#0b0f1a', '#1b2a4a', '#3d5a99', '#ff4d6d', '#ffd6a5'],
    ['#07070b', '#2a0b2e', '#7a1c4b', '#ff3864', '#ffb86b'],
    ['#050a0a', '#0b2b26', '#14675b', '#2ec4b6', '#cbf3f0'],
    ['#0a0a0f', '#1d1b3a', '#4b3f9e', '#9d7bff', '#ffe1ff'],
    ['#0c0806', '#2b1810', '#7a3b1d', '#ff7a2f', '#ffd29d'],
    ['#05070d', '#0d1b2a', '#1b4965', '#5fa8d3', '#e0fbfc'],
    ['#0a0507', '#2d0a12', '#6b0f1a', '#e5484d', '#f8c8c8'],
    ['#06060a', '#141422', '#2e2e4f', '#7c7cff', '#d6d6ff']
];
const hexRgb = h => {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const ramp = (pal, t) => {
    t = Math.max(0, Math.min(0.9999, t)) * (pal.length - 1);
    const i = Math.floor(t);
    return mix(hexRgb(pal[i]), hexRgb(pal[i + 1]), t - i);
};

const GENERATORS = {
    nightroad: {
        name: 'Ночная трасса',
        draw(c, w, h, r, pal) {
            const sky = c.createLinearGradient(0, 0, 0, h);
            sky.addColorStop(0, pal[0]);
            sky.addColorStop(0.55, pal[1]);
            sky.addColorStop(0.62, pal[2]);
            c.fillStyle = sky;
            c.fillRect(0, 0, w, h);
            const hz = h * 0.6;
            for (let i = 0; i < 160; i++) {
                c.fillStyle = `rgba(255,255,255,${r() * 0.6})`;
                c.fillRect(r() * w, r() * hz * 0.8, 1.2, 1.2);
            }
            // город на горизонте
            for (let x = 0; x < w; ) {
                const bw = 20 + r() * 60,
                    bh = 20 + r() * h * 0.22;
                c.fillStyle = pal[0];
                c.fillRect(x, hz - bh, bw, bh);
                for (let wy = hz - bh + 6; wy < hz - 4; wy += 7)
                    for (let wx = x + 4; wx < x + bw - 4; wx += 6)
                        if (r() < 0.22) {
                            c.fillStyle = `rgba(255,214,165,${0.3 + r() * 0.6})`;
                            c.fillRect(wx, wy, 2, 3);
                        }
                x += bw + r() * 6;
            }
            c.fillStyle = pal[0];
            c.fillRect(0, hz, w, h - hz);
            // световые следы фар
            const vp = w * (0.35 + r() * 0.3);
            for (let i = 0; i < 26; i++) {
                const side = r() < 0.5 ? -1 : 1,
                    spread = (0.2 + r() * 1.1) * w;
                c.strokeStyle =
                    side < 0
                        ? `rgba(255,${60 + r() * 60},${80 + r() * 40},${0.35 + r() * 0.5})`
                        : `rgba(255,${210 + r() * 40},${160 + r() * 60},${0.35 + r() * 0.5})`;
                c.lineWidth = 1 + r() * 3.5;
                c.shadowColor = c.strokeStyle;
                c.shadowBlur = 18;
                c.beginPath();
                c.moveTo(vp, hz);
                c.lineTo(vp + side * spread, h + 20);
                c.stroke();
            }
            c.shadowBlur = 0;
            const glow = c.createRadialGradient(vp, hz, 0, vp, hz, w * 0.5);
            glow.addColorStop(0, U.hexA(pal[3], 0.35));
            glow.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = glow;
            c.fillRect(0, 0, w, h);
        }
    },
    aurora: {
        name: 'Аврора',
        draw(c, w, h, r, pal) {
            c.fillStyle = pal[0];
            c.fillRect(0, 0, w, h);
            for (let i = 0; i < 220; i++) {
                c.fillStyle = `rgba(255,255,255,${r() * 0.5})`;
                c.fillRect(r() * w, r() * h, 1, 1);
            }
            c.globalCompositeOperation = 'lighter';
            for (let b = 0; b < 6; b++) {
                const col = pal[2 + (b % 3)],
                    y0 = h * (0.2 + r() * 0.35),
                    amp = h * (0.05 + r() * 0.12),
                    f = 1 + r() * 3,
                    ph = r() * 6;
                for (let x = 0; x < w; x += 3) {
                    const y = y0 + Math.sin((x / w) * Math.PI * f + ph) * amp;
                    const g = c.createLinearGradient(x, y - h * 0.3, x, y);
                    g.addColorStop(0, 'rgba(0,0,0,0)');
                    g.addColorStop(0.75, U.hexA(col, 0.07 + r() * 0.05));
                    g.addColorStop(1, U.hexA(col, 0.16 + r() * 0.08));
                    c.fillStyle = g;
                    c.fillRect(x, y - h * 0.3, 3, h * 0.3 + 4);
                }
            }
            c.globalCompositeOperation = 'source-over';
            const g = c.createLinearGradient(0, h * 0.7, 0, h);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(1, pal[0]);
            c.fillStyle = g;
            c.fillRect(0, 0, w, h);
            c.fillStyle = pal[0];
            c.beginPath();
            c.moveTo(0, h);
            for (let x = 0; x <= w; x += 20)
                c.lineTo(x, h * 0.86 - Math.abs(Math.sin(x * 0.004 + r())) * h * 0.08 - r() * 6);
            c.lineTo(w, h);
            c.fill();
        }
    },
    synth: {
        name: 'Синтвейв',
        draw(c, w, h, r, pal) {
            const hz = h * 0.58,
                sky = c.createLinearGradient(0, 0, 0, hz);
            sky.addColorStop(0, pal[0]);
            sky.addColorStop(1, pal[2]);
            c.fillStyle = sky;
            c.fillRect(0, 0, w, hz);
            const cx = w * (0.3 + r() * 0.4),
                rad = h * 0.2;
            const sun = c.createLinearGradient(0, hz - rad * 2, 0, hz);
            sun.addColorStop(0, pal[4]);
            sun.addColorStop(1, pal[3]);
            c.fillStyle = sun;
            c.beginPath();
            c.arc(cx, hz, rad, Math.PI, 0);
            c.fill();
            c.fillStyle = pal[2];
            for (let i = 0; i < 7; i++) {
                const y = hz - rad * 0.12 - i * rad * 0.13;
                c.fillRect(cx - rad, y, rad * 2, 2 + i * 0.6);
            }
            c.fillStyle = pal[0];
            c.fillRect(0, hz, w, h - hz);
            c.strokeStyle = U.hexA(pal[3], 0.75);
            c.lineWidth = 1.3;
            c.shadowColor = pal[3];
            c.shadowBlur = 8;
            for (let i = 0; i < 18; i++) {
                const t = Math.pow(i / 18, 2.2),
                    y = hz + t * (h - hz);
                c.beginPath();
                c.moveTo(0, y);
                c.lineTo(w, y);
                c.stroke();
            }
            for (let i = -24; i <= 24; i++) {
                c.beginPath();
                c.moveTo(cx + i * 6, hz);
                c.lineTo(cx + i * w * 0.09, h);
                c.stroke();
            }
            c.shadowBlur = 0;
            c.fillStyle = pal[1];
            for (let x = 0; x < w; x += 2) {
                const m = Math.abs(Math.sin(x * 0.006 + r() * 0.02)) * h * 0.06 + Math.sin(x * 0.02) * 4;
                c.fillRect(x, hz - m, 2, m);
            }
        }
    },
    thunder: {
        name: 'Грозовая ночь',
        lowres: 0.5,
        // почти чёрное небо под анимированные молнии
        draw(c, w, h, r, pal, seed) {
            const n = noise2(seed),
                img = c.createImageData(w, h),
                d = img.data,
                sc = 3.2 / w;
            for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++) {
                    const t = y / h,
                        v = Math.max(0, n(x * sc, y * sc * 1.6, 5) * 1.5 + 0.35) * Math.max(0, 1 - t * 1.25);
                    const i = (y * w + x) * 4;
                    d[i] = 3 + v * 22;
                    d[i + 1] = 4 + v * 24;
                    d[i + 2] = 8 + v * 34;
                    d[i + 3] = 255;
                }
            c.putImageData(img, 0, 0);
            const g = c.createLinearGradient(0, h * 0.75, 0, h);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(1, 'rgba(0,0,0,.9)');
            c.fillStyle = g;
            c.fillRect(0, 0, w, h);
        }
    },
    smoke: {
        name: 'Дым',
        lowres: true,
        draw(c, w, h, r, pal, seed) {
            const n = noise2(seed),
                m = noise2(seed + 7),
                img = c.createImageData(w, h),
                d = img.data,
                sc = 3 / w;
            for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++) {
                    const qx = n(x * sc, y * sc, 3),
                        qy = m(x * sc + 5.2, y * sc + 1.3, 3);
                    const v = n(x * sc + 2.5 * qx, y * sc + 2.5 * qy, 5) * 1.4 + 0.45;
                    const col = ramp(pal, Math.max(0, v) * 0.95),
                        i = (y * w + x) * 4;
                    // дым языками снизу-слева, остальное тонет в темноте — текст читается
                    const mk = Math.pow(Math.max(0, Math.min(1, (y / h) * 1.1 + (1 - x / w) * 0.35 - 0.45 + qx * 0.7)), 1.5),
                        k = 0.1 + 0.42 * mk;
                    d[i] = col[0] * k;
                    d[i + 1] = col[1] * k;
                    d[i + 2] = col[2] * k;
                    d[i + 3] = 255;
                }
            c.putImageData(img, 0, 0);
        }
    },
    rain: {
        name: 'Дождь на стекле',
        draw(c, w, h, r, pal) {
            const g = c.createLinearGradient(0, 0, w, h);
            g.addColorStop(0, pal[1]);
            g.addColorStop(1, pal[0]);
            c.fillStyle = g;
            c.fillRect(0, 0, w, h);
            c.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 70; i++) {
                const x = r() * w,
                    y = r() * h,
                    rad = 20 + r() * 90,
                    col = pal[2 + ((r() * 3) | 0)];
                const b = c.createRadialGradient(x, y, 0, x, y, rad);
                b.addColorStop(0, U.hexA(col, 0.25 + r() * 0.25));
                b.addColorStop(0.7, U.hexA(col, 0.08));
                b.addColorStop(1, 'rgba(0,0,0,0)');
                c.fillStyle = b;
                c.beginPath();
                c.arc(x, y, rad, 0, 7);
                c.fill();
            }
            c.globalCompositeOperation = 'source-over';
            for (let i = 0; i < 420; i++) {
                const x = r() * w,
                    y = r() * h,
                    s = 1 + r() * 3.2;
                c.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.18})`;
                c.beginPath();
                c.ellipse(x, y, s, s * 1.25, 0, 0, 7);
                c.fill();
                if (r() < 0.12) {
                    c.fillRect(x - 0.5, y, 1, 20 + r() * 80);
                }
            }
        }
    },
    stars: {
        name: 'Созвездия',
        draw(c, w, h, r, pal) {
            const g = c.createRadialGradient(w * r(), h * r(), 0, w / 2, h / 2, w);
            g.addColorStop(0, pal[2]);
            g.addColorStop(0.5, pal[1]);
            g.addColorStop(1, pal[0]);
            c.fillStyle = g;
            c.fillRect(0, 0, w, h);
            for (let i = 0; i < 900; i++) {
                const s = r() < 0.97 ? 0.9 : 2;
                c.fillStyle = `rgba(255,255,255,${r() * 0.8})`;
                c.fillRect(r() * w, r() * h, s, s);
            }
            c.strokeStyle = U.hexA(pal[4], 0.35);
            c.lineWidth = 1;
            for (let k = 0; k < 7; k++) {
                let x = r() * w,
                    y = r() * h;
                c.beginPath();
                c.moveTo(x, y);
                const pts = 3 + ((r() * 5) | 0);
                for (let j = 0; j < pts; j++) {
                    x += (r() - 0.5) * 220;
                    y += (r() - 0.5) * 160;
                    c.lineTo(x, y);
                    c.fillStyle = pal[4];
                    c.fillRect(x - 1.5, y - 1.5, 3, 3);
                }
                c.stroke();
            }
        }
    },
    poly: {
        name: 'Полигоны',
        draw(c, w, h, r, pal) {
            const cols = 16,
                rows = 10,
                pts = [];
            for (let y = 0; y <= rows; y++)
                for (let x = 0; x <= cols; x++)
                    pts.push([
                        (x / cols) * w + (x % cols && (((r() - 0.5) * w) / cols) * 0.8),
                        (y / rows) * h + (y % rows && (((r() - 0.5) * h) / rows) * 0.8)
                    ]);
            const P = (x, y) => pts[y * (cols + 1) + x];
            const lx = r() * w,
                ly = r() * h * 0.5;
            for (let y = 0; y < rows; y++)
                for (let x = 0; x < cols; x++) {
                    const tri =
                        r() < 0.5
                            ? [
                                  [P(x, y), P(x + 1, y), P(x, y + 1)],
                                  [P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)]
                              ]
                            : [
                                  [P(x, y), P(x + 1, y + 1), P(x, y + 1)],
                                  [P(x, y), P(x + 1, y), P(x + 1, y + 1)]
                              ];
                    for (const t of tri) {
                        const cx = (t[0][0] + t[1][0] + t[2][0]) / 3,
                            cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
                        const dist = Math.hypot(cx - lx, cy - ly) / Math.hypot(w, h);
                        const col = ramp(pal, Math.max(0, 0.85 - dist * 1.4 + (r() - 0.5) * 0.12));
                        c.fillStyle = `rgb(${col})`;
                        c.strokeStyle = c.fillStyle;
                        c.beginPath();
                        c.moveTo(...t[0]);
                        c.lineTo(...t[1]);
                        c.lineTo(...t[2]);
                        c.closePath();
                        c.fill();
                        c.stroke();
                    }
                }
        }
    },
    dunes: {
        name: 'Дюны',
        draw(c, w, h, r, pal) {
            const sky = c.createLinearGradient(0, 0, 0, h);
            sky.addColorStop(0, pal[4]);
            sky.addColorStop(0.45, pal[3]);
            sky.addColorStop(1, pal[2]);
            c.fillStyle = sky;
            c.fillRect(0, 0, w, h);
            c.fillStyle = U.hexA('#ffffff', 0.85);
            c.beginPath();
            c.arc(w * (0.2 + r() * 0.6), h * (0.2 + r() * 0.15), h * 0.06, 0, 7);
            c.fill();
            for (let l = 0; l < 6; l++) {
                const base = h * (0.42 + l * 0.1),
                    amp = h * (0.03 + r() * 0.05),
                    f = 1 + r() * 2,
                    ph = r() * 6;
                c.fillStyle = `rgb(${ramp(pal, 0.75 - l * 0.13)})`;
                c.beginPath();
                c.moveTo(0, h);
                for (let x = 0; x <= w; x += 8)
                    c.lineTo(x, base + Math.sin((x / w) * Math.PI * f + ph) * amp + Math.sin(x * 0.01 + l) * amp * 0.3);
                c.lineTo(w, h);
                c.fill();
            }
        }
    },
    neon: {
        name: 'Неон',
        draw(c, w, h, r, pal) {
            c.fillStyle = pal[0];
            c.fillRect(0, 0, w, h);
            c.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 9; i++) {
                const col = pal[2 + ((r() * 3) | 0)];
                c.strokeStyle = U.hexA(col, 0.8);
                c.lineWidth = 2 + r() * 3;
                c.shadowColor = col;
                c.shadowBlur = 30;
                c.beginPath();
                const y = r() * h,
                    k = (r() - 0.5) * 1.2;
                c.moveTo(-50, y);
                c.bezierCurveTo(w * 0.3, y + k * h, w * 0.7, y - k * h, w + 50, y + (r() - 0.5) * h * 0.5);
                c.stroke();
            }
            c.shadowBlur = 0;
            c.globalCompositeOperation = 'source-over';
            const v = c.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7);
            v.addColorStop(0, 'rgba(0,0,0,0)');
            v.addColorStop(1, 'rgba(0,0,0,0.7)');
            c.fillStyle = v;
            c.fillRect(0, 0, w, h);
        }
    }
};

// ширина фона под экран: на 2K/4K и масштабе 125% фото 1920 и генерация 1600 заметно мылят.
// больше 2560 не берём: data-URL текущего фона должен влезать в localStorage форума
function wallW() {
    if (Perf.light()) return 1920;
    const d = window.devicePixelRatio || 1;
    const px = Math.round(Math.max(screen.width || 0, screen.height || 0) * d);
    return px > 2000 ? 2560 : 1920;
}

const Wallpaper = {
    _cache: new Map(),
    render(gen, seed, w = wallW(), h = Math.round((w * 9) / 16)) {
        // версия в ключе: после обновления генераторов старая картинка из кэша не показывается
        const key = `${BRAND.version}:${gen}:${seed}:${w}x${h}`;
        if (this._cache.has(key)) {
            const hit = this._cache.get(key);
            this._cache.delete(key);
            this._cache.set(key, hit);
            return hit;
        }
        // готовый фон с прошлой страницы: рисование и сжатие в JPEG занимают ~100 мс на каждом переходе
        try {
            const saved = JSON.parse(localStorage.getItem('vd.wallgen') || 'null');
            if (saved && saved.k === key) {
                this._cache.set(key, saved.u);
                return saved.u;
            }
        } catch {
            /* хранилище недоступно */
        }
        const G = GENERATORS[gen === 'topo' ? 'relief' : gen] || GENERATORS.nightroad;
        const r = rng(seed),
            pal = PALETTES[seed % PALETTES.length];
        const scale = G.lowres === true ? 0.3 : G.lowres || 1;
        const cw = Math.round(w * scale),
            ch = Math.round(h * scale);
        const cv = document.createElement('canvas');
        cv.width = cw;
        cv.height = ch;
        G.draw(cv.getContext('2d'), cw, ch, r, pal, seed);
        let out = cv;
        if (scale !== 1) {
            out = document.createElement('canvas');
            out.width = w;
            out.height = h;
            const oc = out.getContext('2d');
            oc.imageSmoothingQuality = 'high';
            oc.drawImage(cv, 0, 0, w, h);
        }

        const oc = out.getContext('2d');
        oc.font = `600 ${Math.max(9, w / 140)}px system-ui, sans-serif`;
        oc.fillStyle = 'rgba(255,255,255,0.16)';
        oc.textAlign = 'right';
        oc.fillText(`${BRAND.name} · ${gen}#${seed}`, w - 14, h - 12);
        const url = out.toDataURL('image/jpeg', w >= 1200 ? 0.92 : 0.88);
        this._cache.set(key, url);
        // запоминаем только фон страницы (большой размер), превью в настройках не храним
        if (w >= 1200)
            try {
                localStorage.setItem('vd.wallgen', JSON.stringify({ k: key, u: url }));
            } catch {
                /* мало места */
            }
        // большие фоны весят мегабайты — держим последние 4; превью в настройках (~15 КБ) — до 200, чтобы вкладка «Фон» открывалась без перерисовки
        const ks = [...this._cache.keys()],
            big = ks.filter(k => +k.split(':').pop().split('x')[0] >= 1200),
            small = ks.filter(k => !big.includes(k));
        big.slice(0, -4).concat(small.slice(0, -200)).forEach(k => this._cache.delete(k));
        return url;
    },

    current() {
        const t = Settings.get().theme,
            wall = t.wall;
        if (t.rotate !== 'off') {
            const gens = Object.keys(GENERATORS);
            let seed;
            if (t.rotate === 'hour') seed = Math.floor(Date.now() / 3600000);
            else {
                // один фон на всю страницу, даже если тема применяется повторно
                if (!this._visit) {
                    this._visit = Store.get('visitSeed', 1) + 1;
                    Store.set('visitSeed', this._visit);
                }
                seed = this._visit;
            }
            const photos = Store.get('photos', []);
            const pool = gens.length + photos.length;
            const pick = seed % pool;
            if (pick >= gens.length) return photos[pick - gens.length].src;
            return this.render(gens[pick], (seed * 7919) % 100000);
        }
        if (wall.kind === 'url' && wall.url) return wall.url;
        // видео без анимации (экономия, сайт логов) — его кадр
        if (wall.kind === 'video' && wall.id) return MIXKIT(wall.id).poster;
        if (wall.kind === 'yt' && wall.id) return YT_POSTER(wall.id);
        if (wall.kind === 'photo') {
            const p = Store.get('photos', []).find(x => x.id === wall.id);
            if (p) return p.src;
        }
        return this.render(wall.gen || 'nightroad', wall.seed || 1);
    }
};

// фото тем: через GM_xmlhttpRequest (unsplash режет хотлинк) в data-URL.
// превью и текущий фон лежат в localStorage форума, а не в GM: GM-значения грузятся на каждой странице
const Photo = {
    _mem: new Map(),
    _wait: new Map(),
    MEM: 8,
    THUMBS: 120,
    local(key, value) {
        try {
            if (value === undefined) return JSON.parse(localStorage.getItem('vd.' + key) || 'null');
            if (value === null) localStorage.removeItem('vd.' + key);
            else localStorage.setItem('vd.' + key, JSON.stringify(value));
            return true;
        } catch {
            // переполнено или запрещено, просто не кешируем
            return false;
        }
        return null;
    },
    // текущий фон-фото: без аргумента прочитать, null удалить
    wall(v) {
        if (!v) return this.local('wall', v);
        // фон в высоком разрешении весит больше: не влез, освобождаем место превью и пробуем ещё раз
        if (this.local('wall', v)) return true;
        this.local('wall', null);
        this.local('thumbs2', null);
        this._thumbs = {};
        if (this.local('wall', v)) return true;
        // последний шанс: кэш сгенерированного фона (он сейчас не показывается — фон фото)
        try {
            localStorage.removeItem('vd.wallgen');
        } catch {
            /* хранилище недоступно */
        }
        return this.local('wall', v);
    },
    // превью тем: читаем из хранилища один раз за страницу, пишем пачкой (окно настроек грузит их десятками)
    thumbs() {
        if (!this._thumbs) {
            // превью прошлых версий (480 px, ~1 МБ) — убираем, новые меньше
            try {
                localStorage.removeItem('vd.thumbs');
            } catch {
                /* хранилище недоступно */
            }
            this._thumbs = this.local('thumbs2') || {};
        }
        return this._thumbs;
    },
    saveThumbs() {
        clearTimeout(this._thumbsT);
        this._thumbsT = setTimeout(() => {
            const all = this._thumbs || {};
            Object.keys(all)
                .sort((a, b) => all[b].t - all[a].t)
                .slice(this.THUMBS)
                .forEach(k => delete all[k]);
            this.local('thumbs2', all);
        }, 800);
    },
    remember(url, data) {
        this._mem.delete(url);
        this._mem.set(url, data);
        while (this._mem.size > this.MEM) this._mem.delete(this._mem.keys().next().value);
    },
    load(url, { thumb = false } = {}) {
        if (!/^https:/.test(url)) return Promise.resolve(url);
        // превью и полное фото по одному адресу — разные картинки
        const mk = (thumb ? 't:' : '') + url;
        if (this._mem.has(mk)) return Promise.resolve(this._mem.get(mk));
        if (this._wait.has(mk)) return this._wait.get(mk);
        const thumbs = thumb ? this.thumbs() : null;
        if (thumbs && thumbs[url]) {
            this.remember(mk, thumbs[url].d);
            return Promise.resolve(thumbs[url].d);
        }
        const job = this.fetch(url)
            .then(data => (thumb ? this.shrink(data, 320, 0.7) : data))
            .then(data => {
                this.remember(mk, data);
                if (thumb) {
                    const all = this.thumbs();
                    all[url] = { d: data, t: Date.now() };
                    this.saveThumbs();
                }
                return data;
            })
            .finally(() => this._wait.delete(mk));
        this._wait.set(mk, job);
        return job;
    },
    // превью пережимаем в маленький JPEG
    shrink(data, w, q = 0.8) {
        return new Promise(res => {
            const img = new Image();
            img.onload = () => {
                const k = Math.min(1, w / img.width);
                const c = document.createElement('canvas');
                c.width = Math.round(img.width * k);
                c.height = Math.round(img.height * k);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                try {
                    res(c.toDataURL('image/jpeg', q));
                } catch {
                    res(data);
                }
            };
            img.onerror = () => res(data);
            img.src = data;
        });
    },
    fetch(url) {
        // без GM_xmlhttpRequest остаётся обычная загрузка картинкой
        if (typeof GM_xmlhttpRequest !== 'function')
            return new Promise((res, rej) => {
                const img = new Image();
                img.onload = () => res(url);
                img.onerror = () => rej(new Error('фото недоступно'));
                img.src = url;
            });
        return new Promise((res, rej) =>
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                responseType: 'blob',
                timeout: 25000,
                onload: r => {
                    const blob = r.response;
                    if (r.status !== 200 || !blob || !/^image\//.test(blob.type || '')) {
                        rej(new Error('фото недоступно'));
                        return;
                    }
                    const fr = new FileReader();
                    fr.onload = () => res(fr.result);
                    fr.onerror = () => rej(new Error('фото не прочиталось'));
                    fr.readAsDataURL(blob);
                },
                onerror: () => rej(new Error('нет связи')),
                ontimeout: () => rej(new Error('долго не отвечает'))
            })
        );
    }
};

// живой рельеф
// высоты: 3D-шум Перлина, z = время. изолинии: marching squares с интерполяцией,
// каждая 5-я толще и со свечением

function noise3(seed) {
    const r = rng(seed),
        p = new Uint8Array(512);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
        const j = (r() * (i + 1)) | 0;
        [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    const grad = (hash, x, y, z) => {
        const h = hash & 15,
            u = h < 8 ? x : y,
            v = h < 4 ? y : h === 12 || h === 14 ? x : z;
        return (h & 1 ? -u : u) + (h & 2 ? -v : v);
    };
    const noise = (x, y, z) => {
        const X = Math.floor(x) & 255,
            Y = Math.floor(y) & 255,
            Z = Math.floor(z) & 255;
        x -= Math.floor(x);
        y -= Math.floor(y);
        z -= Math.floor(z);
        const u = fade(x),
            v = fade(y),
            w = fade(z);
        const A = p[X] + Y,
            AA = p[A] + Z,
            AB = p[A + 1] + Z,
            B = p[X + 1] + Y,
            BA = p[B] + Z,
            BB = p[B + 1] + Z;
        return lerp(
            lerp(
                lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u),
                lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u),
                v
            ),
            lerp(
                lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u),
                lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u),
                v
            ),
            w
        );
    };
    return (x, y, z, oct = 4) => {
        let s = 0,
            amp = 0.5,
            f = 1;
        for (let o = 0; o < oct; o++) {
            s += amp * noise(x * f, y * f, z * f);
            amp *= 0.5;
            f *= 2;
        }
        return s;
    };
}

// рёбра клетки: 0 верх, 1 право, 2 низ, 3 лево; случай: TL=8 TR=4 BR=2 BL=1
const MS_CASES = [
    [],
    [[3, 2]],
    [[2, 1]],
    [[3, 1]],
    [[0, 1]],
    [
        [3, 0],
        [2, 1]
    ],
    [[0, 2]],
    [[3, 0]],
    [[3, 0]],
    [[0, 2]],
    [
        [0, 1],
        [3, 2]
    ],
    [[0, 1]],
    [[3, 1]],
    [[2, 1]],
    [[3, 2]],
    []
];

const Relief = {
    STEPS: 14, // сколько изолиний на всю высоту

    scene(seed, pal) {
        return { noise: noise3(seed), pal, line: hexRgb(pal[3]), glow: hexRgb(pal[4]) };
    },

    draw(ctx, w, h, sc, t = 0) {
        const cell = Math.max(4, Math.round(Math.min(w, h) / 110));
        const cols = Math.ceil(w / cell) + 1,
            rows = Math.ceil(h / cell) + 1;
        if (!sc.field || sc.field.length !== cols * rows) {
            sc.field = new Float32Array(cols * rows);
            // в воркере нет document
            sc.bg =
                typeof document === 'undefined' ? new OffscreenCanvas(cols, rows) : document.createElement('canvas');
            sc.bg.width = cols;
            sc.bg.height = rows;
            sc.img = sc.bg.getContext('2d').createImageData(cols, rows);
        }
        const f = sc.field,
            d = sc.img.data,
            k = 2.6 / Math.max(w, h),
            z = t * 0.045,
            ox = t * 0.012;
        const lo = hexRgb(sc.pal[0]),
            mid = hexRgb(sc.pal[1]),
            hi = hexRgb(sc.pal[2]);

        // поле высот и цвет низин/вершин
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const v = sc.noise(x * cell * k + ox, y * cell * k, z, 4) * 1.6 + 0.5;
                const i = y * cols + x;
                f[i] = v;
                const tt = Math.max(0, Math.min(1, v * 0.8));
                const col = tt < 0.5 ? mix(lo, mid, tt * 2) : mix(mid, hi, (tt - 0.5) * 2);
                d[i * 4] = col[0];
                d[i * 4 + 1] = col[1];
                d[i * 4 + 2] = col[2];
                d[i * 4 + 3] = 255;
            }
        }
        sc.bg.getContext('2d').putImageData(sc.img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sc.bg, 0, 0, cols * cell, rows * cell);

        // изолинии
        const minor = [],
            major = [];
        const S = this.STEPS;
        for (let y = 0; y < rows - 1; y++) {
            for (let x = 0; x < cols - 1; x++) {
                const i = y * cols + x;
                const a = f[i],
                    b = f[i + 1],
                    c = f[i + 1 + cols],
                    dd = f[i + cols];
                const kMin = Math.ceil(Math.min(a, b, c, dd) * S),
                    kMax = Math.floor(Math.max(a, b, c, dd) * S);
                if (kMin > kMax) continue;
                const x0 = x * cell,
                    y0 = y * cell,
                    x1 = x0 + cell,
                    y1 = y0 + cell;
                for (let lv = kMin; lv <= kMax; lv++) {
                    const L = lv / S;
                    const idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (dd > L ? 1 : 0);
                    const segs = MS_CASES[idx];
                    if (!segs.length) continue;
                    const out = lv % 5 === 0 ? major : minor;
                    const pt = e =>
                        e === 0
                            ? [x0 + (cell * (L - a)) / (b - a), y0]
                            : e === 1
                              ? [x1, y0 + (cell * (L - b)) / (c - b)]
                              : e === 2
                                ? [x0 + (cell * (L - dd)) / (c - dd), y1]
                                : [x0, y0 + (cell * (L - a)) / (dd - a)];
                    for (const [e1, e2] of segs) {
                        const p1 = pt(e1),
                            p2 = pt(e2);
                        out.push(p1[0], p1[1], p2[0], p2[1]);
                    }
                }
            }
        }
        const stroke = (arr, width, rgb, alpha) => {
            ctx.strokeStyle = `rgba(${rgb},${alpha})`;
            ctx.lineWidth = width;
            ctx.beginPath();
            for (let i = 0; i < arr.length; i += 4) {
                ctx.moveTo(arr[i], arr[i + 1]);
                ctx.lineTo(arr[i + 2], arr[i + 3]);
            }
            ctx.stroke();
        };
        const u = Math.max(1, Math.min(w, h) / 900);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        stroke(minor, 1.1 * u, sc.line, 0.5);
        stroke(major, 6 * u, sc.line, 0.1);
        stroke(major, 3 * u, sc.line, 0.22);
        stroke(major, 1.6 * u, mix(sc.line, sc.glow, 0.35), 0.95);

        // мягкая виньетка
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,.45)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
    }
};

GENERATORS.relief = {
    name: 'Рельеф',
    live: true,
    draw(c, w, h, r, pal, seed) {
        Relief.draw(c, w, h, Relief.scene(seed, pal), 0);
    }
};

// код воркера собирается из тех же функций через toString
const reliefWorkerSource = () => `
const rng = ${rng};
const noise3 = ${noise3};
const hexRgb = ${hexRgb};
const mix = ${mix};
const MS_CASES = ${JSON.stringify(MS_CASES)};
const Relief = { STEPS: ${Relief.STEPS}, ${Relief.scene}, ${Relief.draw} };
const raf = self.requestAnimationFrame ? f => self.requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);
let cv, ctx, sc, t = 0, speed = 0, last = 0, fps = 30;
const draw = () => Relief.draw(ctx, cv.width, cv.height, sc, t);
let paused = false;
const tick = now => {
    raf(tick);
    if (paused) {
        last = now;
        return;
    }
    if (!speed || now - last < 1000 / fps - 2) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    t += dt * speed;
    draw();
};
onmessage = e => {
    const m = e.data;
    if (m.canvas) {
        cv = m.canvas;
        ctx = cv.getContext('2d');
        sc = Relief.scene(m.seed, m.pal);
        raf(tick);
    }
    if (m.w) {
        cv.width = m.w;
        cv.height = m.h;
    }
    if (m.fps) fps = m.fps;
    if ('pause' in m) {
        paused = m.pause;
        return;
    }
    if ('speed' in m) {
        speed = m.speed;
        last = 0;
    }
    if (cv) draw();
};
`;

// живой фон: рисуем в воркере, если нельзя, то в основном потоке
class LiveWall {
    constructor(canvas, seed) {
        this.cv = canvas;
        this.seed = seed;
        this.pal = PALETTES[seed % PALETTES.length];
        this.t = 0;
        this.last = 0;
        this.resize = U.debounce(() => this.fit(), 150);
        addEventListener('resize', this.resize);
        if (!this.startWorker()) this.startLocal();
    }
    startWorker() {
        if (!this.cv.transferControlToOffscreen || typeof Worker === 'undefined') return false;
        let url;
        try {
            url = URL.createObjectURL(new Blob([reliefWorkerSource()], { type: 'text/javascript' }));
            this.worker = new Worker(url);
        } catch {
            if (url) URL.revokeObjectURL(url);
            return false;
        }
        URL.revokeObjectURL(url);
        // воркер упал (например CSP), рисуем сами на новом холсте
        this.worker.onerror = () => {
            this.worker.terminate();
            this.worker = null;
            const fresh = this.cv.cloneNode(false);
            this.cv.replaceWith(fresh);
            this.cv = fresh;
            this.startLocal();
        };
        const off = this.cv.transferControlToOffscreen();
        this.speed = Settings.get().theme.liveSpeed;
        this.worker.postMessage(
            Object.assign({ canvas: off, seed: this.seed, pal: this.pal, speed: this.speed }, this.size()),
            [off]
        );
        // скорость меняется только из настроек — без опроса каждые полсекунды
        this.poll = 0;
        this.onSettings = () => {
            const sp = Settings.get().theme.liveSpeed;
            if (sp !== this.speed && this.worker) this.worker.postMessage({ speed: (this.speed = sp) });
        };
        Bus.on('settings', this.onSettings);
        return true;
    }
    // экономный режим: меньше пикселей и кадров, браузер растягивает холст сам
    size() {
        const k = Perf.light() ? 0.6 : 1;
        return { w: Math.round(innerWidth * k), h: Math.round(innerHeight * k), fps: k < 1 ? 30 : 60 };
    }
    startLocal() {
        this.ctx = this.cv.getContext('2d');
        this.scene = Relief.scene(this.seed, this.pal);
        this.fit();
        this.frame = this.frame.bind(this);
        this.raf = requestAnimationFrame(this.frame);
    }
    fit() {
        if (this.worker) {
            this.worker.postMessage(this.size());
            return;
        }
        if (!this.ctx) return;
        const { w, h } = this.size();
        this.cv.width = w;
        this.cv.height = h;
        Relief.draw(this.ctx, this.cv.width, this.cv.height, this.scene, this.t);
    }
    frame(now) {
        if (!this.cv) return;
        this.raf = requestAnimationFrame(this.frame);
        if (document.hidden) return;
        const speed = Settings.get().theme.liveSpeed;
        if (!speed || now - this.last < 1000 / (Perf.light() ? 30 : 60) - 2) return;
        const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
        this.last = now;
        this.t += dt * speed;
        Relief.draw(this.ctx, this.cv.width, this.cv.height, this.scene, this.t);
    }
    stop() {
        cancelAnimationFrame(this.raf);
        if (this.onSettings) Bus.off('settings', this.onSettings);
        if (this.worker) this.worker.terminate();
        this.worker = null;
        removeEventListener('resize', this.resize);
        this.cv = null;
    }
}

// фоны тем, нарисованные кодом: у каждой темы свой рисунок (фото Unsplash без входа больше не отдаются — 401,
// и все фото-темы одной категории показывали один и тот же запасной фон)
const GV = {
    // небо/фон сверху вниз
    vgrad(c, w, h, stops) {
        const g = c.createLinearGradient(0, 0, 0, h);
        stops.forEach(([t, col]) => g.addColorStop(t, col));
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
    },
    glow(c, x, y, r, col, a) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, U.hexA(col, a));
        g.addColorStop(1, U.hexA(col, 0));
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
    },
    stars(c, w, h, r, n, maxY = 1, a = 0.7) {
        for (let i = 0; i < n; i++) {
            const s = r() < 0.06 ? 1.8 : 1.1;
            c.fillStyle = `rgba(255,255,255,${(0.15 + r() * a).toFixed(2)})`;
            c.fillRect(r() * w, r() * h * maxY, s, s);
        }
    },
    // затемнение к краям — текст форума поверх читается
    vignette(c, w, h, a = 0.55) {
        const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, `rgba(0,0,0,${a})`);
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
    },
    // облака/дым по шуму в половинном разрешении: быстрее, а мягкость не теряется
    cloudLayer(c, w, h, seed, col, { scale = 3, y0 = 0, y1 = 1, a = 0.8, oct = 5, cut = 0 } = {}) {
        const n = noise2(seed);
        const [R, G, B] = hexRgb(col);
        const sw = Math.max(1, Math.round(w / 3)),
            sh = Math.max(1, Math.round(h / 3));
        const cv = document.createElement('canvas');
        cv.width = sw;
        cv.height = sh;
        const ctx = cv.getContext('2d');
        const img = ctx.createImageData(sw, sh);
        for (let y = 0; y < sh; y++) {
            const ty = y / sh;
            if (ty < y0 || ty > y1) continue;
            const edge = Math.min(1, (ty - y0) / 0.12, (y1 - ty) / 0.12);
            for (let x = 0; x < sw; x++) {
                let v = n((x / sw) * scale * 1.6, (y / sh) * scale, oct) + 0.5;
                v = Math.max(0, (v - cut) / (1 - cut));
                const i = (y * sw + x) * 4;
                img.data[i] = R;
                img.data[i + 1] = G;
                img.data[i + 2] = B;
                img.data[i + 3] = Math.min(255, v * v * 255 * a * edge);
            }
        }
        ctx.putImageData(img, 0, 0);
        c.imageSmoothingQuality = 'high';
        c.drawImage(cv, 0, 0, w, h);
    },
    // силуэт гор
    ridge(c, w, h, r, base, amp, col, rough = 1) {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(0, h);
        let y = base;
        for (let x = 0; x <= w + 20; x += 12) {
            y += (r() - 0.5) * amp * 0.25 * rough;
            y = Math.max(base - amp, Math.min(base + amp * 0.4, y));
            c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.closePath();
        c.fill();
    },
    // силуэт города с окнами
    skyline(c, w, h, r, base, { col = '#05060a', win = '#ffd27a', winA = 0.55, maxH = 0.32, minW = 18, maxW = 70, dense = 0.12 } = {}) {
        for (let x = -10; x < w; ) {
            const bw = minW + r() * (maxW - minW),
                bh = h * (0.05 + r() * maxH);
            c.fillStyle = col;
            c.fillRect(x, base - bh, bw, bh + h);
            for (let wy = base - bh + 6; wy < base - 4; wy += 7)
                for (let wx = x + 4; wx < x + bw - 4; wx += 6)
                    if (r() < dense) {
                        c.fillStyle = U.hexA(win, winA * (0.4 + r() * 0.6));
                        c.fillRect(wx, wy, 2.4, 3);
                    }
            x += bw + 1 + r() * 4;
        }
    },
    // ломаная молния с ответвлениями и свечением
    bolt(c, x, y, len, r, col, width = 2.2, depth = 0) {
        const pts = [[x, y]];
        let cx = x,
            cy = y;
        const step = len / 14;
        for (let i = 0; i < 14; i++) {
            cx += (r() - 0.5) * step * 1.4;
            cy += step;
            pts.push([cx, cy]);
            if (depth < 2 && r() < 0.18) GV.bolt(c, cx, cy, len * 0.35, r, col, width * 0.55, depth + 1);
        }
        c.save();
        c.lineJoin = 'round';
        c.lineCap = 'round';
        [
            [width * 9, 0.08],
            [width * 3.5, 0.25],
            [width, 1]
        ].forEach(([lw, a]) => {
            c.strokeStyle = a === 1 ? '#fff' : U.hexA(col, a);
            c.lineWidth = lw;
            c.beginPath();
            pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
            c.stroke();
        });
        c.restore();
    },
    // размытое пятно света (боке)
    bokeh(c, w, h, r, n, cols, { y0 = 0, y1 = 1, rMin = 6, rMax = 40, a = 0.35 } = {}) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < n; i++) {
            const x = r() * w,
                y = h * (y0 + r() * (y1 - y0)),
                rad = rMin + r() * (rMax - rMin),
                col = cols[(r() * cols.length) | 0];
            const g = c.createRadialGradient(x, y, 0, x, y, rad);
            g.addColorStop(0, U.hexA(col, a));
            g.addColorStop(0.65, U.hexA(col, a * 0.55));
            g.addColorStop(1, U.hexA(col, 0));
            c.fillStyle = g;
            c.beginPath();
            c.arc(x, y, rad, 0, Math.PI * 2);
            c.fill();
        }
        c.restore();
    },
    rain(c, w, h, r, n, a = 0.12, len = 18) {
        c.strokeStyle = `rgba(200,215,255,${a})`;
        c.lineWidth = 1;
        c.beginPath();
        for (let i = 0; i < n; i++) {
            const x = r() * w,
                y = r() * h;
            c.moveTo(x, y);
            c.lineTo(x - len * 0.18, y + len);
        }
        c.stroke();
    },
    // молния между двумя точками: ломаная делением отрезка пополам, с ответвлениями
    zap(c, x0, y0, x1, y1, r, col, width = 2, { rough = 0.22, branch = 0.3, depth = 0 } = {}) {
        let pts = [
            [x0, y0],
            [x1, y1]
        ];
        const L = Math.hypot(x1 - x0, y1 - y0);
        let off = L * rough;
        for (let k = 0; k < 7; k++) {
            const np = [pts[0]];
            for (let i = 1; i < pts.length; i++) {
                const [ax, ay] = pts[i - 1],
                    [bx, by] = pts[i];
                const dx = bx - ax,
                    dy = by - ay,
                    d = Math.hypot(dx, dy) || 1,
                    o = (r() - 0.5) * off;
                np.push([(ax + bx) / 2 - (dy / d) * o, (ay + by) / 2 + (dx / d) * o], [bx, by]);
            }
            pts = np;
            off *= 0.55;
        }
        if (depth < 2)
            for (let i = 6; i < pts.length - 10; i++)
                if (r() < branch * 0.03) {
                    const [px, py] = pts[i],
                        ang = Math.atan2(y1 - y0, x1 - x0) + (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.7),
                        bl = L * (0.12 + r() * 0.28) * (1 - i / pts.length);
                    GV.zap(c, px, py, px + Math.cos(ang) * bl, py + Math.sin(ang) * bl, r, col, width * 0.5, { rough, branch, depth: depth + 1 });
                }
        c.save();
        c.lineJoin = 'round';
        c.lineCap = 'round';
        c.globalCompositeOperation = 'lighter';
        [
            [width * 10, 0.05],
            [width * 4, 0.16],
            [width * 1.8, 0.45],
            [width * 0.8, 1]
        ].forEach(([lw, a]) => {
            c.strokeStyle = a === 1 ? 'rgba(255,255,255,.95)' : U.hexA(col, a);
            c.lineWidth = lw;
            c.beginPath();
            pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
            c.stroke();
        });
        c.restore();
    },
    // отражение в воде: верх до линии y0 переворачивается вниз полосками со сдвигом — рябь
    mirror(c, w, h, y0, { a = 0.4, squash = 1, wob = 0, strip = 2, blur = 0, r = Math.random } = {}) {
        const top = Math.max(1, Math.round(y0));
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = top;
        cv.getContext('2d').drawImage(c.canvas, 0, 0, w, top, 0, 0, w, top);
        // отражение собирается отдельно и кладётся одним вызовом — размытие тогда считается один раз
        const out = document.createElement('canvas');
        out.width = w;
        out.height = Math.max(1, h - top);
        const o = out.getContext('2d');
        for (let y = top; y < h; y += strip) {
            const sy = top - (y - top) / squash - strip;
            if (sy < 0) break;
            const dx = wob ? (r() - 0.5) * wob * (0.4 + (y - top) / (h - top)) : 0;
            o.drawImage(cv, 0, sy, w, strip, dx, y - top, w, strip);
        }
        c.save();
        c.globalAlpha = a;
        if (blur) c.filter = `blur(${blur}px)`;
        c.drawImage(out, 0, top);
        c.restore();
    },
    // спорткар сбоку: силуэт с подсветкой по контуру, нос справа
    car(c, x0, gnd, W, r, { rim = '#ff3b3b', blur = false } = {}) {
        const X = t => x0 + t * W,
            Y = v => gnd - v * W;
        const top = () => {
            c.moveTo(X(0.0), Y(0.15));
            c.quadraticCurveTo(X(0.01), Y(0.2), X(0.05), Y(0.205));
            c.lineTo(X(0.2), Y(0.215));
            c.bezierCurveTo(X(0.3), Y(0.225), X(0.36), Y(0.33), X(0.48), Y(0.335));
            c.bezierCurveTo(X(0.58), Y(0.34), X(0.64), Y(0.3), X(0.72), Y(0.235));
            c.lineTo(X(0.94), Y(0.18));
            c.quadraticCurveTo(X(1), Y(0.165), X(1), Y(0.11));
        };
        c.fillStyle = '#060607';
        c.beginPath();
        top();
        c.lineTo(X(0.985), Y(0.05));
        c.lineTo(X(0.87), Y(0.05));
        c.arc(X(0.79), Y(0.05), W * 0.082, 0, Math.PI, true);
        c.lineTo(X(0.3), Y(0.05));
        c.arc(X(0.22), Y(0.05), W * 0.082, 0, Math.PI, true);
        c.lineTo(X(0.02), Y(0.05));
        c.closePath();
        c.fill();
        // стекло
        c.fillStyle = '#121218';
        c.beginPath();
        c.moveTo(X(0.31), Y(0.235));
        c.bezierCurveTo(X(0.37), Y(0.31), X(0.42), Y(0.315), X(0.48), Y(0.318));
        c.bezierCurveTo(X(0.57), Y(0.32), X(0.62), Y(0.29), X(0.68), Y(0.24));
        c.closePath();
        c.fill();
        // колёса с хромовыми дисками
        [0.22, 0.79].forEach(t => {
            const wx = X(t),
                wy = Y(0.068),
                R = W * 0.07;
            c.fillStyle = '#020203';
            c.beginPath();
            c.arc(wx, wy, R, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = 'rgba(200,206,216,.55)';
            c.lineWidth = Math.max(1, W / 500);
            c.beginPath();
            c.arc(wx, wy, R * 0.7, 0, Math.PI * 2);
            if (!blur)
                for (let k = 0; k < 5; k++) {
                    const a = (k / 5) * Math.PI * 2;
                    c.moveTo(wx, wy);
                    c.lineTo(wx + Math.cos(a) * R * 0.7, wy + Math.sin(a) * R * 0.7);
                }
            c.stroke();
            if (blur) {
                c.strokeStyle = 'rgba(200,206,216,.18)';
                c.lineWidth = R * 0.4;
                c.beginPath();
                c.arc(wx, wy, R * 0.45, 0, Math.PI * 2);
                c.stroke();
            }
        });
        // подсветка контура: сзади цветом, к носу — хромом
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.lineCap = 'round';
        c.lineJoin = 'round';
        const g = c.createLinearGradient(X(0), 0, X(1), 0);
        g.addColorStop(0, U.hexA(rim, 0.9));
        g.addColorStop(0.55, U.hexA(rim, 0.35));
        g.addColorStop(1, 'rgba(230,236,245,.75)');
        [
            [W / 90, 0.12],
            [W / 260, 0.35],
            [W / 700, 1]
        ].forEach(([lw, a]) => {
            c.globalAlpha = a;
            c.strokeStyle = g;
            c.lineWidth = Math.max(0.8, lw);
            c.beginPath();
            top();
            c.stroke();
        });
        c.globalAlpha = 1;
        GV.glow(c, X(0.015), Y(0.17), W * 0.05, '#ff2020', 0.8);
        GV.glow(c, X(0.985), Y(0.14), W * 0.04, '#eaf2ff', 0.8);
        if (blur)
            for (let i = 0; i < 14; i++) {
                const y = Y(0.06 + r() * 0.28);
                const lg = c.createLinearGradient(X(-0.6), 0, X(0.05), 0);
                lg.addColorStop(0, U.hexA(rim, 0));
                lg.addColorStop(1, U.hexA(rim, 0.08 + r() * 0.15));
                c.fillStyle = lg;
                c.fillRect(X(-0.6), y, W * 0.65, 1 + r() * 1.5);
            }
        c.restore();
    },
    // поперёк дороги в перспективе: перпендикуляр на земле, сжатый по глубине (на изгибе вбок дорога тонкая по высоте)
    roadN(P, t) {
        const e = 0.003;
        const [x0, y0] = P(Math.max(0, t - e)),
            [x1, y1] = P(Math.min(1, t + e));
        let gx = x1 - x0,
            gy = (y1 - y0) / 0.3;
        const d = Math.hypot(gx, gy) || 1;
        gx /= d;
        gy /= d;
        return [-gy, gx * 0.3, gx, gy];
    },
    // линейка цвета по точкам [t, '#hex'] → [r,g,b]
    ramp(stops, t) {
        t = Math.max(0, Math.min(1, t));
        for (let i = 1; i < stops.length; i++)
            if (t <= stops[i][0]) {
                const [a, ca] = stops[i - 1],
                    [b, cb] = stops[i];
                return mix(hexRgb(ca), hexRgb(cb), (t - a) / (b - a || 1));
            }
        return hexRgb(stops[stops.length - 1][1]);
    },
    // косые хлопья/капли: крупные ближние — размытые
    flakes(c, w, h, r, n, col, { big = 0.08, slant = 0.3, maxR = 6 } = {}) {
        for (let i = 0; i < n; i++) {
            const x = r() * w,
                y = r() * h;
            if (r() < big) {
                const s = maxR * (0.5 + r() * 0.5) * (w / 1400);
                const g = c.createRadialGradient(x, y, 0, x, y, s * 2.2);
                g.addColorStop(0, U.hexA(col, 0.5));
                g.addColorStop(0.4, U.hexA(col, 0.22));
                g.addColorStop(1, U.hexA(col, 0));
                c.fillStyle = g;
                c.beginPath();
                c.arc(x, y, s * 2.2, 0, Math.PI * 2);
                c.fill();
            } else {
                const s = 0.7 + r() * 1.3;
                c.strokeStyle = U.hexA(col, 0.25 + r() * 0.5);
                c.lineWidth = s;
                c.lineCap = 'round';
                c.beginPath();
                c.moveTo(x, y);
                c.lineTo(x + slant * s * 3, y + s * 3);
                c.stroke();
            }
        }
    }
};

Object.assign(GENERATORS, {
    // ---- гроза ----
    citystorm: {
        name: 'Гроза над городом',
        draw(c, w, h, r, pal, seed) {
            GV.vgrad(c, w, h, [
                [0, '#06080f'],
                [0.6, '#141a2c'],
                [1, '#0a0c14']
            ]);
            GV.cloudLayer(c, w, h, seed, '#3a4562', { scale: 2.6, y1: 0.7, a: 0.9 });
            GV.glow(c, w * 0.62, h * 0.32, h * 0.5, '#9db4ff', 0.18);
            GV.bolt(c, w * 0.62, h * 0.05, h * 0.62, r, '#b9c8ff', Math.max(1.6, w / 700));
            GV.skyline(c, w, h, r, h * 0.98, { col: '#04050a', win: '#ffd27a', maxH: 0.3, dense: 0.1 });
            GV.vignette(c, w, h, 0.5);
        }
    },
    plasma: {
        name: 'Разряд',
        draw(c, w, h, r, pal, seed) {
            GV.vgrad(c, w, h, [
                [0, '#02040a'],
                [1, '#060b16']
            ]);
            GV.cloudLayer(c, w, h, seed, '#16304f', { scale: 2.2, a: 0.45, cut: 0.15 });
            const cx = w * 0.5,
                cy = h * 0.52,
                R = h * 0.075;
            GV.glow(c, cx, cy, h * 0.75, '#3aa8ff', 0.22);
            // дуги от шара к краям — как у катушки Теслы
            const n = 9 + ((r() * 4) | 0);
            for (let i = 0; i < n; i++) {
                const ang = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5,
                    d = h * (0.32 + r() * 0.45);
                GV.zap(c, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R, cx + Math.cos(ang) * d * 1.3, cy + Math.sin(ang) * d, r, i % 3 ? '#6fd0ff' : '#b58cff', Math.max(1, w / 1100), { rough: 0.3, branch: 0.5 });
            }
            // сам шар: стеклянный, со светящимся ядром
            const g = c.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.05, cx, cy, R);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.25, '#bfe9ff');
            g.addColorStop(0.7, '#2a7fd0');
            g.addColorStop(1, 'rgba(10,30,70,.9)');
            c.fillStyle = g;
            c.beginPath();
            c.arc(cx, cy, R, 0, Math.PI * 2);
            c.fill();
            GV.glow(c, cx, cy, R * 2.6, '#9fe0ff', 0.45);
            GV.vignette(c, w, h, 0.6);
        }
    },
    stormsea: {
        name: 'Шторм',
        draw(c, w, h, r, pal, seed) {
            const hz = h * 0.5;
            GV.vgrad(c, w, h, [
                [0, '#07090d'],
                [0.45, '#232b35'],
                [0.5, '#3a4552'],
                [0.501, '#151b22'],
                [1, '#06080b']
            ]);
            GV.cloudLayer(c, w, h, seed, '#4a5664', { scale: 2.8, y1: 0.5, a: 0.95, oct: 5 });
            GV.cloudLayer(c, w, h, seed + 3, '#0b0e13', { scale: 2, y1: 0.42, a: 0.8, cut: 0.1 });
            // просвет у горизонта
            c.save();
            c.translate(w * 0.68, hz);
            c.scale(3.5, 1);
            GV.glow(c, 0, 0, h * 0.12, '#d6e0ec', 0.35);
            c.restore();
            // далёкая молния
            GV.zap(c, w * 0.2, h * 0.1, w * 0.23, hz - 1, r, '#c9d6ff', Math.max(0.8, w / 1500), { rough: 0.18, branch: 0.3 });
            // волны: ряды от горизонта к зрителю, ближе — выше и темнее
            const N = 22;
            for (let i = 0; i < N; i++) {
                const t = (i + 1) / N,
                    y = hz + Math.pow(t, 1.8) * (h - hz) * 1.05,
                    amp = h * (0.004 + 0.07 * Math.pow(t, 1.6)),
                    wl = w * (0.03 + 0.22 * t),
                    ph = r() * 6;
                const top = [];
                for (let x = -20; x <= w + 20; x += 6) {
                    const s = Math.sin((x / wl) * Math.PI * 2 + ph) * 0.5 + 0.5 + Math.sin((x / wl) * 4.7 + ph * 2) * 0.15;
                    top.push([x, y - amp * Math.pow(Math.max(0, s), 2.2)]);
                }
                const shade = mix(hexRgb('#1d2630'), hexRgb('#06090c'), t);
                c.fillStyle = `rgb(${shade.map(Math.round).join(',')})`;
                c.beginPath();
                c.moveTo(-20, h + 10);
                top.forEach(([x, yy]) => c.lineTo(x, yy));
                c.lineTo(w + 20, h + 10);
                c.fill();
                // пена на гребнях
                c.strokeStyle = `rgba(190,205,220,${0.05 + t * 0.12})`;
                c.lineWidth = Math.max(0.8, (w / 1600) * (1 + t));
                c.beginPath();
                top.forEach(([x, yy], k) => (k ? c.lineTo(x, yy) : c.moveTo(x, yy)));
                c.stroke();
                if (t > 0.45)
                    top.forEach(([x, yy]) => {
                        if (y - yy < amp * 0.8 || r() < 0.4) return;
                        const g = c.createRadialGradient(x, yy + amp * 0.1, 0, x, yy + amp * 0.1, amp * 0.35);
                        g.addColorStop(0, `rgba(225,232,240,${0.1 + t * 0.12})`);
                        g.addColorStop(1, 'rgba(225,232,240,0)');
                        c.fillStyle = g;
                        c.fillRect(x - amp * 0.35, yy - amp * 0.25, amp * 0.7, amp * 0.7);
                    });
            }
            GV.rain(c, w, h, r, 700, 0.06, 26);
            GV.vignette(c, w, h, 0.5);
        }
    },
    fieldstorm: {
        name: 'Молния над полем',
        draw(c, w, h, r, pal, seed) {
            const hz = h * 0.74;
            GV.vgrad(c, w, h, [
                [0, '#08070f'],
                [0.55, '#1d1a2c'],
                [0.74, '#4a3e5c'],
                [0.741, '#0a0810'],
                [1, '#040306']
            ]);
            GV.cloudLayer(c, w, h, seed, '#3a3452', { scale: 2.4, y1: 0.66, a: 0.9 });
            GV.glow(c, w * 0.6, hz, h * 0.5, '#b9a6ff', 0.25);
            // одна большая ветвистая молния через всё небо
            const tx = w * 0.6;
            GV.zap(c, w * 0.08, h * 0.04, tx, hz, r, '#d9ccff', Math.max(1.6, w / 600), { rough: 0.2, branch: 1 });
            GV.glow(c, tx, hz, h * 0.12, '#ffffff', 0.5);
            // поле
            c.strokeStyle = '#06050a';
            c.lineWidth = Math.max(1, w / 1200);
            c.beginPath();
            for (let i = 0; i < w * 0.8; i++) {
                const x = r() * w;
                c.moveTo(x, hz + 4);
                c.lineTo(x + (r() - 0.5) * 6, hz - r() * h * 0.018);
            }
            c.stroke();
            // одинокое дерево
            const tree = (x, y, len, ang, wd, d) => {
                const x2 = x + Math.cos(ang) * len,
                    y2 = y + Math.sin(ang) * len;
                c.strokeStyle = '#030206';
                c.lineWidth = wd;
                c.lineCap = 'round';
                c.beginPath();
                c.moveTo(x, y);
                c.lineTo(x2, y2);
                c.stroke();
                if (d > 6 || len < 3) {
                    c.fillStyle = '#030206';
                    c.beginPath();
                    c.arc(x2, y2, len * 0.9 + 2, 0, Math.PI * 2);
                    c.fill();
                    return;
                }
                const k = 2 + (r() < 0.35 ? 1 : 0);
                for (let i = 0; i < k; i++) tree(x2, y2, len * (0.68 + r() * 0.15), ang + (i - (k - 1) / 2) * (0.5 + r() * 0.3), wd * 0.68, d + 1);
            };
            tree(w * 0.24, hz + 2, h * 0.075, -Math.PI / 2, Math.max(3, w / 220), 0);
            GV.vignette(c, w, h, 0.5);
        }
    },
    // ---- ночной город ----
    snowcity: {
        name: 'Ночная Москва',
        draw(c, w, h, r) {
            GV.vgrad(c, w, h, [
                [0, '#070d18'],
                [0.65, '#18304a'],
                [1, '#2a2a33']
            ]);
            GV.glow(c, w * 0.5, h, h * 0.8, '#ffb454', 0.2);
            GV.skyline(c, w, h, r, h * 0.9, { col: '#0a111c', win: '#ffcf7a', maxH: 0.1, dense: 0.12, winA: 0.5 });
            // высотка: ярусы, шпиль, звезда
            const cx = w * 0.5,
                base = h * 0.95,
                U0 = h * 0.85;
            c.fillStyle = '#0c1018';
            c.fillRect(cx - U0 * 0.62, base - U0 * 0.22, U0 * 1.24, U0 * 0.3); // крылья
            c.fillRect(cx - U0 * 0.48, base - U0 * 0.3, U0 * 0.2, U0 * 0.1);
            c.fillRect(cx + U0 * 0.28, base - U0 * 0.3, U0 * 0.2, U0 * 0.1);
            const tiers = [
                [0.36, 0.22],
                [0.27, 0.13],
                [0.2, 0.12],
                [0.14, 0.1],
                [0.09, 0.07]
            ];
            let y = base - U0 * 0.22;
            const lit = c.createLinearGradient(0, base, 0, base - U0 * 0.8);
            lit.addColorStop(0, '#3b3328');
            lit.addColorStop(0.5, '#1d1d22');
            lit.addColorStop(1, '#10131b');
            tiers.forEach(([tw, th], i) => {
                const bw = U0 * tw,
                    bh = U0 * th;
                c.fillStyle = lit;
                c.fillRect(cx - bw / 2, y - bh, bw, bh);
                // башенки по углам яруса
                c.fillStyle = '#141720';
                [-1, 1].forEach(s => {
                    c.beginPath();
                    c.moveTo(cx + (s * bw) / 2, y - bh);
                    c.lineTo(cx + (s * bw) / 2 - s * U0 * 0.012, y - bh - U0 * 0.035);
                    c.lineTo(cx + (s * bw) / 2 - s * U0 * 0.024, y - bh);
                    c.fill();
                });
                // окна
                for (let wy = y - bh + 5; wy < y - 4; wy += 7)
                    for (let wx = cx - bw / 2 + 4; wx < cx + bw / 2 - 4; wx += 6)
                        if (r() < 0.32 - i * 0.03) {
                            c.fillStyle = `rgba(255,${190 + ((r() * 40) | 0)},120,${0.45 + r() * 0.45})`;
                            c.fillRect(wx, wy, 2.4, 3);
                        }
                y -= bh;
            });
            // шпиль
            const sw = U0 * 0.045,
                sh = U0 * 0.2;
            const sg = c.createLinearGradient(cx - sw, 0, cx + sw, 0);
            sg.addColorStop(0, '#2a2418');
            sg.addColorStop(0.5, '#c9a45a');
            sg.addColorStop(1, '#2a2418');
            c.fillStyle = sg;
            c.beginPath();
            c.moveTo(cx - sw, y);
            c.lineTo(cx, y - sh);
            c.lineTo(cx + sw, y);
            c.fill();
            const sy = y - sh - U0 * 0.018,
                sr = U0 * 0.016;
            GV.glow(c, cx, sy, sr * 6, '#ff3b3b', 0.55);
            c.fillStyle = '#ff4a3d';
            c.beginPath();
            for (let k = 0; k < 10; k++) {
                const a = -Math.PI / 2 + (k * Math.PI) / 5,
                    rr = k % 2 ? sr * 0.42 : sr;
                c.lineTo(cx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
            }
            c.fill();
            // прожекторы снизу
            c.globalCompositeOperation = 'lighter';
            [-1, 1].forEach(s => {
                const g = c.createLinearGradient(0, base, 0, base - U0 * 0.7);
                g.addColorStop(0, 'rgba(255,200,130,.16)');
                g.addColorStop(1, 'rgba(255,200,130,0)');
                c.fillStyle = g;
                c.beginPath();
                c.moveTo(cx + s * U0 * 0.4, base);
                c.lineTo(cx + s * U0 * 0.02, base - U0 * 0.75);
                c.lineTo(cx + s * U0 * 0.1, base - U0 * 0.75);
                c.closePath();
                c.fill();
            });
            c.globalCompositeOperation = 'source-over';
            GV.skyline(c, w, h, r, h * 1.01, { col: '#05080d', win: '#ffb454', maxH: 0.06, dense: 0.1, minW: 40, maxW: 120 });
            GV.flakes(c, w, h, r, 650, '#eef3ff', { big: 0.06, slant: 0.45, maxR: 9 });
            GV.vignette(c, w, h, 0.45);
        }
    },
    citylights: {
        name: 'Москва с высоты',
        lowres: 0.5,
        draw(c, w, h, r, pal, seed) {
            c.fillStyle = '#050407';
            c.fillRect(0, 0, w, h);
            const n = noise2(seed);
            const cx = w * 0.52,
                cy = h * 0.55,
                S = h;
            GV.glow(c, cx, cy, S * 0.8, '#ff9a3d', 0.12);
            c.globalCompositeOperation = 'lighter';
            // жилые кварталы: огни гуще к центру
            for (let i = 0; i < w * h * 0.12; i++) {
                const x = r() * w,
                    y = r() * h;
                const d = Math.hypot((x - cx) / 1.3, y - cy) / S;
                const p = Math.exp(-d * 2.4) * (0.4 + n((x / w) * 6, (y / h) * 6, 3) + 0.5);
                if (r() > p) continue;
                c.fillStyle = U.hexA(r() < 0.8 ? '#ffb454' : '#fff1d0', 0.2 + r() * 0.45);
                c.fillRect(x, y, 1, 1);
            }
            // огни вдоль линии: кольца и вылетные магистрали
            const dotted = (f, steps, col, a) => {
                for (let i = 0; i <= steps; i++) {
                    const [x, y] = f(i / steps);
                    c.fillStyle = U.hexA(col, a * (0.5 + r() * 0.5));
                    c.fillRect(x + (r() - 0.5) * 2, y + (r() - 0.5) * 2, 1.4, 1.4);
                }
            };
            [
                [0.09, 0.45],
                [0.2, 0.35],
                [0.42, 0.4]
            ].forEach(([R, a]) => {
                const rx = S * R * 1.35,
                    ry = S * R;
                const wob = r() * 6;
                dotted(t => [cx + Math.cos(t * Math.PI * 2) * rx * (1 + 0.05 * Math.sin(t * 9 + wob)), cy + Math.sin(t * Math.PI * 2) * ry], Math.round(rx * 4), '#ffd08a', a);
                c.strokeStyle = 'rgba(255,170,80,.04)';
                c.lineWidth = 4;
                c.beginPath();
                c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                c.stroke();
            });
            for (let k = 0; k < 12; k++) {
                const ang = (k / 12) * Math.PI * 2 + (r() - 0.5) * 0.25,
                    bend = (r() - 0.5) * 0.3;
                dotted(t => [cx + Math.cos(ang + bend * t) * t * S * 1.1 * 1.35, cy + Math.sin(ang + bend * t) * t * S * 1.1], 260, '#ffc070', 0.3);
            }
            c.globalCompositeOperation = 'source-over';
            // река — тонкая, петлёй через центр
            c.strokeStyle = '#040306';
            c.lineWidth = Math.max(2, h * 0.012);
            c.beginPath();
            c.moveTo(-10, h * 0.35);
            c.bezierCurveTo(w * 0.3, h * 0.25, w * 0.35, h * 0.75, cx, h * 0.62);
            c.bezierCurveTo(w * 0.68, h * 0.5, w * 0.7, h * 0.9, w + 10, h * 0.8);
            c.stroke();
            GV.vignette(c, w, h, 0.6);
        }
    },
    trails: {
        name: 'Огни моста',
        draw(c, w, h, r) {
            const deck = h * 0.5,
                wl = h * 0.6;
            GV.vgrad(c, w, h, [
                [0, '#07070f'],
                [0.55, '#1c1a2e'],
                [0.6, '#2a2236'],
                [1, '#06060a']
            ]);
            GV.stars(c, w, h, r, 120, 0.35, 0.35);
            GV.skyline(c, w, h, r, wl, { col: '#0b0a12', win: '#ffd27a', maxH: 0.08, dense: 0.08, winA: 0.4 });
            // пилоны и ванты
            c.strokeStyle = 'rgba(190,190,210,.22)';
            c.lineWidth = Math.max(0.6, w / 2400);
            [0.3, 0.72].forEach(px => {
                const x = w * px,
                    top = h * 0.16;
                c.beginPath();
                for (let k = 1; k <= 9; k++) {
                    c.moveTo(x, top + k * h * 0.012);
                    c.lineTo(x - k * w * 0.022, deck);
                    c.moveTo(x, top + k * h * 0.012);
                    c.lineTo(x + k * w * 0.022, deck);
                }
                c.stroke();
                c.fillStyle = '#0c0b14';
                c.fillRect(x - w * 0.006, top, w * 0.012, wl - top);
                GV.glow(c, x, top, h * 0.02, '#ff3b3b', 0.7);
            });
            // полотно
            c.fillStyle = '#09080e';
            c.fillRect(0, deck, w, h * 0.022);
            for (let x = w * 0.03; x < w; x += w * 0.06) {
                c.fillStyle = '#0a090f';
                c.fillRect(x - 1, deck - h * 0.03, 2, h * 0.03);
                GV.glow(c, x, deck - h * 0.03, h * 0.02, '#ffcf8a', 0.6);
            }
            // следы фар: длинная выдержка, полосы вдоль полотна
            c.globalCompositeOperation = 'lighter';
            const band = (y0, col, n) => {
                for (let i = 0; i < n; i++) {
                    const x = r() * w * 0.6 - w * 0.1,
                        len = w * (0.4 + r() * 0.7),
                        y = y0 + (r() - 0.5) * h * 0.006;
                    const g = c.createLinearGradient(x, 0, x + len, 0);
                    g.addColorStop(0, U.hexA(col, 0));
                    g.addColorStop(0.2, U.hexA(col, 0.25 + r() * 0.35));
                    g.addColorStop(0.85, U.hexA(col, 0.25 + r() * 0.35));
                    g.addColorStop(1, U.hexA(col, 0));
                    c.fillStyle = g;
                    c.fillRect(x, y, len, 1 + r() * 1.6);
                }
            };
            band(deck + h * 0.005, '#ff3030', 26);
            band(deck + h * 0.013, '#fff3dc', 22);
            band(deck + h * 0.009, '#ffb020', 8);
            c.globalCompositeOperation = 'source-over';
            c.fillStyle = '#05050a';
            c.fillRect(0, wl, w, h - wl);
            GV.mirror(c, w, h, wl, { a: 0.5, squash: 0.8, wob: w * 0.008, r });
            GV.vignette(c, w, h, 0.5);
        }
    },
    wetroad: {
        name: 'Мокрый асфальт',
        draw(c, w, h, r, pal, seed) {
            const vx = w * 0.5,
                hz = h * 0.46;
            GV.vgrad(c, w, h, [
                [0, '#05050a'],
                [0.46, '#1a1420'],
                [0.461, '#0b0a0e'],
                [1, '#0e0d12']
            ]);
            GV.cloudLayer(c, w, h, seed, '#2a2030', { scale: 2.5, y1: 0.44, a: 0.6 });
            GV.glow(c, vx, hz, h * 0.35, '#ff9a4d', 0.22);
            GV.skyline(c, w, h, r, hz, { col: '#0a080d', win: '#ffd27a', maxH: 0.05, dense: 0.1, winA: 0.4 });
            c.fillStyle = '#09080c';
            c.fillRect(0, hz, w, h - hz);
            // полотно к точке схода
            c.fillStyle = '#121117';
            c.beginPath();
            c.moveTo(vx - w * 0.01, hz);
            c.lineTo(vx + w * 0.01, hz);
            c.lineTo(w * 1.1, h);
            c.lineTo(-w * 0.1, h);
            c.fill();
            // фонари по краям и их мягкие отражения — только на асфальте
            c.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 9; i++) {
                const t = Math.pow(i / 9, 1.6),
                    s = 1 - t;
                [-1, 1].forEach(side => {
                    const bx = vx + side * (w * 0.62 * s + w * 0.012),
                        by = hz + (h - hz) * s * 0.9,
                        top = hz - h * 0.42 * s - 3;
                    c.strokeStyle = 'rgba(40,36,44,.9)';
                    c.lineWidth = Math.max(1, 5 * s);
                    c.globalCompositeOperation = 'source-over';
                    c.beginPath();
                    c.moveTo(bx, by);
                    c.lineTo(bx, top);
                    c.lineTo(bx - side * w * 0.04 * s, top);
                    c.stroke();
                    c.globalCompositeOperation = 'lighter';
                    const lx = bx - side * w * 0.04 * s;
                    GV.glow(c, lx, top, 6 + h * 0.06 * s, '#ffb35a', 0.65);
                    // отражение — мягкое вытянутое пятно на асфальте под фонарём
                    const ry = by + (by - top) * 0.12,
                        rl = (h - hz) * 0.45 * s + 10;
                    c.save();
                    c.translate(lx - side * w * 0.03 * s, ry + rl * 0.5);
                    c.scale(0.12, 1);
                    GV.glow(c, 0, 0, rl * 0.6, '#ffaa50', 0.22);
                    c.restore();
                });
            }
            // разметка с бликами
            for (let i = 0; i < 14; i++) {
                const t0 = i / 14,
                    t1 = t0 + 0.035;
                const y0 = hz + (h - hz) * Math.pow(t0, 2),
                    y1 = hz + (h - hz) * Math.pow(t1, 2);
                const w0 = 1 + Math.pow(t0, 2) * w * 0.012,
                    w1 = 1 + Math.pow(t1, 2) * w * 0.012;
                c.fillStyle = `rgba(255,235,200,${0.15 + t0 * 0.35})`;
                c.beginPath();
                c.moveTo(vx - w0, y0);
                c.lineTo(vx + w0, y0);
                c.lineTo(vx + w1, y1);
                c.lineTo(vx - w1, y1);
                c.fill();
            }
            // далёкая машина
            GV.glow(c, vx - w * 0.012, hz + h * 0.02, h * 0.012, '#ff2a2a', 0.9);
            GV.glow(c, vx + w * 0.004, hz + h * 0.02, h * 0.012, '#ff2a2a', 0.9);
            c.globalCompositeOperation = 'source-over';
            GV.rain(c, w, h, r, 450, 0.08, 20);
            GV.vignette(c, w, h, 0.5);
        }
    },
    serpentine: {
        name: 'Серпантин',
        // живой: по дороге едут машины (LiveRoad), на превью — застывшие следы фар
        road: true,
        draw(c, w, h, r, pal, seed, { bare = false } = {}) {
            GV.vgrad(c, w, h, [
                [0, '#0a0712'],
                [0.4, '#2c1830'],
                [0.5, '#6a2f3a'],
                [1, '#0b0709']
            ]);
            GV.stars(c, w, h, r, 160, 0.35, 0.5);
            GV.ridge(c, w, h, r, h * 0.44, h * 0.16, '#1e1020', 1.5);
            GV.ridge(c, w, h, r, h * 0.56, h * 0.18, '#120a14', 1.2);
            // дорога-лента: сужается вдаль и петляет
            const ph = r() * 2;
            const P = t => {
                const y = h * (1.04 - 0.58 * (1 - Math.pow(1 - t, 1.6)));
                const x = w * (0.5 + 0.3 * Math.sin(t * Math.PI * 2.6 + ph) * (1 - t * 0.7));
                return [x, y, w * 0.32 * Math.pow(1 - t, 1.7) + 1.5];
            };
            const N = 140;
            const L = [],
                R = [];
            for (let i = 0; i <= N; i++) {
                const [x, y, rw] = P(i / N),
                    [nx, ny] = GV.roadN(P, i / N);
                L.push([x - (nx * rw) / 2, y - (ny * rw) / 2]);
                R.push([x + (nx * rw) / 2, y + (ny * rw) / 2]);
            }
            c.fillStyle = '#17131c';
            c.beginPath();
            L.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
            R.slice()
                .reverse()
                .forEach(([x, y]) => c.lineTo(x, y));
            c.fill();
            // ограждение со светоотражателями
            [L, R].forEach(side => {
                c.strokeStyle = 'rgba(170,165,190,.35)';
                c.lineWidth = Math.max(0.8, w / 1600);
                c.beginPath();
                side.forEach(([x, y], i) => (i ? c.lineTo(x, y - 2) : c.moveTo(x, y - 2)));
                c.stroke();
                side.forEach(([x, y], i) => {
                    if (i % 6) return;
                    c.fillStyle = 'rgba(255,190,90,.7)';
                    c.fillRect(x - 1, y - 3, 2, 2);
                });
            });
            if (bare) {
                GV.vignette(c, w, h, 0.45);
                return P;
            }
            // след фар по центру полосы
            c.globalCompositeOperation = 'lighter';
            [
                ['#fff1d6', -0.18, 0.6],
                ['#ff3b30', 0.18, 0.7]
            ].forEach(([col, off, a]) => {
                for (let pass = 0; pass < 3; pass++) {
                    c.strokeStyle = U.hexA(col, [0.08, 0.2, a][pass]);
                    c.lineWidth = Math.max(1, w / 900) * [6, 2.5, 1][pass];
                    c.beginPath();
                    for (let i = 0; i <= N * 0.85; i++) {
                        const [x, y, rw] = P(i / N),
                            [nx, ny] = GV.roadN(P, i / N);
                        i ? c.lineTo(x + nx * rw * off, y + ny * rw * off) : c.moveTo(x + nx * rw * off, y + ny * rw * off);
                    }
                    c.stroke();
                }
            });
            c.globalCompositeOperation = 'source-over';
            GV.vignette(c, w, h, 0.45);
        }
    },
    towers: {
        name: 'Москва-Сити',
        draw(c, w, h, r) {
            GV.vgrad(c, w, h, [
                [0, '#05071a'],
                [0.7, '#1b1f5a'],
                [1, '#2a1f5f']
            ]);
            GV.stars(c, w, h, r, 120, 0.5, 0.4);
            GV.glow(c, w * 0.5, h, h * 0.9, '#7c7cff', 0.25);
            // башни: стекло с вертикальным бликом
            const base = h * 0.98;
            for (let i = 0; i < 9; i++) {
                const bw = w * (0.04 + r() * 0.05),
                    x = w * (0.18 + i * 0.075) + (r() - 0.5) * 20,
                    bh = h * (0.35 + r() * 0.45);
                const g = c.createLinearGradient(x, 0, x + bw, 0);
                g.addColorStop(0, '#0b1030');
                g.addColorStop(0.5, '#2c3a8a');
                g.addColorStop(1, '#0a0d24');
                c.fillStyle = g;
                c.beginPath();
                c.moveTo(x, base);
                c.lineTo(x, base - bh);
                c.lineTo(x + bw * (r() < 0.5 ? 0.6 : 1), base - bh - h * 0.04 * r());
                c.lineTo(x + bw, base - bh * 0.97);
                c.lineTo(x + bw, base);
                c.fill();
                for (let y = base - bh + 8; y < base; y += 9) {
                    c.fillStyle = `rgba(160,190,255,${0.05 + r() * 0.12})`;
                    c.fillRect(x + 2, y, bw - 4, 1);
                }
            }
            GV.skyline(c, w, h, r, h, { col: '#04050f', win: '#a8c4ff', maxH: 0.12, dense: 0.08 });
            GV.vignette(c, w, h, 0.45);
        }
    },
    // ---- неон и дождь ----
    tokyo: {
        name: 'Токио под дождём',
        draw(c, w, h, r) {
            const vx = w * 0.5,
                vy = h * 0.5;
            GV.vgrad(c, w, h, [
                [0, '#030206'],
                [0.5, '#120a1a'],
                [1, '#07050b']
            ]);
            GV.glow(c, vx, vy, h * 0.3, '#ff4fa3', 0.18);
            // фасады по обе стороны переулка
            const S = [1, 0.72, 0.52, 0.38, 0.28, 0.2, 0.14, 0.1, 0.07];
            const signs = [];
            [-1, 1].forEach(side => {
                for (let k = 0; k < S.length - 1; k++) {
                    const a = S[k],
                        b = S[k + 1],
                        tall = 0.9 + r() * 0.8;
                    const xa = vx + side * w * 0.6 * a,
                        xb = vx + side * w * 0.6 * b;
                    c.fillStyle = k % 2 ? '#1a1224' : '#22172e';
                    c.beginPath();
                    c.moveTo(xa, vy - h * 0.7 * a * tall);
                    c.lineTo(xb, vy - h * 0.7 * b * tall);
                    c.lineTo(xb, vy + h * 0.45 * b);
                    c.lineTo(xa, vy + h * 0.45 * a);
                    c.fill();
                    // окна
                    for (let j = 0; j < 6; j++)
                        if (r() < 0.4) {
                            const t = r(),
                                x = xa + (xb - xa) * t,
                                s = a + (b - a) * t,
                                y = vy - h * 0.6 * s * r();
                            c.fillStyle = `rgba(255,200,150,${0.15 + r() * 0.3})`;
                            c.fillRect(x, y, Math.max(1, 6 * s), Math.max(1, 8 * s));
                        }
                    for (let q = 0; q < 2; q++)
                        if (r() < 0.8) signs.push({ x: xa + (xb - xa) * (0.1 + q * 0.45), s: a, side, col: ['#ff4fa3', '#3ad1ff', '#ff6b9d', '#7cf3ff', '#c56bff'][(r() * 5) | 0], y: vy - h * (0.1 + r() * 0.45) * a });
                }
            });
            // мостовая
            c.fillStyle = '#0a0710';
            c.beginPath();
            c.moveTo(vx - w * 0.6 * 0.07, vy + h * 0.45 * 0.07);
            c.lineTo(vx + w * 0.6 * 0.07, vy + h * 0.45 * 0.07);
            c.lineTo(w * 1.2, h * 1.2);
            c.lineTo(-w * 0.2, h * 1.2);
            c.fill();
            // вывески на фасадах и их отражения в лужах
            c.save();
            c.globalCompositeOperation = 'lighter';
            signs.reverse().forEach(({ x, s, side, col, y }) => {
                const sw = w * 0.035 * s + 2,
                    sh = h * 0.28 * s + 4,
                    sx = side < 0 ? x : x - sw;
                GV.glow(c, sx + sw / 2, y + sh / 2, sh * 0.7, col, 0.25);
                c.fillStyle = U.hexA(col, 0.55);
                c.fillRect(sx, y, sw, sh);
                c.fillStyle = 'rgba(20,6,20,.55)';
                for (let k = y + sh * 0.08; k < y + sh * 0.9; k += sh / 6) c.fillRect(sx + sw * 0.25, k, sw * 0.5, sh / 11);
                const gy = vy + h * 0.45 * s;
                const g = c.createLinearGradient(0, gy, 0, gy + sh * 1.3);
                g.addColorStop(0, U.hexA(col, 0.28));
                g.addColorStop(1, U.hexA(col, 0));
                c.fillStyle = g;
                c.fillRect(sx - sw * 0.2, gy, sw * 1.4, sh * 1.3);
            });
            c.restore();
            GV.rain(c, w, h, r, 900, 0.09, 24);
            GV.vignette(c, w, h, 0.5);
        }
    },
    osaka: {
        name: 'Осака',
        draw(c, w, h, r) {
            const wl = h * 0.62;
            GV.vgrad(c, w, h, [
                [0, '#0c0605'],
                [0.62, '#2a120a'],
                [1, '#0a0504']
            ]);
            GV.glow(c, w * 0.5, wl, h * 0.5, '#ff7a3d', 0.15);
            // фасады вдоль канала
            for (let x = -10; x < w; ) {
                const bw = w * (0.05 + r() * 0.08),
                    bh = h * (0.25 + r() * 0.3);
                c.fillStyle = r() < 0.5 ? '#140a08' : '#1b0e0a';
                c.fillRect(x, wl - bh, bw, bh);
                // вывески: вертикальные полосы и горизонтальные панели
                c.save();
                c.globalCompositeOperation = 'lighter';
                for (let k = 0; k < 3; k++) {
                    const col = ['#ff6b3d', '#ffd166', '#ff3b3b', '#ffa94d'][(r() * 4) | 0],
                        vert = r() < 0.55;
                    const sw = vert ? bw * 0.18 : bw * (0.5 + r() * 0.4),
                        sh = vert ? bh * (0.3 + r() * 0.4) : bh * 0.07,
                        sx = x + r() * (bw - sw),
                        sy = wl - bh + r() * (bh - sh) * 0.9;
                    GV.glow(c, sx + sw / 2, sy + sh / 2, Math.max(sw, sh) * 0.8, col, 0.18);
                    c.fillStyle = U.hexA(col, 0.6);
                    c.fillRect(sx, sy, sw, sh);
                }
                c.restore();
                x += bw + 1;
            }
            // большой экран
            const bx = w * 0.16,
                by = wl - h * 0.48,
                bw = w * 0.2,
                bh = h * 0.14;
            const g = c.createLinearGradient(bx, by, bx + bw, by + bh);
            g.addColorStop(0, '#ff9a3d');
            g.addColorStop(0.5, '#ff3b5c');
            g.addColorStop(1, '#ffd166');
            c.fillStyle = g;
            c.fillRect(bx, by, bw, bh);
            c.fillStyle = 'rgba(30,8,6,.5)';
            c.fillRect(bx + bw * 0.08, by + bh * 0.3, bw * 0.5, bh * 0.14);
            c.fillRect(bx + bw * 0.08, by + bh * 0.55, bw * 0.34, bh * 0.1);
            GV.glow(c, bx + bw / 2, by + bh / 2, bw * 0.8, '#ff6b3d', 0.25);
            // набережная и вода с рябью
            c.fillStyle = '#080403';
            c.fillRect(0, wl, w, h - wl);
            c.fillStyle = '#120806';
            c.fillRect(0, wl - h * 0.012, w, h * 0.012);
            GV.mirror(c, w, h, wl - h * 0.012, { a: 0.55, squash: 0.9, wob: w * 0.012, strip: 3, r });
            for (let y = wl; y < h; y += 3 + r() * 5) {
                c.fillStyle = `rgba(8,4,3,${0.2 + r() * 0.3})`;
                c.fillRect(0, y, w, 1);
            }
            GV.vignette(c, w, h, 0.5);
        }
    },
    neonstreet: {
        name: 'Неоновая улица',
        draw(c, w, h, r) {
            const gnd = h * 0.74;
            GV.vgrad(c, w, h, [
                [0, '#06040e'],
                [0.74, '#140c26'],
                [0.741, '#07050c'],
                [1, '#0b0814']
            ]);
            // провода
            c.strokeStyle = 'rgba(0,0,0,.65)';
            c.lineWidth = Math.max(1, w / 1400);
            for (let k = 0; k < 5; k++) {
                const y0 = h * (0.04 + r() * 0.12),
                    y1 = h * (0.04 + r() * 0.12);
                c.beginPath();
                c.moveTo(-10, y0);
                c.quadraticCurveTo(w / 2, Math.max(y0, y1) + h * (0.05 + r() * 0.08), w + 10, y1);
                c.stroke();
            }
            // витрины в ряд, у каждой своя неоновая фигура
            const cols = ['#c56bff', '#3ad1ff', '#ff4fd8', '#5cffc8'];
            for (let x = 0; x < w; ) {
                const bw = w * (0.13 + r() * 0.08),
                    top = h * (0.2 + r() * 0.12);
                c.fillStyle = r() < 0.5 ? '#0e0a18' : '#120d1e';
                c.fillRect(x, top, bw - 2, gnd - top);
                // окно витрины
                const wy = gnd - h * 0.24;
                const wg = c.createLinearGradient(0, wy, 0, gnd);
                wg.addColorStop(0, 'rgba(120,90,200,.12)');
                wg.addColorStop(1, 'rgba(120,90,200,.28)');
                c.fillStyle = wg;
                c.fillRect(x + bw * 0.08, wy, bw * 0.84, gnd - wy - 2);
                // вывеска словом, неоновой трубкой
                const col = cols[(r() * cols.length) | 0],
                    word = ['БАР', '24/7', 'КАФЕ', 'RAMEN', 'CLUB', 'ОТКРЫТО', 'KARAOKE', 'АПТЕКА', 'HOTEL', 'ШАУРМА'][(r() * 10) | 0],
                    sx = x + bw / 2,
                    sy = top + (wy - top) * (0.3 + r() * 0.45);
                let fs = (wy - top) * 0.32;
                c.save();
                c.font = `700 ${fs}px sans-serif`;
                fs = Math.min(fs, (fs * bw * 0.82) / Math.max(1, c.measureText(word).width));
                c.font = `700 ${fs}px sans-serif`;
                c.textAlign = 'center';
                c.textBaseline = 'middle';
                GV.glow(c, sx, sy, fs * 2.2, col, 0.22);
                c.shadowColor = col;
                c.shadowBlur = fs * 0.5;
                c.lineWidth = Math.max(1, fs / 14);
                c.strokeStyle = U.hexA(col, 0.95);
                c.strokeText(word, sx, sy);
                c.shadowBlur = 0;
                c.fillStyle = 'rgba(255,255,255,.12)';
                c.fillText(word, sx, sy);
                c.restore();
                x += bw;
            }
            // тротуар: отражения витрин и вывесок
            c.fillStyle = '#07050c';
            c.fillRect(0, gnd, w, h - gnd);
            GV.mirror(c, w, h, gnd, { a: 0.3, squash: 0.45, wob: w * 0.006, strip: 3, blur: Math.max(3, w / 220), r });
            for (let y = gnd; y < h; y += 2 + r() * 4) {
                c.fillStyle = `rgba(7,5,12,${0.15 + r() * 0.35})`;
                c.fillRect(0, y, w, 1);
            }
            c.fillStyle = 'rgba(0,0,0,.35)';
            c.fillRect(0, gnd, w, 2);
            GV.vignette(c, w, h, 0.55);
        }
    },
    drops: {
        name: 'Круги на воде',
        draw(c, w, h, r) {
            GV.vgrad(c, w, h, [
                [0, '#040a10'],
                [1, '#0b1d24']
            ]);
            // дорожка луны на воде: короткие горизонтальные блики, книзу шире
            c.save();
            c.globalCompositeOperation = 'lighter';
            c.save();
            c.translate(w * 0.66, h * 0.08);
            c.scale(2.4, 0.7);
            GV.glow(c, 0, 0, h * 0.05, '#e6f0ff', 0.35);
            c.restore();
            for (let i = 0; i < 70; i++) {
                const t = Math.pow(r(), 0.8),
                    y = h * (0.1 + t * 0.85),
                    x = w * 0.66 + Math.sin(y * 0.05) * w * 0.006 + (r() - 0.5) * w * (0.02 + t * 0.07),
                    lw = w * (0.012 + r() * 0.03) * (0.5 + t);
                c.fillStyle = `rgba(220,232,255,${0.08 + r() * 0.18})`;
                c.beginPath();
                c.ellipse(x, y, lw / 2, 1 + r() * 1.2, 0, 0, Math.PI * 2);
                c.fill();
            }
            c.restore();
            // круги: сплюснутые эллипсы, светлая дальняя дуга и тёмная ближняя
            for (let i = 0; i < 26; i++) {
                const x = r() * w,
                    y = h * (0.08 + Math.pow(r(), 0.7) * 0.92),
                    k = 0.15 + (y / h) * 0.25,
                    R = w * (0.015 + r() * 0.06) * (0.25 + (y / h) * 1.2);
                const rings = 3 + ((r() * 4) | 0);
                for (let j = 1; j <= rings; j++) {
                    const rr = (R * j) / rings,
                        a = 0.7 * (1 - j / (rings + 1));
                    c.lineWidth = Math.max(0.8, w / 1500);
                    c.strokeStyle = `rgba(170,215,230,${a})`;
                    c.beginPath();
                    c.ellipse(x, y, rr, rr * k, 0, Math.PI, Math.PI * 2);
                    c.stroke();
                    c.strokeStyle = `rgba(0,0,0,${a * 0.9})`;
                    c.beginPath();
                    c.ellipse(x, y + 1, rr, rr * k, 0, 0, Math.PI);
                    c.stroke();
                }
                if (r() < 0.4) GV.glow(c, x, y - R * k * 0.3, R * 0.15, '#cfeaf2', 0.5);
            }
            GV.vignette(c, w, h, 0.5);
        }
    },
    glassrain: {
        name: 'Дождь на стекле',
        draw(c, w, h, r) {
            GV.vgrad(c, w, h, [
                [0, '#07070b'],
                [1, '#0d0a0c']
            ]);
            // размытый город за стеклом
            GV.bokeh(c, w, h, r, 45, ['#ffb454', '#ff6a3d', '#7c9cff', '#fff1d0'], { y0: 0.35, rMin: w / 50, rMax: w / 14, a: 0.12 });
            c.fillStyle = 'rgba(5,5,8,.25)';
            c.fillRect(0, 0, w, h);
            const drop = (x, y, s) => {
                c.fillStyle = 'rgba(0,0,0,.28)';
                c.beginPath();
                c.ellipse(x + s * 0.15, y + s * 0.2, s * 0.85, s, 0, 0, Math.PI * 2);
                c.fill();
                const g = c.createRadialGradient(x, y + s * 0.3, 0, x, y, s);
                g.addColorStop(0, 'rgba(255,210,160,.18)');
                g.addColorStop(1, 'rgba(120,130,160,.06)');
                c.fillStyle = g;
                c.beginPath();
                c.ellipse(x, y, s * 0.8, s * 0.95, 0, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = 'rgba(255,255,255,.55)';
                c.beginPath();
                c.arc(x - s * 0.3, y - s * 0.35, Math.max(0.6, s * 0.18), 0, Math.PI * 2);
                c.fill();
            };
            for (let i = 0; i < 520; i++) drop(r() * w, r() * h, 1 + Math.pow(r(), 4) * (w / 110));
            // стекающие дорожки
            for (let k = 0; k < 9; k++) {
                let x = r() * w,
                    y = r() * h * 0.5;
                const end = y + h * (0.2 + r() * 0.5);
                c.strokeStyle = 'rgba(200,210,230,.12)';
                c.lineWidth = Math.max(1.5, w / 700);
                c.beginPath();
                c.moveTo(x, y);
                while (y < end) {
                    y += 6;
                    x += (r() - 0.5) * 3;
                    c.lineTo(x, y);
                }
                c.stroke();
                drop(x, y, w / 160 + r() * (w / 200));
            }
            GV.vignette(c, w, h, 0.5);
        }
    },
    cosmos: {
        name: 'Космос',
        draw(c, w, h, r, pal, seed) {
            c.fillStyle = '#020309';
            c.fillRect(0, 0, w, h);
            // туманность в два цвета
            GV.cloudLayer(c, w, h, seed, '#2f86c0', { scale: 2.2, a: 0.9, cut: 0.15 });
            c.globalCompositeOperation = 'lighter';
            GV.cloudLayer(c, w, h, seed + 11, '#b0409e', { scale: 2.8, a: 0.8, cut: 0.2 });
            GV.cloudLayer(c, w, h, seed + 5, '#ff9ec2', { scale: 4, a: 0.18, cut: 0.45 });
            c.globalCompositeOperation = 'source-over';
            GV.stars(c, w, h, r, 1400, 1, 0.6);
            for (let i = 0; i < 14; i++) GV.glow(c, r() * w, r() * h * 0.7, 3 + r() * 6, '#ffffff', 0.7);
            // край планеты с атмосферой
            const px = w * 0.82,
                py = h * 1.55,
                R = h * 0.95;
            GV.glow(c, px, py, R * 1.12, '#5fb8ff', 0.35);
            const g = c.createRadialGradient(px - R * 0.5, py - R * 0.9, R * 0.1, px, py, R);
            g.addColorStop(0, '#2a4b6e');
            g.addColorStop(0.6, '#0b1726');
            g.addColorStop(1, '#03060c');
            c.fillStyle = g;
            c.beginPath();
            c.arc(px, py, R, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = 'rgba(140,210,255,.55)';
            c.lineWidth = Math.max(1.5, h / 300);
            c.beginPath();
            c.arc(px, py, R, Math.PI * 1.08, Math.PI * 1.75);
            c.stroke();
            GV.vignette(c, w, h, 0.45);
        }
    },
    // ---- небо и звёзды ----
    aurorasea: {
        name: 'Сияние над морем',
        draw(c, w, h, r, pal, seed) {
            const hz = Math.round(h * 0.6);
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = hz;
            const k = cv.getContext('2d');
            GENERATORS.aurora.draw(k, w, hz, rng(seed), ['#05030b', '#1d0b2b', '#b04bff', '#ff6ec7', '#7a5cff'], seed);
            c.fillStyle = '#05030b';
            c.fillRect(0, 0, w, h);
            c.drawImage(cv, 0, 0);
            // чистая линия горизонта и скалы по краям
            c.fillStyle = '#05030b';
            c.fillRect(0, hz - 2, w, h - hz + 2);
            GV.mirror(c, w, h, hz - 2, { a: 0.42, squash: 0.85, wob: w * 0.01, strip: 2, r });
            for (let y = hz; y < h; y += 2 + r() * 5) {
                c.fillStyle = `rgba(5,3,11,${0.2 + r() * 0.35})`;
                c.fillRect(0, y, w, 1 + r() * 1.5);
            }
            const rock = (x0, x1, top) => {
                c.fillStyle = '#020105';
                c.beginPath();
                c.moveTo(x0, hz + h * 0.01);
                let y = hz;
                for (let x = x0; x <= x1; x += 8) {
                    const t = (x - x0) / (x1 - x0);
                    y = hz - top * Math.sin(t * Math.PI) * (0.75 + r() * 0.25);
                    c.lineTo(x, y);
                }
                c.lineTo(x1, hz + h * 0.01);
                c.fill();
            };
            rock(-w * 0.05, w * 0.22, h * 0.12);
            rock(w * 0.8, w * 1.05, h * 0.08);
            GV.vignette(c, w, h, 0.45);
        }
    },
    milkyway: {
        name: 'Млечный путь',
        draw(c, w, h, r, pal, seed) {
            GV.vgrad(c, w, h, [
                [0, '#040408'],
                [1, '#08070a']
            ]);
            // полоса галактики по диагонали
            c.save();
            c.translate(w / 2, h / 2);
            c.rotate(-0.5);
            const g = c.createLinearGradient(0, -h * 0.3, 0, h * 0.3);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(0.5, 'rgba(255,215,170,.2)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = g;
            c.fillRect(-w, -h * 0.3, w * 2, h * 0.6);
            c.restore();
            GV.cloudLayer(c, w, h, seed, '#e0a878', { scale: 4, a: 0.3, cut: 0.35 });
            GV.glow(c, w * 0.55, h * 0.47, h * 0.35, '#ffcf96', 0.22);
            GV.stars(c, w, h, r, 1800, 1, 0.6);
            // гуще звёзды вдоль полосы
            for (let i = 0; i < 1600; i++) {
                const t = r() * 2 - 0.5,
                    x = w * t,
                    y = h * 0.5 - (x - w / 2) * Math.tan(0.5) + (r() - 0.5) * h * 0.25 * (r() + r());
                c.fillStyle = `rgba(255,245,255,${0.2 + r() * 0.6})`;
                c.fillRect(x, y, 1.1, 1.1);
            }
            GV.ridge(c, w, h, r, h * 0.94, h * 0.05, '#020205');
        }
    },
    clouds: {
        name: 'Над облаками',
        draw(c, w, h, r, pal, seed) {
            GV.vgrad(c, w, h, [
                [0, '#0d1230'],
                [0.45, '#4a3a7a'],
                [0.62, '#ff9a6a'],
                [0.7, '#ffd6a5'],
                [1, '#2a2440']
            ]);
            GV.glow(c, w * 0.6, h * 0.66, h * 0.35, '#fff0c8', 0.6);
            GV.cloudLayer(c, w, h, seed, '#3b3358', { scale: 2.2, y0: 0.62, a: 1, oct: 5 });
            GV.cloudLayer(c, w, h, seed + 7, '#1c1830', { scale: 3, y0: 0.75, a: 1, oct: 4 });
            GV.stars(c, w, h, r, 90, 0.3, 0.5);
            GV.vignette(c, w, h, 0.4);
        }
    },
    peaks: {
        name: 'Звёзды над пиками',
        draw(c, w, h, r) {
            GV.vgrad(c, w, h, [
                [0, '#02070a'],
                [0.6, '#0d2a30'],
                [0.75, '#1f4a52'],
                [1, '#050b0d']
            ]);
            GV.stars(c, w, h, r, 500, 0.7, 0.6);
            // луна
            GV.glow(c, w * 0.72, h * 0.22, h * 0.3, '#cfeff0', 0.22);
            c.fillStyle = '#e4f4f2';
            c.beginPath();
            c.arc(w * 0.72, h * 0.22, h * 0.045, 0, Math.PI * 2);
            c.fill();
            GV.ridge(c, w, h, r, h * 0.62, h * 0.25, '#16363c', 1.6);
            GV.ridge(c, w, h, r, h * 0.74, h * 0.2, '#0b2025', 1.3);
            GV.ridge(c, w, h, r, h * 0.86, h * 0.12, '#030a0c');
        }
    },
    // ---- абстракция ----
    ribbons: {
        name: 'Красные волны',
        draw(c, w, h, r) {
            c.fillStyle = '#0a0406';
            c.fillRect(0, 0, w, h);
            c.globalCompositeOperation = 'lighter';
            // три пучка шёлковых лент: в каждом нити чуть сдвинуты по фазе — получается объём
            for (let gI = 0; gI < 3; gI++) {
                const yc = h * (0.3 + gI * 0.2),
                    ph = r() * 6,
                    col = ['#e5484d', '#ff7a45', '#ff3b5c'][gI];
                for (let i = 0; i < 40; i++) {
                    const t = i / 40;
                    c.strokeStyle = U.hexA(col, 0.05 + 0.12 * Math.sin(t * Math.PI));
                    c.lineWidth = (1 + r() * 1.5) * (w / 1000);
                    c.beginPath();
                    for (let x = -20; x <= w + 20; x += 8) {
                        const y = yc + Math.sin((x / w) * 4 + ph + t * 0.9) * h * (0.1 + t * 0.06) + Math.sin((x / w) * 9 + ph * 2) * h * 0.02;
                        x < 0 ? c.moveTo(x, y) : c.lineTo(x, y);
                    }
                    c.stroke();
                }
            }
            c.globalCompositeOperation = 'source-over';
            GV.vignette(c, w, h, 0.5);
        }
    },
    flowlines: {
        name: 'Линии',
        draw(c, w, h, r, pal, seed) {
            c.fillStyle = '#09070a';
            c.fillRect(0, 0, w, h);
            const n = noise2(seed);
            c.lineWidth = Math.max(0.8, w / 1600);
            // линии по полю направлений шума
            for (let i = 0; i < 520; i++) {
                let x = r() * w,
                    y = r() * h;
                c.strokeStyle = U.hexA(r() < 0.7 ? '#ff3b3b' : '#ff9e7a', 0.08 + r() * 0.18);
                c.beginPath();
                c.moveTo(x, y);
                for (let s = 0; s < 70; s++) {
                    const ang = n((x / w) * 2.5, (y / h) * 2.5, 3) * Math.PI * 3;
                    x += Math.cos(ang) * 5;
                    y += Math.sin(ang) * 5;
                    c.lineTo(x, y);
                }
                c.stroke();
            }
            GV.vignette(c, w, h, 0.5);
        }
    },
    metal: {
        name: 'Хром',
        lowres: 0.4,
        draw(c, w, h, r, pal, seed) {
            const n = noise2(seed);
            const img = c.createImageData(w, h);
            // хромовая линейка: резкие переходы от чёрного к белому, как отражение неба и земли
            const RAMP = [
                [0, '#030406'],
                [0.3, '#15181d'],
                [0.44, '#5a636e'],
                [0.48, '#a8b2be'],
                [0.52, '#363c45'],
                [0.6, '#07080b'],
                [0.8, '#1f252d'],
                [0.9, '#6e7884'],
                [1, '#0e1014']
            ];
            const LUT = [];
            for (let i = 0; i < 256; i++) LUT.push(GV.ramp(RAMP, i / 255));
            for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++) {
                    const u = x / w,
                        v = y / h;
                    const q = n(u * 1.6 + 1.7, v * 1.6 + 9.2, 3);
                    const t = n(u * 1.4 + q * 1.8, v * 1.4 + q * 1.8, 4);
                    const s = (((t + 0.5) * 2.2 + v * 0.6) % 1 + 1) % 1;
                    const col = LUT[(s * 255) | 0];
                    const dark = 0.35 + 0.45 * Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 1.6);
                    const i = (y * w + x) * 4;
                    img.data[i] = col[0] * dark;
                    img.data[i + 1] = col[1] * dark;
                    img.data[i + 2] = col[2] * dark;
                    img.data[i + 3] = 255;
                }
            c.putImageData(img, 0, 0);
            GV.vignette(c, w, h, 0.7);
        }
    },
    // ---- машины ----
    speed: {
        name: 'На скорости',
        draw(c, w, h, r) {
            const gnd = h * 0.74;
            GV.vgrad(c, w, h, [
                [0, '#050506'],
                [0.74, '#141216'],
                [0.741, '#070607'],
                [1, '#030303']
            ]);
            // смазанный фон: полосы огней
            c.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 120; i++) {
                const y = h * (0.15 + r() * 0.6),
                    x = r() * w * 1.2 - w * 0.1,
                    len = w * (0.15 + r() * 0.6),
                    col = r() < 0.6 ? '#ff2a2a' : r() < 0.5 ? '#ffffff' : '#ffb020';
                const g = c.createLinearGradient(x, 0, x + len, 0);
                g.addColorStop(0, U.hexA(col, 0));
                g.addColorStop(0.5, U.hexA(col, 0.06 + r() * 0.2));
                g.addColorStop(1, U.hexA(col, 0));
                c.fillStyle = g;
                c.fillRect(x, y, len, 1 + r() * 2.5);
            }
            c.globalCompositeOperation = 'source-over';
            GV.car(c, w * 0.18, gnd, w * 0.64, r, { rim: '#ff3b3b', blur: true });
            GV.mirror(c, w, h, gnd, { a: 0.25, squash: 0.6, r });
            GV.vignette(c, w, h, 0.55);
        }
    },
    garage: {
        name: 'Гараж',
        draw(c, w, h, r, pal, seed) {
            const gnd = h * 0.76;
            GV.vgrad(c, w, h, [
                [0, '#0b0a0a'],
                [0.76, '#171412'],
                [0.761, '#0a0908'],
                [1, '#050404']
            ]);
            // кирпичная стена
            c.fillStyle = 'rgba(0,0,0,.35)';
            for (let y = 0; y < gnd; y += h * 0.03) {
                c.fillRect(0, y, w, 1);
                const off = ((y / (h * 0.03)) | 0) % 2 ? w * 0.03 : 0;
                for (let x = off; x < w; x += w * 0.06) c.fillRect(x, y, 1, h * 0.03);
            }
            // ворота: рулонная штора, поднятая до половины
            const dx0 = w * 0.25,
                dx1 = w * 0.75,
                dtop = h * 0.2,
                open = h * 0.55;
            c.fillStyle = '#050404';
            c.fillRect(dx0 - w * 0.015, dtop - h * 0.02, dx1 - dx0 + w * 0.03, gnd - dtop + h * 0.02);
            // свет изнутри
            const ig = c.createLinearGradient(0, open, 0, gnd);
            ig.addColorStop(0, '#4a4136');
            ig.addColorStop(1, '#221d17');
            c.fillStyle = ig;
            c.fillRect(dx0, open, dx1 - dx0, gnd - open);
            // машина внутри: низ переда и фары
            c.fillStyle = '#0a0909';
            const cx = w * 0.5,
                cw = (dx1 - dx0) * 0.62;
            c.beginPath();
            c.moveTo(cx - cw / 2, gnd);
            c.lineTo(cx - cw / 2, open + (gnd - open) * 0.25);
            c.quadraticCurveTo(cx, open + (gnd - open) * 0.05, cx + cw / 2, open + (gnd - open) * 0.25);
            c.lineTo(cx + cw / 2, gnd);
            c.fill();
            c.fillStyle = '#1a1817';
            c.fillRect(cx - cw * 0.18, open + (gnd - open) * 0.55, cw * 0.36, (gnd - open) * 0.18);
            c.globalCompositeOperation = 'lighter';
            [-1, 1].forEach(s => {
                const hx = cx + s * cw * 0.36,
                    hy = open + (gnd - open) * 0.42;
                GV.glow(c, hx, hy, h * 0.06, '#eaf2ff', 0.7);
                c.fillStyle = 'rgba(255,255,255,.9)';
                c.fillRect(hx - cw * 0.06, hy - 2, cw * 0.12, 3);
            });
            c.globalCompositeOperation = 'source-over';
            // ламели шторы
            for (let y = dtop; y < open; y += h * 0.016) {
                const g = c.createLinearGradient(0, y, 0, y + h * 0.016);
                g.addColorStop(0, '#3a3633');
                g.addColorStop(0.6, '#24211f');
                g.addColorStop(1, '#0e0d0c');
                c.fillStyle = g;
                c.fillRect(dx0, y, dx1 - dx0, h * 0.016);
            }
            // лампа над воротами
            c.fillStyle = '#e8f0ff';
            c.fillRect(w * 0.42, dtop - h * 0.06, w * 0.16, h * 0.008);
            c.globalCompositeOperation = 'lighter';
            GV.glow(c, w * 0.5, dtop - h * 0.056, w * 0.14, '#dfe8ff', 0.2);
            // свет на мокрый пол
            const fg = c.createLinearGradient(0, gnd, 0, h);
            fg.addColorStop(0, 'rgba(230,200,150,.16)');
            fg.addColorStop(1, 'rgba(230,200,150,0)');
            c.fillStyle = fg;
            c.beginPath();
            c.moveTo(dx0, gnd);
            c.lineTo(dx1, gnd);
            c.lineTo(dx1 + w * 0.2, h);
            c.lineTo(dx0 - w * 0.2, h);
            c.fill();
            c.globalCompositeOperation = 'source-over';
            GV.mirror(c, w, h, gnd, { a: 0.2, squash: 0.5, wob: w * 0.004, r });
            GV.vignette(c, w, h, 0.6);
        }
    },
    taillights: {
        name: 'RS6',
        draw(c, w, h, r) {
            const gnd = h * 0.8,
                cx = w * 0.5,
                W = Math.min(w * 0.62, h * 1.25);
            GV.vgrad(c, w, h, [
                [0, '#050406'],
                [0.8, '#120d0f'],
                [0.801, '#060405'],
                [1, '#030203']
            ]);
            GV.bokeh(c, w, h, r, 18, ['#ffb454', '#8b8f9a'], { y0: 0.3, y1: 0.6, rMin: w / 80, rMax: w / 35, a: 0.08 });
            const X = t => cx + (t * W) / 2;
            const Y = v => gnd - v * W;
            // кузов сзади: широкий низ, покатая крыша универсала
            c.fillStyle = '#0b0a0c';
            c.beginPath();
            c.moveTo(X(-1), Y(0.04));
            c.lineTo(X(-1.02), Y(0.2));
            c.quadraticCurveTo(X(-1), Y(0.27), X(-0.86), Y(0.29));
            c.lineTo(X(-0.7), Y(0.43));
            c.quadraticCurveTo(X(0), Y(0.47), X(0.7), Y(0.43));
            c.lineTo(X(0.86), Y(0.29));
            c.quadraticCurveTo(X(1), Y(0.27), X(1.02), Y(0.2));
            c.lineTo(X(1), Y(0.04));
            c.fill();
            // заднее стекло
            const gl = c.createLinearGradient(0, Y(0.42), 0, Y(0.3));
            gl.addColorStop(0, '#1d1a22');
            gl.addColorStop(1, '#09080b');
            c.fillStyle = gl;
            c.beginPath();
            c.moveTo(X(-0.64), Y(0.41));
            c.quadraticCurveTo(X(0), Y(0.445), X(0.64), Y(0.41));
            c.lineTo(X(0.76), Y(0.305));
            c.lineTo(X(-0.76), Y(0.305));
            c.fill();
            // блик по линии плеч
            c.strokeStyle = 'rgba(200,205,215,.25)';
            c.lineWidth = Math.max(1, W / 600);
            c.beginPath();
            c.moveTo(X(-0.95), Y(0.275));
            c.quadraticCurveTo(X(0), Y(0.29), X(0.95), Y(0.275));
            c.stroke();
            // колёса
            c.fillStyle = '#020202';
            c.fillRect(X(-0.98), Y(0.06), W * 0.14, W * 0.07);
            c.fillRect(X(0.84), Y(0.06), W * 0.14, W * 0.07);
            // диффузор и овальные патрубки
            c.fillStyle = '#060506';
            c.fillRect(X(-0.7), Y(0.09), W * 0.7, W * 0.05);
            [-0.55, 0.55].forEach(t => {
                c.strokeStyle = 'rgba(200,205,215,.6)';
                c.lineWidth = Math.max(1.5, W / 350);
                c.beginPath();
                c.ellipse(X(t), Y(0.065), W * 0.045, W * 0.018, 0, 0, Math.PI * 2);
                c.stroke();
            });
            // фонари: два блока и сплошная полоса между ними
            c.globalCompositeOperation = 'lighter';
            const ly = Y(0.235),
                lh = W * 0.022;
            GV.glow(c, cx, ly, W * 0.6, '#ff1f2d', 0.18);
            [-1, 1].forEach(s => {
                c.fillStyle = 'rgba(255,40,50,.85)';
                c.beginPath();
                c.moveTo(X(s * 0.97), ly - lh);
                c.lineTo(X(s * 0.62), ly - lh * 0.7);
                c.lineTo(X(s * 0.62), ly + lh * 0.6);
                c.lineTo(X(s * 0.94), ly + lh);
                c.fill();
                GV.glow(c, X(s * 0.8), ly, W * 0.16, '#ff2a35', 0.5);
            });
            c.fillStyle = 'rgba(255,60,70,.95)';
            c.fillRect(X(-0.62), ly - lh * 0.2, W * 0.62, Math.max(2, lh * 0.35));
            GV.glow(c, cx, ly, W * 0.3, '#ff3040', 0.25);
            c.fillStyle = 'rgba(255,255,255,.75)';
            c.fillRect(X(-0.12), Y(0.14), W * 0.12, W * 0.004);
            c.globalCompositeOperation = 'source-over';
            GV.mirror(c, w, h, gnd, { a: 0.4, squash: 0.7, wob: w * 0.012, strip: 3, r });
            GV.rain(c, w, h, r, 700, 0.09, 22);
            GV.vignette(c, w, h, 0.55);
        }
    },
    // ---- простые ----
    simple: {
        name: 'Однотонный',
        draw(c, w, h, r, pal, seed) {
            // один ровный цвет — без рисунка и эффектов (seed: 1 графит, 2 полночь, 3 тёплый)
            const col = { 1: '#15161b', 2: '#0f1422', 3: '#1a1512', 4: '#121a16' }[seed] || '#15161b';
            c.fillStyle = col;
            c.fillRect(0, 0, w, h);
        }
    }
});

// живой серпантин: фон рисуется один раз, по полосам едут машины — вверх задние огни, навстречу фары.
// Иногда на участке дороги пробка: машины тормозят, загораются стоп-сигналы, очередь растёт и рассасывается
class LiveRoad {
    constructor(cv, seed) {
        this.cv = cv;
        this.seed = seed;
        this.r = rng(seed * 31 + 7);
        this.cars = [];
        this.jam = null;
        this.nextJam = 8 + this.r() * 12;
        this.t = 0;
        this.last = 0;
        this.spawn = [0, 0];
        this.pack = [0, 0];
        this.packV = [1, 1];
        this.sprites = { red: this.sprite('#ff2a2a'), brake: this.sprite('#ff5a4a'), white: this.sprite('#fff4dc'), xenon: this.sprite('#e4ecff'), amber: this.sprite('#ffaa40') };
        this.resize = U.debounce(() => this.fit(), 150);
        addEventListener('resize', this.resize);
        this.fit();
        // дорога сразу с машинами, а не пустая
        for (let i = 0; i < 900; i++) this.step(1 / 15);
        this.frame = this.frame.bind(this);
        this.raf = requestAnimationFrame(this.frame);
    }
    sprite(col) {
        const s = document.createElement('canvas');
        s.width = s.height = 32;
        const c = s.getContext('2d');
        const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.15, U.hexA(col, 1));
        g.addColorStop(0.45, U.hexA(col, 0.35));
        g.addColorStop(1, U.hexA(col, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, 32, 32);
        return s;
    }
    fit() {
        if (!this.cv) return;
        const k = Perf.light() ? 0.6 : 1;
        const w = Math.round(innerWidth * k),
            h = Math.round(innerHeight * k);
        this.cv.width = w;
        this.cv.height = h;
        this.ctx = this.cv.getContext('2d');
        this.bg = document.createElement('canvas');
        this.bg.width = w;
        this.bg.height = h;
        this.P = GENERATORS.serpentine.draw(this.bg.getContext('2d'), w, h, rng(this.seed), PALETTES[this.seed % PALETTES.length], this.seed, { bare: true });
        this.draw();
    }
    // lane 0 — от зрителя вверх (t растёт), lane 1 — навстречу
    step(dt) {
        const r = this.r;
        this.t += dt;
        // пробка: появляется на случайном участке одной полосы, держится 10–20 с
        if (!this.jam && this.t > this.nextJam) this.jam = { lane: r() < 0.6 ? 0 : 1, at: 0.25 + r() * 0.45, end: this.t + 10 + r() * 10 };
        if (this.jam && this.t > this.jam.end) {
            this.jam = null;
            this.nextJam = this.t + 15 + r() * 25;
        }
        for (let lane = 0; lane < 2; lane++) {
            const list = this.cars.filter(c => c.lane === lane).sort((a, b) => (lane ? a.t - b.t : b.t - a.t));
            list.forEach((car, i) => {
                const dir = lane ? -1 : 1;
                let want = car.v;
                if (this.jam && this.jam.lane === lane) {
                    const d = (this.jam.at - car.t) * dir;
                    if (d > -0.02 && d < 0.05) want = car.v * 0.04;
                }
                const lead = list[i - 1];
                if (lead) lead.litBehind = Math.abs(lead.t - car.t) < 0.08;
                if (lead) {
                    const gap = (lead.t - car.t) * dir;
                    if (gap < 0.03) want = 0;
                    else if (gap < 0.07) want = Math.min(want, lead.s * 0.95 + (gap - 0.03) * 0.6);
                }
                // разгон мягкий, торможение резче
                car.s += (want - car.s) * Math.min(1, dt * (want < car.s ? 4 : 0.8));
                car.brake = want < car.s * 0.8 || car.s < car.v * 0.3;
                car.t += car.s * dt * dir;
            });
            // новая машина въезжает, если у края дороги свободно
            this.spawn[lane] -= dt;
            const edge = lane ? 0.97 : 0;
            const near = list.length && Math.abs(list[list.length - 1].t - edge) < 0.05;
            if (this.spawn[lane] <= 0 && !near && list.length < 16) {
                const v = 0.035 + r() * 0.03,
                    q = r();
                const type = q < 0.7 ? 'car' : q < 0.85 ? 'suv' : q < 0.95 ? 'truck' : 'moto';
                this.cars.push({
                    lane,
                    t: edge,
                    v: (type === 'truck' ? v * 0.75 : v) * (this.packV[lane] || 1),
                    s: v,
                    brake: false,
                    type,
                    lk: type === 'truck' ? 2.5 : type === 'suv' ? 1.1 : 1,
                    wk: type === 'truck' ? 1.15 : type === 'moto' ? 0.3 : 1,
                    hk: type === 'truck' ? 1.7 : type === 'suv' ? 1.25 : 1,
                    led: r() < 0.3,
                    xenon: r() < 0.4,
                    blink: r() < 0.06 ? (r() < 0.5 ? -1 : 1) : 0
                });
                // колоннами: 3–5 машин подряд, потом разрыв
                this.pack[lane] = (this.pack[lane] || 0) - 1;
                if (this.pack[lane] > 0) this.spawn[lane] = 0.7 + r() * 0.9;
                else {
                    this.pack[lane] = 2 + ((r() * 3) | 0);
                    this.packV[lane] = 0.85 + r() * 0.3;
                    this.spawn[lane] = 2 + r() * 3.5;
                }
            }
        }
        this.cars = this.cars.filter(c => c.t >= -0.02 && c.t <= 0.98);
    }
    // точка машины на дороге: центр полосы, ширина дороги и скорость хода по экрану в этом месте
    at(t, lane) {
        t = Math.max(0, Math.min(0.999, t));
        const [x, y, rw] = this.P(t),
            [nx, ny, gx, gy] = GV.roadN(this.P, t),
            o = rw * (lane ? -0.2 : 0.2);
        // fore — во сколько раз отрезок вдоль дороги короче на экране, чем такой же поперёк
        return { x: x + nx * o, y: y + ny * o, rw, nx, ny, fore: Math.hypot(gx, gy * 0.3) };
    }
    // тёмный корпус по дороге: зад и перед — две точки полосы, поэтому на изгибах машина сама встаёт боком
    body(c, car, A, B, k, a) {
        const cap = this.cv.height / 1080,
            hw = Math.min(A.rw * 0.12, 35 * cap) * car.wk,
            hwf = Math.min(B.rw * 0.12, 35 * cap) * car.wk,
            h = Math.min(A.rw * 0.06, 22 * cap) * car.hk,
            hf = Math.min(B.rw * 0.06, 22 * cap) * car.hk;
        // четыре угла на асфальте и над ним
        const g = [
            [A.x - A.nx * hw, A.y - A.ny * hw],
            [A.x + A.nx * hw, A.y + A.ny * hw],
            [B.x + B.nx * hwf, B.y + B.ny * hwf],
            [B.x - B.nx * hwf, B.y - B.ny * hwf]
        ];
        const up = g.map(([px, py], i) => [px, py - (i < 2 ? h : hf)]);
        const poly = (pts, fill) => {
            c.fillStyle = fill;
            c.beginPath();
            pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
            c.closePath();
            c.fill();
        };
        c.globalAlpha = a;
        // тень под машиной
        const mx = (A.x + B.x) / 2,
            my = (A.y + B.y) / 2;
        poly(g.map(([px, py]) => [mx + (px - mx) * 1.15, my + (py - my) * 1.15]), 'rgba(0,0,0,.5)');
        poly([g[0], up[0], up[3], g[3]], '#08070c');
        poly([g[1], up[1], up[2], g[2]], '#08070c');
        poly(up, '#14111b');
        poly([g[0], g[1], up[1], up[0]], '#0b0910');
        // задний торец подсвечен фарами машины позади
        if (car.litBehind) poly([g[0], g[1], up[1], up[0]], 'rgba(255,220,170,.06)');
        if (k > 1 && car.type !== 'truck') {
            // кабина ближе к заду (у встречной — к заду, то есть дальше от зрителя)
            const q0 = car.lane ? 0.3 : 0.15,
                q1 = car.lane ? 0.85 : 0.7;
            const L = (p0, p1, q) => [p0[0] + (p1[0] - p0[0]) * q, p0[1] + (p1[1] - p0[1]) * q];
            const mid = (p, q) => [(p[0] + q[0]) / 2 + (p[0] - q[0]) * 0.375, (p[1] + q[1]) / 2 + (p[1] - q[1]) * 0.375];
            const n0 = L(up[0], up[3], q0),
                n1 = L(up[1], up[2], q0),
                f1 = L(up[1], up[2], q1),
                f0 = L(up[0], up[3], q1);
            const ch = h * 0.75;
            const t0 = mid(n0, n1),
                t1 = mid(n1, n0),
                t2 = mid(f1, f0),
                t3 = mid(f0, f1);
            [t0, t1, t2, t3].forEach(p => (p[1] -= ch));
            // боковые стёкла: машина в профиль — не ящик
            poly([n0, t0, t3, f0], '#08070c');
            poly([n1, t1, t2, f1], '#08070c');
            poly([n0, t0, t3, f0], 'rgba(120,110,170,.25)');
            poly([n1, t1, t2, f1], 'rgba(120,110,170,.25)');
            poly([n0, n1, t1, t0], '#0b0910');
            const gg = c.createLinearGradient(n0[0], n0[1], n1[0], n1[1]);
            gg.addColorStop(0, 'rgba(120,110,170,.12)');
            gg.addColorStop(0.5, 'rgba(120,110,170,.3)');
            gg.addColorStop(1, 'rgba(120,110,170,.12)');
            poly([n0, n1, t1, t0], gg);
            poly([t0, t1, t2, t3], '#1c1726');
            c.strokeStyle = 'rgba(200,160,235,.38)';
            c.lineWidth = 1;
            c.beginPath();
            c.moveTo(t3[0], t3[1]);
            c.lineTo(t0[0], t0[1]);
            c.lineTo(t1[0], t1[1]);
            c.lineTo(t2[0], t2[1]);
            c.stroke();
        }
        // кромка корпуса ловит свет неба
        c.strokeStyle = 'rgba(200,160,235,.38)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(up[0][0], up[0][1]);
        c.lineTo(up[1][0], up[1][1]);
        c.stroke();
        c.globalAlpha = 1;
        return { hw, h };
    }
    draw() {
        const c = this.ctx,
            P = this.P;
        if (!c || !P) return;
        c.globalCompositeOperation = 'source-over';
        c.drawImage(this.bg, 0, 0);
        // геометрия машин: длина на экране ≈ половина ширины дороги
        const items = this.cars
            .map(car => {
                const A = this.at(car.t, car.lane);
                const e = 0.004,
                    A2 = this.at(car.t + e, car.lane);
                const pxPerT = Math.hypot(A2.x - A.x, A2.y - A.y) / e || 1;
                // вглубь кадра длина сжимается перспективой, вбок — нет: на прямой машина короткая, на изгибе видна боком
                const fore = A.fore;
                const len = Math.min(A.rw * 0.42, 110 * (this.cv.height / 1080)) * car.lk * fore;
                const B = this.at(car.t + len / pxPerT, car.lane);
                const w = Math.min(A.rw * 0.24, 70 * (this.cv.height / 1080)) * car.wk * Math.max(0.35, Math.hypot(A.nx, A.ny));
                return { car, A, B, w, pxPerT, fore, len };
            })
            .sort((a, b) => b.car.t - a.car.t);
        // A. корпуса — от дальних к ближним
        items.forEach(it => {
            const { car, A, B, w } = it;
            if (w < 7 || car.type === 'moto' || car.t < 0.04) return;
            const a = Math.min(1, (w - 7) / 4) * (car.t > 0.6 ? Math.max(0.3, 1 - (car.t - 0.6) * 1.8) : 1);
            it.dim = this.body(c, car, A, B, w > 16 ? 2 : 1, a);
        });
        c.globalCompositeOperation = 'lighter';
        // B. свет фар на асфальте: у встречных — к зрителю, у попутных — вперёд от машины
        items.forEach(({ car, A, B, w, pxPerT, fore, len: bl }) => {
            if (w < 10 || car.t < 0.04) return;
            const cl = (bl * 2) / pxPerT;
            const from = car.lane ? A : B,
                to = this.at(car.lane ? car.t - cl : car.t + bl / pxPerT + cl, car.lane);
            const g = c.createLinearGradient(from.x, from.y, to.x, to.y);
            g.addColorStop(0, 'rgba(255,225,170,.12)');
            g.addColorStop(0.5, 'rgba(255,225,170,.045)');
            g.addColorStop(1, 'rgba(255,225,170,0)');
            c.fillStyle = g;
            c.beginPath();
            const fw = Math.min(from.rw * 0.1, 30 * (this.cv.height / 1080)),
                tw = Math.min(to.rw * 0.18, 50 * (this.cv.height / 1080));
            c.moveTo(from.x - from.nx * fw, from.y - from.ny * fw);
            c.lineTo(from.x + from.nx * fw, from.y + from.ny * fw);
            c.lineTo(to.x + to.nx * tw, to.y + to.ny * tw);
            c.lineTo(to.x - to.nx * tw, to.y - to.ny * tw);
            c.closePath();
            c.fill();
        });
        // C. огни
        const S = this.sprites;
        const cap = this.cv.height / 1080;
        items.forEach(({ car, A, w }) => {
            if (car.t < 0.02) return;
            const hw = Math.min(A.rw * 0.12, 35 * cap) * car.wk,
                h = Math.min(A.rw * 0.06, 22 * cap) * car.hk,
                fade = car.t > 0.7 ? Math.max(0.35, 1 - (car.t - 0.7) * 2) : 1;
            const spr = car.lane ? (car.xenon ? S.xenon : S.white) : car.brake ? S.brake : S.red;
            const sz = Math.max(2, Math.min(A.rw * 0.03, 11 * cap) * (car.lane ? 1.3 : 1)) * (car.brake && !car.lane ? 1.6 : 1) * 2.2;
            const ly = w >= 7 ? A.y - h * 0.4 : A.y;
            c.globalAlpha = Math.min(1, 0.7 + A.rw / 120) * fade;
            if (car.type === 'moto') c.drawImage(spr, A.x - sz / 2, ly - sz / 2, sz, sz);
            else {
                const sep = w >= 7 ? hw * 0.78 : A.rw * 0.07,
                    sx = A.nx * sep,
                    sy = A.ny * sep;
                c.drawImage(spr, A.x - sx - sz / 2, ly - sy - sz / 2, sz, sz);
                c.drawImage(spr, A.x + sx - sz / 2, ly + sy - sz / 2, sz, sz);
                // светодиодная полоса через всю корму
                if (!car.lane && car.led && w >= 16) {
                    c.fillStyle = car.brake ? 'rgba(255,70,60,.9)' : 'rgba(255,40,40,.6)';
                    c.strokeStyle = c.fillStyle;
                    c.lineWidth = 1;
                    c.beginPath();
                    c.moveTo(A.x - sx, ly - sy);
                    c.lineTo(A.x + sx, ly + sy);
                    c.stroke();
                }
                // третий стоп-сигнал
                if (!car.lane && car.brake && w >= 16) c.drawImage(S.brake, A.x - sz * 0.2, A.y - h * 1.6 - sz * 0.12, sz * 0.4, sz * 0.24);
                // габариты фуры
                if (car.type === 'truck' && w >= 10)
                    for (let k = -1; k <= 1; k += 0.5) c.drawImage(S.amber, A.x + k * hw * A.nx - sz * 0.25, A.y + k * hw * A.ny - h * 0.98 - sz * 0.25, sz * 0.5, sz * 0.5);
                // мокрый асфальт: отражение огней
                if (w >= 10) {
                    c.globalAlpha *= 0.1;
                    c.drawImage(spr, A.x - sx - sz * 0.25, A.y - sy, sz * 0.5, Math.min(A.rw * 0.07, 25 * cap));
                    c.drawImage(spr, A.x + sx - sz * 0.25, A.y + sy, sz * 0.5, Math.min(A.rw * 0.07, 25 * cap));
                }
                // встречные близко — ореол
                if (car.lane && w > 30) {
                    c.globalAlpha = 0.08 * fade;
                    c.drawImage(spr, A.x - sz * 1.5, ly - sz * 0.8, sz * 3, sz * 1.6);
                }
            }
            // поворотник изредка
            if (car.blink && Math.floor(this.t * 3) % 2 && w >= 7) {
                c.globalAlpha = 0.9;
                c.drawImage(S.amber, A.x + car.blink * hw * A.nx - sz * 0.3, ly + car.blink * hw * A.ny - sz * 0.3, sz * 0.6, sz * 0.6);
            }
        });
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
    }
    frame(now) {
        if (!this.cv) return;
        this.raf = requestAnimationFrame(this.frame);
        if (document.hidden || now - this.last < 1000 / 30 - 2) return;
        const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
        this.last = now;
        const sp = Settings.get().theme.liveSpeed;
        if (sp === 0) return;
        this.step(dt * (sp || 1));
        this.draw();
    }
    stop() {
        cancelAnimationFrame(this.raf);
        removeEventListener('resize', this.resize);
        this.cv = null;
    }
}

// погода и время суток
// слой поверх фона; время суток меняет оттенок и цвет капель. стоит на скрытой вкладке и при reduced-motion
const FX_EFFECTS = {
    none: { name: 'Без эффекта', icon: 'x' },
    rain: { name: 'Дождь', icon: 'cloud' },
    lightning: { name: 'Молнии', icon: 'bolt' },
    storm: { name: 'Гроза с дождём', icon: 'storm' },
    snow: { name: 'Снег', icon: 'snow' },
    petals: { name: 'Лепестки', icon: 'spark' },
    fireflies: { name: 'Светлячки', icon: 'star' },
    newyear: { name: 'Новый год', icon: 'snow' },
    autumn: { name: 'Осень', icon: 'sun' }
};
const TOD = {
    names: { auto: 'По часам', morning: 'Утро', day: 'День', evening: 'Вечер', night: 'Ночь', off: 'Без оттенка' },
    icons: { auto: 'clock', morning: 'sun', day: 'sun', evening: 'moon', night: 'moon', off: 'x' },
    now() {
        const h = new Date().getHours();
        return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'day' : h >= 17 && h < 22 ? 'evening' : 'night';
    },
    resolve(mode) {
        return mode === 'auto' ? this.now() : mode;
    },
    tint: {
        morning: 'linear-gradient(180deg, rgba(255,170,120,.20), rgba(255,130,170,.08) 55%, rgba(0,0,0,0))',
        day: 'linear-gradient(180deg, rgba(150,200,255,.10), rgba(0,0,0,0) 60%)',
        evening: 'linear-gradient(180deg, rgba(110,40,150,.26), rgba(255,110,60,.16) 65%, rgba(40,10,40,.22))',
        night: 'linear-gradient(180deg, rgba(1,2,10,.55), rgba(2,4,16,.38))',
        off: 'none'
    },
    drop: {
        morning: '255,226,214',
        day: '214,226,240',
        evening: '255,198,190',
        night: '168,190,255',
        off: '214,226,240'
    },
    flash: { morning: 0.18, day: 0.12, evening: 0.28, night: 0.42, off: 0.25 }
};

const Fx = {
    cv: null,
    c: null,
    raf: 0,
    parts: [],
    bolts: [],
    nextBolt: 0,
    last: 0,
    cfg: null,
    reduced() {
        try {
            return matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch {
            return false;
        }
    },
    updateTod() {
        const s = Settings.get();
        this.tod = TOD.resolve(s.theme.fx.tod);
        if (Theme.tod) Theme.tod.style.backgroundImage = s.theme.enabled ? TOD.tint[this.tod] : 'none';
    },
    sync() {
        const s = Settings.get(),
            cfg = s.theme.fx;
        // погода и частицы на сайте логов не нужны — там важна скорость таблицы
        const on = s.theme.enabled && cfg.effect !== 'none' && !this.reduced() && location.hostname !== 'logs.blackrussia.online';
        this.cfg = cfg;
        this.tod = TOD.resolve(cfg.tod);
        if (Theme.tod) Theme.tod.style.backgroundImage = s.theme.enabled ? TOD.tint[this.tod] : 'none';
        if (!on) {
            this.stop();
            return;
        }
        if (!this.cv) {
            this.cv = document.createElement('canvas');
            this.cv.id = 'vd-fx';
            this.cv.setAttribute('aria-hidden', 'true');
            (Theme.wall && Theme.wall.parentNode ? Theme.wall.parentNode : document.body).insertBefore(
                this.cv,
                Theme.wall ? Theme.wall.nextSibling : null
            );
            this.c = this.cv.getContext('2d');
            addEventListener('resize', (this._rs = U.debounce(() => this.resize(), 150)));
            document.addEventListener(
                'visibilitychange',
                (this._vis = () => {
                    if (!document.hidden && this.cv) this.loop();
                })
            );
        }
        this.resize();
        this.seed(cfg.effect);
        this.cv.style.opacity = '1';
        if (!this.raf) this.loop();
    },
    stop() {
        if (!this.cv) return;
        const cv = this.cv;
        cv.style.opacity = '0';
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        removeEventListener('resize', this._rs);
        document.removeEventListener('visibilitychange', this._vis);
        this.cv = this.c = null;
        setTimeout(() => cv.remove(), 700);
        if (Theme.wall) Theme.wall.style.filter = '';
    },
    // в экономном режиме холст вдвое меньше, рисуем в тех же координатах через масштаб
    resize() {
        if (!this.cv) return;
        this.k = Perf.light() ? 0.5 : 1;
        this.w = innerWidth;
        this.h = innerHeight;
        this.cv.width = Math.round(this.w * this.k);
        this.cv.height = Math.round(this.h * this.k);
    },
    seed(effect) {
        const k = this.cfg.intensity,
            P = [];
        const n =
            { rain: 260, storm: 420, snow: 160, petals: 70, fireflies: 46, newyear: 150, autumn: 42 }[effect] || 0;
        for (let i = 0; i < Math.round(n * (0.3 + k)); i++) P.push(this.spawn(effect, true));
        this.parts = P;
        this.effect = effect;
        this.bolts = [];
        this.nextBolt = performance.now() + 700 + Math.random() * 1500;
        if (effect === 'fireflies' && !this.glowSprite) {
            const g = document.createElement('canvas');
            g.width = g.height = 32;
            const gc = g.getContext('2d'),
                rg = gc.createRadialGradient(16, 16, 0, 16, 16, 16);
            rg.addColorStop(0, 'rgba(255,250,200,1)');
            rg.addColorStop(0.25, 'rgba(255,230,120,.7)');
            rg.addColorStop(1, 'rgba(255,200,80,0)');
            gc.fillStyle = rg;
            gc.fillRect(0, 0, 32, 32);
            this.glowSprite = g;
        }
    },
    spawn(effect, anywhere) {
        const w = this.w,
            h = this.h,
            r = Math.random;
        const y = anywhere ? r() * h : -20 - r() * 60;
        switch (effect) {
            case 'rain':
            case 'storm':
                return {
                    x: r() * (w + 200),
                    y,
                    len: 12 + r() * 20,
                    v: (effect === 'storm' ? 1300 : 950) + r() * 450,
                    a: 0.18 + r() * 0.35
                };
            case 'newyear':
            case 'snow':
                return { x: r() * w, y, r: 0.8 + r() * 2.6, v: 25 + r() * 55, ph: r() * 6.28, a: 0.5 + r() * 0.5 };
            case 'petals':
                return {
                    x: r() * w,
                    y,
                    s: 3 + r() * 4,
                    v: 35 + r() * 55,
                    vx: 20 + r() * 50,
                    rot: r() * 6.28,
                    vr: (r() - 0.5) * 3,
                    ph: r() * 6.28,
                    col: ['255,143,184', '255,179,207', '255,209,225', '255,111,163'][(r() * 4) | 0]
                };
            case 'autumn':
                return {
                    x: r() * w,
                    y,
                    s: 7 + r() * 8,
                    v: 30 + r() * 45,
                    vx: -15 + r() * 40,
                    rot: r() * 6.28,
                    vr: (r() - 0.5) * 2.4,
                    ph: r() * 6.28,
                    col: ['214,92,30', '232,140,40', '186,52,32', '240,182,60', '150,82,40'][(r() * 5) | 0]
                };
            case 'fireflies':
                return {
                    x: r() * w,
                    y: h * (0.3 + r() * 0.7),
                    vx: (r() - 0.5) * 20,
                    vy: (r() - 0.5) * 14,
                    ph: r() * 6.28,
                    s: 6 + r() * 10
                };
        }
        return {};
    },
    drawSnow(dt) {
        const c = this.c;
        c.fillStyle = '#fff';
        for (const p of this.parts) {
            p.y += p.v * dt;
            p.ph += dt;
            p.x += Math.sin(p.ph) * 18 * dt;
            if (p.y > this.h + 10) Object.assign(p, this.spawn(this.effect, false));
            c.globalAlpha = p.a;
            c.beginPath();
            c.arc(p.x, p.y, p.r, 0, 6.29);
            c.fill();
        }
        c.globalAlpha = 1;
    },
    // лист: две дуги и прожилка, поворачивается и «переворачивается» по ph
    drawLeaf(p) {
        const c = this.c,
            s = p.s;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.scale(1, Math.abs(Math.sin(p.ph)) * 0.7 + 0.3);
        c.fillStyle = `rgba(${p.col},.9)`;
        c.beginPath();
        c.moveTo(-s, 0);
        c.quadraticCurveTo(-s * 0.2, -s * 0.75, s, 0);
        c.quadraticCurveTo(-s * 0.2, s * 0.75, -s, 0);
        c.fill();
        c.strokeStyle = 'rgba(70,30,10,.45)';
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(-s * 1.25, 0);
        c.lineTo(s * 0.85, 0);
        c.stroke();
        c.restore();
    },
    // гирлянда провисает между точками крепления, лампочки мигают волной
    drawGarland(now) {
        const c = this.c,
            w = this.w,
            t = now / 1000;
        if (!this._bulb) {
            this._bulb = ['255,70,70', '255,200,60', '80,220,120', '90,160,255', '255,120,220'].map(col => {
                const g = document.createElement('canvas');
                g.width = g.height = 48;
                const gc = g.getContext('2d'),
                    rg = gc.createRadialGradient(24, 24, 0, 24, 24, 24);
                rg.addColorStop(0, 'rgba(255,255,255,1)');
                rg.addColorStop(0.18, `rgba(${col},1)`);
                rg.addColorStop(0.45, `rgba(${col},.35)`);
                rg.addColorStop(1, `rgba(${col},0)`);
                gc.fillStyle = rg;
                gc.fillRect(0, 0, 48, 48);
                return g;
            });
        }
        const span = Math.max(260, w / 4),
            sag = 26,
            step = 34;
        c.strokeStyle = 'rgba(20,24,20,.85)';
        c.lineWidth = 1.6;
        c.beginPath();
        for (let x0 = 0; x0 < w; x0 += span) {
            for (let x = 0; x <= span; x += 8) {
                const y = 6 + sag * Math.sin((Math.PI * x) / span);
                if (x === 0) c.moveTo(x0 + x, y);
                else c.lineTo(x0 + x, y);
            }
        }
        c.stroke();
        let i = 0;
        for (let x0 = 0; x0 < w; x0 += span)
            for (let x = step / 2; x < span; x += step, i++) {
                const y = 6 + sag * Math.sin((Math.PI * x) / span) + 5;
                const on = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 - i * 0.55));
                c.globalAlpha = on;
                c.drawImage(this._bulb[i % this._bulb.length], x0 + x - 14, y - 14, 28, 28);
            }
        c.globalAlpha = 1;
    },
    // молния: ломаный канал вниз с ветками до 4 уровней, рендер один раз, потом мигает
    clouds() {
        if (this._clouds && this._clouds.w === this.w) return this._clouds.cv;
        const cw = Math.ceil(this.w / 4),
            ch = Math.ceil(this.h / 4),
            cv = document.createElement('canvas');
        cv.width = cw;
        cv.height = ch;
        const n = noise2((Math.random() * 1e5) | 0),
            cc = cv.getContext('2d'),
            img = cc.createImageData(cw, ch),
            d = img.data;
        for (let y = 0; y < ch; y++)
            for (let x = 0; x < cw; x++) {
                const v = Math.max(0, n((x / cw) * 3.5, (y / ch) * 5, 5) * 1.6 + 0.3) * Math.max(0, 1 - (y / ch) * 1.1),
                    i = (y * cw + x) * 4;
                d[i] = 150;
                d[i + 1] = 165;
                d[i + 2] = 255;
                d[i + 3] = Math.min(255, v * 255);
            }
        cc.putImageData(img, 0, 0);
        this._clouds = { w: this.w, cv };
        return cv;
    },
    channel(x0, y0, maxY) {
        const segs = [];
        const grow = (x, y, ang, len, wd, al, depth) => {
            let run = 0;
            while (run < len && y < maxY && x > -60 && x < this.w + 60) {
                const step = 5 + Math.random() * 11;
                ang += (Math.random() - 0.5) * 1.1;
                ang += (Math.PI / 2 - ang) * (depth ? 0.08 : 0.16);
                const nx = x + Math.cos(ang) * step,
                    ny = y + Math.sin(ang) * step,
                    k = run / len;
                segs.push({
                    x1: x,
                    y1: y,
                    x2: nx,
                    y2: ny,
                    w: Math.max(0.35, wd * (1 - k * 0.65)),
                    a: al * (1 - k * 0.45)
                });
                if (depth < 4 && Math.random() < [0.075, 0.06, 0.045, 0.03][depth]) {
                    const side = Math.random() < 0.5 ? -1 : 1;
                    grow(
                        nx,
                        ny,
                        ang + side * (0.35 + Math.random() * 0.8),
                        (len - run) * (0.2 + Math.random() * 0.45),
                        wd * 0.48,
                        al * 0.62,
                        depth + 1
                    );
                }
                x = nx;
                y = ny;
                run += step;
            }
        };
        grow(x0, y0, Math.PI / 2 + (Math.random() - 0.5) * 0.7, (maxY - y0) * 1.5, 3.4, 1, 0);
        return segs;
    },
    renderChannel(segs) {
        const W2 = this.w,
            H2 = this.h;
        const cv = document.createElement('canvas');
        cv.width = W2;
        cv.height = H2;
        const o = cv.getContext('2d');
        // blur на весь слой сразу: фильтр на каждом отрезке стоил бы секунды
        const layer = (scale, col, k) => {
            const t = document.createElement('canvas');
            t.width = Math.ceil(W2 * k);
            t.height = Math.ceil(H2 * k);
            const tc = t.getContext('2d');
            tc.lineCap = 'round';
            tc.lineJoin = 'round';
            tc.scale(k, k);
            for (const sg of segs) {
                tc.strokeStyle = col(sg.a);
                tc.lineWidth = sg.w * scale;
                tc.beginPath();
                tc.moveTo(sg.x1, sg.y1);
                tc.lineTo(sg.x2, sg.y2);
                tc.stroke();
            }
            return t;
        };
        const blit = (t, blur) => {
            o.filter = blur ? `blur(${blur}px)` : 'none';
            o.drawImage(t, 0, 0, W2, H2);
            o.filter = 'none';
        };
        blit(
            layer(12, a => `rgba(80,100,255,${a * 0.1})`, 0.25),
            22
        );
        blit(
            layer(5, a => `rgba(140,165,255,${a * 0.32})`, 0.5),
            7
        );
        blit(
            layer(2, a => `rgba(205,215,255,${a * 0.85})`, 1),
            1.6
        );
        blit(
            layer(0.75, a => `rgba(255,255,255,${a})`, 1),
            0
        );
        return cv;
    },
    // застывшая молния для превью темы (сама гроза живая и на превью не видна)
    stillBolt(w, h, seed) {
        const key = `${w}x${h}#${seed}`;
        this._still = this._still || {};
        if (this._still[key]) return this._still[key];
        const random = Math.random;
        Math.random = rng(seed);
        try {
            const size = { w, h };
            const x0 = w * (0.3 + Math.random() * 0.4);
            const segs = this.channel.call(size, x0, -5, h * 0.95);
            return (this._still[key] = this.renderChannel.call(size, segs).toDataURL());
        } finally {
            Math.random = random;
        }
    },
    // подсветка туч вокруг точки удара
    cloudGlow(x, y, rad) {
        const w2 = Math.ceil(this.w / 2),
            h2 = Math.ceil(this.h / 2),
            cv = document.createElement('canvas');
        cv.width = w2;
        cv.height = h2;
        const g = cv.getContext('2d');
        g.drawImage(this.clouds(), 0, 0, w2, h2);
        g.globalCompositeOperation = 'destination-in';
        const rg = g.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, rad / 2);
        rg.addColorStop(0, 'rgba(0,0,0,1)');
        rg.addColorStop(0.5, 'rgba(0,0,0,.45)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(0, 0, w2, h2);
        return cv;
    },
    // повторные разряды: [начало, длительность, яркость]
    flickerSeq() {
        const seq = [];
        let t = 0;
        const strokes = 2 + ((Math.random() * 4) | 0);
        for (let i = 0; i < strokes; i++) {
            const on = 0.04 + Math.random() * 0.06;
            seq.push([t, on, i === 0 ? 1 : 0.55 + Math.random() * 0.45]);
            t += on + 0.03 + Math.random() * 0.09;
        }
        return { seq, end: t + 0.55 };
    },
    level(b) {
        let v = 0;
        for (const [st, d, k] of b.seq) {
            if (b.t >= st && b.t < st + d) return k;
            if (b.t >= st + d) v = k * 0.16 * Math.exp(-(b.t - st - d) * 5); // послесвечение
        }
        return v;
    },
    bolt(sheet) {
        const w = this.w,
            h = this.h;
        const x0 = w * (0.08 + Math.random() * 0.84),
            y0 = -10 + Math.random() * h * 0.08;
        const toGround = Math.random() < 0.65;
        const { seq, end } = this.flickerSeq();
        const b = { t: 0, seq, end, x0, y0 };
        if (!sheet)
            b.cv = this.renderChannel(this.channel(x0, y0, toGround ? h + 20 : h * (0.45 + Math.random() * 0.3)));
        b.glow = this.cloudGlow(x0, y0 + h * 0.08, (sheet ? 0.7 : 0.5) * w);
        this.bolts.push(b);
    },
    drawBolts(dt) {
        const c = this.c;
        let peak = 0;
        this.bolts = this.bolts.filter(b => (b.t += dt) < b.end);
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (const b of this.bolts) {
            const L = this.level(b);
            peak = Math.max(peak, L);
            if (L <= 0.002) continue;
            c.globalAlpha = Math.min(1, L * 0.9);
            c.drawImage(b.glow, 0, 0, this.w, this.h);
            if (b.cv) {
                c.globalAlpha = Math.min(1, L * 1.1);
                c.drawImage(b.cv, 0, 0);
            }
        }
        c.restore();
        if (peak > 0.01) {
            c.fillStyle = `rgba(150,160,220,${peak * TOD.flash[this.tod] * 0.35})`;
            c.fillRect(0, 0, this.w, this.h);
        }
        // brightness на фоне перерисовывает всю страницу, в экономном режиме не трогаем
        if (Theme.wall && this.k === 1) Theme.wall.style.filter = peak > 0.01 ? `brightness(${1 + peak * 0.45})` : '';
    },
    stormTick(now) {
        if (now <= this.nextBolt) return;
        const sheet = Math.random() < 0.25;
        this.bolt(sheet);
        if (!sheet && Math.random() < 0.3) setTimeout(() => this.cv && this.bolt(), 120 + Math.random() * 380);
        this.nextBolt = now + (2200 + Math.random() * 6500) * (1.45 - this.cfg.intensity);
    },
    loop() {
        cancelAnimationFrame(this.raf);
        const step = now => {
            if (!this.cv) return;
            if (document.hidden) {
                this.raf = 0;
                return;
            }
            this.raf = requestAnimationFrame(step);
            // экономный: 30 fps
            if (this.k < 1 && this.last && now - this.last < 31) return;
            const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
            this.last = now;
            this.frame(dt, now);
        };
        this.last = 0;
        this.raf = requestAnimationFrame(step);
    },
    frame(dt, now) {
        const c = this.c,
            w = this.w,
            h = this.h,
            e = this.effect,
            tod = this.tod;
        c.setTransform(this.k, 0, 0, this.k, 0, 0);
        c.clearRect(0, 0, w, h);
        if (e === 'rain' || e === 'storm') {
            const col = TOD.drop[tod],
                slant = e === 'storm' ? 0.28 : 0.16;
            c.lineWidth = 1;
            c.lineCap = 'round';
            for (const p of this.parts) {
                p.y += p.v * dt;
                p.x -= p.v * slant * dt;
                if (p.y > h + 30 || p.x < -40) Object.assign(p, this.spawn(e, false));
                c.strokeStyle = `rgba(${col},${p.a})`;
                c.beginPath();
                c.moveTo(p.x, p.y);
                c.lineTo(p.x + p.len * slant, p.y - p.len);
                c.stroke();
            }
            if (e === 'storm' && this.cfg.lightning) {
                this.stormTick(now);
                this.drawBolts(dt);
            }
        } else if (e === 'lightning') {
            this.stormTick(now);
            this.drawBolts(dt);
        } else if (e === 'newyear') {
            this.drawSnow(dt);
            this.drawGarland(now);
        } else if (e === 'autumn') {
            for (const p of this.parts) {
                p.ph += dt * 1.3;
                p.y += p.v * dt;
                p.x += (p.vx + Math.sin(p.ph) * 40) * dt;
                p.rot += p.vr * dt;
                if (p.y > h + 30 || p.x > w + 40 || p.x < -40) Object.assign(p, this.spawn(e, false));
                this.drawLeaf(p);
            }
        } else if (e === 'snow') {
            c.fillStyle = '#fff';
            for (const p of this.parts) {
                p.y += p.v * dt;
                p.ph += dt;
                p.x += Math.sin(p.ph) * 18 * dt;
                if (p.y > h + 10) Object.assign(p, this.spawn(e, false));
                c.globalAlpha = p.a;
                c.beginPath();
                c.arc(p.x, p.y, p.r, 0, 6.29);
                c.fill();
            }
            c.globalAlpha = 1;
        } else if (e === 'petals') {
            for (const p of this.parts) {
                p.ph += dt * 1.6;
                p.y += p.v * dt;
                p.x += (p.vx + Math.sin(p.ph) * 30) * dt;
                p.rot += p.vr * dt;
                if (p.y > h + 20 || p.x > w + 30)
                    Object.assign(p, this.spawn(e, false), { x: Math.random() * w * 0.8 - w * 0.1 });
                c.save();
                c.translate(p.x, p.y);
                c.rotate(p.rot);
                c.scale(1, Math.abs(Math.sin(p.ph)) * 0.6 + 0.4);
                c.fillStyle = `rgba(${p.col},.85)`;
                c.beginPath();
                c.ellipse(0, 0, p.s, p.s * 0.6, 0, 0, 6.29);
                c.fill();
                c.restore();
            }
        } else if (e === 'fireflies') {
            for (const p of this.parts) {
                p.ph += dt * (1 + p.s * 0.05);
                p.vx += (Math.random() - 0.5) * 30 * dt;
                p.vy += (Math.random() - 0.5) * 30 * dt;
                p.vx = Math.max(-25, Math.min(25, p.vx));
                p.vy = Math.max(-18, Math.min(18, p.vy));
                p.x = (p.x + p.vx * dt + w) % w;
                p.y = Math.max(h * 0.2, Math.min(h, p.y + p.vy * dt));
                c.globalAlpha = 0.25 + (Math.sin(p.ph) * 0.5 + 0.5) * 0.75;
                c.drawImage(this.glowSprite, p.x - p.s, p.y - p.s, p.s * 2, p.s * 2);
            }
            c.globalAlpha = 1;
        }
    }
};

// живое фото: своё фото + анимация поверх (лучи, искры, разряды, звёзды)
// координаты в пикселях исходной картинки, фон растягивается как background-size: cover
const SCENE_TINTS = {
    winter: 'rgba(110,160,255,.13)',
    autumn: 'rgba(255,140,40,.12)'
};

class LiveScene {
    constructor(layer, sc) {
        // проверяем и тут: в хранилище могла лечь сцена из старой сборки
        this.sc = sc = Scene.clean(sc || {});
        this.cv = document.createElement('canvas');
        this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        if (sc.tint && SCENE_TINTS[sc.tint]) {
            const tint = document.createElement('div');
            tint.style.cssText = `position:absolute;inset:0;background:${SCENE_TINTS[sc.tint]};mix-blend-mode:soft-light`;
            layer.appendChild(tint);
        }
        layer.appendChild(this.cv);
        this.c = this.cv.getContext('2d');
        this.sparks = [];
        this.arcs = [];
        this.pulses = (sc.beams || []).map(() => [Math.random(), Math.random() * 0.5 + 0.5]);
        this.stars = Array.from({ length: 70 }, () => [Math.random(), Math.random(), Math.random() * 6.28]);
        this.nextArc = 0;
        this.resize = U.debounce(() => this.fit(), 150);
        addEventListener('resize', this.resize);
        this.fit();
        this.frame = this.frame.bind(this);
        this.raf = requestAnimationFrame(this.frame);
    }
    fit() {
        if (!this.cv) return;
        this.k = Perf.light() ? 0.6 : 1;
        this.w = innerWidth;
        this.h = innerHeight;
        this.cv.width = Math.round(this.w * this.k);
        this.cv.height = Math.round(this.h * this.k);
        const { w: iw, h: ih } = this.sc;
        this.s = Math.max(this.w / iw, this.h / ih);
        this.ox = (this.w - iw * this.s) / 2;
        this.oy = (this.h - ih * this.s) / 2;
    }
    // точка картинки → экран
    p([x, y]) {
        return [this.ox + x * this.s, this.oy + y * this.s];
    }
    // точка на ломаной по доле длины u
    along(pts, u) {
        const seg = [];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
            const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            seg.push(d);
            total += d;
        }
        let left = u * total;
        for (let i = 0; i < seg.length; i++) {
            if (left <= seg[i] || i === seg.length - 1) {
                const k = seg[i] ? Math.min(1, left / seg[i]) : 0;
                const a = pts[i],
                    b = pts[i + 1];
                return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])];
            }
            left -= seg[i];
        }
        return [...pts[0], 0];
    }
    glow(x, y, r, rgb, a) {
        const c = this.c,
            g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.25, `rgba(${rgb},${a * 0.8})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // разряд: ломаная между двумя случайными точками зоны
    arc(zone) {
        const [x, y, w, h] = zone;
        const a = [x + Math.random() * w, y + Math.random() * h],
            b = [x + Math.random() * w, y + Math.random() * h];
        const pts = [a];
        const n = 8 + ((Math.random() * 8) | 0);
        for (let i = 1; i < n; i++) {
            const k = i / n;
            pts.push([
                a[0] + (b[0] - a[0]) * k + (Math.random() - 0.5) * 34,
                a[1] + (b[1] - a[1]) * k + (Math.random() - 0.5) * 34
            ]);
        }
        pts.push(b);
        return { pts, life: 0.12 + Math.random() * 0.18, t: 0 };
    }
    frame(now) {
        if (!this.cv) return;
        this.raf = requestAnimationFrame(this.frame);
        if (document.hidden) return;
        if (this.k < 1 && this.last && now - this.last < 31) return;
        const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
        this.last = now;
        const t = now / 1000,
            c = this.c,
            sc = this.sc,
            s = this.s;
        c.setTransform(this.k, 0, 0, this.k, 0, 0);
        c.clearRect(0, 0, this.w, this.h);
        c.globalCompositeOperation = 'lighter';

        // звёзды мерцают
        for (const st of this.stars) {
            const a = Math.max(0, Math.sin(t * 1.7 + st[2])) ** 6 * 0.8;
            if (a < 0.03) continue;
            const x = st[0] * this.w,
                y = st[1] * this.h;
            c.fillStyle = `rgba(200,220,255,${a})`;
            c.fillRect(x - 0.6, y - 4, 1.2, 8);
            c.fillRect(x - 4, y - 0.6, 8, 1.2);
        }

        // лучи: свечение пульсирует, по лучу бегут импульсы, вдоль летят искры
        (sc.beams || []).forEach((bm, i) => {
            const rgb = bm.color || '255,40,40';
            const pts = bm.pts.map(q => this.p(q));
            const pulse = 0.82 + 0.18 * Math.sin(t * 7 + i * 1.7) + (Math.random() - 0.5) * 0.06;
            const line = (wd, col) => {
                c.strokeStyle = col;
                c.lineWidth = wd;
                c.lineCap = 'round';
                c.beginPath();
                pts.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
                c.stroke();
            };
            const wd = (bm.width || 10) * s;
            line(wd * 2.6 * pulse, `rgba(${rgb},.07)`);
            line(wd * 1.1 * pulse, `rgba(${rgb},.18)`);
            line(wd * 0.32, `rgba(255,225,215,${0.35 * pulse})`);
            // импульсы от глаз наружу
            const ph = this.pulses[i];
            ph[0] = (ph[0] + dt * 0.55 * ph[1]) % 1;
            for (let k = 0; k < 3; k++) {
                const u = (ph[0] + k / 3) % 1;
                const [x, y, ang] = this.along(pts, u);
                const len = 90 * s;
                const g = c.createLinearGradient(x, y, x - Math.cos(ang) * len, y - Math.sin(ang) * len);
                g.addColorStop(0, `rgba(255,240,230,${0.75 * (1 - u * 0.6)})`);
                g.addColorStop(1, `rgba(${rgb},0)`);
                c.strokeStyle = g;
                c.lineWidth = wd * 0.55;
                c.beginPath();
                c.moveTo(x, y);
                c.lineTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len);
                c.stroke();
                this.glow(x, y, wd * 1.6, rgb, 0.5 * (1 - u * 0.5));
            }
            // искры
            const rate = (sc.sparks ?? 1) * 70 * dt;
            for (let n = 0; n < rate; n++) {
                const u = Math.random() ** 0.6;
                const [x, y, ang] = this.along(pts, u);
                const side = ang + (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2) + (Math.random() - 0.5) * 1.2;
                const sp = (40 + Math.random() * 160) * s;
                this.sparks.push({
                    x,
                    y,
                    vx: Math.cos(side) * sp + Math.cos(ang) * 60 * s,
                    vy: Math.sin(side) * sp + Math.sin(ang) * 60 * s,
                    life: 0.4 + Math.random() * 0.9,
                    t: 0,
                    rgb
                });
            }
            // сияние у глаз
            this.glow(...pts[0], (bm.eye || 26) * s * (1 + 0.25 * Math.sin(t * 9 + i)), rgb, 0.85);
        });

        // искры и угольки
        for (const sp of this.sparks) {
            sp.t += dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.vx *= 0.96;
            sp.vy = sp.vy * 0.96 + 12 * dt;
            const a = Math.max(0, 1 - sp.t / sp.life);
            c.strokeStyle = `rgba(${sp.rgb},${a})`;
            c.lineWidth = 1.4;
            c.beginPath();
            c.moveTo(sp.x, sp.y);
            c.lineTo(sp.x - sp.vx * 0.03, sp.y - sp.vy * 0.03);
            c.stroke();
            if (a > 0.6) {
                c.fillStyle = `rgba(255,235,220,${a})`;
                c.fillRect(sp.x - 0.8, sp.y - 0.8, 1.6, 1.6);
            }
        }
        this.sparks = this.sparks.filter(sp => sp.t < sp.life).slice(-500);

        // электрические разряды
        const zones = sc.arcs || [];
        if (zones.length && now > this.nextArc) {
            const z = zones[(Math.random() * zones.length) | 0];
            const [x, y] = this.p([z[0], z[1]]);
            this.arcs.push(this.arc([x, y, z[2] * s, z[3] * s]));
            this.nextArc = now + 120 + Math.random() * 900;
        }
        for (const a of this.arcs) {
            a.t += dt;
            const on = Math.random() < 0.8 ? 1 - a.t / a.life : 0.2;
            for (const [wd, col] of [
                [9, `rgba(80,140,255,${0.12 * on})`],
                [3.5, `rgba(140,190,255,${0.45 * on})`],
                [1.2, `rgba(235,245,255,${0.95 * on})`]
            ]) {
                c.strokeStyle = col;
                c.lineWidth = wd;
                c.beginPath();
                a.pts.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
                c.stroke();
            }
        }
        this.arcs = this.arcs.filter(a => a.t < a.life);
        c.globalCompositeOperation = 'source-over';
    }
    stop() {
        cancelAnimationFrame(this.raf);
        removeEventListener('resize', this.resize);
        this.cv = null;
    }
}

// файл живого фона: { type: 'verdict-scene', name, image: data-URL, w, h, beams, arcs, sparks, tint, fx }
const Scene = {
    valid(d) {
        return (
            d &&
            d.type === 'verdict-scene' &&
            /^data:image\//.test(d.image || '') &&
            d.w > 0 &&
            d.h > 0 &&
            (!d.beams || Array.isArray(d.beams))
        );
    },
    // только числа и известные поля: файл приходит от другого человека
    clean(d) {
        const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
        const num = v => (Number.isFinite(+v) ? +v : 0);
        const pt = q => [num(q && q[0]), num(q && q[1])];
        const rgb = v => (/^\d{1,3},\d{1,3},\d{1,3}$/.test(String(v)) ? String(v) : '255,40,40');
        return {
            name: String(d.name || 'Живой фон').slice(0, 60),
            w: num(d.w),
            h: num(d.h),
            beams: (d.beams || [])
                .filter(b => b && Array.isArray(b.pts))
                .slice(0, 8)
                .map(b => ({
                    pts: b.pts.filter(Array.isArray).slice(0, 12).map(pt),
                    color: rgb(b.color),
                    width: Math.min(60, Math.max(1, num(b.width) || 10)),
                    eye: Math.min(120, Math.max(1, num(b.eye) || 26))
                }))
                .filter(b => b.pts.length >= 2),
            arcs: (Array.isArray(d.arcs) ? d.arcs : [])
                .filter(Array.isArray)
                .slice(0, 8)
                .map(z => [0, 1, 2, 3].map(i => Math.max(0, num(z[i])))),
            sparks: Math.min(3, Math.max(0, d.sparks === undefined ? 1 : num(d.sparks))),
            tint: own(SCENE_TINTS, d.tint) ? d.tint : '',
            fx: own(FX_EFFECTS, d.fx) ? d.fx : ''
        };
    }
};

// стили
// UI в Shadow DOM, стили форума не мешают
const UI_CSS = `
.vd-norm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 12px; }
.vd-norm-grid label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--tx-2); }
.vd-rep-tabs button { padding: 0 14px; }
.vd-rep-btn { color: #2fbf71 !important; }
.vd-rep [hidden] { display: none !important; }
.scrim.vd-cr-s { place-items: center; padding: 12px; }
.vd-crop { width: min(1000px, 100%); height: min(680px, 94vh); }
.vd-crop .m-head b { font-size: 14px; }
.vd-cr-main { flex: 1; min-height: 0; display: flex; }
.vd-cr-left { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.vd-cr-stage { flex: 1; min-height: 0; position: relative; margin: 14px 14px 0; border-radius: 12px; background: rgba(0,0,0,.35); border: 1px solid var(--line); }
.vd-cr-box { position: absolute; touch-action: none; user-select: none; -webkit-user-select: none; cursor: crosshair; }
.vd-cr-box img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; -webkit-user-drag: none; }
.vd-cr-clip { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.vd-cr-dim, .vd-cr-fr { position: absolute; box-sizing: border-box; }
.vd-cr-dim { box-shadow: 0 0 0 9999px rgba(4,5,8,.64); }
.vd-cr-fr { border: 1.5px solid #fff; cursor: move; box-shadow: 0 0 0 1px rgba(0,0,0,.35); }
.vd-cr-fr .g { position: absolute; inset: 0; opacity: 0; transition: opacity .12s; pointer-events: none; background: linear-gradient(to right, transparent calc(33.33% - .5px), rgba(255,255,255,.55) 0 calc(33.33% + .5px), transparent 0 calc(66.66% - .5px), rgba(255,255,255,.55) 0 calc(66.66% + .5px), transparent 0), linear-gradient(to bottom, transparent calc(33.33% - .5px), rgba(255,255,255,.55) 0 calc(33.33% + .5px), transparent 0 calc(66.66% - .5px), rgba(255,255,255,.55) 0 calc(66.66% + .5px), transparent 0); }
.vd-cr-box.drag .g { opacity: 1; }
.vd-cr-fr i { position: absolute; width: 12px; height: 12px; box-sizing: border-box; background: var(--acc); border: 2px solid #fff; border-radius: 3px; transform: translate(-50%, -50%); }
.vd-cr-fr i { animation: vd-cr-p 1s ease-in-out 3; }
@keyframes vd-cr-p { 50% { transform: translate(-50%, -50%) scale(1.7); box-shadow: 0 0 0 4px rgba(255,255,255,.35); } }
.vd-cr-fr i::after { content: ''; position: absolute; inset: -9px; }
.vd-cr-fr [data-h="nw"] { left: 0; top: 0; cursor: nwse-resize; } .vd-cr-fr [data-h="n"] { left: 50%; top: 0; cursor: ns-resize; }
.vd-cr-fr [data-h="ne"] { left: 100%; top: 0; cursor: nesw-resize; } .vd-cr-fr [data-h="e"] { left: 100%; top: 50%; cursor: ew-resize; }
.vd-cr-fr [data-h="se"] { left: 100%; top: 100%; cursor: nwse-resize; } .vd-cr-fr [data-h="s"] { left: 50%; top: 100%; cursor: ns-resize; }
.vd-cr-fr [data-h="sw"] { left: 0; top: 100%; cursor: nesw-resize; } .vd-cr-fr [data-h="w"] { left: 0; top: 50%; cursor: ew-resize; }
.vd-cr-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 14px 14px; }
.vd-cr-size { margin-left: auto; font-size: 11.5px; font-variant-numeric: tabular-nums; }
.vd-cr-side { width: 250px; flex: none; border-left: 1px solid var(--line); padding: 14px; display: flex; flex-direction: column; min-height: 0; }
.vd-cr-pv { border-radius: 10px; border: 1px solid var(--line); background: rgba(0,0,0,.3); padding: 6px; overflow: hidden; }
.vd-cr-pv canvas { display: block; margin: 0 auto; max-width: 100%; max-height: 380px; border-radius: 5px; }
.vd-cr-foot { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--line); }
@media (max-width: 760px) {
  .scrim.vd-cr-s { padding: 6px; }
  .vd-crop { height: calc(100dvh - 12px); max-height: none; border-radius: 14px; }
  .vd-cr-main { flex-direction: column; }
  .vd-cr-stage { margin: 10px 10px 0; }
  .vd-cr-tools { padding: 8px 10px 8px; gap: 8px; }
  .vd-cr-side { width: auto; border-left: 0; border-top: 1px solid var(--line); padding: 8px 10px; }
  .vd-cr-side .vd-rep-l { display: none; }
  .vd-cr-pv canvas { max-height: 92px; }
  .vd-cr-foot { padding: 10px 12px; gap: 6px; }
  .vd-cr-foot .btn { padding: 0 10px; }
}
.vd-ll { display: flex; flex-direction: column; gap: 6px; }
.vd-ll-row { display: flex; align-items: center; gap: 8px; }
.vd-ll-row .inp { flex: 1; height: 36px; }
.vd-ll-prev { width: 48px; height: 36px; flex: none; border-radius: 7px; border: 1px solid var(--line); background: rgba(255,255,255,.04); overflow: hidden; }
.vd-ll-prev:empty { display: none; }
.vd-ll-prev img { width: 100%; height: 100%; object-fit: cover; display: block; cursor: zoom-in; transition: transform .15s; }
.vd-ll-prev img:hover { transform: scale(1.08); }
.vd-ll-row.ok .vd-ll-prev { border-color: #2fbf71; }
.vd-ll-row.bad .vd-ll-prev, .vd-ll-row.bad .inp { border-color: #e5484d; }
.vd-ll-up { flex: none; width: 36px; height: 36px; }
.vd-ll-row.drop .inp { border-color: var(--accent, #3aa0ff); background: rgba(58,160,255,.08); }
.vd-ll-row.up .inp { opacity: .7; }
.vd-ll-row.up .vd-ll-up { animation: vdpulse 1s ease-in-out infinite; }
@keyframes vdpulse { 50% { opacity: .35; } }
.vd-dop-tags { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 4px; }
.vd-dop-sec { margin-top: 12px; }
.vd-rep-who { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px; color: var(--tx-2); padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,.04); border: 1px solid var(--line); margin-bottom: 12px; }
.vd-rep-who b { color: var(--tx); }
.vd-rep-edit { margin-left: auto; background: none; border: 0; color: var(--acc2, #6cb6ff); cursor: pointer; font: inherit; font-size: 12px; padding: 0; }
.vd-rep-l { font-size: 12px; color: var(--tx-2); margin: 0 0 5px; font-weight: 600; }
.vd-rep-f { margin-bottom: 10px; }
.vd-rep-row { display: flex; align-items: center; gap: 12px; }
.vd-rep-row .vd-rep-l { margin: 0; }
.vd-rep-me { margin-bottom: 12px; font-size: 12.5px; color: var(--tx-2); }
.vd-rep-me summary { cursor: pointer; }
.vd-dop-work { display: flex; flex-direction: column; gap: 6px; }
.vd-dop-it { display: flex; gap: 8px; align-items: center; }
.vd-dop-it .btn { min-width: 96px; }
.vd-dop-it .inp { flex: 1; height: 34px; }
.vd-norm-prev { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.vd-norm-prev img { width: 84px; height: 56px; object-fit: cover; border-radius: 7px; border: 1px solid var(--line); background: rgba(255,255,255,.04); }
.vd-norm-prev img.bad { border-color: #e5484d; box-shadow: 0 0 0 1px #e5484d; }
textarea.inp { width: 100%; resize: vertical; font: inherit; }
/* узкий экран: «Очистить» — только значок, чтобы «Вставить» и «Отправить» остались в одной строке */
@media (max-width: 520px) { .vd-rep .btns [data-a="clr"] { font-size: 0; gap: 0; width: 34px; padding: 0; } }

:host { all: initial; }
* { box-sizing: border-box; }
:host, .v-root {
  --acc: #e5484d; --acc2: #e5484d; --acc-a: rgba(229,72,77,.16);
  transition: --acc .8s ease, --acc2 .8s ease;
  --bg: color-mix(in srgb, var(--acc) 4%, rgba(11,12,16,.9));
  --bg-2: color-mix(in srgb, var(--acc) 3%, #111217);
  --bg-3: color-mix(in srgb, var(--acc) 4%, #181a21);
  --bg-4: #1f212a;
  --line: rgba(255,255,255,.07); --line-2: rgba(255,255,255,.12);
  --tx: #eef0f4; --tx-2: #a6abb8; --tx-3: #6b7080;
  --r: 14px; --r-s: 9px;
  --ease: cubic-bezier(.2,.8,.2,1);
  --sh: 0 24px 60px -18px rgba(0,0,0,.75), 0 0 0 1px var(--line);
  --edge: linear-gradient(135deg, color-mix(in srgb, var(--acc) 55%, transparent), rgba(255,255,255,.06) 35%, rgba(255,255,255,.03) 65%, color-mix(in srgb, var(--acc2) 45%, transparent));
  font: 500 13px/1.45 "Inter", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  color: var(--tx); -webkit-font-smoothing: antialiased;
}
button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }
input, textarea, select { font: inherit; color: var(--tx); }
.vi { flex: none; display: block; }
.kbd { font: 600 10px/1 ui-monospace, Consolas, monospace; color: var(--tx-3); border: 1px solid var(--line-2); border-bottom-width: 2px; border-radius: 5px; padding: 3px 5px; }
.muted { color: var(--tx-3); }
.edge { position: relative; }
.edge::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; background: var(--edge); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; pointer-events: none; }
.vic { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; background: color-mix(in srgb, var(--c) 18%, transparent); color: var(--c); flex: none; }
.vic.sm { width: 18px; height: 18px; border-radius: 6px; }

/* панель над редактором */
.bar { margin: 0 0 10px; padding: 12px; border-radius: var(--r); background:
  radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, var(--acc) 14%, transparent), transparent 45%), var(--bg);
  /* без backdrop-filter: размытие под панелью пересчитывалось на каждом кадре прокрутки (с 60 до 12 к/с) */
  box-shadow: 0 10px 30px -14px rgba(0,0,0,.7); display: flex; flex-direction: column; gap: 10px; }
.bar-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.brand { display: flex; align-items: center; gap: 9px; margin-right: 4px; }
.brand-mark { width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--acc) 25%, transparent); }
.brand-name { font-weight: 800; letter-spacing: .2em; font-size: 11px; }
.brand-name small { display: block; letter-spacing: .02em; font-weight: 600; color: var(--tx-3); font-size: 10.5px; margin-top: 1px; }
.pack-btn { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 999px; color: var(--tx-2); font-size: 11.5px; font-weight: 650; background: rgba(255,255,255,.04); border: 1px solid var(--line); }
.pack-btn:hover { color: var(--tx); border-color: var(--line-2); }
.spacer { flex: 1; }
.icon-btn { width: 30px; height: 30px; display: inline-grid; place-items: center; border-radius: var(--r-s); color: var(--tx-2); transition: background .15s, color .15s; }
.icon-btn:hover { background: rgba(255,255,255,.07); color: var(--tx); }
.icon-btn.acc:hover { color: var(--acc); background: var(--acc-a); }
.verdicts { display: flex; gap: 6px; flex-wrap: wrap; }
.chip { position: relative; display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px 0 7px; border-radius: 11px; background: rgba(255,255,255,.035); border: 1px solid var(--line); font-weight: 650; font-size: 12.5px; transition: background .18s, border-color .18s, transform .18s var(--ease), box-shadow .18s; }
.chip:hover, .chip.open { background: color-mix(in srgb, var(--c) 13%, rgba(255,255,255,.02)); border-color: color-mix(in srgb, var(--c) 50%, transparent); box-shadow: 0 8px 20px -12px var(--c); transform: translateY(-1px); }
.chip .cnt { color: var(--tx-3); font-size: 10.5px; font-weight: 700; margin-left: -2px; }
.chip .down { color: var(--tx-3); margin-left: -3px; }
.chip.ghost { background: none; border-style: dashed; }
.hints { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.hint { display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 12px 0 5px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--c) 40%, transparent); color: var(--tx); background: color-mix(in srgb, var(--c) 9%, transparent); font-size: 12px; font-weight: 650; transition: background .15s; }
.hint:hover { background: color-mix(in srgb, var(--c) 20%, transparent); }
.hint-lead { display: inline-flex; align-items: center; gap: 6px; color: var(--tx-2); font-size: 11.5px; font-weight: 650; padding-right: 2px; }
.hint-lead .vi { color: #ffd166; }
.facts { display: flex; gap: 6px; }
.fact { display: inline-flex; gap: 6px; align-items: center; height: 24px; padding: 0 9px; border-radius: 999px; background: rgba(255,255,255,.04); color: var(--tx-3); font-size: 11px; font-weight: 600; }
.fact b { color: var(--tx-2); font-weight: 700; }
.pending { display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 6px 0 5px; border-radius: 999px; background: color-mix(in srgb, var(--c) 15%, transparent); color: var(--tx); font-size: 11.5px; font-weight: 650; }
.pending button { width: 20px; height: 20px; display: grid; place-items: center; border-radius: 50%; color: var(--tx-2); }
.pending button:hover { background: rgba(255,255,255,.1); }

/* встроенная панель: часть редактора форума */
.bar.docked { margin: 0; padding: 8px 10px; gap: 6px; border-radius: var(--host-r, 6px) var(--host-r, 6px) 0 0; background: var(--host-bg, var(--bg)); border: 1px solid var(--host-line, var(--line)); box-shadow: none; backdrop-filter: var(--host-blur, none); -webkit-backdrop-filter: var(--host-blur, none); }
.bar.docked .chip { height: 32px; padding: 0 10px 0 5px; border-radius: 8px; background: transparent; border-color: transparent; }
.bar.docked .chip:hover, .bar.docked .chip.open { background: color-mix(in srgb, var(--c) 12%, transparent); border-color: color-mix(in srgb, var(--c) 30%, transparent); box-shadow: none; transform: none; }
.bar.docked .chip.ghost { border-style: solid; }
.bar.docked .pack-btn { background: transparent; border-color: transparent; }
.bar.docked .pack-btn:hover { background: rgba(255,255,255,.05); }
.bar.docked .hints-row { padding-top: 7px; border-top: 1px solid var(--host-line, var(--line)); }
.bar.docked .hint, .bar.docked .pending { height: 26px; }
.tools { display: flex; align-items: center; gap: 2px; flex: none; margin-left: auto; padding-left: 8px; align-self: flex-start; }
.bar-row > .verdicts { flex: 1 1 0; min-width: 0; }
.chip, .hint, .pack-btn { white-space: nowrap; }
.v-root { container-type: inline-size; }
/* вердикты всегда в одну строку: на средней ширине прячем счётчики и сжимаем отступы,
   на узкой — строка прокручивается */
.bar-row > .verdicts { flex-wrap: nowrap; }
@container (max-width: 1100px) {
  .bar .facts { display: none; }
}
@container (max-width: 980px) {
  .bar-row > .verdicts { gap: 2px; }
  .bar-row > .verdicts .chip .cnt { display: none; }
  .bar.docked .chip { padding: 0 10px 0 4px; gap: 6px; }
}
@container (max-width: 860px) {
  .bar-row > .verdicts { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .bar-row > .verdicts::-webkit-scrollbar { display: none; }
  /* что строка прокручивается, видно сразу: затухание у края и кнопка «›» (только пока справа есть ещё чипы) */
  .bar-row > .verdicts.more { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 76px), transparent calc(100% - 30px), #000 calc(100% - 30px)); mask-image: linear-gradient(90deg, #000 calc(100% - 76px), transparent calc(100% - 30px), #000 calc(100% - 30px)); }
  .bar-row > .verdicts.less { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px); mask-image: linear-gradient(90deg, transparent, #000 36px); }
  .bar-row > .verdicts.less.more { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 76px), transparent calc(100% - 30px), #000 calc(100% - 30px)); mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 76px), transparent calc(100% - 30px), #000 calc(100% - 30px)); }
  .verdicts.more .vmore { display: grid; }
}
/* сенсорный экран: ряд листается пальцем — без кнопки «›» поверх чипов, только мягкое затухание у края */
@media (hover: none) {
  .verdicts.more .vmore { display: none !important; }
  .bar-row > .verdicts.more { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 56px), transparent); mask-image: linear-gradient(90deg, #000 calc(100% - 56px), transparent); }
  .bar-row > .verdicts.less.more { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 56px), transparent); mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 56px), transparent); }
}
.vmore { display: none; position: sticky; right: 0; flex: none; align-self: center; width: 26px; height: 26px; margin-left: 4px; place-items: center; border-radius: 50%; color: var(--tx); background: color-mix(in srgb, var(--acc) 22%, #16181e); border: 1px solid var(--line-2); box-shadow: 0 4px 12px -4px rgba(0,0,0,.7); }
.vmore .vi { transform: rotate(-90deg); }
.vmore:hover { background: color-mix(in srgb, var(--acc) 40%, #16181e); }
@container (max-width: 620px) {
  .bar .hint-lead { display: none; }
  .bar .who { flex-basis: 100%; }
  .bar .hints-row .spacer { display: none; }
}

/* выбор ответа: список + живой предпросмотр */
.picker { position: fixed; z-index: 2147483000; display: flex; width: 780px; height: min(480px, 72vh); border-radius: 16px; background: color-mix(in srgb, var(--bg-2) calc(var(--ui-alpha, .96) * 100%), transparent); backdrop-filter: blur(22px) saturate(1.3); -webkit-backdrop-filter: blur(22px) saturate(1.3); box-shadow: var(--sh); overflow: hidden; animation: pop .18s var(--ease); }
.picker.solo { width: 360px; }
@keyframes pop { from { opacity: 0; transform: translateY(-6px) scale(.985); } }
.pk-list { width: 390px; flex: none; display: flex; flex-direction: column; border-right: 1px solid var(--line); min-height: 0; }
.picker.solo .pk-list { width: 100%; border-right: 0; }
.pk-head { display: flex; align-items: center; gap: 9px; padding: 11px 12px; border-bottom: 1px solid var(--line); }
.pk-head .ttl { font-weight: 750; font-size: 12.5px; }
.pk-head .spacer { flex: 1; }
.pk-head .lnk { font-size: 11.5px; color: var(--tx-3); font-weight: 650; display: inline-flex; gap: 5px; align-items: center; padding: 5px 7px; border-radius: 7px; }
.pk-head .lnk:hover { color: var(--tx); background: rgba(255,255,255,.06); }
.pk-search { display: flex; align-items: center; gap: 8px; margin: 8px 8px 2px; padding: 0 10px; height: 34px; border-radius: 9px; background: rgba(255,255,255,.04); border: 1px solid var(--line); color: var(--tx-3); }
.pk-search:focus-within { border-color: color-mix(in srgb, var(--acc) 55%, transparent); }
.pk-search input { flex: 1; min-width: 0; background: none; border: 0; outline: none; font-size: 12.5px; }
.pk-items { flex: 1; overflow: auto; padding: 6px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.12) transparent; }
.group-title { position: sticky; top: -6px; z-index: 1; padding: 9px 8px 5px; font-size: 10px; font-weight: 750; color: var(--tx-3); text-transform: uppercase; letter-spacing: .12em; background: color-mix(in srgb, var(--bg-2) 92%, transparent); backdrop-filter: blur(10px); }
.item { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 9px; border-radius: 10px; text-align: left; transition: background .12s; }
.item:hover, .item.sel { background: rgba(255,255,255,.055); }
.item.sel { box-shadow: inset 2px 0 0 var(--c); }
.item.compact { padding-top: 7px; padding-bottom: 7px; }
.item.compact .t b { font-weight: 650; }
.item.now { background: color-mix(in srgb, var(--c) 10%, transparent); }
.item .now-mark { margin-left: auto; display: grid; place-items: center; color: var(--c); }
.item .t { flex: 1; min-width: 0; }
.item .t b { display: block; font-weight: 650; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item .t small { display: block; color: var(--tx-3); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.reply { margin: 2px 0 10px 34px; padding: 9px 12px; border-radius: 10px; font-size: 12.5px; background: rgba(255,255,255,.04); border-left: 2px solid var(--line-2); }
.reply.fresh { border-left-color: var(--acc); background: color-mix(in srgb, var(--acc) 8%, transparent); }
.reply div { margin-top: 4px; white-space: normal; }
.crop { position: relative; margin: 0 auto; user-select: none; touch-action: none; }
.crop canvas { display: block; border-radius: 8px; }
.crop-box { position: absolute; cursor: move; box-shadow: inset 0 0 0 2px #fff; border-radius: 6px; }
.crop-box.round { border-radius: 50%; }
.crop-box i { position: absolute; right: -7px; bottom: -7px; width: 14px; height: 14px; border-radius: 50%; background: #fff; cursor: nwse-resize; box-shadow: 0 2px 6px rgba(0,0,0,.5); }
.crop { overflow: hidden; }
.logo-prev { height: 56px; max-width: 240px; object-fit: contain; border-radius: 10px; background: rgba(255,255,255,.04); padding: 4px; }
.bbp-field { position: relative; }
.bbpop { position: absolute; z-index: 30; display: flex; align-items: center; gap: 3px; padding: 5px; border-radius: 11px; background: rgba(16,18,24,.97); border: 1px solid var(--line-2); box-shadow: 0 14px 34px -10px rgba(0,0,0,.8); white-space: nowrap; animation: bbp-in .12s ease-out; }
@keyframes bbp-in { from { opacity: 0; transform: translateY(4px); } }
.bbpop > button { min-width: 28px; height: 28px; padding: 0 6px; border-radius: 7px; background: transparent; border: 0; color: var(--tx, #e4e6eb); font-size: 12.5px; cursor: pointer; }
.bbpop > button:hover { background: rgba(255,255,255,.08); }
.bbp-sw { display: flex; gap: 3px; align-items: center; }
.bbp-sw button, .bbp-sw label { width: 18px; height: 18px; padding: 0; border-radius: 50%; border: 2px solid rgba(255,255,255,.15); background: var(--c); cursor: pointer; transition: transform .12s; }
.bbp-sw button:hover, .bbp-sw label:hover { transform: scale(1.2); }
.bbp-sw label { position: relative; overflow: hidden; background: conic-gradient(#e5484d, #f5c542, #2fbf71, #3aa0ff, #a970ff, #e5484d); }
.bbp-sw input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.bbp-sep { width: 1px; height: 18px; background: var(--line-2); margin: 0 3px; }
@media (max-width: 760px) { .bbpop { flex-wrap: wrap; white-space: normal; max-width: 100%; } }
.upd-card.on { border-color: color-mix(in srgb, var(--acc) 55%, transparent); background: color-mix(in srgb, var(--acc) 10%, transparent); }
.ms-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
.ms-kpi { padding: 14px; border-radius: var(--r); background: color-mix(in srgb, var(--acc) 7%, var(--bg-3, rgba(255,255,255,.03))); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; }
.ms-kpi span { font-size: 11px; color: var(--tx-3); text-transform: uppercase; letter-spacing: .08em; font-weight: 700; }
.ms-kpi b { font-size: 28px; line-height: 1.1; color: color-mix(in srgb, var(--acc) 55%, #fff); }
.ms-kpi small { font-size: 11px; color: var(--tx-3); min-height: 14px; }
.ms-chart { display: flex; align-items: flex-end; gap: 3px; height: 150px; padding: 12px 12px 6px; }
.ms-chart.ms-empty { align-items: center; justify-content: center; gap: 10px; color: var(--tx-3); font-size: 12.5px; text-align: center; }
.ms-chart.ms-empty svg { flex: none; color: var(--acc); opacity: .7; }
.ms-col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; min-width: 0; }
.ms-col i { width: 100%; min-height: 2px; border-radius: 4px 4px 1px 1px; background: linear-gradient(180deg, color-mix(in srgb, var(--acc) 80%, #fff), var(--acc)); opacity: .85; }
.ms-col:hover i { opacity: 1; }
.ms-col span { font-size: 9px; color: var(--tx-3); }
.ms-list { padding: 12px 14px; }
.ms-h { font-size: 11px; font-weight: 750; color: var(--tx-3); text-transform: uppercase; letter-spacing: .1em; margin-bottom: 8px; }
.ms-bar { display: grid; grid-template-columns: minmax(90px, 40%) 1fr 34px; gap: 8px; align-items: center; padding: 4px 0; font-size: 12.5px; }
.ms-bar span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ms-bar div { height: 8px; border-radius: 4px; background: rgba(255,255,255,.06); overflow: hidden; }
.ms-bar i { display: block; height: 100%; border-radius: 4px; }
.ms-bar b { text-align: right; }
@media (max-width: 760px) { .ms-kpis { grid-template-columns: repeat(2, 1fr); } .ms-col span { display: none; } }
.tl-list { padding: 4px 14px; }
.tl-row { display: grid; grid-template-columns: 190px 1fr; gap: 10px; align-items: center; padding: 6px 0; }
.tl-v { display: inline-flex; align-items: center; gap: 7px; font-weight: 600; font-size: 12.5px; color: var(--c); min-width: 0; }
.tl-more { margin-top: 10px; }
.tl-more summary { cursor: pointer; color: var(--mut, #9aa0ab); font-size: 12.5px; padding: 6px 0; }
@media (max-width: 760px) { .tl-row { grid-template-columns: 1fr; gap: 4px; } }
.qn-list { padding: 4px 14px; }
.qn-row { display: grid; grid-template-columns: minmax(150px, 1.2fr) 2fr 150px auto; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
.qn-row:last-child { border-bottom: 0; }
.qn-row select.inp { width: 100%; min-width: 0; }
.qn-row .inp.bad { border-color: #e5484d; box-shadow: 0 0 0 3px rgba(229,72,77,.18); }
.qn-act { display: flex; gap: 2px; }
@media (max-width: 760px) { .qn-row { grid-template-columns: 1fr; } }
.no-perm { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 8px; padding: 5px 6px 5px 11px; border-radius: 999px; font-size: 11.5px; color: var(--tx-3); background: rgba(255,255,255,.035); border: 1px solid var(--line); }
.no-perm button { padding: 3px 10px; border-radius: 999px; color: var(--tx-2); font-weight: 650; background: rgba(255,255,255,.06); }
.no-perm button:hover { color: var(--tx); background: rgba(255,255,255,.1); }
/* телефон: строка «нет прав» переносится, кнопка нормы — отдельной строкой во всю ширину, а не за краем экрана */
@media (max-width: 760px) {
  .no-perm { display: flex; flex-wrap: wrap; border-radius: 14px; padding: 8px 10px; row-gap: 8px; }
  .no-perm > span { flex: 1 1 150px; min-width: 0; }
  .no-perm .vd-rep-btn { flex: 1 1 100%; justify-content: center; display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; background: rgba(47,191,113,.12); }
}
.item .fit-b { color: #ffd166; margin-right: 5px; text-shadow: 0 0 8px rgba(255,209,102,.6); }
.item.fit { background: color-mix(in srgb, var(--c) 6%, transparent); }
.item.fit .t small { color: color-mix(in srgb, var(--c) 45%, var(--tx-2)); }
.item.rec { box-shadow: inset 2px 0 0 #ffd166; }
.chip .fit-dot { position: absolute; top: 3px; right: 2px; width: 6px; height: 6px; border-radius: 50%; background: var(--tx-2); box-shadow: 0 0 0 2px var(--bg); }
.chip .fit-dot.rec { background: #ffd166; box-shadow: 0 0 0 2px var(--bg), 0 0 8px #ffd166; }
.hint.maybe { border-style: dashed; background: transparent; }
.hint.more { padding: 0 10px 0 12px; color: var(--tx-2); border-style: dashed; background: transparent; }
.item .bolt { opacity: 0; width: 26px; height: 26px; flex: none; border-radius: 8px; display: grid; place-items: center; color: var(--tx-2); }
.item:hover .bolt, .item.sel .bolt { opacity: 1; }
/* на тач-экранах невидимые кнопки строки не должны ловить нажатия */
@media (hover: none) {
  .item .edit, .item .hide { display: none; }
  .item .bolt { opacity: 1; }
}
.item .bolt:hover { background: var(--acc-a); color: var(--acc); }
.pk-foot { padding: 8px 12px; border-top: 1px solid var(--line); color: var(--tx-3); font-size: 11px; display: flex; gap: 12px; flex-wrap: wrap; }
.pk-prev { flex: 1; min-width: 0; display: flex; flex-direction: column; background: radial-gradient(100% 80% at 100% 0%, color-mix(in srgb, var(--c, var(--acc)) 10%, transparent), transparent 60%); }
.pk-prev-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px 0; font-size: 10px; font-weight: 750; letter-spacing: .12em; text-transform: uppercase; color: var(--tx-3); }
.pk-prev-body { flex: 1; overflow: auto; padding: 10px 14px; scrollbar-width: thin; }
.pk-actions { display: flex; gap: 8px; padding: 10px 14px 14px; }
.pk-actions .btn { flex: 1; }

/* предпросмотр */
.xf-status { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; font-size: 12px; }
.xf-label { padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; color: #fff; background: var(--c); }
.xf-title { font-weight: 650; color: var(--tx); }
.xf-body { padding: 14px 16px; border-radius: 10px; border: 1px solid var(--line); background: #17181d; font: 15px/1.55 "Segoe UI", Roboto, system-ui, sans-serif; color: #dfe2e8; word-wrap: break-word; }
.bb-link { color: #6cb4ff; }
.bb-quote { margin: 6px 0; padding: 8px 12px; border-left: 3px solid color-mix(in srgb, var(--acc) 60%, transparent); background: rgba(255,255,255,.035); border-radius: 0 6px 6px 0; text-align: left; }
.bb-quote-head { font-size: .85em; font-weight: 700; margin-bottom: 4px; color: var(--tx-2); }
.bb-spoiler { margin: 6px 0; text-align: left; }
.bb-spoiler-btn { display: inline-block; padding: 4px 10px; border-radius: 5px; font-size: 12px; font-weight: 650; background: rgba(255,255,255,.08); }
.bb-spoiler-body { margin-top: 6px; padding: 8px 10px; border: 1px dashed var(--line-2); border-radius: 6px; }
.bb-img { max-width: 100%; border-radius: 4px; }
.bb-cur { display: inline-block; width: 2px; height: 1.1em; vertical-align: -2px; background: var(--acc); animation: blink 1s steps(2) infinite; }
@keyframes blink { 50% { opacity: 0; } }

/* модальные окна */
.scrim { position: fixed; inset: 0; z-index: 2147482990; background: rgba(4,5,8,.6); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); display: grid; place-items: start center; padding: 7vh 16px 16px; animation: fade .15s; }
@keyframes fade { from { opacity: 0; } }
.modal { width: min(980px, 100%); height: min(680px, 86vh); display: flex; flex-direction: column; background: color-mix(in srgb, var(--bg-2) calc(var(--ui-alpha, .96) * 100%), transparent); backdrop-filter: blur(22px) saturate(1.3); -webkit-backdrop-filter: blur(22px) saturate(1.3); border-radius: 18px; box-shadow: var(--sh); overflow: hidden; animation: pop .2s var(--ease); }
.modal.sm { width: min(820px, 100%); height: auto; max-height: 88vh; }
.modal.pal { width: min(760px, 100%); height: auto; }
.m-head { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--line); }
.m-title { font-weight: 800; font-size: 14px; }
.m-sub { color: var(--tx-3); font-size: 11.5px; }
.m-body { display: flex; min-height: 0; flex: 1; }
.side { width: 220px; flex: none; display: flex; flex-direction: column; border-right: 1px solid var(--line); background: radial-gradient(140% 60% at 0% 0%, color-mix(in srgb, var(--acc) 12%, transparent), transparent 60%); }
.side-brand { display: flex; align-items: center; gap: 10px; padding: 16px 16px 14px; }
.side-brand .brand-mark { width: 34px; height: 34px; border-radius: 11px; }
.tabs { padding: 6px 10px; display: flex; flex-direction: column; gap: 2px; flex: 1; }
.tab { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px; color: var(--tx-2); font-weight: 650; text-align: left; transition: background .15s, color .15s; }
.tab:hover { background: rgba(255,255,255,.04); color: var(--tx); }
.tab.on { background: rgba(255,255,255,.07); color: var(--tx); box-shadow: inset 2px 0 0 var(--acc); }
.tab.on .vi { color: var(--acc); }
.side-foot { padding: 12px 16px 16px; color: var(--tx-3); font-size: 11px; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.pane { flex: 1; min-width: 0; overflow: auto; padding: 20px 22px 26px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.12) transparent; }
.pane-title { font-size: 18px; font-weight: 800; margin: 0 0 4px; }
.pane-sub { color: var(--tx-3); margin: 0 0 18px; font-size: 12.5px; }
.sec { margin-bottom: 22px; }
.sec h4 { margin: 0 0 10px; font-size: 10.5px; font-weight: 750; letter-spacing: .12em; text-transform: uppercase; color: var(--tx-3); display: flex; align-items: center; gap: 8px; }
.card { background: rgba(255,255,255,.025); border: 1px solid var(--line); border-radius: 12px; padding: 4px 14px; }
.row { display: flex; align-items: center; gap: 12px; padding: 11px 0; border-bottom: 1px solid var(--line); }
.row:last-child { border-bottom: 0; }
.row .lbl { flex: 1; }
.row .lbl small { display: block; color: var(--tx-3); font-size: 11.5px; }
.ck-rows .row { padding: 10px 0; }
.ck-rows .vic.sm { width: 22px; height: 22px; border-radius: 7px; }
.ck-rows .st-fail .vic, .ck-rows .st-warn .vic { background: color-mix(in srgb, var(--c) 24%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent); }
.ck-rows .st-fail .lbl small { color: color-mix(in srgb, #e5484d 72%, var(--tx-2)); }
.ck-rows .st-warn .lbl small { color: color-mix(in srgb, #f5a524 68%, var(--tx-2)); }
.ck-rows .st-ok .lbl, .ck-rows .st-manual .lbl { color: var(--tx-2); }
.ck-rows .st-ok .lbl b, .ck-rows .st-manual .lbl b { color: var(--tx-2); }
.ck-n { font-weight: 700; }
.ck-n.fail { color: #ff7b7f; }
.ck-n.warn { color: #f5b544; }
.inp, select.inp, textarea.inp { width: 100%; background: rgba(0,0,0,.25); border: 1px solid var(--line-2); border-radius: var(--r-s); padding: 9px 11px; outline: none; transition: border-color .15s, box-shadow .15s; }
.inp:focus { border-color: color-mix(in srgb, var(--acc) 60%, transparent); box-shadow: 0 0 0 3px var(--acc-a); }
textarea.inp { min-height: 150px; resize: vertical; line-height: 1.5; }
select.inp { width: auto; min-width: 180px; }
.sw { position: relative; width: 38px; height: 22px; flex: none; border-radius: 99px; background: rgba(255,255,255,.12); transition: background .2s; }
.sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .2s var(--ease); box-shadow: 0 2px 4px rgba(0,0,0,.3); }
.sw.on { background: var(--acc); }
.sw.on::after { transform: translateX(16px); }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: 10px; background: rgba(255,255,255,.06); border: 1px solid var(--line); font-weight: 700; font-size: 12px; transition: background .15s, filter .15s, transform .15s; white-space: nowrap; }
.btn:hover { background: rgba(255,255,255,.1); }
.btn:active { transform: translateY(1px); }
.btn.pri { background: linear-gradient(140deg, var(--acc), color-mix(in srgb, var(--acc2) 82%, #000)); border-color: transparent; color: #fff; box-shadow: 0 8px 20px -10px var(--acc); }
.btn.pri:hover { filter: brightness(1.12); }
.btn.ghost { background: none; }
.btn.danger:hover { background: rgba(229,72,77,.15); color: #ff8a8d; }
.btn:disabled { opacity: .45; pointer-events: none; }
.btns { display: flex; gap: 8px; flex-wrap: wrap; }
input[type=range] { accent-color: var(--acc); width: 170px; }
input[type=color] { width: 30px; height: 30px; padding: 0; border: 1px solid var(--line); border-radius: 8px; background: none; cursor: pointer; }
.swatches { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.swatch { width: 24px; height: 24px; border-radius: 8px; background: var(--c); box-shadow: inset 0 0 0 1px rgba(255,255,255,.18); }
.swatch.on { box-shadow: 0 0 0 2px var(--bg-2), 0 0 0 4px var(--c); }
.seg { display: inline-flex; padding: 3px; border-radius: 10px; background: rgba(0,0,0,.25); border: 1px solid var(--line); }
.seg button { height: 28px; padding: 0 12px; border-radius: 7px; font-size: 12px; font-weight: 650; color: var(--tx-2); }
.seg button.on { background: rgba(255,255,255,.09); color: var(--tx); }

/* темы и фоны */
.walls { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
.walls.big { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.wall { position: relative; aspect-ratio: 16/9; border-radius: 12px; overflow: hidden; background: var(--bg-3) center/cover no-repeat; box-shadow: inset 0 0 0 1px var(--line); user-select: none; -webkit-user-drag: none; transition: transform .2s var(--ease), box-shadow .2s; }
.wall:hover { transform: translateY(-2px); }
.wall.loading::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.07) 50%, transparent 70%) 0 0/250% 100%; animation: shimmer 1.4s linear infinite; }
@keyframes shimmer { to { background-position: -150% 0; } }
.wall.on { box-shadow: 0 0 0 2px var(--acc), 0 12px 26px -12px var(--acc); }
.wall .nm { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 10px 8px; font-size: 11.5px; font-weight: 700; background: linear-gradient(transparent, rgba(0,0,0,.8)); display: flex; align-items: center; gap: 7px; }
.wall .nm .muted { margin-left: auto; font-weight: 600; flex: none; white-space: nowrap; }
.wall .nm > span:not(.muted):not(.dotc) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wall .nm .dotc { width: 9px; height: 9px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
.wall .tagc { position: absolute; top: 8px; left: 8px; font-size: 10px; font-weight: 750; letter-spacing: .06em; padding: 3px 7px; border-radius: 6px; background: rgba(0,0,0,.55); backdrop-filter: blur(4px); }
.wall .act { position: absolute; top: 7px; right: 7px; display: flex; gap: 4px; opacity: 0; transition: opacity .15s; }
.wall:hover .act { opacity: 1; }
.wall .act button { width: 26px; height: 26px; border-radius: 7px; display: grid; place-items: center; background: rgba(0,0,0,.6); }
.wall .act button:hover { background: var(--acc); }
.wall.add { display: grid; place-items: center; color: var(--tx-3); border: 1px dashed var(--line-2); box-shadow: none; background: rgba(255,255,255,.02); }
.wall.add:hover { color: var(--tx); border-color: var(--acc); }

/* шаблоны */
.tpl-head { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
.tpl-head > select { flex: 1 1 200px; min-width: 0; width: auto; }
.tpl-head > .btn { flex: none; white-space: nowrap; }
.tpl-row { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px; }
.tpl-row:hover { background: rgba(255,255,255,.035); }
.tpl-row .t { flex: 1; min-width: 0; }
.tpl-row .t b { font-weight: 650; }
.tpl-row .t small { display: block; color: var(--tx-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tag { font: 600 10.5px/1 ui-monospace, Consolas, monospace; color: var(--tx-2); background: rgba(255,255,255,.06); padding: 4px 6px; border-radius: 5px; }
.vars { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.vars button { font: 600 11px/1 ui-monospace, Consolas, monospace; padding: 5px 7px; border-radius: 6px; background: rgba(255,255,255,.06); color: var(--tx-2); }
.vars button:hover { color: var(--tx); background: var(--acc-a); }
.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.field > span { font-size: 11.5px; color: var(--tx-2); font-weight: 650; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.split { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.bb { padding: 12px; background: rgba(0,0,0,.3); border-radius: 10px; font: 12px/1.55 ui-monospace, Consolas, monospace; color: var(--tx-2); white-space: pre-wrap; word-break: break-word; }
.badge-warn { display: inline-flex; gap: 6px; align-items: center; padding: 4px 8px; border-radius: 6px; background: rgba(245,165,36,.14); color: #ffc65c; font-size: 11.5px; font-weight: 650; }
.about { display: flex; flex-direction: column; gap: 12px; color: var(--tx-2); }
.about b { color: var(--tx); }
.chips { display: flex; gap: 6px; flex-wrap: wrap; }
.pill { display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 12px 0 8px; border-radius: 999px; border: 1px solid var(--line-2); font-weight: 650; font-size: 12px; color: var(--tx-2); }
.pill.on { border-color: color-mix(in srgb, var(--c, var(--acc)) 60%, transparent); background: color-mix(in srgb, var(--c, var(--acc)) 14%, transparent); color: var(--tx); }
.hero { display: flex; gap: 14px; align-items: center; padding: 16px; border-radius: 14px; margin-bottom: 18px; background: radial-gradient(120% 160% at 0% 0%, color-mix(in srgb, var(--acc) 22%, transparent), transparent 55%), rgba(255,255,255,.025); border: 1px solid var(--line); }
.hero .big { width: 44px; height: 44px; border-radius: 13px; display: grid; place-items: center; background: var(--acc-a); color: var(--acc); flex: none; }
.hero b { font-size: 14px; }
.hero p { margin: 2px 0 0; color: var(--tx-2); }
.hist { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.hist:last-child { border-bottom: 0; }
.hist a { color: var(--acc); text-decoration: none; font-weight: 650; }

/* цвета */
.cprev { border-radius: 12px; overflow: hidden; border: 1px solid var(--line); background: #07080b; }
.cp-head { padding: 10px 14px; font-size: 11px; font-weight: 800; letter-spacing: .12em; color: #e6e8ee; transition: background .8s; }
.cp-block { margin: 12px; padding: 14px; border-radius: 10px; border: 1px solid; display: flex; justify-content: space-between; align-items: center; gap: 12px; color: #dfe2e8; transition: background .8s, border-color .8s; }
.cp-btn { padding: 7px 14px; border-radius: 8px; color: #fff; font-weight: 700; font-size: 12px; white-space: nowrap; transition: background .8s; }
.cp-strip { height: 6px; transition: background .8s; }

/* должность */
.roles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.role-card { display: flex; gap: 12px; align-items: flex-start; text-align: left; padding: 14px; border-radius: 14px; border: 1px solid var(--line); background: rgba(255,255,255,.025); transition: border-color .15s, background .15s, transform .15s var(--ease); }
.role-card:hover { border-color: var(--line-2); background: rgba(255,255,255,.05); transform: translateY(-1px); }
.role-card.on { border-color: color-mix(in srgb, var(--acc) 60%, transparent); background: var(--acc-a); }
.role-card .t b, .role-card > b { display: block; font-size: 13.5px; }
.role-card .t small { display: block; color: var(--tx-2); margin-top: 2px; }
.role-card .t em { display: block; font-style: normal; color: var(--tx-3); font-size: 11px; margin-top: 6px; }
.role-lnk { color: var(--acc); cursor: pointer; }
.role-lnk:hover { text-decoration: underline; }
.ag-prev { margin: 2px 0; max-height: 220px; overflow: auto; }
.who { font-size: 11.5px; font-weight: 600; color: var(--tx-3); margin-right: 4px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item .edit { opacity: 0; width: 26px; height: 26px; flex: none; border-radius: 8px; display: grid; place-items: center; color: var(--tx-3); }
.item:hover .edit { opacity: 1; }
.item .edit:hover { background: rgba(255,255,255,.08); color: var(--tx); }
.item .hide { opacity: 0; width: 26px; height: 26px; flex: none; border-radius: 8px; display: grid; place-items: center; color: var(--tx-3); }
.item:hover .hide { opacity: 1; }
.item .hide:hover { background: rgba(255,255,255,.08); color: var(--tx); }
.toast-act { margin-left: 6px; padding: 5px 10px; border-radius: 8px; background: rgba(255,255,255,.08); font-weight: 700; font-size: 12px; }
.toast-act:hover { background: var(--acc); color: #fff; }
.toast-later { padding: 5px 8px; border-radius: 8px; background: transparent; color: var(--mut, #9aa0ab); font-size: 12px; }
.toast-later:hover { color: inherit; background: rgba(255,255,255,.06); }
.toast-act:hover { background: var(--acc); color: #fff; }
.fxgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
.fxbtn { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,.025); font-weight: 650; text-align: left; }
.fxbtn:hover { border-color: var(--line-2); }
.fxbtn.on { border-color: color-mix(in srgb, var(--acc) 60%, transparent); background: var(--acc-a); }

/* уведомления, лаунчер */
.toasts { position: fixed; z-index: 2147483647; right: 18px; bottom: 18px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
.toast { display: flex; align-items: center; gap: 10px; padding: 11px 15px 11px 11px; border-radius: 12px; background: color-mix(in srgb, var(--bg-3) calc(var(--ui-alpha, .96) * 100%), transparent); backdrop-filter: blur(22px) saturate(1.3); -webkit-backdrop-filter: blur(22px) saturate(1.3); box-shadow: var(--sh); font-weight: 650; animation: pop .2s var(--ease); max-width: 400px; }
.launch { position: fixed; z-index: 2147482980; left: 18px; bottom: 18px; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; color: color-mix(in srgb, var(--acc) 75%, #fff); background: color-mix(in srgb, var(--acc) 8%, rgba(12,13,17,.88)); box-shadow: 0 0 0 1px rgba(255,255,255,.06); opacity: .6; transition: opacity .2s, transform .2s var(--ease); }
.launch:hover { opacity: 1; transform: translateY(-1px); }

@media (max-width: 760px) {
  .main { min-height: 0; }
  .row { flex-wrap: wrap; }
  /* переключатели и кнопки над ответами не переносятся по одной в строку */
  .seg { display: flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .seg button { flex: 1 0 auto; white-space: nowrap; padding: 0 10px; }
  .tpl-head > select { flex-basis: 100%; }
  .tpl-head > .btn { flex: 1 1 auto; justify-content: center; }
  .row select.inp { max-width: 100%; }
  .picker { width: calc(100vw - 20px) !important; }
  .pk-prev { display: none; }
  .pk-list { width: 100%; border-right: 0; }
  .m-body { flex-direction: column; }
  .side { width: auto; border-right: 0; border-bottom: 1px solid var(--line); }
  .side-brand, .side-foot { display: none; }
  .tabs { flex-direction: row; overflow-x: auto; padding: 8px; }
  .tab span { white-space: nowrap; }
  /* вкладки в строку: отметка активной снизу, а не слева */
  .tab.on { box-shadow: inset 0 -2px 0 var(--acc); }
  .grid2, .split, .roles { grid-template-columns: 1fr; }
  .facts { display: none; }
  .modal { height: 92vh; }
  .scrim { padding-top: 3vh; }
  .launch { left: 12px; bottom: 14px; width: 40px; height: 40px; border-radius: 12px; }
  .toasts { top: 12px; bottom: auto; right: 12px; left: 12px; align-items: stretch; }
}
`;

/* Тема самого форума: фон, стекло, акцент. Подключается отдельным <style> в <head>. */
// цвета элементов форума, пустое = авто
const COLOR_PARTS = [
    ['accent2', 'Второй акцент', 'Цвет, в который перетекает акцент в градиентах'],
    ['header', 'Шапка форума', 'Верхняя панель и меню'],
    ['blocks', 'Блоки и посты', 'Цвет «стекла» сообщений и списков'],
    ['border', 'Рамки', 'Контуры блоков и постов'],
    ['buttons', 'Кнопки', 'Кнопка «Ответить» и основные кнопки'],
    ['links', 'Ссылки', 'Ссылки в сообщениях']
];
const Colors = {
    get(s, k) {
        const c = s.colors || {},
            a = s.accent;
        if (c[k]) return c[k];
        // без ручной настройки поверхности слегка окрашены в цвета темы
        const a2 = c.accent2 || a;
        return {
            accent2: a,
            header: this.mix('#0b0c11', a, 0.1),
            blocks: this.mix('#0c0d12', a2, 0.07),
            border: this.mix('#ffffff', a2, 0.45),
            buttons: a,
            links: '#6cb4ff'
        }[k];
    },
    // смешать два #rrggbb, t = доля второго
    mix(x, y, t) {
        const p = h => {
            const v = String(h).replace('#', '');
            const f = v.length === 3 ? v.replace(/./g, '$&$&') : v.slice(0, 6);
            const n = parseInt(f, 16);
            return Number.isNaN(n) ? [128, 128, 128] : [n >> 16, (n >> 8) & 255, n & 255];
        };
        const A = p(x),
            B = p(y);
        return (
            '#' +
            A.map((c, i) =>
                Math.round(c + (B[i] - c) * t)
                    .toString(16)
                    .padStart(2, '0')
            ).join('')
        );
    },
    auto(s, k) {
        return !(s.colors || {})[k];
    }
};
function forumCss(s) {
    const t = s.theme,
        a = s.accent,
        C = k => Colors.get(s, k),
        g = (s.colors || {}).gradients !== false;
    const glass = Math.round(t.glass * 100);
    const light = Perf.light();
    const blur =
        t.blur && !light
            ? `backdrop-filter: blur(${t.blur}px) saturate(1.2); -webkit-backdrop-filter: blur(${t.blur}px) saturate(1.2);`
            : '';
    // blur над анимацией пересчитывается каждый кадр, при живом фоне без него
    const w = t.wall || {},
        gen = w.kind === 'gen' && typeof GENERATORS !== 'undefined' && GENERATORS[w.gen];
    const scene =
        w.kind === 'photo' && t.rotate === 'off' && Store.get('photos', []).some(p => p.id === w.id && p.scene);
    const animated =
        (gen && gen.live && t.liveSpeed > 0 && t.rotate === 'off') || scene || (t.fx && t.fx.effect !== 'none');
    const blockBlur = animated ? '' : blur;
    return `
:root { --vd-acc: ${a}; --vd-acc2: ${C('accent2')}; --vd-head: ${C('header')}; --vd-block: ${C('blocks')}; --vd-border: ${C('border')}; --vd-btn: ${C('buttons')}; --vd-link: ${C('links')};
  --vd-glass: color-mix(in srgb, var(--vd-block) ${glass}%, transparent); --vd-line: color-mix(in srgb, var(--vd-border) ${Colors.auto(s, 'border') ? 9 : 40}%, transparent);
  --vd-edge: ${g ? 'linear-gradient(90deg, transparent, color-mix(in srgb, var(--vd-acc) 70%, transparent) 30%, color-mix(in srgb, var(--vd-acc2) 70%, transparent) 70%, transparent)' : 'linear-gradient(90deg, transparent, color-mix(in srgb, var(--vd-acc) 60%, transparent), transparent)'}; }
#vd-wall::after { content: ""; position: absolute; inset: 0; z-index: 2; background: linear-gradient(180deg, rgba(5,6,9,${Math.min(0.95, t.dim + 0.1)}), rgba(5,6,9,${t.dim}) 30%, rgba(5,6,9,${Math.min(0.95, t.dim + 0.15)})); }
${t.grain ? `#vd-wall::before { content: ""; position: absolute; inset: 0; z-index: 3; opacity: .07; background-image: url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }` : ''}
/* тёмная подложка под фоном: пока картинка проявляется, не мелькает белое полотно браузера */
html { background: #07080b !important; }
body, .p-pageWrapper, .p-body, .p-body-inner, .uix_pageWrapper--fixed, .p-body-main, .p-body-content, .p-body-pageContent { background: transparent !important; }
body { color: #e4e6eb !important; }
a { transition: color .2s; }
/* выделение текста: плотная заливка и белый текст — видно на любом фоне */
::selection { background: color-mix(in srgb, var(--vd-acc) 78%, #1a1b20) !important; color: #fff !important; -webkit-text-fill-color: #fff !important; text-shadow: none !important; }
::-moz-selection { background: color-mix(in srgb, var(--vd-acc) 78%, #1a1b20) !important; color: #fff !important; text-shadow: none !important; }
/* на html: свойства наследуются, а правило «*» пересчитывалось бы для каждого элемента страницы */
html { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--vd-acc) 55%, transparent) transparent; }
::-webkit-scrollbar { width: 9px; height: 9px; }
::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--vd-acc) 50%, transparent); border-radius: 9px; border: 2px solid transparent; background-clip: content-box; }

/* шапка и навигация */
/* меню форума, прилипшее при прокрутке: плотный фон, чтобы темы не просвечивали сквозь надписи */
.p-navSticky.is-sticky, .vd-stuck { background: color-mix(in srgb, var(--vd-head) 96%, #05060a) !important; box-shadow: 0 10px 24px -12px rgba(0,0,0,.85) !important; border-bottom: 1px solid color-mix(in srgb, var(--vd-acc) 30%, transparent) !important; }
.p-navSticky.is-sticky .p-nav, .p-navSticky.is-sticky .p-sectionLinks, .vd-stuck .p-nav, .vd-stuck .p-sectionLinks { background: transparent !important; }
/* верхняя панель модератора: стекло, линия цвета темы, ссылки-плашки */
.p-staffBar { background: color-mix(in srgb, var(--vd-head) 97%, #05060a) !important; border-bottom: 1px solid color-mix(in srgb, var(--vd-acc) 35%, transparent) !important; box-shadow: 0 8px 20px -14px rgba(0,0,0,.8); }
.p-staffBar-inner { min-height: 38px; }
.p-staffBar .p-staffBar-link, .p-staffBar a.p-navgroup-link { border-radius: 8px !important; padding: 5px 10px !important; color: #d6d8de !important; transition: background .15s, color .15s; }
.p-staffBar .p-staffBar-link:hover, .p-staffBar a.p-navgroup-link:hover { background: color-mix(in srgb, var(--vd-acc) 16%, transparent) !important; color: #fff !important; }
.p-staffBar .badge, .p-staffBar .badgeContainer::after { background: var(--vd-acc) !important; color: #fff !important; border-radius: 6px !important; }
.p-header, .p-nav, .p-sectionLinks, .uix_headerContainer {
  background: ${g ? `linear-gradient(90deg, color-mix(in srgb, var(--vd-head) ${glass}%, transparent), color-mix(in srgb, color-mix(in srgb, var(--vd-head) 80%, var(--vd-acc2)) ${glass}%, transparent))` : `color-mix(in srgb, var(--vd-head) ${glass}%, transparent)`} !important;
  ${blur}
}
.p-nav, .p-header { border-bottom: 1px solid var(--vd-line) !important; ${g ? 'border-image: linear-gradient(90deg, transparent, var(--vd-acc), var(--vd-acc2), transparent) 1 !important;' : ''} }
.p-navEl, .p-navEl-link { border-radius: 10px; transition: background .2s, color .2s; }
.p-navEl.is-selected, .p-navEl.is-selected .p-navEl-link, .tabs-tab.is-active {
  color: #fff !important; background: color-mix(in srgb, var(--vd-acc) 18%, transparent) !important; border-bottom-color: transparent !important;
  box-shadow: inset 0 -2px 0 var(--vd-acc) !important;
}
.p-navEl:hover, .p-navEl-link:hover { background: rgba(255,255,255,.06); }

/* заголовок страницы и хлебные крошки */
.p-title-value { color: #fff !important; text-shadow: 0 2px 18px rgba(0,0,0,.55); letter-spacing: .01em; }
.p-breadcrumbs > li > a, .p-breadcrumbs a {
  display: inline-block; padding: 3px 10px; border-radius: 999px; color: #c9ccd4 !important;
  background: rgba(10,11,15,.35); border: 1px solid var(--vd-line); transition: background .2s, color .2s;
}
.p-breadcrumbs a:hover { color: #fff !important; background: color-mix(in srgb, var(--vd-acc) 22%, transparent); }
.p-breadcrumbs > li:after, .p-breadcrumbs > li:before { opacity: .45; }

/* блоки-карточки */
.block-container, .message, .p-footer, .menu-content, .overlay-content, .memberTooltip, .p-body-sidebar .block-container, .blockMessage, .block-filterBar, .uix_extendedFooter {
  background-color: var(--vd-glass) !important;
  ${blockBlur}
}
/* подложки темы форума, иначе поверх стекла серые плашки */
.node-body, .node-main, .node-extra, .node-stats, .node-meta, .structItem-cell, .block-body, .block-row, .block-footer, .blockLink, .contentRow, .alert, .p-footer-inner, .p-footer-row, .p-footer-copyright, .uix_extendedFooter .pageContent, .uix_extendedFooterRow, .uix_extendedFooter .block-body { background-color: transparent !important; }
.blockLink { border-radius: 10px; transition: background .2s, color .2s; }
.blockLink:hover { background-color: color-mix(in srgb, var(--vd-acc) 10%, transparent) !important; }
.blockLink.is-selected { color: #fff !important; background-color: color-mix(in srgb, var(--vd-acc) 16%, transparent) !important; box-shadow: inset 3px 0 0 var(--vd-acc); }
.alert.is-unread, .block-row.is-unread { background-color: color-mix(in srgb, var(--vd-acc) 8%, transparent) !important; }
/* поиск в шапке */
.uix_searchBar input, .uix_searchBarInner, .uix_searchForm, .p-header-search input, input.input--search, input[type="search"] {
  background-color: rgba(8,9,13,.4) !important; border: 1px solid var(--vd-line) !important; border-radius: 12px !important; color: #eef0f4 !important;
}
.block-container, .message, .blockMessage {
  border: 1px solid var(--vd-line) !important; border-radius: 16px !important;
  background-image: var(--vd-edge), radial-gradient(120% 140px at 0 0, color-mix(in srgb, var(--vd-acc) 9%, transparent), transparent), linear-gradient(180deg, rgba(255,255,255,.03), rgba(255,255,255,0) 120px) !important;
  background-size: 100% 1px, auto, auto !important; background-repeat: no-repeat !important; background-position: top, 0 0, 0 0 !important;
  box-shadow: 0 24px 50px -28px rgba(0,0,0,.8), inset 0 1px 0 rgba(255,255,255,.05) !important;
}
.block-header, .block-minorHeader, .block-filterBar, .block-tabHeader {
  background: linear-gradient(90deg, color-mix(in srgb, var(--vd-acc) 13%, transparent), color-mix(in srgb, var(--vd-acc2) 4%, transparent) 55%, transparent) !important; border-bottom: 1px solid var(--vd-line) !important; color: #f1f2f5 !important;
  box-shadow: inset 3px 0 0 var(--vd-acc) !important;
}
.block-filterBar { font-size: 11.5px !important; }
/* подвал: у блоков свои значки слева — полоса и отступы не должны на них наезжать */
.uix_extendedFooter .block-minorHeader { box-shadow: none !important; padding-left: 16px !important; padding-right: 16px !important; }
.uix_extendedFooter .block-row, .uix_extendedFooter .blockLink { padding-left: 16px !important; padding-right: 16px !important; }

/* разделы и темы */
.node, .structItem { background: transparent !important; border-color: var(--vd-line) !important; transition: background .2s; }
.node:hover, .structItem:hover { background: color-mix(in srgb, var(--vd-acc) 7%, transparent) !important; }
.node-icon i {
  display: inline-grid !important; place-items: center; width: 42px; height: 42px; border-radius: 13px; font-size: 20px !important; line-height: 1 !important;
  color: color-mix(in srgb, var(--vd-acc) 55%, #fff) !important;
  background: linear-gradient(140deg, color-mix(in srgb, var(--vd-acc) 26%, transparent), color-mix(in srgb, var(--vd-acc2) 12%, transparent)) !important;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--vd-acc) 38%, transparent), 0 8px 22px -10px var(--vd-acc) !important;
}
.node--read .node-icon i { color: #8a8e99 !important; background: rgba(255,255,255,.045) !important; box-shadow: inset 0 0 0 1px rgba(255,255,255,.07) !important; }
.node-title a, .structItem-title a { color: #f3f4f7 !important; font-weight: 700; }
.node-title a:hover, .structItem-title a:hover { color: color-mix(in srgb, var(--vd-acc) 70%, #fff) !important; }
.node-stats, .node-extra-date, .structItem-minor, .structItem-cell--meta, .structItem-cell--latest { color: #a3a7b2 !important; }
.structItem.is-sticky, .structItem--sticky { border-left: 0 !important; box-shadow: inset 3px 0 0 var(--vd-acc); background: color-mix(in srgb, var(--vd-acc) 5%, transparent) !important; }
.structItem.is-unread .structItem-title a, .node--unread .node-title a { text-shadow: 0 0 18px color-mix(in srgb, var(--vd-acc) 35%, transparent); }
.node:hover .node-icon i { transform: translateY(-1px) scale(1.04); transition: transform .25s; }

/* префиксы */
.label {
  --l: #8b8f9a; border-radius: 999px !important; padding: 2px 10px !important; font-weight: 700 !important; letter-spacing: .01em;
  background: color-mix(in srgb, var(--l) 24%, rgba(12,13,17,.55)) !important; color: color-mix(in srgb, var(--l) 35%, #fff) !important;
  border: 1px solid color-mix(in srgb, var(--l) 55%, transparent) !important; box-shadow: 0 0 14px -4px color-mix(in srgb, var(--l) 70%, transparent);
}
.label--red { --l: #ff4b4b; } .label--orange { --l: #ff9a1f; } .label--yellow { --l: #ffd23f; } .label--green, .label--lightGreen { --l: #35d07f; }
.label--olive { --l: #a3c43a; } .label--blue, .label--royalBlue { --l: #4f8dff; } .label--skyBlue { --l: #3fc6ff; } .label--purple { --l: #a970ff; }
.label--gray, .label--silver { --l: #9aa0ab; } .label--primary, .label--accent { --l: var(--vd-acc); }

/* аватары, ники, плашки */
.avatar { border-radius: 50% !important; box-shadow: 0 0 0 2px rgba(255,255,255,.08); }
.message-avatar .avatar, .memberHeader-avatar .avatar { box-shadow: 0 0 0 3px var(--vd-glass), 0 0 0 5px color-mix(in srgb, var(--vd-acc) 75%, transparent), 0 10px 30px -8px color-mix(in srgb, var(--vd-acc) 60%, transparent) !important; }
.userBanner { border-radius: 999px !important; padding: 2px 10px !important; letter-spacing: .04em; box-shadow: 0 6px 16px -8px rgba(0,0,0,.8); }
.userTitle { color: #a8acb7 !important; }

/* посты */
.message-cell--user, .message-userArrow { background: linear-gradient(180deg, color-mix(in srgb, var(--vd-acc) 11%, transparent), color-mix(in srgb, var(--vd-acc2) 4%, transparent) 55%, transparent) !important; border-right: 1px solid var(--vd-line) !important; }
.message-userArrow { display: none !important; }
.message-cell--main, .message-content, .message-inner { background: transparent !important; }
.message-attribution, .message-attribution a { color: #9da1ac !important; border-color: var(--vd-line) !important; }
.message-body, .bbWrapper { color: #e7e9ee; }
.bbWrapper a, .bbWrapper a:visited { color: ${Colors.auto(s, 'links') ? 'color-mix(in srgb, var(--vd-acc) 45%, #8cc4ff)' : 'var(--vd-link)'} !important; }
.bbCodeBlock {
  border-radius: 12px !important; border: 1px solid var(--vd-line) !important; border-left: 3px solid var(--vd-acc) !important;
  background: rgba(8,9,13,.35) !important; overflow: hidden;
}
.bbCodeBlock-title { background: color-mix(in srgb, var(--vd-acc) 10%, transparent) !important; color: #d6d8de !important; font-weight: 700; }
.bbCodeBlock-content { background: transparent !important; }
/* цитата в поле ответа (редактор форума) — в цветах интерфейса, а не светлым блоком */
.fr-element blockquote, .fr-view blockquote { background: color-mix(in srgb, var(--vd-acc) 9%, rgba(255,255,255,.03)) !important; border: 0 !important; border-left: 3px solid var(--vd-acc) !important; border-radius: 8px !important; color: #d6d8de !important; padding: 8px 12px !important; margin: 6px 0 !important; }
.fr-element blockquote *, .fr-view blockquote * { color: inherit !important; background: transparent !important; }
.fr-element blockquote::before, .fr-view blockquote::before { color: var(--vd-acc) !important; font-weight: 700 !important; background: transparent !important; }
.message-footer, .message-actionBar, .actionBar-action { color: #9da1ac !important; }
.actionBar-action:hover, .message-footer a:hover { color: color-mix(in srgb, var(--vd-acc) 70%, #fff) !important; }

/* кнопки, пагинация, поля */
.button, a.button, .button.button--link, .pageNav-page, .pageNav-jump {
  border-radius: 10px !important; background: rgba(255,255,255,.06) !important; border: 1px solid var(--vd-line) !important; color: #eef0f4 !important;
  transition: background .2s, transform .2s, box-shadow .2s;
}
.button:hover, .pageNav-page:hover, .pageNav-jump:hover { background: rgba(255,255,255,.11) !important; transform: translateY(-1px); }
.button--primary, .button.button--cta, .pageNav-page--current, .pageNav-page.pageNav-page--current {
  background: ${g ? 'linear-gradient(135deg, var(--vd-btn), var(--vd-acc2))' : 'var(--vd-btn)'} !important; border-color: transparent !important; color: #fff !important;
  box-shadow: 0 10px 24px -10px var(--vd-btn) !important;
}
.input, .fr-box, .fr-toolbar, textarea.input, select.input, .inputGroup .input {
  background-color: rgba(8,9,13,.45) !important; border-color: var(--vd-line) !important; color: #eef0f4 !important;
}
.input, .fr-box { border-radius: 12px !important; }
/* склеенные поля: префикс темы + заголовок, поиск + кнопка */
.inputGroup-text, .inputGroup .inputGroup-text {
  background-color: rgba(8,9,13,.45) !important; border: 1px solid var(--vd-line) !important; color: #eef0f4 !important; border-radius: 12px !important;
}
.inputGroup.inputGroup--joined > * { border-radius: 0 !important; }
.inputGroup.inputGroup--joined > :first-child { border-top-left-radius: 12px !important; border-bottom-left-radius: 12px !important; }
.inputGroup.inputGroup--joined > :last-child { border-top-right-radius: 12px !important; border-bottom-right-radius: 12px !important; }
.inputGroup--joined > .inputGroup-text + .input, .inputGroup--joined > .input + .inputGroup-text { border-left-width: 0 !important; }
.inputGroup-text .label { margin: 0 !important; }
.structItem--quickCreate, .structItem--quickCreate .structItem-cell { background: transparent !important; }
/* без overflow:hidden: иначе выпадающие меню редактора (размер, цвет) обрезаются */
.fr-box .fr-toolbar { border-top-left-radius: 12px !important; border-top-right-radius: 12px !important; }
.block-container > :first-child, .message-inner > :first-child { border-top-left-radius: 16px; border-top-right-radius: 16px; }
.block-container > :last-child { border-bottom-left-radius: 16px; border-bottom-right-radius: 16px; }
.message-cell--user { border-top-left-radius: 16px; border-bottom-left-radius: 16px; }
/* «Поделиться» и прочие блоки после постов не прилипают */
.blockMessage, .block-outer--after, .shareButtons { margin-top: 14px !important; }
/* меню на телефоне (выезжает слева): прозрачное стекло, пункты — кнопки в стиле тем */
.offCanvasMenu-content {
  background: linear-gradient(180deg, color-mix(in srgb, var(--vd-acc) 12%, transparent), transparent 260px), var(--vd-glass) !important;
  backdrop-filter: blur(22px) saturate(1.4) !important; -webkit-backdrop-filter: blur(22px) saturate(1.4) !important;
  border-right: 1px solid var(--vd-line) !important; box-shadow: 18px 0 50px -20px rgba(0,0,0,.8) !important; color: #eef0f4 !important;
}
.offCanvasMenu-header { background: transparent !important; border-bottom: 1px solid var(--vd-line) !important; color: #f1f2f5 !important; font-weight: 700 !important; }
.offCanvasMenu-list, .offCanvasMenu-subList, .offCanvasMenu-link, .offCanvasMenu-installBanner, .offCanvasMenu-row, .offCanvasMenu-separator { background: transparent !important; border-color: transparent !important; color: #e8eaef !important; }
.offCanvasMenu-list { padding: 8px 0 !important; }
.offCanvasMenu-linkHolder {
  margin: 6px 10px !important; border-radius: 12px !important; border: 1px solid var(--vd-line) !important;
  background: rgba(255,255,255,.045) !important; transition: background .2s, border-color .2s;
}
.offCanvasMenu-linkHolder:hover { background: color-mix(in srgb, var(--vd-acc) 12%, rgba(255,255,255,.04)) !important; }
.offCanvasMenu-linkHolder.is-selected { background: color-mix(in srgb, var(--vd-acc) 20%, transparent) !important; border-color: color-mix(in srgb, var(--vd-acc) 55%, transparent) !important; box-shadow: inset 3px 0 0 var(--vd-acc) !important; }
.offCanvasMenu-subList { margin: 0 10px 6px 26px !important; padding: 0 !important; }
.offCanvasMenu-subList .offCanvasMenu-link { margin: 4px 0 !important; padding: 9px 14px !important; border-radius: 10px !important; border: 1px solid var(--vd-line) !important; background: rgba(255,255,255,.03) !important; font-size: .95em; }
.offCanvasMenu-subList .offCanvasMenu-link:hover { background: color-mix(in srgb, var(--vd-acc) 12%, transparent) !important; }
.offCanvasMenu-link i, .offCanvasMenu-link .fa, .offCanvasMenu-link svg, .offCanvasMenu-splitToggle { color: color-mix(in srgb, var(--vd-acc) 60%, #fff) !important; }
.offCanvasMenu-installBanner, .offCanvasMenu-row:last-child { border-top: 1px solid var(--vd-line) !important; }
.offCanvasMenu .button, .offCanvasMenu-installBanner .button {
  background: color-mix(in srgb, var(--vd-acc) 85%, #000) !important; border: 0 !important; border-radius: 12px !important; color: #fff !important; font-weight: 700 !important;
  box-shadow: 0 8px 22px -10px color-mix(in srgb, var(--vd-acc) 80%, transparent) !important;
}
.offCanvasMenu-backdrop { background: rgba(0,0,0,.35) !important; }
/* телефон: карточки ровно по краям, текст не прилипает к рамке, блоки боковой колонки не налезают друг на друга */
@media (max-width: 760px) {
  .block-container, .blockMessage, .shareButtons { margin-left: 0 !important; margin-right: 0 !important; }
  .p-body-sidebar .block, .p-body-sidebar .uix_sidebarInner > .block { margin: 0 0 12px !important; }
  .p-body-sidebar .block-container { overflow: hidden; }
  .block-minorHeader, .block-header { margin: 0 !important; padding-left: 16px !important; padding-right: 16px !important; }
  .p-body-sidebar .block-body { padding: 0 !important; }
  .p-body-sidebar .block-row, .p-body-sidebar .block-footer { padding-left: 16px !important; padding-right: 16px !important; }
  .p-body-sidebar .block-row { padding-top: 10px !important; padding-bottom: 12px !important; }
  .p-body-sidebar .blockLink { padding: 10px 16px !important; margin: 0 !important; border-radius: 0 !important; }
  .p-body-sidebar .block-body > .blockLink + .blockLink { border-top: 1px solid var(--vd-line) !important; }
  .shareButtons { padding: 12px 16px !important; border-radius: 16px !important; }
  .block-outer, .block-outer--after { padding-left: 0 !important; padding-right: 0 !important; }
  /* место внизу под кнопки «наверх» и VERDICT */
  .p-footer { padding-bottom: 70px !important; }
  body { padding-bottom: 72px !important; }
}
/* тема форума красит полосу инструментов серым более точным селектором — перебиваем */
html body .fr-toolbar, html body .fr-box .fr-toolbar, html body .fr-box.fr-basic .fr-toolbar.fr-top, html body .fr-box.fr-basic .fr-toolbar { background: rgba(255,255,255,.03) !important; }
html body .fr-box.fr-basic .fr-wrapper, html body .fr-box .fr-second-toolbar { background: transparent !important; }
.input:focus, .fr-box.fr-focus, .input.is-focused { border-color: color-mix(in srgb, var(--vd-acc) 70%, transparent) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--vd-acc) 22%, transparent) !important; }

/* меню и подсказки */
.menu-content, .overlay-content, .memberTooltip, .tooltip-content, .menu-content .menu-row, .menu-content .menu-header, .menu-content .menu-footer { background-color: color-mix(in srgb, var(--vd-block) ${Math.round(t.menuGlass * 100)}%, transparent) !important; }
.menu-content, .overlay-content, .memberTooltip, .tooltip-content { ${light || animated ? '' : 'backdrop-filter: blur(18px) saturate(1.3) !important; -webkit-backdrop-filter: blur(18px) saturate(1.3) !important;'} border-radius: 14px !important; border: 1px solid var(--vd-line) !important; box-shadow: 0 30px 60px -20px rgba(0,0,0,.85) !important; }
.menu-header { background: color-mix(in srgb, var(--vd-acc) 12%, transparent) !important; }
.menu-linkRow:hover, .menu-row:hover { background: color-mix(in srgb, var(--vd-acc) 12%, transparent) !important; }

${
    light
        ? `/* экономный режим: без больших теней */
.block-container, .message, .blockMessage { box-shadow: none !important; }
.node-icon i, .message-avatar .avatar, .memberHeader-avatar .avatar { box-shadow: none !important; }`
        : ''
}
/* подвал */
.p-footer { border-top: 1px solid var(--vd-line) !important; border-radius: 0 !important; background-image: var(--vd-edge) !important; background-size: 100% 1px !important; background-repeat: no-repeat !important; }
`;
}

// один разобранный лист стилей на все теневые корни (панели, окно настроек, автограф), а не копия в каждом
let uiSheet = null;
function uiStyles(root) {
    try {
        if (!uiSheet) {
            uiSheet = new CSSStyleSheet();
            uiSheet.replaceSync(UI_CSS);
        }
        root.adoptedStyleSheets = [uiSheet];
        return '';
    } catch {
        return `<style>${UI_CSS}</style>`;
    }
}

// интерфейс
// общий shadow root для попапов, модалок и тостов
const Layer = {
    _root: null,
    root() {
        if (this._root && this._root.host.isConnected) return this._root;
        const host = document.createElement('div');
        host.id = 'vd-layer';
        document.documentElement.appendChild(host);
        this._root = host.attachShadow({ mode: 'open' });
        this._root.innerHTML = `${uiStyles(this._root)}<div class="v-root"><div class="toasts"></div></div>`;
        applyAccent(this._root.querySelector('.v-root'));
        return this._root;
    },
    el() {
        return this.root().querySelector('.v-root');
    },
    add(node) {
        this.el().appendChild(node);
        return node;
    }
};
function applyAccent(el) {
    const a = Settings.get().accent;
    el.style.setProperty('--acc', a);
    el.style.setProperty('--acc-a', U.hexA(a, 0.16));
    el.style.setProperty('--acc2', Colors.get(Settings.get(), 'accent2'));
    el.style.setProperty('--ui-alpha', Settings.get().theme.menuGlass);
}
Bus.on('settings', () => {
    if (Layer._root) applyAccent(Layer.el());
    document
        .querySelectorAll('.vd-bar-host')
        .forEach(h => h.shadowRoot && applyAccent(h.shadowRoot.querySelector('.v-root')));
});

function toast(text, kind = 'ok', action) {
    const map = {
        ok: ['check', '#2fbf71'],
        err: ['x', '#e5484d'],
        info: ['spark', 'var(--acc)'],
        wait: ['clock', '#f5a524']
    };
    const [ic, c] = map[kind] || map.ok;
    const t = U.h(
        `<div class="toast"><span class="vic" style="--c:${c}">${icon(ic, 13)}</span><span>${U.esc(text)}</span>${action ? `<button class="toast-act">${U.esc(action.label)}</button>` : ''}${action && action.later ? `<button class="toast-later">Позже</button>` : ''}</div>`
    );
    if (action)
        t.querySelector('.toast-act').onclick = () => {
            action.run();
            t.remove();
        };
    if (action && action.later)
        t.querySelector('.toast-later').onclick = () => {
            action.later();
            t.remove();
        };
    Layer.root().querySelector('.toasts').appendChild(t);
    // важное уведомление висит, пока не ответишь
    if (action && action.sticky) return t;
    setTimeout(
        () => {
            t.style.transition = 'opacity .3s';
            t.style.opacity = '0';
            setTimeout(() => t.remove(), 300);
        },
        kind === 'err' || action ? 5000 : 2600
    );
    return t;
}

function verdictOf(item) {
    return VERDICTS[item.verdict] || VERDICTS.none;
}
function vicon(v, sm) {
    const V = VERDICTS[v] || VERDICTS.none;
    return `<span class="vic ${sm ? 'sm' : ''}" style="--c:${V.color}">${icon(V.icon, sm ? 11 : 13)}</span>`;
}

// предпросмотр «как увидит игрок»
function postPreview(bb, verdict) {
    const look = ForumLook.get();
    const st = verdict && Settings.get().status.map[verdict];
    const V = VERDICTS[verdict];
    const status =
        st && Settings.get().status.apply
            ? `<div class="xf-status"><span class="xf-label" style="--c:${V.color}">${U.esc(V.label)}</span>
                 <span class="xf-title">${U.esc(Page.title() || 'Название темы')}</span>
                 <span class="muted">${st.open ? 'открыта' : 'закрыта'}${st.sticky ? ' · закреплена' : ''}</span></div>`
            : '';
    const style = [
        look.font && `font-family:${look.font}`,
        look.size && `font-size:${look.size}`,
        look.line && `line-height:${look.line}`,
        look.color && `color:${look.color}`,
        look.bg && `background:${look.bg}`
    ]
        .filter(Boolean)
        .join(';');
    return `${status}<div class="xf-body" style="${U.esc(style)}">${BB.render(bb)}</div>`;
}

// что сделает передача: какой префикс, закроет ли и закрепит ли тему (по настройкам статусов)
function forwardSub(v, title) {
    const cfg = Settings.get().status.map[v];
    if (!cfg) return 'префикс не настроен';
    const name = PREFIX_NAMES[cfg.prefix] || '#' + cfg.prefix;
    // префикс называется как адресат — не повторяем
    const bits = name === title ? ['только префикс'] : [`префикс «${name}»`];
    if (!cfg.open) bits.push('закроет');
    if (cfg.sticky) bits.push('закрепит');
    return bits.join(' · ');
}

function itemRow(item, pack, opts = {}) {
    const plain = String(item.text || '')
        .replace(/\{cursor\}/g, '')
        .replace(/\[[^\]]+\]/g, '')
        .replace(/\n+/g, ' ')
        .trim();
    const fit = opts.fit;
    const badge = fit && fit.strong ? '<span class="fit-b" title="Рекомендуем">★</span>' : '';
    if (opts.sub === '')
        return U.h(`<button class="item compact ${item.now ? 'now' : ''}" style="--c:${item.color || verdictOf(item).color}" ${item.now ? 'title="Сейчас у темы"' : ''}>
        ${vicon(item.verdict, true)}<span class="t"><b>${U.esc(item.title)}</b></span>${item.now ? `<span class="now-mark">${icon('check', 14)}</span>` : ''}</button>`);
    return U.h(`<button class="item ${fit ? 'fit' + (fit.strong ? ' rec' : '') : ''}" style="--c:${verdictOf(item).color}" ${fit ? `title="${U.esc(fit.why)}"` : ''}>
        ${vicon(item.verdict, true)}
        <span class="t"><b>${badge}${U.esc(item.title)}</b><small>${U.esc(opts.sub || (fit ? fit.why : '') || (TRANSFER_VERDICTS.includes(item.verdict) ? forwardSub(item.verdict) : plain || 'Свой текст'))}</small></span>
        ${item.key ? `<span class="kbd">/${U.esc(item.key)}</span>` : ''}
        ${opts.canEdit ? `<span class="edit" title="Изменить текст ответа">${icon('edit', 14)}</span>` : ''}
        ${opts.canHide ? `<span class="hide" title="Скрыть ответ (вернуть: Настройки › Должность)">${icon('eyeOff', 14)}</span>` : ''}
        ${opts.noBolt ? '' : `<span class="bolt" title="Отправить сразу (ответ + статус)">${icon('bolt', 14)}</span>`}
    </button>`);
}

// выбор ответа
const FIT_GROUP = 'Подходит к этой теме';
// поиск: точный шорткод > начало шорткода > слово в названии > нечёткое совпадение; свой раздел выше
function searchScore(q, e, local) {
    const qq = U.norm(q).replace(/^\//, ''),
        key = U.norm(e.item.key || ''),
        title = U.norm(e.item.title);
    let s = U.fuzzy(qq, `${e.item.title} ${e.item.key || ''} ${verdictOf(e.item).label} ${e.pack.name}`);
    if (key && key === qq) s = 1000;
    else if (key && key.startsWith(qq)) s = Math.max(s, 600);
    else if (title.startsWith(qq) || title.includes(' ' + qq)) s = Math.max(s, 300);
    if (s > 0 && local && local(e)) s += 100;
    return s;
}
// opts: title, color, iconName, entries [{item, pack}], group ('pack' | 'verdict'), ctx(),
//       onPick(item, instant), onStatusOnly, onHide, onEscape, search, solo, subOf(entry)
function buildPicker(opts) {
    const node = U.h(`<div class="picker ${opts.solo ? 'solo' : ''}" style="--c:${opts.color || 'var(--acc)'}">
        <div class="pk-list">
          ${
              opts.title
                  ? `<div class="pk-head"><span class="vic" style="--c:${opts.color}">${icon(opts.iconName || 'spark', 13)}</span><span class="ttl">${U.esc(opts.title)}</span><span class="spacer"></span>
            ${opts.onStatusOnly ? `<button class="lnk" data-a="status" title="Сменить статус темы, ничего не отвечая">${icon('bolt', 12)}только статус</button>` : ''}</div>`
                  : ''
          }
          ${opts.search ? `<label class="pk-search">${icon('search', 15)}<input placeholder="${U.esc(opts.placeholder || 'Поиск…')}"><span class="kbd">Esc</span></label>` : ''}
          <div class="pk-items"></div>
          ${opts.solo ? '' : '<div class="pk-foot"><span>Клик — вставить</span><span>⚡ / Shift — отправить сразу</span></div>'}
        </div>
        ${
            opts.solo
                ? ''
                : `<div class="pk-prev"><div class="pk-prev-head">${icon('eye', 13)}Как увидит игрок</div><div class="pk-prev-body"></div>
          <div class="pk-actions"><button class="btn" data-a="ins">${icon('pen', 14)}Вставить</button><button class="btn pri" data-a="send">${icon('send', 14)}Отправить</button></div></div>`
        }
    </div>`);
    const list = node.querySelector('.pk-items'),
        prev = node.querySelector('.pk-prev-body'),
        input = node.querySelector('.pk-search input');
    let shown = [],
        sel = 0;
    const select = i => {
        const rows = list.querySelectorAll('.item');
        if (!rows.length) {
            if (prev) prev.innerHTML = '<div class="muted">Ничего не нашлось</div>';
            return;
        }
        sel = (i + rows.length) % rows.length;
        rows.forEach((r, k) => r.classList.toggle('sel', k === sel));
        rows[sel].scrollIntoView({ block: 'nearest' });
        const e = shown[sel];
        if (prev && e) {
            node.style.setProperty('--c', verdictOf(e.item).color);
            prev.innerHTML = TRANSFER_VERDICTS.includes(e.item.verdict)
                ? `<div class="muted" style="padding:10px 2px">Ответ в тему не пишется — теме ставится префикс. ${U.esc(forwardSub(e.item.verdict))}.</div>`
                : postPreview(Answer.build(e.item, opts.ctx ? opts.ctx() : {}), e.item.verdict);
        }
    };
    const draw = () => {
        const q = input ? input.value.trim() : '';
        shown = q
            ? opts.entries
                  .map(e => ({ e, s: searchScore(q, e, opts.local) }))
                  .filter(x => x.s > 0)
                  .sort((a, b) => b.s - a.s)
                  .map(x => x.e)
            : opts.mark
              ? Picker.byFit(opts.entries, opts.mark)
              : opts.entries.slice();
        list.innerHTML = '';
        let lastGroup = null;
        shown.forEach((e, i) => {
            const fit = opts.mark && opts.mark(e);
            const g =
                fit && opts.group !== 'none'
                    ? FIT_GROUP
                    : opts.group === 'pack'
                      ? e.pack.name
                      : opts.group === 'verdict'
                        ? verdictOf(e.item).label
                        : lastGroup === FIT_GROUP
                          ? 'Остальные'
                          : null;
            if (g && g !== lastGroup && !q) {
                list.appendChild(U.h(`<div class="group-title">${U.esc(g)}</div>`));
                lastGroup = g;
            }
            const row = itemRow(e.item, e.pack, {
                sub: opts.subOf ? opts.subOf(e) : null,
                fit,
                canHide: !!opts.onHide,
                canEdit: !!opts.onEdit,
                noBolt: opts.solo
            });
            row.addEventListener('mouseenter', () => select(i));
            row.addEventListener('click', ev => {
                if (ev.target.closest('.edit')) {
                    opts.onEdit(e.item, e.pack);
                    return;
                }
                if (ev.target.closest('.hide')) {
                    opts.entries = opts.entries.filter(x => x !== e);
                    opts.onHide(e.item);
                    draw();
                    return;
                }
                opts.onPick(e.item, !!ev.target.closest('.bolt') || ev.shiftKey);
            });
            list.appendChild(row);
        });
        if (!shown.length)
            list.innerHTML = `<div class="group-title">${q ? 'Ничего не нашлось' : 'Пока пусто, свой ответ можно добавить в настройках'}</div>`;
        select(0);
    };
    const s = node.querySelector('[data-a="status"]');
    if (s) s.onclick = () => opts.onStatusOnly();
    const ins = node.querySelector('[data-a="ins"]'),
        send = node.querySelector('[data-a="send"]');
    if (ins) ins.onclick = () => shown[sel] && opts.onPick(shown[sel].item, false);
    if (send) send.onclick = () => shown[sel] && opts.onPick(shown[sel].item, true);
    if (input) {
        input.addEventListener('input', draw);
        input.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                select(sel + (e.key === 'ArrowDown' ? 1 : -1));
            } else if (e.key === 'Enter' && shown[sel]) {
                e.preventDefault();
                opts.onPick(shown[sel].item, e.shiftKey);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                opts.onEscape && opts.onEscape();
            }
        });
    }
    draw();
    return { node, focus: () => input && input.focus() };
}

const Picker = {
    cur: null,
    // подходящие наверх, рекомендованные первыми
    byFit(entries, mark) {
        const rank = e => {
            const m = mark(e);
            return m ? (m.strong ? 0 : 1) : 2;
        };
        // среди «похожих» выше те, у кого совпадение весомее (в сути жалобы, в заголовке, несколько раз)
        const score = e => {
            const m = mark(e);
            return (m && m.score) || 0;
        };
        return entries
            .map((e, i) => ({ e, r: rank(e), s: score(e), i }))
            .sort((a, b) => a.r - b.r || b.s - a.s || a.i - b.i)
            .map(x => x.e);
    },
    close() {
        if (this.cur) {
            this.cur.node.remove();
            this.cur.anchor && this.cur.anchor.classList.remove('open');
        }
        this.cur = null;
    },
    open(anchor, opts) {
        if (this.cur && this.cur.anchor === anchor) {
            if (this._focus && this.cur.focus) this.cur.focus();
            return;
        }
        this.close();
        const p = buildPicker(
            Object.assign({ onEscape: () => this.close() }, opts, {
                onPick: (item, instant) => {
                    this.close();
                    opts.onPick(item, instant);
                },
                onStatusOnly: opts.onStatusOnly
                    ? () => {
                          this.close();
                          opts.onStatusOnly();
                      }
                    : null
            })
        );
        const node = Layer.add(p.node),
            rect = anchor.getBoundingClientRect();
        const w = node.offsetWidth,
            h = node.offsetHeight;
        // под кнопкой или над ней, где больше места; если не влезает, ужимаем, но кнопку не закрываем
        const below = innerHeight - rect.bottom - 16,
            above = rect.top - 16;
        let top;
        if (h <= below) top = rect.bottom + 8;
        else if (h <= above) top = rect.top - h - 8;
        else {
            const room = Math.max(220, Math.max(below, above));
            node.style.height = room + 'px';
            top = below >= above ? rect.bottom + 8 : Math.max(8, rect.top - room - 8);
        }
        node.style.left = Math.max(10, Math.min(rect.left, innerWidth - w - 10)) + 'px';
        node.style.top = top + 'px';
        anchor.classList.add('open');
        this.cur = { node, anchor, focus: p.focus };
        this._openedAt = Date.now();
        // на телефоне фокус открыл бы клавиатуру, страница прокрутится и список сразу закроется
        if (this._focus && !this._touch) p.focus();
        node.addEventListener('mouseleave', () => this._armClose());
        node.addEventListener('mouseenter', () => this._cancelClose());
    },
    _armClose() {
        clearTimeout(this._t);
        // на телефоне после касания браузер шлёт mouseleave, список закрываться не должен
        if (Settings.get().openOn === 'click' || this._touch) return;
        // не закрываем, пока пользователь печатает в поиске
        this._t = setTimeout(() => {
            const a = this.cur && this.cur.node.querySelector('.pk-search input');
            if (a && a.value) return;
            this.close();
        }, 360);
    },
    _cancelClose() {
        clearTimeout(this._t);
    }
};
// при прокрутке список закрывается, иначе он висит отдельно от кнопки
addEventListener('scroll', () => Picker.cur && Date.now() - (Picker._openedAt || 0) > 600 && Picker.close(), { passive: true });
addEventListener('pointerdown', e => (Picker._touch = e.pointerType === 'touch'), true);
// клик мимо открытого списка закрывает его
addEventListener(
    'mousedown',
    e => {
        if (!Picker.cur) return;
        const path = e.composedPath();
        if (!path.includes(Picker.cur.node) && !path.includes(Picker.cur.anchor)) Picker.close();
    },
    true
);
document.addEventListener(
    'mousedown',
    e => {
        if (!Picker.cur) return;
        const path = e.composedPath();
        if (!path.includes(Picker.cur.node) && !path.includes(Picker.cur.anchor)) Picker.close();
    },
    true
);
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (Picker.cur) {
        Picker.close();
        return;
    }
    if (!Layer._root) return;
    const scrims = Layer.el().querySelectorAll('.scrim');
    const top = scrims[scrims.length - 1];
    if (top) {
        // окно «Кто ты на сервере?» закрыли Esc — не спрашивать заново на каждой теме
        if (!Settings.get().role && top.querySelector('[data-a="done"]')) safe(() => Access.setRole('ga'));
        top.remove();
        // у окна свой обработчик закрытия («Что нового» запоминает версию)
        if (top.vdOnClose) safe(top.vdOnClose);
        if (SettingsUI.scrim === top) SettingsUI.scrim = null;
    }
});

// панель над редактором
const PRIMARY = ['approve', 'deny', 'review', 'close'];
// «Рассмотрено» живёт под кнопкой «Закрыто»
const CHIP_VERDICTS = { close: ['close', 'watched'] };
const chipVerdicts = v => (CHIP_VERDICTS[v] || [v]).filter(x => x === v || Access.verdictVisible(x));
const FORWARD = ['tech', 'cur', 'zga', 'ga', 'spec', 'kp'];

class ReplyBar {
    constructor(form) {
        this.form = form;
        this.pending = null;
        this.packOverride = Store.get('packOverride:' + (Page.crumbs() || 'x'), null);
        this.mount();
        this.hookSubmit();
        Bus.on('packs', () => this.render());
        Bus.on('settings', () => {
            // должность могла поменять видимые разделы, а от них зависит разбор темы
            this.analysis = Analyzer.run(this.packs());
            this.applyProofs();
            if (!Settings.get().status.apply) this.pending = null;
            this.render();
        });
    }
    // наборы ответов под тему: сначала по разделу самой темы и заголовку, если ничего — по всей цепочке разделов
    foundPacks() {
        const here = Packs.detect(Page.section() + ' ' + Page.title());
        const found = here.length ? here : Packs.detect(Page.crumbs() + ' ' + Page.title());
        // тема одного вида (обменник баллов в разделе агентов поддержки) — только её набор, без соседних по разделу
        const only = found.filter(p => (p.only || p.id === 'points' || p.id === 'unpun') && Packs.detect(Page.title()).includes(p));
        return only.length ? only : found;
    }
    packs() {
        if (this.packOverride) {
            const p = Packs.find(this.packOverride);
            if (p) return [p];
        }
        const found = this.foundPacks();
        const vis = found.filter(p => Access.packVisible(p));
        this.hiddenHere = found.filter(p => !vis.includes(p));
        return vis;
    }
    entries(verdicts) {
        const packs = this.packs(),
            common = Packs.find('common');
        const list = [];
        // ответ из «Общих», который уже есть в разделе (например «Не по форме»), не дублируем
        const own = new Set(packs.flatMap(p => p.items.map(i => i.title)));
        packs.concat(common && !packs.includes(common) && Access.packVisible(common) ? [common] : []).forEach(p =>
            p.items.forEach(item => {
                if (!Access.itemVisible(item)) return;
                if (p === common && !packs.includes(common) && own.has(item.title)) return;
                if (!verdicts || verdicts.includes(item.verdict)) list.push({ item, pack: p });
            })
        );
        return list;
    }
    matchOf(e) {
        if (!Settings.get().hints) return null;
        if (!this._fit) this._fit = new Map();
        if (!this._fit.has(e.item.id)) this._fit.set(e.item.id, Match.of(e.item, e.pack, this.analysis));
        return this._fit.get(e.item.id);
    }
    fits(verdicts) {
        // «Не по форме» есть и в разделе, и в «Общих»
        const seen = new Set();
        return Picker.byFit(
            this.entries(verdicts).filter(e => this.matchOf(e)),
            e => this.matchOf(e)
        ).filter(e => !seen.has(e.item.title) && seen.add(e.item.title));
    }
    mount() {
        const anchor = this.form.querySelector('.fr-box') || Editor.parts(this.form).ta;
        const host = document.createElement('div');
        host.className = 'vd-bar-host';
        (anchor ? anchor.parentNode : this.form).insertBefore(host, anchor || this.form.firstChild);
        this.host = host;
        // на телефоне редактор форума появляется позже панели и встаёт над ней — переносим панель обратно над редактор
        const keepAbove = () => {
            const box = this.form.querySelector('.fr-box');
            if (box && host.isConnected && host.nextElementSibling !== box) box.parentNode.insertBefore(host, box);
        };
        const mo = new MutationObserver(keepAbove);
        mo.observe(this.form, { childList: true, subtree: true });
        setTimeout(() => (mo.disconnect(), keepAbove()), 15000);
        this.shadow = host.attachShadow({ mode: 'open' });
        this.shadow.innerHTML = `${uiStyles(this.shadow)}<div class="v-root"></div>`;
        this.root = this.shadow.querySelector('.v-root');
        applyAccent(this.root);
        // после отрисовки: чтение стилей до неё заставляло браузер пересчитать всю страницу раньше времени
        requestAnimationFrame(() => this.matchEditor());
        this.analysis = Analyzer.run(this.packs());
        this.checkProofs();
        // проверка по правилам раздела: биография, RP-ситуация или неофициальная организация
        // по разделу самой темы (и скрытым для должности наборам тоже), а не по родительским разделам
        const kinds = (this.packOverride ? this.packs() : this.foundPacks()).map(p => p.kind);
        this.checkKind = kinds.includes('rps') ? 'rps' : kinds.includes('org') ? 'org' : kinds.includes('bio') ? 'bio' : RpCheck.kind([]) || (/биограф/i.test(Page.section() + ' ' + Page.title()) ? 'bio' : '');
        this.bio = this.checkKind ? CHECKS[this.checkKind].run() : null;
        this.render();
    }
    // доказательства из темы: открываются ли ссылки (в фоне, по мере ответов сайтов)
    checkProofs() {
        const s = Settings.get(),
            body = Page.firstPost();
        const kinds = new Set(this.packs().map(p => p.kind));
        const tok = (this._proofTok = (this._proofTok || 0) + 1);
        if (!s.hints || s.proofs === false || !body || !['complaint', 'appeal', 'app'].some(k => kinds.has(k))) {
            this.proofs = null;
            return;
        }
        ProofCheck.run(body, res => {
            if (tok !== this._proofTok) return;
            this.proofs = res;
            if (this.root) this.renderHints();
        }).then(res => {
            if (tok !== this._proofTok) return;
            this.proofs = res;
            this.applyProofs();
            if (this.root) this.render();
        });
    }
    // результат проверки — в подсказки ответов («Ссылки не открываются», тайм-коды по длине видео)
    applyProofs() {
        if (!this.analysis || !this.analysis.tags || !this.proofs || this.proofs.some(r => r.state === 'wait')) return;
        const { tags, allShort } = ProofCheck.tags(this.proofs, this.analysis.raw);
        if (allShort) delete this.analysis.tags.timecode;
        Object.assign(this.analysis.tags, tags);
        this.analysis.hints = Object.entries(this.analysis.tags)
            .filter(([, v]) => v.strong)
            .map(([t, v]) => ({ tag: t, why: v.why }));
        this._fit = null;
    }
    ctx() {
        // итоговая строка по разделу темы, даже для ответов из «Общих» и своих паков
        const sec = this.packs().find(p => p.kind && p.kind !== 'any');
        return {
            author: Page.replyTo || Page.author(),
            target: this.analysis && this.analysis.target,
            kind: sec ? sec.kind : '',
            section: sec ? sec.name : ''
        };
    }
    packLabel() {
        const packs = this.packs();
        if (packs.length) return packs.map(p => p.name).join(' + ');
        return this.hiddenHere && this.hiddenHere.length ? 'Раздел скрыт для твоей должности' : 'Раздел не определён';
    }
    // встроенная панель берёт фон, рамку и скругление у панели инструментов редактора форума
    matchEditor() {
        const box = this.form.querySelector('.fr-box') || Editor.parts(this.form).ta;
        const bar = this.form.querySelector('.fr-toolbar') || box;
        if (!box) return;
        const solid = c => (c && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(c) ? c : '');
        const b = getComputedStyle(box),
            t = getComputedStyle(bar);
        const set = (k, v) => v && this.root.style.setProperty(k, v);
        // фон полоски инструментов полупрозрачный и лежит поверх фона самого редактора — берём оба слоя,
        // иначе панель без тёмной подложки выходит серой и не в тон «стеклу»
        const tb = bar !== box ? solid(t.backgroundColor) : '',
            bb = solid(b.backgroundColor);
        // включена тема VERDICT — цвета форума не копируем (тема форума может оставить их серыми): то же стекло, что у поля ответа
        const themed = getComputedStyle(document.documentElement).getPropertyValue('--vd-glass').trim();
        if (themed) {
            this.root.style.setProperty('--host-bg', 'linear-gradient(rgba(255,255,255,.03), rgba(255,255,255,.03)), rgba(8,9,13,.45)');
            this.root.style.setProperty('--host-line', 'var(--vd-line, rgba(255,255,255,.08))');
            this.root.style.setProperty('--host-blur', 'blur(14px) saturate(1.2)');
            set('--host-r', b.borderTopLeftRadius !== '0px' ? b.borderTopLeftRadius : '');
            return;
        }
        set('--host-bg', tb && bb ? `linear-gradient(${tb}, ${tb}), ${bb}` : tb || bb);
        // размытие под панелью — как у редактора
        const blur = b.backdropFilter || b.webkitBackdropFilter;
        if (blur && blur !== 'none') set('--host-blur', blur);
        set('--host-line', solid(b.borderTopColor));
        set('--host-r', b.borderTopLeftRadius !== '0px' ? b.borderTopLeftRadius : '');
    }
    pickerOpts(extra) {
        return Object.assign(
            {
                ctx: () => this.ctx(),
                onPick: (item, instant) => this.pick(item, instant),
                mark: e => this.matchOf(e),
                search: true,
                placeholder: 'Найти причину…',
                onEdit: (item, pack) => {
                    Picker.close();
                    SettingsUI.editItem(item, pack);
                },
                onHide: item => {
                    Access.hideItem(item.id);
                    toast(`Скрыто: ${item.title}`, 'info', { label: 'Вернуть', run: () => Access.showItem(item.id) });
                }
            },
            extra
        );
    }
    render() {
        this._fit = null;
        const packs = this.packs();
        const s = Settings.get();
        // «Показать» в теме запоминается: в длинных темах (обмен баллов и т.п.) прав модератора нет, а отвечать надо
        const forcedHere = (Store.get('forceThreads', []) || []).includes(Page.threadBase());
        this.blocked = s.permCheck && !this.forced && !forcedHere && !Page.canModerate();
        if (this.blocked) {
            this.host.classList.remove('vd-docked');
            // отчёт (норма, доп. репорт) пишут как раз там, где прав модератора нет — кнопка видна и здесь
            this.root.innerHTML = `<div class="no-perm">${icon('lock', 13)}<span>Здесь нет прав модератора, панель скрыта</span><button data-a="force">Показать</button>${Reports.allowed() ? `<button data-a="report" class="vd-rep-btn" title="Норма / доп. репорт — вставить отчёт в это поле">${icon('check', 13)} Норма / доп. репорт</button>` : ''}</div>`;
            const rb = this.root.querySelector('[data-a="report"]');
            if (rb) rb.onclick = () => Reports.open(this.form, undefined, this);
            this.root.querySelector('[data-a="force"]').onclick = () => {
                this.forced = true;
                const list = (Store.get('forceThreads', []) || []).filter(x => x !== Page.threadBase());
                list.push(Page.threadBase());
                Store.set('forceThreads', list.slice(-300));
                this.render();
            };
            return;
        }
        const count = vs => this.entries(vs).length;
        const fitDot = vs => {
            const f = this.fits(vs);
            if (!f.length) return '';
            const rec = f.some(e => this.matchOf(e).strong);
            return `<span class="fit-dot ${rec ? 'rec' : ''}" title="Подходят к этой теме: ${f.length}"></span>`;
        };
        const chip = v =>
            `<button class="chip" data-v="${v}" style="--c:${VERDICTS[v].color}">${vicon(v)}${VERDICTS[v].label}<span class="cnt">${count(chipVerdicts(v))}</span>${fitDot(chipVerdicts(v))}</button>`;
        const freq = this.entries().some(e => Usage.count(e.item.id) > 0);
        const fwTargets = FORWARD.filter(v => Access.verdictVisible(v) && s.status.map[v]);
        const pxStatus = ['approve', 'close', 'deny', 'review', 'watched'].filter(v => Access.verdictVisible(v) && s.status.map[v]);
        const fwChip = `<button class="chip" data-g="forward" style="--c:#3aa0ff" title="Префикс темы: статус или передача — без ответа"><span class="vic" style="--c:#3aa0ff">${icon('tag', 13)}</span>Префикс${icon('down', 12).replace('class="vi"', 'class="vi down"')}</button>`;
        const docked = Settings.get().barStyle !== 'card';
        this.host.classList.toggle('vd-docked', docked);
        this.root.innerHTML = `<div class="bar ${docked ? 'docked' : 'edge'}">
            <div class="bar-row">
              <div class="verdicts">
              ${PRIMARY.filter(v => Access.verdictVisible(v))
                  .map(chip)
                  .join('')}
              ${Page.isThread() ? fwChip : ''}
              ${count(['none']) ? `<button class="chip ghost" data-v="none" style="--c:${VERDICTS.none.color}">${vicon('none')}Свой текст</button>` : ''}
              ${freq ? `<button class="chip ghost" data-g="freq" style="--c:var(--acc)"><span class="vic" style="--c:var(--acc)">${icon('star', 13)}</span>Частые</button>` : ''}
              <button class="vmore" tabindex="-1" aria-hidden="true" title="Ещё ответы">${icon('down', 14)}</button>
              </div>
              <span class="tools">
                ${this.rulesKind() ? `<button class="icon-btn" data-a="rules" title="Действующие правила">${icon('book')}</button>` : ''}
                ${Reports.allowed() ? `<button class="icon-btn vd-rep-btn" data-a="report" title="Норма / доп. репорт — вставить отчёт в это поле">${icon('check')}</button>` : ''}
                <button class="icon-btn acc" data-a="idea" title="Предложить идею разработчику">${icon('bulb')}</button>
                <button class="icon-btn" data-a="search" title="Поиск ответа (Ctrl+K)">${icon('search')}</button>
                <button class="icon-btn" data-a="settings" title="Настройки VERDICT (Alt+V)">${icon('gear')}</button>
              </span>
            </div>
            <div class="bar-row hints-row"></div>
        </div>`;
        this.renderHints();
        // узкая панель: вердикты прокручиваются вбок — показываем край и «›», пока справа есть ещё чипы
        const vs = this.root.querySelector('.verdicts');
        const edges = () => {
            vs.classList.toggle('more', vs.scrollLeft + vs.clientWidth < vs.scrollWidth - 4);
            vs.classList.toggle('less', vs.scrollLeft > 4);
        };
        vs.addEventListener('scroll', edges, { passive: true });
        this.root.querySelector('.vmore').onclick = () => vs.scrollBy({ left: Math.max(120, vs.clientWidth * 0.7), behavior: 'smooth' });
        if (this._vro) this._vro.disconnect();
        this._vro = new ResizeObserver(edges);
        this._vro.observe(vs);
        const hoverOpen = (el, open) => {
            el.addEventListener('mouseenter', () => {
                Picker._cancelClose();
                if (Settings.get().openOn !== 'click') this._hov = setTimeout(open, 140);
            });
            el.addEventListener('mouseleave', () => {
                clearTimeout(this._hov);
                Picker._armClose();
            });
            el.addEventListener('click', () => {
                clearTimeout(this._hov);
                // в режиме «по нажатию» повторный клик закрывает список
                if (Settings.get().openOn === 'click' && Picker.cur && Picker.cur.anchor === el) Picker.close();
                else {
                    // открыли нажатием (мышью или Enter) — фокус в список, чтобы работали стрелки
                    Picker._focus = true;
                    open();
                    Picker._focus = false;
                }
            });
        };
        this.root.querySelectorAll('.chip[data-v]').forEach(ch => {
            const v = ch.dataset.v;
            hoverOpen(ch, () =>
                Picker.open(
                    ch,
                    this.pickerOpts({
                        title: VERDICTS[v].label,
                        color: VERDICTS[v].color,
                        iconName: VERDICTS[v].icon,
                        entries: this.entries(chipVerdicts(v)),
                        group: packs.length ? 'pack' : null,
                        onStatusOnly: null
                    })
                )
            );
        });
        const fw = this.root.querySelector('[data-g="forward"]');
        if (fw) hoverOpen(fw, () => Picker.open(fw, this.forwardMenu(fwTargets, pxStatus)));
        const fq = this.root.querySelector('[data-g="freq"]');
        if (fq)
            hoverOpen(fq, () =>
                Picker.open(
                    fq,
                    this.pickerOpts({
                        title: 'Частые',
                        color: Settings.get().accent,
                        iconName: 'star',
                        entries: this.entries()
                            .filter(x => Usage.count(x.item.id) > 0)
                            .sort((a, b) => Usage.count(b.item.id) - Usage.count(a.item.id))
                            .slice(0, 12),
                        subOf: e => `${verdictOf(e.item).label} · использован ${Usage.count(e.item.id)} раз`
                    })
                )
            );
        const on = (a, fn) => {
            const b = this.root.querySelector(`[data-a="${a}"]`);
            if (b) b.addEventListener('click', fn);
        };
        on('search', () => Palette.open(this));
        on('settings', () => SettingsUI.open());
        on('idea', () => SettingsUI.open('contact'));
        on('report', () => Reports.open(this.form, undefined, this));
        on('rules', () => RulesView.toggle(this.rulesKind(), { hint: this.rulesHint() }));
    }
    // какие правила открывать: по виду темы — биография, RP-ситуация, организация или жалоба (общие)
    rulesKind() {
        const kinds = (this.packOverride ? this.packs() : this.foundPacks()).map(p => p.kind);
        return RulesView.kindOf(this.checkKind) || (kinds.includes('complaint') ? 'general' : '');
    }
    // номера пунктов из шаблонов, которые «Похоже» предлагает к этой жалобе (до 3), только существующие в правилах
    rulesHint() {
        if (this.rulesKind() !== 'general' || !Settings.get().hints || !this.analysis) return null;
        const nums = [];
        this.fits()
            .slice(0, 3)
            .forEach(e => {
                const m = (e.item.text || '').match(/пункт[а-я]*\s+([\d.,\sи]+)/i);
                ((m && m[1].match(/\d\.\d{2}/g)) || []).forEach(n => RulesView.has(n) && !nums.includes(n) && nums.push(n));
            });
        return nums.length ? { nums: nums.slice(0, 3), key: Page.threadBase() || location.pathname } : null;
    }
    renderHints() {
        const row = this.root.querySelector('.hints-row');
        if (!row) return;
        const parts = [
            `<span class="who">${U.esc(Answer.greeting())}, ${U.esc(Page.me() || 'администратор')} · <span class="role-lnk" data-a="role" title="Сменить должность">${U.esc(Access.title() || 'выбрать должность')}</span></span>`
        ];
        if (this.pending) {
            const v = VERDICTS[this.pending];
            parts.push(
                `<span class="pending" style="--c:${v.color}">${vicon(this.pending, true)}После отправки: ${U.esc(v.label)}<button data-a="unpend" title="Не менять статус">${icon('x', 12)}</button></span>`
            );
        }
        if (this.bio) {
            const b = this.bio;
            const c = b.fails ? VERDICTS.deny.color : b.warns ? VERDICTS.review.color : VERDICTS.approve.color;
            const okCount = b.res.filter(r => r.status === 'ok').length;
            parts.push(
                `<button class="hint" data-a="bio" style="--c:${c}" title="Проверка по правилам раздела">${icon('shield', 13)}Проверка ${U.esc(CHECKS[this.checkKind || 'bio'].title)}: ✓${okCount}${b.warns ? ' · ⚠' + b.warns : ''}${b.fails ? ' · ✗' + b.fails : ''}</button>`
            );
        }
        if (this.proofs && this.proofs.length) {
            const p = this.proofs;
            const wait = p.filter(r => r.state === 'wait').length,
                bad = p.filter(r => r.state === 'dead' || r.state === 'private').length,
                ok = p.filter(r => r.state === 'ok').length;
            const c = bad ? VERDICTS.deny.color : wait || !ok ? 'var(--tx-3)' : VERDICTS.approve.color;
            parts.push(
                `<button class="hint" data-a="proofs" style="--c:${c}" title="Открываются ли ссылки из темы — нажми, чтобы увидеть каждую">${icon('shield', 13)}Доказательства: ${wait ? 'проверяю… ' : ''}✓${ok}${bad ? ' · ✗' + bad : ''}</button>`
            );
        }
        const s = Settings.get();
        if (s.hints && this.analysis) {
            const fits = this.fits();
            const sugg = fits.slice(0, 3).map(e => ({ e, m: this.matchOf(e) }));
            if (sugg.length) {
                parts.push(`<span class="hint-lead">${icon('bulb', 14)}Похоже:</span>`);
                sugg.forEach((x, i) =>
                    parts.push(
                        `<button class="hint ${x.m.strong ? '' : 'maybe'}" data-hint="${i}" style="--c:${verdictOf(x.e.item).color}" title="${U.esc(x.m.why)}">${vicon(x.e.item.verdict, true)}${U.esc(x.e.item.title)}</button>`
                    )
                );
                if (fits.length > sugg.length)
                    parts.push(
                        `<button class="hint more" data-a="fits" style="--c:var(--acc)" title="Все ответы, которые подходят к этой теме">Все подходящие · ${fits.length}${icon('down', 12)}</button>`
                    );
            }
            this._sugg = sugg;
            if (this.analysis.facts.length)
                parts.push(
                    `<span class="spacer"></span><span class="facts">${this.analysis.facts.map(f => `<span class="fact">${U.esc(f.k)} <b>${U.esc(f.v)}</b></span>`).join('')}</span>`
                );
        }
        // отвечаем не автору темы, а автору поста — видно, кому, и можно вернуть автора темы
        const rt = Page.replyTo;
        if (rt && rt.name !== Page.author().name)
            parts.splice(1, 0, `<button class="hint" data-a="replyto" style="--c:var(--acc)" title="Ник в ответе — автор поста, под которым нажали «Ответить». Нажми, чтобы отвечать автору темы">${icon('users', 13)}Ответ: ${U.esc(rt.name)} ✕</button>`);
        parts.push(
            `${parts.some(p => p.includes('class="spacer"')) ? '' : '<span class="spacer"></span>'}<button class="pack-btn" data-a="pack" title="Сменить набор ответов">${U.esc(this.packLabel())}${icon('down', 12)}</button>`
        );
        row.innerHTML = parts.join('');
        row.style.display = parts.length ? '' : 'none';
        const rtb = row.querySelector('[data-a="replyto"]');
        if (rtb)
            rtb.onclick = () => {
                Page.replyTo = null;
                this.renderHints();
            };
        row.querySelectorAll('[data-hint]').forEach(b => {
            const e = this._sugg[+b.dataset.hint].e;
            b.addEventListener('click', () => this.pick(e.item, false));
        });
        const more = row.querySelector('[data-a="fits"]');
        if (more)
            more.onclick = () =>
                Picker.open(
                    more,
                    this.pickerOpts({
                        title: 'Подходит к этой теме',
                        color: Settings.get().accent,
                        iconName: 'bulb',
                        entries: this.fits(),
                        group: 'none'
                    })
                );
        const bio = row.querySelector('[data-a="bio"]');
        if (bio) bio.onclick = () => BioPanel.open(this);
        const pr = row.querySelector('[data-a="proofs"]');
        if (pr) pr.onclick = () => ProofPanel.open(this);
        row.querySelector('[data-a="role"]').onclick = e => {
            e.stopPropagation();
            RolePicker.open();
        };
        row.querySelector('[data-a="pack"]').onclick = e => this.choosePack(e.currentTarget);
        const un = row.querySelector('[data-a="unpend"]');
        if (un)
            un.onclick = () => {
                this.pending = null;
                this.renderHints();
            };
    }
    choosePack(anchor) {
        const all = Packs.all().filter(p => p.id !== 'common');
        const entries = all.map(p => ({
            pack: p,
            item: {
                id: p.id,
                title: p.name,
                verdict: this.packOverride === p.id ? 'approve' : 'none',
                text: `${p.items.length} ответов${Access.packVisible(p) ? '' : ' · скрыт для должности'}`
            }
        }));
        entries.unshift({
            pack: { name: '' },
            item: {
                id: '',
                title: 'Автоопределение',
                verdict: !this.packOverride ? 'approve' : 'none',
                text: 'по разделу форума'
            }
        });
        Picker.open(anchor, {
            title: 'Набор ответов',
            color: Settings.get().accent,
            iconName: 'pen',
            entries,
            solo: true,
            onPick: item => {
                this.packOverride = item.id || null;
                Store.set('packOverride:' + (Page.crumbs() || 'x'), this.packOverride);
                this.analysis = Analyzer.run(this.packs());
                this.checkProofs();
                this.render();
            }
        });
    }
    async pick(item, instant) {
        if (this.blocked) return;
        if (TRANSFER_VERDICTS.includes(item.verdict)) return this.forward(item.verdict, item);
        if (instant) {
            if (item.text.includes('{cursor}')) {
                toast('В шаблоне есть место под свой текст, вставил в поле', 'info');
                instant = false;
            } else if (
                Settings.get().status.confirmInstant &&
                !confirm(`Отправить ответ «${item.title}» и поставить статус «${verdictOf(item).label}»?`)
            )
                return;
        }
        if (instant) {
            toast('Отправляю…', 'wait');
            try {
                await Status.instant(item, this.ctx());
            } catch (e) {
                toast('Не удалось отправить: ' + e.message, 'err');
            }
            return;
        }
        Editor.insert(this.form, Answer.build(item, this.ctx()));
        Usage.bump(item.id);
        // засчитаем в статистику, когда ответ действительно уйдёт
        this.lastItem = { item, ctx: this.ctx() };
        this.pending = Settings.get().status.apply && Settings.get().status.map[item.verdict] ? item.verdict : null;
        this.pendingOpen = Packs.keepsOpen(item);
        this.renderHints();
    }
    // меню «Передать»: кому передать (префикс по настройкам статусов) и другие префиксы
    // меню «Префикс»: статус (одобрено, закрыто, отказано…), передача, другие префиксы — всё без ответа в тему
    forwardMenu(targets, statuses) {
        const map = Settings.get().status.map;
        const cur = Page.prefixLabel().toLowerCase();
        // галочка — у первого пункта с префиксом темы (у куратора и «На рассмотрении» он может совпадать)
        let marked = false;
        const isCur = id => {
            if (marked || !cur || !PREFIX_NAMES[id] || cur !== PREFIX_NAMES[id].toLowerCase()) return false;
            return (marked = true);
        };
        const st = { name: 'Статус' },
            fw = { name: 'Передать' },
            px = { name: 'Другое' };
        const used = new Set();
        const entries = [];
        statuses.forEach(v => {
            used.add(map[v].prefix);
            entries.push({ item: { id: 'st:' + v, verdict: v, title: VERDICTS[v].label, text: '', st: v, now: isCur(map[v].prefix) }, pack: st });
        });
        targets.forEach(v => entries.push({ item: { id: 'fw:' + v, verdict: v, title: FORWARD_TO[v] || VERDICTS[v].label, text: '', fw: v, now: isCur(map[v].prefix) }, pack: fw }));
        OTHER_PREFIXES.filter(id => !used.has(id)).forEach(id =>
            entries.push({ item: { id: 'px:' + id, verdict: 'none', color: '#8b8f9a', title: PREFIX_NAMES[id], text: '', px: id, now: isCur(id) }, pack: px })
        );
        return {
            title: 'Префикс',
            color: '#3aa0ff',
            iconName: 'tag',
            entries,
            solo: true,
            group: 'pack',
            subOf: () => '',
            onPick: item => (item.st ? this.statusOnly(item.st) : item.fw ? this.forward(item.fw) : this.setPrefix(item.px))
        };
    }
    async forward(v, item) {
        const label = FORWARD_TO[v] || VERDICTS[v].label;
        if (!Settings.get().status.map[v]) return toast('Для «' + label + '» не задан префикс: Настройки → Статусы', 'err');
        try {
            toast(`Передаю: ${label}…`, 'wait');
            await Status.apply(v);
            // в «Мою статистику» передача идёт как раньше
            MyStats.add(item || { id: 'fw:' + v, verdict: v, title: label }, this.ctx());
            if (item && item.id) Usage.bump(item.id);
            toast(`Передано: ${label}`);
            setTimeout(() => location.reload(), 700);
        } catch (e) {
            toast('Префикс не изменён: ' + e.message, 'err');
        }
    }
    async setPrefix(id) {
        try {
            toast(`Ставлю префикс «${PREFIX_NAMES[id]}»…`, 'wait');
            await Status.prefix(id);
            toast(`Префикс: ${PREFIX_NAMES[id]}`);
            setTimeout(() => location.reload(), 700);
        } catch (e) {
            toast('Префикс не изменён: ' + e.message, 'err');
        }
    }
    async statusOnly(v) {
        try {
            toast('Меняю статус…', 'wait');
            await Status.apply(v);
            location.reload();
        } catch (e) {
            toast('Статус не изменён: ' + e.message, 'err');
        }
    }
    // статус меняем только после успешной отправки ответа
    hookSubmit() {
        const after = () => {
            const v = this.pending;
            const st = Settings.get().status;
            if (!v || !st.apply || !st.map[v]) return;
            this.pending = null;
            this.renderHints();
            Status.apply(v, this.pendingOpen)
                .then(() => {
                    toast(`Статус: ${VERDICTS[v].label}`);
                    setTimeout(() => location.reload(), 700);
                })
                .catch(e => toast('Ответ отправлен, но статус не изменён: ' + e.message, 'err'));
        };
        const ok = data => data && data.status !== 'error' && !data.errors;
        // sent: true/false по ответу форума, null пока не пришёл
        const counted = () => {
            if (!this.lastItem) return;
            MyStats.add(this.lastItem.item, this.lastItem.ctx);
            this.lastItem = null;
        };
        const result = data => {
            this.sent = ok(data);
            if (this.sent) {
                counted();
                after();
            }
        };
        // XF 2.2 шлёт jQuery-событие, 2.3 обычное
        const $ = W.jQuery;
        if ($) $(this.form).on('ajax-submit:response', (e, data) => result(data));
        this.form.addEventListener('ajax-submit:response', e => result(e.detail && (e.detail.data || e.detail)));
        // запасной признак успеха: форум очищает поле ввода после отправки;
        // не очистилось (ошибка, короткий ответ) = статус не трогаем
        this.form.addEventListener('submit', () => {
            if (!this.pending && !this.lastItem) return;
            this.sent = null;
            let tries = 0;
            const check = () => {
                if ((!this.pending && !this.lastItem) || this.sent === false) return;
                if (Editor.isEmpty(this.form)) {
                    counted();
                    return after();
                }
                if (++tries < 16) setTimeout(check, 500);
            };
            setTimeout(check, 700);
        });
    }
}

// поиск Ctrl+K
const Palette = {
    open(bar) {
        bar = bar || Bars[0];
        if (!bar || bar.blocked) return;
        // уже открыт — просто вернуть фокус в поиск
        const opened = Layer._root && Layer._root.querySelector('.modal.pal input');
        if (opened) return opened.focus();
        Picker.close();
        const all = [];
        Packs.all()
            .filter(p => Access.packVisible(p))
            .forEach(p =>
                p.items.forEach(item => {
                    if (Access.itemVisible(item)) all.push({ item, pack: p });
                })
            );
        const local = bar ? new Set(bar.entries().map(e => e.item.id)) : new Set();
        all.sort(
            (a, b) => local.has(b.item.id) - local.has(a.item.id) || Usage.count(b.item.id) - Usage.count(a.item.id)
        );
        const scrim = U.h(`<div class="scrim"><div class="modal pal"></div></div>`);
        const close = () => scrim.remove();
        const p = buildPicker({
            local: e => local.has(e.item.id),
            entries: all,
            search: true,
            placeholder: 'Найти ответ: «нет док», «дм», «тайм-код»…',
            group: null,
            ctx: () => (bar ? bar.ctx() : {}),
            subOf: e => `${verdictOf(e.item).label} · ${e.pack.name}`,
            onPick: (item, instant) => {
                close();
                if (bar) bar.pick(item, instant);
                else toast('Откройте тему с полем ответа', 'info');
            },
            onEscape: close
        });
        p.node.style.cssText = 'position:relative;width:100%;height:min(520px,74vh);box-shadow:none;animation:none';
        scrim.querySelector('.modal').appendChild(p.node);
        scrim.addEventListener('mousedown', e => {
            if (e.target === scrim) close();
        });
        Layer.add(scrim);
        setTimeout(p.focus, 20);
    }
};

// шорткоды «/ключ» в редакторе
const Shortcodes = {
    attach(bar) {
        const handler = e => {
            if (!Settings.get().shortcodes || bar.blocked) return;
            const t = e.target;
            if (!t.closest || !t.closest('.fr-element')) return;
            const sel = window.getSelection();
            if (!sel.rangeCount) return;
            const r = sel.getRangeAt(0);
            if (r.startContainer.nodeType !== 3) {
                this.hide();
                return;
            }
            const m = this.typed();
            if (!m) {
                this.hide();
                return;
            }
            const q = U.norm(m[1]);
            const list = bar
                .entries()
                .filter(x => x.item.key && U.norm(x.item.key).startsWith(q))
                .filter((x, i, arr) => arr.findIndex(y => y.item.title === x.item.title) === i)
                .slice(0, 8);
            if (!list.length) {
                this.hide();
                return;
            }
            this.show(bar, list, m[1].length + 1, r.getBoundingClientRect());
        };
        bar.form.addEventListener('input', handler);
        bar.form.addEventListener('mousedown', () => this.hide());
        bar.form.addEventListener('focusout', () => this.hide());
        bar.form.addEventListener('submit', () => this.hide());
        bar.form.addEventListener(
            'keydown',
            e => {
                if (!this.node) return;
                if (/^(ArrowLeft|ArrowRight|Home|End|PageUp|PageDown)$/.test(e.key)) {
                    this.hide();
                    return;
                }
                const rows = this.node.querySelectorAll('.item');
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    e.stopPropagation();
                    rows[this.sel].classList.remove('sel');
                    this.sel = (this.sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
                    rows[this.sel].classList.add('sel');
                } else if (e.key === 'Enter' || e.key === 'Tab') {
                    if (!this.typed()) {
                        this.hide();
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    this.accept(this.sel);
                } else if (e.key === 'Escape') this.hide();
            },
            true
        );
    },
    // «/код» прямо перед кареткой, если он там есть
    typed() {
        const sel = window.getSelection();
        if (!sel.rangeCount) return null;
        const r = sel.getRangeAt(0);
        if (!r.collapsed || r.startContainer.nodeType !== 3) return null;
        return r.startContainer.data.slice(0, r.startOffset).match(/(?:^|\s)\/([0-9a-zа-яё]{1,15})$/i);
    },
    show(bar, list, eraseLen, rect) {
        this.hide();
        this.bar = bar;
        this.list = list;
        this.erase = eraseLen;
        this.sel = 0;
        this.node = Layer.add(
            U.h(
                `<div class="picker solo" style="width:330px;height:auto"><div class="pk-list"><div class="pk-items"></div><div class="pk-foot"><span><span class="kbd">Tab</span> вставить</span><span><span class="kbd">Esc</span> закрыть</span></div></div></div>`
            )
        );
        const l = this.node.querySelector('.pk-items');
        list.forEach(({ item, pack }, i) => {
            const row = itemRow(item, pack, { noBolt: true, sub: `${verdictOf(item).label} · ${pack.name}` });
            if (i === 0) row.classList.add('sel');
            row.addEventListener('mousedown', e => e.preventDefault());
            row.addEventListener('click', () => this.accept(i));
            l.appendChild(row);
        });
        const top =
            rect.bottom + 6 + this.node.offsetHeight > innerHeight
                ? rect.top - this.node.offsetHeight - 6
                : rect.bottom + 6;
        this.node.style.left = Math.max(12, Math.min(rect.left, innerWidth - 342)) + 'px';
        this.node.style.top = top + 'px';
    },
    accept(i) {
        const e = this.list[i];
        const m = this.typed();
        if (!e || !m || m[1].length + 1 !== this.erase) {
            this.hide();
            return;
        }
        Editor.eraseBeforeCaret(this.erase);
        this.hide();
        if (TRANSFER_VERDICTS.includes(e.item.verdict)) return this.bar.forward(e.item.verdict, e.item);
        Editor.insert(this.bar.form, Answer.build(e.item, this.bar.ctx()));
        Usage.bump(e.item.id);
        // вставка по сокращению тоже идёт в «Мою статистику»
        this.bar.lastItem = { item: e.item, ctx: this.bar.ctx() };
        const st = Settings.get().status;
        this.bar.pending = st.apply && st.map[e.item.verdict] ? e.item.verdict : null;
        this.bar.pendingOpen = Packs.keepsOpen(e.item);
        this.bar.renderHints();
    },
    hide() {
        if (this.node) {
            this.node.remove();
            this.node = null;
        }
    }
};

const Bars = [];

// выбор должности
const RoleForm = {
    render(box, onPick) {
        const s = Settings.get();
        const level = LEVELS[s.role] ? s.role : '';
        const L = LEVELS[level];
        const packName = id => (DEFAULT_PACKS.find(d => d.id === id) || {}).name;
        box.innerHTML = '';

        const levels = U.h('<div class="roles"></div>');
        Object.entries(LEVELS).forEach(([id, lv]) => {
            const card = U.h(`<button class="role-card ${id === level ? 'on' : ''}">
                <span class="vic" style="--c:var(--acc);width:36px;height:36px;border-radius:11px">${icon(lv.icon, 17)}</span>
                <span class="t"><b>${lv.name}</b><small>${lv.dirs ? 'Направления: ' + lv.dirs.map(d => DIRECTIONS[d].name).join(', ') : lv.packs === '*' ? 'Все разделы' : lv.packs.map(packName).join(', ')}</small></span>
            </button>`);
            card.onclick = () => {
                const dir = lv.dirs ? (lv.dirs.includes(s.roleDir) ? s.roleDir : lv.dirs[0]) : '';
                Access.setRole(id, dir, dir === 'orgs' ? s.roleOrg : '');
                onPick();
            };
            levels.appendChild(card);
        });
        box.appendChild(levels);

        const pills = (title, entries, current, pick) => {
            const sec = U.h(
                `<div class="sec" style="margin:16px 0 0"><h4>${title}</h4><div class="chips"></div></div>`
            );
            entries.forEach(([id, name]) => {
                const b = U.h(`<button class="pill ${id === current ? 'on' : ''}">${U.esc(name)}</button>`);
                b.onclick = () => {
                    pick(id);
                    onPick();
                };
                sec.lastElementChild.appendChild(b);
            });
            box.appendChild(sec);
        };
        if (L && L.dirs) {
            pills(
                'Направление',
                L.dirs.map(d => [d, DIRECTIONS[d].name + (DIRECTIONS[d].hint ? ` (${DIRECTIONS[d].hint})` : '')]),
                s.roleDir,
                d => Access.setRole(level, d, d === 'orgs' ? s.roleOrg : '')
            );
            if (s.roleDir === 'orgs') {
                pills('Фракция', [['', 'Все организации']].concat(Object.entries(ORGS)), s.roleOrg || '', o =>
                    Access.setRole(level, 'orgs', o)
                );
            }
        }
        if (level) {
            const packs = Access.defaultPacks();
            const hidden = LEVELS[level].hide.map(v => VERDICTS[v].label);
            box.appendChild(
                U.h(`<div class="muted" style="margin-top:14px;font-size:12px">
                <b style="color:var(--tx)">${U.esc(Access.title())}</b> — ${packs === '*' ? 'все разделы' : packs.map(packName).join(', ')}${hidden.length ? `; без «${hidden.join('», «')}»` : ''}.
            </div>`)
            );
        }
    }
};

const RolePicker = {
    open(first) {
        Picker.close();
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm" style="width:min(820px,100%)">
            <div class="m-head">
              <span class="brand-mark" style="width:34px;height:34px;border-radius:10px">${icon('badge', 18)}</span>
              <div><div class="m-title">${first ? 'Кто ты на сервере?' : 'Должность'}</div>
                <div class="m-sub">Покажу только нужные разделы и вердикты. Поменять можно в любой момент.</div></div>
              <span style="flex:1"></span>
              <button class="btn pri" data-a="done">${icon('check', 14)}Готово</button>
            </div>
            <div class="pane"></div></div></div>`)
        );
        const pane = scrim.querySelector('.pane');
        const draw = () => RoleForm.render(pane, draw);
        draw();
        scrim.querySelector('[data-a="done"]').onclick = () => {
            if (!Settings.get().role) Access.setRole('ga');
            scrim.remove();
            toast(`Должность: ${Access.title()}`);
        };
    }
};

// окно проверки биографии
const BioPanel = {
    open(bar) {
        const ck = CHECKS[bar.checkKind || 'bio'];
        const report = (bar.bio = ck.run());
        if (!report) return toast('Не нашёл первое сообщение темы', 'err');
        const mark = {
            ok: ['check', '#2fbf71'],
            warn: ['bulb', '#f5a524'],
            fail: ['x', '#e5484d'],
            manual: ['eye', '#8b8f9a']
        };
        const rows = report.res
            .map(r => {
                const [ic, c] = mark[r.status];
                // статус строки — класс st-*: нарушения и сомнения выделены цветом пояснения
                return `<div class="row st-${r.status}"><span class="vic sm" style="--c:${c}">${icon(ic, 11)}</span>
                    <div class="lbl"><b>${r.rule === 'форма' ? 'Форма' : /^крит/.test(r.rule) ? 'Критерий' : r.rule}</b> · ${U.esc(r.name)}${r.note ? `<small>${U.esc(r.note)}</small>` : ''}</div></div>`;
            })
            .join('');
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('shield', 16)}</span>
              <div><div class="m-title">Проверка ${U.esc(ck.title)}</div>
                <div class="m-sub">${report.words} слов${report.fails ? ` · <b class="ck-n fail">нарушений ${report.fails}</b>` : ''}${report.warns ? ` · <b class="ck-n warn">сомнительно ${report.warns}</b>` : ''}</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="rules" title="Действующие правила">${icon('book')}</button><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="card ck-rows">${rows}</div>
              <div class="sec" style="margin:14px 0 0" hidden><div class="spell muted" style="font-size:12px"></div></div>
              <div class="btns" style="margin-top:14px">
                <button class="btn" data-a="spell">${icon('search', 14)}Орфография (Яндекс)</button>
                <span style="flex:1"></span>
                <button class="btn ${report.fails ? '' : 'pri'}" data-a="approve">${icon('check', 14)}Одобрить</button>
                <button class="btn" data-a="fix">${icon('clock', 14)}На доработку</button>
                <button class="btn ${report.fails ? 'pri' : ''}" data-a="deny">${icon('x', 14)}Отказать с причинами</button>
              </div>
            </div></div></div>`)
        );
        const close = () => scrim.remove();
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.querySelector('[data-a="rules"]').onclick = () => RulesView.open(bar.checkKind || 'bio');
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        const answers = ck.answers(report);
        ['approve', 'fix', 'deny'].forEach(k => {
            scrim.querySelector(`[data-a="${k}"]`).onclick = () => {
                close();
                bar.pick(answers[k], false);
            };
        });
        const spellBox = scrim.querySelector('.spell');
        scrim.querySelector('[data-a="spell"]').onclick = async e => {
            const btn = e.currentTarget;
            btn.disabled = true;
            spellBox.parentNode.hidden = false;
            spellBox.textContent = 'Проверяю…';
            try {
                const errs = await BioCheck.spell(report.text);
                const uniq = [...new Map(errs.map(x => [x.word.toLowerCase(), x])).values()];
                spellBox.innerHTML = uniq.length
                    ? `<b style="color:var(--tx)">Похоже на ошибки: ${uniq.length}</b><br>` +
                      uniq
                          .slice(0, 20)
                          .map(x => `${U.esc(x.word)}${x.s && x.s[0] ? ' → ' + U.esc(x.s[0]) : ''}`)
                          .join(', ')
                    : 'Спеллер ошибок не нашёл.';
            } catch (err) {
                spellBox.textContent = 'Не получилось: ' + err.message;
            }
            btn.disabled = false;
        };
    }
};

// автограф в профиле
// строка автографа над полем на стене профиля
// переменные: {nick} владелец профиля, {admin}, {role}, {date}, {acc}, {acc2}, {quote} и {author} — цитата, {def} — толкование
// цитата и толкование выбираются по нику: у каждого игрока свои, при повторном открытии те же

const AUTOGRAPH_QUOTES = [
    ['В человеке должно быть всё прекрасно: и лицо, и одежда, и душа, и мысли.', 'А. П. Чехов'],
    ['Будь собой — прочие роли уже заняты.', 'Оскар Уайльд'],
    ['Делай, что должно, и будь что будет.', 'Марк Аврелий'],
    ['Улыбка — кратчайшее расстояние между людьми.', 'Виктор Борге'],
    ['Счастлив тот, кто счастлив у себя дома.', 'Л. Н. Толстой'],
    ['Всё проходит, и это пройдёт.', 'царь Соломон'],
    ['Не бойся идти медленно — бойся стоять на месте.', 'китайская мудрость'],
    ['Надо любить жизнь больше, чем смысл жизни.', 'Ф. М. Достоевский'],
    ['Кто хочет — ищет возможности, кто не хочет — ищет причины.', 'Сократ'],
    ['Мы в ответе за тех, кого приручили.', 'Антуан де Сент-Экзюпери'],
    ['Счастье не в том, чтобы делать всегда, что хочешь, а в том, чтобы всегда хотеть того, что делаешь.', 'Л. Н. Толстой'],
    ['Лучший способ предсказать будущее — создать его.', 'Питер Друкер'],
    ['Жизнь — это то, что с тобой происходит, пока ты строишь другие планы.', 'Джон Леннон'],
    ['Талант — это вера в себя, в свою силу.', 'М. Горький']
];
const AUTOGRAPH_DEFS = [
    'человек, с которым приятно говорить и легко молчать',
    'тот, чьё слово весит больше подписи',
    'собеседник, после встречи с которым день становится светлее',
    'редкое сочетание характера, вкуса и чувства меры',
    'тот, кто не ищет лёгких путей, но всегда находит верные',
    'человек слова и дела; синоним — надёжность',
    'тот, о ком вспоминают с улыбкой'
];

const AUTOGRAPH_STYLES = {
    classic: {
        name: 'Классика',
        text: '[CENTER][FONT=Georgia][SIZE=5][I]{nick}[/I][/SIZE]\n\n[SIZE=4]«{quote}»[/SIZE]\n[SIZE=3][COLOR=#8b8f9a]{author}[/COLOR][/SIZE]\n\n[SIZE=3][I]{admin} · {date}[/I][/SIZE][/FONT][/CENTER]'
    },
    neon: {
        name: 'Акцент',
        text: '[CENTER][SIZE=5][B][COLOR={acc}]{nick}[/COLOR][/B][/SIZE]\n[I][COLOR=#d0d3da]«{quote}»[/COLOR][/I]\n[SIZE=2][COLOR=#8b8f9a]{author}[/COLOR][/SIZE]\n\n[SIZE=3][COLOR={acc2}]{admin}[/COLOR][/SIZE][/CENTER]'
    },
    dict: {
        name: 'Словарь',
        text: '[FONT=Georgia][SIZE=5][B]{nick}[/B][/SIZE] [I][COLOR=#8b8f9a]сущ., собств.[/COLOR][/I]\n[SIZE=4]{def}.[/SIZE]\n\n[RIGHT][SIZE=3][I]{admin}, {date}[/I][/SIZE][/RIGHT][/FONT]'
    },
    signature: {
        name: 'Подпись',
        text: '[RIGHT][FONT=Georgia][I]«{quote}»[/I]\n[SIZE=2][COLOR=#8b8f9a]{author}[/COLOR][/SIZE]\n\n[SIZE=5][B]{admin}[/B][/SIZE]\n[SIZE=3][COLOR=#8b8f9a]{date}[/COLOR][/SIZE][/FONT][/RIGHT]'
    },
    minimal: { name: 'Минимал', text: '[I]«{quote}»[/I] [COLOR=#8b8f9a]— {author}[/COLOR]\n[SIZE=2]{admin}[/SIZE]' },
    custom: { name: 'Свой', text: '' }
};

const Autograph = {
    // только сам ник: в заголовке профиля рядом лежит меню «Предыдущие имена» с текстом «Загрузка…»
    owner() {
        const u = document.querySelector('.memberHeader-name .username');
        if (u) return u.textContent.trim();
        const h = document.querySelector('.memberHeader-name');
        if (!h) return 'игрок';
        const own = [...h.childNodes]
            .filter(n => n.nodeType === 3)
            .map(n => n.nodeValue)
            .join('')
            .trim();
        return own || h.textContent.replace(/Предыдущие имена[\s\S]*$/, '').trim() || 'игрок';
    },
    template(style) {
        const a = Settings.get().autograph;
        if (style === 'custom') return a.custom || AUTOGRAPH_STYLES.classic.text;
        return (AUTOGRAPH_STYLES[style] || AUTOGRAPH_STYLES.classic).text;
    },
    build(style, nick) {
        const s = Settings.get();
        const vars = {
            nick: nick || this.owner(),
            admin: Page.me() || 'Администрация',
            role: Access.title() || 'Администрация',
            date: new Date().toLocaleDateString('ru-RU'),
            acc: s.accent,
            acc2: Colors.get(s, 'accent2')
        };
        // у каждого ника своя цитата и своё толкование
        let h = 0;
        for (const c of String(vars.nick).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        h += Object.keys(AUTOGRAPH_STYLES).indexOf(style) * 5;
        const q = AUTOGRAPH_QUOTES[h % AUTOGRAPH_QUOTES.length];
        vars.quote = q[0];
        vars.author = q[1];
        vars.def = AUTOGRAPH_DEFS[(h >>> 4) % AUTOGRAPH_DEFS.length];
        vars.def = vars.def[0].toUpperCase() + vars.def.slice(1);
        return this.template(style).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    },
    isProfile() {
        return /^\/members\/[^/]+\.\d+\/?$/.test(location.pathname);
    },
    form() {
        return document.querySelector('form[action*="/members/"][action$="/post"]');
    }
};

class AutographBar {
    constructor(form) {
        this.form = form;
        const anchor = form.querySelector('.fr-box') || form.querySelector('textarea');
        const host = document.createElement('div');
        host.className = 'vd-bar-host';
        (anchor ? anchor.parentNode : form).insertBefore(host, anchor || form.firstChild);
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `${uiStyles(shadow)}<div class="v-root"></div>`;
        this.root = shadow.querySelector('.v-root');
        applyAccent(this.root);
        Bus.on('settings', () => this.render());
        this.render();
    }
    render() {
        const style = Settings.get().autograph.style;
        this.root.innerHTML = `<div class="bar edge">
            <div class="bar-row">
              <span class="who">Автограф для ${U.esc(Autograph.owner())}</span>
              <span class="chips">${Object.entries(AUTOGRAPH_STYLES)
                  .map(
                      ([id, st]) =>
                          `<button class="pill ${id === style ? 'on' : ''}" data-s="${id}">${st.name}</button>`
                  )
                  .join('')}</span>
              <span class="spacer"></span>
              <button class="icon-btn" data-a="settings" title="Настроить свой текст">${icon('gear')}</button>
            </div>
            <div class="xf-body ag-prev">${BB.render(Autograph.build(style))}</div>
            <div class="bar-row">
              <span class="spacer"></span>
              <button class="btn" data-a="insert">${icon('pen', 14)}Вставить</button>
              <button class="btn pri" data-a="send">${icon('send', 14)}Оставить сразу</button>
            </div>
        </div>`;
        this.root.querySelectorAll('[data-s]').forEach(b => {
            b.onclick = () => Settings.patch(x => (x.autograph.style = b.dataset.s));
        });
        this.root.querySelector('[data-a="settings"]').onclick = () => SettingsUI.open('autograph');
        this.root.querySelector('[data-a="insert"]').onclick = () => Editor.insert(this.form, Autograph.build(style));
        this.root.querySelector('[data-a="send"]').onclick = async e => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
                await Status.xf(this.form.action, { message: Autograph.build(style) });
                toast('Автограф оставлен');
                setTimeout(() => location.reload(), 700);
            } catch (err) {
                toast('Не получилось: ' + err.message, 'err');
                btn.disabled = false;
            }
        };
    }
}

function mountAutograph() {
    if (!Autograph.isProfile()) return;
    const form = Autograph.form();
    if (!form || form.__vd) return;
    if (!form.querySelector('.fr-box, textarea')) return;
    form.__vd = true;
    new AutographBar(form);
}

// свой логотип в шапке форума: фото обрезается рамкой, которую можно двигать и тянуть за угол
const Logo = {
    img() {
        return document.querySelector(
            '.p-header-logo img:not(#vd-logo-side), .uix_logo img:not(#vd-logo-side), .p-header-logo--image img:not(#vd-logo-side)'
        );
    },
    apply() {
        const img = this.img();
        if (!img) return;
        const data = Store.get('logo', null);
        if (!img.dataset.vdSrc) {
            img.dataset.vdSrc = img.getAttribute('src') || '';
            img.dataset.vdSrcset = img.getAttribute('srcset') || '';
            img.dataset.vdH = String(img.getBoundingClientRect().height || img.height || 0);
        }
        const h = Number(img.dataset.vdH) || 80;
        // вернуть стандартную картинку, если раньше подменяли
        const restore = () => {
            if (img.getAttribute('src') !== img.dataset.vdSrc) {
                img.src = img.dataset.vdSrc;
                if (img.dataset.vdSrcset) img.setAttribute('srcset', img.dataset.vdSrcset);
                img.removeAttribute('style');
            }
        };
        let side = document.getElementById('vd-logo-side');
        const style = el => {
            el.style.height = h + 'px';
            el.style.width = 'auto';
            el.style.maxWidth = 'none';
            el.style.objectFit = 'cover';
            el.style.borderRadius = data.round ? '50%' : '14px';
        };
        // «off»: фото сохранено, но стоит стандартный логотип
        if (!data || !data.src || data.mode === 'off') {
            if (side) side.remove();
            restore();
            return;
        }
        if (data.mode === 'replace') {
            if (side) side.remove();
            if (img.getAttribute('src') === data.src) return;
            img.removeAttribute('srcset');
            img.src = data.src;
            style(img);
            return;
        }
        // по умолчанию фото стоит рядом, название проекта остаётся
        restore();
        if (!side) {
            side = document.createElement('img');
            side.id = 'vd-logo-side';
            side.alt = '';
            img.before(side);
            const box = img.parentNode;
            box.style.display = 'inline-flex';
            box.style.alignItems = 'center';
            box.style.gap = '16px';
        }
        if (side.getAttribute('src') !== data.src) side.src = data.src;
        style(side);
    },
    // пропорции стандартного логотипа, чтобы рамка «как у логотипа» совпадала
    ratio() {
        const img = this.img();
        if (!img) return 3;
        const w = img.naturalWidth || img.width,
            h = img.naturalHeight || img.height;
        return w && h ? w / h : 3;
    },
    pick() {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.onchange = () => {
            const f = inp.files[0];
            if (!f) return;
            const img = new Image();
            img.onload = () => this.crop(img);
            img.onerror = () => toast('Не удалось открыть картинку', 'err');
            img.src = URL.createObjectURL(f);
        };
        inp.click();
    },
    crop(img) {
        const shapes = { square: ['Квадрат', 1], logo: ['Как у логотипа', this.ratio()], round: ['Круг', 1] };
        let shape = 'square';
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('image', 16)}</span>
              <div><div class="m-title">Логотип из фото</div><div class="m-sub">Двигай рамку, тяни за угол или крути колесо мыши</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="chips" style="margin-bottom:12px">${Object.entries(shapes)
                  .map(([k, [n]]) => `<button class="pill ${k === shape ? 'on' : ''}" data-s="${k}">${n}</button>`)
                  .join('')}</div>
              <div class="crop"><canvas></canvas><div class="crop-box"><i></i></div></div>
              <div class="btns" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-a="x">Отмена</button><button class="btn pri" data-a="ok">${icon('check', 14)}Поставить логотип</button></div>
            </div></div></div>`)
        );
        const wrap = scrim.querySelector('.crop'),
            cv = wrap.querySelector('canvas'),
            box = wrap.querySelector('.crop-box');
        // картинка вписывается в область просмотра
        const maxW = Math.min(560, innerWidth - 80),
            maxH = Math.min(380, innerHeight - 260);
        const k = Math.min(maxW / img.width, maxH / img.height, 1);
        cv.width = Math.round(img.width * k);
        cv.height = Math.round(img.height * k);
        const g = cv.getContext('2d');
        wrap.style.width = cv.width + 'px';
        wrap.style.height = cv.height + 'px';
        const r = { x: 0, y: 0, w: 0, h: 0 };
        const fit = () => {
            const ar = shapes[shape][1];
            r.w = Math.min(r.w || cv.width * 0.6, cv.width, cv.height * ar);
            r.h = r.w / ar;
            r.x = Math.max(0, Math.min(r.x, cv.width - r.w));
            r.y = Math.max(0, Math.min(r.y, cv.height - r.h));
            Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
            box.classList.toggle('round', shape === 'round');
            // всё вне рамки темнее, выбранная часть яркая
            g.drawImage(img, 0, 0, cv.width, cv.height);
            g.fillStyle = 'rgba(0,0,0,.6)';
            g.fillRect(0, 0, cv.width, cv.height);
            g.save();
            g.beginPath();
            if (shape === 'round') g.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
            else g.rect(r.x, r.y, r.w, r.h);
            g.clip();
            g.drawImage(img, 0, 0, cv.width, cv.height);
            g.restore();
        };
        r.x = cv.width * 0.2;
        r.y = cv.height * 0.15;
        fit();
        let drag = null;
        const down = e => {
            const p = e.touches ? e.touches[0] : e;
            drag = { mode: e.target.tagName === 'I' ? 'size' : 'move', sx: p.clientX, sy: p.clientY, r: { ...r } };
            e.preventDefault();
        };
        const move = e => {
            // окно закрыли через Esc мимо close(): снимаем слушатели окна при первом же движении
            if (!scrim.isConnected) return close();
            if (!drag) return;
            const p = e.touches ? e.touches[0] : e;
            const dx = p.clientX - drag.sx,
                dy = p.clientY - drag.sy;
            if (drag.mode === 'move') {
                r.x = drag.r.x + dx;
                r.y = drag.r.y + dy;
            } else r.w = Math.max(30, drag.r.w + Math.max(dx, dy * shapes[shape][1]));
            fit();
        };
        const up = () => (scrim.isConnected ? (drag = null) : close());
        box.addEventListener('mousedown', down);
        box.addEventListener('touchstart', down, { passive: false });
        addEventListener('mousemove', move);
        addEventListener('touchmove', move, { passive: false });
        addEventListener('mouseup', up);
        addEventListener('touchend', up);
        wrap.addEventListener(
            'wheel',
            e => {
                e.preventDefault();
                const cx = r.x + r.w / 2,
                    cy = r.y + r.h / 2;
                r.w = Math.max(30, r.w * (e.deltaY < 0 ? 1.08 : 0.92));
                r.x = cx - r.w / 2;
                r.y = cy - r.w / shapes[shape][1] / 2;
                fit();
            },
            { passive: false }
        );
        const close = () => {
            removeEventListener('mousemove', move);
            removeEventListener('touchmove', move);
            removeEventListener('mouseup', up);
            removeEventListener('touchend', up);
            URL.revokeObjectURL(img.src);
            scrim.remove();
        };
        scrim.querySelectorAll('[data-a="x"]').forEach(b => (b.onclick = close));
        scrim.querySelectorAll('[data-s]').forEach(
            b =>
                (b.onclick = () => {
                    shape = b.dataset.s;
                    scrim.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b));
                    fit();
                })
        );
        scrim.querySelector('[data-a="ok"]').onclick = () => {
            // в шапке логотип около 90px, берём с запасом под чёткие экраны
            const H = 240,
                W = Math.round(H * shapes[shape][1]);
            const out = document.createElement('canvas');
            out.width = W;
            out.height = H;
            out.getContext('2d').drawImage(img, r.x / k, r.y / k, r.w / k, r.h / k, 0, 0, W, H);
            Store.set('logo', {
                src: out.toDataURL('image/jpeg', 0.9),
                round: shape === 'round',
                mode: (Store.get('logo', null) || {}).mode === 'replace' ? 'replace' : 'beside'
            });
            this.apply();
            close();
            if (SettingsUI.scrim) SettingsUI.draw();
            toast('Логотип поставлен');
        };
    },
    reset() {
        Store.set('logo', null);
        this.apply();
    }
};

// быстрая навигация в шапке форума: свои ссылки на разделы, похожие собираются в выпадающие группы
const QNAV_GROUPS = ['Жалобы', 'Обжалования', 'Заявки', 'Разделы'];
// заготовки: ссылки у каждого сервера свои, их подставляют в настройках или кнопкой «Добавить этот раздел»
const QNAV_PRESETS = [
    ['Жалобы на игроков', 'Жалобы'],
    ['Жалобы на администрацию', 'Жалобы'],
    ['Жалобы на лидеров', 'Жалобы'],
    ['Жалобы на агентов поддержки', 'Жалобы'],
    ['Жалобы на сотрудников', 'Жалобы'],
    ['Обжалования наказаний', 'Обжалования'],
    ['Заявки на лидеров', 'Заявки'],
    ['Заявки на агентов поддержки', 'Заявки'],
    ['RP-биографии', 'Разделы'],
    ['Рапорты', 'Разделы'],
    ['Админ-раздел', ''],
    ['Технический раздел', 'Разделы']
];

const QNav = {
    // стандартные группы и свои, добавленные в настройках
    groups() {
        const own = Settings.get().qnav.groups || [];
        return [...QNAV_GROUPS, ...own.filter(g => !QNAV_GROUPS.includes(g))];
    },
    items() {
        return (Settings.get().qnav.items || []).filter(i => i && i.name && i.url && this.safe(i.url));
    },
    // только ссылки этого форума
    safe(url) {
        try {
            return new URL(url, location.origin).origin === location.origin;
        } catch {
            return false;
        }
    },
    // путь раздела со слешем на конце: /forums/zhaloby.12 и /forums/zhaloby.12/ — одно и то же
    path(url) {
        try {
            const p = new URL(url, location.origin).pathname;
            return p.endsWith('/') ? p : p + '/';
        } catch {
            return '';
        }
    },
    active(url) {
        const p = this.path(url);
        const here = location.pathname.endsWith('/') ? location.pathname : location.pathname + '/';
        return p.length > 1 && here.startsWith(p);
    },
    // раздел, в котором сейчас находишься (для «Добавить этот раздел»)
    here() {
        const m = location.pathname.match(/^(.*\/forums\/[^/]+\/)/);
        if (!m) return null;
        const title = (document.querySelector('.p-title-value') || {}).textContent || document.title;
        return { url: location.origin + m[1], name: title.trim().replace(/\s+/g, ' ').slice(0, 40) };
    },
    add(name, url, group = '') {
        Settings.patch(x => {
            const list = x.qnav.items;
            const same = list.find(i => i.url === url);
            if (same) Object.assign(same, { name, group });
            else list.push({ id: 'q' + U.uid(), name, url, group });
        });
    },
    mount() {
        const cfg = Settings.get().qnav;
        let bar = document.getElementById('vd-qnav');
        if (!cfg.on) {
            if (bar) bar.remove();
            this.pin(false);
            return;
        }
        const spot = this.spot(cfg.place);
        if (!spot) return;
        // место поменяли в настройках — переносим
        if (bar && bar.dataset.place !== spot.place) {
            bar.remove();
            bar = null;
        }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'vd-qnav';
            bar.dataset.place = spot.place;
            bar.className = 'vd-qnav--' + spot.place;
            if (spot.before) spot.host.insertBefore(bar, spot.before);
            else spot.host.appendChild(bar);
        }
        this.render(bar);
    },
    // где стоит панель: главное меню, верхняя панель модератора или строка под меню
    PLACES: { top: 'Закреплённая панель сверху', nav: 'В главном меню', sub: 'В строке под меню' },
    // закреплённая сверху: у модераторов — их верхняя панель, у остальных — своя такая же
    pin(on, own = false) {
        // на телефоне панель модератора форума свёрнута — всегда своя полоса
        const staff = own ? null : document.querySelector('.p-staffBar');
        document.documentElement.classList.toggle('vd-toppin', on);
        // своя полоса (без строки «Модер.»): на телефоне липкая шапка форума встаёт под неё
        document.documentElement.classList.toggle('vd-topown', !!on && !staff);
        if (staff) staff.classList.toggle('vd-pinned', on);
        let tb = document.getElementById('vd-topbar');
        const sizeTo = el =>
            requestAnimationFrame(() =>
                document.documentElement.style.setProperty('--vd-top-h', (el ? el.offsetHeight : 0) + 'px')
            );
        if (!on || staff) {
            if (tb) tb.remove();
            sizeTo(on ? staff : null);
            return staff && on ? staff.querySelector('.p-staffBar-inner') || staff : null;
        }
        if (!tb) {
            tb = document.createElement('div');
            tb.id = 'vd-topbar';
            tb.innerHTML = '<div class="vd-topbar-inner"></div>';
            // на телефоне — прямо в <body>: у обёртки страницы обрезка по краям, и закрепление внутри неё не работает
            const wrap = (innerWidth > 650 && document.querySelector('.p-pageWrapper')) || document.body;
            wrap.insertBefore(tb, wrap.firstChild);
        }
        sizeTo(tb);
        return tb.firstChild;
    },
    spot(place) {
        if (place === 'staff') place = 'top';
        // телефон: меню форума свёрнуто в «гамбургер» — ссылки вверху: в строке «Модер.» (она и так закреплена),
        // а у кого её нет — своей полосой
        const phone = innerWidth <= 650;
        if (phone) place = 'top';
        if (place === 'top') {
            const host = this.pin(true);
            if (host) return { place, host };
        } else this.pin(false);
        if (place === 'sub') {
            const host = document.querySelector('.p-sectionLinks-inner');
            if (host) return { place, host };
        }
        const nav = document.querySelector('.p-nav-inner') || document.querySelector('.p-nav');
        if (!nav) return null;
        return { place: 'nav', host: nav, before: nav.querySelector(':scope > .p-nav-opposite') };
    },
    render(bar) {
        const items = this.items();
        const here = this.here();
        const groups = new Map();
        const parts = [];
        items.forEach(i => {
            if (i.group) {
                if (!groups.has(i.group)) {
                    groups.set(i.group, []);
                    parts.push({ group: i.group });
                }
                groups.get(i.group).push(i);
            } else parts.push(i);
        });
        const keep = bar.querySelector('.vd-qn-track');
        const was = keep ? keep.scrollLeft : 0;
        bar.innerHTML =
            '<button type="button" class="vd-qn-arr l" title="Влево">‹</button><div class="vd-qn-track"></div><button type="button" class="vd-qn-arr r" title="Вправо">›</button>';
        const track = bar.querySelector('.vd-qn-track');
        parts.forEach(p => {
            // группа из одной ссылки — просто ссылка
            if (p.group && groups.get(p.group).length === 1) p = groups.get(p.group)[0];
            if (p.group && !p.id) {
                const list = groups.get(p.group);
                const on = list.some(i => this.active(i.url));
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'vd-qn' + (on ? ' on' : '');
                b.innerHTML = `${U.esc(p.group)}${this.badge(list)}<span class="vd-qn-car">▾</span>`;
                b.onclick = e => {
                    e.stopPropagation();
                    // повторный клик по открытой группе закрывает список
                    if (this._open === b) return this.close();
                    this.menu(b, list);
                };
                track.appendChild(b);
            } else {
                const a = document.createElement('a');
                a.className = 'vd-qn' + (this.active(p.url) ? ' on' : '');
                a.href = new URL(p.url, location.origin).href;
                // раздел сервера («Сервер №49 | KHABAROVSK») — компактный квадратик с номером, полное имя в подсказке
                const srv = p.name.match(/^\s*сервер\s*№?\s*(\d{1,3})\b/i);
                if (srv) {
                    a.classList.add('vd-qn-sq');
                    a.title = p.name;
                    a.textContent = srv[1];
                } else a.textContent = p.name;
                a.insertAdjacentHTML('beforeend', this.badge([p]));
                track.appendChild(a);
            }
        });
        // в разделе форума, которого ещё нет в навигации, — предложить добавить
        const herePath = here && this.path(here.url);
        if (here && !items.some(i => this.path(i.url) === herePath)) {
            const add = document.createElement('button');
            add.type = 'button';
            add.className = 'vd-qn vd-qn-add';
            add.title = 'Добавить этот раздел в быструю навигацию';
            add.textContent = '+ этот раздел';
            add.onclick = () => SettingsUI.open('qnav');
            track.appendChild(add);
        }
        if (!items.length && !here) {
            const hint = document.createElement('button');
            hint.type = 'button';
            hint.className = 'vd-qn vd-qn-add';
            hint.textContent = '+ быстрая навигация';
            hint.onclick = () => SettingsUI.open('qnav');
            track.appendChild(hint);
        }
        this.scroller(bar, track, was);
    },
    // кнопок больше, чем влезает: стрелки по краям, колесо мыши и свайп листают вбок
    scroller(bar, track, was) {
        const [l, r] = bar.querySelectorAll('.vd-qn-arr');
        const sync = () => {
            const max = track.scrollWidth - track.clientWidth;
            l.hidden = track.scrollLeft <= 2;
            r.hidden = track.scrollLeft >= max - 2;
            bar.classList.toggle('fl', !l.hidden);
            bar.classList.toggle('fr', !r.hidden);
        };
        const step = d => track.scrollBy({ left: d * Math.max(120, track.clientWidth * 0.7), behavior: 'smooth' });
        l.onclick = () => step(-1);
        r.onclick = () => step(1);
        track.addEventListener(
            'scroll',
            () => {
                sync();
                this.close();
            },
            { passive: true }
        );
        track.addEventListener(
            'wheel',
            e => {
                if (track.scrollWidth <= track.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
                const max = track.scrollWidth - track.clientWidth;
                // упёрлись в край — колесо снова листает страницу
                if ((e.deltaY < 0 && track.scrollLeft <= 0) || (e.deltaY > 0 && track.scrollLeft >= max - 1)) return;
                e.preventDefault();
                track.scrollLeft += e.deltaY;
            },
            { passive: false }
        );
        if (this._ro) this._ro.disconnect();
        this._ro = new ResizeObserver(sync);
        this._ro.observe(track);
        // текущий раздел сразу виден
        const on = track.querySelector('.vd-qn.on');
        if (was) track.scrollLeft = was;
        else if (on && on.offsetLeft + on.offsetWidth > track.clientWidth) track.scrollLeft = on.offsetLeft - 24;
        sync();
    },
    // сколько открытых тем ждёт в разделе: первая страница раздела, раз в 5 минут
    COUNT_TTL: 5 * 60e3,
    badge(list) {
        if (!Settings.get().qnav.counts) return '';
        const c = Store.get('qncount', {}) || {};
        let n = 0,
            more = false,
            known = false;
        list.forEach(i => {
            const x = c[this.path(i.url)];
            if (!x) return;
            known = true;
            n += x.n;
            more = more || x.more;
        });
        if (!known) return '';
        const t = n + (more ? '+' : '');
        return `<span class="vd-qn-n${n ? ' hot' : ''}" title="Открытых тем, ждут ответа: ${t}">${t}</span>`;
    },
    // открытые и не закреплённые темы на странице списка
    countIn(doc, at = Date.now()) {
        const rows = [...doc.querySelectorAll('.structItem--thread')].filter(
            r =>
                !r.closest('.structItemContainer-group--sticky') &&
                !r.classList.contains('structItem--sticky') &&
                !r.querySelector('.structItem-status--locked, .structItem-status--sticky')
        );
        const all = doc.querySelectorAll(
            '.structItemContainer-group:not(.structItemContainer-group--sticky) .structItem--thread, .js-threadList .structItem--thread'
        ).length;
        const paged = !!doc.querySelector('.pageNav-page:not(.pageNav-page--current), .pageNav-jump--next');
        // все темы первой страницы открыты, а страниц больше — значит, открытых ещё больше
        return { n: rows.length, more: paged && rows.length > 0 && rows.length >= all, at };
    },
    async refreshCounts() {
        if (!Settings.get().qnav.counts || this._counting || document.hidden) return;
        this._counting = true;
        try {
            const c = Object.assign({}, Store.get('qncount', {}) || {});
            // время начала обхода: по нему следующий тик точно увидит запись устаревшей
            const started = Date.now();
            const paths = [...new Set(this.items().map(i => this.path(i.url)))].filter(p => /\/forums\//.test(p));
            // текущий раздел считаем прямо со страницы
            const herePath = this.here() && this.path(this.here().url);
            // только первая страница раздела без фильтров: со 2-й страницы или по префиксу число будет неверным
            const onFirst = herePath && location.pathname === herePath && !location.search;
            if (onFirst && paths.includes(herePath) && document.querySelector('.structItem--thread'))
                c[herePath] = this.countIn(document);
            let changed = !!(onFirst && paths.includes(herePath));
            for (const p of paths.slice(0, 12)) {
                // запас 30 с: иначе на следующем тике запись ещё «свежая» и обновление уходит на 10 минут
                if (c[p] && Date.now() - c[p].at < this.COUNT_TTL - 30e3) continue;
                try {
                    const r = await fetch(location.origin + p, { credentials: 'same-origin' });
                    if (!r.ok) continue;
                    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
                    c[p] = this.countIn(doc, started);
                    changed = true;
                } catch {
                    /* нет сети — попробуем в следующий раз */
                }
            }
            // чужие и удалённые разделы не храним
            Object.keys(c).forEach(k => paths.includes(k) || delete c[k]);
            if (changed) {
                Store.set('qncount', c);
                const bar = document.getElementById('vd-qnav');
                if (bar) this.render(bar);
            }
        } finally {
            this._counting = false;
        }
    },
    watchCounts() {
        if (this._cw) return;
        this._cw = true;
        setTimeout(() => this.refreshCounts(), 1500);
        setInterval(() => this.refreshCounts(), this.COUNT_TTL);
        document.addEventListener('visibilitychange', () => this.refreshCounts());
    },
    menu(anchor, list) {
        this.close();
        const m = document.createElement('div');
        m.id = 'vd-qnav-menu';
        list.forEach(i => {
            const a = document.createElement('a');
            a.href = new URL(i.url, location.origin).href;
            a.textContent = i.name;
            a.insertAdjacentHTML('beforeend', this.badge([i]));
            if (this.active(i.url)) a.className = 'on';
            m.appendChild(a);
        });
        document.body.appendChild(m);
        const r = anchor.getBoundingClientRect();
        m.style.top = r.bottom + 6 + 'px';
        m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
        anchor.classList.add('open');
        this._open = anchor;
        setTimeout(() => addEventListener('click', this._closer, { once: true }), 0);
    },
    _closer: () => QNav.close(),
    close() {
        const m = document.getElementById('vd-qnav-menu');
        if (m) m.remove();
        if (this._open) this._open.classList.remove('open');
        this._open = null;
    }
};
addEventListener('scroll', () => QNav.close(), { passive: true });
// повернули телефон или сузили окно через границу 650 px — переставляем панель
{
    let wasPhone = innerWidth <= 650;
    addEventListener(
        'resize',
        U.debounce(() => {
            const phone = innerWidth <= 650;
            if (phone === wasPhone) return;
            wasPhone = phone;
            const bar = document.getElementById('vd-qnav');
            if (bar) bar.remove();
            QNav.mount();
        }, 250)
    );
}

// всплывающее меню над выделенным текстом в поле с BBCode: цвет, жирный, курсив, размер
const BB_COLORS = [
    '#e5484d',
    '#ff7a45',
    '#f5c542',
    '#2fbf71',
    '#22b8a8',
    '#3aa0ff',
    '#a970ff',
    '#ff5fa2',
    '#ffffff',
    '#8b8f9a'
];
const BBPop = {
    attach(ta) {
        let pop = null;
        const hide = () => {
            if (pop) pop.remove();
            pop = null;
        };
        // обернуть выделение тегом; повторное нажатие того же тега снимает его
        const wrap = (open, close) => {
            const a = ta.selectionStart,
                b = ta.selectionEnd;
            let sel = ta.value.slice(a, b);
            const tag = open.match(/^\[(\w+)/)[1];
            const re = new RegExp(`^\\[${tag}(=[^\\]]*)?\\]([\\s\\S]*)\\[/${tag}\\]$`, 'i');
            let m = sel.match(re);
            // «[B]a[/B] и [B]b[/B]» — это два куска, а не один обёрнутый
            if (m && new RegExp(`\\[/${tag}\\]`, 'i').test(m[2])) m = null;
            sel =
                m && (open === `[${tag}]` || m[1] === open.slice(tag.length + 1, -1))
                    ? m[2]
                    : open + (m ? m[2] : sel) + close;
            ta.setRangeText(sel, a, b, 'select');
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.focus();
            place();
        };
        const clear = () => {
            const a = ta.selectionStart,
                b = ta.selectionEnd;
            const plain = ta.value.slice(a, b).replace(/\[\/?(COLOR|B|I|U|S|SIZE|FONT)(=[^\]]*)?\]/gi, '');
            ta.setRangeText(plain, a, b, 'select');
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.focus();
            place();
        };
        const build = () => {
            pop = U.h(`<div class="bbpop" role="toolbar">
                <span class="bbp-sw">${BB_COLORS.map(c => `<button data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}<label title="Свой цвет"><input type="color" value="#f5c542"></label></span>
                <span class="bbp-sep"></span>
                <button data-t="B"><b>Ж</b></button><button data-t="I"><i>К</i></button><button data-t="U"><u>П</u></button>
                <span class="bbp-sep"></span>
                <button data-z="-" title="Меньше">A−</button><button data-z="+" title="Крупнее">A+</button>
                <button data-x title="Убрать оформление">${icon('x', 12)}</button></div>`);
            // не терять выделение при клике по меню
            pop.addEventListener('mousedown', e => {
                if (e.target.type !== 'color') e.preventDefault();
            });
            pop.querySelectorAll('[data-c]').forEach(
                b => (b.onclick = () => wrap(`[COLOR=${b.dataset.c}]`, '[/COLOR]'))
            );
            const pick = pop.querySelector('input[type=color]');
            pick.onchange = () => wrap(`[COLOR=${pick.value}]`, '[/COLOR]');
            pop.querySelectorAll('[data-t]').forEach(
                b => (b.onclick = () => wrap(`[${b.dataset.t}]`, `[/${b.dataset.t}]`))
            );
            pop.querySelectorAll('[data-z]').forEach(
                b =>
                    (b.onclick = () => {
                        const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
                        // размер меняем, только если весь кусок одного размера
                        const whole = /^\[SIZE=(\d)\]([\s\S]*)\[\/SIZE\]$/i.exec(sel);
                        const own = whole && !/\[\/SIZE\]/i.test(whole[2]);
                        const cur = own ? +whole[1] : 4;
                        const n = Math.max(1, Math.min(7, cur + (b.dataset.z === '+' ? 1 : -1)));
                        const inner = own ? whole[2] : sel;
                        ta.setRangeText(
                            n === 4 ? inner : `[SIZE=${n}]${inner}[/SIZE]`,
                            ta.selectionStart,
                            ta.selectionEnd,
                            'select'
                        );
                        ta.dispatchEvent(new Event('input', { bubbles: true }));
                        ta.focus();
                        place();
                    })
            );
            pop.querySelector('[data-x]').onclick = clear;
            ta.parentNode.insertBefore(pop, ta);
        };
        let at = null;
        const place = () => {
            if (!pop) return;
            const host = ta.offsetParent || ta.parentNode;
            const hr = host.getBoundingClientRect(),
                tr = ta.getBoundingClientRect();
            const x = at ? at.x : tr.left + 40,
                y = at ? at.y : tr.top + 8;
            const w = pop.offsetWidth;
            pop.style.left = Math.max(0, Math.min(x - hr.left - w / 2, hr.width - w)) + 'px';
            pop.style.top = Math.max(tr.top - hr.top - pop.offsetHeight - 6, y - hr.top - pop.offsetHeight - 10) + 'px';
        };
        const check = e => {
            if (ta.selectionStart === ta.selectionEnd) return hide();
            if (e && e.clientX) at = { x: e.clientX, y: e.clientY };
            if (!pop) build();
            place();
        };
        ta.addEventListener('mouseup', check);
        ta.addEventListener('keyup', e => {
            if (e.shiftKey || e.key === 'Shift' || (e.ctrlKey && e.key === 'a')) {
                at = null;
                check();
            } else if (ta.selectionStart === ta.selectionEnd) hide();
        });
        ta.addEventListener('blur', () =>
            setTimeout(() => {
                const r = ta.getRootNode();
                if (pop && !pop.contains(r.activeElement)) hide();
            }, 150)
        );
        ta.addEventListener('scroll', place);
    }
};

// «Переместить темы»: вместо родного списка на 4000 разделов — поиск и разделы своего сервера, прокрутка одинаковая во всех браузерах.
// Родной <select> остаётся в форме (скрытым) и получает выбранное значение — отправка формы как у форума.
const MoveDlg = {
    SEL: 'select[name="target_node_id"]',
    // какие серверы показывать: из настройки («49, 12» или «все»), иначе сервер раздела, где открыта тема
    servers() {
        const raw = String((Settings.get().move || {}).servers || '').trim();
        if (/^(все|всё|all|\*)$/i.test(raw)) return null;
        const own = (raw.match(/\d+/g) || []).map(Number).filter(n => n > 0 && n < 1000);
        if (own.length) return own;
        const m = /Сервер\s*№\s*(\d+)/i.exec(Page.crumbs());
        if (m) return [Number(m[1])];
        const last = Store.get('moveSrv', null);
        return Array.isArray(last) && last.length ? last : null;
    },
    // дерево из родного списка: глубина — число неразрывных пробелов перед названием
    tree(sel) {
        const out = [],
            stack = [];
        [...sel.options].forEach((o, i) => {
            const raw = o.textContent || '';
            const depth = (raw.match(/^[\s ]*/)[0].match(/ /g) || []).length;
            const t = raw.replace(/^[\s ]+/, '').trim();
            stack.length = depth;
            const n = { i, v: o.value, t, depth, dis: o.disabled, up: stack.filter(Boolean) };
            stack[depth] = n;
            out.push(n);
        });
        return out;
    },
    srvOf(n) {
        for (const x of [n, ...n.up.slice().reverse()]) {
            const m = /Сервер\s*№\s*(\d+)/i.exec(x.t);
            if (m) return Number(m[1]);
        }
        return 0;
    },
    // разделы сервера: его ветка, а также разделы с его названием («Технический раздел | KHABAROVSK»)
    allowed(nodes, nums) {
        if (!nums) return nodes;
        const set = new Set(nums);
        const names = new Set();
        nodes.forEach(n => {
            const m = /Сервер\s*№\s*(\d+)\s*\|\s*([A-ZА-ЯЁ-]+)/i.exec(n.t);
            if (m && set.has(Number(m[1]))) names.add(m[2].toUpperCase());
        });
        const byName = n => {
            const m = /\|\s*([A-ZА-ЯЁ-]+)\s*$/i.exec(n.t);
            return !!m && names.has(m[1].toUpperCase());
        };
        const ok = n => set.has(this.srvOf(n)) || byName(n) || n.up.some(byName);
        return nodes.filter(ok);
    },
    css() {
        if (document.getElementById('vd-move-css')) return;
        const st = document.createElement('style');
        st.id = 'vd-move-css';
        st.textContent = `
.vd-mv { --a: var(--vd-acc, #ffd400); display: flex; flex-direction: column; gap: 8px; width: 100%; font-size: 13px; color: #e8eaef; }
.vd-mv-top { display: flex; gap: 8px; align-items: center; }
.vd-mv-q { flex: 1; min-width: 0; height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,.12); background: rgba(8,9,13,.55); color: #fff; font: inherit; outline: none; }
.vd-mv-q:focus { border-color: color-mix(in srgb, var(--a) 60%, transparent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--a) 18%, transparent); }
.vd-mv-srv { flex: none; font-size: 12px; color: #aeb3bd; white-space: nowrap; }
.vd-mv-list { max-height: min(52vh, 460px); overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y;
  border-radius: 12px; border: 1px solid color-mix(in srgb, var(--a) 14%, rgba(255,255,255,.06)); background: color-mix(in srgb, var(--vd-block, #0b0d12) 45%, rgba(5,6,9,.55)); padding: 4px;
  scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--a) 55%, transparent) transparent; }
.vd-mv-list::-webkit-scrollbar { width: 8px; }
.vd-mv-list::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--a) 50%, transparent); border-radius: 8px; }
.vd-mv-h { padding: 8px 10px 4px; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: color-mix(in srgb, var(--a) 70%, #fff); }
.vd-mv-sub { text-transform: none; letter-spacing: 0; font-size: 12px; color: #aeb3bd; }
.vd-mv-i { display: block; width: 100%; text-align: left; border: 0; background: none; color: inherit; font: inherit; padding: 7px 10px; border-radius: 8px; cursor: pointer; line-height: 1.3; }
.vd-mv-i:hover, .vd-mv-i.hl { background: rgba(255,255,255,.07); }
.vd-mv-i.on { background: color-mix(in srgb, var(--a) 22%, transparent); box-shadow: inset 3px 0 0 var(--a); color: #fff; font-weight: 600; }
.vd-mv-i small { display: block; font-size: 11px; color: #8d929c; font-weight: 400; margin-top: 1px; }
.vd-mv-i mark { background: none; color: var(--a); font-weight: 700; }
.vd-mv-none { padding: 14px 10px; color: #8d929c; }
.vd-mv-to { font-size: 12.5px; color: #aeb3bd; }
.vd-mv-to b { color: #fff; }
.vd-mv-to:empty { display: none; }
.vd-mv-hide { display: none !important; }
`;
        document.head.appendChild(st);
    },
    attach(sel) {
        if (sel.__vdMove) return;
        sel.__vdMove = true;
        this.css();
        const all = this.tree(sel);
        const nums = this.servers();
        const base = this.allowed(all, nums);
        // список своего сервера пуст (в форме его нет) — показываем все разделы
        const pool = base.some(n => !n.dis) ? base : all;
        const scoped = pool !== all;
        const box = U.h(`<div class="vd-mv">
  <div class="vd-mv-top"><input class="vd-mv-q" type="search" placeholder="Поиск раздела" autocomplete="off">${scoped ? `<span class="vd-mv-srv">${nums.length > 1 ? 'Серверы' : 'Сервер'} №${nums.join(', №')}</span>` : ''}</div>
  <div class="vd-mv-list" role="listbox"></div>
  <div class="vd-mv-to"></div>
</div>`);
        const q = box.querySelector('.vd-mv-q'),
            list = box.querySelector('.vd-mv-list'),
            to = box.querySelector('.vd-mv-to');
        const path = n => n.up.map(x => x.t).join(' › ');
        const showTo = () => {
            const n = all.find(x => x.v === sel.value && !x.dis);
            to.innerHTML = n && sel.selectedIndex > -1 && sel.dataset.vdPicked ? `Куда: <b>${U.esc(n.t)}</b>${n.up.length ? ' · ' + U.esc(path(n)) : ''}` : '';
        };
        const pick = n => {
            sel.value = n.v;
            sel.dataset.vdPicked = '1';
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            if (scoped) Store.set('moveSrv', nums);
            list.querySelectorAll('.vd-mv-i.on').forEach(b => b.classList.remove('on'));
            const b = list.querySelector(`.vd-mv-i[data-v="${CSS.escape(n.v)}"]`);
            if (b) b.classList.add('on');
            showTo();
        };
        const mark = (t, qq) => {
            const i = U.norm(t).indexOf(qq);
            return i < 0 ? U.esc(t) : U.esc(t.slice(0, i)) + '<mark>' + U.esc(t.slice(i, i + qq.length)) + '</mark>' + U.esc(t.slice(i + qq.length));
        };
        let items = [],
            hl = -1;
        const draw = () => {
            const qq = U.norm(q.value).trim();
            const cur = sel.dataset.vdPicked ? sel.value : '';
            let html = '';
            items = [];
            if (qq) {
                // поиск: подходящие по названию или по пути, путь — подписью
                pool.filter(n => !n.dis && (U.norm(n.t).includes(qq) || U.norm(path(n)).includes(qq))).forEach(n => {
                    items.push(n);
                    html += `<button type="button" class="vd-mv-i${n.v === cur ? ' on' : ''}" data-v="${U.esc(n.v)}" data-k="${items.length - 1}">${mark(n.t, qq)}${n.up.length ? `<small>${U.esc(path(n))}</small>` : ''}</button>`;
                });
            } else {
                // дерево по группам: заголовок — путь до ветки, ветка с большим числом разделов (сам сервер) — первой
                const inPool = new Set(pool);
                const groups = new Map();
                pool.forEach(n => {
                    const out = n.up.filter(x => !inPool.has(x));
                    const key = out.map(x => x.t).join(' › ');
                    if (!groups.has(key)) groups.set(key, { key, base: out.length, rows: [] });
                    groups.get(key).rows.push(n);
                });
                [...groups.values()]
                    .sort((x, y) => y.rows.length - x.rows.length)
                    .forEach(g => {
                        if (g.key) html += `<div class="vd-mv-h">${U.esc(g.key)}</div>`;
                        g.rows.forEach(n => {
                            const pad = 10 + Math.max(0, n.depth - g.base) * 14;
                            if (n.dis) {
                                html += `<div class="vd-mv-h vd-mv-sub" style="padding-left:${pad}px">${U.esc(n.t)}</div>`;
                                return;
                            }
                            items.push(n);
                            html += `<button type="button" class="vd-mv-i${n.v === cur ? ' on' : ''}" data-v="${U.esc(n.v)}" data-k="${items.length - 1}" style="padding-left:${pad}px">${U.esc(n.t)}</button>`;
                        });
                    });
            }
            list.innerHTML = html || '<div class="vd-mv-none">Ничего не найдено</div>';
            hl = -1;
        };
        const light = k => {
            const bs = list.querySelectorAll('.vd-mv-i');
            bs.forEach(b => b.classList.remove('hl'));
            hl = Math.max(0, Math.min(items.length - 1, k));
            const b = bs[hl];
            if (b) b.classList.add('hl'), b.scrollIntoView({ block: 'nearest' });
        };
        list.addEventListener('click', e => {
            const b = e.target.closest('.vd-mv-i');
            if (b) pick(items[Number(b.dataset.k)]);
        });
        q.addEventListener('input', draw);
        q.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                light(hl + (e.key === 'ArrowDown' ? 1 : -1));
            } else if (e.key === 'Enter') {
                // Enter не отправляет форму: только выбирает раздел
                e.preventDefault();
                const n = items[hl < 0 ? 0 : hl];
                if (n) pick(n);
            }
        });
        draw();
        showTo();
        sel.classList.add('vd-mv-hide');
        sel.after(box);
        this.dress(sel);
        // на телефоне клавиатура сама не открывается — фокус только на ПК
        if (matchMedia('(pointer:fine)').matches) setTimeout(() => q.focus(), 50);
    },
    // окно форума вокруг списка: поля столбиком, вопрос — коротко («Переместить 2 темы»)
    dress(sel) {
        const ov = sel.closest('.overlay');
        if (ov) ov.classList.add('vd-mvo');
        const form = sel.form;
        if (form) form.classList.add('vd-mvf');
        const info = form && form.querySelector('.formInfoRow');
        const m = info && /переместить\s+(\d+)/i.exec(info.textContent);
        if (m) {
            const n = Number(m[1]);
            const w = n % 10 === 1 && n % 100 !== 11 ? 'тему' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'темы' : 'тем';
            info.innerHTML = `Переместить <b>${n}</b> ${w}`;
        }
    },
    // плашка «Темы (N) · действие · Выполнить» внизу: вместо полосы во всю ширину — по центру, в цветах темы
    barCss() {
        if (document.getElementById('vd-imod-css')) return;
        const st = document.createElement('style');
        st.id = 'vd-imod-css';
        st.textContent = `
.inlineModBar { background: none !important; border: 0 !important; box-shadow: none !important; pointer-events: none; left: 0 !important; right: 0 !important; bottom: 14px !important; padding: 0 !important; }
.inlineModBar-inner { pointer-events: auto; display: flex !important; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center;
  width: max-content !important; max-width: calc(100vw - 24px); margin: 0 auto !important; padding: 8px 10px 8px 16px !important;
  border-radius: 16px; background: linear-gradient(135deg, color-mix(in srgb, var(--vd-acc, #ffd400) 14%, transparent), color-mix(in srgb, var(--vd-acc2, var(--vd-acc, #ffd400)) 8%, transparent) 60%, transparent), color-mix(in srgb, var(--vd-block, #15171d) 80%, transparent) !important;
  backdrop-filter: blur(16px) saturate(1.3); -webkit-backdrop-filter: blur(16px) saturate(1.3);
  border: 1px solid color-mix(in srgb, var(--vd-acc, #ffd400) 35%, transparent) !important;
  box-shadow: 0 18px 40px -12px rgba(0,0,0,.9), 0 0 0 1px rgba(0,0,0,.4), 0 0 30px -12px var(--vd-acc, #ffd400) !important; animation: vdImodIn .22s ease-out; }
@keyframes vdImodIn { from { transform: translateY(16px); opacity: 0; } }
.inlineModBar-title { font-weight: 700; color: #fff !important; font-size: 13px; }
.inlineModBar .iconic, .inlineModBar label { color: #c9cdd5 !important; font-size: 12.5px; }
.inlineModBar select { height: 34px; border-radius: 10px !important; min-width: 190px; background-color: rgba(255,255,255,.06) !important; border: 1px solid rgba(255,255,255,.12) !important; color: #fff !important; }
.inlineModBar select option { background: #15171d; color: #fff; }
.inlineModBar .button, .inlineModBar button { height: 34px; border-radius: 10px !important; }
.inlineModBar-close, .inlineModBar .js-inlineModClose { display: inline-grid !important; place-items: center; width: 30px; height: 30px; border-radius: 9px; color: #aeb3bd !important; background: rgba(255,255,255,.05); text-decoration: none !important; }
.inlineModBar-close:hover, .inlineModBar .js-inlineModClose:hover { color: #fff !important; background: rgba(229,72,77,.35); }
@media (max-width: 650px) { .inlineModBar { bottom: 70px !important; } .inlineModBar-inner { width: auto !important; margin: 0 10px !important; padding: 8px 10px !important; row-gap: 8px; } .inlineModBar select { min-width: 0; flex: 1 1 150px; } }
/* окно «Переместить темы» */
.overlay.vd-mvo { max-width: 620px !important; border-radius: 16px !important; overflow: clip; background: radial-gradient(120% 220px at 0 0, color-mix(in srgb, var(--vd-acc, #ffd400) 12%, transparent), transparent), color-mix(in srgb, var(--vd-block, #15171d) 84%, transparent) !important; backdrop-filter: blur(18px) saturate(1.3); -webkit-backdrop-filter: blur(18px) saturate(1.3);
  border: 1px solid color-mix(in srgb, var(--vd-acc, #ffd400) 30%, transparent) !important; box-shadow: 0 40px 80px -24px rgba(0,0,0,.95) !important; }
.vd-mvo .overlay-title { background: linear-gradient(90deg, color-mix(in srgb, var(--vd-acc, #ffd400) 26%, transparent), color-mix(in srgb, var(--vd-acc2, var(--vd-acc, #ffd400)) 12%, transparent) 55%, transparent) !important; color: #fff !important; border-bottom: 1px solid color-mix(in srgb, var(--vd-acc, #ffd400) 25%, transparent) !important; font-size: 16px !important; font-weight: 700 !important; padding: 14px 18px !important; }
.vd-mvo .overlay-content { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
.vd-mvf .block-container { background: transparent !important; border: 0 !important; box-shadow: none !important; }
.vd-mvf .block-body { padding: 14px 18px 4px !important; }
.vd-mvf .formInfoRow { text-align: left !important; padding: 0 0 12px !important; border: 0 !important; background: none !important; font-size: 14px; color: #c9cdd5; }
.vd-mvf .formInfoRow b { color: var(--vd-acc, #ffd400); }
.vd-mvf .formRow { display: block !important; width: 100% !important; margin: 0 0 12px !important; border: 0 !important; }
.vd-mvf .formRow > dt, .vd-mvf .formRow > dd { margin: 0 !important; display: block !important; width: auto !important; text-align: left !important; padding: 0 !important; background: none !important; border: 0 !important; }
.vd-mvf .formRow > dt { padding-bottom: 6px !important; }
.vd-mvf .formRow > dt .formRow-label { font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #8d929c !important; }
.vd-mvf .formRow > dt:empty, .vd-mvf .formRow > dt:not(:has(*)) { display: none !important; }
.vd-mvf .formRow:not(.formSubmitRow) > dd:not(:has(.vd-mv)) { padding: 10px 12px !important; border-radius: 12px; background: rgba(255,255,255,.035) !important; border: 1px solid rgba(255,255,255,.07) !important; }
.vd-mvf .inputChoices { margin: 0 !important; padding: 0 !important; list-style: none !important; }
.vd-mvf .inputChoices-choice { padding: 3px 0 !important; }
.vd-mvf .formSubmitRow { position: sticky; bottom: 0; z-index: 2; margin: 0 !important; padding: 12px 18px !important; width: auto !important;
  background: color-mix(in srgb, var(--vd-block, #15171d) 70%, transparent) !important; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border-top: 1px solid color-mix(in srgb, var(--vd-acc, #ffd400) 18%, transparent) !important; }
.vd-mvf .formSubmitRow-bar { display: none !important; }
.vd-mvf .formSubmitRow-controls { padding: 0 !important; margin: 0 !important; display: flex; justify-content: flex-end; }
.vd-mvf .formSubmitRow .button--primary { min-width: 160px; justify-content: center; }
`;
        (document.head || document.documentElement).appendChild(st);
    },
    scan(root) {
        (root || document).querySelectorAll(this.SEL).forEach(s => {
            try {
                this.attach(s);
            } catch (err) {
                console.warn('VERDICT:', err);
            }
        });
    },
    start() {
        this.barCss();
        this.scan();
        // окна форума добавляются прямо в <body>: следим только за его детьми, без всего дерева страницы
        new MutationObserver(ms => {
            for (const m of ms)
                for (const n of m.addedNodes)
                    if (n.nodeType === 1 && n.querySelector && n.querySelector(this.SEL)) this.scan(n);
        }).observe(document.body, { childList: true });
        // содержимое окна иногда вставляется в уже добавленный контейнер — проверяем ещё раз после кликов
        const later = U.debounce(() => this.scan(), 700);
        document.addEventListener('click', later, true);
        // перемещать «в никуда» нельзя: без выбора раздела кнопка «Переместить» просит выбрать
        document.addEventListener(
            'submit',
            e => {
                const sel = e.target && e.target.querySelector && e.target.querySelector(this.SEL);
                if (!sel || !sel.__vdMove || sel.dataset.vdPicked) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                toast('Выбери раздел, куда переместить', 'info');
                const q = sel.parentNode.querySelector('.vd-mv-q');
                if (q) q.focus();
            },
            true
        );
    }
};

// возраст темы рядом с датой создания: «6д 9ч»; чем дольше тема ждёт, тем заметнее метка
const Age = {
    text(ms) {
        const m = Math.max(0, Math.floor(ms / 60000));
        if (m < 60) return m + 'м';
        const h = Math.floor(m / 60);
        if (h < 24) return h + 'ч ' + (m % 60) + 'м';
        const d = Math.floor(h / 24);
        return d + 'д ' + (h % 24) + 'ч';
    },
    level(ms) {
        const h = ms / 3600000;
        return h < 12 ? 'ok' : h < 48 ? 'warn' : 'late';
    },
    // дата создания: в списке тем и в шапке открытой темы
    targets() {
        const out = [];
        document.querySelectorAll('.structItem--thread').forEach(row => {
            if (row.querySelector('.structItem-status--locked')) return;
            const t = row.querySelector('.structItem-startDate time[data-time], .structItem-startDate time[datetime]');
            if (t) out.push([t, t.closest('.structItem-startDate')]);
        });
        const head = document.querySelector('.p-description time[data-time], .p-description time[datetime]');
        if (
            head &&
            !document.querySelector(
                '.p-body-header .structItem-status--locked, .blockStatus--locked, .blockStatus-message--locked'
            )
        ) {
            const li = head.closest('li') || head;
            out.push([head, li]);
        }
        return out;
    },
    created(t) {
        const s = Number(t.getAttribute('data-time'));
        return s ? s * 1000 : Date.parse(t.getAttribute('datetime')) || 0;
    },
    draw() {
        if (!Settings.get().threadAge) {
            document.querySelectorAll('.vd-age').forEach(e => e.remove());
            return;
        }
        const now = Date.now();
        this.targets().forEach(([t, place]) => {
            const at = this.created(t);
            if (!at) return;
            let b = place.nextElementSibling;
            if (!b || !b.classList.contains('vd-age')) {
                b = document.createElement(place.tagName === 'LI' ? 'li' : 'span');
                b.className = 'vd-age';
                place.after(b);
            }
            const ms = now - at;
            const txt = this.text(ms);
            if (b.dataset.t === txt) return;
            b.dataset.t = txt;
            b.dataset.l = this.level(ms);
            const lvl = { ok: 'свежая', warn: 'ждёт больше 12 часов', late: 'ждёт больше 2 суток' }[b.dataset.l];
            b.title = `С создания темы прошло ${txt} — ${lvl}. Кольцо заполняется за двое суток ожидания`;
            // кольцо заполняется за двое суток ожидания
            const pct = Math.max(4, Math.min(100, Math.round((ms / (48 * 3600e3)) * 100)));
            b.innerHTML = `<svg class="vd-age-ring" viewBox="0 0 20 20"><circle class="bg" cx="10" cy="10" r="7.5"/><circle class="fg" cx="10" cy="10" r="7.5" pathLength="100" stroke-dasharray="${pct} 100"/></svg>${txt}`;
        });
    },
    start() {
        this.draw();
        if (this._t) return;
        this._t = setInterval(() => document.hidden || this.draw(), 60000);
        Bus.on('settings', () => this.draw());
    }
};

// настройки; пятое поле — короткая подпись в боковом меню (в две строки не переносится)
const SETTINGS_TABS = [
    ['role', 'badge', 'Должность', 'Какие разделы и вердикты показывать'],
    ['answers', 'pen', 'Ответы', 'Свои ответы и разделы, импорт и экспорт'],
    ['look', 'star', 'Оформление ответа', 'Как ответ выглядит в теме'],
    ['themes', 'palette', 'Темы', 'Готовые темы, цвета, фон и прозрачность'],
    ['status', 'lock', 'Статусы и поведение', 'Префиксы, подсказки, горячие клавиши', 'Поведение'],
    ['qnav', 'forward', 'Навигация', 'Быстрые кнопки разделов в шапке форума'],
    ['mystats', 'bolt', 'Моя статистика', 'Сколько ответов ты дал: по дням, вердиктам и разделам'],
    ['autograph', 'pen', 'Автограф', 'Подпись на стене профиля: стиль и свой текст'],
    ['contact', 'chat', 'Связь с разработчиком', 'Идеи, ошибки и свои шаблоны', 'Связь'],
    ['about', 'shield', 'О скрипте', 'Приватность и защита авторства']
];
// готовые темы; фото с Unsplash, авторы во вкладке «О скрипте»
const UNSPLASH = (id, w = 1920) => `https://unsplash.com/photos/${id}/download?force=true&w=${w}`;
// своё фото под размер экрана (до 2560×1440), со сглаживанием при уменьшении
function fitCanvas(img) {
    const W = wallW(),
        k = Math.min(1, W / img.width, Math.round((W * 9) / 16) / img.height);
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k);
    cv.height = Math.round(img.height * k);
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
}
// подпись ответа в списке: текст, а у передачи без текста — её итоговая строка («Передано …»)
function rowSub(item, pack) {
    const t = String(item.text || '')
        .replace(/\n/g, ' ')
        .trim();
    if (t) return t;
    const tail = item.tail !== undefined ? item.tail : Tails.get(pack && pack.kind, item.verdict);
    return String(tail || '').trim() === '-' ? '' : String(tail || '').trim();
}
// одна и та же тема с разной шириной фото (экран сменился, старая сборка ставила 1920)
const noW = url => String(url || '').replace(/&w=\d+$/, '');
// запасной фон, если фото не загрузилось
const CAT_FALLBACK = {
    storm: ['thunder', 77],
    city: ['nightroad', 1902],
    neon: ['neon', 1201],
    sky: ['stars', 1005],
    abstract: ['smoke', 1003],
    cars: ['nightroad', 1907],
    dev: ['relief', 2000]
};
const THEME_CATS = [
    ['storm', 'Гроза', 'storm'],
    ['city', 'Ночной город', 'moon'],
    ['neon', 'Неон и дождь', 'cloud'],
    ['sky', 'Небо и звёзды', 'star'],
    ['abstract', 'Абстракция', 'palette'],
    ['cars', 'Машины', 'bolt'],
    ['esport', 'Киберспорт', 'star'],
    ['simple', 'Однотонные', 'check']
];
const ph = (cat, name, id, author, accent, accent2, fx, extra) =>
    Object.assign({ cat, name, photo: id, author, accent, accent2, fx }, extra || {});
// живой фон-видео с Mixkit: ролик 720p (браузер кэширует его на год), превью — кадр из ролика
const MIXKIT = (id, q = 720) => ({
    mp4: `https://assets.mixkit.co/videos/${id}/${id}-${q}.mp4`,
    poster: `https://assets.mixkit.co/videos/${id}/${id}-thumb-${q}-0.jpg`
});
const vd = (cat, name, id, accent, accent2, extra) =>
    Object.assign({ cat, name, video: id, accent, accent2, fx: 'none', dim: 0.35 }, extra || {});
// ролик с YouTube фоном: встроенный плеер без звука, по кругу; кадр-превью — обложка ролика
const YT_POSTER = (id, big = true) => `https://i.ytimg.com/vi/${id}/${big ? 'maxresdefault' : 'hqdefault'}.jpg`;
// ссылка YouTube → id ролика и отрезок: «…?v=ID&t=83» или «ссылка 1:23-1:31»
function parseYt(text) {
    const s = String(text || '').trim();
    const m = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
    if (!m) return null;
    const sec = v => v.split(':').reduce((a, x) => a * 60 + Number(x), 0);
    const r = s.match(/(\d{1,2}(?::\d{2}){1,2})\s*[-–—]\s*(\d{1,2}(?::\d{2}){1,2})/);
    const t = s.match(/[?&](?:t|start)=(\d+)/);
    const start = r ? sec(r[1]) : t ? Number(t[1]) : 0,
        end = r ? sec(r[2]) : 0;
    return { id: m[1], start, end: end > start ? end : 0 };
}
// фото Pexels (бесплатная лицензия): файл отдаётся напрямую нужной ширины
const PEXELS = (id, w = 1920) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;
const px = (cat, name, id, accent, accent2, extra) =>
    Object.assign({ cat, name, pexels: id, accent, accent2, fx: 'none', dim: 0.3 }, extra || {});
const gn = (cat, name, gen, seed, accent, accent2, fx, extra) =>
    Object.assign({ cat, name, gen, seed, accent, accent2, fx }, extra || {});
const THEME_PRESETS = [
    // фото Unsplash без входа больше не отдаются (401): темы — живые видео Mixkit (бесплатная лицензия) и рисунки кодом.
    // was — id прежнего фото: у кого была выбрана фото-тема, она сама переключится на свою замену
    gn('storm', 'Чёрная гроза', 'thunder', 77, '#8fa8ff', '#d6deff', 'lightning', { dim: 0.15, tod: 'night', star: true }),
    vd('storm', 'Гроза в горах', 4422, '#c9a6ff', '#ffb454', { was: 'Qava0gzXYSo' }),
    vd('storm', 'Молнии в тучах', 29354, '#8fa8ff', '#d6deff', { was: '3wnG56iHn2g' }),
    vd('storm', 'Буря над хребтом', 4423, '#9db4ff', '#ffb454'),
    gn('storm', 'Разряд', 'plasma', 3102, '#6fd0ff', '#b58cff', 'lightning', { dim: 0.2, was: 'v501xq7qPaI' }),
    gn('storm', 'Молния над полем', 'fieldstorm', 3104, '#c9b8ff', '#8fa8ff', 'lightning', { dim: 0.2, was: '2Qv41Ccof1Q' }),

    gn('city', 'Black Russia', 'nightroad', 1902, '#e5484d', '#ff7a45', 'rain'),
    gn('city', 'Серпантин', 'serpentine', 3206, '#ffa94d', '#e5484d', 'none', { was: 'sMnbkGmCuNw', live: true }),
    vd('city', 'Небоскрёбы', 49845, '#5ab0ff', '#ffb454', { was: 'iheEOFTXRPM' }),
    vd('city', 'Проспект с высоты', 49846, '#ff7a45', '#ffd27a', { was: 'bwmkM2AR9tA' }),
    vd('city', 'Развязка ночью', 11, '#ffb454', '#ff4d4d', { was: 'Gqx9V1Vsr3M' }),
    vd('city', 'Кольцо', 50998, '#ffd27a', '#e5484d'),
    vd('city', 'Ночной Токио', 28687, '#ff4d4d', '#ffd27a', { was: '6zUdG9TbSfY' }),
    vd('city', 'Токийская башня', 20061, '#ff7a45', '#ffd27a'),
    vd('city', 'Ночной залив', 4455, '#7cc4ff', '#ffd27a'),
    vd('city', 'Улица в огнях', 20077, '#ffb454', '#7cc4ff', { was: 'F-iQE69s2ac' }),

    vd('neon', 'Дождливая ночь', 4331, '#c56bff', '#3ad1ff', { was: 'uZA3P4sA3tM' }),
    vd('neon', 'Дождь на стекле', 2846, '#ffb454', '#ff4d4d', { dim: 0.45, was: 'Imvn4PWHPcQ' }),
    vd('neon', 'Таймс-сквер в дождь', 4332, '#ff4d4d', '#3ad1ff'),
    vd('neon', 'Неоновые вывески', 4447, '#ff4fa3', '#3ad1ff', { was: 'GZIk-Sq9PGg' }),
    vd('neon', 'Отель', 41154, '#ff6a3d', '#3ad1ff'),
    vd('neon', 'Ночной переулок', 4451, '#ffb454', '#ff6a3d', { dim: 0.45, was: 'G0KVzxBb2xo' }),
    vd('neon', 'Капли на асфальте', 27704, '#9db4ff', '#ffd27a', { was: 'Q8gsXy6C2g0' }),
    vd('neon', 'Красный неон', 35644, '#ff2d55', '#ff7a90'),
    vd('neon', 'Неоновый тоннель', 35327, '#d04bff', '#3ad1ff'),

    vd('sky', 'Сияние над озером', 4037, '#3ddc97', '#a3ff6b', { was: 'B-vjWtZLC9g' }),
    vd('sky', 'Сияние в лесу', 4034, '#b6ff5c', '#3ddc97'),
    vd('sky', 'Бирюзовое сияние', 4038, '#3ddcc4', '#7cf3ff', { dim: 0.45, was: 'bFkZVRP0VlQ' }),
    vd('sky', 'Сияние в горах', 4039, '#9be86b', '#c58af9'),
    vd('sky', 'Млечный путь над горами', 4148, '#8fb6ff', '#ffb48a', { was: 'UeRIcbTthwE' }),
    vd('sky', 'Звёздный дождь', 14468, '#c58af9', '#ffb48a'),
    vd('sky', 'Галактика', 1610, '#d6deff', '#8fb6ff'),
    vd('sky', 'Туманность', 30889, '#ffd6a5', '#7cc4ff'),
    vd('sky', 'Луна', 4433, '#d6deff', '#ffd6a5'),
    vd('sky', 'Звёзды над озером', 1704, '#7cc4ff', '#ffd6a5', { was: 'uj-w-v7OFT4' }),
    gn('sky', 'Луна над пиками', 'peaks', 3405, '#7fd6d0', '#cfeff0', 'none', { was: 'qNXhVgRfU0E' }),
    gn('sky', 'Млечный путь', 'milkyway', 3403, '#ffcf96', '#8fb6ff', 'fireflies'),
    gn('sky', 'Космос', 'cosmos', 1005, '#5fa8d3', '#c58af9', 'none'),

    gn('abstract', 'Рельеф', 'relief', 2000, '#ff4d6d', '#5b7bd6', 'none', { star: true }),
    gn('abstract', 'Рельеф: изумруд', 'relief', 2002, '#2ec4b6', '#cbf3f0', 'none'),
    gn('abstract', 'Рельеф: фиолет', 'relief', 2003, '#9d7bff', '#ffe1ff', 'none'),
    gn('abstract', 'Рельеф: закат', 'relief', 2004, '#ff7a2f', '#ffd29d', 'none'),
    vd('abstract', 'Дымка', 50956, '#b8c6d6', '#8b8f9a'),
    vd('abstract', 'Тёмный дым', 1965, '#9aa6b4', '#5ab0ff'),
    gn('abstract', 'Красные волны', 'ribbons', 3501, '#e5484d', '#ff7a45', 'none', { was: 'GycPY2LU2Ew' }),
    gn('abstract', 'Линии', 'flowlines', 3502, '#ff3b3b', '#ff9e7a', 'none', { was: 'dFcotJdXzXw' }),
    gn('abstract', 'Хром', 'metal', 3503, '#c8d2de', '#7c8a9c', 'none', { was: 'kCOWXaq56ho' }),
    gn('abstract', 'Фиолетовый дым', 'smoke', 1003, '#9d7bff', '#ff8fd0', 'none'),
    gn('abstract', 'Синтвейв', 'synth', 1001, '#ff3864', '#ffb86b', 'none'),

    vd('cars', 'Огни трассы', 4067, '#ff4d4d', '#ffd27a'),
    vd('cars', 'Ночная поездка', 42039, '#ffb454', '#ff4d4d', { was: '0eGRcXpR2_g' }),
    vd('cars', 'Тоннель', 2026, '#ffd27a', '#ff7a45'),
    vd('cars', 'Ночное шоссе', 34562, '#c8cdd6', '#ff4d4d'),
    px('cars', 'Nissan 370Z', 919073, '#ff5a3d', '#c8cdd6'),
    px('cars', 'Lamborghini Aventador SVJ', 8664302, '#c8cdd6', '#5ab0ff'),
    px('cars', 'Lamborghini в гараже', 8664298, '#5ab0ff', '#c8cdd6'),
    px('cars', 'Huracán в темноте', 27968215, '#d6deff', '#8b8f9a'),
    px('cars', 'Mercedes', 27517027, '#ffb020', '#ff7a45'),
    px('cars', 'BMW M5', 17888840, '#3ad1c4', '#ffd27a'),
    px('cars', 'BMW M4', 11576199, '#c8cdd6', '#ff4d4d'),
    px('cars', 'Lancer Evolution', 12590851, '#ff3b3b', '#c8cdd6'),
    px('cars', 'Ночная заправка', 13010595, '#8f6bff', '#ff4d4d'),
    px('cars', 'Ночная сходка', 9661473, '#ff3b5c', '#ffd27a'),
    px('cars', 'Гараж суперкаров', 5050535, '#ffd27a', '#c8cdd6'),
    gn('cars', 'На скорости', 'speed', 3601, '#ff3b3b', '#c8cdd6', 'none', { was: '2QIQhVB4sOE' }),
    gn('cars', 'RS6', 'taillights', 3603, '#e5484d', '#8b8f9a', 'rain', { was: 'krETJVsnWeA' }),

    { cat: 'esport', name: 's1mple — автограф', yt: 'IQ2lQYIfKYc', accent: '#ffd400', accent2: '#5ab0ff', fx: 'none', dim: 0.45, author: 'YouTube' },
    // s1mple — фото с Wikimedia Commons (свободная лицензия)
    {
        cat: 'esport',
        name: 's1mple',
        url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/24/Oleksandr_s1mple_Kostyliev.jpg/1280px-Oleksandr_s1mple_Kostyliev.jpg',
        author: 'Wikimedia Commons',
        accent: '#ffd400',
        accent2: '#5ab0ff',
        fx: 'none',
        dim: 0.35
    },

    // ровный цвет без рисунка и эффектов
    gn('simple', 'Графит', 'simple', 1, '#d0d3da', '#8b8f9a', 'none', { dim: 0 }),
    gn('simple', 'Полночь', 'simple', 2, '#3aa0ff', '#7c7cff', 'none', { dim: 0 }),
    gn('simple', 'Тёплый', 'simple', 3, '#ffb454', '#e5484d', 'none', { dim: 0 }),
    gn('simple', 'Хвоя', 'simple', 4, '#2fbf71', '#14b8a6', 'none', { dim: 0 })
];
// выбранная раньше фото-тема Unsplash (больше не грузится) → её рисованная замена
function migrateUnsplashWall() {
    const w = Settings.get().theme.wall;
    const m = w && w.kind === 'url' && String(w.url || '').match(/unsplash\.com\/photos\/([\w-]+)/);
    if (!m) return;
    const p = THEME_PRESETS.find(x => x.was === m[1]);
    Settings.patch(x => (x.theme.wall = p ? (p.video ? { kind: 'video', id: p.video } : { kind: 'gen', gen: p.gen, seed: p.seed }) : { kind: 'gen', gen: (w.fb && w.fb.gen) || 'nightroad', seed: (w.fb && w.fb.seed) || 1902 }));
}
const ACCENTS = [
    '#e5484d',
    '#ff7a45',
    '#f5a524',
    '#2fbf71',
    '#14b8a6',
    '#3aa0ff',
    '#7c7cff',
    '#a970ff',
    '#ec4899',
    '#d0d3da'
];

const SettingsUI = {
    tab: 'role',
    open(tab) {
        Picker.close();
        // поиск Ctrl+K под настройками не нужен
        const pal = Layer._root && Layer._root.querySelector('.modal.pal');
        if (pal) pal.closest('.scrim').remove();
        // «Цвета» и «Фоны» теперь внутри «Тем»
        if (tab === 'colors' || tab === 'theme') {
            this.themeSub = tab;
            tab = 'themes';
        }
        if (tab) this.tab = tab;
        if (!SETTINGS_TABS.some(t => t[0] === this.tab)) this.tab = 'role';
        this.close();
        const off = !Integrity.ok();
        this.scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal">
            <div class="m-body">
              <aside class="side">
                <div class="side-brand"><span class="brand-mark">${icon('logo', 19)}</span><div><div class="m-title" style="letter-spacing:.18em">VERDICT</div><div class="m-sub">v${BRAND.version}</div></div></div>
                <nav class="tabs">
                  ${SETTINGS_TABS.map(([id, ic, nm, , short]) => `<button class="tab" data-t="${id}" title="${nm}">${icon(ic)}<span>${short || nm}</span></button>`).join('')}
                </nav>
                <div class="side-foot">${off ? `<span class="badge-warn">${icon('shield', 12)}Неофициальная копия</span>` : `${icon('shield', 12).replace('class="vi"', 'class="vi" style="display:inline;vertical-align:-2px"')} Оригинальная сборка`}</div>
              </aside>
              <div class="main">
                <div class="m-head"><div><div class="m-title" data-h="t"></div><div class="m-sub" data-h="s"></div></div><span style="flex:1"></span>
                  <button class="icon-btn" data-a="x" title="Закрыть (Esc)">${icon('x')}</button></div>
                <section class="pane"></section>
              </div>
            </div>
        </div></div>`)
        );
        this.scrim.addEventListener('mousedown', e => {
            if (e.target === this.scrim) this.close();
        });
        this.scrim.querySelector('[data-a="x"]').onclick = () => this.close();
        this.scrim.querySelectorAll('.tab').forEach(
            t =>
                (t.onclick = () => {
                    this.tab = t.dataset.t;
                    this.draw();
                })
        );
        this.draw();
    },
    close() {
        if (this.scrim) {
            this.scrim.remove();
            this.scrim = null;
        }
    },
    draw() {
        this.scrim.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.t === this.tab));
        const pane = this.scrim.querySelector('.pane');
        const meta = SETTINGS_TABS.find(t => t[0] === this.tab);
        this.scrim.querySelector('[data-h="t"]').textContent = meta[2];
        this.scrim.querySelector('[data-h="s"]').textContent = meta[3];
        const keep = this._lastTab === this.tab ? pane.scrollTop : 0;
        this._lastTab = this.tab;
        pane.innerHTML = '';
        this['tab_' + this.tab](pane);
        pane.scrollTop = keep;
    },

    sw(on, cb) {
        const b = U.h(`<button class="sw ${on ? 'on' : ''}" role="switch"></button>`);
        b.onclick = () => {
            b.classList.toggle('on');
            cb(b.classList.contains('on'));
        };
        return b;
    },
    row(title, sub, control) {
        const r = U.h(`<div class="row"><div class="lbl">${title}${sub ? `<small>${sub}</small>` : ''}</div></div>`);
        r.appendChild(control);
        return r;
    },
    sec(pane, title) {
        const s = U.h(`<div class="sec">${title ? `<h4>${title}</h4>` : ''}</div>`);
        pane.appendChild(s);
        return s;
    },
    card(pane, title) {
        const s = this.sec(pane, title);
        const c = U.h('<div class="card"></div>');
        s.appendChild(c);
        return c;
    },
    select(opts, val, cb) {
        const s = U.h(
            `<select class="inp">${Object.entries(opts)
                .map(([k, v]) => `<option value="${U.esc(k)}" ${k === val ? 'selected' : ''}>${U.esc(v)}</option>`)
                .join('')}</select>`
        );
        s.onchange = () => cb(s.value);
        return s;
    },

    /* Ответы: менеджер шаблонов */
    tab_answers(pane) {
        const edited = Packs.all().reduce((n, p) => n + p.items.filter(i => Packs.isEdited(p, i)).length, 0);
        if (edited) {
            const hint =
                U.h(`<div class="hero" style="padding:12px 14px"><span class="big" style="width:36px;height:36px">${icon('pen', 17)}</span>
                <div style="flex:1"><b>Ты переписал стандартных ответов: ${edited}</b><p>Можешь отправить правки, лучшие войдут в стандартные ответы.</p></div></div>`);
            const go = U.h(`<button class="btn pri">${icon('send', 14)}Отправить</button>`);
            go.onclick = () => ShareTemplates.open();
            hint.appendChild(go);
            pane.appendChild(hint);
        }
        const packs = Packs.all();
        this.packSel = this.packSel && Packs.find(this.packSel) ? this.packSel : packs[0].id;
        const head = U.h(`<div class="tpl-head"></div>`);
        head.appendChild(
            this.select(
                Object.fromEntries(packs.map(p => [p.id, `${p.name} (${p.items.length})`])),
                this.packSel,
                v => {
                    this.packSel = v;
                    this.draw();
                }
            )
        );
        const mk = (ic, txt, cls, fn) => {
            const b = U.h(`<button class="btn ${cls || ''}">${icon(ic, 14)}${txt}</button>`);
            b.onclick = fn;
            head.appendChild(b);
            return b;
        };
        mk('plus', 'Ответ', 'pri', () => this.editItem(null));
        // две кнопки «Раздел» с разными значками путались: подписи говорят, что делают
        mk('plus', 'Новый раздел', '', () => this.editPack(null)).title = 'Создать свой раздел ответов';
        mk('edit', 'Изменить раздел', 'ghost', () => this.editPack(this.packSel)).title =
            'Название и условие показа раздела';
        // последний раздел не удаляем: без разделов вкладка ответов не откроется
        if (this.packSel !== 'common' && packs.length > 1)
            mk('trash', '', 'ghost danger', () => {
                const p = Packs.find(this.packSel);
                if (!confirm(`Удалить раздел «${p.name}» со всеми ответами?`)) return;
                Packs._v = Packs.all().filter(x => x !== p);
                this.packSel = null;
                Packs.save();
                this.draw();
            }).title = 'Удалить раздел';
        pane.appendChild(head);

        const pack = Packs.find(this.packSel);
        if (pack.match)
            pane.appendChild(
                U.h(
                    `<div class="muted" style="margin:-4px 0 12px;font-size:11.5px">Срабатывает, если в разделе/заголовке есть: <span class="tag">${U.esc(pack.match)}</span></div>`
                )
            );
        VERDICT_ORDER.forEach(v => {
            const items = pack.items.filter(i => i.verdict === v);
            if (!items.length) return;
            const s = this.sec(pane, `<span style="color:${VERDICTS[v].color}">●</span> ${VERDICTS[v].label}`);
            items.forEach(item => {
                const r =
                    U.h(`<div class="tpl-row"><span class="t"><b>${U.esc(item.title)}</b><small>${U.esc(rowSub(item, pack))}</small></span>
                    ${Packs.isEdited(pack, item) ? '<span class="tag" style="color:var(--acc)">изменён</span><button class="icon-btn" data-a="r" title="Вернуть стандартный текст">' + icon('x', 15) + '</button>' : ''}
                    ${item.key ? `<span class="tag">/${U.esc(item.key)}</span>` : ''}
                    <button class="icon-btn" data-a="e" title="Изменить">${icon('edit', 15)}</button>
                    <button class="icon-btn" data-a="d" title="Удалить">${icon('trash', 15)}</button></div>`);
                r.querySelector('[data-a="e"]').onclick = () => this.editItem(item);
                const reset = r.querySelector('[data-a="r"]');
                if (reset)
                    reset.onclick = () => {
                        const d = Packs.defaultOf(pack, item);
                        Object.assign(item, { text: d.text, verdict: d.verdict, key: d.key || '' });
                        if (d.tail === undefined) delete item.tail;
                        else item.tail = d.tail;
                        Packs.save();
                        this.draw();
                    };
                r.querySelector('[data-a="d"]').onclick = () => {
                    if (!confirm(`Удалить ответ «${item.title}»?`)) return;
                    pack.items = pack.items.filter(x => x !== item);
                    Packs.save();
                    this.draw();
                };
                s.appendChild(r);
            });
        });

        const io = this.sec(pane, 'Поделиться и резервная копия');
        const btns = U.h(`<div class="btns"></div>`);
        const b = (ic, txt, fn, cls) => {
            const x = U.h(`<button class="btn ${cls || ''}">${icon(ic, 14)}${txt}</button>`);
            x.onclick = fn;
            btns.appendChild(x);
        };
        b('send', 'Отправить свои ответы', () => ShareTemplates.open(), 'pri');
        b('download', 'Экспорт ответов', () =>
            this.download(`verdict-answers-${Date.now()}.json`, {
                verdict: BRAND.build,
                type: 'packs',
                packs: Packs.all()
            })
        );
        b('upload', 'Импорт', () =>
            this.upload(data => {
                if (!data || data.type !== 'packs' || !Array.isArray(data.packs))
                    throw new Error('Это не файл ответов VERDICT');
                data.packs = Packs.clean(data.packs);
                if (!data.packs.length) throw new Error('В файле нет ответов');
                // «Отмена» не должна стирать все ответы: замена спрашивается отдельно
                let mode = confirm('Добавить ответы из файла к текущим?\n\nОК — добавить, Отмена — другие варианты')
                    ? 'merge'
                    : '';
                if (
                    !mode &&
                    confirm(
                        'Заменить ВСЕ текущие ответы ответами из файла?\n\nОК — заменить, Отмена — ничего не делать'
                    )
                )
                    mode = 'replace';
                if (!mode) return;
                if (mode === 'replace') Packs._v = data.packs;
                else
                    data.packs.forEach(np => {
                        const ex = Packs.find(np.id);
                        if (ex)
                            np.items.forEach(i => {
                                const same = ex.items.find(x => x.title === i.title);
                                // ответ с тем же названием берём из файла: там могут быть твои правки
                                if (same) {
                                    Object.assign(same, { text: i.text, verdict: i.verdict, key: i.key || same.key });
                                    if (i.tail === undefined) delete same.tail;
                                    else same.tail = i.tail;
                                } else ex.items.push(Object.assign(i, { id: ex.id + '-' + U.uid() }));
                            });
                        else Packs.all().push(np);
                    });
                Packs.save();
                this.draw();
                toast('Ответы импортированы');
            })
        );
        b(
            'trash',
            'Сбросить к стандартным',
            () => {
                if (confirm('Вернуть стандартный набор? Ваши правки пропадут.')) {
                    Packs.reset();
                    this.draw();
                    toast('Готово');
                }
            },
            'danger'
        );
        io.appendChild(btns);
    },
    editItem(item, inPack) {
        const pack = inPack || Packs.find(this.packSel);
        const isNew = !item;
        const d = item ? Object.assign({}, item) : { verdict: 'deny', title: '', text: '', key: '' };
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('pen', 16)}</span><div><div class="m-title">${isNew ? 'Новый ответ' : 'Изменить ответ'}</div><div class="m-sub">${U.esc(pack.name)}</div></div><span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane"><div class="split"><div>
              <div class="grid2">
                <label class="field"><span>Название (видно в меню)</span><input class="inp" data-f="title" maxlength="60"></label>
                <label class="field"><span>Шорткод: /…</span><input class="inp" data-f="key" maxlength="15" placeholder="например: нд"></label>
              </div>
              <div class="grid2">
                <label class="field"><span>Вердикт и статус темы</span><select class="inp" data-f="verdict">${VERDICT_ORDER.map(v => `<option value="${v}">${VERDICTS[v].label}</option>`).join('')}</select></label>
                <label class="field"><span>Итоговая строка (пусто — стандартная)</span><input class="inp" data-f="tail" placeholder=""></label>
              </div>
              <label class="field"><span>Текст ответа (BBCode можно)</span><textarea class="inp" data-f="text"></textarea>
                <div class="vars">${['greeting', 'user', 'nick', 'target', 'admin', 'date', 'time', 'cursor'].map(v => `<button data-var="${v}">{${v}}</button>`).join('')}</div>
              </label>
              </div><div>
              <div class="field"><span style="display:flex;align-items:center;justify-content:space-between">Как увидит игрок
                <span class="seg"><button data-m="view" class="on">Вид</button><button data-m="code">BBCode</button></span></span>
                <div class="pv"></div></div>
              </div></div>
              <div class="btns" style="justify-content:flex-end;margin-top:6px"><button class="btn ghost" data-a="x">Отмена</button><button class="btn pri" data-a="ok">${icon('check', 14)}Сохранить</button></div>
            </div></div></div>`)
        );
        const f = n => scrim.querySelector(`[data-f="${n}"]`);
        f('title').value = d.title;
        f('key').value = d.key || '';
        f('verdict').value = d.verdict;
        f('text').value = d.text;
        f('tail').value = d.tail !== undefined ? d.tail : '';
        // итоговая строка по умолчанию зависит от раздела
        const tailFor = v => Tails.get(pack.kind, v);
        f('tail').placeholder = tailFor(d.verdict);
        const pv = () => {
            f('tail').placeholder = tailFor(f('verdict').value) || '(без итоговой строки)';
            const tmp = { verdict: f('verdict').value, text: f('text').value, tail: f('tail').value || undefined };
            const bb = Answer.build(tmp, {
                author: { id: '0', name: 'Nick_Name' },
                target: 'Other_Player',
                kind: pack.kind
            });
            const box = scrim.querySelector('.pv');
            if (mode === 'code') box.innerHTML = `<div class="bb">${U.esc(bb.replace(CURSOR_MARK, '▮'))}</div>`;
            else box.innerHTML = postPreview(bb, tmp.verdict);
        };
        let mode = 'view';
        scrim.querySelectorAll('[data-m]').forEach(
            b =>
                (b.onclick = e => {
                    e.preventDefault();
                    mode = b.dataset.m;
                    scrim.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b));
                    pv();
                })
        );
        ['title', 'key', 'verdict', 'text', 'tail'].forEach(n => f(n).addEventListener('input', pv));
        f('text').parentNode.classList.add('bbp-field');
        BBPop.attach(f('text'));
        scrim.querySelectorAll('[data-var]').forEach(
            b =>
                (b.onclick = e => {
                    e.preventDefault();
                    const ta = f('text'),
                        s = ta.selectionStart,
                        ins = `{${b.dataset.var}}`;
                    ta.value = ta.value.slice(0, s) + ins + ta.value.slice(ta.selectionEnd);
                    ta.focus();
                    ta.setSelectionRange(s + ins.length, s + ins.length);
                    pv();
                })
        );
        pv();
        const close = () => scrim.remove();
        scrim.querySelectorAll('[data-a="x"]').forEach(b => (b.onclick = close));
        scrim.querySelector('[data-a="ok"]').onclick = () => {
            const title = f('title').value.trim(),
                text = f('text').value;
            // у передачи текста может не быть: ответ — только строка «Передано …»
            const tailOnly = TRANSFER_VERDICTS.includes(f('verdict') ? f('verdict').value : (item || {}).verdict);
            if (!title || (!text.trim() && (!tailOnly || f('tail').value.trim() === '-'))) {
                toast('Заполните название и текст', 'err');
                return;
            }
            const out = item || { id: pack.id + '-' + U.uid() };
            out.title = title;
            out.text = text;
            out.verdict = f('verdict').value;
            out.key = f('key').value.trim().replace(/^\//, '');
            const tail = f('tail').value.trim();
            if (tail) out.tail = tail;
            else delete out.tail;
            if (isNew) pack.items.push(out);
            Packs.save();
            close();
            if (this.scrim) this.draw();
            toast('Сохранено');
        };
        setTimeout(() => f('title').focus(), 20);
    },
    editPack(id) {
        const pack = id ? Packs.find(id) : null;
        const name = prompt('Название раздела:', pack ? pack.name : '');
        if (!name) return;
        if (pack && pack.id === 'common') {
            pack.name = name;
            Packs.save();
            this.draw();
            return;
        }
        const match = prompt(
            'Слова/регулярка для автоопределения раздела (по «хлебным крошкам» и заголовку).\nНапример: жалоб.*игрок   или   заявк',
            pack ? pack.match : ''
        );
        if (match === null) return;
        try {
            new RegExp(match);
        } catch (e) {
            toast('Ошибка в регулярке: ' + e.message, 'err');
            return;
        }
        if (pack) {
            pack.name = name;
            pack.match = match;
        } else {
            const p = { id: 'p' + U.uid(), name, match, kind: 'any', items: [] };
            Packs.all().push(p);
            this.packSel = p.id;
        }
        Packs.save();
        this.draw();
    },

    /* Оформление ответа */
    tab_look(pane) {
        const s = Settings.get(),
            a = s.answer;
        const sec = this.card(pane, 'Стиль');
        const upd = fn => {
            Settings.patch(x => fn(x.answer));
            demo();
        };
        sec.appendChild(
            this.row(
                'Макет ответа',
                '',
                this.select(ANSWER_STYLES, a.style, v =>
                    upd(x => {
                        x.style = v;
                    })
                )
            )
        );
        sec.appendChild(
            this.row(
                'Цвета вердиктов',
                '',
                this.select(
                    Object.fromEntries(Object.entries(ANSWER_PALETTES).map(([k, p]) => [k, p.name])),
                    a.palette,
                    v =>
                        upd(x => {
                            x.palette = v;
                        })
                )
            )
        );
        sec.appendChild(
            this.row(
                'Шрифт',
                'Пусто = шрифт форума',
                this.select(
                    {
                        '': 'Как на форуме',
                        'Times New Roman': 'Times New Roman',
                        Georgia: 'Georgia',
                        Verdana: 'Verdana',
                        Arial: 'Arial',
                        'Courier New': 'Courier New'
                    },
                    a.font,
                    v =>
                        upd(x => {
                            x.font = v;
                        })
                )
            )
        );
        sec.appendChild(
            this.row(
                'Размер текста',
                '',
                this.select({ 3: 'Мелкий', 4: 'Обычный', 5: 'Крупный' }, a.size, v =>
                    upd(x => {
                        x.size = v;
                    })
                )
            )
        );
        sec.appendChild(
            this.row(
                'Приветствие',
                '«Здравствуйте, Ник.»',
                this.sw(a.greet, v =>
                    upd(x => {
                        x.greet = v;
                    })
                )
            )
        );
        sec.appendChild(
            this.row(
                'Ник автора ссылкой на профиль',
                '',
                this.sw(a.mention, v =>
                    upd(x => {
                        x.mention = v;
                    })
                )
            )
        );
        const sig = U.h(
            `<input class="inp" style="max-width:260px" placeholder="Например: Администратор Ivan_Petrov">`
        );
        sig.value = a.signature;
        sig.oninput = U.debounce(
            () =>
                upd(x => {
                    x.signature = sig.value.trim();
                }),
            300
        );
        sec.appendChild(this.row('Подпись', 'Добавляется в конце: «С уважением, …»', sig));
        const ban = U.h(`<input class="inp" style="max-width:260px" placeholder="https://… (картинка-шапка)">`);
        ban.value = a.banner;
        ban.oninput = U.debounce(
            () =>
                upd(x => {
                    x.banner = ban.value.trim();
                }),
            300
        );
        sec.appendChild(this.row('Баннер сверху', 'Необязательно', ban));
        this.tailsSection(pane);
        const d = this.sec(pane, 'Как увидит игрок');
        const box = U.h(`<div></div>`);
        d.appendChild(box);
        const demo = () => {
            const sample = Packs.all()
                .flatMap(p => p.items)
                .find(i => i.verdict === 'deny') || { verdict: 'deny', text: 'Пример текста' };
            box.innerHTML = postPreview(
                Answer.build(sample, { author: { id: '1', name: 'Nick_Name' } }),
                sample.verdict
            );
        };
        demo();
        this._tailDemo = demo;
    },

    // свои итоговые строки вердиктов: «Одобрено, тема закрыта.» → что угодно
    tailsSection(pane) {
        const own = Settings.get().answer.tails;
        const sec = this.sec(pane, 'Итоговые строки');
        sec.appendChild(
            U.h(
                `<div class="muted" style="margin:-4px 0 10px;font-size:11.5px">Строка в конце ответа. Пусто — стандартная, «-» — без строки. Работают {user}, {admin}, {date}. В самом ответе строку можно переписать отдельно.</div>`
            )
        );
        const input = (key, std) => {
            const i = U.h(`<input class="inp" maxlength="200">`);
            i.value = own[key] || '';
            i.placeholder = std || '(без строки)';
            i.oninput = U.debounce(() => {
                Settings.patch(x => {
                    const v = i.value.trim();
                    if (v) x.answer.tails[key] = v;
                    else delete x.answer.tails[key];
                });
                if (this._tailDemo) this._tailDemo();
            }, 300);
            return i;
        };
        const row = (key, v, label, std) => {
            const r = U.h(
                `<div class="tl-row"><span class="tl-v" style="--c:${VERDICTS[v].color}">${icon(VERDICTS[v].icon, 12)}${U.esc(label)}</span></div>`
            );
            r.appendChild(input(key, std));
            return r;
        };
        const box = U.h(`<div class="card tl-list"></div>`);
        VERDICT_ORDER.filter(v => v !== 'none').forEach(v =>
            box.appendChild(row(v, v, VERDICTS[v].label, VERDICTS[v].tail))
        );
        sec.appendChild(box);
        // одобрено/отказано по разделам: «Жалоба одобрена», «Заявка отклонена»
        const more = U.h(
            `<details class="tl-more"><summary>По разделам: жалобы, обжалования, заявки, биографии</summary><div class="card tl-list"></div></details>`
        );
        const inner = more.querySelector('.tl-list');
        Object.entries(TAIL_KINDS).forEach(([kind, name]) =>
            ['approve', 'deny'].forEach(v =>
                inner.appendChild(
                    row(kind + '.' + v, v, `${name}: ${VERDICTS[v].label.toLowerCase()}`, Tails.std(kind, v))
                )
            )
        );
        if (Object.keys(own).some(k => k.includes('.'))) more.open = true;
        sec.appendChild(more);
        const reset = U.h(
            `<button class="btn ghost" style="margin-top:10px">${icon('x', 14)}Вернуть стандартные</button>`
        );
        reset.onclick = () => {
            Settings.patch(x => (x.answer.tails = {}));
            this.draw();
        };
        if (Object.keys(own).length) sec.appendChild(reset);
    },

    fxSection(pane) {
        const fx = Settings.get().theme.fx;
        const sec = this.sec(pane, 'Погода и время суток');
        const grid = U.h(`<div class="fxgrid" style="margin-bottom:10px"></div>`);
        Object.entries(FX_EFFECTS).forEach(([id, e]) => {
            const b = U.h(
                `<button class="fxbtn ${fx.effect === id ? 'on' : ''}"><span class="vic" style="--c:var(--acc)">${icon(e.icon, 13)}</span>${e.name}</button>`
            );
            b.onclick = () => {
                Settings.patch(x => {
                    x.theme.fx.effect = id;
                });
                Fx.sync();
                this.draw();
            };
            grid.appendChild(b);
        });
        sec.appendChild(grid);
        if (Fx.reduced())
            sec.appendChild(
                U.h(
                    `<div class="badge-warn" style="margin-bottom:10px">В системе включено «уменьшить движение», анимации выключены</div>`
                )
            );
        const card = U.h(`<div class="card"></div>`);
        sec.appendChild(card);
        const seg = U.h(`<div class="seg"></div>`);
        Object.entries(TOD.names).forEach(([id, nm]) => {
            const b = U.h(`<button class="${fx.tod === id ? 'on' : ''}">${nm}</button>`);
            b.onclick = () => {
                Settings.patch(x => {
                    x.theme.fx.tod = id;
                });
                Fx.sync();
                this.draw();
            };
            seg.appendChild(b);
        });
        card.appendChild(
            this.row(
                'Время суток',
                fx.tod === 'auto'
                    ? `Сейчас: ${TOD.names[TOD.now()].toLowerCase()}, влияет на оттенок неба и цвет дождя`
                    : 'Оттенок неба и цвет дождя/вспышек',
                seg
            )
        );
        const r = U.h(`<input type="range" min="0.1" max="1" step="0.05" value="${fx.intensity}">`);
        r.oninput = U.debounce(() => {
            Settings.patch(x => {
                x.theme.fx.intensity = +r.value;
            });
            Fx.sync();
        }, 120);
        card.appendChild(this.row('Интенсивность', 'Сколько капель, снежинок, лепестков', r));
        if (fx.effect === 'storm')
            card.appendChild(
                this.row(
                    'Молнии',
                    'Вспышки и разряды во время грозы',
                    this.sw(fx.lightning, v => {
                        Settings.patch(x => {
                            x.theme.fx.lightning = v;
                        });
                        Fx.sync();
                    })
                )
            );
    },

    /* Должность */
    tab_role(pane) {
        const s = Settings.get();
        const roles = U.h('<div style="margin-bottom:22px"></div>');
        RoleForm.render(roles, () => this.draw());
        pane.appendChild(roles);
        this.reportsCard(pane);
        const pk = this.card(pane, 'Разделы ответов');
        Packs.all().forEach(p =>
            pk.appendChild(
                this.row(
                    U.esc(p.name),
                    `${p.items.length} ответов`,
                    this.sw(Access.packVisible(p), v =>
                        Settings.patch(x => {
                            x.packVis[p.id] = v;
                        })
                    )
                )
            )
        );
        const vd = this.card(pane, 'Кнопки вердиктов');
        VERDICT_ORDER.forEach(v =>
            vd.appendChild(
                this.row(
                    `<span style="color:${VERDICTS[v].color}">●</span> ${VERDICTS[v].label}`,
                    '',
                    this.sw(Access.verdictVisible(v), on =>
                        Settings.patch(x => {
                            x.verdictVis[v] = on;
                        })
                    )
                )
            )
        );
        const hidden = s.hiddenItems.map(id => Packs.item(id)).filter(Boolean);
        const hs = this.card(pane, `Скрытые ответы (${hidden.length})`);
        if (!hidden.length)
            hs.appendChild(
                U.h(
                    `<div class="muted" style="padding:12px 0">Наведи на ответ в списке и нажми ${icon('eyeOff', 13).replace('class="vi"', 'class="vi" style="display:inline;vertical-align:-2px"')} — он пропадёт из меню. Вернуть можно здесь.</div>`
                )
            );
        hidden.forEach(({ item, pack }) => {
            const b = U.h(`<button class="btn">${icon('eye', 14)}Вернуть</button>`);
            b.onclick = () => {
                Access.showItem(item.id);
                this.draw();
            };
            hs.appendChild(this.row(U.esc(item.title), `${U.esc(pack.name)} · ${verdictOf(item).label}`, b));
        });
    },

    // превью рисованного фона: из хранилища сразу, иначе рисуем по одному в очереди — окно открывается без задержки
    genThumb(gen, seed, card) {
        const key = `g:${BRAND.version}:${gen}:${seed}`,
            all = Photo.thumbs();
        if (all[key]) return Promise.resolve(all[key].d);
        this._gq = (this._gq || Promise.resolve()).then(
            () =>
                new Promise(res =>
                    setTimeout(() => {
                        if (card && !card.isConnected) return res(null);
                        if (all[key]) return res(all[key].d);
                        const u = Wallpaper.render(gen, seed, 320, 180);
                        all[key] = { d: u, t: Date.now() };
                        Photo.saveThumbs();
                        res(u);
                    }, 0)
                )
        );
        return this._gq;
    },
    /* Готовые темы */
    themeSrc(p, w = wallW()) {
        if (p.video) return MIXKIT(p.video, w > 640 ? 720 : 360).poster;
        if (p.yt) return YT_POSTER(p.yt, w > 640);
        if (p.pexels) return PEXELS(p.pexels, Math.min(w, 2560));
        return p.photo ? UNSPLASH(p.photo, w) : p.url || null;
    },
    applyPreset(p) {
        Settings.patch(x => {
            x.accent = p.accent;
            x.theme.enabled = true;
            x.theme.rotate = 'off';
            x.colors.accent2 = p.accent2 || '';
            const src = this.themeSrc(p);
            const [fg, fs] = CAT_FALLBACK[p.cat] || CAT_FALLBACK.dev;
            x.theme.wall = p.yt
                ? { kind: 'yt', id: p.yt, fb: { gen: fg, seed: fs } }
                : p.video
                ? { kind: 'video', id: p.video, fb: { gen: fg, seed: fs } }
                : src
                  ? { kind: 'url', url: src, fb: { gen: fg, seed: fs } }
                  : { kind: 'gen', gen: p.gen, seed: p.seed };
            x.theme.fx.effect = p.fx || 'none';
            // что тема не задаёт, возвращаем к умолчаниям, иначе тянется от прошлой темы
            x.theme.dim = p.dim !== undefined ? p.dim : DEFAULT_SETTINGS.theme.dim;
            x.theme.fx.tod = p.tod || DEFAULT_SETTINGS.theme.fx.tod;
        });
        Theme.apply();
        this.draw();
        toast(`Тема «${p.name}»`);
    },
    // «Темы»: готовые темы, цвета элементов и фон — три вкладки одной страницы
    themeSub: 'list',
    tab_themes(pane) {
        const subs = [
            ['list', 'Готовые темы'],
            ['colors', 'Цвета'],
            ['theme', 'Фон']
        ];
        if (!subs.some(x => x[0] === this.themeSub)) this.themeSub = 'list';
        const seg = U.h(`<div class="seg vd-subtabs"></div>`);
        subs.forEach(([id, nm]) => {
            const b = U.h(`<button class="${this.themeSub === id ? 'on' : ''}">${nm}</button>`);
            b.onclick = () => {
                if (this.themeSub === id) return;
                this.themeSub = id;
                this._lastTab = null;
                this.draw();
            };
            seg.appendChild(b);
        });
        const top = U.h(`<div style="margin:0 0 14px"></div>`);
        top.appendChild(seg);
        pane.appendChild(top);
        if (this.themeSub === 'colors') return this.tab_colors(pane);
        if (this.themeSub === 'theme') return this.tab_theme(pane);
        return this.tab_themesList(pane);
    },
    tab_themesList(pane) {
        const s = Settings.get(),
            w = s.theme.wall;
        this.themeCat = this.themeCat || 'all';
        const gal = (BRAND.gallery || [])
            .filter(g => g && /^https:\/\//.test(g.url))
            .map(g => ({
                cat: 'dev',
                name: g.name || 'Фон',
                url: g.url,
                accent: g.accent || s.accent,
                accent2: g.accent2,
                fx: g.fx
            }));
        const cats = [['all', 'Все', 'spark']].concat(
            gal.length ? [['dev', 'От разработчика', 'heart']] : [],
            THEME_CATS
        );
        const bar = U.h(`<div class="chips" style="margin-bottom:16px"></div>`);
        cats.forEach(([id, nm, ic]) => {
            const b = U.h(`<button class="pill ${this.themeCat === id ? 'on' : ''}">${icon(ic, 13)}${nm}</button>`);
            b.onclick = () => {
                this.themeCat = id;
                this.draw();
            };
            bar.appendChild(b);
        });
        pane.appendChild(bar);
        const all = gal.concat(THEME_PRESETS);
        const groups =
            this.themeCat === 'all' ? cats.filter(c => c[0] !== 'all') : cats.filter(c => c[0] === this.themeCat);
        groups.forEach(([cid, cname]) => {
            const list = all.filter(p => p.cat === cid);
            if (!list.length) return;
            const sec = this.sec(pane, cname);
            const grid = U.h(`<div class="walls big"></div>`);
            sec.appendChild(grid);
            list.forEach(p => {
                const src = this.themeSrc(p);
                const on =
                    s.theme.enabled &&
                    s.accent === p.accent &&
                    (p.yt
                        ? w.kind === 'yt' && w.id === p.yt
                        : p.video
                        ? w.kind === 'video' && w.id === p.video
                        : src
                          ? w.kind === 'url' && noW(w.url) === noW(src)
                          : w.kind === 'gen' && w.gen === p.gen && w.seed === p.seed);
                const fxName = p.fx && p.fx !== 'none' ? FX_EFFECTS[p.fx].name : '';
                const card =
                    U.h(`<div class="wall ${on ? 'on' : ''}" role="button" style="--c:${p.accent}" title="${p.author ? `Фото: ${U.esc(p.author)}` : p.pexels ? 'Фото: Pexels' : p.video ? 'Видео: Mixkit' : 'Генеративный фон VERDICT'}">
                    ${p.star ? '<span class="tagc" style="background:var(--acc);color:#fff">★ ТОП</span>' : fxName ? `<span class="tagc">${icon(FX_EFFECTS[p.fx].icon, 10).replace('class="vi"', 'class="vi" style="display:inline;vertical-align:-1px"')} ${fxName}</span>` : ''}
                    <div class="nm"><span class="dotc"></span><span class="dotc" style="--c:${p.accent2 || p.accent};margin-left:-10px"></span><span>${p.name}</span>${p.photo || p.pexels || p.url ? '<span class="muted">фото</span>' : p.video || p.yt || p.live ? '<span class="muted">живой</span>' : ''}</div></div>`);
                // молния живая, на превью рисуем застывшую
                const bolt = /lightning|storm/.test(p.fx || '') ? `url(${Fx.stillBolt(400, 225, p.seed || 7)}), ` : '';
                if (src) {
                    // пока грузится превью — просто тёмная карточка (рисовать запасной фон на каждую — секунды на открытие)
                    if (bolt) card.style.backgroundImage = bolt.replace(/, $/, '');
                    card.classList.add('loading');
                    Photo.load(this.themeSrc(p, 640), { thumb: true })
                        .then(data => {
                            card.style.backgroundImage = `${bolt}url("${data}")`;
                        })
                        .catch(() => {
                            const note = card.querySelector('.nm .muted');
                            if (note) note.textContent = 'нет фото';
                            card.title = 'Фото не загрузилось, будет генеративный фон';
                        })
                        .finally(() => card.classList.remove('loading'));
                } else
                    this.genThumb(p.gen, p.seed, card).then(u => {
                        if (u) card.style.backgroundImage = `${bolt}url(${u})`;
                    });
                card.onclick = () => this.applyPreset(p);
                grid.appendChild(card);
            });
        });
    },

    /* Цвета */
    tab_colors(pane) {
        const s = Settings.get(),
            c = s.colors;
        const g = c.gradients !== false;
        const C = k => Colors.get(s, k);
        pane.appendChild(
            U.h(`<div class="hero" style="display:block">
            <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px"><b>Предпросмотр</b><span class="muted" style="font-size:11.5px">цвета меняются плавно</span></div>
            <div class="cprev">
              <div class="cp-head" style="background:${g ? `linear-gradient(90deg, ${C('header')}, color-mix(in srgb, ${C('header')} 82%, ${C('accent2')}))` : C('header')};border-bottom:2px solid transparent;border-image:${g ? `linear-gradient(90deg, transparent, ${s.accent}, ${C('accent2')}, transparent) 1` : 'none'}">ГЛАВНАЯ · <span style="color:${s.accent}">ФОРУМЫ</span> · ЧТО НОВОГО</div>
              <div class="cp-block" style="background:${C('blocks')};border-color:${Colors.auto(s, 'border') ? 'rgba(255,255,255,.08)' : C('border')}">
                <div>Сообщение игрока со <span style="color:${C('links')};text-decoration:underline">ссылкой</span> на доказательства.</div>
                <span class="cp-btn" style="background:${g ? `linear-gradient(135deg, ${C('buttons')}, ${C('accent2')})` : C('buttons')}">Ответить</span>
              </div>
              <div class="cp-strip" style="background:linear-gradient(90deg, ${s.accent}, ${C('accent2')})"></div>
            </div></div>`)
        );
        const har = this.sec(pane, 'Быстрые сочетания от акцента');
        const hb = U.h(`<div class="chips"></div>`);
        const a = s.accent;
        [
            ['Один цвет', { accent2: '' }],
            ['Соседний', { accent2: hsl.rotate(a, 35) }],
            ['Контраст', { accent2: hsl.rotate(a, 180) }],
            ['Триада', { accent2: hsl.rotate(a, 120), buttons: hsl.rotate(a, 240) }],
            ['Закат', { accent2: '#ffb454', header: '#1a0d14' }],
            ['Неон', { accent2: '#3ad1ff', header: '#0a0b1a', links: '#ff7ad9' }],
            ['Лёд', { accent2: '#d6e4ff', blocks: '#0b1220', header: '#0a1428', border: '#8fb6ff' }]
        ].forEach(([nm, val]) => {
            const v2 = val.accent2 || a;
            const b = U.h(
                `<button class="pill"><span style="width:26px;height:12px;border-radius:6px;background:linear-gradient(90deg, ${a}, ${v2})"></span>${nm}</button>`
            );
            b.onclick = () => {
                Settings.patch(x => {
                    x.colors = Object.assign(
                        { gradients: x.colors.gradients },
                        { accent2: '', header: '', blocks: '', border: '', buttons: '', links: '' },
                        val
                    );
                });
                Theme.apply();
                this.draw();
            };
            hb.appendChild(b);
        });
        har.appendChild(hb);
        const card = this.card(pane, 'Элементы');
        card.appendChild(
            this.row(
                'Плавные градиенты',
                'Мягкий переход между разными цветами элементов',
                this.sw(g, v => {
                    Settings.patch(x => {
                        x.colors.gradients = v;
                    });
                    Theme.apply();
                    this.draw();
                })
            )
        );
        const acc = U.h(`<input type="color" value="${a}">`);
        const saveAcc = () => {
            Settings.patch(x => {
                x.accent = acc.value;
            });
            Theme.apply();
        };
        acc.oninput = U.debounce(saveAcc, 120);
        // перерисовка закрыла бы открытую палитру, поэтому только по change и после сохранения
        acc.onchange = () => {
            saveAcc();
            this.draw();
        };
        card.appendChild(this.row('Акцент', 'Главный цвет: выделения, активные вкладки, VERDICT', acc));
        COLOR_PARTS.forEach(([k, nm, sub]) => {
            const box = U.h(`<div class="btns" style="align-items:center"></div>`);
            const inp = U.h(`<input type="color" value="${/^#[0-9a-f]{6}$/i.test(C(k)) ? C(k) : '#ffffff'}">`);
            const save = () => {
                Settings.patch(x => {
                    x.colors[k] = inp.value;
                });
                Theme.apply();
            };
            inp.oninput = U.debounce(save, 120);
            inp.onchange = () => {
                save();
                this.draw();
            };
            const auto = U.h(
                `<button class="btn ghost" ${Colors.auto(s, k) ? 'disabled' : ''}>${Colors.auto(s, k) ? 'авто' : 'сбросить'}</button>`
            );
            auto.onclick = () => {
                Settings.patch(x => {
                    x.colors[k] = '';
                });
                Theme.apply();
                this.draw();
            };
            box.append(auto, inp);
            card.appendChild(this.row(nm, sub, box));
        });
    },

    /* Фон и тема форума */
    tab_theme(pane) {
        const s = Settings.get(),
            t = s.theme;
        const base = this.card(pane, 'Тема форума');
        base.appendChild(
            this.row(
                'Включить оформление VERDICT',
                'Фон, стекло, акцент на всём форуме',
                this.sw(t.enabled, v => {
                    Settings.patch(x => {
                        x.theme.enabled = v;
                    });
                    Theme.apply();
                })
            )
        );
        const sw = U.h(`<div class="swatches"></div>`);
        ACCENTS.forEach(c => {
            const b = U.h(
                `<button class="swatch ${c === s.accent ? 'on' : ''}" style="--c:${c}" title="${c}"></button>`
            );
            b.onclick = () => {
                Settings.patch(x => {
                    x.accent = c;
                });
                Theme.apply();
                this.draw();
            };
            sw.appendChild(b);
        });
        const custom = U.h(`<input type="color" value="${s.accent}">`);
        custom.onchange = () => {
            Settings.patch(x => {
                x.accent = custom.value;
            });
            Theme.apply();
            this.draw();
        };
        sw.appendChild(custom);
        base.appendChild(this.row('Акцентный цвет', '', sw));
        const rng = (min, max, step, val, fn) => {
            const r = U.h(`<input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`);
            r.oninput = U.debounce(() => {
                Settings.patch(x => fn(x.theme, +r.value));
                Theme.apply();
            }, 60);
            return r;
        };
        base.appendChild(
            this.row(
                'Затемнение фона',
                '',
                rng(0, 0.9, 0.05, t.dim, (x, v) => {
                    x.dim = v;
                })
            )
        );
        base.appendChild(
            this.row(
                'Прозрачность форума',
                'Насколько сквозь блоки и посты виден фон',
                rng(0.02, 0.7, 0.02, +(1 - t.glass).toFixed(2), (x, v) => {
                    x.glass = +(1 - v).toFixed(2);
                })
            )
        );
        base.appendChild(
            this.row(
                'Прозрачность меню',
                'Выпадающие меню форума и окна VERDICT',
                rng(0, 0.6, 0.02, +(1 - t.menuGlass).toFixed(2), (x, v) => {
                    x.menuGlass = +(1 - v).toFixed(2);
                })
            )
        );
        base.appendChild(
            this.row(
                'Размытие под блоками',
                'Красиво, но заметно тормозит прокрутку на слабых ПК. 0 — выключено',
                rng(0, 30, 1, t.blur, (x, v) => {
                    x.blur = v;
                })
            )
        );
        base.appendChild(
            this.row(
                'Плёночное зерно',
                '',
                this.sw(t.grain, v => {
                    Settings.patch(x => {
                        x.theme.grain = v;
                    });
                    Theme.apply();
                })
            )
        );
        const auto = Store.get('perfAuto', '');
        base.appendChild(
            this.row(
                'Производительность',
                t.perf === 'auto'
                    ? auto
                        ? `Авто: сейчас ${auto === 'fast' ? 'экономный' : 'качество'}`
                        : 'Авто: проверю плавность через пару секунд'
                    : t.perf === 'fast'
                      ? 'Без размытия, погода и живой фон легче'
                      : 'Полное размытие и эффекты, может тормозить на слабом ПК',
                this.select({ auto: 'Авто', quality: 'Качество', fast: 'Экономный' }, t.perf, v => {
                    Settings.patch(x => {
                        x.theme.perf = v;
                    });
                    if (v === 'auto') {
                        Perf.reset();
                        Perf.probe(() => {
                            Theme.lastKey = null;
                            Theme.apply();
                        });
                    }
                    Theme.lastKey = null;
                    Theme.apply();
                    this.draw();
                })
            )
        );
        base.appendChild(
            this.row(
                'Скорость живого фона',
                'Для «Рельефа», 0 = стоит',
                rng(0, 3, 0.25, t.liveSpeed, (x, v) => {
                    x.liveSpeed = v;
                })
            )
        );
        base.appendChild(
            this.row(
                'Смена фона',
                '',
                this.select(
                    { off: 'Не менять', visit: 'Новый при каждом заходе', hour: 'Новый каждый час' },
                    t.rotate,
                    v => {
                        Settings.patch(x => {
                            x.theme.rotate = v;
                        });
                        Theme.apply();
                    }
                )
            )
        );

        const lg = this.sec(pane, 'Логотип форума');
        const cur = Store.get('logo', null);
        const lrow = U.h(
            `<div class="btns" style="align-items:center">${cur ? `<img class="logo-prev" src="${cur.src}" alt="">` : '<span class="muted">Стандартный логотип Black Russia</span>'}</div>`
        );
        const up = U.h(`<button class="btn">${icon('upload', 14)}${cur ? 'Другое фото' : 'Своё фото'}</button>`);
        up.onclick = () => Logo.pick();
        lrow.appendChild(up);
        if (cur) {
            const back = U.h(`<button class="btn ghost">${icon('trash', 14)}Удалить фото</button>`);
            back.onclick = () => {
                Logo.reset();
                this.draw();
            };
            lrow.appendChild(back);
        }
        lg.appendChild(lrow);
        if (cur)
            lg.appendChild(
                this.row(
                    'Как поставить',
                    'Рядом — название проекта остаётся. «Стандартный» возвращает старый логотип, фото не удаляется',
                    this.select(
                        { beside: 'Рядом с логотипом', replace: 'Вместо логотипа', off: 'Стандартный логотип' },
                        cur.mode || 'beside',
                        v => {
                            Store.set('logo', Object.assign({}, Store.get('logo', {}), { mode: v }));
                            Logo.apply();
                        }
                    )
                )
            );
        this.fxSection(pane);
        const seeds = this._seeds || (this._seeds = {});
        const gen = this.sec(pane, 'Генеративные фоны');
        const grid = U.h(`<div class="walls"></div>`);
        gen.appendChild(grid);
        Object.entries(GENERATORS).forEach(([key, G], idx) => {
            const isCur = t.wall.kind === 'gen' && t.wall.gen === key;
            if (isCur) seeds[key] = t.wall.seed;
            const seed = seeds[key] || (seeds[key] = 1000 + idx * 137 + ((Math.random() * 9000) | 0));
            const card = U.h(
                `<div class="wall ${isCur ? 'on' : ''}" role="button"><div class="act"><button title="Другой вариант">${icon('dice', 14)}</button></div><div class="nm"><span>${G.name}</span><span class="muted">#${seed}</span></div></div>`
            );
            grid.appendChild(card);
            // по одному в очереди: вкладка открывается сразу, превью дорисовываются следом
            const paint = sd =>
                this.genThumb(key, sd, card).then(u => {
                    if (u) card.style.backgroundImage = `url(${u})`;
                });
            paint(seed);
            card.onclick = e => {
                if (e.target.closest('.act')) {
                    const ns = (Math.random() * 100000) | 0;
                    seeds[key] = ns;
                    card.querySelector('.nm .muted').textContent = '#' + ns;
                    paint(ns);
                    if (card.classList.contains('on')) {
                        Settings.patch(x => {
                            x.theme.wall = { kind: 'gen', gen: key, seed: ns };
                        });
                        Theme.apply();
                    }
                    return;
                }
                Settings.patch(x => {
                    x.theme.wall = { kind: 'gen', gen: key, seed: seeds[key] || seed };
                    x.theme.rotate = 'off';
                });
                Theme.apply();
                this.draw();
            };
        });

        const ph = this.sec(pane, 'Свои фоны');
        ph.appendChild(
            U.h(
                `<div class="muted" style="margin:-4px 0 10px;font-size:11.5px">Фото с компьютера хранятся только в твоём браузере и никуда не загружаются. Видео YouTube играет без звука и по кругу.</div>`
            )
        );
        const pg = U.h(`<div class="walls"></div>`);
        ph.appendChild(pg);
        // ролики YouTube: играют фоном без звука, по кругу, с плавным повтором
        Store.get('ytWalls', []).forEach(v => {
            const on = t.wall.kind === 'yt' && t.wall.id === v.id && (t.wall.start || 0) === (v.start || 0);
            const c = U.h(
                `<div class="wall ${on ? 'on' : ''}" role="button" title="Видео YouTube"><span class="tagc">${icon('spark', 10).replace('class="vi"', 'class="vi" style="display:inline;vertical-align:-1px"')} YouTube</span><div class="act"><button title="Удалить">${icon('trash', 13)}</button></div><div class="nm"><span>${U.esc(v.name || 'Видео YouTube')}</span></div></div>`
            );
            c.style.backgroundImage = `url("${YT_POSTER(v.id, false)}")`;
            c.onclick = e => {
                if (e.target.closest('.act')) {
                    Store.set(
                        'ytWalls',
                        Store.get('ytWalls', []).filter(x => x !== v && !(x.id === v.id && x.start === v.start))
                    );
                    if (on)
                        Settings.patch(x => {
                            x.theme.wall = DEFAULT_SETTINGS.theme.wall;
                        });
                    Theme.apply();
                    this.draw();
                    return;
                }
                this.useYt(v);
            };
            pg.appendChild(c);
        });
        const photos = Store.get('photos', []);
        photos.forEach(p => {
            const on = t.wall.kind === 'photo' && t.wall.id === p.id;
            const c = U.h(
                `<div class="wall ${on ? 'on' : ''}" role="button">${p.scene ? `<span class="tagc">${icon('spark', 10).replace('class="vi"', 'class="vi" style="display:inline;vertical-align:-1px"')} живой</span>` : ''}<div class="act">${/^data:image/.test(p.src) && !p.scene ? `<button title="Выбрать область" data-a="crop">${icon('crop', 13)}</button>` : ''}<button title="Удалить">${icon('trash', 13)}</button></div><div class="nm"><span>${U.esc(p.name || 'Фото')}</span></div></div>`
            );
            // в карточке — маленькое превью: полноразмерные фото с компьютера тормозили открытие вкладки
            const th = p.th || (/^data:/.test(p.src) ? '' : p.src);
            if (th) c.style.backgroundImage = `url("${th.replace(/"/g, '%22')}")`;
            else this.photoThumb(p, c);
            c.onclick = e => {
                if (e.target.closest('[data-a="crop"]')) return this.recrop(p);
                if (e.target.closest('.act')) {
                    Store.set(
                        'photos',
                        Store.get('photos', []).filter(x => x.id !== p.id)
                    );
                    if (on)
                        Settings.patch(x => {
                            x.theme.wall = DEFAULT_SETTINGS.theme.wall;
                        });
                    Theme.apply();
                    this.draw();
                    return;
                }
                Settings.patch(x => {
                    x.theme.wall = { kind: 'photo', id: p.id };
                    x.theme.rotate = 'off';
                });
                Theme.apply();
                this.draw();
            };
            pg.appendChild(c);
        });
        const addFile = U.h(
            `<div class="wall add" role="button"><span style="display:flex;flex-direction:column;align-items:center;gap:4px">${icon('upload', 18)}С компьютера</span></div>`
        );
        addFile.onclick = () => this.pickImage();
        const addUrl = U.h(
            `<div class="wall add" role="button"><span style="display:flex;flex-direction:column;align-items:center;gap:4px">${icon('plus', 18)}По ссылке</span></div>`
        );
        addUrl.onclick = () => {
            const url = prompt('Ссылка на картинку (https://…):');
            if (!url || !/^https:\/\//.test(url)) return;
            this.addPhoto(url, 'Фото по ссылке');
        };
        const addScene = U.h(
            `<div class="wall add" role="button" title="Файл .json с картинкой и анимацией"><span style="display:flex;flex-direction:column;align-items:center;gap:4px">${icon('spark', 18)}Живой фон</span></div>`
        );
        addScene.onclick = () =>
            this.upload(d => {
                if (!Scene.valid(d)) throw new Error('Это не файл живого фона VERDICT');
                const scene = Scene.clean(d);
                if (!scene.w || !scene.h) throw new Error('В файле нет размеров картинки');
                const id = 'p' + U.uid();
                // как и обычные фото: под размер экрана (до 2560×1440) в JPEG, координаты сцены от размера не зависят
                this.shrinkImage(d.image).then(src => {
                    Store.set('photos', Store.get('photos', []).concat({ id, name: scene.name, src, scene }));
                    Settings.patch(x => {
                        x.theme.wall = { kind: 'photo', id };
                        x.theme.rotate = 'off';
                        x.theme.enabled = true;
                        if (scene.fx) x.theme.fx.effect = scene.fx;
                    });
                    Theme.apply();
                    this.draw();
                    toast(`Живой фон «${scene.name}»`);
                });
            });
        const addYt = U.h(
            `<div class="wall add" role="button" title="Ролик играет фоном без звука и по кругу"><span style="display:flex;flex-direction:column;align-items:center;gap:4px">${icon('spark', 18)}Видео YouTube</span></div>`
        );
        addYt.onclick = () => {
            const text = prompt('Ссылка на видео YouTube.\nЧтобы крутить только кусок, допиши время: …ссылка 1:23-1:31');
            if (!text) return;
            const v = parseYt(text);
            if (!v) return toast('Не похоже на ссылку YouTube', 'err');
            v.name = 'Видео YouTube';
            Store.set('ytWalls', Store.get('ytWalls', []).concat(v));
            this.useYt(v);
            // название ролика — для подписи карточки
            if (typeof GM_xmlhttpRequest === 'function')
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + v.id)}`,
                    timeout: 10000,
                    onload: r => {
                        let title = '';
                        try {
                            title = JSON.parse(r.responseText).title || '';
                        } catch {
                            /* без названия */
                        }
                        if (r.status === 401 || r.status === 403) toast('Автор запретил показывать этот ролик на других сайтах — будет только его кадр', 'err');
                        if (!title) return;
                        Store.set(
                            'ytWalls',
                            Store.get('ytWalls', []).map(x => (x.id === v.id && x.start === v.start ? Object.assign({}, x, { name: title.slice(0, 60) }) : x))
                        );
                        this.draw();
                    }
                });
        };
        pg.appendChild(addFile);
        pg.appendChild(addUrl);
        pg.appendChild(addYt);
        pg.appendChild(addScene);
    },
    useYt(v) {
        Settings.patch(x => {
            x.theme.wall = { kind: 'yt', id: v.id, start: v.start || 0, end: v.end || 0 };
            x.theme.rotate = 'off';
            x.theme.enabled = true;
        });
        Theme.apply();
        this.draw();
        toast('Видео поставлено фоном');
    },
    shrinkImage(src) {
        return new Promise(res => {
            const img = new Image();
            img.onload = () => {
                const cv = fitCanvas(img);
                res(cv.toDataURL('image/jpeg', 0.9));
            };
            img.onerror = () => res(src);
            img.src = src;
        });
    },
    pickImage() {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.onchange = () => {
            const f = inp.files[0];
            if (!f) return;
            const o = { wall: true };
            Crop.ask(f, 0, 1, null, o).then(async r => {
                if (!r) return;
                try {
                    const src = await this.fitFile(r);
                    // обрезали — исходник храним, чтобы область можно было выбрать заново
                    const orig = r !== f ? await this.fitFile(f) : null;
                    this.addPhoto(src, f.name.replace(/\.[^.]+$/, '').slice(0, 24), orig && { orig, crop: o.rect });
                } catch (e) {
                    toast('Не удалось открыть картинку', 'err');
                }
            });
        };
        inp.click();
    },
    // превью своего фото делается один раз и сохраняется вместе с ним
    photoThumb(p, card) {
        Photo.shrink(p.src, 320, 0.7).then(th => {
            card.style.backgroundImage = `url("${th.replace(/"/g, '%22')}")`;
            if (th === p.src) return;
            (this._th = this._th || {})[p.id] = th;
            clearTimeout(this._thT);
            this._thT = setTimeout(() => {
                const add = this._th;
                this._th = {};
                const photos = Store.get('photos', []);
                photos.forEach(x => add[x.id] && (x.th = add[x.id]));
                Store.set('photos', photos);
            }, 600);
        });
    },
    // файл → data:URL под размер экрана
    fitFile(f) {
        return new Promise((res, rej) => {
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(img.src);
                res(fitCanvas(img).toDataURL('image/jpeg', 0.9));
            };
            img.onerror = () => (URL.revokeObjectURL(img.src), rej(new Error('img')));
            img.src = URL.createObjectURL(f);
        });
    },
    // «Выбрать область» у своего фото: обрезка всегда от исходника
    async recrop(p) {
        const base = p.orig || p.src;
        const f = new File([await (await fetch(base)).blob()], (p.name || 'фон') + '.jpg', { type: 'image/jpeg' });
        const o = { wall: true, rect: p.crop };
        const r = await Crop.ask(f, 0, 1, null, o);
        if (!r) return;
        const src = r === f ? base : await this.fitFile(r);
        const photos = Store.get('photos', []);
        const x = photos.find(v => v.id === p.id);
        if (!x) return;
        x.src = src;
        delete x.th;
        if (r === f) (delete x.orig, delete x.crop);
        else ((x.orig = base), (x.crop = o.rect));
        Store.set('photos', photos);
        Theme.lastKey = null;
        Theme.apply();
        this.draw();
    },
    addPhoto(src, name, extra) {
        const photos = Store.get('photos', []);
        const p = { id: U.uid(), src, name, ...extra };
        photos.push(p);
        Store.set('photos', photos);
        Settings.patch(x => {
            x.theme.wall = { kind: 'photo', id: p.id };
            x.theme.rotate = 'off';
        });
        Theme.apply();
        this.draw();
        toast('Фон добавлен');
    },

    /* Автограф */
    tab_autograph(pane) {
        const a = Settings.get().autograph;
        pane.appendChild(
            U.h(
                `<div class="muted" style="margin:-6px 0 14px;font-size:12px">Кнопка появляется на странице профиля над полем «Написать на стене». Пример ниже — для игрока Nick_Name.</div>`
            )
        );
        const grid = U.h('<div class="split" style="margin-bottom:18px"></div>');
        Object.entries(AUTOGRAPH_STYLES).forEach(([id, st]) => {
            const card = U.h(`<div class="role-card ${id === a.style ? 'on' : ''}" role="button" style="display:block">
                <b style="margin-bottom:8px">${st.name}</b>
                <div class="xf-body" style="font-size:13px;padding:10px 12px">${BB.render(Autograph.build(id, 'Nick_Name'))}</div></div>`);
            card.onclick = () => {
                Settings.patch(x => (x.autograph.style = id));
                this.draw();
            };
            grid.appendChild(card);
        });
        pane.appendChild(grid);
        const sec = this.sec(pane, 'Свой текст');
        const ta = U.h('<textarea class="inp" placeholder="BBCode и переменные"></textarea>');
        ta.value = a.custom || AUTOGRAPH_STYLES.classic.text;
        const vars = U.h(
            `<div class="vars">${['nick', 'admin', 'role', 'date', 'quote', 'author', 'def', 'acc', 'acc2'].map(v => `<button data-var="${v}">{${v}}</button>`).join('')}</div>`
        );
        const prev = U.h('<div class="xf-body" style="margin-top:10px"></div>');
        const save = U.debounce(() => {
            Settings.patch(x => (x.autograph.custom = ta.value));
            prev.innerHTML = BB.render(Autograph.build('custom', 'Nick_Name'));
        }, 250);
        ta.oninput = save;
        vars.querySelectorAll('[data-var]').forEach(b => {
            b.onclick = () => {
                const at = ta.selectionStart;
                const ins = `{${b.dataset.var}}`;
                ta.value = ta.value.slice(0, at) + ins + ta.value.slice(ta.selectionEnd);
                ta.focus();
                ta.setSelectionRange(at + ins.length, at + ins.length);
                save();
            };
        });
        prev.innerHTML = BB.render(Autograph.build('custom', 'Nick_Name'));
        const hint = U.h(
            `<div class="muted" style="margin:-4px 0 8px;font-size:11.5px">Выдели часть текста — появится меню: цвет, жирный, курсив, размер.</div>`
        );
        const field = U.h('<div class="bbp-field"></div>');
        field.appendChild(ta);
        sec.append(hint, field, vars, prev);
        BBPop.attach(ta);
    },

    // норма и доп. репорт: только у администрации до кураторов
    reportsCard(pane) {
        if (!Reports.allowed()) return;
        const r = Settings.get().reports;
        const box = this.card(pane, 'Норма и доп. репорт');
        const field = (k, title, sub, ph) => {
            const inp = U.h(`<input class="inp" style="width:min(340px,100%)" placeholder="${U.esc(ph)}">`);
            inp.value = r[k] || '';
            inp.onchange = () => {
                const v = inp.value.trim();
                Settings.patch(x => (x.reports[k] = v));
            };
            box.appendChild(this.row(title, sub, inp));
        };
        field('nick', 'Ник в игре', 'Подставляется в отчёт', 'Nick_Name');
        const lv = this.select(
            Object.assign(Object.fromEntries(Object.entries(ADMIN_LEVELS).map(([k, v]) => [k, `${k} — ${v}`])), { '': 'Не выбран (по должности)' }),
            ADMIN_LEVELS[r.level] ? r.level : '',
            v => Settings.patch(x => (x.reports.level = v))
        );
        box.appendChild(this.row('Уровень админ-прав', 'Для доп. репорта: в отчёт пишется число', lv));
        field('position', 'Полная должность', 'Как писать в отчёте', 'Модератор, следящий за агентами поддержки');
    },

    /* Статусы */
    tab_status(pane) {
        const s = Settings.get();
        const g = this.card(pane, 'Поведение');
        g.appendChild(
            this.row(
                'Менять статус темы после ответа',
                'Префикс, закрытие и закреп по вердикту',
                this.sw(s.status.apply, v =>
                    Settings.patch(x => {
                        x.status.apply = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Спрашивать перед мгновенной отправкой',
                'Кнопка ⚡ и Shift+клик',
                this.sw(s.status.confirmInstant, v =>
                    Settings.patch(x => {
                        x.status.confirmInstant = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Умные подсказки',
                'Анализ темы: нет доказательств, не по форме, тайм-коды…',
                this.sw(s.hints, v =>
                    Settings.patch(x => {
                        x.hints = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Проверка доказательств',
                'В жалобах и обжалованиях скрипт сам открывает ссылки: удалён ли скриншот, закрыто ли видео, его длина (нужны ли тайм-коды)',
                this.sw(s.proofs !== false, v =>
                    Settings.patch(x => {
                        x.proofs = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Тема на сайте логов',
                'Фон и цвета VERDICT на logs.blackrussia.online — те же, что на форуме',
                this.sw(s.logsTheme !== false, v =>
                    Settings.patch(x => {
                        x.logsTheme = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Шорткоды «/ключ» в поле ввода',
                'Напиши /нд и нажми Tab',
                this.sw(s.shortcodes, v =>
                    Settings.patch(x => {
                        x.shortcodes = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Горячие клавиши',
                'Ctrl+K — поиск ответа, Alt+V — настройки',
                this.sw(s.hotkeys, v =>
                    Settings.patch(x => {
                        x.hotkeys = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Кнопка VERDICT в углу',
                '',
                this.sw(s.launcher, v => {
                    Settings.patch(x => {
                        x.launcher = v;
                    });
                    Launcher.sync();
                })
            )
        );
        g.appendChild(
            this.row(
                'Проверять права',
                'Прятать панель в темах, где у тебя нет прав модератора',
                this.sw(s.permCheck, v =>
                    Settings.patch(x => {
                        x.permCheck = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Ники копируются по клику',
                'Ники вида Имя_Фамилия в постах и заголовке подсвечены, клик копирует ник',
                this.sw(s.nickCopy, v =>
                    Settings.patch(x => {
                        x.nickCopy = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Без предупреждения о внешних ссылках',
                'Страница «Пожалуйста, будьте осторожны!» с отсчётом 30 секунд пропускается — сразу открывается сайт',
                this.sw(s.skipLeave, v =>
                    Settings.patch(x => {
                        x.skipLeave = v;
                    })
                )
            )
        );
        {
            const inp = U.h(`<input class="inp" style="width:120px" placeholder="сервер раздела">`);
            inp.value = (s.move && s.move.servers) || '';
            inp.onchange = () =>
                Settings.patch(x => {
                    x.move = Object.assign({}, x.move, { servers: inp.value.trim() });
                });
            g.appendChild(
                this.row('Перемещение тем — серверы', 'Номера через запятую или «все». Пусто — сервер раздела, где открыта тема', inp)
            );
        }
        g.appendChild(
            this.row(
                'Быстрый просмотр фото',
                'Ссылка на картинку (Imgur, prnt.sc, ibb.co, прямые .png/.jpg…) открывается в окне: колесо — масштаб, ← → — листать. Ctrl+клик — как раньше',
                this.sw(s.imgPreview, v =>
                    Settings.patch(x => {
                        x.imgPreview = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Сколько прошло с создания темы',
                'Метка рядом с датой: зелёная до 12 ч, жёлтая до 2 дней, потом красная. Закрытые темы без метки',
                this.sw(s.threadAge, v =>
                    Settings.patch(x => {
                        x.threadAge = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Списки ответов',
                'Когда раскрывать причины под кнопками вердиктов',
                this.select({ hover: 'При наведении', click: 'Только по нажатию' }, s.openOn, v =>
                    Settings.patch(x => {
                        x.openOn = v;
                    })
                )
            )
        );
        g.appendChild(
            this.row(
                'Панель ответов',
                'Встроенная выглядит как часть редактора',
                this.select({ docked: 'Встроенная в редактор', card: 'Отдельной карточкой' }, s.barStyle, v =>
                    Settings.patch(x => {
                        x.barStyle = v;
                    })
                )
            )
        );
        const m = this.card(pane, 'Префиксы форума');
        m.appendChild(
            U.h(
                `<div class="muted" style="padding:10px 0 4px;font-size:11.5px">ID префиксов берутся из адреса фильтра «prefix_id=…». Меняй, только если на твоём форуме они другие.</div>`
            )
        );
        Object.entries(s.status.map).forEach(([v, cfg]) => {
            const ctl =
                U.h(`<div class="btns" style="align-items:center"><input class="inp" type="number" min="0" style="width:72px" value="${cfg.prefix}" title="prefix_id">
                <label class="muted" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="open" ${cfg.open ? 'checked' : ''}>открыта</label>
                <label class="muted" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="sticky" ${cfg.sticky ? 'checked' : ''}>закреп</label></div>`);
            ctl.querySelector('input[type=number]').onchange = e =>
                {
                    // пустое поле — не 0: prefix_id=0 снял бы префикс у темы
                    const n = parseInt(e.target.value, 10);
                    if (!(n > 0)) {
                        e.target.value = cfg.prefix;
                        return toast('Нужен номер префикса', 'err');
                    }
                    Settings.patch(x => {
                        x.status.map[v].prefix = n;
                    });
                }
            ctl.querySelectorAll('[data-k]').forEach(
                c =>
                    (c.onchange = () =>
                        Settings.patch(x => {
                            x.status.map[v][c.dataset.k] = c.checked;
                        }))
            );
            m.appendChild(this.row(`<span style="color:${VERDICTS[v].color}">●</span> ${VERDICTS[v].label}`, '', ctl));
        });
        const all = this.sec(pane, 'Все настройки');
        const btns = U.h(`<div class="btns"></div>`);
        const ex = U.h(`<button class="btn">${icon('download', 14)}Экспорт настроек</button>`);
        ex.onclick = () =>
            this.download(`verdict-settings-${Date.now()}.json`, {
                verdict: BRAND.build,
                type: 'settings',
                settings: Settings.get()
            });
        const im = U.h(`<button class="btn">${icon('upload', 14)}Импорт</button>`);
        im.onclick = () =>
            this.upload(d => {
                if (!d || d.type !== 'settings') throw new Error('Это не файл настроек VERDICT');
                if (!d.settings || typeof d.settings !== 'object') throw new Error('В файле нет настроек');
                Settings._v = Settings.clean(deepMerge(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), d.settings));
                Settings.save();
                Theme.apply();
                Launcher.sync();
                this.draw();
                toast('Настройки применены');
            });
        btns.append(ex, im);
        all.appendChild(btns);
    },

    /* О скрипте */
    tab_about(pane) {
        const ok = Integrity.ok();
        pane.appendChild(
            U.h(`<div class="about" style="margin-bottom:22px">
            <div class="row"><div class="lbl"><b>VERDICT</b> v${BRAND.version}<small>Сборка ${BRAND.build}</small></div>${ok ? `<span class="tag" style="color:#2fbf71">${icon('shield', 12).replace('class="vi"', 'class="vi" style="display:inline;vertical-align:-2px"')} оригинал</span>` : `<span class="badge-warn">Неофициальная копия</span>`}</div>
            <div><b>Разработчик:</b> ${U.esc(BRAND.author)}</div>
            <div><b>Приватность.</b> Настройки и шаблоны хранятся только в менеджере скриптов. Раз в день скрипт анонимно отмечается у разработчика (id установки, версия, должность, браузер, без ника), чтобы он видел, сколько людей пользуется VERDICT. Это можно выключить ниже. Ещё скрипт обращается к спеллеру Яндекса (по кнопке), к Unsplash за фото тем, к сайтам из ссылок в жалобе (проверка доказательств, её можно выключить в «Поведении») и к почте разработчика, когда ты сам отправляешь обращение.</div>
            <div><b>Как пользоваться.</b> Наведи или нажми на вердикт над полем ввода, откроется список ответов. Клик вставляет текст, ⚡ или Shift+клик сразу отправляет ответ и меняет статус. В поле работает «/ключ» + Tab, Ctrl+K открывает поиск.</div>
            <div><b>Подсказки.</b> Скрипт читает первое сообщение темы и поднимает наверх подходящие ответы: нет ссылок, не по форме, только скриншоты, старая дата, слова вроде «убил» или «оскорбил». Звёздочка значит «почти точно». Решаешь всё равно ты.</div>
            <div><b>Фото в темах.</b> Unsplash, бесплатная лицензия. Авторы: ${[...new Set(THEME_PRESETS.filter(p => p.author && p.author !== 'Unsplash').map(p => p.author))].map(U.esc).join(', ')}. Генеративные фоны, молнии и погода нарисованы кодом VERDICT.</div>
            <div class="muted">© VERDICT. Все права защищены. Копирование, переиздание и выдача за своё запрещены.</div>
        </div>`)
        );
        const upd = this.card(pane, 'Обновления');
        const latest = Updater.available();
        const ubtn = U.h(
            `<button class="btn ${latest ? 'pri' : ''}">${icon(latest ? 'download' : 'spark', 14)}${latest ? `Обновить до ${latest}` : 'Проверить'}</button>`
        );
        ubtn.onclick = async () => {
            if (Updater.available()) return Updater.install();
            ubtn.disabled = true;
            const was = ubtn.innerHTML;
            ubtn.innerHTML = `${icon('clock', 14)}Проверяю…`;
            const v = await Updater.check(true);
            ubtn.disabled = false;
            ubtn.innerHTML = was;
            if (!v) toast('Не удалось проверить обновления', 'err');
            else if (!Updater.available()) toast(`У тебя последняя версия ${BRAND.version}`);
            this.draw();
        };
        upd.appendChild(
            this.row(
                `Версия ${BRAND.version}`,
                latest
                    ? `Доступна версия ${latest}`
                    : 'Tampermonkey проверяет обновления сам, а скрипт напомнит, когда выйдет новая версия',
                ubtn
            )
        );
        // окно «Что нового» можно открыть в любой момент, если пропустил его после обновления
        const wn = U.h(`<button class="btn">${icon('spark', 14)}Открыть</button>`);
        wn.onclick = () => WhatsNew.showAll();
        upd.appendChild(this.row('Что нового', 'Что добавлялось и исправлялось во всех версиях', wn));
        // у кого стоит «VERDICT Логи» — его версия и обновление здесь же
        const lv = Store.get('logsVer', '');
        if (lv) {
            const lb = U.h(`<button class="btn">${icon('spark', 14)}Проверить</button>`);
            const row = this.row('VERDICT Логи', `Версия ${lv}`, lb);
            const sub = row.querySelector('small');
            lb.onclick = async () => {
                if (lb.dataset.v) return LogsUpdate.install();
                lb.disabled = true;
                const was = lb.innerHTML;
                lb.innerHTML = `${icon('clock', 14)}Проверяю…`;
                const r = await LogsUpdate.check();
                lb.disabled = false;
                lb.innerHTML = was;
                if (r.err) return toast('Не удалось проверить: ' + r.err, 'err');
                if (Updater.newer(r.v, lv)) {
                    lb.dataset.v = r.v;
                    lb.className = 'btn pri';
                    lb.innerHTML = `${icon('download', 14)}Обновить до ${U.esc(r.v)}`;
                    if (sub) sub.textContent = `Версия ${lv} · доступна ${r.v}`;
                } else toast(`У тебя последняя версия VERDICT Логи ${lv}`);
            };
            upd.appendChild(row);
        }
        // перенос в другой браузер: зашифрованный файл, который открывает только VERDICT
        const bk = this.card(pane, 'Перенос настроек');
        const ex = U.h(`<button class="btn">${icon('download', 14)}Экспорт</button>`);
        ex.onclick = async () => {
            ex.disabled = true;
            try {
                const n = await Backup.export();
                toast(`Файл настроек сохранён (${n} записей)`);
            } catch (e) {
                toast('Не удалось сохранить: ' + e.message, 'err');
            }
            ex.disabled = false;
        };
        const im = U.h(`<button class="btn">${icon('upload', 14)}Импорт</button>`);
        im.onclick = () => Backup.import();
        const both = U.h('<span style="display:inline-flex;gap:8px"></span>');
        both.append(ex, im);
        bk.appendChild(this.row('Файл .verdict', 'Все настройки, шаблоны, темы и фото. Открывается только VERDICT', both));
        const card = this.card(pane, 'Статистика');
        card.appendChild(
            this.row(
                'Отмечаться у разработчика',
                'Раз в день: id установки, версия, должность, браузер. Без ника и текстов',
                this.sw(Settings.get().stats, v =>
                    Settings.patch(x => {
                        x.stats = v;
                    })
                )
            )
        );
    },

    download(name, data) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    upload(cb) {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json,.json';
        inp.onchange = () => {
            const f = inp.files[0];
            if (!f) return;
            f.text().then(t => {
                try {
                    cb(JSON.parse(t));
                } catch (e) {
                    toast(e.message, 'err');
                }
            });
        };
        inp.click();
    }
};

// вкладка «Навигация»: ссылки быстрой навигации
Object.assign(SettingsUI, {
    // спросить название и сохранить группу; вернуть название или ''
    newGroup() {
        const name = (prompt('Название группы, например: Жалобы КФ') || '').trim().replace(/\s+/g, ' ').slice(0, 24);
        if (!name || name === '__new') return '';
        Settings.patch(x => {
            x.qnav.groups = x.qnav.groups || [];
            if (!QNav.groups().includes(name)) x.qnav.groups.push(name);
        });
        return name;
    },
    tab_qnav(pane) {
        const cfg = Settings.get().qnav;
        const save = fn => {
            Settings.patch(x => fn(x.qnav));
            this.draw();
        };
        const top = this.card(pane, 'Быстрая навигация');
        top.appendChild(
            this.row(
                'Показывать в шапке форума',
                'Кнопки разделов рядом с «Пользователи». Похожие собираются в выпадающие группы',
                this.sw(cfg.on, v => save(q => (q.on = v)))
            )
        );
        const places = Object.entries(QNav.PLACES)
            .filter(([k]) => k !== 'sub' || document.querySelector('.p-sectionLinks-inner'))
            .map(([k]) => k);
        top.appendChild(
            this.row(
                'Где показывать',
                places.length < 3
                    ? 'Строки под меню на этой странице нет — кнопки встанут в главное меню'
                    : 'Закреплённая панель всегда видна сверху при прокрутке. У модераторов закрепляется их верхняя панель',
                this.select(QNav.PLACES, cfg.place, v => save(q => (q.place = v)))
            )
        );
        top.appendChild(
            this.row(
                'Счётчики тем',
                'Сколько открытых тем ждёт ответа в разделе. Обновляется раз в 5 минут',
                this.sw(cfg.counts, v => {
                    save(q => (q.counts = v));
                    if (v) QNav.refreshCounts();
                })
            )
        );

        // текущий раздел форума одной кнопкой
        const here = QNav.here();
        if (here && !cfg.items.some(i => i.url && QNav.path(i.url) === QNav.path(here.url))) {
            const h = this.card(pane, 'Этот раздел');
            const box = U.h(`<div class="btns" style="align-items:center;padding:10px 0">
                <input class="inp" style="flex:1;min-width:160px" maxlength="40">
                <select class="inp" style="width:auto">${['', ...QNav.groups()].map(g => `<option value="${U.esc(g)}">${g ? 'Группа: ' + U.esc(g) : 'Без группы'}</option>`).join('')}</select>
                <button class="btn pri">${icon('plus', 14)}Добавить</button></div>`);
            const [name, group] = box.querySelectorAll('.inp');
            name.value = here.name;
            group.value = /жалоб/i.test(here.name)
                ? 'Жалобы'
                : /обжал/i.test(here.name)
                  ? 'Обжалования'
                  : /заявк/i.test(here.name)
                    ? 'Заявки'
                    : '';
            box.querySelector('.btn').onclick = () => {
                if (!name.value.trim()) return;
                QNav.add(name.value.trim(), here.url, group.value);
                this.draw();
                toast('Раздел добавлен в навигацию');
            };
            h.appendChild(box);
        }

        const list = this.sec(pane, 'Ссылки');
        list.appendChild(
            U.h(
                `<div class="muted" style="margin:-4px 0 10px;font-size:11.5px">Проще всего открыть нужный раздел своего сервера и нажать «+ этот раздел» в шапке. Ссылку можно и вставить вручную.</div>`
            )
        );
        const box = U.h(`<div class="card qn-list"></div>`);
        list.appendChild(box);
        cfg.items.forEach((it, idx) => {
            const ok = QNav.safe(it.url) && it.url;
            const row = U.h(`<div class="qn-row">
                <input class="inp" data-f="name" maxlength="40" placeholder="Название">
                <input class="inp${ok ? '' : ' bad'}" data-f="url" placeholder="https://forum.blackrussia.online/forums/…">
                <select class="inp" data-f="group">${['', ...QNav.groups()].map(g => `<option value="${U.esc(g)}">${U.esc(g) || 'Без группы'}</option>`).join('')}<option value="__new">＋ Новая группа…</option></select>
                <span class="qn-act"><button class="icon-btn" data-a="up" title="Выше">↑</button><button class="icon-btn" data-a="down" title="Ниже">↓</button><button class="icon-btn" data-a="del" title="Удалить">${icon('trash', 14)}</button></span>
            </div>`);
            const f = n => row.querySelector(`[data-f="${n}"]`);
            f('name').value = it.name;
            f('url').value = it.url || '';
            f('group').value = it.group || '';
            const upd = (k, v) =>
                Settings.patch(x => {
                    const t = x.qnav.items.find(i => i.id === it.id);
                    if (t) t[k] = v;
                });
            f('name').onchange = () => upd('name', f('name').value.trim());
            f('url').onchange = () => {
                const v = f('url').value.trim();
                if (v && !QNav.safe(v)) {
                    toast('Нужна ссылка на этот форум', 'err');
                    f('url').classList.add('bad');
                    return;
                }
                f('url').classList.toggle('bad', !v);
                upd('url', v);
            };
            f('group').onchange = () => {
                if (f('group').value !== '__new') return upd('group', f('group').value);
                const name = this.newGroup();
                if (name) save(q => (q.items.find(i => i.id === it.id).group = name));
                else f('group').value = it.group || '';
            };
            const move = d =>
                save(q => {
                    const j = idx + d;
                    if (j < 0 || j >= q.items.length) return;
                    [q.items[idx], q.items[j]] = [q.items[j], q.items[idx]];
                });
            row.querySelector('[data-a="up"]').onclick = () => move(-1);
            row.querySelector('[data-a="down"]').onclick = () => move(1);
            row.querySelector('[data-a="del"]').onclick = () =>
                save(q => (q.items = q.items.filter(i => i.id !== it.id)));
            box.appendChild(row);
        });
        if (!cfg.items.length)
            box.appendChild(
                U.h(
                    `<div class="muted" style="padding:14px 0">Пока пусто. Добавь заготовки ниже или свою ссылку.</div>`
                )
            );

        const btns = U.h(`<div class="btns" style="margin-top:10px"></div>`);
        const own = U.h(`<button class="btn">${icon('plus', 14)}Своя ссылка</button>`);
        own.onclick = () => save(q => q.items.push({ id: 'q' + U.uid(), name: 'Новая ссылка', url: '', group: '' }));
        btns.appendChild(own);
        list.appendChild(btns);

        // свои группы: «Жалобы КФ», «Мой сервер» — в шапке станут отдельными выпадающими кнопками
        const gs = this.sec(pane, 'Свои группы');
        gs.appendChild(
            U.h(
                `<div class="muted" style="margin:-4px 0 10px;font-size:11.5px">Ссылки с одной группой собираются в одну кнопку со списком. Группу ссылке выбирают в её строке выше.</div>`
            )
        );
        const gchips = U.h(`<div class="chips"></div>`);
        (cfg.groups || []).forEach(g => {
            const n = cfg.items.filter(i => i.group === g).length;
            const c = U.h(
                `<span class="pill on">${U.esc(g)}${n ? ` · ${n}` : ''}<button class="icon-btn" title="Удалить группу (ссылки останутся без группы)" style="width:20px;height:20px;margin-left:4px">${icon('x', 11)}</button></span>`
            );
            c.querySelector('button').onclick = () =>
                save(q => {
                    q.groups = q.groups.filter(x => x !== g);
                    q.items.forEach(i => {
                        if (i.group === g) i.group = '';
                    });
                });
            gchips.appendChild(c);
        });
        const addG = U.h(`<button class="pill">${icon('plus', 12)}Новая группа</button>`);
        addG.onclick = () => this.newGroup() && this.draw();
        gchips.appendChild(addG);
        gs.appendChild(gchips);

        const left = QNAV_PRESETS.filter(([n]) => !cfg.items.some(i => i.name === n));
        if (left.length) {
            const pre = this.sec(pane, 'Заготовки');
            pre.appendChild(
                U.h(
                    `<div class="muted" style="margin:-4px 0 10px;font-size:11.5px">Нажми, чтобы добавить, затем вставь ссылку на раздел своего сервера.</div>`
                )
            );
            const chips = U.h(`<div class="chips"></div>`);
            left.forEach(([n, g]) => {
                const c = U.h(`<button class="pill">${icon('plus', 12)}${U.esc(n)}</button>`);
                c.onclick = () => save(q => q.items.push({ id: 'q' + U.uid(), name: n, url: '', group: g }));
                chips.appendChild(c);
            });
            pre.appendChild(chips);
        }
    }
});

// отчёты для администрации до кураторов: «Норма» и «Доп. репорт».
// кнопка в панели над полем ввода открывает окно с двумя вкладками; ник, уровень прав и должность берутся
// из настроек (их можно один раз заполнить прямо в окне), остаётся вставить ссылки на скриншоты
const REPORT_KINDS = {
    norm: { name: 'Норма' },
    dop: { name: 'Доп. репорт' }
};
// проделанная работа в доп. репорте: МП — по фото на каждую (количество считается само),
// онлайн и реакции видны на одном скриншоте статистики — одно фото на оба
const DOP_WORK = ['МП', 'Онлайн', 'Реакция'];
// уровни админ-прав (в отчёт пишется число)
const ADMIN_LEVELS = { 1: 'Младший модератор', 2: 'Модератор', 3: 'Старший модератор', 4: 'Администратор', 5: 'Старший администратор' };

// окно обрезки перед загрузкой фото с компьютера: рамка выделения, пропорции, предпросмотр «как на форуме»
const Crop = {
    RATIOS: [['', 'Свободно'], ['16:9', '16:9'], ['4:3', '4:3'], ['1:1', '1:1']],
    // file → обрезанный File, исходный (без обрезки / пропуск) или null (отмена). st.skip — «пропустить для остальных»
    // o.wall — фон: пропорция «Экран», без счётчика; o.rect — начальная рамка, после «Загрузить» в o.rect итоговая
    ask(file, idx, total, st, o = {}) {
        if (st && st.skip) return Promise.resolve(file);
        // анимацию gif обрезка бы сломала — грузим как есть
        if (!file || file.type === 'image/gif') return Promise.resolve(file);
        return new Promise(resolve => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onerror = () => (URL.revokeObjectURL(url), resolve(file));
            img.onload = () => this.run(file, img, url, idx, total, st, resolve, o);
            img.src = url;
        });
    },
    run(file, img, url, idx, total, st, resolve, o = {}) {
        const W = img.naturalWidth,
            H = img.naturalHeight;
        if (!W || !H) return (URL.revokeObjectURL(url), resolve(file));
        const MIN = Math.min(16, W, H);
        const left = total - idx - 1;
        const scrim = Layer.add(
            U.h(`<div class="scrim vd-cr-s"><div class="modal vd-crop">
              <div class="m-head"><div><b>${o.wall ? 'Область фона' : 'Область фото'}</b><div class="m-sub">Тяни за точки на рамке или выдели нужную часть мышкой</div></div>${total > 1 ? `<span class="muted">${idx + 1} из ${total}</span>` : ''}<span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
              <div class="vd-cr-main">
                <div class="vd-cr-left">
                  <div class="vd-cr-stage"><div class="vd-cr-box"><img alt=""><div class="vd-cr-clip"><div class="vd-cr-dim"></div></div><div class="vd-cr-fr"><div class="g"></div><i data-h="nw"></i><i data-h="n"></i><i data-h="ne"></i><i data-h="e"></i><i data-h="se"></i><i data-h="s"></i><i data-h="sw"></i><i data-h="w"></i></div></div></div>
                  <div class="vd-cr-tools"><div class="seg">${(o.wall ? [['scr', 'Экран'], ...this.RATIOS] : this.RATIOS).map(([k, n]) => `<button type="button" data-r="${k}">${n}</button>`).join('')}</div><button type="button" class="btn" data-a="all">Всё фото</button><span class="muted vd-cr-size"></span></div>
                </div>
                <div class="vd-cr-side"><div class="vd-rep-l">${o.wall ? 'Как будет на экране' : 'Как будет на форуме'}</div><div class="vd-cr-pv"><canvas></canvas></div></div>
              </div>
              <div class="vd-cr-foot">${left > 0 ? '<button type="button" class="btn" data-a="skip">Пропустить обрезку</button>' : ''}<span style="flex:1"></span><button type="button" class="btn" data-a="no">Отмена</button><button type="button" class="btn pri" data-a="ok">${o.wall ? `${icon('check', 14)}Применить` : `${icon('upload', 14)}Загрузить`}</button></div>
            </div></div>`)
        );
        const $ = s => scrim.querySelector(s);
        const stage = $('.vd-cr-stage'),
            box = $('.vd-cr-box'),
            fr = $('.vd-cr-fr'),
            dim = $('.vd-cr-dim'),
            cv = $('.vd-cr-side canvas'),
            sizeEl = $('.vd-cr-size');
        $('.vd-cr-box img').src = url;
        let R = { x: 0, y: 0, w: W, h: H },
            ratio = 0,
            sc = 1,
            raf = 0;
        const full = () => R.x === 0 && R.y === 0 && R.w === W && R.h === H;
        // показ: фото вписано в сцену, рамка — в его координатах
        const layout = () => {
            const sw = stage.clientWidth,
                sh = stage.clientHeight;
            if (!sw || !sh) return;
            sc = Math.min(sw / W, sh / H);
            const dw = W * sc,
                dh = H * sc;
            Object.assign(box.style, { width: dw + 'px', height: dh + 'px', left: (sw - dw) / 2 + 'px', top: (sh - dh) / 2 + 'px' });
            paint();
        };
        const paint = () => {
            for (const e of [fr, dim]) Object.assign(e.style, { left: R.x * sc + 'px', top: R.y * sc + 'px', width: R.w * sc + 'px', height: R.h * sc + 'px' });
            sizeEl.textContent = `${Math.round(R.w)} × ${Math.round(R.h)} px`;
            if (!raf) raf = requestAnimationFrame(preview);
        };
        const preview = () => {
            raf = 0;
            const pw = Math.max(40, Math.min(cv.parentElement.clientWidth - 2, Math.round(R.w))),
                ph = Math.max(1, Math.round((pw * R.h) / R.w));
            if (cv.width !== pw || cv.height !== ph) ((cv.width = pw), (cv.height = ph));
            const c = cv.getContext('2d');
            c.drawImage(img, R.x, R.y, R.w, R.h, 0, 0, pw, ph);
        };
        // рамка под пропорции: самая большая внутри текущей, по центру
        const fitRatio = () => {
            if (!ratio) return;
            let w = R.w,
                h = w / ratio;
            if (h > R.h) ((h = R.h), (w = h * ratio));
            R = { x: R.x + (R.w - w) / 2, y: R.y + (R.h - h) / 2, w, h };
        };
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        // рамка от неподвижной точки (ax, ay) до указателя — свободно или с пропорцией
        const fromAnchor = (ax, ay, px, py) => {
            const sx = px >= ax ? 1 : -1,
                sy = py >= ay ? 1 : -1;
            let w = Math.abs(px - ax),
                h = Math.abs(py - ay);
            if (ratio) w / (h || 1) > ratio ? (h = w / ratio) : (w = h * ratio);
            const mw = sx > 0 ? W - ax : ax,
                mh = sy > 0 ? H - ay : ay;
            if (ratio) {
                const k = Math.min(1, mw / (w || 1), mh / (h || 1));
                ((w *= k), (h *= k));
            } else ((w = Math.min(w, mw)), (h = Math.min(h, mh)));
            return { x: sx > 0 ? ax : ax - w, y: sy > 0 ? ay : ay - h, w, h };
        };
        // сторона: меняется одна ось, при пропорции вторая подстраивается вокруг центра
        const fromSide = (hd, px, py) => {
            const o = { ...R };
            if (hd === 'e' || hd === 'w') {
                const ax = hd === 'e' ? R.x : R.x + R.w,
                    sx = hd === 'e' ? 1 : -1;
                let w = clamp((px - ax) * sx, 1, sx > 0 ? W - ax : ax);
                if (ratio) {
                    let h = w / ratio;
                    if (h > H) ((h = H), (w = h * ratio));
                    o.h = h;
                    o.y = clamp(R.y + R.h / 2 - h / 2, 0, H - h);
                }
                o.w = w;
                o.x = sx > 0 ? ax : ax - w;
            } else {
                const ay = hd === 's' ? R.y : R.y + R.h,
                    sy = hd === 's' ? 1 : -1;
                let h = clamp((py - ay) * sy, 1, sy > 0 ? H - ay : ay);
                if (ratio) {
                    let w = h * ratio;
                    if (w > W) ((w = W), (h = w / ratio));
                    o.w = w;
                    o.x = clamp(R.x + R.w / 2 - w / 2, 0, W - w);
                }
                o.h = h;
                o.y = sy > 0 ? ay : ay - h;
            }
            return o;
        };
        const minOk = r => r.w >= MIN && r.h >= MIN;
        let drag = null;
        const pt = e => {
            const b = box.getBoundingClientRect();
            return { x: clamp((e.clientX - b.left) / sc, 0, W), y: clamp((e.clientY - b.top) / sc, 0, H) };
        };
        box.addEventListener('pointerdown', e => {
            if (e.button) return;
            e.preventDefault();
            const p = pt(e),
                hd = e.target.closest && e.target.closest('[data-h]');
            if (hd) drag = { t: 'h', h: hd.dataset.h, o: { ...R } };
            else if (p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h && !full()) drag = { t: 'm', dx: p.x - R.x, dy: p.y - R.y };
            else drag = { t: 'n', ax: p.x, ay: p.y, was: { ...R } };
            box.setPointerCapture(e.pointerId);
            box.classList.add('drag');
        });
        box.addEventListener('pointermove', e => {
            if (!drag) return;
            const p = pt(e);
            if (drag.t === 'm') R = { ...R, x: clamp(p.x - drag.dx, 0, W - R.w), y: clamp(p.y - drag.dy, 0, H - R.h) };
            else if (drag.t === 'n') {
                const r = fromAnchor(drag.ax, drag.ay, p.x, p.y);
                if (r.w > 2 && r.h > 2) R = r;
            } else {
                const o = drag.o,
                    hd = drag.h;
                let r;
                if (hd.length === 2) {
                    // угол: неподвижна противоположная вершина
                    r = fromAnchor(hd[1] === 'e' ? o.x : o.x + o.w, hd[0] === 's' ? o.y : o.y + o.h, p.x, p.y);
                } else r = fromSide(hd, p.x, p.y);
                if (minOk(r)) R = r;
            }
            paint();
        });
        const up = () => {
            if (!drag) return;
            // слишком маленькая новая рамка (случайный клик) — вернуть прежнюю
            if (drag.t === 'n' && !minOk(R)) R = drag.was;
            drag = null;
            box.classList.remove('drag');
            paint();
        };
        box.addEventListener('pointerup', up);
        box.addEventListener('pointercancel', up);
        // пропорции
        const segs = [...scrim.querySelectorAll('[data-r]')];
        const setRatio = k => {
            ratio = k === 'scr' ? innerWidth / innerHeight : k ? +k.split(':')[0] / +k.split(':')[1] : 0;
            segs.forEach(b => b.classList.toggle('on', b.dataset.r === k));
            fitRatio();
            paint();
        };
        segs.forEach(b => (b.onclick = () => setRatio(b.dataset.r)));
        $('[data-a="all"]').onclick = () => {
            R = { x: 0, y: 0, w: W, h: H };
            setRatio('');
        };
        // итог
        let done = false;
        const finish = v => {
            if (done) return;
            done = true;
            window.removeEventListener('keydown', onKey, true);
            ro.disconnect();
            cancelAnimationFrame(raf);
            scrim.remove();
            URL.revokeObjectURL(url);
            resolve(v);
        };
        const make = () =>
            new Promise(res => {
                if (full()) return res(file);
                const png = file.type === 'image/png',
                    type = png ? 'image/png' : 'image/jpeg';
                const w = Math.max(1, Math.round(R.w)),
                    h = Math.max(1, Math.round(R.h));
                const c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                const x = c.getContext('2d');
                if (!png) ((x.fillStyle = '#fff'), x.fillRect(0, 0, w, h));
                x.drawImage(img, Math.round(R.x), Math.round(R.y), w, h, 0, 0, w, h);
                c.toBlob(
                    b => {
                        if (!b) return res(file);
                        const ext = png ? 'png' : 'jpg',
                            nm = (file.name || 'image').replace(/\.[a-z0-9]+$/i, '') + '.' + ext;
                        res(new File([b], nm, { type }));
                    },
                    type,
                    0.92
                );
            });
        const ok = async () => {
            if (done) return;
            const b = $('[data-a="ok"]');
            b.disabled = true;
            o.rect = { ...R };
            finish(await make());
        };
        const onKey = e => {
            if (e.key !== 'Escape' && e.key !== 'Enter') return;
            e.preventDefault();
            e.stopImmediatePropagation();
            e.key === 'Enter' ? ok() : finish(null);
        };
        window.addEventListener('keydown', onKey, true);
        $('[data-a="ok"]').onclick = ok;
        $('[data-a="no"]').onclick = $('[data-a="x"]').onclick = () => finish(null);
        const sk = $('[data-a="skip"]');
        if (sk)
            sk.onclick = () => {
                if (st) st.skip = true;
                finish(file);
            };
        const ro = new ResizeObserver(layout);
        ro.observe(stage);
        if (o.rect && o.rect.w >= MIN && o.rect.h >= MIN && o.rect.x + o.rect.w <= W + 1 && o.rect.y + o.rect.h <= H + 1) {
            R = { ...o.rect };
            segs.forEach(b => b.classList.toggle('on', b.dataset.r === ''));
            paint();
        } else setRatio(o.wall ? 'scr' : '');
        layout();
    }
};
const Reports = {
    cfg() {
        return Settings.get().reports;
    },
    // главной администрации отчёты не нужны (куратор и ниже — видят)
    allowed() {
        return !['ga', ''].includes(Settings.get().role || '');
    },
    // плашки должностей на форуме («Модератор», «Следящий за агентами поддержки»), без «Сервер …»
    banners() {
        const me = Page.me();
        const own = me
            ? [...document.querySelectorAll('.message')].filter(m => (m.dataset.author || '').toLowerCase() === me.toLowerCase())
            : [];
        const fromPage = own.length ? [...own[0].querySelectorAll('.userBanner, .message-userBanner')].map(b => b.textContent.trim()) : [];
        const clean = list => [...new Set(list.map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x && !/^сервер/i.test(x)))];
        // профиль — главный источник (на сообщениях форум может показывать не все плашки); сообщение — пока профиля нет
        const c = Store.get('myBanners2', null);
        if (c && c.me === me && c.list.length) return c.list;
        return clean(fromPage);
    },
    // своих сообщений на странице нет — плашки берём со своей страницы профиля (раз в сутки)
    async loadBanners() {
        const me = Page.me();
        const c = Store.get('myBanners2', null);
        if (!me || (c && c.me === me && Date.now() - c.at < 864e5)) return;
        // ссылка в шапке ведёт на /account/ — профиль открываем по номеру пользователя из настроек форума
        const parse = html => new DOMParser().parseFromString(html, 'text/html');
        const get = async url => {
            const r = await fetch(url, { credentials: 'include' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.text();
        };
        try {
            let url = '';
            const id = W.XF && W.XF.config && W.XF.config.userId;
            if (id) url = `/members/${id}/`;
            else {
                const acc = parse(await get('/account/'));
                const a = [...acc.querySelectorAll('a[href*="/members/"]')].find(x => /\/members\/[^/]*\.?\d+\/?$/.test(x.getAttribute('href')));
                if (a) url = a.getAttribute('href');
            }
            if (!url) return;
            const doc = parse(await get(url));
            // плашки в шапке профиля: .memberHeader-banners .userBanner (без «Сервер …»)
            const list = [...doc.querySelectorAll('.memberHeader-banners .userBanner, .memberHeader .userBanner')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
            const clean = [...new Set(list.filter(x => x && !/^сервер/i.test(x)))];
            // и пустой список запоминаем на сутки — без плашек профиль не перечитываем при каждом открытии
            Store.set('myBanners2', { me, list: clean, at: Date.now() });
        } catch {
            /* нет сети — возьмём введённое вручную */
        }
    },
    // ник, должность, уровень: введённое вручную важнее, иначе — с форума
    me() {
        const c = this.cfg();
        const b = this.banners();
        const names = Object.entries(ADMIN_LEVELS);
        const byBanner = b.map(x => (names.find(([, n]) => n.toLowerCase() === x.toLowerCase()) || [])[0]).filter(Boolean);
        const level = ADMIN_LEVELS[c.level] ? c.level : byBanner.length ? String(Math.max(...byBanner.map(Number))) : { jmod: '1', admin: '4' }[Settings.get().role] || '';
        return { nick: c.nick || Page.me(), position: c.position || b.join(', '), level };
    },
    level() {
        return this.me().level;
    },
    // дата как на форуме: 01.11.26
    today() {
        const d = new Date();
        return [d.getDate(), d.getMonth() + 1, d.getFullYear() % 100].map(x => String(x).padStart(2, '0')).join('.');
    },
    ruDate(iso) {
        if (!iso) return '';
        const [y, m, d] = iso.split('-');
        return `${d}.${m}.${y.slice(2)}`;
    },
    // страница imgur → прямая ссылка на картинку
    direct(u) {
        const im = u.match(/^https?:\/\/(?:www\.)?imgur\.com\/([A-Za-z0-9]{5,10})$/);
        return im ? `https://i.imgur.com/${im[1]}.png` : u;
    },
    // ссылки делим только по пробелам и переводам строк: в ссылках ВК бывают запятые (as=32x18,48x27,…)
    links(text) {
        return String(text || '')
            .split(/\s+/)
            .filter(x => /^https?:\/\/\S+$/i.test(x))
            .map(x => this.direct(x));
    },
    // страница хостинга (yapx, prnt.sc, imgur-альбом…) → прямая ссылка на картинку, как в просмотре фото
    async toImages(list) {
        const out = [];
        for (const u of list) {
            let r = null;
            // Яндекс Диск, Облако Mail, Dropbox отдают временные ссылки на файл — в отчёт идёт исходная
            let h = '';
            try {
                h = new URL(u).hostname.toLowerCase();
            } catch {
                /* не адрес */
            }
            if (Lightbox.YADISK.test(h) || /(^|\.)(cloud\.mail\.ru|dropbox\.com)$/.test(h)) {
                out.push(u);
                continue;
            }
            try {
                r = await Lightbox.resolve(u, true);
            } catch {
                r = null;
            }
            out.push(typeof r === 'string' && r && !r.startsWith(Lightbox.VID) && !r.startsWith(Lightbox.EMB) ? r : u);
        }
        return out;
    },
    img(list) {
        return list.map(u => `[IMG]${u}[/IMG]`).join('\n');
    },
    build(kind, v) {
        const c = this.me();
        const lines =
            kind === 'norm'
                ? [
                      ['Nick_Name', c.nick],
                      ['Занимаемая должность', c.position],
                      ['Скриншот /astats', this.img(v.astats) || '-'],
                      ['Доказательства проделанной работы за день', this.img(v.proofs) || '-'],
                      ['Дата', v.date]
                  ]
                : [
                      ['Никнейм', c.nick],
                      ['Уровень прав', this.level()],
                      ['Должность', c.position],
                      ['За какой день подаётся отчёт', v.date],
                      ['Какая работа была проделана', v.works.map(w => (w.count && w.imgs.length > 1 ? `${w.name} (${w.imgs.length})` : w.name)).join(', ')],
                      // фото по видам работы; если вид один — просто фото
                      ['Скриншоты проделанной работы', v.works.length > 1 ? '\n' + v.works.map(w => `${w.name}:\n${this.img(w.imgs)}`).join('\n') : this.img(v.works[0].imgs)]
                  ];
        return lines
            .map(([label, val], i) => {
                val = String(val || '');
                return `${i + 1}. ${label}:` + (val.startsWith('\n') ? val : ' ' + val).replace(/^ \[IMG\]/, '\n[IMG]');
            })
            .join('\n');
    },
    // вставка в поле, где нажали кнопку; страница прокручивается к нему
    fill(kind, form, v, send, bar) {
        // отчёт — не ответ: статус темы не меняем и в «Моей статистике» не считаем
        if (bar) (bar.pending = null), (bar.lastItem = null);
        Editor.insert(form, this.build(kind, v), { replace: true });
        const box = form.querySelector('.fr-box') || Editor.parts(form).ta || form;
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (!send) return toast(`${REPORT_KINDS[kind].name}: вставлено — проверь и отправь`);
        const btn = form.querySelector('.formSubmitRow button[type="submit"], button[type="submit"].button--primary, button[type="submit"], button.button--primary:not([type="button"]), input[type="submit"]');
        if (!btn) return toast('Не нашёл кнопку отправки — отправь вручную', 'err');
        setTimeout(() => btn.click(), 300);
    },
    // список ссылок: поле на одну ссылку с превью справа; заполнил — снизу появляется следующее
    // загрузка фото с компьютера на фотохостинг: файл уходит как есть, без сжатия; не вышло на первом — пробуем следующий
    UPLOAD: [
        {
            name: 'freeimage.host',
            url: 'https://freeimage.host/api/1/upload',
            form: f => [['key', '6d207e02198a847aa98d0a2a901485a5'], ['action', 'upload'], ['format', 'json'], ['source', f]],
            parse: t => {
                const j = JSON.parse(t);
                return j && j.image && (j.image.url || (j.image.image && j.image.image.url));
            }
        },
        {
            // ответ: show_url (страница) и th_url (превью); сама картинка — img*.pixhost.to/images/…
            name: 'pixhost.to',
            url: 'https://api.pixhost.to/images',
            form: f => [['img', f], ['content_type', '0'], ['max_th_size', '420']],
            parse: t => {
                const j = JSON.parse(t);
                const th = j && j.th_url;
                if (th && /^https:\/\/t\d*\.pixhost\.to\/thumbs\//.test(th)) return th.replace(/^https:\/\/t(\d*)\./, 'https://img$1.').replace('/thumbs/', '/images/');
                return (j && j.show_url) || null;
            }
        },
        {
            name: 'catbox.moe',
            url: 'https://catbox.moe/user/api.php',
            form: f => [['reqtype', 'fileupload'], ['fileToUpload', f]],
            parse: t => (/^https:\/\/files\.catbox\.moe\/\S+$/.test(t.trim()) ? t.trim() : null)
        }
    ],
    async upload(file) {
        if (!file || !/^image\//.test(file.type)) throw new Error('это не картинка');
        if (file.size > 30 * 1024 * 1024) throw new Error('файл больше 30 МБ');
        // скриншот из буфера приходит без имени — даём своё
        const f = file.name && file.name !== 'image.png' ? file : new File([file], `screenshot-${Date.now()}.${(file.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: file.type });
        const errs = [];
        for (const h of this.UPLOAD) {
            try {
                const url = await new Promise((res, rej) => {
                    if (typeof GM_xmlhttpRequest !== 'function') return rej(new Error('нет доступа к сети'));
                    const fd = new FormData();
                    h.form(f).forEach(([k, v]) => fd.append(k, v));
                    GM_xmlhttpRequest({
                        method: 'POST',
                        url: h.url,
                        data: fd,
                        // без cookie и данных форума: часть хостингов на них отвечает отказом
                        anonymous: true,
                        headers: { Accept: 'application/json, text/plain, */*' },
                        timeout: 60000,
                        onload: r => {
                            let u = null;
                            try {
                                u = r.status >= 200 && r.status < 300 ? h.parse(String(r.responseText || '')) : null;
                            } catch {
                                u = null;
                            }
                            u ? res(u) : rej(new Error(`${h.name} — ${r.status || 'нет ответа'}${r.status >= 200 && r.status < 300 ? ' (непонятный ответ)' : ''}`));
                        },
                        onerror: r => rej(new Error(`${h.name} — ${r && r.error ? String(r.error).slice(0, 60) : 'недоступен'}`)),
                        ontimeout: () => rej(new Error(`${h.name} — долго не отвечает`))
                    });
                });
                return url;
            } catch (e) {
                errs.push(e.message);
                console.warn('VERDICT загрузка фото:', e.message);
            }
        }
        throw new Error(errs.join('; ') || 'не удалось загрузить');
    },
    // картинки из буфера обмена / перетаскивания
    imgFiles(dt) {
        if (!dt) return [];
        const out = [...(dt.files || [])].filter(f => /^image\//.test(f.type));
        if (!out.length) for (const it of dt.items || []) if (it.kind === 'file' && /^image\//.test(it.type)) out.push(it.getAsFile());
        return out.filter(Boolean);
    },
    linkList(box, onChange, max = 30) {
        // проверка ссылки строки: результат применяется, только если в поле всё ещё та же ссылка
        const check = row => {
            const inp = row.querySelector('input'),
                prev = row.querySelector('.vd-ll-prev');
            const u = this.links(inp.value)[0] || '';
            if (row._u === u && row._p) return row._p;
            row._u = u;
            row.dataset.src = '';
            row.classList.remove('bad', 'ok');
            prev.innerHTML = '';
            row._p = !u
                ? Promise.resolve()
                : this.toImages([u]).then(([img]) => {
                      if (row._u !== u) return;
                      row.dataset.src = img;
                      const im = document.createElement('img');
                      im.referrerPolicy = 'no-referrer';
                      im.onload = () => (row.classList.add('ok'), onChange());
                      im.onerror = () => (row.classList.add('bad'), onChange());
                      im.src = img;
                      im.title = 'Открыть крупно';
                      // клик — фото крупно; стрелками листаются все фото этого отчёта (видимые поля, по порядку)
                      im.onclick = e => {
                          e.preventDefault();
                          e.stopPropagation();
                          const scope = box.closest('.vd-rep') || box;
                          const rows = [...scope.querySelectorAll('.vd-ll-row')].filter(r => r.dataset.src && r.offsetParent && r.classList.contains('ok'));
                          const list = rows.map(r => r.dataset.src);
                          Lightbox.open(list.length ? list : [img], Math.max(0, rows.indexOf(row)));
                      };
                      prev.appendChild(im);
                  });
            return row._p;
        };
        // поле, куда сейчас грузится фото, не пустое: его нельзя убрать и занять другим файлом
        const empty = r => !r._up && !r.querySelector('input').value.trim();
        const tidy = () => {
            // последнее поле заполнено — добавить пустое; лишние пустые в конце убрать (заполненные не трогаем)
            if (!empty(box.lastElementChild) && box.childElementCount < max) add();
            while (box.childElementCount > 1 && empty(box.lastElementChild) && empty(box.children[box.childElementCount - 2])) box.lastElementChild.remove();
            onChange();
        };
        // файл → загрузка → ссылка в поле (как будто её вставили)
        const put = async (row, file) => {
            const inp = row.querySelector('input');
            row.classList.add('up');
            row.classList.remove('bad');
            inp.value = '';
            inp.placeholder = 'Загружаю фото…';
            inp.disabled = true;
            row._up = true;
            try {
                inp.value = await this.upload(file);
            } catch (e) {
                toast('Фото не загрузилось: ' + e.message, 'err');
            } finally {
                row._up = false;
                row.classList.remove('up');
                inp.disabled = false;
                inp.placeholder = row === box.firstElementChild ? 'Ссылка на фото' : 'Ещё ссылка на фото';
                inp.dispatchEvent(new Event('input'));
            }
        };
        // несколько файлов — по свободным полям, новые поля добавляются сами
        const putMany = async (row, files) => {
            const st = { skip: false };
            let k = 0;
            for (const [i, f0] of files.entries()) {
                // сначала выбор области (отмена — фото не грузим)
                const f = await Crop.ask(f0, i, files.length, st);
                if (!f) continue;
                let r = k++ ? [...box.children].find(empty) : row;
                if (!r && box.childElementCount < max) (add(), (r = box.lastElementChild));
                if (!r) return toast(`Сюда помещается не больше ${max} фото`, 'err');
                await put(r, f);
            }
        };
        const add = () => {
            const row = U.h(`<div class="vd-ll-row"><input class="inp" placeholder="${box.childElementCount ? 'Ещё ссылка на фото' : 'Ссылка на фото'}"><button type="button" class="icon-btn vd-ll-up" title="Загрузить фото с компьютера (можно и Ctrl+V скриншота или перетащить файл)">${icon('upload', 15)}</button><input type="file" accept="image/*" multiple hidden><span class="vd-ll-prev"></span></div>`);
            const run = U.debounce(() => check(row).then(onChange), 250);
            const inp = row.querySelector('input.inp'),
                fi = row.querySelector('input[type=file]');
            inp.oninput = () => {
                tidy();
                run();
            };
            // Ctrl+V скриншота (PrintScreen / «Ножницы») прямо в поле
            inp.addEventListener('paste', e => {
                const files = this.imgFiles(e.clipboardData);
                if (!files.length) return;
                e.preventDefault();
                putMany(row, files);
            });
            row.querySelector('.vd-ll-up').onclick = () => fi.click();
            fi.onchange = () => {
                const files = [...fi.files];
                fi.value = '';
                if (files.length) putMany(row, files);
            };
            row.addEventListener('dragover', e => {
                if (![...(e.dataTransfer.types || [])].includes('Files')) return;
                e.preventDefault();
                row.classList.add('drop');
            });
            row.addEventListener('dragleave', () => row.classList.remove('drop'));
            row.addEventListener('drop', e => {
                row.classList.remove('drop');
                const files = this.imgFiles(e.dataTransfer);
                if (!files.length) return;
                e.preventDefault();
                e.stopPropagation();
                putMany(empty(row) ? row : [...box.children].find(empty) || row, files);
            });
            box.appendChild(row);
        };
        add();
        return {
            // перед вставкой дожидаемся проверки всех ссылок (нажали «Отправить» сразу после вставки — ничего не теряется)
            values: async () => {
                // фото ещё грузятся — ждём ссылку
                while ([...box.children].some(r => r._up)) await new Promise(r => setTimeout(r, 200));
                const rows = [...box.children];
                await Promise.all(rows.map(check));
                return rows.map(r => r.dataset.src || (r._u && r._u) || '').filter(Boolean);
            },
            bad: () => [...box.children].filter(r => r.classList.contains('bad')).length,
            // что вписано в поля (для черновика) и вернуть вписанное
            raw: () => [...box.children].map(r => r.querySelector('input.inp').value.trim()).filter(Boolean),
            set: list => {
                (list || []).forEach(v => {
                    const r = [...box.children].find(empty);
                    if (!r) return;
                    const inp = r.querySelector('input.inp');
                    inp.value = v;
                    inp.dispatchEvent(new Event('input'));
                });
            },
            clear: () => {
                while (box.childElementCount > 1) box.lastElementChild.remove();
                const inp = box.querySelector('input.inp');
                inp.value = '';
                inp.dispatchEvent(new Event('input'));
            },
            // файлы бросили мимо поля — в первое свободное поле этого списка
            take: files => {
                const r = [...box.children].find(empty);
                if (r) putMany(r, files);
                else toast('Свободных полей для фото нет', 'err');
            },
            focus: () => box.querySelector('input').focus()
        };
    },
    // окно: вкладки «Норма» / «Доп. репорт», сверху — кто ты (с форума), ниже только ссылки на фото
    open(form, kind, bar) {
        kind = REPORT_KINDS[kind] ? kind : Store.get('reportTab', 'norm');
        const iso = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
        const c = this.cfg();
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm vd-rep" style="width:min(560px,100%)">
            <div class="m-head">
              <div class="seg vd-rep-tabs">${Object.entries(REPORT_KINDS)
                  .map(([k, r]) => `<button type="button" data-t="${k}">${r.name}</button>`)
                  .join('')}</div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              <div class="vd-rep-who"><span data-l="who"></span><button type="button" class="vd-rep-edit" data-a="edit">изменить</button></div>
              <div class="vd-norm-grid" data-l="manual" hidden>
                <label>Ник<input class="inp" data-m="nick" value="${U.esc(c.nick)}" placeholder="с форума"></label>
                <label>Уровень прав<select class="inp" data-m="level"><option value="">с форума</option>${Object.entries(ADMIN_LEVELS)
                    .map(([k, v]) => `<option value="${k}" ${k === c.level ? 'selected' : ''}>${k} — ${v}</option>`)
                    .join('')}</select></label>
                <label style="grid-column:1/-1">Должность<input class="inp" data-m="position" value="${U.esc(c.position)}" placeholder="с форума (плашки в профиле)"></label>
              </div>
              <div data-body="norm">
                <div class="vd-rep-l">Скриншот /astats</div><div class="vd-ll" data-ll="astats"></div>
                <div class="vd-rep-l" style="margin-top:10px">Доказательства проделанной работы <span class="muted">· можно пусто</span></div><div class="vd-ll" data-ll="proofs"></div>
              </div>
              <div data-body="dop">
                <div class="vd-rep-row"><div class="vd-rep-l">За какой день</div><input class="inp" type="date" data-k="day" value="${iso}" max="${iso}" style="width:170px"></div>
                <div class="vd-rep-l" style="margin-top:12px">Какая работа была проделана</div>
                <div class="vd-dop-tags">${DOP_WORK.map((n, i) => `<button type="button" class="btn" data-w="${i}">${n}</button>`).join('')}</div>
                <div class="vd-dop-sec" data-ws="mp" hidden><div class="vd-rep-l">МП — по фото на каждую <span class="muted" data-cnt="mp"></span></div><div class="vd-ll" data-ll="mp"></div></div>
                <div class="vd-dop-sec" data-ws="stat" hidden><div class="vd-rep-l"><span data-l="statname">Онлайн</span> — скриншот статистики</div><div class="vd-ll" data-ll="stat"></div></div>
              </div>
              <div class="muted" data-a="warn" style="font-size:12px;min-height:16px"></div>
              <div class="btns" style="margin-top:8px"><button class="btn" data-a="clr" title="Очистить все поля отчёта" hidden>${icon('trash', 14)}Очистить</button><span style="flex:1"></span>
                <button class="btn" data-a="ins">${icon('pen', 14)}Вставить</button>
                <button class="btn pri" data-a="send">${icon('check', 14)}Отправить</button>
              </div>
            </div></div></div>`)
        );
        const $ = s => scrim.querySelector(s);
        const close = () => scrim.remove();
        $('[data-a="x"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
        // кто ты: ник · должность · уровень (с форума или введённое)
        const paintMe = () => {
            if (!scrim.isConnected) return;
            const m = this.me();
            $('[data-l="who"]').innerHTML = [
                m.nick ? `<b>${U.esc(m.nick)}</b>` : '<b style="color:#e5484d">ник не найден</b>',
                m.position ? U.esc(m.position) : '<span style="color:#f5a524">должность не найдена</span>',
                m.level ? `${m.level} ур.` : ''
            ]
                .filter(Boolean)
                .join(' · ');
            if (!m.nick || !m.position) $('[data-l="manual"]').hidden = false;
        };
        paintMe();
        this.loadBanners().then(paintMe);
        $('[data-a="edit"]').onclick = () => ($('[data-l="manual"]').hidden = !$('[data-l="manual"]').hidden);
        scrim.querySelectorAll('[data-m]').forEach(el => {
            el.onchange = () => {
                Settings.patch(x => (x.reports[el.dataset.m] = el.value.trim()));
                paintMe();
            };
        });
        // списки ссылок
        const lists = {};
        // битые ссылки считаем только в видимых полях (открытая вкладка, выбранные виды работы)
        const warn = () => {
            const vis = Object.entries(lists).filter(([k]) => {
                const box = $(`[data-ll="${k}"]`);
                return box && !box.closest('[hidden]');
            });
            const n = vis.reduce((a, [, l]) => a + l.bad(), 0);
            $('[data-a="warn"]').textContent = n ? `Не открывается как картинка: ${n} — проверь ссылку` : '';
            const k = $('[data-ll="mp"]').querySelectorAll('.vd-ll-row[data-src]:not([data-src=""])').length;
            $('[data-cnt="mp"]').textContent = k ? `· МП: ${k}` : '';
        };
        // скриншот /astats — один; остальное — сколько угодно
        scrim.querySelectorAll('[data-ll]').forEach(box => (lists[box.dataset.ll] = this.linkList(box, warn, ['astats', 'stat'].includes(box.dataset.ll) ? 1 : 30)));
        // файл бросили мимо поля: браузер открыл бы картинку вместо форума (и черновик ответа пропал бы) — кладём в видимый список
        const files = e => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
        scrim.addEventListener('dragover', e => files(e) && e.preventDefault());
        scrim.addEventListener('drop', e => {
            if (!files(e)) return;
            e.preventDefault();
            const imgs = this.imgFiles(e.dataTransfer);
            if (!imgs.length) return toast('Это не картинка', 'err');
            const vis = [...scrim.querySelectorAll('[data-ll]')].filter(b => b.offsetParent && b.querySelector('.vd-ll-row'));
            const box = vis.find(b => [...b.children].some(r => !r._up && !r.querySelector('input').value.trim())) || vis[0];
            if (box) lists[box.dataset.ll].take(imgs);
        });
        // вкладки
        const show = k => {
            kind = k;
            Store.set('reportTab', k);
            scrim.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === k));
            scrim.querySelectorAll('[data-body]').forEach(b => (b.hidden = b.dataset.body !== k));
            if (k === 'norm') setTimeout(() => lists.astats.focus(), 30);
        };
        scrim.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => show(b.dataset.t)));
        show(kind);
        // вид работы: МП — своё поле со списком фото, онлайн/реакции — одно общее поле скриншота статистики
        const sel = () => [...scrim.querySelectorAll('[data-w].pri')].map(b => +b.dataset.w);
        scrim.querySelectorAll('[data-w]').forEach(b => {
            b.onclick = () => {
                const on = !b.classList.contains('pri');
                b.classList.toggle('pri', on);
                const s = sel();
                const stat = s.filter(i => i > 0).map(i => DOP_WORK[i]);
                $('[data-ws="mp"]').hidden = !s.includes(0);
                $('[data-ws="stat"]').hidden = !stat.length;
                $('[data-l="statname"]').textContent = stat.join(' и ');
                if (on) (+b.dataset.w === 0 ? lists.mp : lists.stat).focus();
            };
        });
        // ---- черновик: заполненное не пропадает при закрытии окна (до отправки или до нового дня) ----
        const today = iso;
        const LKEYS = ['astats', 'proofs', 'mp', 'stat'];
        const snap = () => ({
            d: today,
            tab: kind,
            day: ($('[data-k="day"]') || {}).value || '',
            works: sel(),
            lists: Object.fromEntries(LKEYS.map(k => [k, lists[k] ? lists[k].raw() : []]))
        });
        const filled = d => d && (LKEYS.some(k => (d.lists[k] || []).length) || (d.works || []).length);
        const saveDraft = () => {
            const d = snap();
            Store.set('reportDraft', filled(d) ? d : null);
            $('[data-a="clr"]').hidden = !filled(d);
        };
        const dr = Store.get('reportDraft', null);
        if (dr && dr.d === today && filled(dr)) {
            if (dr.day && $('[data-k="day"]')) $('[data-k="day"]').value = dr.day;
            (dr.works || []).forEach(i => {
                const b = $(`[data-w="${i}"]`);
                if (b && !b.classList.contains('pri')) b.click();
            });
            LKEYS.forEach(k => lists[k] && lists[k].set(dr.lists[k]));
            $('[data-a="clr"]').hidden = false;
        } else if (dr) Store.set('reportDraft', null);
        const saveSoon = U.debounce(saveDraft, 300);
        scrim.addEventListener('input', saveSoon);
        scrim.addEventListener('change', saveSoon);
        scrim.addEventListener('click', e => e.target.closest && e.target.closest('[data-w], [data-t]') && saveSoon());
        $('[data-a="clr"]').onclick = () => {
            LKEYS.forEach(k => lists[k] && lists[k].clear());
            scrim.querySelectorAll('[data-w].pri').forEach(b => b.click());
            Store.set('reportDraft', null);
            $('[data-a="clr"]').hidden = true;
            toast('Поля очищены', 'info');
        };
        const go = async send => {
            const m = this.me();
            if (!m.nick) {
                $('[data-l="manual"]').hidden = false;
                return $('[data-m="nick"]').focus();
            }
            const v = {};
            let bad = 0;
            if (kind === 'norm') {
                v.astats = await lists.astats.values();
                v.proofs = await lists.proofs.values();
                v.date = this.today();
                bad = lists.astats.bad() + lists.proofs.bad();
                if (!v.astats.length && !v.proofs.length) return toast('Вставь ссылку на скриншот', 'err');
            } else {
                v.date = this.ruDate(($('[data-k="day"]') || {}).value) || this.today();
                const on = sel();
                if (!on.length) return toast('Отметь, какая работа была проделана', 'err');
                const stat = on.filter(i => i > 0).map(i => DOP_WORK[i]);
                v.works = [];
                if (on.includes(0)) v.works.push({ name: 'МП', imgs: await lists.mp.values(), count: true });
                if (stat.length) v.works.push({ name: stat.join(', '), names: stat, imgs: await lists.stat.values() });
                const empty = v.works.find(w => !w.imgs.length);
                if (empty) return toast(`${empty.name}: вставь ссылку на фото`, 'err');
                bad = (on.includes(0) ? lists.mp.bad() : 0) + (stat.length ? lists.stat.bad() : 0);
            }
            if (send && bad && !confirm('Часть ссылок не открывается как картинка. Всё равно отправить?')) return;
            // отправили — черновик больше не нужен; вставили — оставляем, вдруг поправить
            if (send) Store.set('reportDraft', null);
            else saveDraft();
            close();
            this.fill(kind, form, v, send, bar);
        };
        $('[data-a="ins"]').onclick = () => go(false);
        $('[data-a="send"]').onclick = () => go(true);
    }
};

// связь с разработчиком
// обращения уходят на почту разработчика (BRAND.dev.mail), ответы приходят туда же
const FEEDBACK_KINDS = [
    { id: 'idea', label: 'Идея', icon: 'bulb', color: '#ffd166' },
    { id: 'bug', label: 'Ошибка', icon: 'x', color: '#e5484d' },
    { id: 'tpl', label: 'Шаблоны', icon: 'pen', color: '#2fbf71' },
    { id: 'theme', label: 'Тема или фон', icon: 'image', color: '#a970ff' },
    { id: 'other', label: 'Другое', icon: 'chat', color: '#3aa0ff' }
];

// почта разработчика: Google Apps Script (server/verdict-mail.gs), на форуме ничего не видно
const Mail = {
    url() {
        return BRAND.dev.mail || '';
    },
    // случайный id установки: по нему пользователь получает ответы на свои обращения
    uid() {
        let u = Store.get('fbUid', '');
        if (!/^[a-z0-9]{32}$/.test(u)) {
            const b = new Uint8Array(16);
            crypto.getRandomValues(b);
            u = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
            Store.set('fbUid', u);
        }
        return u;
    },
    // без cookies Google: при нескольких аккаунтах Google вместо ответа почты отдаёт свою страницу.
    // Переадресацию на script.googleusercontent.com проходим сами, если менеджер скриптов её не прошёл
    call(body, withCookies) {
        const req = o =>
            new Promise(res =>
                GM_xmlhttpRequest(
                    Object.assign({ anonymous: !withCookies, timeout: 30000 }, o, {
                        onload: r => res({ r }),
                        onerror: () => res({ err: 'Нет связи с почтой' }),
                        ontimeout: () => res({ err: 'Почта долго не отвечает' })
                    })
                )
            );
        const json = t => {
            try {
                return JSON.parse(t);
            } catch {
                return null;
            }
        };
        return (async () => {
            if (!this.url()) throw new Error('Почта разработчика не настроена');
            if (typeof GM_xmlhttpRequest !== 'function') throw new Error('Менеджер скриптов не даёт отправлять запросы');
            // сначала свой сервер; нет связи / не JSON / 5xx — идём прежним путём через Google
            if (!withCookies && BRAND.dev.srv && Date.now() - (this._srvDown || 0) > 60e3) {
                const s = await req({ method: 'POST', url: BRAND.dev.srv, anonymous: true, timeout: 12000, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: JSON.stringify(body) });
                const sj = s.err || s.r.status >= 500 ? null : json(s.r.responseText);
                if (sj && typeof sj === 'object') {
                    if (sj.error) throw new Error(sj.error);
                    return sj;
                }
                this._srvDown = Date.now();
            }
            const a = await req({
                method: 'POST',
                url: this.url(),
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                data: JSON.stringify(body)
            });
            if (a.err) throw new Error(a.err);
            let j = json(a.r.responseText);
            if (!j) {
                const hop = (String(a.r.responseText || '').match(/https:\/\/script\.googleusercontent\.com\/[^"'\s<>]+/) || [])[0];
                if (hop) {
                    const b = await req({ method: 'GET', url: hop.replace(/&amp;/g, '&') });
                    if (!b.err) j = json(b.r.responseText);
                }
            }
            // доступ к почте может быть «все с аккаунтом Google» — тогда без cookies не пустит
            if (!j && !withCookies) return this.call(body, true);
            if (!j) throw new Error('Почта не ответила');
            if (j.error) throw new Error(j.error);
            return j;
        })();
    }
};

// раз в день отметка «скрипт запущен»: id установки, версия, должность и браузер, без ника и текстов
const Stats = {
    ping() {
        if (!Settings.get().stats || !Mail.url()) return;
        const today = new Date().toISOString().slice(0, 10);
        // раз в день и сразу после обновления, чтобы в таблице была свежая версия
        if (Store.get('pingDay', '') === today && Store.get('pingV', '') === BRAND.version) return;
        Store.set('pingDay', today);
        Store.set('pingV', BRAND.version);
        const ua = navigator.userAgent;
        Mail.call({
            action: 'ping',
            uid: Mail.uid(),
            v: BRAND.version,
            role: Access.title() || 'не выбрана',
            br: ((ua.match(/(Edg|OPR|YaBrowser|Firefox|Chrome|Safari)\/\d+/) || ['?'])[0] || '?').replace('/', ' ')
        }).catch(() => Store.set('pingDay', ''));
    }
};

const Feedback = {
    configured() {
        return !!Mail.url();
    },
    diag() {
        const ua = navigator.userAgent;
        const browser = (ua.match(/(Edg|OPR|YaBrowser|Firefox|Chrome|Safari)\/[\d.]+/) || ['?'])[0];
        const mgr = typeof GM_info !== 'undefined' ? `${GM_info.scriptHandler || '?'} ${GM_info.version || ''}` : '?';
        return `VERDICT ${BRAND.version} (${BRAND.build}) · ${browser} · ${mgr} · ${innerWidth}×${innerHeight} · раздел: ${Page.crumbs().slice(-80) || '—'}`;
    },
    // шаблоны уходят данными: разработчик видит «было/стало» и забирает JSON для импорта
    templates(tpls) {
        return tpls.map(({ item, pack }) => {
            const d = Packs.defaultOf(pack, item);
            const edited = !!d && Packs.isEdited(pack, item);
            return {
                pack: { id: pack.id, name: pack.name, match: pack.match || '', kind: pack.kind || 'any' },
                item: {
                    title: item.title,
                    verdict: item.verdict,
                    text: item.text,
                    key: item.key || '',
                    tail: item.tail
                },
                before: edited ? d.text : null
            };
        });
    },
    async send(kind, title, text, opts = {}) {
        const tpls = opts.tpls && opts.tpls.length ? this.templates(opts.tpls) : null;
        const res = await Mail.call({
            action: 'send',
            uid: Mail.uid(),
            nick: Page.me(),
            kind,
            title: title.trim().slice(0, 100),
            text: text.trim(),
            tpls,
            diag: opts.diag ? this.diag() : ''
        });
        const hist = Store.get('fbHistory', []);
        hist.unshift({ id: res.id, at: Date.now(), kind, title: title.trim() });
        Store.set('fbHistory', hist.slice(0, 30));
        return res;
    },
    // ответы разработчика: раз в пару часов и при открытии вкладки «Связь»
    async check(force) {
        if (!this.configured() || !Store.get('fbHistory', []).length) return null;
        if (!force && Date.now() - Store.get('fbChecked', 0) < 2 * 3600e3) return null;
        Store.set('fbChecked', Date.now());
        const res = await Mail.call({ action: 'mine', uid: Mail.uid() });
        Store.set('fbMail', res.items || []);
        return res.items || [];
    },
    unseen() {
        const seen = new Set(Store.get('fbSeen', []));
        return Store.get('fbMail', []).flatMap(m =>
            (m.replies || []).filter(r => !seen.has(r.id)).map(r => ({ m, r }))
        );
    },
    markSeen() {
        const ids = Store.get('fbMail', []).flatMap(m => (m.replies || []).map(r => r.id));
        Store.set('fbSeen', ids.slice(-300));
    },
    async notify() {
        try {
            await this.check(false);
        } catch {
            return;
        }
        this.alert();
    },
    // всплывашка о новом ответе — один раз на ответ
    alert() {
        const fresh = this.unseen().filter(x => !(this._alerted || (this._alerted = new Set())).has(x.r.id));
        if (!fresh.length) return;
        fresh.forEach(x => this._alerted.add(x.r.id));
        toast(`Разработчик ответил: «${fresh[0].m.title}»`, 'info', {
            label: 'Открыть',
            run: () => SettingsUI.open('contact')
        });
    }
};

Object.assign(SettingsUI, {
    // обновление скрипта: последняя рассылка разработчика и кнопка «Обновить»
    updCard(pane) {
        const box = U.h(`<div class="card upd-card" style="padding:14px;margin-bottom:18px"></div>`);
        pane.appendChild(box);
        const draw = () => {
            const v = Updater.available();
            const n = Store.get('newsLast', null);
            const note =
                n && v && n.v === v && n.note ? `<div class="muted" style="margin-top:4px">${U.esc(n.note)}</div>` : '';
            box.classList.toggle('on', !!v);
            box.innerHTML = v
                ? `<div class="btns" style="align-items:center"><span class="vic" style="--c:var(--acc)">${icon('download', 14)}</span><div style="flex:1;min-width:160px"><b>Вышла новая версия ${U.esc(v)}</b><div class="muted" style="font-size:12px">У тебя ${U.esc(BRAND.version)}</div>${note}</div><button class="btn pri" data-a="upd">${icon('download', 14)}Обновить</button></div>`
                : `<div class="btns" style="align-items:center"><span class="vic" style="--c:#2fbf71">${icon('check', 14)}</span><div style="flex:1"><b>У тебя последняя версия ${U.esc(BRAND.version)}</b>${n && n.note && n.v === BRAND.version ? `<div class="muted" style="font-size:12px;margin-top:2px">Что нового: ${U.esc(n.note)}</div>` : ''}</div><button class="btn ghost" data-a="chk">Проверить</button></div>`;
            const u = box.querySelector('[data-a="upd"]');
            if (u) u.onclick = () => Updater.install();
            const c = box.querySelector('[data-a="chk"]');
            if (c)
                c.onclick = async () => {
                    c.disabled = true;
                    c.textContent = 'Проверяю…';
                    await Promise.all([Updater.news(true), Updater.check(true)]);
                    draw();
                    const err = Store.get('newsErr', '');
                    if (err)
                        toast(
                            err.includes('Неизвестное')
                                ? 'Почта разработчика ещё не обновлена, рассылка не работает'
                                : 'Почта не ответила: ' + err,
                            'err'
                        );
                    else if (!Updater.available()) toast('Обновлений нет');
                };
        };
        draw();
        // при открытии вкладки спрашиваем сразу, не дожидаясь плановой проверки
        Promise.all([Updater.news(true), Updater.check(false)]).then(() => box.isConnected && draw());
    },
    tab_contact(pane) {
        const dev = BRAND.dev;
        pane.appendChild(
            U.h(`<div class="hero"><span class="big">${icon('chat', 22)}</span><div><b>Написать разработчику</b>
            <p>Идея, ошибка, свой шаблон или фон. Сообщение уходит разработчику напрямую, на форуме его никто не увидит. Ответ появится здесь.</p></div></div>`)
        );
        this.updCard(pane);
        if (!this.fb) this.fb = { kind: 'idea', title: '', text: '', diag: true, tpl: '' };
        const fb = this.fb;

        if (!Feedback.configured()) {
            pane.appendChild(
                U.h(`<div class="card" style="padding:14px;margin-bottom:18px"><span class="badge-warn">${icon('shield', 12)}Почта разработчика ещё не настроена</span>
                <div class="muted" style="margin-top:8px;font-size:12px">Отправка заработает, когда в коде будет адрес почты <span class="tag">BRAND.dev.mail</span>. ${dev.telegram || dev.vk ? 'Пока можно написать по ссылкам ниже.' : ''}</div></div>`)
            );
        }

        const form = this.sec(pane, 'Обращение');
        const kinds = U.h(`<div class="chips" style="margin-bottom:12px"></div>`);
        FEEDBACK_KINDS.forEach(k => {
            const b = U.h(
                `<button class="pill ${fb.kind === k.id ? 'on' : ''}" style="--c:${k.color}"><span class="vic sm" style="--c:${k.color}">${icon(k.icon, 11)}</span>${k.label}</button>`
            );
            b.onclick = () => {
                fb.kind = k.id;
                this.draw();
            };
            kinds.appendChild(b);
        });
        form.appendChild(kinds);
        const ttl = U.h(
            `<label class="field"><span>Коротко о чём</span><input class="inp" maxlength="70" placeholder="${fb.kind === 'bug' ? 'Например: не меняется статус в жалобах на лидеров' : 'Например: добавить ответы для раздела «Обжалования ЧС»'}"></label>`
        );
        const inp = ttl.querySelector('input');
        inp.value = fb.title;
        inp.oninput = () => {
            fb.title = inp.value;
            check();
        };
        form.appendChild(ttl);
        const body = U.h(
            `<label class="field"><span>${fb.kind === 'bug' ? 'Что делал, что ожидал, что произошло' : 'Подробности'}</span><textarea class="inp" maxlength="3000"></textarea></label>`
        );
        const ta = body.querySelector('textarea');
        ta.value = fb.text;
        ta.oninput = () => {
            fb.text = ta.value;
            check();
        };
        form.appendChild(body);

        if (fb.kind === 'tpl') {
            const opts = { '': '— не прикладывать —' };
            Packs.all().forEach(p =>
                p.items.forEach(i => {
                    opts[i.id] = `${p.name} › ${i.title}`;
                })
            );
            const sel = this.select(opts, fb.tpl, v => {
                fb.tpl = v;
            });
            sel.style.width = '100%';
            const f = U.h(`<label class="field"><span>Приложить свой шаблон</span></label>`);
            f.appendChild(sel);
            form.appendChild(f);
        }
        const dg = U.h(`<div class="card" style="margin-bottom:14px"></div>`);
        dg.appendChild(
            this.row(
                'Приложить техданные',
                U.esc(Feedback.diag()),
                this.sw(fb.diag, v => {
                    fb.diag = v;
                })
            )
        );
        form.appendChild(dg);

        const btns = U.h(`<div class="btns"></div>`);
        const send = U.h(`<button class="btn pri">${icon('send', 14)}Отправить разработчику</button>`);
        const check = () => {
            send.disabled = !Feedback.configured() || fb.title.trim().length < 3 || fb.text.trim().length < 5;
        };
        check();
        send.onclick = async () => {
            send.disabled = true;
            try {
                const found = fb.tpl ? Packs.item(fb.tpl) : null;
                await Feedback.send(fb.kind, fb.title, fb.text, { diag: fb.diag, tpls: found ? [found] : [] });
                this.fb = null;
                toast('Отправлено, ответ появится во вкладке «Связь»');
                this.draw();
            } catch (e) {
                toast('Не отправилось: ' + e.message, 'err');
                check();
            }
        };
        btns.appendChild(send);
        if (dev.telegram) {
            const a = U.h(
                `<a class="btn" target="_blank" rel="noopener" href="https://t.me/${encodeURIComponent(dev.telegram.replace(/^@/, ''))}">${icon('send', 14)}Telegram</a>`
            );
            a.style.textDecoration = 'none';
            btns.appendChild(a);
        }
        if (dev.vk) {
            const a = U.h(
                `<a class="btn" target="_blank" rel="noopener" href="${/^https:\/\//.test(dev.vk) ? U.esc(dev.vk) : 'https://vk.com/' + encodeURIComponent(dev.vk)}">${icon('users', 14)}ВКонтакте</a>`
            );
            a.style.textDecoration = 'none';
            btns.appendChild(a);
        }
        form.appendChild(btns);

        const hist = Store.get('fbHistory', []);
        if (hist.length) {
            const h = this.card(pane, 'Мои обращения');
            const mail = new Map(Store.get('fbMail', []).map(m => [m.id, m]));
            const seen = new Set(Store.get('fbSeen', []));
            const STATE = { new: 'отправлено', work: 'в работе', done: 'готово' };
            hist.forEach(x => {
                const k = FEEDBACK_KINDS.find(z => z.id === x.kind) || FEEDBACK_KINDS[0];
                const m = mail.get(x.id);
                const replies = (m && m.replies) || [];
                h.appendChild(
                    U.h(
                        `<div class="hist"><span class="vic sm" style="--c:${k.color}">${icon(k.icon, 11)}</span><span style="flex:1;min-width:0">${U.esc(x.title)}<small class="muted" style="display:block">${new Date(x.at).toLocaleString('ru-RU')}</small></span>${m ? `<span class="tag">${STATE[m.state] || 'отправлено'}</span>` : ''}</div>`
                    )
                );
                replies.forEach(r =>
                    h.appendChild(
                        U.h(
                            `<div class="reply ${seen.has(r.id) ? '' : 'fresh'}"><b>Ответ разработчика</b> <small class="muted">${new Date(r.at).toLocaleString('ru-RU')}</small><div>${U.esc(r.text).replace(/\n/g, '<br>')}</div></div>`
                        )
                    )
                );
            });
            Feedback.markSeen();
            // подтягиваем свежие ответы и перерисовываем, если что-то изменилось
            if (!this._mailFetched) {
                this._mailFetched = true;
                const before = JSON.stringify(Store.get('fbMail', []));
                Feedback.check(true)
                    .then(items => {
                        if (items && JSON.stringify(items) !== before && this.tab === 'contact') this.draw();
                    })
                    .catch(() => {})
                    .finally(() => setTimeout(() => (this._mailFetched = false), 30000));
            }
        }
    }
});

// отправка своих шаблонов разработчику
const ShareTemplates = {
    open() {
        const rows = [];
        Packs.all().forEach(pack =>
            pack.items.forEach(item =>
                rows.push({ pack, item, mine: Packs.isMine(pack, item), edited: Packs.isEdited(pack, item) })
            )
        );
        const mineCount = rows.filter(r => r.mine).length;
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('send', 16)}</span>
              <div><div class="m-title">Отправить свои ответы</div><div class="m-sub">Свои ответы и правки стандартных уйдут разработчику. Лучшие формулировки попадут в стандартный набор у всех</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">
              ${Feedback.configured() ? '' : `<div class="badge-warn" style="margin-bottom:12px">${icon('shield', 12)}Почта разработчика не настроена, отправка недоступна</div>`}
              <div class="chips" style="margin-bottom:12px"><button class="pill on" data-f="mine">Мои и правки (${mineCount})</button><button class="pill" data-f="all">Все (${rows.length})</button></div>
              <div class="card tpl-pick" style="max-height:44vh;overflow:auto"></div>
              <label class="field" style="margin-top:14px"><span>Комментарий (зачем нужны, для какого раздела)</span><textarea class="inp" style="min-height:80px"></textarea></label>
              <div class="btns" style="justify-content:flex-end"><span class="muted" data-a="cnt" style="margin-right:auto;align-self:center"></span><button class="btn ghost" data-a="x">Отмена</button><button class="btn pri" data-a="send">${icon('send', 14)}Отправить</button></div>
            </div></div></div>`)
        );
        const box = scrim.querySelector('.tpl-pick'),
            sel = new Set(rows.filter(r => r.mine).map(r => r.item.id));
        let filter = 'mine';
        const count = () => {
            scrim.querySelector('[data-a="cnt"]').textContent = `Выбрано: ${sel.size}`;
            scrim.querySelector('[data-a="send"]').disabled = !sel.size || !Feedback.configured();
        };
        const draw = () => {
            box.innerHTML = '';
            const list = rows.filter(r => filter === 'all' || r.mine);
            if (!list.length)
                box.appendChild(
                    U.h(
                        `<div class="muted" style="padding:14px 0">Своих шаблонов пока нет. Создать можно во вкладке «Ответы».</div>`
                    )
                );
            list.forEach(r => {
                const cb = U.h(
                    `<input type="checkbox" ${sel.has(r.item.id) ? 'checked' : ''} style="accent-color:var(--acc);width:16px;height:16px">`
                );
                cb.onchange = () => {
                    cb.checked ? sel.add(r.item.id) : sel.delete(r.item.id);
                    count();
                };
                box.appendChild(
                    SettingsUI.row(
                        `${vicon(r.item.verdict, true).replace('class="vic sm"', 'class="vic sm" style="display:inline-grid;vertical-align:-4px;margin-right:6px"')}${U.esc(r.item.title)}`,
                        `${U.esc(r.pack.name)}${r.edited ? ' · правка стандартного' : r.mine ? ' · свой' : ''}`,
                        cb
                    )
                );
            });
            count();
        };
        scrim.querySelectorAll('[data-f]').forEach(
            b =>
                (b.onclick = () => {
                    filter = b.dataset.f;
                    scrim.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b));
                    draw();
                })
        );
        scrim.querySelectorAll('[data-a="x"]').forEach(b => (b.onclick = () => scrim.remove()));
        scrim.querySelector('[data-a="send"]').onclick = async e => {
            const btn = e.currentTarget;
            btn.disabled = true;
            const tpls = rows.filter(r => sel.has(r.item.id)).map(({ item, pack }) => ({ item, pack }));
            const note = scrim.querySelector('textarea').value.trim() || 'Так, по-моему, звучит лучше.';
            try {
                const edits = tpls.filter(t => Packs.isEdited(t.pack, t.item)).length;
                await Feedback.send(
                    'tpl',
                    edits ? `Правки ответов (${tpls.length})` : `Новые ответы (${tpls.length})`,
                    note,
                    { tpls, diag: false }
                );
                scrim.remove();
                toast('Шаблоны отправлены разработчику');
            } catch (err) {
                toast('Не отправилось: ' + err.message, 'err');
                btn.disabled = false;
            }
        };
        draw();
    }
};

// новая версия: раз в 2 часа читаем начало опубликованного verdict.user.js (только шапку)
const Updater = {
    ready() {
        return /^https:\/\//.test(BRAND.update || '');
    },
    newer(a, b) {
        const pa = String(a).split('.').map(Number),
            pb = String(b).split('.').map(Number);
        for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
        return false;
    },
    check(force) {
        if (!this.ready() || typeof GM_xmlhttpRequest !== 'function') return Promise.resolve(null);
        if (!force && Date.now() - Store.get('updChecked', 0) < 2 * 3600e3)
            return Promise.resolve(Store.get('updLatest', null));
        Store.set('updChecked', Date.now());
        // версия — из маленького verdict.meta.js (~1 КБ); сам скрипт (~0,8 МБ) качался целиком: GitHub не всегда
        // соблюдает Range, особенно с меткой против кэша — отсюда долгая проверка
        const get = (file, extra) =>
            new Promise(res =>
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: `${BRAND.update}/${file}?t=${Date.now()}`,
                    timeout: 10000,
                    ...extra,
                    onload: r => {
                        const m = (r.status === 200 || r.status === 206) && /@version\s+([\d.]+)/.exec(String(r.responseText || '').slice(0, 4000));
                        res(m ? m[1] : null);
                    },
                    onerror: () => res(null),
                    ontimeout: () => res(null)
                })
            );
        return (async () => {
            const v = (await fastVersion(`${BRAND.update}/verdict.meta.js`)).v || (await get('verdict.user.js', { headers: { Range: 'bytes=0-1499' } }));
            // не опускаем версию ниже разосланной: raw GitHub может отставать на несколько минут
            if (v && !this.newer(Store.get('updLatest', '0.0.0'), v)) Store.set('updLatest', v);
            return v;
        })();
    },
    available() {
        const v = Store.get('updLatest', null);
        return v && this.newer(v, BRAND.version) ? v : null;
    },
    // Tampermonkey сам открывает страницу установки для ссылки на .user.js
    install() {
        if (this._toast) this._toast.remove();
        this._toast = null;
        window.open(`${BRAND.update}/verdict.user.js?t=${Date.now()}`, '_blank', 'noopener');
        toast('В открывшейся вкладке нажми «Обновить» — форум перезагрузится сам', 'info');
        // вернулся на вкладку форума после установки — перезагрузить, чтобы заработала новая версия
        Store.set('updAwait', Date.now());
        const back = () => {
            if (document.hidden) return;
            const at = Store.get('updAwait', 0);
            if (at && Date.now() - at > 2500 && Date.now() - at < 30 * 60e3) {
                document.removeEventListener('visibilitychange', back);
                removeEventListener('focus', back);
                location.reload();
            }
        };
        document.addEventListener('visibilitychange', back);
        addEventListener('focus', back);
    },
    // уведомление, разосланное разработчиком вручную: спрашиваем почту не чаще раза в 5 минут
    async news(force) {
        if (!Mail.url() || (!force && Date.now() - Store.get('newsChecked', 0) < 5 * 60e3)) return null;
        Store.set('newsChecked', Date.now());
        try {
            // свой код — чтобы почта сказала, есть ли свежий ответ разработчика
            const r = await Mail.call({ action: 'news', uid: Mail.uid() }).catch(e => {
                Store.set('newsErr', e.message);
                throw e;
            });
            Store.set('newsErr', '');
            // разработчик ответил после последней проверки — забираем ответ сразу, а не через пару часов
            if (r && r.rp && r.rp > Store.get('fbChecked', 0))
                Feedback.check(true)
                    .then(() => Feedback.alert())
                    .catch(() => {});
            const n = r && r.news;
            // последняя рассылка видна во вкладке «Связь»
            if (n && /^\d+\.\d+\.\d+$/.test(n.v)) Store.set('newsLast', n);
            if (!n || !/^\d+\.\d+\.\d+$/.test(n.v) || !this.newer(n.v, BRAND.version)) return null;
            if (!Store.get('updLatest', null) || this.newer(n.v, Store.get('updLatest', '0.0.0')))
                Store.set('updLatest', n.v);
            // новая рассылка сбрасывает «Позже»
            if (Store.get('newsSeen', 0) !== n.at) {
                Store.set('newsSeen', n.at);
                Store.set('updSnooze', null);
            }
            return n;
        } catch {
            return null;
        }
    },
    async notify() {
        const n = await this.news();
        await this.check(false);
        const v = this.available();
        const snooze = Store.get('updSnooze', null);
        if (!v || this._shown === v || (snooze && snooze.v === v && Date.now() - snooze.at < 2 * 3600e3)) return;
        this._shown = v;
        const note = n && n.v === v && n.note ? ': ' + n.note : '';
        this._toast = toast(`Вышла новая версия VERDICT ${v}${note}`, 'info', {
            label: 'Обновить',
            sticky: true,
            run: () => this.install(),
            later: () => {
                this._shown = null;
                Store.set('updSnooze', { v, at: Date.now() });
            }
        });
    },
    // страница форума бывает открыта часами: проверяем и без перезагрузки
    // рассылка доходит за ~5 минут: проверяем по таймеру и когда возвращаешься на вкладку форума
    watch() {
        this.notify();
        setInterval(() => document.hidden || this.notify(), 5 * 60e3);
        document.addEventListener('visibilitychange', () => document.hidden || this.notify());
    }
};

// перенос настроек в другой браузер: всё хранилище VERDICT в один зашифрованный файл .verdict.
// Открывается только VERDICT (AES-GCM, ключ внутри скрипта); подменённый или чужой файл не примется
const Backup = {
    MAGIC: 'VERDICT-BACKUP-1:',
    // служебное, что новый браузер должен завести сам: проверки обновлений, отметки, замер скорости, кэши
    SKIP: /^vd\.(upd[A-Z]|ping|news|perfAuto|ph:|wallData|seenVersion|fbChecked|newsErr)/,
    async key() {
        const raw = new TextEncoder().encode('verdict:backup:' + BRAND.author + ':b7f3c91e5a');
        const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey(
            { name: 'PBKDF2', salt: new TextEncoder().encode('VERDICT/backup/v1'), iterations: 120000, hash: 'SHA-256' },
            base,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
    },
    keys() {
        if (typeof GM_listValues === 'function') {
            try {
                return GM_listValues().filter(k => /^vd\./.test(k) && !this.SKIP.test(k));
            } catch {
                /* менеджер без списка ключей */
            }
        }
        // запасной путь: известные ключи настроек и данных
        return ['settings', 'packs', 'logo', 'photos', 'ytWalls', 'photoNotes', 'myBanners2', 'mystats', 'usage', 'fbUid', 'fbHistory', 'fbMail', 'fbSeen', 'reportDraft', 'reportTab', 'packsSeen', 'itemsSeen', 'forceThreads', 'tailsStrict', 'tailsBiz', 'ownTailsStrict', 'defaultTexts', 'defaultTails', 'logsEd', 'server']
            .map(k => 'vd.' + k)
            .filter(k => this.raw(k) != null);
    },
    raw(k) {
        try {
            if (typeof GM_getValue === 'function') return GM_getValue(k);
        } catch {
            /* ignore */
        }
        return localStorage.getItem(k);
    },
    put(k, v) {
        try {
            if (typeof GM_setValue === 'function') return GM_setValue(k, v);
        } catch {
            /* ignore */
        }
        localStorage.setItem(k, v);
    },
    b64(buf) {
        let s = '';
        const u = new Uint8Array(buf);
        for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
        return btoa(s);
    },
    unb64(s) {
        const b = atob(s);
        const u = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        return u;
    },
    async export() {
        const data = {};
        this.keys().forEach(k => {
            const v = this.raw(k);
            if (v != null) data[k] = v;
        });
        const body = new TextEncoder().encode(JSON.stringify({ app: 'verdict', v: 1, ver: BRAND.version, at: Date.now(), data }));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.key(), body);
        const all = new Uint8Array(12 + ct.byteLength);
        all.set(iv);
        all.set(new Uint8Array(ct), 12);
        const d = new Date();
        const name = `verdict-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.verdict`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([this.MAGIC + this.b64(all)], { type: 'application/octet-stream' }));
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        return Object.keys(data).length;
    },
    async read(text) {
        text = String(text || '').trim();
        if (!text.startsWith(this.MAGIC)) throw new Error('Это не файл настроек VERDICT');
        let plain;
        try {
            const all = this.unb64(text.slice(this.MAGIC.length));
            plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await this.key(), all.slice(12));
        } catch {
            throw new Error('Файл повреждён или изменён');
        }
        const j = JSON.parse(new TextDecoder().decode(plain));
        if (!j || j.app !== 'verdict' || !j.data) throw new Error('Это не файл настроек VERDICT');
        return j;
    },
    import() {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.verdict';
        inp.onchange = async () => {
            const f = inp.files[0];
            if (!f) return;
            try {
                const j = await this.read(await f.text());
                const n = Object.keys(j.data).length;
                const when = new Date(j.at).toLocaleString('ru-RU');
                if (!confirm(`Загрузить настройки VERDICT ${j.ver} от ${when}?\nТекущие настройки этого браузера заменятся (${n} записей), страница перезагрузится.`)) return;
                Object.entries(j.data).forEach(([k, v]) => /^vd\./.test(k) && v != null && this.put(k, v));
                toast('Настройки перенесены — перезагружаю страницу');
                setTimeout(() => location.reload(), 700);
            } catch (e) {
                toast(e.message, 'err');
            }
        };
        inp.click();
    }
};

// личная статистика: сколько ответов дал, по дням, вердиктам и разделам; хранится только у себя
const MyStats = {
    day(d = new Date()) {
        const p = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    },
    data() {
        const d = Store.get('mystats', null);
        return d && typeof d === 'object' && d.days ? d : { days: {} };
    },
    // один отправленный ответ
    add(item, ctx = {}) {
        if (!item || !item.verdict) return;
        const found = item.id && Packs.item(item.id);
        // раздел темы важнее пака ответа: ответ из «Общих» в жалобах считается как жалоба
        const sec = ctx.section || (found && found.pack.name) || 'Другое';
        const d = this.data();
        const k = this.day();
        const t = d.days[k] || (d.days[k] = { n: 0, v: {}, s: {} });
        t.n++;
        t.v[item.verdict] = (t.v[item.verdict] || 0) + 1;
        t.s[sec] = (t.s[sec] || 0) + 1;
        // держим полгода
        const keys = Object.keys(d.days).sort();
        while (keys.length > 190) delete d.days[keys.shift()];
        Store.set('mystats', d);
    },
    // сумма за последние n дней (0 — за всё время)
    sum(n) {
        const days = this.data().days;
        const from = n ? this.day(new Date(Date.now() - (n - 1) * 86400e3)) : '';
        const out = { n: 0, v: {}, s: {}, active: 0 };
        Object.entries(days).forEach(([k, t]) => {
            if (k < from) return;
            out.n += t.n;
            if (t.n) out.active++;
            Object.entries(t.v || {}).forEach(([x, c]) => (out.v[x] = (out.v[x] || 0) + c));
            Object.entries(t.s || {}).forEach(([x, c]) => (out.s[x] = (out.s[x] || 0) + c));
        });
        return out;
    },
    series(n) {
        const days = this.data().days;
        return Array.from({ length: n }, (_, i) => {
            const d = new Date(Date.now() - (n - 1 - i) * 86400e3);
            return { d, n: (days[this.day(d)] || {}).n || 0 };
        });
    },
    // текст для отчёта куратору
    report(n) {
        const s = this.sum(n);
        const v = VERDICT_ORDER.filter(x => s.v[x]).map(x => `${VERDICTS[x].label}: ${s.v[x]}`);
        const sec = Object.entries(s.s)
            .sort((a, b) => b[1] - a[1])
            .map(([k, c]) => `${k}: ${c}`);
        const who = Page.me() || '';
        return [
            `Отчёт ${who ? who + ' ' : ''}за ${n === 0 ? 'всё время' : n === 1 ? 'сегодня' : n + ' дн.'} (${new Date().toLocaleDateString('ru-RU')})`,
            `Всего ответов: ${s.n}`,
            v.length ? 'По вердиктам: ' + v.join(', ') : '',
            sec.length ? 'По разделам: ' + sec.join(', ') : ''
        ]
            .filter(Boolean)
            .join('\n');
    }
};

Object.assign(SettingsUI, {
    tab_mystats(pane) {
        const box = U.h(`<div class="ms"></div>`);
        pane.appendChild(box);
        const today = MyStats.sum(1),
            week = MyStats.sum(7),
            month = MyStats.sum(30),
            all = MyStats.sum(0);
        const kpi = (t, s, extra = '') =>
            `<div class="ms-kpi"><span>${t}</span><b>${s.n}</b><small>${extra}</small></div>`;
        box.innerHTML = `<div class="ms-kpis">
            ${kpi('Сегодня', today)}
            ${kpi('7 дней', week, week.active ? `~${Math.round(week.n / week.active)} в рабочий день` : '')}
            ${kpi('30 дней', month, `${month.active} дн. с ответами`)}
            ${kpi('Всего', all)}
          </div>`;
        // столбики за 30 дней
        const ser = MyStats.series(30);
        const max = Math.max(1, ...ser.map(x => x.n));
        const chart = this.sec(pane, 'Ответы по дням');
        // пока ответов нет — вместо ряда пустых чёрточек подсказка
        if (!ser.some(x => x.n)) {
            chart.appendChild(
                U.h(
                    `<div class="card ms-chart ms-empty">${icon('bolt', 18)}<span>Ответов пока нет — график появится после первого ответа через панель VERDICT</span></div>`
                )
            );
        } else
            chart.appendChild(
                U.h(
                    `<div class="card ms-chart">${ser
                        .map(
                            x =>
                                `<div class="ms-col" title="${x.d.toLocaleDateString('ru-RU')}: ${x.n}"><i style="height:${Math.round((x.n / max) * 100)}%"></i><span>${x.d.getDate()}</span></div>`
                        )
                        .join('')}</div>`
                )
            );
        // вердикты и разделы за выбранный период
        let period = this._msPeriod ?? 7;
        const det = this.sec(pane, 'Разбивка');
        const seg = U.h(
            `<div class="seg" style="margin-bottom:12px">${[
                [1, 'Сегодня'],
                [7, '7 дней'],
                [30, '30 дней'],
                [0, 'Всё время']
            ]
                .map(([n, t]) => `<button data-p="${n}" class="${n === period ? 'on' : ''}">${t}</button>`)
                .join('')}</div>`
        );
        det.appendChild(seg);
        const body = U.h(`<div class="split"></div>`);
        det.appendChild(body);
        const bars = (rows, color) => {
            const m = Math.max(1, ...rows.map(r => r[1]));
            return rows.length
                ? rows
                      .map(
                          ([name, c, col]) =>
                              `<div class="ms-bar"><span>${U.esc(name)}</span><div><i style="width:${Math.round((c / m) * 100)}%;background:${col || color}"></i></div><b>${c}</b></div>`
                      )
                      .join('')
                : '<div class="muted" style="padding:8px 0">Пока пусто</div>';
        };
        const draw = () => {
            const s = MyStats.sum(period);
            const vr = VERDICT_ORDER.filter(x => s.v[x]).map(x => [VERDICTS[x].label, s.v[x], VERDICTS[x].color]);
            const sr = Object.entries(s.s).sort((a, b) => b[1] - a[1]);
            body.innerHTML = `<div class="card ms-list"><div class="ms-h">Вердикты</div>${bars(vr)}</div>
                <div class="card ms-list"><div class="ms-h">Разделы</div>${bars(sr, 'var(--acc)')}</div>`;
        };
        seg.querySelectorAll('[data-p]').forEach(
            b =>
                (b.onclick = () => {
                    period = this._msPeriod = +b.dataset.p;
                    seg.querySelectorAll('[data-p]').forEach(x => x.classList.toggle('on', x === b));
                    draw();
                })
        );
        draw();
        const act = U.h(`<div class="btns" style="margin-top:14px"></div>`);
        const copy = U.h(`<button class="btn pri">${icon('download', 14)}Скопировать отчёт</button>`);
        copy.onclick = async () => {
            const text = MyStats.report(period);
            try {
                await navigator.clipboard.writeText(text);
                toast('Отчёт скопирован');
            } catch {
                prompt('Скопируй отчёт', text);
            }
        };
        const reset = U.h(`<button class="btn ghost">${icon('trash', 14)}Сбросить</button>`);
        reset.onclick = () => {
            if (!confirm('Удалить всю свою статистику ответов?')) return;
            Store.set('mystats', null);
            this.draw();
        };
        act.append(copy, reset);
        det.appendChild(act);
        det.appendChild(
            U.h(
                `<div class="muted" style="margin-top:10px;font-size:11.5px">Считаются ответы, отправленные через панель VERDICT. Статистика хранится только в твоём браузере и никуда не отправляется.</div>`
            )
        );
    }
});

// ники вида Имя_Фамилия в постах и заголовке темы: подсветка и копирование по клику
const Nicks = {
    // латиница, одно подчёркивание; слева и справа не буквы, не цифры и не части ссылок
    re: /(^|[^A-Za-z0-9_./@#=&?-])([A-Za-z][A-Za-z0-9]{1,23}_[A-Za-z][A-Za-z0-9]{1,23})(?![A-Za-z0-9_@]|\.[A-Za-z0-9])/g,
    skip: 'a, code, pre, textarea, input, script, style, [contenteditable], .fr-box, .vd-nick, .bbCodeCode, .bbCodeSpoiler-button, .bbCodeInlineSpoiler, .message-signature',
    roots() {
        return document.querySelectorAll('.message-body .bbWrapper, .message-content .bbWrapper, .p-title-value');
    },
    scan() {
        if (!Settings.get().nickCopy) return;
        this.roots().forEach(root => {
            if (root.dataset.vdNicks) return;
            root.dataset.vdNicks = '1';
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
                acceptNode: n =>
                    n.nodeValue.includes('_') && !(n.parentElement && n.parentElement.closest(this.skip))
                        ? NodeFilter.FILTER_ACCEPT
                        : NodeFilter.FILTER_REJECT
            });
            const nodes = [];
            while (walker.nextNode()) nodes.push(walker.currentNode);
            nodes.forEach(n => this.wrap(n));
        });
    },
    wrap(node) {
        const text = node.nodeValue;
        this.re.lastIndex = 0;
        let m,
            last = 0,
            frag = null;
        while ((m = this.re.exec(text))) {
            frag = frag || document.createDocumentFragment();
            const start = m.index + m[1].length;
            if (start > last) frag.appendChild(document.createTextNode(text.slice(last, start)));
            const s = document.createElement('span');
            s.className = 'vd-nick';
            s.textContent = m[2];
            s.title = 'Нажми, чтобы скопировать ник';
            frag.appendChild(s);
            last = start + m[2].length;
        }
        if (!frag) return;
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        node.replaceWith(frag);
    },
    async copy(el) {
        const nick = el.textContent;
        try {
            await navigator.clipboard.writeText(nick);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = nick;
            ta.style.cssText = 'position:fixed;opacity:0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        el.classList.add('done');
        setTimeout(() => el.classList.remove('done'), 900);
        toast(`Ник скопирован: ${nick}`);
    },
    // выключили в настройках — вернуть обычный текст
    clear() {
        document.querySelectorAll('.vd-nick').forEach(s => s.replaceWith(document.createTextNode(s.textContent)));
        this.roots().forEach(r => {
            delete r.dataset.vdNicks;
            r.normalize();
        });
    },
    start() {
        // перехват на этапе захвата: обработчики форума (спойлеры, ссылки) клик не получают
        document.addEventListener(
            'click',
            e => {
                const n = e.target.closest && e.target.closest('.vd-nick');
                if (!n) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                this.copy(n);
            },
            true
        );
        // новые посты (быстрый ответ, «показать ещё») подсвечиваем тоже
        new MutationObserver(U.debounce(() => this.scan(), 400)).observe(document.body, {
            childList: true,
            subtree: true
        });
        Bus.on('settings', () => (Settings.get().nickCopy ? this.scan() : this.clear()));
        this.scan();
    }
};

// быстрый просмотр фото: клик по ссылке на картинку в посте открывает окно просмотра вместо новой вкладки.
// Колесо — масштаб к курсору, перетаскивание — сдвиг, двойной клик — 100% / по размеру окна,
// ← → — другие фото этого поста, Esc или клик по фону — закрыть. Ctrl/Shift/средняя кнопка — как обычно.
const Lightbox = {
    IMG: /\.(png|jpe?g|gif|webp|bmp|avif)(\?[^#]*)?(#.*)?$/i,
    // видео: прямой файл проигрываем в окне просмотра, а не показываем его превью как фото
    VID_RE: /\.(mp4|webm|mov|m4v|ogv)(\?[^#]*)?(#.*)?$/i,
    VID: 'vdvideo:',
    // встроенный плеер сайта (YouTube, Rutube, VK, Google Диск): ссылка на его embed-страницу
    EMB: 'vdembed:',
    // страницы хостингов: картинку берём из og:image
    PAGES: /^(?:www\.)?(prnt\.sc|prntscr\.com|ibb\.co|imgbb\.com|postimg\.cc|postimages\.org|yapx\.ru|imgur\.com|skr\.sh|gyazo\.com|iimg\.su|imgbox\.com|ibb\.co\.com|kili\.ru|1drv\.ms|onedrive\.live\.com|videovssylku\.ru|bedrive\.ru|screenapp\.io|imgfy\.ru|fotora\.ru|pixhost\.to|imagetwist\.com|freeimage\.host|imgchest\.com|lensdump\.com|pasteboard\.co|snipboard\.io|imgpile\.com|imagebam\.com|sendvid\.com|streamja\.com|plvideo\.ru|dzen\.ru|photos\.google\.com|imgbb\.ru|imgdb\.ru|youpic\.su|pic\.re|ltdfoto\.ru|radikal\.cloud|radikal\.ru|fastpic\.org|fastpic\.ru|joxi\.ru|joxi\.net|imageban\.ru|ipic\.su|funkyimg\.com|pixs\.ru|savepice\.ru|imgsh\.net|vfl\.ru|picshare\.ru|lightshot\.com|disk\.yandex\.ru|disk\.yandex\.com|yadi\.sk|cloud\.mail\.ru|photos\.app\.goo\.gl|ibb\.org|wertigo\.ru|radikal\.host)$/i,
    // точно не фото — такие ссылки не проверяем
    NOT: /(^|\.)(vk\.com|vk\.ru|vkvideo\.ru|youtube\.com|youtu\.be|t\.me|telegram\.me|discord\.gg|twitch\.tv|tiktok\.com|ok\.ru|rutube\.ru|wikipedia\.org|blackrussia\.online|google\.com|github\.com|play\.google\.com|apps\.apple\.com)$/i,
    // ссылки в постах: обычный текст, карточки ссылок и разметка тем, где пост не в .bbWrapper
    SEL: '.bbWrapper a[href], .bbCodeBlock--unfurl a[href], .message-userContent a[href], .message-body a[href]',
    cache: new Map(),
    probes: new Map(),

    // настоящая ссылка: форум может заворачивать внешние ссылки в свой адрес-переходник (?to=, ?url=, proxy.php?link=)
    real(href) {
        try {
            const u = new URL(href, location.href);
            // переходник может быть и на другом адресе (away.…, link.…): разворачиваем любой, где внутри лежит ссылка
            if (u.hostname === location.hostname || /[?&/=](aHR0c|https?(:|%3A))/i.test(u.pathname + u.search)) {
                const web = v => (v && /^https?:\/\/[^\s]+$/i.test(v) ? v : null);
                for (const [, v] of u.searchParams) {
                    if (web(v)) return v;
                    // переходник с адресом в base64 (aHR0cHM6Ly8… = https://)
                    try {
                        const d = atob(v.replace(/-/g, '+').replace(/_/g, '/'));
                        if (web(d)) return d;
                    } catch {
                        /* не base64 */
                    }
                }
                // адрес прямо в пути: /goto/https://…
                const m = decodeURIComponent(u.pathname + u.search).match(/https?:\/\/\S+/i);
                if (m) return m[0];
            }
            return u.href;
        } catch {
            return href;
        }
    },
    // адрес ссылки в посте: настоящий, а если форум спрятал его в своём переходнике — из текста ссылки
    url(a) {
        const r = this.real(a.href);
        let rh = '';
        try {
            rh = new URL(r).hostname;
        } catch {
            return r;
        }
        // ссылка ведёт на сам форум или его переходник (blackrussia.online) — настоящий адрес в тексте ссылки
        if (rh !== location.hostname && !/(^|\.)blackrussia\.online$/i.test(rh)) return r;
        for (const v of [a.dataset.url, a.textContent && a.textContent.trim()])
            if (v && /^https?:\/\/[^\s]+$/i.test(v)) {
                try {
                    if (!/(^|\.)blackrussia\.online$/i.test(new URL(v).hostname)) return v;
                } catch {
                    /* не адрес */
                }
            }
        return r;
    },
    external(href) {
        try {
            return new URL(this.real(href)).hostname !== location.hostname;
        } catch {
            return false;
        }
    },
    // неизвестный сайт: спрашиваем заголовки — если отдаёт картинку, это фото
    probe(url) {
        if (this.probes.has(url)) return this.probes.get(url);
        const p = new Promise(resolve => {
            if (typeof GM_xmlhttpRequest !== 'function') return resolve(null);
            let done = false;
            const fin = v => {
                if (!done) (done = true), resolve(v);
            };
            setTimeout(() => fin(null), 3000);
            GM_xmlhttpRequest({
                method: 'HEAD',
                url,
                timeout: 3000,
                onload: r => {
                    const h = r.responseHeaders || '';
                    fin(/content-type:\s*image\//i.test(h) ? r.finalUrl || url : /content-type:\s*video\//i.test(h) ? this.VID + (r.finalUrl || url) : null);
                },
                onerror: () => fin(null),
                ontimeout: () => fin(null)
            });
        });
        this.probes.set(url, p);
        return p;
    },

    // открытые прокси картинок — по очереди, если хостинг закрыт в стране модератора или долго грузит
    PROXIES: [
        s => 'https://wsrv.nl/?url=' + encodeURIComponent(s) + '&we&w=2400',
        s => 'https://external-content.duckduckgo.com/iu/?u=' + encodeURIComponent(s),
        s => 'https://images1-focus-opensocial.googleusercontent.com/gadgets/proxy?container=focus&refresh=86400&url=' + encodeURIComponent(s),
        s => (/[?#]/.test(s) ? '' : 'https://i0.wp.com/' + s.replace(/^https?:\/\//i, ''))
    ],
    proxies(src) {
        if (!/^https?:\/\//i.test(src || '') || /wsrv\.nl|duckduckgo\.com\/iu|gadgets\/proxy|i0\.wp\.com/.test(src)) return [];
        return this.PROXIES.map(f => f(src)).filter(Boolean);
    },
    proxy(src) {
        return this.proxies(src)[0] || '';
    },
    // грузит картинку в img: хостинг → через 4 с (или сразу при ошибке) прокси по очереди;
    // o.alive() — ещё нужна ли эта загрузка; o.step(i, n) — перешли на прокси i из n; o.slow() — последний вариант грузится долго
    chain(img, src, o = {}) {
        const alive = o.alive || (() => true);
        const list = [src, ...this.proxies(src)];
        let i = 0,
            t = 0,
            done = false;
        const next = () => {
            clearTimeout(t);
            if (done || !alive()) return;
            if (++i >= list.length) {
                done = true;
                return o.fail && o.fail();
            }
            if (o.step) o.step(i, list.length - 1);
            go();
        };
        const go = () => {
            img.src = list[i];
            // последний вариант не обрываем: пусть грузится, а человеку предлагаем открыть фото на сайте
            t = i < list.length - 1 ? setTimeout(next, i ? 6000 : 4000) : setTimeout(() => !done && alive() && o.slow && o.slow(), 6000);
        };
        img.addEventListener(
            'load',
            () => {
                done = true;
                clearTimeout(t);
            },
            { once: true }
        );
        img.onerror = () => alive() && next();
        img.referrerPolicy = 'no-referrer';
        go();
    },
    // окно просмотра: одно и то же img на все фото — старые ожидания не трогают новое
    loadTo(img, src, onFail, token, href) {
        const msg = this.$('.msg');
        const alive = () => token === this.token && !this.ready;
        const note = (t, btn) => {
            msg.style.display = '';
            msg.innerHTML = '<div class="spin"></div><div style="margin-top:12px;font-size:13px;opacity:.85">' + t + '</div>';
            if (btn) {
                const b = document.createElement('button');
                b.textContent = 'Открыть фото';
                b.style.marginTop = '12px';
                b.onclick = () => window.open(href || src, '_blank', 'noopener');
                msg.appendChild(b);
            }
        };
        this.chain(img, src, {
            alive,
            fail: () => token === this.token && onFail(),
            step: (i, n) => note(`Хостинг не отвечает — гружу через прокси (${i}/${n})`, i > 1),
            slow: () => note('Фото грузится слишком долго', true)
        });
    },
    loadImg(img, src, onFail) {
        this.chain(img, src, { fail: onFail, alive: () => img.isConnected });
    },
    // прямая ссылка на картинку, обещание прямой ссылки или null; fetch = false — только проверить, без запросов
    resolve(href, fetch = true) {
        let u;
        try {
            u = new URL(href, location.href);
        } catch {
            return null;
        }
        if (!/^https?:$/.test(u.protocol)) return null;
        // элемент развёрнутого альбома: «адрес альбома#vdalb=N»
        const al = u.hash.match(/^#vdalb=(\d+)$/);
        if (al) {
            if (!fetch) return true;
            u.hash = '';
            return this.album(u.href).then(list => list[+al[1]] || null);
        }
        if (u.hostname === location.hostname) {
            const r = this.real(u.href);
            if (r === u.href) return null;
            u = new URL(r);
        }
        const host = u.hostname.toLowerCase();
        // Яндекс Диск и Облако Mail: файл берём через их открытый API (страница сайта — только запасной путь)
        if (this.YADISK.test(host) && /^\/(i|d)\/[^/]+/.test(u.pathname)) return fetch ? this.yadisk(u) : true;
        if (host === 'cloud.mail.ru' && /^\/public\/[^/]+\/./.test(u.pathname)) return fetch ? this.mailru(u) : true;
        // Dropbox: ?dl=0 — страница, ?raw=1 — сам файл
        if (/(^|\.)dropbox\.com$/.test(host) && /\.[a-z0-9]{3,4}$/i.test(u.pathname)) {
            u.searchParams.delete('dl');
            u.searchParams.set('raw', '1');
            if (this.IMG.test(u.pathname)) return u.href;
            if (this.VID_RE.test(u.pathname)) return this.VID + u.href;
        }
        // ВК: в ссылке cs=640x0 — уменьшенная копия; берём самый большой размер из списка as=
        if (/(^|\.)userapi\.com$|(^|\.)vkuserphoto\.ru$/.test(host)) {
            const sizes = (u.searchParams.get('as') || '')
                .split(',')
                .map(x => x.match(/^(\d+)x(\d+)$/))
                .filter(Boolean)
                .sort((x, y) => x[1] * x[2] - y[1] * y[2]);
            const big = sizes[sizes.length - 1];
            // меняем только cs, остальной адрес как есть (ВК чувствителен к виду ссылки)
            return big ? u.href.replace(/([?&]cs=)[^&#]*/, '$1' + big[1] + 'x' + big[2]) : u.href;
        }
        // imgur .gifv — это mp4
        if (host === 'i.imgur.com' && /\.gifv$/i.test(u.pathname)) return this.VID + u.href.replace(/\.gifv(\?|$)/i, '.mp4$1');
        if (this.IMG.test(u.pathname)) return u.href;
        if (this.VID_RE.test(u.pathname)) return this.VID + u.href;
        const emb = this.embed(u);
        if (emb) return this.EMB + emb;
        // ВК и Telegram-CDN с картинками
        if (/(^|\.)userapi\.com$|(^|\.)vkuserphoto\.ru$|(^|\.)telesco\.pe$/.test(host)) return u.href;
        // imgur.com/ID — картинка лежит на i.imgur.com (альбомы /a/ и /gallery/ — через страницу)
        if (/^(www\.)?imgur\.com$/.test(host) && /^\/[A-Za-z0-9]{5,10}$/.test(u.pathname))
            return 'https://i.imgur.com' + u.pathname + '.png';
        if (host === 'i.imgur.com' || /(^|\.)(discordapp|discord)\.(com|net)$/.test(host) && /\/attachments\//.test(u.pathname))
            return u.href;
        if (this.PAGES.test(host) && u.pathname.length > 1) return fetch ? this.fromPage(u.href) : true;
        return null;
    },
    // видео на YouTube / Rutube / VK / Google Диске: адрес их встроенного плеера (без запросов)
    embed(u) {
        const host = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
        // время из ссылки: t=90, t=1m30s, start=90
        const sec = v => {
            if (!v) return 0;
            if (/^\d+$/.test(v)) return +v;
            const m = v.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/);
            return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
        };
        if (host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com') {
            let id = '',
                tall = false;
            if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
            else if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
            else {
                const m = u.pathname.match(/^\/(shorts|live|embed)\/([\w-]{6,})/);
                if (m) (id = m[2]), (tall = m[1] === 'shorts');
            }
            if (!/^[\w-]{6,}$/.test(id)) return null;
            const t = sec(u.searchParams.get('t') || u.searchParams.get('start'));
            return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${t ? '&start=' + t : ''}${tall ? '#tall' : ''}`;
        }
        if (host === 'rutube.ru') {
            const m = u.pathname.match(/^\/(?:video|shorts|play\/embed)\/([0-9a-f]{20,})/i);
            return m ? `https://rutube.ru/play/embed/${m[1]}${u.searchParams.get('t') ? '?t=' + sec(u.searchParams.get('t')) : ''}` : null;
        }
        if (/^(vk\.com|vk\.ru|vkvideo\.ru)$/.test(host)) {
            const raw = (u.searchParams.get('z') || '') + ' ' + u.pathname;
            const m = raw.match(/(?:video|clip)(-?\d+)_(\d+)/);
            return m ? `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2&autoplay=1` : null;
        }
        // Vimeo, Dailymotion, Одноклассники, TikTok, Coub, Streamable, Twitch
        let m;
        if (host === 'vimeo.com' && (m = u.pathname.match(/^\/(?:video\/)?(\d{5,})(?:\/([0-9a-f]{6,}))?/)))
            return `https://player.vimeo.com/video/${m[1]}?autoplay=1${m[2] ? '&h=' + m[2] : ''}`;
        if (host === 'player.vimeo.com' && /^\/video\/\d+/.test(u.pathname)) return u.href;
        if ((host === 'dailymotion.com' && (m = u.pathname.match(/^\/video\/([a-z0-9]+)/i))) || (host === 'dai.ly' && (m = u.pathname.match(/^\/([a-z0-9]+)/i))))
            return `https://www.dailymotion.com/embed/video/${m[1]}?autoplay=1`;
        if (/^(ok\.ru|odnoklassniki\.ru)$/.test(host) && (m = u.pathname.match(/^\/(?:video|videoembed|live)\/(\d+)/))) return `https://ok.ru/videoembed/${m[1]}?autoplay=1`;
        if (host === 'tiktok.com' && (m = u.pathname.match(/\/video\/(\d{8,})/))) return `https://www.tiktok.com/embed/v2/${m[1]}#tall`;
        if (host === 'coub.com' && (m = u.pathname.match(/^\/(?:view|embed)\/([\w]+)/))) return `https://coub.com/embed/${m[1]}?autostart=true`;
        if (host === 'streamable.com' && (m = u.pathname.match(/^\/(?:e\/)?([a-z0-9]{4,})$/i))) return `https://streamable.com/e/${m[1]}?autoplay=1`;
        const par = '&parent=' + location.hostname;
        if (host === 'clips.twitch.tv' && (m = u.pathname.match(/^\/([\w-]{6,})/))) return `https://clips.twitch.tv/embed?clip=${m[1]}${par}`;
        if (host === 'twitch.tv' && (m = u.pathname.match(/^\/[\w]+\/clip\/([\w-]{6,})/))) return `https://clips.twitch.tv/embed?clip=${m[1]}${par}`;
        if (host === 'twitch.tv' && (m = u.pathname.match(/^\/videos\/(\d+)/))) return `https://player.twitch.tv/?video=${m[1]}${par}`;
        // Google Диск: свой просмотрщик показывает и фото, и видео
        const gd = host === 'drive.google.com' && (u.pathname.match(/\/file\/d\/([\w-]{10,})/) || (u.pathname === '/open' && [0, u.searchParams.get('id')]));
        if (gd && gd[1]) return `https://drive.google.com/file/d/${gd[1]}/preview`;
        return null;
    },
    YADISK: /^(disk\.yandex\.[a-z]+|disk\.360\.yandex\.[a-z]+|yadi\.sk)$/,
    // запрос JSON через расширение (у сайтов нет CORS для форума)
    gmJson(url) {
        return new Promise(resolve => {
            if (typeof GM_xmlhttpRequest !== 'function') return resolve(null);
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 10000,
                headers: { Accept: 'application/json' },
                onload: r => {
                    try {
                        resolve(r.status >= 200 && r.status < 300 ? JSON.parse(r.responseText) : null);
                    } catch {
                        resolve(null);
                    }
                },
                onerror: () => resolve(null),
                ontimeout: () => resolve(null)
            });
        });
    },
    // Яндекс Диск: публичная ссылка → файл (фото или видео); в папке — первый файл с фото/видео
    // ответ API Диска по публичной ссылке (файл или папка с _embedded.items)
    yadiskData(u) {
        const key = 'yad:' + u.href;
        if (this.cache.has(key)) return this.cache.get(key);
        const m = u.pathname.match(/^\/(i|d)\/([^/]+)(\/.*)?$/);
        const pk = `https://disk.yandex.ru/${m[1]}/${m[2]}`;
        const path = m[3] ? decodeURIComponent(m[3]) : '';
        const p = this.gmJson(`https://cloud-api.yandex.net/v1/disk/public/resources?public_key=${encodeURIComponent(pk)}${path ? '&path=' + encodeURIComponent(path) : ''}&limit=200&preview_size=XXL`);
        this.cache.set(key, p);
        return p;
    },
    // файл Диска → картинка или VID+видео (документы и папки — null)
    yaPick(x) {
        if (!x || x.type !== 'file') return null;
        const mt = String(x.media_type || ''),
            mime = String(x.mime_type || '');
        if (mt === 'video' || /^video\//.test(mime)) return x.file ? this.VID + x.file : this.VID;
        if (mt === 'image' || /^image\//.test(mime)) return x.file || x.preview || null;
        return null;
    },
    yadisk(u) {
        const key = 'ya:' + u.href;
        if (this.cache.has(key)) return this.cache.get(key);
        const p = (async () => {
            const d = await this.yadiskData(u);
            let r = null;
            if (d && d.type === 'file') r = this.yaPick(d);
            else if (d && d._embedded && Array.isArray(d._embedded.items)) for (const x of d._embedded.items) if ((r = this.yaPick(x))) break;
            // API не ответил — пробуем страницу сайта
            return r || this.fromPage(u.href);
        })();
        this.cache.set(key, p);
        return p;
    },
    // ---- альбомы: ссылка на папку или альбом → все фото и видео внутри ----
    AL: '#vdalb=',
    albumKind(href) {
        let u;
        try {
            u = new URL(String(href).split('#')[0]);
        } catch {
            return '';
        }
        const h = u.hostname.toLowerCase().replace(/^www\./, '');
        if (this.YADISK.test(h) && /^\/d\/[^/]+\/?$/.test(u.pathname)) return 'ya';
        if (h === 'imgur.com' && /^\/(a|gallery)\/[\w-]+/.test(u.pathname)) return 'imgur';
        if (/^ibb\.co(\.com)?$/.test(h) && /^\/album\//.test(u.pathname)) return 'ibb';
        // Yapx не разворачиваем: на его странице кроме своих фото — чужие («похожие», реклама), не отличить
        if (h === 'photos.app.goo.gl' || (h === 'photos.google.com' && /^\/(share|album)\//.test(u.pathname))) return 'gphotos';
        return '';
    },
    gmText(url) {
        return new Promise(resolve => {
            if (typeof GM_xmlhttpRequest !== 'function') return resolve('');
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 12000,
                onload: r => resolve(r.status >= 200 && r.status < 400 ? String(r.responseText || '') : ''),
                onerror: () => resolve(''),
                ontimeout: () => resolve('')
            });
        });
    },
    // все элементы альбома (адреса как у resolve: картинка или VID+видео); пусто — не альбом или не открылся
    album(href) {
        const base = String(href).split('#')[0];
        const key = 'al:' + base;
        if (this.cache.has(key)) return this.cache.get(key);
        const kind = this.albumKind(base);
        const uniq = list => [...new Set(list)].slice(0, 100);
        const p = (async () => {
            if (!kind) return [];
            // больше 50 — скорее всего зацепили лишнее: не разворачиваем
            const cap = list => (list.length > 50 ? [] : list);
            if (kind === 'ya') {
                const d = await this.yadiskData(new URL(base));
                return d && d._embedded && Array.isArray(d._embedded.items) ? d._embedded.items.map(x => this.yaPick(x)).filter(x => x && x !== this.VID) : [];
            }
            if (kind === 'imgur') {
                const id = new URL(base).pathname.split('/')[2];
                const t = (await this.gmText(`https://imgur.com/a/${id}/embed?pub=true`)) || (await this.gmText(base));
                const found = [...t.matchAll(/i\.imgur\.com\/([A-Za-z0-9]{5,8})\.(jpe?g|png|gif|gifv|mp4|webp)/gi)].map(m => [m[1], m[2].toLowerCase()]);
                const ids = new Set(found.map(x => x[0]));
                // превью imgur — тот же номер с буквой размера в конце (abcdefg → abcdefgs): их не берём
                const out = found.filter(([i]) => !(i.length > 5 && ids.has(i.slice(0, -1)) && /[sbtmlhg]$/.test(i)));
                return cap(uniq(out.map(([i, e]) => (/mp4|gifv/.test(e) ? this.VID + `https://i.imgur.com/${i}.mp4` : `https://i.imgur.com/${i}.${e}`))));
            }
            const t = await this.gmText(base);
            if (kind === 'ibb') {
                // только данные самого альбома (в них «url» каждого фото); картинки со страницы не берём — там бывают чужие
                const list = [...t.matchAll(/"url"\s*:\s*"(https?:\\?\/\\?\/i\.ibb\.co[^"]+)"/g)].map(m => m[1].replace(/\\\//g, '/'));
                // одно фото в нескольких размерах — оставляем по одному на имя файла
                const byName = new Map();
                list.forEach(x => byName.has(x.split('/').pop()) || byName.set(x.split('/').pop(), x));
                return cap(uniq([...byName.values()]));
            }
            if (kind === 'gphotos') return cap(uniq([...t.matchAll(/https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_-]{20,}/g)].map(m => m[0] + '=w2400')));
            return [];
        })().catch(() => []);
        this.cache.set(key, p);
        return p;
    },
    // альбомы в списке просмотра разворачиваются во все их фото (листаются стрелками, как фото поста)
    async expand() {
        const list = this.urls;
        for (let j = 0; j < list.length; j++) {
            const u = list[j];
            if (String(u).includes(this.AL) || !this.albumKind(u)) continue;
            const items = await this.album(u);
            if (this.urls !== list || !this.host) return;
            if (items.length < 2) continue;
            const base = String(u).split('#')[0];
            const add = items.map((_, k) => base + this.AL + k);
            list.splice(j, 1, ...add);
            if (this.i > j) this.i += add.length - 1;
            j += add.length - 1;
            this.counter();
        }
    },
    counter() {
        if (!this.host) return;
        const n = this.urls.length;
        const m = String(this.urls[this.i] || '').match(/#vdalb=(\d+)$/);
        const al = m ? this.urls.filter(x => x.split('#')[0] === this.urls[this.i].split('#')[0]).length : 0;
        this.$('.cnt').textContent = n > 1 ? `${this.i + 1} / ${n}${al ? ` · альбом ${+m[1] + 1}/${al}` : ''}` : '';
        this.$('.prev').style.display = this.$('.next').style.display = n > 1 ? '' : 'none';
    },
    // Облако Mail: адрес раздачи файлов + путь публичной ссылки; что это — по расширению имени
    mailru(u) {
        const key = 'mr:' + u.href;
        if (this.cache.has(key)) return this.cache.get(key);
        const p = (async () => {
            const weblink = u.pathname.replace(/^\/public\//, '').replace(/\/$/, '');
            const d = await this.gmJson('https://cloud.mail.ru/api/v2/dispatcher');
            const base = d && d.body && d.body.weblink_get && d.body.weblink_get[0] && d.body.weblink_get[0].url;
            if (base) {
                const f = base.replace(/\/$/, '') + '/' + weblink;
                if (this.VID_RE.test(weblink)) return this.VID + f;
                if (this.IMG.test(weblink)) return f;
                const pr = await this.probe(f);
                if (pr) return pr;
            }
            return this.fromPage(u.href);
        })();
        this.cache.set(key, p);
        return p;
    },
    fromPage(url) {
        if (this.cache.has(url)) return this.cache.get(url);
        // страница хостинга напрямую; не открылась (закрыт в стране, не отвечает) — через открытые прокси страниц
        const via = [
            u => u,
            u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
            u => 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(u),
            u => 'https://corsproxy.io/?url=' + encodeURIComponent(u)
        ];
        const p = new Promise(resolve => {
            if (typeof GM_xmlhttpRequest !== 'function') return resolve(null);
            let k = 0;
            const next = () => (++k < via.length ? get() : resolve(null));
            const get = () =>
                GM_xmlhttpRequest({
                method: 'GET',
                url: via[k](url),
                timeout: k ? 9000 : 6000,
                onload: r0 => {
                    // через прокси адреса считаем от исходной страницы
                    const r = k ? { status: r0.status, responseText: r0.responseText, responseHeaders: r0.responseHeaders, finalUrl: url } : r0;
                    if (k && (r.status >= 500 || r.status === 403 || r.status === 429)) return next();
                    const t = String(r.responseText || '');
                    // сайт проверяет браузер (radikal.host и др.) — фото покажем, когда человек один раз откроет ссылку сам
                    if (/проверяем браузер|just a moment|checking your browser|cf-challenge|включите javascript и cookie/i.test(t.slice(0, 4000))) {
                        this.checks.add(url);
                        this.cache.delete(url);
                        return resolve(null);
                    }
                    this.checks.delete(url);
                    // «страницы нет» (ibb отдаёт 404 со своим логотипом) — картинки нет
                    if (r.status >= 400) return resolve(null);
                    // страница с видео: берём сам ролик, а не его картинку-превью
                    const v =
                        t.match(/<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)/i) ||
                        t.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/i) ||
                        t.match(/<meta[^>]+name=["']twitter:player:stream["'][^>]+content=["']([^"']+)/i) ||
                        t.match(/<video[^>]+src=["']([^"']+)["']/i) ||
                        t.match(/<source[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v)(?:\?[^"']*)?)["']/i);
                    if (/content-type:\s*video\//i.test(r.responseHeaders || '')) return resolve(this.VID + (r.finalUrl || url));
                    if (v) {
                        try {
                            const vu = new URL(v[1].replace(/&amp;/g, '&'), r.finalUrl || url).href;
                            // плеер-страница (embed), а не файл — проиграть не выйдет, откроем сайт
                            return resolve(this.VID + (this.VID_RE.test(new URL(vu).pathname) || /\.(mp4|webm)|video|mime=video/i.test(vu) ? vu : ''));
                        } catch {
                            return resolve(this.VID);
                        }
                    }
                    // видео без прямой ссылки (og:type «video») — не выдаём превью за фото
                    if (/<meta[^>]+property=["']og:type["'][^>]+content=["']video/i.test(t)) return resolve(this.VID);
                    const m =
                        t.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)/i) ||
                        t.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i) ||
                        t.match(/<meta[^>]+(?:name|property)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)/i) ||
                        t.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)/i) ||
                        // файлообменник без og:image: первая картинка-файл на странице
                        [...t.matchAll(/<img[^>]+src=["']([^"']+\.(?:png|jpe?g|gif|webp)(?:\?[^"']*)?)["']/gi)].find(x => !/logo|sprite|icon|avatar|banner|favicon/i.test(x[1]));
                    // сайт сразу отдал саму картинку
                    if (!m && /content-type:\s*image\//i.test(r.responseHeaders || '')) return resolve(r.finalUrl || url);
                    try {
                        resolve(m ? new URL(m[1].replace(/&amp;/g, '&'), r.finalUrl || url).href : null);
                    } catch {
                        resolve(null);
                    }
                },
                onerror: next,
                ontimeout: next
            });
            get();
        });
        this.cache.set(url, p);
        return p;
    },

    links(post) {
        return [...post.querySelectorAll('a[href]')].filter(a => !a.closest('.message-signature') && (a.dataset.vdImg || this.resolve(this.url(a), false)));
    },

    // перейти по ссылке так, как просили (новая вкладка или эта), минуя страницу-предупреждение форума
    go(a, href) {
        if (a.target === '_blank' || a.closest('.bbWrapper')) window.open(href, '_blank', 'noopener');
        else location.href = href;
    },
    start() {
        document.addEventListener(
            'click',
            e => {
                if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                const a = e.target.closest && e.target.closest(this.SEL);
                if (!a || a.closest('.fr-box')) return;
                const st = Settings.get();
                const ext = this.external(this.url(a));
                // для разбора проблем: в консоли (F12) видно, как скрипт понял ссылку
                console.info('VERDICT ссылка:', a.href, '→', this.url(a), '| фото:', !!this.resolve(this.url(a), false), '| просмотр:', st.imgPreview);
                const post = a.closest('.message-body, .message-content, .message-userContent, .bbWrapper') || document.body;
                if (st.imgPreview && this.resolve(this.url(a), false) && !a.closest('.message-signature')) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    const list = this.links(post);
                    this.open(list.map(x => this.url(x)), Math.max(0, list.indexOf(a)));
                    return;
                }
                if (!ext) return;
                const real = this.real(this.url(a));
                let host = '';
                try {
                    host = new URL(real).hostname;
                } catch {
                    /* ignore */
                }
                const unknown = st.imgPreview && !this.NOT.test(host) && !a.closest('.message-signature');
                if (!unknown && !st.skipLeave) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                if (!unknown) return this.go(a, real);
                // неизвестный сайт: вдруг это фото без расширения в адресе
                this.probe(real).then(img => {
                    if (img) {
                        a.dataset.vdImg = img;
                        this.mark();
                        const list = this.links(post);
                        this.open(list.map(x => this.url(x)), Math.max(0, list.indexOf(a)));
                    } else this.go(a, st.skipLeave ? real : a.href);
                });
            },
            true
        );
        // подсказка на ссылках: значок «глаз» у ссылок на фото
        Bus.on('settings', () => this.mark());
        new MutationObserver(U.debounce(() => this.mark(), 500)).observe(document.body, { childList: true, subtree: true });
        this.mark();
    },
    mark() {
        const on = Settings.get().imgPreview;
        // ссылки на неизвестные сайты проверяем в фоне (не больше 30 за страницу): фото — получат значок
        if (on) {
            this._probed = this._probed || 0;
            document.querySelectorAll(this.SEL).forEach(a => {
                if (this._probed >= 30 || a.dataset.vdProbe || a.querySelector('img') || this.resolve(this.url(a), false) || !this.external(this.url(a))) return;
                const real = this.real(this.url(a));
                let host = '';
                try {
                    host = new URL(real).hostname;
                } catch {
                    return;
                }
                if (this.NOT.test(host)) return;
                a.dataset.vdProbe = '1';
                this._probed++;
                this.probe(real).then(img => {
                    if (img) {
                        a.dataset.vdImg = img;
                        this.mark();
                    }
                });
            });
        }
        document.querySelectorAll(this.SEL).forEach(a => {
            const want = on && !a.closest('.fr-box, .message-signature') && !a.querySelector('img') && !!(a.dataset.vdImg || this.resolve(this.url(a), false));
            if (want && !a.classList.contains('vd-imglink')) {
                a.classList.add('vd-imglink');
                a.title = 'Быстрый просмотр (Ctrl+клик — открыть в новой вкладке)';
            } else if (!want && a.classList.contains('vd-imglink')) {
                a.classList.remove('vd-imglink');
                a.removeAttribute('title');
            }
        });
        if (!document.getElementById('vd-imglink-css')) {
            const st = document.createElement('style');
            st.id = 'vd-imglink-css';
            st.textContent =
                'a.vd-imglink{cursor:zoom-in}a.vd-imglink::after{content:"";display:inline-block;width:.95em;height:.95em;margin-left:.3em;vertical-align:-.12em;opacity:.75;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z%27/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z%27/%3E%3C/svg%3E") center/contain no-repeat}';
            document.head.appendChild(st);
        }
    },

    // ── окно просмотра
    // пометки на фото: ручка, маркер, рамка, стрелка, текст и заметка. Хранятся у тебя, привязаны к ссылке на фото
    TOOLS: [
        ['move', 'Двигать фото (V)', '<path d="M12 2l3 3h-2v6h6V9l3 3-3 3v-2h-6v6h2l-3 3-3-3h2v-6H5v2l-3-3 3-3v2h6V5H9z"/>'],
        ['pen', 'Ручка (P)', '<path d="M3 21l1.2-4.6L16.6 4a2 2 0 012.8 0l.6.6a2 2 0 010 2.8L7.6 19.8z"/>'],
        ['mark', 'Маркер (M)', '<path d="M4 20h7l-2-2H6zM9 16l-2-2 9-9 4 4-9 9z"/>'],
        ['rect', 'Рамка (R)', '<path d="M3 5h18v14H3zm2 2v10h14V7z"/>'],
        ['arrow', 'Стрелка (A)', '<path d="M4 18.6L15.6 7H9V5h10v10h-2V8.4L5.4 20z"/>'],
        ['mosaic', 'Мозаика (B) — скрыть область пикселями', '<path d="M3 3h6v6H3zm6 6h6v6H9zm6-6h6v6h-6zM3 15h6v6H3zm12 0h6v6h-6z"/>'],
        ['text', 'Текст (T)', '<path d="M4 4h16v4h-2V6h-5v12h2v2H9v-2h2V6H6v2H4z"/>']
    ],
    COLORS: ['#ff4d4f', '#ffd60a', '#34c759', '#4da3ff', '#ffffff'],
    tool: 'move',
    color: '#ff4d4f',

    open(urls, i) {
        this.close();
        this.urls = urls.slice();
        this.i = i;
        setTimeout(() => this.expand(), 0);
        const host = document.createElement('div');
        host.id = 'vd-lightbox';
        document.documentElement.appendChild(host);
        const root = host.attachShadow({ mode: 'open' });
        const acc = Settings.get().accent || '#e5484d';
        const ico = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
        root.innerHTML = `<style>
            :host{all:initial}
            .bg{position:fixed;inset:0;z-index:2147483646;background:rgba(8,9,12,.88);backdrop-filter:blur(6px);
                font:13px/1.4 "Segoe UI",system-ui,sans-serif;color:#e8e9ec;animation:in .16s ease-out;overflow:hidden;user-select:none}
            @keyframes in{from{opacity:0}to{opacity:1}}
            .stage{position:absolute;inset:0;cursor:grab;touch-action:none}
            .stage.drag{cursor:grabbing}
            .stage.draw{cursor:crosshair}
            .stage.type{cursor:text}
            img,.ink{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;will-change:transform}
            img{-webkit-user-drag:none;box-shadow:0 18px 60px rgba(0,0,0,.6);border-radius:6px;transition:opacity .15s}
            .ink{pointer-events:none;overflow:visible}
            .embbox{position:absolute;inset:0;pointer-events:none;z-index:2}
            .embbox .emb{pointer-events:auto;border:0;width:min(calc(100vw - 120px),calc((100vh - 170px) * 16 / 9));aspect-ratio:16/9;max-height:none}
            .embbox .emb.tall{width:min(calc(100vw - 120px),calc((100vh - 170px) * 9 / 16));aspect-ratio:9/16}
            .embopen{pointer-events:auto;position:absolute;left:50%;bottom:22px;transform:translateX(-50%);padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(20,20,26,.85);color:#fff;font:600 13px system-ui;cursor:pointer}
            .vid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100vw - 120px);max-height:calc(100vh - 150px);
                border-radius:8px;box-shadow:0 18px 60px rgba(0,0,0,.6);background:#000;z-index:2;cursor:default}
            .snap img,.snap .ink{transition:transform .22s cubic-bezier(.2,.8,.2,1),opacity .15s}
            .bar{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:10px 14px;
                background:linear-gradient(rgba(0,0,0,.6),transparent);z-index:3}
            .cnt{font-weight:700;min-width:46px}
            .cnt:empty{display:none}
            .src{flex:1;min-width:0;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
            .bar .short{display:none}
            .zoom{opacity:.8;min-width:48px;text-align:right}
            button{all:unset;cursor:pointer;padding:7px 11px;border-radius:9px;background:rgba(255,255,255,.1);font-weight:600;
                transition:background .12s}
            button:hover{background:${acc}}
            .nav{position:absolute;top:50%;transform:translateY(-50%);width:46px;height:46px;border-radius:50%;display:flex;
                align-items:center;justify-content:center;font-size:26px;padding:0;background:rgba(255,255,255,.08);z-index:2}
            .prev{left:16px}.next{right:16px}
            .msg{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
                text-align:center;z-index:1;pointer-events:none}
            .msg button{pointer-events:auto}
            .spin{width:34px;height:34px;border:3px solid rgba(255,255,255,.2);border-top-color:${acc};border-radius:50%;animation:sp .8s linear infinite}
            @keyframes sp{to{transform:rotate(360deg)}}
            .tools{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;
                padding:6px;border-radius:14px;background:rgba(22,24,30,.82);border:1px solid rgba(255,255,255,.1);
                box-shadow:0 10px 30px rgba(0,0,0,.45);backdrop-filter:blur(10px);z-index:3}
            .tools button{flex:none;width:34px;height:34px;padding:0;display:grid;place-items:center;border-radius:10px;background:transparent}
            .tools button:hover{background:rgba(255,255,255,.1)}
            .tools button.on{background:${acc};color:#fff}
            .tools svg{width:18px;height:18px;fill:currentColor}
            .sep{width:1px;height:22px;background:rgba(255,255,255,.14);margin:0 4px}
            .sw{width:20px!important;height:20px!important;border-radius:50%!important;margin:0 3px;box-shadow:inset 0 0 0 2px rgba(0,0,0,.25)}
            .sw.on{outline:2px solid #fff;outline-offset:2px;background:var(--c)!important}
            .tools button.sw:hover{background:var(--c)}
            .tools button[disabled]{opacity:.35;pointer-events:none}
            .note{position:absolute;right:16px;bottom:72px;width:280px;max-width:calc(100% - 32px);padding:10px;border-radius:14px;
                background:rgba(22,24,30,.9);border:1px solid rgba(255,255,255,.1);box-shadow:0 10px 30px rgba(0,0,0,.45);z-index:3;
                display:none}
            .note.show{display:block;animation:in .14s ease-out}
            .note b{display:block;font-size:12px;opacity:.7;margin:0 0 6px 2px}
            textarea{all:unset;box-sizing:border-box;display:block;width:100%;min-height:110px;max-height:40vh;overflow:auto;padding:8px 10px;border-radius:9px;
                background:rgba(255,255,255,.06);font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#eef0f3;white-space:pre-wrap;user-select:text}
            textarea:focus{background:rgba(255,255,255,.1);box-shadow:0 0 0 1px ${acc}}
            .tin{position:absolute;z-index:4;min-width:60px;padding:2px 4px;border:0;outline:1px dashed rgba(255,255,255,.6);border-radius:4px;
                background:rgba(0,0,0,.35);font:700 22px/1.2 "Segoe UI",system-ui,sans-serif;user-select:text}
            .hint{position:absolute;bottom:70px;left:0;right:0;text-align:center;opacity:.45;font-size:12px;z-index:2;pointer-events:none}
            @media (max-width:640px){.bar button[data-a="copy"],.zoom,.hint{display:none}
                /* узкий экран: имя сайта не сжимается до «cdn....» — кнопки короче, счётчик без лишней ширины */
                .bar{gap:6px;padding:10px}.bar button{padding:7px 10px}.cnt{min-width:0}.bar .long{display:none}.bar .short{display:inline}
                /* панель на две строки: второй разделитель — перенос строки, а не чёрточка в конце первой */
                .tools .sep.br{flex-basis:100%;height:0;margin:0}.tools{bottom:10px;width:max-content;max-width:calc(100% - 20px);flex-wrap:wrap;justify-content:center;gap:2px;padding:5px}.tools button{width:30px;height:30px}.sw{width:18px!important;height:18px!important;margin:0 4px}.sep{margin:0 2px}}
        </style>
        <div class="bg">
            <div class="stage"><img alt="" draggable="false"><svg class="ink" xmlns="http://www.w3.org/2000/svg"></svg></div>
            <div class="msg"><div class="spin"></div></div>
            <div class="bar">
                <span class="cnt"></span><span class="src"></span><span class="zoom"></span>
                <button data-a="fit" title="По размеру окна (0, двойной клик или нажатие колеса)">По размеру</button>
                <button data-a="copy">Копировать ссылку</button>
                <button data-a="tab" title="Открыть оригинал в новой вкладке"><span class="long">Открыть оригинал</span><span class="short">Оригинал</span></button>
                <button data-a="x" title="Закрыть просмотр (Esc)">✕</button>
            </div>
            <button class="nav prev" data-a="prev">‹</button><button class="nav next" data-a="next">›</button>
            <div class="note"><b>Заметка к этому фото</b><textarea placeholder="Что видно на фото: время, ник, нарушение…"></textarea></div>
            <div class="tools">
                ${this.TOOLS.map(([k, t, p]) => `<button data-tool="${k}" title="${t}">${ico(p)}</button>`).join('')}
                <span class="sep"></span>
                ${this.COLORS.map(c => `<button class="sw" data-color="${c}" style="--c:${c};background:${c}" title="Цвет"></button>`).join('')}
                <span class="sep br"></span>
                <button data-a="undo" title="Отменить (Ctrl+Z)">${ico('<path d="M12.5 8c-2.6 0-5 1-6.9 2.6L2 7v9h9l-3.6-3.6A8 8 0 0120.4 16l2.4-.8A10.5 10.5 0 0012.5 8z"/>')}</button>
                <button data-a="clear" title="Стереть все пометки на этом фото">${ico('<path d="M6 7h12l-1 14H7zm3-4h6l1 2h4v2H4V5h4z"/>')}</button>
                <button data-a="note" title="Заметка к фото">${ico('<path d="M5 3h10l4 4v14H5zm9 1.5V8h3.5zM8 11v2h8v-2zm0 4v2h6v-2z"/>')}</button>
            </div>
            <div class="hint">Колесо — масштаб · нажатие колеса — исходный вид · ← → — листать · Esc — закрыть</div>
        </div>`;
        this.host = host;
        this.$ = s => root.querySelector(s);
        const bg = this.$('.bg'),
            stage = this.$('.stage'),
            img = this.$('img');
        this.img = img;
        this.svg = this.$('.ink');
        root.addEventListener('click', e => {
            const t = e.target.closest('[data-tool]'),
                c = e.target.closest('[data-color]'),
                b = e.target.closest('[data-a]');
            if (t) return this.setTool(t.dataset.tool);
            if (c) return this.setColor(c.dataset.color);
            if (b) {
                e.stopPropagation();
                this.act(b.dataset.a);
            } else if ((e.target === bg || e.target === stage) && this.tool === 'move' && !this.moved) {
                // закрываем с паузой: двойной клик (масштаб) не должен закрывать окно
                clearTimeout(this._closeT);
                this._closeT = setTimeout(() => this.close(), 260);
            }
        });
        stage.addEventListener('dblclick', e => {
            clearTimeout(this._closeT);
            if (this.tool !== 'move' || !this.ready) return;
            if (this.z < this.fitZ * 1.01) this.zoomAt(1, e.clientX, e.clientY, true);
            else this.fit(true);
        });
        stage.addEventListener(
            'wheel',
            e => {
                e.preventDefault();
                if (this.ready) this.zoomAt(this.z * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX, e.clientY);
            },
            { passive: false }
        );
        // колесо над панелями окна не листает форум под ним (в заметке — листает саму заметку)
        bg.addEventListener(
            'wheel',
            e => {
                if (!e.composedPath().some(n => n && n.tagName === 'TEXTAREA')) e.preventDefault();
            },
            { passive: false }
        );
        // браузер не должен «перетаскивать картинку» — иначе рисование и сдвиг обрываются
        stage.addEventListener('dragstart', e => e.preventDefault());
        // нажатие колеса — фото снова по центру и целиком
        stage.addEventListener('mousedown', e => e.button === 1 && e.preventDefault());
        stage.addEventListener('auxclick', e => e.button === 1 && e.preventDefault());
        // пальцы на экране: два пальца — масштаб щипком, рисует только первый
        this.touch = new Map();
        const pinchOf = () => {
            const [a, b] = [...this.touch.values()];
            return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        };
        stage.addEventListener('pointerdown', e => {
            this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.touch.size === 2 && this.ready) {
                // начался щипок: недорисованное — отменить, сдвиг — прекратить
                if (this.cur) {
                    this.shapes.pop();
                    this.hist.pop();
                    this.cur = null;
                    this.draw();
                }
                this.drag = null;
                this.moved = true;
                const p = pinchOf();
                this.pinch = { d0: p.d, z0: this.z, mx: p.mx, my: p.my };
                return;
            }
            if (this.touch.size > 1) return;
            if (e.button === 1) {
                e.preventDefault();
                return this.fit(true);
            }
            if (e.button !== 0 || !this.ready) return;
            if (this.tool === 'text') return this.textAt(e);
            e.preventDefault();
            stage.setPointerCapture(e.pointerId);
            if (this.tool !== 'move') {
                const p = this.pt(e);
                this.remember();
                this.cur = { t: this.tool, c: this.color, w: (this.tool === 'mark' ? 16 : 3.5) / this.z, p: this.tool === 'pen' || this.tool === 'mark' ? [p] : [p, p] };
                this.shapes.push(this.cur);
                this.draw();
                return;
            }
            this.drag = { x: e.clientX - this.x, y: e.clientY - this.y, sx: e.clientX, sy: e.clientY };
            this.moved = false;
            stage.classList.add('drag');
        });
        stage.addEventListener('pointermove', e => {
            if (this.touch.has(e.pointerId)) this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.pinch && this.touch.size >= 2) {
                const p = pinchOf();
                // сдвиг вместе с пальцами, масштаб — по расстоянию между ними
                this.x += p.mx - this.pinch.mx;
                this.y += p.my - this.pinch.my;
                this.pinch.mx = p.mx;
                this.pinch.my = p.my;
                const z = Math.min(8, this.pinch.z0 * (p.d / this.pinch.d0));
                if (z > this.fitZ) {
                    this.x = p.mx - ((p.mx - this.x) * z) / this.z;
                    this.y = p.my - ((p.my - this.y) * z) / this.z;
                    this.z = z;
                }
                this.apply();
                return;
            }
            if (this.touch.size > 1) return;
            if (this.cur) {
                const p = this.pt(e),
                    pts = this.cur.p;
                if (pts.length === 2 && (this.cur.t === 'rect' || this.cur.t === 'arrow' || this.cur.t === 'mosaic')) pts[1] = p;
                else {
                    const l = pts[pts.length - 1];
                    if (Math.hypot(p[0] - l[0], p[1] - l[1]) * this.z < 2) return;
                    pts.push(p);
                }
                this.draw();
                return;
            }
            if (!this.drag) return;
            if (Math.abs(e.clientX - this.drag.sx) + Math.abs(e.clientY - this.drag.sy) > 4) this.moved = true;
            this.x = e.clientX - this.drag.x;
            this.y = e.clientY - this.drag.y;
            this.apply();
        });
        const up = e => {
            this.touch.delete(e.pointerId);
            if (this.pinch) {
                if (this.touch.size < 2) {
                    this.pinch = null;
                    // отпустили щипок меньше исходного размера — фото снова целиком и по центру
                    if (this.z <= this.fitZ * 1.02) this.fit(true);
                    setTimeout(() => (this.moved = false), 0);
                }
                return;
            }
            if (this.cur) {
                const s = this.cur;
                this.cur = null;
                // случайный клик без движения — не пометка
                const [a, b] = [s.p[0], s.p[s.p.length - 1]];
                if (s.p.length < 2 || Math.hypot(a[0] - b[0], a[1] - b[1]) * this.z < 3) {
                    if (s.t === 'pen' || s.t === 'mark') s.p.push([a[0] + 0.01, a[1]]);
                    else {
                        this.shapes.pop();
                        this.hist.pop();
                    }
                }
                this.draw();
                this.save();
                return;
            }
            this.drag = null;
            stage.classList.remove('drag');
            setTimeout(() => (this.moved = false), 0);
        };
        stage.addEventListener('pointerup', up);
        stage.addEventListener('pointercancel', up);
        const ta = this.$('textarea');
        ta.addEventListener('input', U.debounce(() => this.save(), 300));
        this.onKey = e => {
            // печатаешь в заметке или подписи — клавиши твои
            const typing = e.composedPath().some(n => n && (n.tagName === 'TEXTAREA' || n.tagName === 'INPUT'));
            if (typing) {
                // Esc в заметке только снимает фокус и не закрывает окна скрипта
                if (e.key === 'Escape' && e.composedPath()[0] === ta) {
                    ta.blur();
                    e.stopPropagation();
                }
                return;
            }
            const k = (e.key || '').toLowerCase();
            const keys = { v: 'move', м: 'move', p: 'pen', з: 'pen', m: 'mark', ь: 'mark', r: 'rect', к: 'rect', a: 'arrow', ф: 'arrow', t: 'text', е: 'text', b: 'mosaic', и: 'mosaic' };
            if (e.key === 'Escape') this.close();
            else if (e.key === 'ArrowLeft') this.act('prev');
            else if (e.key === 'ArrowRight') this.act('next');
            else if (e.key === '0' && !e.ctrlKey && !e.metaKey && !e.altKey) this.fit(true);
            else if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'я')) this.act('undo');
            else if (!e.ctrlKey && !e.metaKey && !e.altKey && keys[k]) this.setTool(keys[k]);
            else return;
            e.preventDefault();
            e.stopPropagation();
        };
        // окно изменилось (на телефоне — открылась клавиатура): приближенное фото не сбрасываем
        this.onResize = U.debounce(() => {
            if (!this.img || !this.img.naturalWidth) return;
            const wasFit = this.z <= this.fitZ * 1.01;
            const w = this.img.naturalWidth,
                h = this.img.naturalHeight;
            if (wasFit) return this.fit();
            this.fitZ = Math.min(1, (innerWidth - 120) / w, (innerHeight - 170) / h);
        }, 120);
        addEventListener('keydown', this.onKey, true);
        addEventListener('resize', this.onResize);
        this.setTool(this.tool);
        this.setColor(this.color);
        this.show();
    },
    setTool(t) {
        this.tool = t;
        if (!this.host) return;
        this.$('.tools').querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
        const st = this.$('.stage');
        st.classList.toggle('draw', t !== 'move' && t !== 'text');
        st.classList.toggle('type', t === 'text');
    },
    setColor(c) {
        this.color = c;
        if (!this.host) return;
        this.$('.tools').querySelectorAll('[data-color]').forEach(b => b.classList.toggle('on', b.dataset.color === c));
    },
    // точка экрана → точка на фото (пометки живут в координатах фото и масштабируются вместе с ним)
    pt(e) {
        return [+((e.clientX - this.x) / this.z).toFixed(1), +((e.clientY - this.y) / this.z).toFixed(1)];
    },
    // подпись: поле ввода прямо на фото, Enter — готово, Esc — отмена
    textAt(e) {
        e.preventDefault();
        const old = this.$('.tin');
        if (old) return old.blur();
        const p = this.pt(e);
        const size = 22 / this.z;
        const inp = document.createElement('input');
        inp.className = 'tin';
        inp.style.left = e.clientX + 'px';
        inp.style.top = e.clientY - 16 + 'px';
        inp.style.color = this.color;
        inp.placeholder = 'Подпись…';
        this.$('.bg').appendChild(inp);
        let done = false;
        const finish = keep => {
            if (done) return;
            done = true;
            const v = inp.value.trim();
            inp.remove();
            if (!keep || !v) return;
            this.remember();
            this.shapes.push({ t: 'text', c: this.color, s: size, p: [[p[0], +(p[1] + size * 0.35).toFixed(1)]], v: v.slice(0, 200) });
            this.draw();
            this.save();
        };
        inp.addEventListener('keydown', k => {
            if (k.key === 'Enter') finish(true);
            else if (k.key === 'Escape') finish(false);
        });
        inp.addEventListener('blur', () => finish(true));
        setTimeout(() => inp.focus(), 0);
    },
    draw() {
        const svg = this.svg;
        if (!svg || !this.img.naturalWidth) return;
        const w = this.img.naturalWidth,
            h = this.img.naturalHeight;
        svg.setAttribute('width', w);
        svg.setAttribute('height', h);
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        const line = s => `fill="none" stroke="${s.c}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"`;
        const src = String(this.img.currentSrc || this.img.src || '').replace(/"/g, '&quot;');
        svg.innerHTML = this.shapes
            .map((s, i) => {
                const live = s === this.cur;
                const c = /^#[0-9a-f]{6}$/i.test(s.c) ? s.c : '#ff4d4f';
                s = { ...s, c, w: +s.w || 3 };
                const P = s.p || [];
                if (s.t === 'pen' || s.t === 'mark')
                    return `<path d="M${P.map(q => q.join(' ')).join('L')}" ${line(s)}${s.t === 'mark' ? ' opacity=".38"' : ''}/>`;
                if (P.length < 2 && s.t !== 'text') return '';
                if (s.t === 'rect') {
                    const [a, b] = P;
                    return `<rect x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(a[0] - b[0])}" height="${Math.abs(a[1] - b[1])}" rx="${s.w}" ${line(s)}/>`;
                }
                if (s.t === 'arrow') {
                    const [a, b] = P;
                    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]),
                        L = s.w * 5;
                    const h1 = [b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45)],
                        h2 = [b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)];
                    return `<path d="M${a.join(' ')}L${b.join(' ')}M${h1.join(' ')}L${b.join(' ')}L${h2.join(' ')}" ${line(s)}/>`;
                }
                // мозаика: та же картинка, обрезанная по области, через фильтр «пиксели» (картинка не меняется — это слой поверх)
                if (s.t === 'mosaic') {
                    const [a, b] = P;
                    const x = Math.max(0, Math.min(a[0], b[0])),
                        y = Math.max(0, Math.min(a[1], b[1])),
                        rw = Math.min(w, Math.max(a[0], b[0])) - x,
                        rh = Math.min(h, Math.max(a[1], b[1])) - y;
                    if (rw < 2 || rh < 2 || !src) return '';
                    // размер «пикселя» — от размера области: большая — крупные квадраты, маленькая — мелкие
                    const S = Math.max(4, Math.min(64, Math.round(Math.min(rw, rh) / 9)));
                    // сначала размываем (цвет квадрата — средний по нему, как в редакторах скриншотов), потом берём по точке на квадрат
                    return `<defs><clipPath id="vdm${i}"><rect x="${x}" y="${y}" width="${rw}" height="${rh}"/></clipPath>
                        <filter id="vdp${i}" x="${x - S}" y="${y - S}" width="${rw + 2 * S}" height="${rh + 2 * S}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="${S / 2.5}" result="b"/>
                        <feFlood x="${x + S / 2}" y="${y + S / 2}" width="1" height="1"/><feComposite width="${S}" height="${S}"/><feTile result="a"/>
                        <feComposite in="b" in2="a" operator="in"/><feMorphology operator="dilate" radius="${S / 2}"/></filter></defs>
                        <g clip-path="url(#vdm${i})"><image href="${src}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" filter="url(#vdp${i})"/></g>${
                            live ? `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="none" stroke="#fff" stroke-width="${1.5 / this.z}" stroke-dasharray="${6 / this.z} ${4 / this.z}"/>` : ''
                        }`;
                }
                if (s.t === 'text' && P[0])
                    return `<text x="${P[0][0]}" y="${P[0][1]}" font-size="${+s.s || 22}" font-weight="700" font-family="Segoe UI,system-ui,sans-serif" fill="${c}" stroke="rgba(0,0,0,.75)" stroke-width="${(+s.s || 22) * 0.16}" paint-order="stroke" stroke-linejoin="round">${U.esc(String(s.v || ''))}</text>`;
                return '';
            })
            .join('');
        this.$('[data-a="undo"]').disabled = !this.hist.length;
        this.$('[data-a="clear"]').disabled = !this.shapes.length;
    },
    // пометки хранятся по ссылке на фото: открыл тот же скрин позже — они на месте
    key() {
        return String(this.urls[this.i] || '').slice(0, 300);
    },
    load() {
        const all = Store.get('photoNotes', {}) || {};
        const d = all[this.key()] || {};
        this.shapes = Array.isArray(d.s) ? d.s : [];
        this.hist = [];
        const ta = this.$('textarea');
        ta.value = d.n || '';
        this.$('.note').classList.toggle('show', !!d.n);
        this.$('[data-a="note"]').classList.toggle('on', !!d.n);
    },
    save() {
        if (!this.host) return;
        const all = Store.get('photoNotes', {}) || {};
        const n = this.$('textarea').value;
        const k = this.key();
        if (!this.shapes.length && !n.trim()) delete all[k];
        else all[k] = { s: this.shapes, n, t: Date.now() };
        // храним последние 150 фото с пометками
        const keys = Object.keys(all);
        if (keys.length > 150)
            keys.sort((a, b) => (all[a].t || 0) - (all[b].t || 0))
                .slice(0, keys.length - 150)
                .forEach(x => delete all[x]);
        Store.set('photoNotes', all);
    },
    remember() {
        this.hist.push(JSON.stringify(this.shapes));
        if (this.hist.length > 60) this.hist.shift();
    },
    async show() {
        const n = this.urls.length,
            href = this.urls[this.i];
        this.counter();
        let host = '';
        try {
            host = new URL(href).hostname.replace(/^www\./, '');
        } catch {
            /* ignore */
        }
        this.$('.src').textContent = host;
        const tin = this.$('.tin');
        if (tin) tin.blur();
        this.load();
        this.svg.innerHTML = '';
        const msg = this.$('.msg');
        msg.innerHTML = '<div class="spin"></div>';
        msg.style.display = '';
        this.img.style.opacity = this.svg.style.opacity = '0';
        // пока новое фото не загрузилось, рисовать и масштабировать нельзя: пометки легли бы на старое
        this.ready = false;
        this.img.removeAttribute('src');
        const token = (this.token = {});
        const el = [...document.querySelectorAll('a[data-vd-img]')].find(x => this.url(x) === href);
        const src = (el && el.dataset.vdImg) || (await this.resolve(href)) || (await this.probe(this.real(href)));
        if (token !== this.token || !this.img) return;
        this.unvideo();
        if (!src && this.checks.has(href)) return this.checkPage(href, token);
        if (!src) return this.fail(href);
        if (src.startsWith(this.VID)) return this.video(src.slice(this.VID.length), href, token);
        if (src.startsWith(this.EMB)) return this.player(src.slice(this.EMB.length), href, token);
        this.$('.tools').style.display = this.$('.hint').style.display = '';
        this.src = src;
        this.img.onload = () => {
            if (token !== this.token) return;
            msg.style.display = 'none';
            this.ready = true;
            this.img.style.opacity = this.svg.style.opacity = '1';
            this.fit();
            this.draw();
        };
        this.img.onerror = null;
        this.loadTo(this.img, src, () => token === this.token && this.fail(href), token, href);
        // соседние фото грузим заранее — листание без ожидания
        [this.i + 1, this.i - 1].forEach(k => {
            const u = this.urls[(k + n) % n];
            if (n > 1 && u)
                Promise.resolve(this.resolve(u)).then(s => {
                    if (s && !String(s).startsWith(this.VID) && !String(s).startsWith(this.EMB)) new Image().src = s;
                });
        });
    },
    // видео в окне просмотра: со звуком и перемоткой; пометки и масштаб для видео не нужны
    video(vsrc, href, token) {
        const msg = this.$('.msg');
        if (!vsrc) {
            msg.style.display = '';
            msg.innerHTML = 'Это видео — его можно посмотреть только на сайте.<br><br>';
            const b = document.createElement('button');
            b.textContent = 'Открыть видео';
            b.onclick = () => window.open(href, '_blank', 'noopener');
            msg.appendChild(b);
            this.$('.tools').style.display = 'none';
            return;
        }
        const v = document.createElement('video');
        v.className = 'vid';
        v.controls = true;
        v.autoplay = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.setAttribute('referrerpolicy', 'no-referrer');
        v.onloadeddata = () => token === this.token && (msg.style.display = 'none');
        v.onerror = () => {
            if (token !== this.token) return;
            this.unvideo();
            msg.style.display = '';
            msg.innerHTML = 'Не удалось проиграть видео здесь.<br><br>';
            const b = document.createElement('button');
            b.textContent = 'Открыть в новой вкладке';
            b.onclick = () => window.open(href, '_blank', 'noopener');
            msg.appendChild(b);
        };
        v.src = vsrc;
        this.src = vsrc;
        this.$('.tools').style.display = this.$('.hint').style.display = 'none';
        this.$('.zoom').textContent = '';
        this.$('.stage').appendChild(v);
        this.vid = v;
    },
    // плеер сайта во фрейме; если сайт не даёт встроить — кнопка «Открыть на сайте» всегда под рукой
    player(url, href, token) {
        const msg = this.$('.msg');
        const tall = url.endsWith('#tall');
        const f = document.createElement('iframe');
        f.className = 'vid emb' + (tall ? ' tall' : '');
        f.src = url.replace(/#tall$/, '');
        f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
        f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        f.onload = () => token === this.token && (msg.style.display = 'none');
        const open = document.createElement('button');
        open.className = 'embopen';
        open.textContent = 'Открыть на сайте';
        open.onclick = () => window.open(href, '_blank', 'noopener');
        this.src = href;
        this.$('.tools').style.display = this.$('.hint').style.display = 'none';
        this.$('.zoom').textContent = '';
        const box = document.createElement('div');
        box.className = 'embbox';
        box.append(f, open);
        this.$('.stage').appendChild(box);
        this.vid = box;
    },
    unvideo() {
        if (!this.vid) return;
        try {
            if (this.vid.pause) this.vid.pause();
            this.vid.removeAttribute('src');
            if (this.vid.load) this.vid.load();
        } catch {
            /* ignore */
        }
        this.vid.remove();
        this.vid = null;
    },
    checks: new Set(),
    // хостинг просит пройти проверку браузера: открыть ссылку, а по возвращении на вкладку — загрузить снова
    checkPage(href, token) {
        const msg = this.$('.msg');
        msg.style.display = '';
        msg.innerHTML = 'Сайт проверяет браузер.<br>Открой ссылку один раз — потом фото будет видно здесь.<br><br>';
        const b = document.createElement('button');
        b.textContent = 'Открыть ссылку';
        b.onclick = () => {
            window.open(href, '_blank', 'noopener');
            const back = () => {
                if (document.hidden) return;
                document.removeEventListener('visibilitychange', back);
                window.removeEventListener('focus', back);
                if (token === this.token && this.img) this.show();
            };
            setTimeout(() => {
                document.addEventListener('visibilitychange', back);
                window.addEventListener('focus', back);
            }, 500);
        };
        msg.appendChild(b);
    },
    fail(href) {
        const msg = this.$('.msg');
        msg.style.display = '';
        msg.innerHTML = 'Не удалось показать фото.<br><br>';
        const b = document.createElement('button');
        b.textContent = 'Открыть фото';
        b.onclick = () => window.open(href, '_blank', 'noopener');
        msg.appendChild(b);
    },
    // фото целиком и по центру; smooth — плавно, когда возвращаем из неудачного положения
    fit(smooth) {
        if (!this.img || !this.ready) return;
        const w = this.img.naturalWidth,
            h = this.img.naturalHeight;
        this.fitZ = Math.min(1, (innerWidth - 120) / w, (innerHeight - 170) / h);
        this.z = this.fitZ;
        this.x = (innerWidth - w * this.z) / 2;
        this.y = (innerHeight - h * this.z) / 2;
        if (smooth) {
            const bg = this.$('.bg');
            bg.classList.add('snap');
            clearTimeout(this._snap);
            this._snap = setTimeout(() => bg.classList.remove('snap'), 260);
        }
        this.apply();
    },
    zoomAt(z, cx, cy, exact) {
        if (!this.img || !this.img.naturalWidth) return;
        // отдалил до исходного размера и дальше — фото само встаёт по центру
        if (z <= this.fitZ * 1.001) return this.fit(true);
        z = Math.min(exact ? z : 8, z);
        this.x = cx - ((cx - this.x) * z) / this.z;
        this.y = cy - ((cy - this.y) * z) / this.z;
        this.z = z;
        this.apply();
    },
    apply() {
        const t = `translate(${this.x}px,${this.y}px) scale(${this.z})`;
        this.img.style.width = this.img.naturalWidth + 'px';
        this.img.style.transform = this.svg.style.transform = t;
        this.$('.zoom').textContent = Math.round(this.z * 100) + '%';
    },
    act(a) {
        const n = this.urls.length;
        if (a === 'x') this.close();
        else if (a === 'fit') this.fit(true);
        else if (a === 'tab') window.open(String(this.urls[this.i]).split(this.AL)[0], '_blank', 'noopener');
        else if (a === 'copy') {
            navigator.clipboard.writeText(String(this.urls[this.i]).split(this.AL)[0]).then(
                () => toast('Ссылка скопирована'),
                () => toast('Не удалось скопировать', 'err')
            );
        } else if (a === 'undo') {
            if (!this.hist.length) return;
            this.shapes = JSON.parse(this.hist.pop());
            this.draw();
            this.save();
        } else if (a === 'clear') {
            if (!this.shapes.length) return;
            this.remember();
            this.shapes = [];
            this.draw();
            this.save();
            toast('Пометки стёрты. Вернуть — Ctrl+Z', 'info');
        } else if (a === 'note') {
            const box = this.$('.note');
            const on = !box.classList.contains('show');
            box.classList.toggle('show', on);
            this.$('[data-a="note"]').classList.toggle('on', on);
            if (on) this.$('textarea').focus();
        } else if ((a === 'prev' || a === 'next') && n > 1) {
            const tin = this.$('.tin');
            if (tin) tin.blur();
            this.save();
            this.i = (this.i + (a === 'next' ? 1 : -1) + n) % n;
            this.show();
        }
    },
    close() {
        if (!this.host) return;
        const tin = this.$('.tin');
        if (tin) tin.blur();
        this.save();
        removeEventListener('keydown', this.onKey, true);
        removeEventListener('resize', this.onResize);
        this.unvideo();
        this.host.remove();
        this.host = this.img = this.svg = null;
        this.token = null;
    }
};

// страница «Пожалуйста, будьте осторожны!» перед внешней ссылкой: сразу переходим по ссылке, без 30 секунд ожидания
const LeaveSkip = {
    done: false,
    // только настоящая страница-переходник форума (/redirect?to=…), а не любой пост с такими словами
    onPage() {
        return /^\/(redirect|proxy\.php|goto|link)(\/|$|\?)/i.test(location.pathname) || /^\/redirect/i.test(location.pathname);
    },
    // адрес перехода — из параметра страницы (to=… обычный или в base64), не из текста
    target() {
        const q = new URLSearchParams(location.search);
        for (const k of ['to', 'url', 'link']) {
            const v = q.get(k);
            if (!v) continue;
            if (/^https?:\/\//i.test(v)) return v;
            try {
                const d = atob(v.replace(/-/g, '+').replace(/_/g, '/'));
                if (/^https?:\/\/\S+$/i.test(d)) return d;
            } catch {
                /* не base64 */
            }
        }
        return null;
    },
    // кнопка «Перейти на сайт» — в основном блоке страницы
    button() {
        const box = document.querySelector('.p-body-main, .p-body, main') || document.body;
        if (!box) return null;
        for (const el of box.querySelectorAll('a, button, [role="button"], .button, input[type="button"], input[type="submit"]'))
            if (/перейти\s+на\s+сайт/i.test(el.textContent || el.value || '')) return el;
        return null;
    },
    tryPass() {
        if (this.done || !document.body) return false;
        const url = this.target();
        const btn = this.button();
        if (!url && !btn) return false;
        this.done = true;
        if (btn) {
            // нажимаем кнопку сами — как будто нажал ты; скрипт форума может повесить обработчик позже — жмём ещё раз
            const press = () => {
                const b = this.button();
                if (b) b.click();
            };
            press();
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', press, { once: true });
            addEventListener('load', press, { once: true });
            [150, 400].forEach(t => setTimeout(press, t));
        }
        // кнопка не увела со страницы — переходим по адресу из параметра или кнопки
        setTimeout(
            () => {
                const href = url || (btn && btn.getAttribute && btn.getAttribute('href'));
                if (href && /^https?:\/\//i.test(href)) location.replace(href);
            },
            btn ? 900 : 0
        );
        return true;
    },
    start() {
        if (!Settings.get().skipLeave || !this.onPage()) return;
        if (this.tryPass()) return;
        // страница ещё грузится — ловим кнопку, как только она появится
        const mo = new MutationObserver(() => this.tryPass() && mo.disconnect());
        mo.observe(document.documentElement, { childList: true, subtree: true });
        setTimeout(() => mo.disconnect(), 15000);
    }
};
LeaveSkip.start();

// карточки ссылок (превью сайтов) с «кракозябрами» вида «ÐÑÐ¾…»: текст в UTF-8 прочитан как Windows-1252 — перекодируем
const Mojibake = {
    CP: { 0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x2c6: 0x88, 0x2030: 0x89, 0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2dc: 0x98, 0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f },
    fix(s) {
        if (!/[ÐÑ][\u0080-ÿŒ-™]/.test(s)) return s;
        const bytes = [];
        for (const ch of s) {
            const c = ch.codePointAt(0);
            if (c < 0x100) bytes.push(c);
            else if (this.CP[c] !== undefined) bytes.push(this.CP[c]);
            else return s;
        }
        try {
            const out = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
            return /[а-яё]/i.test(out) ? out : s;
        } catch {
            return s;
        }
    },
    scan() {
        document.querySelectorAll('.bbCodeBlock--unfurl .contentRow-header a, .bbCodeBlock--unfurl .contentRow-snippet, .bbCodeBlock--unfurl .contentRow-header').forEach(el => {
            el.childNodes.forEach(n => {
                if (n.nodeType === 3 && n.nodeValue) {
                    const v = this.fix(n.nodeValue);
                    if (v !== n.nodeValue) n.nodeValue = v;
                }
            });
        });
    },
    start() {
        this.scan();
        new MutationObserver(U.debounce(() => this.scan(), 500)).observe(document.body, { childList: true, subtree: true });
    }
};

// сайт логов (logs.blackrussia.online): там VERDICT только оформляет страницу темой из своих настроек
// и отвечает отдельному скрипту «VERDICT Логи» — без VERDICT тот не запускается
const IS_LOGS = location.hostname === 'logs.blackrussia.online';

// оформление сайта логов (Bootstrap + Vue): прозрачные панели поверх фона VERDICT, цвета темы
function logsCss(s) {
    const t = s.theme,
        C = k => Colors.get(s, k);
    const glass = Math.round(t.glass * 100);
    // размытие под панелями на сайте логов отключено — с длинной таблицей оно тормозит прокрутку
    const blur = '';
    return `
:root { --vd-acc: ${s.accent}; --vd-acc2: ${C('accent2')}; --vd-head: ${C('header')}; --vd-block: ${C('blocks')}; --vd-border: ${C('border')};
  --vd-glass: color-mix(in srgb, var(--vd-block) ${glass}%, transparent); --vd-line: color-mix(in srgb, var(--vd-border) ${Colors.auto(s, 'border') ? 12 : 40}%, transparent); }
#vd-wall::after { content: ""; position: absolute; inset: 0; z-index: 2; background: linear-gradient(180deg, rgba(5,6,9,${Math.min(0.95, t.dim + 0.15)}), rgba(5,6,9,${Math.min(0.95, t.dim + 0.05)}) 30%, rgba(5,6,9,${Math.min(0.95, t.dim + 0.2)})); }
html { background: #07080b !important; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--vd-acc) 55%, transparent) transparent; }
:root { color-scheme: dark; }
* { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--vd-acc) 55%, transparent) transparent; }
body, #app, #game-logs-app, .bg-dark, main, .container-fluid, #content-placeholder { background-color: transparent !important; }
#content-placeholder { background-image: none !important; }
body { color: #e4e6eb !important; }
::selection { background: color-mix(in srgb, var(--vd-acc) 78%, #1a1b20) !important; color: #fff !important; }
/* шапка */
nav.navbar, .navbar.bg-dark { background: color-mix(in srgb, var(--vd-head) 88%, transparent) !important; border-bottom: 1px solid color-mix(in srgb, var(--vd-acc) 35%, transparent) !important; ${blur} }
.navbar-brand { color: #fff !important; font-weight: 800; letter-spacing: .02em; }
.navbar .nav-link { color: #d6d8de !important; }
.navbar .nav-link:hover { color: var(--vd-acc) !important; }
h1, h2, h3, h4, h5, h6 { color: #fff !important; text-shadow: 0 0 22px color-mix(in srgb, var(--vd-acc) 45%, transparent) !important; }
/* панель фильтров и окна */
#log-filter-section, #log-filter, .card, .modal-content, .dropdown-menu, .offcanvas {
  background: var(--vd-glass) !important; border: 1px solid var(--vd-line) !important; border-radius: 16px !important; color: #e4e6eb !important; ${blur} }
.modal-header, .modal-footer { border-color: var(--vd-line) !important; }
/* без размытия всплывающие меню и окна — почти сплошные, иначе сквозь них видно таблицу */
.dropdown-menu, .modal-content, .offcanvas { background: color-mix(in srgb, var(--vd-block) 92%, #0b0c10) !important; }
/* окна «Помощь»: текст светлый, примеры с % — отдельными плашками */
.modal-body { color: #d6d8de !important; line-height: 1.55; }
.modal-body strong, .modal-body b { display: inline-block; padding: 1px 8px; border-radius: 7px; font: 600 13px/1.5 ui-monospace, Consolas, monospace !important; color: var(--vd-acc) !important;
  background: color-mix(in srgb, var(--vd-acc) 14%, transparent) !important; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--vd-acc) 35%, transparent); }
.modal-body em, .modal-body i { color: #fff !important; }
.modal-body a { color: var(--vd-acc) !important; text-decoration-style: dotted !important; }
.modal-body li::marker { color: var(--vd-acc); }
.modal-title { display: flex; align-items: center; gap: 8px; }
.btn-close { filter: invert(1) grayscale(1) brightness(1.6); opacity: .7; }
.btn-close:hover { opacity: 1; }
.tooltip-inner { background: #15171c !important; color: #e4e6eb !important; border: 1px solid var(--vd-line); border-radius: 9px !important; }
/* подсказки ника под полем — тёмные, как остальное */
.autoComplete_wrapper > ul { background: color-mix(in srgb, var(--vd-block) 96%, #0b0c10) !important; border: 1px solid var(--vd-line) !important; border-radius: 10px !important; box-shadow: 0 12px 28px rgba(0,0,0,.5) !important; }
.autoComplete_wrapper > ul > li { background: transparent !important; color: #e4e6eb !important; }
.autoComplete_wrapper > ul > li mark { color: var(--vd-acc) !important; background: transparent !important; font-weight: 700; }
html body div.autoComplete_wrapper > ul > li[aria-selected="true"][aria-selected] { color: #14110a !important; }
html body .autoComplete_wrapper > ul > li[aria-selected="true"] mark { color: inherit !important; text-decoration: underline; }
/* панель фильтров — отдельная карточка с отступом от краёв и тенью; размер и сворачивание — как у сайта (отступ — прозрачной рамкой) */
#log-filter-section { box-sizing: border-box !important; border: 12px solid transparent !important; background: color-mix(in srgb, var(--vd-block) 94%, #07080b) padding-box !important; background-clip: padding-box !important;
  border-radius: 30px !important;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--vd-acc) 30%, transparent), inset 0 1px 0 rgba(255,255,255,.06) !important; }
#log-filter { background: transparent !important; border: 0 !important; border-radius: 0 !important; position: relative; }
#log-filter .close-btn { top: 10px !important; right: 10px !important; width: 32px !important; height: 32px !important; padding: 0 !important; display: grid; place-items: center; border-radius: 9px !important;
  background: rgba(255,255,255,.06) !important; border: 1px solid var(--vd-line) !important; color: #d6d8de !important; }
#log-filter .close-btn:hover { background: color-mix(in srgb, var(--vd-acc) 30%, transparent) !important; color: #fff !important; }
#log-filter .close-btn i { line-height: 1; }
#log-filter-heading { margin-bottom: 12px !important; }
#log-filter .vdl-dates { justify-content: center; }
/* вся ширина экрана под таблицу (сайт ограничивает 1600px) */
#logs { max-width: none !important; }
/* панель фильтров — постоянной ширины, иначе её растягивают строки быстрых кнопок */
#log-filter-section { flex: 0 1 var(--vdl-fw, 390px) !important; width: var(--vdl-fw, 390px) !important; max-width: var(--vdl-fw, 390px) !important; min-width: 300px !important; }
/* таблица держит свою ширину, панель ужимается до 300px — за край экрана не уезжает */
#logs-section { flex: 1 1 0 !important; }
#log-filter .main-btns .btn { white-space: nowrap; padding-left: 8px !important; padding-right: 8px !important; }
#log-table tr.second-row td { overflow-wrap: anywhere; }
#log-table tr.first-row td:nth-child(2), #log-table tr.first-row td:nth-child(8), #log-table tr.first-row td:nth-child(9) { white-space: nowrap; }
@media (max-width: 1599.98px) {
  #log-table { font-size: 13px; }
  #log-table thead th { white-space: normal !important; padding: 8px 6px !important; font-size: 12px !important; }
  #log-table td { padding: 6px 5px; }
}
@media (max-width: 1365.98px) {
  #log-table tr.first-row td:nth-child(2) { white-space: normal; }
  .vdl-uuidv { max-width: 64px; }
}
#log-filter-section .vdl-fx, #log-filter-section .vdl-dates { min-width: 0; max-width: 100%; }
.form-label, label { color: rgba(232,234,238,.72) !important; font-size: 12.5px !important; font-weight: 600 !important; margin: 8px 0 4px !important; }
#log-filter .input-group-text { min-width: 56px; justify-content: center; }
#log-filter textarea { min-height: 38px !important; }
#log-filter .main-btns { display: flex !important; gap: 10px !important; }
#log-filter .main-btns .btn { flex: 1; height: 38px; border-radius: 10px !important; }
.form-control, .form-select, .input-group-text, .dp__input, .autoComplete_wrapper > input, textarea, select {
  background-color: rgba(0,0,0,.35) !important; color: #e8eaee !important; border: 1px solid var(--vd-line) !important; border-radius: 10px !important; }
/* раскрытый список нативного <select> (категория и пр.): тёмный фон вместо белого, выбранный пункт — акцент */
select option, select optgroup, option, optgroup { background-color: #14161c !important; color: #e8eaee !important; }
option:checked, option:hover, option:focus { background: var(--vd-acc) !important; color: #14110a !important; }
.form-control::placeholder, .dp__input::placeholder { color: rgba(228,230,235,.4) !important; }
.form-control:focus, .form-select:focus, .dp__input:focus { border-color: var(--vd-acc) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--vd-acc) 25%, transparent) !important; }
.btn-primary, .btn-success { background: var(--vd-acc) !important; border-color: var(--vd-acc) !important; color: #14110a !important; font-weight: 700 !important; }
.btn-outline-light, .btn-secondary { border-color: var(--vd-line) !important; background: rgba(255,255,255,.06) !important; color: #e4e6eb !important; }
.dropdown-item { color: #e4e6eb !important; }
.dropdown-item:hover, .dropdown-item.active { background: color-mix(in srgb, var(--vd-acc) 30%, transparent) !important; }
/* таблица логов: строка записи — стекло, строка с описанием — темнее */
#log-table, .table { --bs-table-bg: transparent; --bs-table-color: #e4e6eb; --bs-table-striped-bg: transparent; --bs-table-striped-color: #e4e6eb; --bs-table-accent-bg: transparent; --bs-table-hover-bg: transparent; --bs-table-active-bg: transparent; background: transparent !important; color: #e4e6eb !important; border-collapse: separate !important; border-spacing: 0 !important; }
/* строки без ожидаемых классов не должны оставаться светлыми (дефолт Bootstrap) */
#log-table tbody td, .table tbody td { background-color: rgba(0,0,0,.3); }
/* Bootstrap 5.3 заливает ячейки через inset box-shadow поверх фона — иначе строки остаются светлыми */
#log-table td, #log-table th, .table td, .table th { box-shadow: none !important; --bs-table-bg-type: transparent; --bs-table-bg-state: transparent; }
#log-table td, #log-table th { border-left-color: transparent !important; border-right-color: rgba(255,255,255,.07) !important; }
#log-table thead th { white-space: nowrap; font-size: 13px !important; font-weight: 700 !important; letter-spacing: .02em; padding: 12px 8px !important; }
#log-table thead th i, #log-table thead th svg, #log-table thead th [class*="bi-"] { color: var(--vd-acc) !important; opacity: .75; margin-left: 4px; }
#log-table thead th, .table thead th { background: linear-gradient(color-mix(in srgb, var(--vd-acc) 7%, transparent), color-mix(in srgb, var(--vd-acc) 7%, transparent)), color-mix(in srgb, var(--vd-block, #15171d) 25%, #0a0b10) !important; color: #eef0f4 !important; border-bottom: 1px solid color-mix(in srgb, var(--vd-acc) 45%, transparent) !important; }
#log-table tr.first-row td { background: linear-gradient(rgba(8,9,13,.42), rgba(8,9,13,.42)), var(--vd-glass) !important; border-top: 1px solid var(--vd-line) !important; border-bottom: 0 !important; }
#log-table tr.second-row td { background: rgba(0,0,0,.32) !important; border-bottom: 1px solid var(--vd-line) !important; color: #cfd2d8 !important; }
#log-table tr.first-row:hover td { background: color-mix(in srgb, var(--vd-acc) 16%, var(--vd-glass)) !important; }
.td-category a { color: color-mix(in srgb, var(--vd-acc2) 70%, #fff) !important; font-style: normal !important; }
.td-player-name a { color: color-mix(in srgb, var(--vd-acc) 70%, #fff) !important; }
.pagination .page-link { background: var(--vd-glass) !important; border-color: var(--vd-line) !important; color: #e4e6eb !important; }
.pagination .active .page-link { background: var(--vd-acc) !important; border-color: var(--vd-acc) !important; color: #14110a !important; }
::-webkit-scrollbar { width: 9px; height: 9px; }
::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--vd-acc) 50%, transparent); border-radius: 9px; border: 2px solid transparent; background-clip: content-box; }
`;
}

// «VERDICT Логи» спрашивает, есть ли VERDICT, и получает то, что ему нужно: версию, id доступа и цвета темы
const Bridge = {
    _lid: null,
    // id для доступа к логам: из id установки, но не он сам — страница видит эти события
    async lid() {
        if (this._lid) return this._lid;
        const data = new TextEncoder().encode(Mail.uid() + ':verdict-logs');
        const buf = await crypto.subtle.digest('SHA-256', data);
        this._lid = [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
        return this._lid;
    },
    start() {
        document.documentElement.dataset.verdict = BRAND.version;
        document.addEventListener('verdict:ping', async () => {
            const s = Settings.get();
            let lid = '';
            try {
                lid = await this.lid();
            } catch {
                /* без crypto.subtle (не https) — без id */
            }
            const detail = JSON.stringify({
                v: BRAND.version,
                lid,
                nick: IS_LOGS ? '' : Page.me(),
                accent: s.accent,
                accent2: Colors.get(s, 'accent2'),
                menuGlass: s.theme.menuGlass
            });
            document.dispatchEvent(new CustomEvent('verdict:pong', { detail }));
        });
        // «VERDICT Логи» сообщает свою версию — в «О скрипте» появляется проверка его обновлений
        document.addEventListener('verdict:logs', e => {
            try {
                const d = JSON.parse(e.detail);
                const v = d.v;
                if (/^\d+\.\d+\.\d+$/.test(v) && Store.get('logsVer', '') !== v) Store.set('logsVer', v);
                // какая сборка стоит (полная / только Аналитика / только Админ-действия) — обновлять ту же
                const ed = ['an', 'adm'].includes(d.e) ? d.e : 'full';
                if (Store.get('logsEd', 'full') !== ed) Store.set('logsEd', ed);
            } catch {
                /* чужое событие */
            }
        });
        // «VERDICT Логи» мог запуститься раньше и уже ждать
        document.dispatchEvent(new CustomEvent('verdict:ready'));
    }
};

// версия из шапки .meta.js: два запроса сразу — через кэш GitHub (отвечает мгновенно, но может отставать на минуты)
// и в обход кэша (свежий, но иногда думает по 10+ секунд). Берём свежий, если он успел за 2,5 с, иначе — что есть
function fastVersion(url) {
    const one = u =>
        new Promise(res => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: u,
                timeout: 9000,
                onload: r => {
                    const m = r.status === 200 && /@version\s+([\d.]+)/.exec(String(r.responseText || '').slice(0, 4000));
                    res(m ? { v: m[1] } : { status: r.status });
                },
                onerror: () => res({}),
                ontimeout: () => res({ timeout: true })
            });
        });
    const fresh = one(url + '?t=' + Date.now()),
        cached = one(url);
    return new Promise(res => {
        let done = false;
        const fin = v => !done && ((done = true), res(v));
        fresh.then(r => (r.v ? fin(r) : cached.then(c => fin(c.v ? c : r))));
        setTimeout(() => cached.then(c => c.v && fin(c)), 2500);
    });
}

// обновления «VERDICT Логи»: версия из опубликованной шапки скрипта
const LogsUpdate = {
    BASE: 'https://raw.githubusercontent.com/Jeredpoi/BRr-Logs/main/',
    file() {
        const ed = Store.get('logsEd', 'full');
        return ed === 'an' || ed === 'adm' ? 'verdict-logs-' + ed : 'verdict-logs';
    },
    check() {
        if (typeof GM_xmlhttpRequest !== 'function') return Promise.resolve({ err: 'нет связи' });
        return fastVersion(this.BASE + this.file() + '.meta.js').then(r => (r.v ? r : { err: r.status === 404 ? 'репозиторий закрыт или файла нет' : r.status ? 'ответ ' + r.status : r.timeout ? 'долго не отвечает' : 'нет связи' }));
    },
    install() {
        window.open(this.BASE + this.file() + '.user.js?t=' + Date.now(), '_blank', 'noopener');
    }
};

function bootLogs() {
    safe(() => Bridge.start());
    safe(() => Theme.apply());
    U.ready(() => {
        safe(() => Theme.apply());
        safe(() => Launcher.sync());
        Bus.on('settings', () => safe(() => Theme.apply()));
        document.addEventListener(
            'keydown',
            e => {
                if (!Settings.get().hotkeys) return;
                const k = (e.key || '').toLowerCase();
                if (e.altKey && (k === 'v' || k === 'м' || e.code === 'KeyV')) {
                    e.preventDefault();
                    SettingsUI.open('themes');
                }
            },
            true
        );
    });
}

// «Что нового»: после обновления скрипта при первом открытии форума — окно со списком изменений
const CHANGES = [
    [
        '1.11.90',
        ['Автограф: новые шаблоны — цитаты с авторами и «Словарь», без фраз про игру; переменные {quote}, {author}, {def} для своего текста']
    ],
    [
        '1.11.89',
        ['Свои фоны: при загрузке с компьютера можно выбрать область, у загруженных — кнопка «Выбрать область»', 'Вкладка «Фон» в настройках открывается быстрее']
    ],
    [
        '1.11.88',
        ['Обрезка фото: подсказка под заголовком, точки на рамке подсвечиваются при открытии']
    ],
    [
        '1.11.87',
        ['Отчёт о норме: фото с компьютера (выбор, Ctrl+V, перетаскивание) перед загрузкой можно обрезать — рамка, пропорции 16:9 / 4:3 / 1:1, предпросмотр «Как будет на форуме»']
    ],
    [
        '1.11.86',
        [
            'Правила на ПК всегда выезжают панелью справа — если места мало, ложатся поверх края форума',
            'Пункты правил по теме жалобы подсвечены прямо в списке'
        ]
    ],
    [
        '1.11.85',
        ['Просмотр фото с radikal.host и других сайтов с проверкой браузера: кнопка «Открыть ссылку», после возврата на вкладку фото загружается само']
    ],
    [
        '1.11.84',
        ['Правила: пункты без номера (терминология и др.) в панели справа больше не сжимаются в узкий столбик']
    ],
    [
        '1.11.83',
        [
            'Правила открываются панелью справа, если там есть свободное место, — жалобу и правила видно одновременно',
            'Правила запоминают место и поиск; в жалобе сверху «Подходит:» — пункты по подсказке «Похоже», при первом открытии сразу к нему'
        ]
    ],
    [
        '1.11.82',
        [
            'Кнопка «Правила» в панели ответа и в окне проверки: действующие общие правила, правила биографий, РП-ситуаций и неофициальных организаций — поиск по номеру и слову, копирование пункта'
        ]
    ],
    [
        '1.11.81',
        [
            'Просмотр фото: если хостинг не ответил за 4 секунды — фото грузится через прокси (их теперь несколько, по очереди), об этом видно подпись',
            'Долго грузится — кнопка «Открыть фото»; страницы хостингов (ibb, postimg и др.) тоже открываются через прокси, если сайт закрыт в стране'
        ]
    ],
    [
        '1.11.80',
        [
            'Обращения и статистика идут на сервер разработчика — быстрее; если он недоступен, всё уходит прежним путём'
        ]
    ],
    [
        '1.11.79',
        [
            'Ответ «Упоминание родных — блокировка» переименован в «Оскорбление родных» (бан 7 дней, 3.04); «Упоминание родных» — мут 300 минут'
        ]
    ],
    [
        '1.11.78',
        [
            'Проверка доказательств: удалённое фото на ibb (страница 404 с логотипом) теперь «не открывается», а не «открывается»',
            'Если хостинг долго грузит или закрыт в твоей стране — фото подгружается через прокси картинок (wsrv.nl), и в окне проверки, и в просмотре фото',
            'radikal.host: поддерживается; он проверяет браузер — открой ссылку один раз, дальше скрипт видит фото'
        ]
    ],
    [
        '1.11.77',
        [
            'Проверка доказательств: открывшееся фото сразу видно большой картинкой справа (на телефоне — снизу); нажми на другое фото в списке, чтобы переключить'
        ]
    ],
    [
        '1.11.76',
        [
            '«Похоже» обучено на 333 настоящих жалобах сервера: верный пункт первым — в 214 из 217',
            'Понимает «оск. род.», «сын …», «сирота», оскорбление религии и нации, «нрп обман», «попытка обмана», «стороннее ПО» с опечатками'
        ]
    ],
    [
        '1.11.75',
        [
            '«Похоже» переработано: учитывается заголовок темы, сленг и сокращения (оск, MQ, дм, нрп, сво…), несколько нарушений — несколько подсказок',
            'Оскорбление родных — бан 7 дней, упоминание (MQ, «про м») — мут 300 минут; политика и национальные темы — 3.18',
            'Меньше ложных подсказок: «не оскорблял», ники вроде Mq_Lol и RP-упоминания родных не срабатывают',
            'Сайт логов: шапка таблицы непрозрачная — ники не просвечивают сквозь неё'
        ]
    ],
    [
        '1.11.74',
        [
            'Окно «Переместить темы» и плашка модерации подстраиваются под тему: стекло над фоном, переливы акцента и второго цвета'
        ]
    ],
    [
        '1.11.73',
        [
            'Окно «Переместить темы» в цветах темы: поля столбиком, кнопка «Переместить» всегда видна внизу',
            'Плашка «Темы (N) · Выполнить» — по центру снизу, а не полосой во всю ширину'
        ]
    ],
    [
        '1.11.72',
        [
            '«Переместить темы»: вместо списка из 4000 разделов — поиск и только разделы своего сервера, прокрутка работает во всех браузерах',
            'Какие серверы показывать — в Настройках («Перемещение тем — серверы»: номера или «все»); без выбора раздела тема не переместится'
        ]
    ],
    [
        '1.11.71',
        [
            '«Похоже» точнее: оскорбление родных — блокировка, а не «упоминание»; обмен без полученных вещей — обман; сочетание слов весит больше одного слова',
            'Свои ответы тоже подсказываются: по двум главным словам названия («Оск родных» — если в жалобе рядом «оск…» и «родн…»)',
            'Тайм-коды больше не подсказываются как обязательные; незнакомая ссылка в доказательствах не считается «только скриншотами»'
        ]
    ],
    [
        '1.11.70',
        [
            'Фон-ролик YouTube работает на сайте логов в Firefox (была «Ошибка 153»)'
        ]
    ],
    [
        '1.11.69',
        [
            'Сайт логов: окна «Помощь» стали читаемыми (примеры с % — светлыми плашками), подсказки ника под полем — тёмные'
        ]
    ],
    [
        '1.11.68',
        [
            'Перенос настроек в другой браузер: «О скрипте» → «Перенос настроек» → Экспорт сохраняет всё (настройки, шаблоны, темы, фото) в зашифрованный файл .verdict, Импорт в новом браузере загружает его обратно. Файл открывает только VERDICT',
            'Сайт логов: «Проверить обновления» VERDICT Логи обновляет именно ту сборку, что у тебя стоит'
        ]
    ],
    [
        '1.11.67',
        [
            'Живой фон (YouTube, видео, сцены, дорога) больше не выключается экономным режимом и системной настройкой «меньше анимации»',
            'Firefox: ролик YouTube на фоне показывается, даже если плеер не отвечает; если браузер запретил автозапуск — фон стартует по первому клику',
            'Сайт логов: в узком окне таблица сужается, а панель фильтров больше не уезжает за правый край; тонкие полосы прокрутки и тёмные поля в Firefox'
        ]
    ],
    [
        '1.11.66',
        ['Сайт логов: шапка таблицы в цвет строк — светлый текст, значки сортировки в акценте, выше и крупнее']
    ],
    [
        '1.11.65',
        ['Сайт логов: панель фильтров снова обычной ширины — не наезжает на таблицу; ширину можно менять, потянув за её левый край (двойной клик — как было)']
    ],
    [
        '1.11.64',
        ['Сайт логов: таблица на всю ширину экрана, быстрые даты под заголовком «Фильтры», подписи полей спокойнее, «Применить» и «Сбросить все» одной ширины, тёмный текст на жёлтой кнопке; без белых вертикальных линий, заголовки столбцов в одну строку']
    ],
    [
        '1.11.62',
        ['Сайт логов: панель фильтров — отдельная карточка с отступом от краёв и тенью, кнопка сворачивания не наезжает на даты']
    ],
    [
        '1.11.61',
        ['Сайт логов: живой фон (видео, YouTube, серпантин) теперь и там, как на форуме']
    ],
    [
        '1.11.60',
        ['Телефон: кнопка «›» больше не лежит поверх «Отказано» — ряд вердиктов листается пальцем, у края мягкое затухание']
    ],
    [
        '1.11.59',
        ['Телефон: панель VERDICT снова над полем ответа, а не под ним — редактор форума на телефоне появляется позже, и скрипт теперь сам переставляет панель']
    ],
    [
        '1.11.58',
        ['Телефон: закреплённые разделы встают в строку «Модер.» (она у форума и так закреплена) и больше не перекрывают её; у кого этой строки нет — своя полоса в самом верху, которая не уезжает при прокрутке']
    ],
    [
        '1.11.57',
        ['Телефон: «Закреплённая панель сверху» действительно закреплена — не уезжает при прокрутке, шапка форума встаёт под неё']
    ],
    [
        '1.11.56',
        ['Снятие наказаний: понимает опечатки в виде наказания («преупреждение», «выгавор», «пред»), даты «19.11», «19.11.26», «1911.2026» и время, если подпись пункта разорвана переносом. Если дату не разобрать — пометка «дата с ошибкой» с тем, как написано']
    ],
    [
        '1.11.55',
        ['Должности: у куратора появилось направление «АП» — КАП видит ответы и пометки агентов поддержки (обменник баллов, снятие наказаний), как следящие и ЗКАП; ЗГА и выше видят всё']
    ],
    [
        '1.11.54',
        [
            'Снятие наказаний (для АП): правила — сколько ждать и сколько баллов — скрипт берёт из темы по ссылке в первом сообщении, и в каждой заявке справа пишет «Можно снять: прошло 2 дн. из 1 · 25 баллов», «Рано: прошло 0.9 дн., нужно 2» или «Строгий выговор — только через задание КАП/ЗКАП»',
            'Отдельный шаблон ответов «Снятие наказаний»: «Наказание снято» и отказы — не прошло время, недостаточно баллов, строгий выговор через задание, наказание не найдено, не по форме, повторная заявка'
        ]
    ],
    [
        '1.11.53',
        ['Обменник баллов: в теме обменника — только его ответы, без набора «Жалобы на агентов поддержки» из того же раздела']
    ],
    [
        '1.11.52',
        ['Обменник баллов: баланс больше не склеивается со следующей строкой («85» вместо «853»), товар ищется по пункту «На что хотите обменять» — «Смена Баннера» находит «Смену Баннера/Статуса…», «Иммунитет от предупреждений» — «Иммунитет к предупреждению». Ответы модераторов с цитатой заявки больше не помечаются']
    ],
    [
        '1.11.51',
        ['Телефон: быстрая навигация снова работает — закреплённые разделы отдельной полосой в самом верху страницы, листаются пальцем, группы открываются касанием']
    ],
    [
        '1.11.50',
        [
            'Обменник баллов (для АП): скрипт сам читает цены из первого сообщения темы и в каждой заявке справа пишет «Хватает: нужно 350, есть 450» или «Не хватает 400». Наведи — видно, что посчитано',
            'Ответы для обменника: «Одобрено» и отказы с причиной — недостаточно баллов, неверный баланс, нет в списке, неверная стоимость, не по форме, повторная заявка',
            'Проверка RP-биографий строже: ник в заголовке и в анкете, возраст и год рождения, пол и «родился/родилась», учёба не по возрасту, пустые пункты формы, повторённый текст, капс и латиница в словах, больше сверхспособностей и поводов нарушать правила'
        ]
    ],
    [
        '1.11.49',
        ['Телефон: в темах, где панель свёрнута («нет прав модератора»), кнопка «Норма / доп. репорт» — отдельной строкой во всю ширину, а не за краем экрана']
    ],
    [
        '1.11.48',
        ['Видео YouTube на фоне: два плеера по очереди — следующий запускается заранее невидимым, и в конце ролика они плавно меняются. Кнопки «назад / пауза / вперёд» больше не видны']
    ],
    [
        '1.11.47',
        ['Видео YouTube на фоне: больше не всплывают кнопки плеера («назад», «пауза», «вперёд») — пока ролик подгружается или начинается заново, виден его кадр']
    ],
    [
        '1.11.46',
        ['Темы → Фон → «Свои фоны»: кнопка «Видео YouTube» — вставляешь ссылку, и ролик играет фоном без звука, по кругу, с плавным повтором. Можно крутить только кусок: допиши время, например «ссылка 1:23-1:31»']
    ],
    [
        '1.11.45',
        ['«s1mple — автограф»: ролик не обрывается в конце — плавно гаснет и так же плавно начинается заново']
    ],
    [
        '1.11.44',
        ['Киберспорт: живая тема «s1mple — автограф» — ролик, где s1mple расписывается на камере, идёт фоном без звука и по кругу. Если YouTube не отдаёт видео, остаётся его кадр']
    ],
    [
        '1.11.43',
        [
            '«Серпантин»: видно сами машины — тёмные силуэты с кабиной и стёклами, фары светят на дорогу, стоп-сигналы в пробках; есть фуры с габаритами и мотоциклы',
            'Новые темы с машинами — фото: Lamborghini, Nissan 370Z, BMW M5 и M4, Mercedes, Lancer Evolution, ночная сходка и другие',
            'Новая категория «Киберспорт»: s1mple. Ровные цвета теперь в категории «Однотонные»',
            'Окно VERDICT открывается сразу и после выбора темы: превью фонов рисуются по одному и запоминаются'
        ]
    ],
    [
        '1.11.42',
        [
            'Темы: живые фоны-видео — гроза в горах, ночные города сверху, неон и дождь, северное сияние, звёзды, ночные трассы. Пока ролик грузится, виден его кадр',
            '«Серпантин» ожил: по дороге едут машины, иногда собирается пробка',
            'Рисованные фоны переделаны, у каждой темы свой; новая категория «Простые» — ровный цвет без рисунка',
            'Проверка обновлений VERDICT Логи и форума больше не висит по 10 секунд'
        ]
    ],
    [
        '1.11.41',
        [
            'Проверка обновлений в «О скрипте» быстрее: читается маленький файл с версией, на кнопке видно «Проверяю…»',
            'Телефон: у панели ответов кнопка «›» — видно, что вердикты прокручиваются; просмотр доказательств, отчёт и настройки аккуратнее на узком экране',
            '«Что нового» снова по порядку версий'
        ]
    ],
    [
        '1.11.40',
        ['Визуал: в проверке биографий и RP нарушения и сомнения выделены цветом, основная кнопка — по итогу проверки; в списке ответов названия видны целиком; просмотр доказательств и отчёт удобнее на телефоне']
    ],
    [
        '1.11.39',
        ['Отчёты: заполненное запоминается — открыл окно снова, и ссылки, день и виды работы на месте. После «Вставить» черновик остаётся, после «Отправить» очищается, на следующий день начинается с чистого листа; есть кнопка «Очистить»']
    ],
    [
        '1.11.38',
        ['Отчёты (Норма / Доп. репорт): клик по миниатюре справа от поля открывает фото крупно; стрелками ← → листаются все фото отчёта по порядку, Esc закрывает только просмотр']
    ],
    [
        '1.11.37',
        ['Просмотр доказательств: инструмент «Мозаика» (B) — выделяешь область, и она сразу скрывается пикселями; чем больше область, тем крупнее квадраты. Отменяется, как и другие пометки (Ctrl+Z)']
    ],
    [
        '1.11.36',
        ['Панель с «Одобрено / Отказано» над полем ответа и полоса инструментов редактора — в цвете темы (тёмное стекло), а не серые, даже если тема форума красит их по-своему']
    ],
    [
        '1.11.35',
        ['Раздел определяется по самому разделу темы, а не по родительским: RP-ситуации и организации внутри «RP биографии и …» больше не проверяются как биографии']
    ],
    [
        '1.11.34',
        [
            'Новые разделы: RP-ситуации и неофициальные RP-организации — свои ответы и автопроверка по правилам (форма, название темы, скриншоты, ссылка на материалы, шрифт, состав от 3 человек, госфракции и др.)',
            'Проверка биографий видит фото по ссылкам (imgur, yapx, Диск…): если вложений нет, но есть такие ссылки — жёлтым «скорее всего есть»',
            'Yapx больше не листает чужие картинки со своей страницы; альбомы ImgBB — только фото самого альбома',
            'Подсказки ответов точнее: цитаты чужих сообщений не учитываются, совпадения в «Сути жалобы» и в заголовке ставятся выше'
        ]
    ],
    [
        '1.11.33',
        ['Просмотр доказательств: ссылка на альбом или папку (Яндекс Диск, imgur, ImgBB, Yapx, Google Фото) показывает все фото и видео внутри, а не только обложку — листаются стрелками, вверху «альбом 2/5»']
    ],
    [
        '1.11.32',
        [
            'Длинные темы (обмен баллов и т.п.): нажал «Ответить» или «Цитата» под постом — ответ из панели этому человеку (его ник в приветствии), в панели видно «Ответ: Ник ✕»; панель при этом появляется, даже если прав модератора в теме нет',
            '«Показать» панель в теме без прав модератора запоминается для этой темы',
            'Цитата в поле ответа — в цветах интерфейса, а не светлым блоком'
        ]
    ],
    [
        '1.11.31',
        ['Отчёты: поле, куда грузится фото, больше не может пропасть при вводе в соседнее; файл, брошенный мимо поля, не открывается вместо форума, а встаёт в свободное поле']
    ],
    [
        '1.11.30',
        ['Загрузка фото в отчётах: добавлен хостинг pixhost.to; если не вышло — в сообщении видно, что ответил каждый хостинг']
    ],
    [
        '1.11.29',
        ['Отчёты (Норма / Доп. репорт): скриншот можно не заливать в ВК — вставь его в поле через Ctrl+V, перетащи файл или нажми кнопку загрузки. Скрипт сам зальёт фото на фотохостинг (freeimage.host, запасной — catbox.moe) в исходном качестве и подставит ссылку']
    ],
    [
        '1.11.28',
        ['Скриншоты из ВК в отчётах и в просмотре — в полном размере: раньше ссылка ВК с cs=640x0 давала уменьшенную копию']
    ],
    [
        '1.11.27',
        [
            'Яндекс Диск: фото и видео открываются прямо в окне просмотра (через открытый API Диска), в том числе из папки — первый файл с фото или видео',
            'Облако Mail: файлы по публичной ссылке открываются в окне; Dropbox — сам файл вместо страницы; imgur .gifv — как видео',
            'Встроенный плеер ещё для Vimeo, Dailymotion, Одноклассников, TikTok, Coub, Streamable и клипов/записей Twitch',
            'Новые фотохостинги: pixhost, imagetwist, freeimage.host, imgchest, lensdump, pasteboard, snipboard, imgpile, imagebam, Google Фото, Дзен, sendvid и другие'
        ]
    ],
    [
        '1.11.26',
        ['Просмотр доказательств: добавлен хостинг fotora.ru']
    ],
    [
        '1.11.25',
        [
            'Подсказка «Не по форме» знает форму каждого раздела (жалобы на администрацию, лидеров, игроков, обжалования) и пишет, каких именно пунктов не хватает. Почти уверена — только если нет двух и больше пунктов и ответы не пронумерованы'
        ]
    ],
    [
        '1.11.24',
        [
            'Просмотр доказательств: видео с YouTube (и Shorts, со временем из ссылки), Rutube, VK Видео и Google Диска открываются прямо в окне — встроенным плеером, рядом кнопка «Открыть на сайте»',
            'Новые сайты в просмотре: videovssylku.ru, ibb.co.com, kili.ru, OneDrive, bedrive.ru, screenapp.io, imgfy.ru'
        ]
    ],
    [
        '1.11.23',
        [
            'Норма / доп. репорт: ссылка, вставленная прямо перед «Отправить», больше не теряется; отправка отчёта не меняет статус темы и не попадает в «Мою статистику»; кнопка видна и там, где нет прав модератора',
            'Быстрее: служебная сверка шаблонов — только после обновления скрипта (раньше ~30 КБ записей на каждой странице), тема не применяется повторно при загрузке, превью тем в 4 раза легче (было ~1 МБ в хранилище)',
            '«Что нового», закрытое клавишей Esc, больше не появляется снова'
        ]
    ],
    [
        '1.11.20',
        ['Доп. репорт: «МП» — поле для фото, вставил — снизу сразу следующее (одна МП — одно фото, количество считается само); «Онлайн» и «Реакция» — одно общее фото статистики. В норме доказательства так же — по ссылке в строке, с превью']
    ],
    [
        '1.11.16',
        ['Норма / доп. репорт: ник, должность и уровень прав берутся с форума сами (плашки у твоих сообщений или профиль), ссылки ВК, yapx, prnt.sc и других хостингов вставляются картинками, дата как на форуме (01.11.26), кнопка стала маленькой, видна и кураторам']
    ],
    [
        '1.11.15',
        ['Норма и доп. репорт теперь прямо в поле ответа: кнопка «Норма / Доп. репорт» в панели над полем, окно с двумя вкладками, ник, уровень и должность заполняются один раз — дальше только вставить ссылки на скриншоты. Кнопки в навигации и ссылки на разделы больше не нужны']
    ],
    [
        '1.11.14',
        ['Норма и доп. репорт: тема открывается по номеру (длинные русские названия в ссылке больше не ломают переход, ошибка 400); ссылку без номера настройки не принимают и подсказывают, какую нужно']
    ],
    [
        '1.11.13',
        ['Норма и доп. репорт: ссылку на раздел или тему можно вставить любую (на страницу, сообщение, с параметрами) — скрипт сам открывает нужную страницу; если формы для отчёта нет, говорит об этом']
    ],
    [
        '1.11.12',
        ['Доп. репорт: уровень админ-прав выбирается из списка (1 — младший модератор, 2 — модератор, 3 — старший модератор, 4 — администратор, 5 — старший администратор), без выбора — по должности в скрипте']
    ],
    [
        '1.11.11',
        ['Норма и доп. репорт (для администрации до кураторов): кнопки в быстрой навигации открывают твой раздел, ник, уровень прав (1 — мл. модератор … 5 — старший администратор) и должность подставляются сами, в доп. репорте работа выбирается кнопками (МП, онлайн, реакция), а ссылки на скриншоты вставляются картинками. Настраивается во вкладке «Должность»']
    ],
    [
        '1.11.10',
        ['В «О скрипте» указан разработчик']
    ],
    [
        '1.11.9',
        ['Видео в доказательствах проигрывается прямо в окне просмотра (со звуком и перемоткой), а не показывается как фото']
    ],
    [
        '1.11.8',
        ['Живой фон и погода снова двигаются и во время прокрутки']
    ],
    [
        '1.11.7',
        [
            'Форум листается плавнее: посты за пределами экрана не отрисовываются заранее, фон на отдельном слое'
        ]
    ],
    [
        '1.11.6',
        [
            'Настройки и счётчики ответов больше не затираются, если форум открыт в нескольких вкладках',
            'Подсказка «жалоба подана поздно» видит дату и в конце предложения («Дата: 12.10.2026.»)',
            'На телефоне список ответов больше не закрывается сразу после открытия',
            'Статус темы меняется, даже если форум после ответа сразу переходит на другую страницу',
            'Ctrl+K в редакторе снова вставляет ссылку; быстрая навигация видна на телефоне',
            'Пустой номер префикса в настройках больше не снимает префикс с темы'
        ]
    ],
    [
        '1.11.5',
        ['На сайте логов выпадающие меню и окна снова плотные — сквозь них не просвечивает таблица']
    ],
    [
        '1.11.4',
        [
            'Сайт логов работает быстрее: там больше нет анимированного фона, погоды и размытия под панелями — длинная таблица прокручивается без рывков'
        ]
    ],
    [
        '1.11.3',
        [
            'Снова работает «Связь с разработчиком»: с 1.10.26 обращение нельзя было отправить — окно падало с ошибкой',
            'Ответы разработчика приходят в течение ~5 минут, а не через пару часов',
            'Снова отправляется ежедневная отметка установки (версия и должность) — разработчик видит, кто пользуется VERDICT'
        ]
    ],
    [
        '1.11.2',
        ['Подсказки к теме снова видят слово «бан» в жалобах: раньше оно не распознавалось и подходящие ответы не предлагались']
    ],
    [
        '1.11.1',
        [
            'Кнопка «Префикс» вместо «Передать»: сверху Одобрено, Закрыто, Отказано, дальше передача и остальные префиксы — всё без ответа в тему',
            'Меню без лишних подписей, текущий префикс темы отмечен галочкой'
        ]
    ],
    [
        '1.11.0',
        [
            'Передача обращений — теперь смена префикса темы, без ответа «Передано …»: «Передать» → кому (тех. специалисту, куратору, ЗГА, ГА, спец. администратору, команде проекта)',
            'В том же меню — «Другой префикс»: Ожидание, Важно, Решено, Проверено, Реализовано (меняется только префикс)',
            'В списке видно, какой префикс у темы сейчас и что сделает передача (закроет / закрепит — по настройкам статусов)',
            'Сокращения передачи («тех», «га»…) и передача из поиска тоже только меняют префикс'
        ]
    ],
    [
        '1.10.28',
        ['Сайт логов: строки таблицы и выпадающие списки фильтров больше не белые']
    ],
    [
        '1.10.27',
        ['Связь с разработчиком надёжнее: обращения и ответы доходят, даже если в браузере несколько аккаунтов Google']
    ],
    [
        '1.10.25',
        ['Новый адрес почты разработчика: обращения, ответы и статистика идут на обновлённый сервер']
    ],
    [
        '1.10.24',
        [
            'Если у тебя стоит «VERDICT Логи» — в «О скрипте» появилась его версия и кнопка проверки и обновления'
        ]
    ],
    [
        '1.10.23',
        [
            'VERDICT работает и на сайте логов logs.blackrussia.online: тот же фон, цвета и прозрачность, что на форуме (выключается в «Поведении» → «Тема на сайте логов»)',
            'Подготовка к отдельному скрипту «VERDICT Логи» для доверенных: он работает только вместе с VERDICT'
        ]
    ],
    [
        '1.10.22',
        [
            'Окно «Что нового» снова показывается после обновления: ждёт, пока вкладка станет видимой, и не теряется, если Tampermonkey обновил скрипт сам или страницу сразу закрыли',
            'Пропустил окно — Настройки → «О скрипте» → «Что нового»'
        ]
    ],
    [
        '1.10.21',
        [
            'Проверка доказательств: в жалобах и обжалованиях скрипт сам открывает ссылки — удалён ли скриншот (imgur, prnt.sc, yapx…), закрыто ли видео YouTube или файл на Диске',
            'Над полем ответа — «Доказательства: ✓ · ✗», по клику список каждой ссылки и кнопка ответа «Ссылки не открываются»',
            'Длина видео YouTube: тайм-коды подсказываются, только если видео длиннее 3 минут',
            'Выключается в Настройки → Поведение → «Проверка доказательств»'
        ]
    ],
    [
        '1.10.20',
        [
            'Настройки: короткие подписи в боковом меню — пункты не переносятся в две строки',
            'Ответы: кнопки «Новый раздел» и «Изменить раздел» вместо двух одинаковых «Раздел»; у передачи в списке видна её строка',
            'Моя статистика: пока ответов нет — подсказка вместо пустого графика',
            'Телефон: переключатели периода и вкладки тем в одну строку, кнопки над ответами ровными рядами',
            'О скрипте: отступ перед «Обновлениями»'
        ]
    ],
    [
        '1.10.19',
        [
            'Передача с общей итоговой строкой «-» больше не отправляет пустой ответ',
            'Импорт ответов: «Отмена» больше не стирает все разделы — замена спрашивается отдельно',
            'Импорт настроек без скрытых ответов не «заражает» стандартные настройки',
            'Обновление стандартного текста не стирает твою итоговую строку',
            'Вставка по сокращению учитывается в «Моей статистике»',
            'Последний раздел ответов нельзя удалить',
            'Ошибка в одной части скрипта не выключает остальные (панель ответов, навигация, темы)',
            'Не хватило места в браузере — теперь видно сообщение, а не тихая потеря',
            'Окно обрезки логотипа, закрытое через Esc, не оставляет хвостов'
        ]
    ],
    [
        '1.10.18',
        [
            'Темы в высоком качестве: фото и генеративные фоны под размер экрана — на 2K/4K до 2560 px вместо 1920/1600, уже выбранная тема обновится сама',
            'Свои фото и живые фоны сохраняются чётче (до 2560×1440, сглаживание при уменьшении)',
            'Превью тем в настройках чётче',
            'В экономном режиме фоны остаются лёгкими (1920)'
        ]
    ],
    [
        '1.10.17',
        [
            'Безопасность: пропуск «Будьте осторожны» работает только на настоящей странице перехода — пост с такими словами больше не может увести на чужой сайт',
            'Передача — без баннера и подписи, даже со своей пустой итоговой строкой',
            'Просмотр фото на телефоне: масштаб двумя пальцами, рисует только один палец',
            'Приближенное фото не сбрасывается при повороте экрана и открытии клавиатуры',
            'Колесо над панелями просмотра не листает форум, уведомления видны поверх фото, двойной клик по фону не закрывает окно'
        ]
    ],
    ['1.10.16', ['Просмотр фото: пока следующее фото грузится, пометки не ложатся на предыдущее']],
    [
        '1.10.15',
        [
            'Передача — только строка «Передано Главному администратору.» без приветствия и «Ожидайте ответа»; тема помечается префиксом',
            'Дубли ответов передачи после 1.10.14 убраны',
            'Настройки: «Темы», «Цвета» и «Фон» — одна страница с вкладками',
            'Подвал форума: значки блоков больше не перекрываются полосой'
        ]
    ],
    [
        '1.10.14',
        [
            'Строгие формулировки передачи: «Передано Главному администратору.», «Передано техническому специалисту.» — старые и свои варианты исправлены сами'
        ]
    ],
    [
        '1.10.13',
        [
            'Пометки на фото доказательств: ручка, маркер, рамка, стрелка, подпись, 5 цветов, отмена (Ctrl+Z). Сохраняются — откроешь фото снова, они на месте',
            'Заметка к каждому фото',
            'Отдалил колесом до конца или нажал колесо — фото встаёт по центру',
            'Убрана кнопка «Выключить просмотр» из окна фото — выключается в настройках'
        ]
    ],
    [
        '1.10.12',
        [
            'Раздел сервера в быстрой навигации — компактный квадратик с номером (например «49»)',
            'Быстрый просмотр узнаёт ссылки, спрятанные в переходник на любом адресе'
        ]
    ],
    [
        '1.10.11',
        [
            'Быстрый просмотр: фото с wertigo.ru и других файлообменников',
            'Ссылки, которые форум прячет в свой переходник, тоже открываются просмотром'
        ]
    ],
    [
        '1.10.10',
        [
            'Быстрый просмотр фото надёжнее: значок «глаз» и окно просмотра работают, даже если другая часть скрипта дала сбой'
        ]
    ],
    ['1.10.9', ['Исправлено: на iPhone (Userscripts) оригинальный скрипт помечался «Неофициальной копией»']],
    ['1.10.8', ['На странице «Пожалуйста, будьте осторожны» скрипт сам моментально нажимает «Перейти на сайт»']],
    [
        '1.10.7',
        [
            'Быстрый просмотр открывает фото с любых сайтов: известные хостинги, Яндекс Диск, Google Диск, прямые ссылки без расширения',
            'Внешние ссылки в постах открываются сразу, без страницы «Будьте осторожны»'
        ]
    ],
    ['1.10.6', ['Меню на телефоне — прозрачное стекло, пункты в виде кнопок в стиле темы']],
    [
        '1.10.5',
        [
            'Страница «Пожалуйста, будьте осторожны» пропускается — внешняя ссылка открывается сразу (выключается в настройках)',
            'Быстрый просмотр фото с iimg.su, imgbox, fastpic',
            'Исправлены «кракозябры» в карточках ссылок',
            'Внизу страницы на телефоне кнопки не закрывают подвал'
        ]
    ],
    ['1.10.4', ['Меню форума на телефоне — в теме скрипта', 'Кнопка VERDICT прячется, пока открыто меню']],
    ['1.10.3', ['Выделенный текст хорошо видно: плотная заливка и белые буквы']],
    [
        '1.10.2',
        [
            'Ровная вёрстка на телефоне: отступы в карточках, блоки не налезают друг на друга',
            'Кнопка VERDICT на телефоне — слева внизу'
        ]
    ],
    [
        '1.10.1',
        [
            'Окно «Что нового» после обновления',
            'После установки обновления форум перезагружается сам',
            'В просмотре фото — кнопка «Выключить просмотр»'
        ]
    ],
    [
        '1.10.0',
        [
            'Быстрый просмотр фото по ссылкам: Imgur, prnt.sc, ibb.co, прямые картинки',
            'Масштаб колесом, перетаскивание, листание ← →',
            'Фон снова 60 кадров в секунду'
        ]
    ],
    ['1.9.9', ['Оптимизация фона и эффектов, без отрисовки в скрытой вкладке']],
    ['1.9.8', ['«Тема на рассмотрении.» вместо «Тема взята на рассмотрение.»']],
    ['1.9.7', ['Деловой стиль ответов: «Здравствуйте, Ник.», «Передано …», официальные формулировки']]
];
const WhatsNew = {
    start() {
        // до 1.10.1 версия не запоминалась: есть свои настройки — значит, это обновление с 1.10.0
        const seen = Store.get('seenVersion', null) || (Store.get('packs', null) ? '1.10.0' : null);
        // ждём перезагрузку после обновления — сбрасываем, только когда версия уже сменилась
        if (seen && seen !== BRAND.version) Store.set('updAwait', null);
        // первая установка — без окна; после обновления — что изменилось с прошлой версии
        if (!seen || seen === BRAND.version || !Updater.newer(BRAND.version, seen)) {
            if (seen !== BRAND.version) Store.set('seenVersion', BRAND.version);
            return;
        }
        const list = CHANGES.filter(([v]) => Updater.newer(v, seen) && !Updater.newer(v, BRAND.version));
        if (!list.length) return Store.set('seenVersion', BRAND.version);
        // просмотренной версия считается, только когда окно закрыли: раньше она отмечалась сразу, и окно,
        // открывшееся в фоновой вкладке (Tampermonkey обновил скрипт сам) или на странице, с которой сразу ушли, терялось
        const go = () => {
            if (document.hidden) return;
            document.removeEventListener('visibilitychange', go);
            // в другой вкладке окно уже закрыли
            if (Store.get('seenVersion', null) === BRAND.version) return;
            this.show(seen, list, () => Store.set('seenVersion', BRAND.version));
        };
        setTimeout(() => {
            if (document.hidden) document.addEventListener('visibilitychange', go);
            else go();
        }, 1200);
    },
    // история изменений: все версии (кнопка в «О скрипте»)
    showAll() {
        this.show('', CHANGES);
    },
    show(from, list, onClose) {
        const body = list
            .map(
                ([v, items]) => `<div class="card" style="margin-bottom:10px"><b>Версия ${U.esc(v)}</b>
                <ul style="margin:8px 0 0 18px;padding:0">${items.map(t => `<li style="margin:3px 0">${U.esc(t)}</li>`).join('')}</ul></div>`
            )
            .join('');
        const scrim = Layer.add(
            U.h(`<div class="scrim"><div class="modal sm" style="width:min(560px,100%)">
            <div class="m-head"><span class="vic" style="--c:var(--acc);width:34px;height:34px;border-radius:10px">${icon('logo', 18)}</span>
              <div><div class="m-title">${from ? `VERDICT обновлён до ${U.esc(BRAND.version)}` : 'Что нового в VERDICT'}</div>
                <div class="m-sub">${from ? `Было: ${U.esc(from)} · что нового` : 'все изменения по версиям, сверху новые'}</div></div>
              <span style="flex:1"></span><button class="icon-btn" data-a="x">${icon('x')}</button></div>
            <div class="pane">${body}
              <div class="btns" style="margin-top:6px"><span style="flex:1"></span><button class="btn pri" data-a="ok">Понятно</button></div>
            </div></div></div>`)
        );
        const close = () => {
            scrim.remove();
            if (onClose) onClose();
        };
        scrim.vdOnClose = onClose;
        scrim.querySelector('[data-a="x"]').onclick = close;
        scrim.querySelector('[data-a="ok"]').onclick = close;
        scrim.addEventListener('mousedown', e => e.target === scrim && close());
    }
};

// запуск
// переименованная шапка = метка «Неофициальная копия»
const Integrity = {
    _ok: null,
    ok() {
        if (this._ok !== null) return this._ok;
        try {
            const info = typeof GM_info !== 'undefined' ? GM_info.script : null;
            if (!info) return (this._ok = true);
            // менеджеры скриптов на телефоне (Userscripts в Safari) отдают не все поля шапки:
            // пустое поле — не повод считать копию неофициальной, сверяем только то, что передано
            this._ok =
                (!info.name || /^VERDICT\b/.test(info.name)) &&
                (!info.namespace || info.namespace === BRAND.namespace) &&
                (!info.author || info.author === BRAND.author);
        } catch {
            this._ok = true;
        }
        return this._ok;
    }
};

// тема форума
const BASE_CSS = `
:root { transition: --vd-acc .8s ease, --vd-acc2 .8s ease, --vd-head .8s ease, --vd-block .8s ease, --vd-border .8s ease, --vd-btn .8s ease, --vd-link .8s ease; }
/* встроенная панель: редактор форума продолжается под ней без своего верхнего скругления */
.vd-bar-host.vd-docked + .fr-box, .vd-bar-host.vd-docked + textarea { border-top-left-radius: 0 !important; border-top-right-radius: 0 !important; border-top-width: 0 !important; }
.vd-bar-host.vd-docked + .fr-box .fr-toolbar { border-top-left-radius: 0 !important; border-top-right-radius: 0 !important; }
/* своё фото рядом с логотипом: оригинал не сжимается */
#vd-logo-side { flex: none; }
#vd-logo-side ~ img { flex: none; max-width: none !important; }
@media (max-width: 650px) { #vd-logo-side { height: 44px !important; max-width: 38vw !important; } }
/* ники Имя_Фамилия: клик копирует */
.vd-nick { cursor: copy; padding: 0 3px; margin: 0 -1px; border-radius: 4px; color: color-mix(in srgb, var(--vd-acc, #e5484d) 55%, #fff); background: color-mix(in srgb, var(--vd-acc, #e5484d) 13%, transparent);
  box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--vd-acc, #e5484d) 45%, transparent); transition: background .15s, color .15s; }
.vd-nick:hover { background: color-mix(in srgb, var(--vd-acc, #e5484d) 26%, transparent); color: #fff; }
.vd-nick.done { background: rgba(47,191,113,.3); color: #fff; box-shadow: inset 0 -1px 0 #2fbf71; }
/* сколько прошло с создания темы */
.vd-age { --c: color-mix(in srgb, var(--vd-acc, #2fbf71) 60%, #ffffff);
  display: inline-flex !important; align-items: center; gap: 5px; margin-left: 6px; padding: 1px 8px 1px 3px; border-radius: 999px; vertical-align: middle; white-space: nowrap;
  font-weight: 700; font-size: 11px; line-height: 1.55; letter-spacing: .2px; color: color-mix(in srgb, var(--c) 45%, #fff);
  background: color-mix(in srgb, var(--vd-block, #1b1d24) 72%, transparent); border: 1px solid color-mix(in srgb, var(--c) 38%, transparent);
  box-shadow: inset 0 0 0 999px color-mix(in srgb, var(--c) 9%, transparent); transition: color .3s, border-color .3s; }
.vd-age[data-l="warn"] { --c: color-mix(in srgb, var(--vd-acc, #e5484d) 30%, #f5a524); }
.vd-age[data-l="late"] { --c: color-mix(in srgb, var(--vd-acc, #e5484d) 35%, #ff4d4f); box-shadow: inset 0 0 0 999px color-mix(in srgb, var(--c) 14%, transparent), 0 0 10px -3px color-mix(in srgb, var(--c) 65%, transparent); }
.vd-age-ring { width: 15px; height: 15px; transform: rotate(-90deg); flex: none; }
.vd-age-ring circle { fill: none; stroke-width: 3; }
.vd-age-ring .bg { stroke: color-mix(in srgb, var(--c) 22%, transparent); }
.vd-age-ring .fg { stroke: var(--c); stroke-linecap: round; transition: stroke-dasharray .6s ease; }
@media (prefers-reduced-motion: reduce) { .vd-age[data-l="late"] { animation: none; } }
.structItem-parts > li.vd-age::before, .listInline--bullet > li.vd-age::before { content: none !important; display: none !important; }
/* форум разрешает пунктам строки сжиматься (min-width:0): метка не должна ужиматься уже своего текста */
.vd-age { flex: none !important; min-width: max-content !important; max-width: none !important; overflow: visible !important; text-overflow: clip !important; box-sizing: border-box; }
/* быстрая навигация в шапке */
#vd-qnav { flex: 1 1 0; min-width: 0; position: relative; display: flex; align-items: center; padding: 0 8px; }
.p-nav-inner > .p-nav-scroller { flex: 0 1 auto; }
.vd-qn-track { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; padding: 2px 0; }
.vd-qn-track::-webkit-scrollbar { display: none; }
#vd-qnav.fl .vd-qn-track { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px); mask-image: linear-gradient(90deg, transparent, #000 36px); }
#vd-qnav.fr .vd-qn-track { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(90deg, #000 calc(100% - 36px), transparent); }
#vd-qnav.fl.fr .vd-qn-track { -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); }
.vd-qn-arr { flex: none; width: 26px; height: 26px; margin: 0 2px; border-radius: 50%; display: grid; place-items: center; padding: 0 0 2px; cursor: pointer; font: 700 18px/1 Arial, sans-serif; color: #fff;
  background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.14); transition: background .15s; }
.vd-qn-arr:hover { background: color-mix(in srgb, var(--vd-acc, #e5484d) 40%, transparent); }
.vd-qn-arr[hidden] { display: none; }
/* в верхней панели модератора и в строке под меню кнопки компактнее */
#vd-qnav.vd-qnav--top, #vd-qnav.vd-qnav--sub { margin-left: 10px; padding: 0 0 0 12px; border-left: 1px solid rgba(255,255,255,.12); align-self: stretch; }
.vd-qnav--top .vd-qn, .vd-qnav--sub .vd-qn { height: 24px; padding: 0 9px; border-radius: 7px; font-size: 11.5px; gap: 5px; }
.vd-qnav--top .vd-qn-arr, .vd-qnav--sub .vd-qn-arr { width: 22px; height: 22px; font-size: 15px; }
.vd-qnav--top .vd-qn-n, .vd-qnav--sub .vd-qn-n { height: 14px; min-width: 14px; font-size: 9.5px; }
.p-staffBar-inner, .p-sectionLinks-inner { display: flex; align-items: center; }
/* закреплённая панель сверху: остаётся на месте при прокрутке */
@media (min-width: 651px) { .p-staffBar.vd-pinned { position: sticky !important; top: 0; z-index: 450; } }
#vd-topbar { position: sticky; top: 0; z-index: 450; height: 38px; display: flex; align-items: center;
  background: color-mix(in srgb, var(--vd-head, #16181f) 97%, #05060a); border-bottom: 1px solid color-mix(in srgb, var(--vd-acc, #e5484d) 35%, transparent); box-shadow: 0 8px 20px -14px rgba(0,0,0,.8); }
.vd-topbar-inner { width: 100%; max-width: 1240px; margin: 0 auto; padding: 0 10px; height: 100%; display: flex; align-items: center; min-width: 0; }
#vd-topbar #vd-qnav { margin-left: 0; padding-left: 0; border-left: 0; }
/* липкое меню форума встаёт под закреплённую панель */
@media (min-width: 651px) { html.vd-toppin .p-navSticky, html.vd-toppin .uix_stickyBar { top: var(--vd-top-h, 38px) !important; } }
@media (max-width: 650px) { html.vd-topown .p-navSticky, html.vd-topown .uix_stickyBar { top: var(--vd-top-h, 44px) !important; } }
/* телефон: своя полоса закреплённых ссылок, закреплена сверху; липкая шапка форума встаёт под неё. Листается пальцем, без стрелок */
@media (max-width: 650px) {
  #vd-topbar { height: 44px; }
  #vd-topbar .vd-topbar-inner { padding: 0 8px; }
  #vd-topbar #vd-qnav { padding: 0; }
  #vd-qnav .vd-qn-arr { display: none !important; }
  #vd-qnav .vd-qn-track { -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity; }
  #vd-qnav .vd-qn { height: 32px; scroll-snap-align: start; }
}
.vd-qn { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 9px; font: 600 12.5px/1 inherit; color: #d6d8de !important; text-decoration: none !important; white-space: nowrap; cursor: pointer;
  background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); transition: background .15s, border-color .15s, color .15s; }
.vd-qn:hover, .vd-qn.open { color: #fff !important; background: color-mix(in srgb, var(--vd-acc, #e5484d) 18%, transparent); border-color: color-mix(in srgb, var(--vd-acc, #e5484d) 45%, transparent); }
.vd-qn.on { color: #fff !important; background: color-mix(in srgb, var(--vd-acc, #e5484d) 26%, transparent); border-color: color-mix(in srgb, var(--vd-acc, #e5484d) 60%, transparent); }
.vd-qn-n { min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; font-size: 10px; display: inline-grid; place-items: center; background: rgba(255,255,255,.1); }
.vd-qn-car { opacity: .6; font-size: 10px; }
.vd-qn .vd-qn-n { margin-left: 2px; }
.vd-qn-n.hot { background: color-mix(in srgb, var(--vd-acc, #e5484d) 75%, transparent); color: #fff; font-weight: 700; }
#vd-qnav-menu a { display: flex !important; align-items: center; justify-content: space-between; gap: 14px; }
.vd-qn.vd-qn-sq { position: relative; justify-content: center; margin-right: 6px; min-width: 30px; padding: 0 6px; font-weight: 800; font-variant-numeric: tabular-nums; }
.vd-qnav--top .vd-qn.vd-qn-sq, .vd-qnav--sub .vd-qn.vd-qn-sq { min-width: 24px; padding: 0 5px; }
.vd-qn-sq .vd-qn-n { position: absolute; top: -2px; right: -8px; margin: 0; height: 14px; min-width: 14px; font-size: 9px; padding: 0 3px; }
.vd-qn-add { border-style: dashed; color: #9aa0ab !important; background: transparent; }
#vd-qnav-menu { position: fixed; z-index: 2147482000; min-width: 220px; padding: 6px; border-radius: 12px; background: rgba(18,20,26,.96); border: 1px solid rgba(255,255,255,.1); box-shadow: 0 20px 50px -12px rgba(0,0,0,.8); backdrop-filter: blur(16px); }
#vd-qnav-menu a { display: block; padding: 9px 12px; border-radius: 8px; color: #e4e6eb !important; text-decoration: none !important; font-size: 13px; }
#vd-qnav-menu a:hover, #vd-qnav-menu a.on { background: color-mix(in srgb, var(--vd-acc, #e5484d) 20%, transparent); color: #fff !important; }
#vd-wall, #vd-tod, #vd-fx { position: fixed; inset: 0; pointer-events: none; user-select: none; contain: strict; will-change: transform; }
#vd-tod, #vd-fx { transform: translateZ(0); }
/* посты за пределами экрана не рисуются, пока до них не долистали (размер браузер запоминает) */
.message--post, .structItem--thread { content-visibility: auto; contain-intrinsic-size: auto 360px; }
.structItem--thread { contain-intrinsic-size: auto 72px; }
/* во время прокрутки подсветка под курсором не пересчитывается */
html.vd-scrolling body { pointer-events: none; }
#vd-wall { z-index: -3; transform: scale(1.03); background: #07080b; opacity: 0; transition: opacity .8s ease, filter .12s linear; }
#vd-wall.on { opacity: 1; }
#vd-wall .vd-wl { position: absolute; inset: 0; background: center/cover no-repeat; opacity: 0; transition: opacity .9s ease; }
#vd-wall .vd-wl.on { opacity: 1; }
#vd-tod { z-index: -2; transition: background-image .8s, opacity .8s; }
#vd-fx { z-index: -1; width: 100%; height: 100%; transition: opacity .7s ease; }
html.vd-light #vd-wall { transform: none; }
html.vd-fading :is(.block-container, .message, .p-header, .p-nav, .p-sectionLinks, .p-footer, .structItem, .block-filterBar, .button--primary) {
  transition: background-color .8s ease, border-color .8s ease, backdrop-filter .8s ease, box-shadow .8s ease !important;
}
`;
const Theme = {
    style: null,
    wall: null,
    tod: null,
    lastKey: null,
    on: false,
    fade() {
        document.documentElement.classList.add('vd-fading');
        clearTimeout(this._ft);
        this._ft = setTimeout(() => document.documentElement.classList.remove('vd-fading'), 1000);
    },
    ensureBase() {
        if (document.getElementById('vd-base')) return true;
        const parent = document.head || document.documentElement;
        if (!parent) return false;
        const b = document.createElement('style');
        b.id = 'vd-base';
        b.textContent = BASE_CSS;
        parent.appendChild(b);
        return true;
    },
    apply() {
        if (!this.ensureBase()) {
            U.ready(() => this.apply());
            return;
        }
        const s = Settings.get();
        // на сайте логов тему можно выключить отдельно
        if (!s.theme.enabled || (IS_LOGS && s.logsTheme === false)) {
            if (!this.on) return;
            this.on = false;
            this.fade();
            if (this.wall) this.wall.classList.remove('on');
            if (this.tod) this.tod.style.opacity = '0';
            Fx.stop();
            if (this.live) {
                const live = this.live;
                this.live = null;
                setTimeout(() => live.stop(), 900);
            }
            const st = this.style;
            this.lastKey = null;
            setTimeout(() => {
                if (!this.on && st) st.remove();
            }, 60);
            return;
        }
        this.on = true;
        document.documentElement.classList.toggle('vd-light', Perf.light());
        if (!this.style) {
            this.style = document.createElement('style');
            this.style.id = 'vd-theme';
        }
        const parent = document.head || document.documentElement;
        if (this.style.parentNode !== parent) parent.appendChild(this.style);
        // повторный вызов с той же темой (загрузка страницы, сохранение настроек без изменений темы) —
        // таблицу стилей не переписываем: иначе пересчёт стилей всей страницы и плавный переход на 1 с
        const css = IS_LOGS ? logsCss(s) : forumCss(s);
        if (this.style.textContent !== css) {
            this.fade();
            this.style.textContent = css;
        }
        const put = () => {
            if (!document.body) return;
            if (!this.wall || !this.wall.isConnected) {
                this.wall = document.createElement('div');
                this.wall.id = 'vd-wall';
                this.wall.setAttribute('aria-hidden', 'true');
                this.tod = document.createElement('div');
                this.tod.id = 'vd-tod';
                this.tod.setAttribute('aria-hidden', 'true');
                document.body.prepend(this.wall, this.tod);
            }
            requestAnimationFrame(() => {
                this.wall.classList.add('on');
                this.tod.style.opacity = '1';
            });
            const key = JSON.stringify(s.theme.wall) + s.theme.rotate + Perf.light();
            if (this.lastKey !== key) {
                this.lastKey = key;
                const w = s.theme.wall;
                const G = s.theme.rotate === 'off' && w.kind === 'gen' && GENERATORS[w.gen];
                const scene =
                    s.theme.rotate === 'off' &&
                    w.kind === 'photo' &&
                    Store.get('photos', []).find(p => p.id === w.id && p.scene);
                // живой фон — и на сайте логов (анимация фона всегда включена)
                const vid = s.theme.rotate === 'off' && w.kind === 'video' && w.id;
                const yt = s.theme.rotate === 'off' && w.kind === 'yt' && w.id;
                // системная «меньше анимации» и экономный режим живой фон не выключают (анимация фона всегда включена)
                if (scene) this.setScene(scene);
                else if (vid) this.setVideo(vid);
                else if (yt) this.setYouTube(yt, w.start, w.end);
                else if (G && G.road) this.setRoad(w.seed);
                else if (G && G.live) this.setLive(w.seed);
                // фон рисуется после первой отрисовки страницы: генерация (~200 мс при первом заходе) не задерживает форум
                else
                    requestAnimationFrame(() =>
                        setTimeout(() => this.lastKey === key && this.setImage(Wallpaper.current()), 0)
                    );
            }
            Fx.sync();
        };
        if (document.body) put();
        else U.ready(put);
    },

    // новый слой проявляется поверх старого, старый удаляется после перехода
    swap(layer, live) {
        // старые слои запоминаем сразу, иначе следующий swap в том же кадре удалит новый слой
        const old = [...this.wall.querySelectorAll('.vd-wl')].filter(l => l !== layer);
        requestAnimationFrame(() => {
            // тему успели выключить: новый живой слой не запускаем
            if (!this.on) {
                if (live) live.stop();
                layer.remove();
                return;
            }
            layer.classList.add('on');
            const oldLive = this.live;
            this.live = live || null;
            setTimeout(() => {
                old.forEach(l => l.remove());
                if (oldLive) oldLive.stop();
            }, 1000);
        });
    },

    setLive(seed) {
        const layer = document.createElement('div');
        layer.className = 'vd-wl';
        const cv = document.createElement('canvas');
        cv.style.cssText = 'width:100%;height:100%;display:block';
        layer.appendChild(cv);
        this.wall.appendChild(layer);
        this._tok = (this._tok || 0) + 1;
        Photo.wall(null);
        this.swap(layer, new LiveWall(cv, seed));
    },

    // живое видео: пока ролик грузится, виден его кадр; не загрузился — запасной рисованный фон
    setVideo(id) {
        const q = Perf.light() ? 360 : 720,
            m = MIXKIT(id, q);
        const layer = document.createElement('div');
        layer.className = 'vd-wl';
        layer.style.backgroundImage = `url("${m.poster}")`;
        const v = document.createElement('video');
        v.muted = true;
        v.loop = true;
        v.autoplay = true;
        v.playsInline = true;
        v.setAttribute('muted', '');
        v.setAttribute('playsinline', '');
        v.preload = 'auto';
        v.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity .8s';
        v.oncanplay = () => {
            v.style.opacity = '1';
            v.play().catch(() => {});
        };
        v.onerror = () => {
            if (!layer.isConnected) return;
            const fb = Settings.get().theme.wall.fb || { gen: 'nightroad', seed: 1902 };
            v.remove();
            layer.style.backgroundImage = `url(${Wallpaper.render(fb.gen, fb.seed)})`;
        };
        v.src = m.mp4;
        layer.appendChild(v);
        this.wall.appendChild(layer);
        this._tok = (this._tok || 0) + 1;
        Photo.wall(null);
        // во фоновой вкладке ролик стоит — не тратит батарею
        const vis = () => (document.hidden ? v.pause() : v.play().catch(() => {}));
        document.addEventListener('visibilitychange', vis);
        // автозапуск запрещён браузером — запускаем при первом клике/клавише
        const kick = () => {
            if (v.paused && !document.hidden) v.play().catch(() => {});
            document.removeEventListener('pointerdown', kick, true);
            document.removeEventListener('keydown', kick, true);
        };
        document.addEventListener('pointerdown', kick, true);
        document.addEventListener('keydown', kick, true);
        this.swap(layer, {
            stop() {
                document.removeEventListener('visibilitychange', vis);
                document.removeEventListener('pointerdown', kick, true);
                document.removeEventListener('keydown', kick, true);
                v.pause();
                v.removeAttribute('src');
                v.load();
            }
        });
    },

    // ролик с YouTube: встроенный плеер без звука и кнопок, растянут на весь экран с обрезкой краёв (там надписи плеера)
    setYouTube(id, start = 0, end = 0) {
        const layer = document.createElement('div');
        layer.className = 'vd-wl';
        layer.style.backgroundImage = `url("${YT_POSTER(id)}")`;
        layer.style.overflow = 'hidden';
        // YouTube на несколько секунд показывает кнопки «назад / пауза / вперёд» при каждом старте и перемотке.
        // Поэтому два плеера по очереди: следующий заранее запускается невидимым, кнопки у него успевают
        // пропасть, и в конце ролика плееры плавно меняются местами — перемотки на виду нет вовсе
        const LEAD = 4; // за сколько секунд до конца запускать следующий плеер
        const mk = auto => {
            const f = document.createElement('iframe');
            const q = new URLSearchParams({
                autoplay: auto ? 1 : 0,
                mute: 1,
                controls: 0,
                start: start || 0,
                playsinline: 1,
                rel: 0,
                iv_load_policy: 3,
                disablekb: 1,
                fs: 0,
                modestbranding: 1,
                enablejsapi: 1,
                origin: location.origin
            });
            f.src = `https://www.youtube-nocookie.com/embed/${id}?${q}`;
            f.allow = 'autoplay; encrypted-media';
            // YouTube требует адрес страницы (иначе «Ошибка 153»), а сайт логов запрещает его передавать (Referrer-Policy: same-origin) — Firefox слушается
            f.referrerPolicy = 'strict-origin-when-cross-origin';
            f.tabIndex = -1;
            f.setAttribute('aria-hidden', 'true');
            f.style.cssText =
                'position:absolute;left:50%;top:50%;width:max(100vw,177.78vh);height:max(100vh,56.25vw);transform:translate(-50%,-50%) scale(1.2);border:0;pointer-events:none;opacity:0;transition:opacity 1s';
            const P = { f, state: null, time: 0, dur: 0, playingSince: 0 };
            P.send = (func, args = []) => {
                try {
                    f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
                } catch {
                    /* плеер ещё не готов */
                }
            };
            P.show = on => {
                f.style.transition = on ? 'opacity 1s' : 'opacity .6s';
                f.style.opacity = on ? '1' : '0';
                P.visible = on;
            };
            f.onload = () => {
                // подписка на события плеера без загрузки его библиотеки
                let n = 0;
                const ping = setInterval(() => {
                    if (P.state !== null || ++n > 30 || !f.isConnected) return clearInterval(ping);
                    try {
                        f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'vd' }), '*');
                    } catch {
                        clearInterval(ping);
                    }
                }, 500);
            };
            layer.appendChild(f);
            return P;
        };
        const A = mk(true),
            B = mk(false);
        let cur = A,
            next = B,
            prepped = false,
            swapping = false;
        const stopAt = P => (end && (!P.dur || end < P.dur) ? end : P.dur);
        const swapPlayers = () => {
            if (swapping) return;
            swapping = true;
            const old = cur;
            cur = next;
            next = old;
            // следующий уже идёт и без кнопок — проявляем его, старый уводим
            if (cur.state === 1 && performance.now() - cur.playingSince > 2500) cur.show(true);
            old.show(false);
            setTimeout(() => {
                old.send('pauseVideo');
                prepped = false;
                swapping = false;
            }, 700);
        };
        const onMsg = e => {
            // Firefox + песочница Tampermonkey: окна могут не совпасть по ссылке — такие сообщения не разбираем,
            // ролик тогда покажет страховка ниже
            const P = e.source === A.f.contentWindow ? A : e.source === B.f.contentWindow ? B : null;
            if (!P) return;
            P.heard = true;
            let d;
            try {
                d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
            } catch {
                return;
            }
            if (d && d.event === 'onError') return P.show(false);
            const info = (d && d.info) || {};
            if (typeof info.duration === 'number' && info.duration > 0) P.dur = info.duration;
            if (typeof info.currentTime === 'number') P.time = info.currentTime;
            if (typeof info.playerState === 'number' && info.playerState !== P.state) {
                P.state = info.playerState;
                if (P.state === 1) P.playingSince = performance.now();
                // текущий плеер встал (подгрузка, пауза) — прячем, пока YouTube рисует кнопки
                else if (P === cur) cur.show(false);
                if (P === cur && P.state === 2 && !document.hidden && !swapping) P.send('playVideo');
                if (P === cur && P.state === 0) swapPlayers();
            }
            if (P !== cur) return;
            // текущий идёт ровно уже 3 с — кнопки пропали, показываем
            if (P.state === 1 && !P.visible && !swapping && performance.now() - P.playingSince > 3000) P.show(true);
            const stop = stopAt(P);
            if (!stop) return;
            // ролик короче запаса — второй плеер не успеет, просто перематываем под обложкой
            if (stop - (start || 0) < LEAD * 2) {
                if (P.time > stop - 1.2 && !swapping) {
                    swapping = true;
                    P.show(false);
                    setTimeout(() => {
                        P.send('seekTo', [start || 0, true]);
                        P.send('playVideo');
                        swapping = false;
                    }, 700);
                }
                return;
            }
            if (P.time > stop - LEAD && !prepped) {
                prepped = true;
                next.show(false);
                next.send('seekTo', [start || 0, true]);
                next.send('playVideo');
            }
            if (P.time > stop - 0.9) swapPlayers();
        };
        window.addEventListener('message', onMsg);
        // события плеера не доходят — всё равно показываем ролик (беззвучный автозапуск разрешён)
        const safety = setTimeout(() => {
            if (layer.isConnected && !A.heard && !B.heard) A.show(true);
        }, 8000);
        // автозапуск запрещён браузером — запускаем при первом клике/клавише
        const kick = () => {
            cur.send('playVideo');
            document.removeEventListener('pointerdown', kick, true);
            document.removeEventListener('keydown', kick, true);
        };
        document.addEventListener('pointerdown', kick, true);
        document.addEventListener('keydown', kick, true);
        this.wall.appendChild(layer);
        this._tok = (this._tok || 0) + 1;
        Photo.wall(null);
        const vis = () => cur.send(document.hidden ? 'pauseVideo' : 'playVideo');
        document.addEventListener('visibilitychange', vis);
        this.swap(layer, {
            stop() {
                document.removeEventListener('visibilitychange', vis);
                window.removeEventListener('message', onMsg);
                clearTimeout(safety);
                document.removeEventListener('pointerdown', kick, true);
                document.removeEventListener('keydown', kick, true);
                A.f.src = B.f.src = 'about:blank';
            }
        });
    },

    // серпантин с машинами: дорога нарисована один раз, по ней едут фары
    setRoad(seed) {
        const layer = document.createElement('div');
        layer.className = 'vd-wl';
        const cv = document.createElement('canvas');
        cv.style.cssText = 'width:100%;height:100%;display:block';
        layer.appendChild(cv);
        this.wall.appendChild(layer);
        this._tok = (this._tok || 0) + 1;
        Photo.wall(null);
        this.swap(layer, new LiveRoad(cv, seed));
    },

    // своё фото с анимацией поверх
    setScene(photo) {
        const layer = document.createElement('div');
        layer.className = 'vd-wl';
        layer.style.backgroundImage = `url("${photo.src.replace(/"/g, '%22')}")`;
        this.wall.appendChild(layer);
        this._tok = (this._tok || 0) + 1;
        Photo.wall(null);
        this.swap(layer, new LiveScene(layer, photo.scene));
    },

    setImage(src) {
        const layer = document.createElement('div');
        layer.className = 'vd-wl';
        this.wall.appendChild(layer);
        // пока фото грузилось, могли выбрать другой фон: тогда этот слой уже не нужен
        const tok = (this._tok = (this._tok || 0) + 1);
        const show = url => {
            if (tok !== this._tok || !layer.isConnected) return;
            layer.style.backgroundImage = `url("${String(url).replace(/"/g, '%22')}")`;
            this.swap(layer);
        };
        // текущий фон храним, чтобы при переходе по страницам он появлялся сразу
        if (!/^https:/.test(src)) Photo.wall(null);
        const saved = /^https:/.test(src) && Photo.wall();
        if (saved && saved.url === src) {
            show(saved.data);
            return;
        }
        Photo.load(src)
            .then(data => {
                if (/^https:/.test(src)) Photo.wall({ url: src, data });
                show(data);
            })
            .catch(() => {
                if (tok !== this._tok) return;
                const fb = Settings.get().theme.wall.fb || { gen: 'nightroad', seed: 1902 };
                show(Wallpaper.render(fb.gen, fb.seed));
                setTimeout(() => toast('Фото не загрузилось, поставил генеративный фон', 'err'), 400);
            });
    }
};
// время суток «по часам» пересчитывается раз в 10 минут
setInterval(() => {
    if (Settings.get().theme.fx.tod === 'auto') Fx.updateTod();
}, 600000);

const Launcher = {
    node: null,
    sync() {
        const on = Settings.get().launcher;
        if (!on) {
            if (this.node) this.node.remove();
            this.node = null;
            return;
        }
        if (this.node) return;
        this.node = Layer.add(
            U.h(`<button class="launch" title="Настройки VERDICT (Alt+V)">${icon('logo', 22)}</button>`)
        );
        this.node.onclick = () => SettingsUI.open();
        // открыто меню форума на телефоне — кнопку прячем, чтобы не лежала поверх пунктов меню
        if (!this._watch) {
            this._watch = true;
            const check = () => {
                if (!this.node) return;
                const open = !!document.querySelector('.offCanvasMenu.is-active, .offCanvasMenu.is-transitioning');
                this.node.style.display = open ? 'none' : '';
            };
            document.addEventListener('click', () => [60, 400].forEach(t => setTimeout(check, t)), true);
            document.addEventListener('touchend', () => setTimeout(check, 400), true);
        }
    }
};

// «Ответить» / «Цитата» под постом: ответ из панели — этому человеку (его ник в приветствии)
function watchReplyTo() {
    document.addEventListener(
        'click',
        e => {
            const b = e.target.closest && e.target.closest('.actionBar-action--reply, .actionBar-action--quote, [data-xf-click="quote"]');
            if (!b) return;
            const who = Page.postAuthor(b.closest('.message'));
            if (!who) return;
            Page.replyTo = who;
            Bars.forEach(bar => {
                // отвечают конкретному человеку — панель нужна, даже если прав модератора в теме нет
                if (bar.blocked) (bar.forced = true), bar.render();
                else bar.renderHints();
            });
        },
        true
    );
}

function mountBars() {
    if (!Page.isThread()) return;
    Editor.forms().forEach(form => {
        if (form.__vd) return;
        if (!form.querySelector('.fr-box, textarea[name="message"], textarea[name="message_html"]')) return;
        form.__vd = true;
        const bar = new ReplyBar(form);
        Bars.push(bar);
        Shortcodes.attach(bar);
        if (!Settings.get().role && !mountBars.asked) {
            mountBars.asked = true;
            setTimeout(() => RolePicker.open(true), 600);
        }
    });
}

// прилипшее меню форума: на этом форуме оно липнет через CSS без класса is-sticky,
// поэтому сами отмечаем момент прилипания, чтобы дать ему плотный фон
const Stuck = {
    els() {
        return [...document.querySelectorAll('.p-navSticky, .uix_stickyBar')].filter(e =>
            /sticky|fixed/.test(getComputedStyle(e).position)
        );
    },
    check() {
        this._raf = 0;
        const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vd-top-h')) || 0;
        this._els.forEach(e => e.classList.toggle('vd-stuck', scrollY > 0 && e.getBoundingClientRect().top <= top + 1));
    },
    start() {
        this._els = this.els();
        if (!this._els.length) return;
        addEventListener('scroll', () => this._raf || (this._raf = requestAnimationFrame(() => this.check())), {
            passive: true
        });
        this.check();
    }
};

// шаг запуска отдельно от остальных: ошибка в одном не выключает весь скрипт
// замер загрузки: сколько заняла каждая часть (для консольной проверки скорости, W.__vdPerf)
const VD_PERF = (W.__vdPerf = { t0: performance.now(), steps: [], errors: [] });
function safe(fn) {
    const t = performance.now();
    try {
        fn();
    } catch (err) {
        console.warn('VERDICT:', err);
        if (VD_PERF.errors.length < 30) VD_PERF.errors.push(String((err && err.message) || err).slice(0, 200));
    }
    const ms = performance.now() - t;
    if (ms >= 1 && VD_PERF.steps.length < 200) VD_PERF.steps.push([fn.toString().replace(/\s+/g, ' ').slice(0, 70), Math.round(ms * 10) / 10]);
}

function boot() {
    safe(() => Bridge.start());
    safe(() => Access.migrate());
    safe(() =>
        Perf.probe(() => {
            Theme.lastKey = null;
            Theme.apply();
            toast('Форум подтормаживал, включил экономный режим тем (Фоны и прозрачность)', 'info');
        })
    );
    // миграции настроек: сломанная не мешает запуску
    safe(() => {
        // прошлая сборка хранила превью и фон в GM, освобождаем
        if (!Store.get('phV2', false)) {
            THEME_PRESETS.filter(p => p.photo).forEach(p => Store.set('ph:' + UNSPLASH(p.photo, 480), null));
            Store.set('wallData', null);
            Store.set('phV2', true);
        }
        // фото готовой темы под большой экран: раньше всегда грузилось 1920 и на 2K/4K мылило.
        // только вверх и только со старых 1920: на двух мониторах адрес не переписывается при каждом заходе
        safe(() => {
            const wl = Settings.get().theme.wall,
                m =
                    wl &&
                    wl.kind === 'url' &&
                    /^https:\/\/unsplash\.com\/photos\/[^/]+\/download\?force=true&w=(\d+)$/.exec(wl.url || '');
            if (m && m[1] === '1920' && wallW() > 1920)
                Settings.patch(x => (x.theme.wall.url = noW(x.theme.wall.url) + '&w=' + wallW()));
        });
        // шрифт ответа по умолчанию теперь Verdana
        if (!Store.get('fontV2', false)) {
            if (!Settings.get().answer.font) Settings.patch(x => (x.answer.font = 'Verdana'));
            Store.set('fontV2', true);
        }
        // старый дефолт плотности 0.78
        // размытие под блоками было включено по умолчанию и тормозило прокрутку: стандартное значение выключаем
        if (!Store.get('blurV3', false)) {
            Settings.patch(x => {
                if (x.theme.blur === 14) x.theme.blur = 0;
            });
            Store.set('blurV3', true);
        }
        if (!Store.get('qnavTopV1', false)) {
            Settings.patch(x => {
                if (x.qnav.place === 'nav' || x.qnav.place === 'staff') x.qnav.place = 'top';
            });
            Store.set('qnavTopV1', true);
        }
        if (!Store.get('glassV2', false)) {
            if (Settings.get().theme.glass === 0.78) Settings.patch(x => (x.theme.glass = 0.3));
            Store.set('glassV2', true);
        }
        // свои итоговые строки передачи — в строгой форме
        if (!Store.get('ownTailsStrict', false)) {
            Settings.patch(x => {
                for (const k of Object.keys(x.answer.tails || {})) x.answer.tails[k] = strictTail(x.answer.tails[k]);
            });
            Store.set('ownTailsStrict', true);
        }
    });
    safe(migrateUnsplashWall);
    safe(() => Theme.apply());
    U.ready(() => {
        safe(() => Theme.apply());
        safe(() => Launcher.sync());
        safe(mountBars);
        safe(watchReplyTo);
        safe(() => Points.mark().catch(() => {}));
        safe(mountAutograph);
        safe(() => Logo.apply());
        safe(() => QNav.mount());
        safe(() => MoveDlg.start());
        Bus.on('settings', () => safe(() => QNav.mount()));
        safe(() => Stuck.start());
        // превью тем прошлых версий (~1 МБ в хранилище форума) больше не нужны
        safe(() => localStorage.getItem('vd.thumbs') && localStorage.removeItem('vd.thumbs'));
        // не срочное — когда браузер свободен, чтобы страница стала отзывчивой быстрее
        const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
        idle(
            () => {
                // каждая часть отдельно: ошибка в одной не выключает остальные (просмотр фото, «Что нового»…)
                [Age, Nicks, Lightbox, WhatsNew, Mojibake].forEach(m => {
                    try {
                        m.start();
                    } catch (err) {
                        console.warn('VERDICT:', err);
                    }
                });
                try {
                    QNav.watchCounts();
                } catch (err) {
                    console.warn('VERDICT:', err);
                }
            },
            { timeout: 1500 }
        );
        // ответы разработчика на обращения
        setTimeout(() => {
            safe(() => Feedback.notify());
            safe(() => Stats.ping());
            safe(() => Updater.watch());
        }, 4000);
        // редактор XenForo появляется не сразу
        const mo = new MutationObserver(
            U.debounce(() => {
                safe(mountBars);
                safe(mountAutograph);
                safe(() => Logo.apply());
                safe(() => Nicks.scan());
            }, 250)
        );
        mo.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => mo.disconnect(), 30000);
        document.addEventListener(
            'keydown',
            e => {
                if (!Settings.get().hotkeys) return;
                const k = (e.key || '').toLowerCase();
                // в редакторе Ctrl+K — «вставить ссылку», его не перехватываем
                const inEditor = () => e.composedPath().some(n => n.classList && n.classList.contains('fr-element'));
                if ((e.ctrlKey || e.metaKey) && (k === 'k' || k === 'л' || e.code === 'KeyK') && Bars.length && !inEditor()) {
                    e.preventDefault();
                    e.stopPropagation();
                    Palette.open(Bars[0]);
                }
                if (e.altKey && (k === 'v' || k === 'м' || e.code === 'KeyV')) {
                    e.preventDefault();
                    SettingsUI.open();
                }
            },
            true
        );
        // фото и сгенерированные фоны не утаскиваются правым кликом/перетаскиванием из нашего UI
        const guard = e => {
            if (e.composedPath().some(n => n && n.classList && (n.classList.contains('wall') || n.id === 'vd-wall')))
                e.preventDefault();
        };
        document.addEventListener('contextmenu', guard, true);
        document.addEventListener('dragstart', guard, true);
    });
}

// 502 → «я 200»: страница ошибки шлюза и всплывающие ошибки (тексты постов и таблицы не трогаем)
function ya200() {
    const has = t => /\b502\b/.test(t || '');
    const errWord = t => /bad gateway|gateway|ошибк|error|недоступ|не удалось|oops/i.test(t || '');
    const swap = root => {
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode()); ) {
            if (!has(n.nodeValue)) continue;
            const el = n.parentElement;
            if (el && el.closest('.bbWrapper, .fr-element, textarea, td, input, script, style')) continue;
            n.nodeValue = n.nodeValue.replace(/\b502\b/g, 'я 200');
        }
    };
    const title = () => has(document.title) && (document.title = document.title.replace(/\b502\b/g, 'я 200'));
    const page = () => {
        const b = document.body;
        if (!b) return;
        const t = b.textContent || '';
        // сама страница ошибки — маленькая и без форума
        if (t.length < 6000 && has(t) && (errWord(t) || has(document.title))) {
            swap(b);
            title();
        }
        // всплывающие окна/уведомления форума и сайта логов
        new MutationObserver(ms => {
            ms.forEach(m =>
                m.addedNodes.forEach(x => {
                    if (x.nodeType !== 1) return;
                    const tx = x.textContent || '';
                    if (tx.length < 4000 && has(tx) && errWord(tx)) swap(x);
                })
            );
            title();
        }).observe(b, { childList: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', page, { once: true });
    else page();
}
safe(ya200);
if (IS_LOGS) bootLogs();
else boot();

})();
