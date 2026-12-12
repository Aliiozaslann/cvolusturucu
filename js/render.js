/*
 * CVYap — Şablon motoru ve A4 önizleme katmanı
 *
 * State + şablon tanımı (js/templates.js) → #cvCanvas içinde CV DOM'u.
 * Kullanıcı metni her zaman textContent ile yazılır (HTML olarak yorumlanmaz).
 *
 * Modlar:
 *   preview — boş alanlarda soluk örnek veri (cv-placeholder) gösterilir
 *   export  — örnek veri basılmaz, boş bölümler hiç oluşturulmaz (PDF / taşma ölçümü)
 *
 * Otomatik sığdırma: fit:true verilirse içerik A4'e sığana kadar yazı ölçeği
 * (--s) adım adım küçültülür (en fazla MIN_SCALE'e kadar). Yine sığmazsa
 * overflowing:true döner ve arayüz kullanıcıyı uyarır.
 */
(function (CVYap) {
    'use strict';

    const S = CVYap.state;
    const TPL = CVYap.templates;

    const MIN_SCALE = 0.8;
    const SCALE_STEP = 0.025;

    // Kurgusal örnek veriler: formdaki placeholder'larla birebir aynı tutulur.
    const SAMPLE = Object.freeze({
        name: 'Deniz',
        surname: 'Kuş',
        title: 'Yazılım Mühendisi',
        email: 'denizkus@example.com',
        phone: '+90 555 123 45 67',
        location: 'Adana, Türkiye',
        about: 'Modern web teknolojileri üzerine uzmanlaşmış, yenilikçi projelere imza atmayı seven yazılım mühendisi.',
        skills: 'JavaScript, React, Node.js, Python',
        languages: 'Türkçe (Ana Dil), İngilizce (C1)',
        certificates: 'AWS Certified, Agile Scrum Master'
    });

    // Liste boşken önizlemede gösterilen soluk örnek kayıtlar (form placeholder'larıyla aynı)
    const SAMPLE_ITEMS = Object.freeze({
        education: { school: 'Örnek Üniversitesi', department: 'Bilgisayar Mühendisliği', date: '2018 - 2022' },
        experience: {
            company: 'Örnek Teknoloji A.Ş.', position: 'Frontend Developer', date: '2022 - Günümüz',
            description: 'Kullanıcı arayüzlerini React ile geliştirdi; sayfa açılış süresini %30 kısalttı.'
        },
        projects: { name: 'E-Ticaret Uygulaması', tech: 'React, Node.js', description: 'Ürün listeleme, sepet ve ödeme adımlarını içeren tam yığın proje.' }
    });

    // Kayıt içindeki boş alt alanlar için önizleme etiketleri
    const ITEM_FALLBACKS = Object.freeze({
        education: { title: 'Okul Adı', org: 'Bölüm', date: 'Tarih' },
        experience: { title: 'Pozisyon', org: 'Şirket', date: 'Tarih', desc: 'İş açıklaması.' },
        projects: { title: 'Proje Adı', org: 'Teknolojiler', desc: 'Proje açıklaması.' }
    });

    // Kayıt alanlarının ortak entry yapısına eşlenmesi
    const ITEM_MAP = Object.freeze({
        experience: { title: 'position', org: 'company', date: 'date', desc: 'description' },
        education: { title: 'school', org: 'department', date: 'date', desc: null },
        projects: { title: 'name', org: 'tech', date: null, desc: 'description' }
    });

    const CONTACT_FIELDS = Object.freeze([
        { key: 'email', icon: 'fa-solid fa-envelope' },
        { key: 'phone', icon: 'fa-solid fa-phone' },
        { key: 'location', icon: 'fa-solid fa-location-dot' }
    ]);

    // ------------------------------------------------------------------
    // DOM yardımcıları
    // ------------------------------------------------------------------
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    function trimmed(v) { return String(v || '').trim(); }

    /** Değer varsa düz metin; yoksa preview modunda soluk örnek; export'ta null. */
    function textOrSample(tag, className, value, sample, mode) {
        const v = trimmed(value);
        if (v) return el(tag, className, v);
        if (mode === 'preview' && sample) return el(tag, (className ? className + ' ' : '') + 'cv-placeholder', sample);
        return null;
    }

    function append(parent, children) {
        children.forEach(child => { if (child) parent.appendChild(child); });
        return parent;
    }

    function initials(p) {
        const a = trimmed(p.name).charAt(0);
        const b = trimmed(p.surname).charAt(0);
        return (a + b).toLocaleUpperCase('tr-TR');
    }

    /** Çok satırlı açıklama → madde listesi; tek satır → paragraf */
    function description(text, className) {
        const lines = String(text || '').split('\n').map(s => s.trim()).filter(Boolean);
        if (!lines.length) return null;
        const bulletLike = lines.length > 1 || /^[-•*–]\s*/.test(lines[0]);
        if (!bulletLike) return el('p', className, lines[0]);
        const ul = el('ul', className + ' cv-bullets');
        lines.forEach(line => ul.appendChild(el('li', '', line.replace(/^[-•*–]\s*/, ''))));
        return ul;
    }

    // ------------------------------------------------------------------
    // Bölüm içerikleri
    // ------------------------------------------------------------------
    function buildEntry(listName, item, mode, isSample) {
        const map = ITEM_MAP[listName];
        const fb = ITEM_FALLBACKS[listName];
        const entry = el('div', 'cv-entry cv-entry--' + listName + (isSample ? ' cv-placeholder' : ''));
        const ph = isSample ? 'export' : mode; // örnek kaydın içinde ikinci kez soluklaştırma yapılmaz

        const date = map.date ? textOrSample('div', 'cv-entry-date', item[map.date], fb.date, ph) : null;
        const main = el('div', 'cv-entry-main');
        const head = append(el('div', 'cv-entry-head'), [
            textOrSample('h4', 'cv-entry-title', item[map.title], fb.title, ph),
            textOrSample('div', 'cv-entry-org', item[map.org], fb.org, ph)
        ]);
        main.appendChild(head);

        if (map.desc) {
            if (trimmed(item[map.desc])) main.appendChild(description(item[map.desc], 'cv-entry-desc'));
            else if (ph === 'preview' && fb.desc) main.appendChild(el('p', 'cv-entry-desc cv-placeholder', fb.desc));
        }

        // Tarih sütunlu düzenlerde hizanın bozulmaması için boş tarih yeri korunur
        entry.appendChild(date || el('div', 'cv-entry-date cv-entry-date--empty'));
        entry.appendChild(main);
        return entry;
    }

    function buildEntries(listName, items, mode) {
        const wrap = el('div', 'cv-entries');
        let count = 0;
        (items || []).forEach(item => {
            if (S.isItemEmpty(listName, item)) return;
            wrap.appendChild(buildEntry(listName, item, mode, false));
            count++;
        });
        if (!count && mode === 'preview') {
            wrap.appendChild(buildEntry(listName, SAMPLE_ITEMS[listName], mode, true));
        }
        return { node: wrap.childNodes.length ? wrap : null, hasContent: count > 0 };
    }

    function buildList(text, sample, style, mode) {
        let items = S.parseCommaList(text);
        let isSample = false;
        if (!items.length && mode === 'preview' && sample) {
            items = S.parseCommaList(sample);
            isSample = true;
        }
        if (!items.length) return { node: null, hasContent: false };

        let node;
        if (style === 'inline') {
            node = el('p', 'cv-inline' + (isSample ? ' cv-placeholder' : ''));
            items.forEach((item, i) => {
                if (i) node.appendChild(el('span', 'cv-sep', ' · '));
                node.appendChild(el('span', 'cv-inline-item', item));
            });
        } else {
            node = el('ul', (style === 'chips' ? 'cv-chips' : 'cv-list') + (isSample ? ' cv-placeholder' : ''));
            items.forEach(item => node.appendChild(el('li', '', item)));
        }
        return { node, hasContent: !isSample };
    }

    function buildContact(p, mode, variant) {
        const list = el('ul', 'cv-contact cv-contact--' + variant);
        let real = 0;
        CONTACT_FIELDS.forEach(f => {
            const v = trimmed(p[f.key]);
            const text = v || (mode === 'preview' ? SAMPLE[f.key] : '');
            if (!text) return;
            const li = el('li', v ? '' : 'cv-placeholder');
            if (variant === 'list') {
                const icon = el('i', f.icon + ' cv-contact-icon');
                icon.setAttribute('aria-hidden', 'true');
                li.appendChild(icon);
            }
            li.appendChild(el('span', 'cv-contact-text', text));
            list.appendChild(li);
            if (v) real++;
        });
        return { node: list.childNodes.length ? list : null, hasContent: real > 0 };
    }

    /** Tek bölüm (başlık + gövde). Export modunda içerik yoksa null. */
    function buildSection(key, state, def, mode) {
        const style = (def.listStyle && def.listStyle[key]) || 'list';
        let r;
        switch (key) {
            case 'about':
                r = {
                    node: textOrSample('p', 'cv-about', state.personal.about, SAMPLE.about, mode),
                    hasContent: Boolean(trimmed(state.personal.about))
                };
                break;
            case 'experience':
            case 'education':
            case 'projects':
                r = buildEntries(key, state[key], mode);
                break;
            case 'skills':
            case 'languages':
            case 'certificates':
                r = buildList(state[key], SAMPLE[key], style, mode);
                break;
            case 'contact':
                r = buildContact(state.personal, mode, 'list');
                break;
            default:
                return null;
        }

        if (!r.node || (mode === 'export' && !r.hasContent)) return null;

        const section = el('section', 'cv-sec cv-sec--' + key);
        section.append(
            el('h2', 'cv-sec-title', TPL.label(def, key)),
            append(el('div', 'cv-sec-body'), [r.node])
        );
        return section;
    }

    function buildSections(keys, state, def, mode) {
        return (keys || []).map(key => buildSection(key, state, def, mode)).filter(Boolean);
    }

    // ------------------------------------------------------------------
    // Başlık ve fotoğraf
    // ------------------------------------------------------------------
    function buildPhoto(state, def, mode) {
        if (!def.photo) return null;
        const p = state.personal;
        const box = el('div', 'cv-photo');
        if (p.photo) {
            const img = el('img');
            img.src = p.photo;
            img.alt = '';
            box.appendChild(img);
            return box;
        }
        const ini = initials(p);
        if (def.monogram && ini) {
            box.classList.add('cv-photo--monogram');
            box.appendChild(el('span', 'cv-monogram', ini));
            return box;
        }
        if (mode === 'preview') {
            box.classList.add('cv-photo--empty', 'cv-placeholder');
            const icon = el('i', 'fa-solid fa-user');
            icon.setAttribute('aria-hidden', 'true');
            box.appendChild(icon);
            return box;
        }
        return null; // PDF'te boş fotoğraf çerçevesi basılmaz
    }

    function buildHeader(state, def, mode, withPhoto) {
        const p = state.personal;
        const header = el('header', 'cv-header');
        const text = el('div', 'cv-head-text');

        const fullName = [p.name, p.surname].map(trimmed).filter(Boolean).join(' ');
        append(text, [
            textOrSample('h1', 'cv-name', fullName, SAMPLE.name + ' ' + SAMPLE.surname, mode),
            textOrSample('div', 'cv-title', p.title, SAMPLE.title, mode)
        ]);
        if (def.contactInHeader) {
            const c = buildContact(p, mode, 'inline');
            if (c.node) text.appendChild(c.node);
        }

        const photo = withPhoto ? buildPhoto(state, def, mode) : null;
        if (photo) header.appendChild(photo);
        else header.classList.add('cv-header--no-photo');
        header.appendChild(text);
        return header;
    }

    // ------------------------------------------------------------------
    // Yerleşimler
    // ------------------------------------------------------------------
    function column(className, children) {
        const col = el('div', className);
        col.setAttribute('data-fit', '');
        return append(col, children);
    }

    function buildDocument(state, def, mode) {
        const root = el('article', `cv cv--${state.template} cv--layout-${def.layout}`);
        if (def.centered) root.classList.add('cv--centered');

        const mainSecs = buildSections(def.main, state, def, mode);
        const sideSecs = buildSections(def.side, state, def, mode);

        switch (def.layout) {
            case 'band-left':
                root.appendChild(buildHeader(state, def, mode, true));
                root.appendChild(append(el('div', 'cv-cols'), [column('cv-side', sideSecs), column('cv-main', mainSecs)]));
                break;

            case 'band-right':
                root.appendChild(buildHeader(state, def, mode, true));
                root.appendChild(append(el('div', 'cv-cols'), [column('cv-main', mainSecs), column('cv-side', sideSecs)]));
                break;

            case 'rail-left':
                root.appendChild(column('cv-side', [buildPhoto(state, def, mode)].concat(sideSecs)));
                root.appendChild(column('cv-main', [buildHeader(state, def, mode, false)].concat(mainSecs)));
                break;

            default: { // single, gutter-dates, gutter-titles
                root.appendChild(buildHeader(state, def, mode, def.photo));
                const body = column('cv-body', mainSecs);
                const footerSecs = buildSections(def.footer, state, def, mode);
                if (footerSecs.length) body.appendChild(append(el('div', 'cv-footer-grid'), footerSecs));
                root.appendChild(body);
            }
        }
        return root;
    }

    // ------------------------------------------------------------------
    // Ölçüm ve sığdırma
    // ------------------------------------------------------------------
    function canvasEl() { return document.getElementById('cvCanvas'); }

    function isOverflowing() {
        const canvas = canvasEl();
        if (!canvas) return false;
        const boxes = canvas.querySelectorAll('[data-fit]');
        for (let i = 0; i < boxes.length; i++) {
            if (boxes[i].scrollHeight > boxes[i].clientHeight + 1) return true;
        }
        return false;
    }

    function setScale(root, scale) {
        root.style.setProperty('--s', scale.toFixed(3));
    }

    /**
     * State'i önizlemeye basar.
     * @param {object} state
     * @param {{mode?: 'preview'|'export', fit?: boolean, scale?: number}} [options]
     * @returns {{scale: number, overflowing: boolean}}
     */
    function render(state, options) {
        const canvas = canvasEl();
        if (!canvas) return { scale: 1, overflowing: false };
        const opts = options || {};
        const mode = opts.mode === 'export' ? 'export' : 'preview';
        const def = TPL.get(state.template);

        const root = buildDocument(state, def, mode);
        let scale = typeof opts.scale === 'number' ? opts.scale : 1;
        setScale(root, scale);
        canvas.replaceChildren(root);
        canvas.dataset.template = state.template;

        let overflowing = isOverflowing();
        if (opts.fit) {
            while (overflowing && scale > MIN_SCALE + 0.0001) {
                scale = Math.max(MIN_SCALE, scale - SCALE_STEP);
                setScale(root, scale);
                overflowing = isOverflowing();
            }
        }
        return { scale, overflowing };
    }

    // ------------------------------------------------------------------
    // CV doluluk kontrolü: puan değil, temel bölümlerin doldurulup doldurulmadığı
    // ------------------------------------------------------------------
    const COMPLETENESS_CHECKS = [
        { label: 'Ad ve soyad', test: s => s.personal.name.trim() && s.personal.surname.trim() },
        { label: 'Profesyonel unvan', test: s => s.personal.title.trim() },
        { label: 'E-posta', test: s => s.personal.email.trim() },
        { label: 'Telefon', test: s => s.personal.phone.trim() },
        { label: 'Özet', test: s => s.personal.about.trim() },
        { label: 'İş deneyimi', test: s => s.experience.some(it => !S.isItemEmpty('experience', it)) },
        { label: 'Eğitim', test: s => s.education.some(it => !S.isItemEmpty('education', it)) },
        { label: 'Beceriler', test: s => S.parseCommaList(s.skills).length > 0 },
        { label: 'Diller', test: s => S.parseCommaList(s.languages).length > 0 }
    ];

    /** @returns {{percent: number, missing: string[]}} */
    function completeness(state) {
        const missing = COMPLETENESS_CHECKS.filter(c => !c.test(state)).map(c => c.label);
        const done = COMPLETENESS_CHECKS.length - missing.length;
        return { percent: Math.round((done / COMPLETENESS_CHECKS.length) * 100), missing };
    }

    CVYap.render = { render, isOverflowing, completeness, SAMPLE, MIN_SCALE };
})(window.CVYap = window.CVYap || {});
