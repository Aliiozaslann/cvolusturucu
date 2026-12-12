/*
 * CVYap — A4 önizleme katmanı
 * State'i #cvCanvas içine basar. Kullanıcı metni her zaman textContent ile
 * yazılır (HTML olarak yorumlanmaz). İki mod:
 *   - preview: boş alanlarda soluk örnek veri gösterilir (cv-placeholder)
 *   - export : örnek veri hiç basılmaz, boş bölümler gizlenir (PDF için)
 */
(function (CVYap) {
    'use strict';

    const S = CVYap.state;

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

    // Kayıt içinde boş kalan alt alanlar için önizleme etiketleri.
    const ITEM_FALLBACKS = Object.freeze({
        education: { school: 'Okul Adı', department: 'Bölüm', date: 'Tarih' },
        experience: { company: 'Şirket', position: 'Pozisyon', date: 'Tarih', description: 'İş açıklaması.' },
        projects: { name: 'Proje Adı', tech: 'Teknolojiler', description: 'Proje açıklaması.' }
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

    const CONTACT_ICONS = Object.freeze({
        phone: 'fa-solid fa-phone',
        email: 'fa-solid fa-envelope',
        location: 'fa-solid fa-location-dot'
    });

    let refs = null;

    function $(id) { return document.getElementById(id); }

    function sectionOf(el) { return el ? el.closest('.cv-section') : null; }

    function collectRefs() {
        const r = {
            canvas: $('cvCanvas'),
            fullName: $('renderFullName'),
            title: $('renderTitle'),
            about: $('renderAbout'),
            phone: $('renderPhone'),
            email: $('renderEmail'),
            location: $('renderLocation'),
            photo: $('renderPhoto'),
            avatarIcon: $('defaultAvatarIcon'),
            skills: $('renderSkills'),
            languages: $('renderLangs'),
            certificates: $('renderCert'),
            education: $('renderEducationList'),
            experience: $('renderExperienceList'),
            projects: $('renderProjectList')
        };
        r.sidebar = r.canvas ? r.canvas.querySelector('.cv-sidebar') : null;
        r.main = r.canvas ? r.canvas.querySelector('.cv-main-content') : null;
        r.contactSection = sectionOf(r.phone || r.email || r.location);
        r.profileBox = r.canvas ? r.canvas.querySelector('.profile-box') : null;
        return r;
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    /** Değer varsa onu, yoksa (preview modunda) soluk örneği yazar. Görünürlük döner. */
    function setText(node, value, sample, mode) {
        if (!node) return false;
        const v = String(value || '').trim();
        if (v) {
            node.textContent = v;
            node.classList.remove('cv-placeholder');
            node.hidden = false;
            return true;
        }
        if (mode === 'preview' && sample) {
            node.textContent = sample;
            node.classList.add('cv-placeholder');
            node.hidden = false;
            return false;
        }
        node.textContent = '';
        node.classList.remove('cv-placeholder');
        node.hidden = true;
        return false;
    }

    function setContact(node, key, value, mode) {
        if (!node) return false;
        const v = String(value || '').trim();
        const text = v || (mode === 'preview' ? SAMPLE[key] : '');
        node.replaceChildren();
        if (!text) {
            node.hidden = true;
            return false;
        }
        const icon = el('i', CONTACT_ICONS[key]);
        icon.setAttribute('aria-hidden', 'true');
        node.append(icon, document.createTextNode(' ' + text));
        node.classList.toggle('cv-placeholder', !v);
        node.hidden = false;
        return Boolean(v);
    }

    function renderList(ul, text, sample, mode) {
        if (!ul) return false;
        let items = S.parseCommaList(text);
        let isSample = false;
        if (!items.length && mode === 'preview' && sample) {
            items = S.parseCommaList(sample);
            isSample = true;
        }
        const frag = document.createDocumentFragment();
        items.forEach(item => frag.appendChild(el('li', isSample ? 'cv-placeholder' : '', item)));
        ul.replaceChildren(frag);
        return items.length > 0 && !isSample;
    }

    /** Bir kayıt alanını yazar; boşsa preview'da soluk etiket, export'ta hiçbir şey. */
    function itemText(tag, className, value, fallback, mode) {
        const v = String(value || '').trim();
        if (!v && mode !== 'preview') return null;
        const node = el(tag, className, v || fallback);
        if (!v) node.classList.add('cv-placeholder');
        return node;
    }

    const ITEM_BUILDERS = {
        education(item, mode) {
            const f = ITEM_FALLBACKS.education;
            return [
                itemText('h4', '', item.school, f.school, mode),
                itemText('div', 'date', item.date, f.date, mode),
                itemText('p', '', item.department, f.department, mode)
            ];
        },
        experience(item, mode) {
            const f = ITEM_FALLBACKS.experience;
            const position = String(item.position || '').trim();
            const company = String(item.company || '').trim();
            let heading;
            if (mode === 'preview') {
                heading = el('h4');
                heading.append(
                    itemText('span', '', position, f.position, mode),
                    document.createTextNode(' - '),
                    itemText('span', '', company, f.company, mode)
                );
            } else if (position || company) {
                heading = el('h4', '', [position, company].filter(Boolean).join(' - '));
            }
            return [
                heading || null,
                itemText('div', 'date', item.date, f.date, mode),
                itemText('p', 'cv-multiline', item.description, f.description, mode)
            ];
        },
        projects(item, mode) {
            const f = ITEM_FALLBACKS.projects;
            return [
                itemText('h4', '', item.name, f.name, mode),
                itemText('div', 'date', item.tech, f.tech, mode),
                itemText('p', 'cv-multiline', item.description, f.description, mode)
            ];
        }
    };

    const ITEM_CLASSES = { education: 'education-item', experience: 'experience-item', projects: 'project-item' };

    function renderItems(container, listName, items, mode) {
        if (!container) return false;
        const frag = document.createDocumentFragment();
        let count = 0;
        (items || []).forEach(item => {
            if (S.isItemEmpty(listName, item)) return; // tamamen boş kayıt basılmaz
            const wrap = el('div', ITEM_CLASSES[listName]);
            ITEM_BUILDERS[listName](item, mode).forEach(child => { if (child) wrap.appendChild(child); });
            frag.appendChild(wrap);
            count++;
        });
        if (count === 0 && mode === 'preview' && SAMPLE_ITEMS[listName]) {
            const sample = el('div', ITEM_CLASSES[listName] + ' cv-placeholder');
            ITEM_BUILDERS[listName](SAMPLE_ITEMS[listName], mode).forEach(child => { if (child) sample.appendChild(child); });
            frag.appendChild(sample);
        }
        container.replaceChildren(frag);
        return count > 0;
    }

    function renderPhoto(photo, mode) {
        // PDF'te fotoğraf yoksa boş avatar dairesi basılmaz.
        if (refs.profileBox) refs.profileBox.hidden = mode === 'export' && !photo;
        if (!refs.photo) return;
        if (photo) {
            if (refs.photo.getAttribute('src') !== photo) refs.photo.src = photo;
            refs.photo.style.display = 'block';
            if (refs.avatarIcon) refs.avatarIcon.style.display = 'none';
        } else {
            refs.photo.removeAttribute('src');
            refs.photo.style.display = 'none';
            if (refs.avatarIcon) refs.avatarIcon.style.display = '';
        }
    }

    /** Bölümü export modunda içerik yoksa gizler; preview'da her zaman gösterir. */
    function toggleSection(section, hasContent, mode) {
        if (!section) return;
        section.hidden = mode === 'export' && !hasContent;
    }

    /**
     * State'i önizlemeye basar.
     * @param {object} state
     * @param {{mode?: 'preview'|'export'}} [options]
     */
    function render(state, options) {
        if (!refs) refs = collectRefs();
        if (!refs.canvas) return;
        const mode = options && options.mode === 'export' ? 'export' : 'preview';
        const p = state.personal;

        // Şablon sınıfı: mevcut diğer sınıfları koruyarak sadece şablonu değiştir.
        S.TEMPLATES.forEach(t => refs.canvas.classList.toggle(t, t === state.template));
        refs.canvas.classList.add('a4-paper');

        // İsim: ikisi de boşsa örnek isim; biri doluysa sadece dolu olan.
        const fullName = [p.name, p.surname].map(s => String(s || '').trim()).filter(Boolean).join(' ');
        setText(refs.fullName, fullName.toLocaleUpperCase('tr-TR'),
            (SAMPLE.name + ' ' + SAMPLE.surname).toLocaleUpperCase('tr-TR'), mode);
        setText(refs.title, p.title, SAMPLE.title, mode);

        const hasAbout = setText(refs.about, p.about, SAMPLE.about, mode);
        if (refs.about) refs.about.classList.add('cv-multiline');
        toggleSection(sectionOf(refs.about), hasAbout, mode);

        const hasContact = [
            setContact(refs.phone, 'phone', p.phone, mode),
            setContact(refs.email, 'email', p.email, mode),
            setContact(refs.location, 'location', p.location, mode)
        ].some(Boolean);
        toggleSection(refs.contactSection, hasContact, mode);

        renderPhoto(p.photo, mode);

        toggleSection(sectionOf(refs.skills), renderList(refs.skills, state.skills, SAMPLE.skills, mode), mode);
        toggleSection(sectionOf(refs.languages), renderList(refs.languages, state.languages, SAMPLE.languages, mode), mode);
        toggleSection(sectionOf(refs.certificates), renderList(refs.certificates, state.certificates, SAMPLE.certificates, mode), mode);

        toggleSection(sectionOf(refs.education), renderItems(refs.education, 'education', state.education, mode), mode);
        toggleSection(sectionOf(refs.experience), renderItems(refs.experience, 'experience', state.experience, mode), mode);
        toggleSection(sectionOf(refs.projects), renderItems(refs.projects, 'projects', state.projects, mode), mode);
    }

    /** İçerik A4 sayfasından taşıyor mu? (PDF'de kesilecek kısım var mı) */
    function isOverflowing() {
        if (!refs) refs = collectRefs();
        if (!refs.canvas) return false;
        // Bölümler sütun içinde alanı paylaştığı için taşan bir bölüm bir sonrakinin
        // üstüne binebilir; bu yüzden hem sütunlar hem tek tek bölümler ölçülür.
        const boxes = [refs.main, refs.sidebar]
            .concat(Array.from(refs.canvas.querySelectorAll('.cv-section')))
            .filter(box => box && !box.hidden);
        return boxes.some(box => box.scrollHeight > box.clientHeight + 2);
    }

    // CV doluluk kontrolü: puan değil, temel bölümlerin doldurulup doldurulmadığı.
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

    CVYap.render = { render, isOverflowing, completeness, SAMPLE };
})(window.CVYap = window.CVYap || {});
