/*
 * CVYap — Veri modeli ve state yönetimi
 * Tek doğruluk kaynağı: form → state → önizleme (tek yönlü akış).
 * Derleme adımı gerektirmez; window.CVYap ad alanına yazılır.
 */
(function (CVYap) {
    'use strict';

    const SCHEMA_VERSION = 1;

    const TEMPLATES = Object.freeze([
        'minimal-slate',
        'corporate-navy',
        'modern-tech',
        'creative-magenta',
        'elegant-emerald',
        'classic-burgundy',
        'clean-aurora',
        'professional-copper'
    ]);
    const DEFAULT_TEMPLATE = TEMPLATES[0];
    const TOTAL_STEPS = 8;

    // Tekrarlı kayıt türlerinin alan tanımları. Form, render ve normalize
    // aynı tanımı kullanır; yeni alan eklemek tek yerden yapılır.
    const LIST_SCHEMAS = Object.freeze({
        projects: ['name', 'tech', 'description'],
        education: ['school', 'department', 'date'],
        experience: ['company', 'position', 'date', 'description']
    });

    const PERSONAL_FIELDS = Object.freeze([
        'name', 'surname', 'title', 'email', 'phone', 'location', 'about'
    ]);
    const TEXT_LIST_FIELDS = Object.freeze(['skills', 'languages', 'certificates']);

    // Bir alan için makul üst sınır: localStorage kotasını ve A4 düzenini korur.
    const MAX_FIELD_LENGTH = 5000;
    const MAX_LIST_ITEMS = 30;

    function str(value) {
        if (typeof value !== 'string') return '';
        return value.length > MAX_FIELD_LENGTH ? value.slice(0, MAX_FIELD_LENGTH) : value;
    }

    function uid() {
        return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }

    function isValidTemplate(name) {
        return TEMPLATES.indexOf(name) !== -1;
    }

    function createEmptyItem(listName) {
        const item = { id: uid() };
        (LIST_SCHEMAS[listName] || []).forEach(field => { item[field] = ''; });
        return item;
    }

    function createEmptyState() {
        const personal = {};
        PERSONAL_FIELDS.forEach(f => { personal[f] = ''; });
        personal.photo = '';

        return {
            version: SCHEMA_VERSION,
            template: DEFAULT_TEMPLATE,
            step: 1,
            personal,
            skills: '',
            languages: '',
            certificates: '',
            projects: [],
            education: [],
            experience: [],
            updatedAt: 0
        };
    }

    /**
     * Dışarıdan (localStorage, ileride JSON içe aktarma) gelen veriyi güvenli
     * hale getirir. Bilinmeyen alanlar atılır, eksik alanlar boş değer alır,
     * yanlış tipler düzeltilir. Asla hata fırlatmaz.
     */
    function normalizeState(raw) {
        const state = createEmptyState();
        if (!raw || typeof raw !== 'object') return state;

        if (isValidTemplate(raw.template)) state.template = raw.template;

        const step = parseInt(raw.step, 10);
        if (step >= 1 && step <= TOTAL_STEPS) state.step = step;

        const p = raw.personal && typeof raw.personal === 'object' ? raw.personal : {};
        PERSONAL_FIELDS.forEach(f => { state.personal[f] = str(p[f]); });
        // Fotoğraf sadece data:image URL'si olarak kabul edilir.
        if (typeof p.photo === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(p.photo)) {
            state.personal.photo = p.photo;
        }

        TEXT_LIST_FIELDS.forEach(f => { state[f] = str(raw[f]); });

        Object.keys(LIST_SCHEMAS).forEach(listName => {
            const source = Array.isArray(raw[listName]) ? raw[listName] : [];
            state[listName] = source.slice(0, MAX_LIST_ITEMS)
                .filter(item => item && typeof item === 'object')
                .map(item => {
                    const clean = { id: typeof item.id === 'string' && item.id ? item.id : uid() };
                    LIST_SCHEMAS[listName].forEach(field => { clean[field] = str(item[field]); });
                    return clean;
                });
        });

        state.updatedAt = Number(raw.updatedAt) || 0;
        return state;
    }

    /** "a, b, ,c" → ['a','b','c'] */
    function parseCommaList(text) {
        return String(text || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
    }

    function isItemEmpty(listName, item) {
        return (LIST_SCHEMAS[listName] || []).every(field => !String(item[field] || '').trim());
    }

    // ------------------------------------------------------------------
    // Küçük store: getState / update / subscribe
    // ------------------------------------------------------------------
    function createStore(initialState) {
        let state = normalizeState(initialState);
        const listeners = new Set();

        function notify(meta) {
            listeners.forEach(fn => {
                try { fn(state, meta || {}); } catch (err) { console.error('[CVYap] listener hatası:', err); }
            });
        }

        return {
            getState() { return state; },

            /**
             * mutator, state'in bir kopyası üzerinde çalışır. meta.source ile
             * değişikliğin kaynağı (ör. 'input', 'reset') dinleyicilere iletilir.
             */
            update(mutator, meta) {
                const draft = JSON.parse(JSON.stringify(state));
                const result = mutator(draft);
                state = normalizeState(result || draft);
                state.updatedAt = Date.now();
                notify(meta);
            },

            replace(nextState, meta) {
                state = normalizeState(nextState);
                notify(meta);
            },

            subscribe(fn) {
                listeners.add(fn);
                return () => listeners.delete(fn);
            }
        };
    }

    CVYap.state = {
        SCHEMA_VERSION,
        TEMPLATES,
        DEFAULT_TEMPLATE,
        TOTAL_STEPS,
        LIST_SCHEMAS,
        PERSONAL_FIELDS,
        MAX_LIST_ITEMS,
        createEmptyState,
        createEmptyItem,
        normalizeState,
        parseCommaList,
        isItemEmpty,
        isValidTemplate,
        createStore
    };
})(window.CVYap = window.CVYap || {});
