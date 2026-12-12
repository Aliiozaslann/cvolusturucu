/*
 * CVYap — Arayüz kontrolleri
 * Form alanlarını state'e bağlar; adımlar, sayfa geçişleri, şablon seçimi,
 * zoom, fotoğraf, doğrulama, sıfırlama ve kayıt göstergesi burada.
 * Bu modül önizlemeye doğrudan dokunmaz: sadece store.update çağırır.
 */
(function (CVYap) {
    'use strict';

    const S = CVYap.state;
    const $ = id => document.getElementById(id);

    // Basit alanlar: input id → state yolu
    const FIELD_MAP = Object.freeze({
        inputName: ['personal', 'name'],
        inputSurname: ['personal', 'surname'],
        inputTitle: ['personal', 'title'],
        inputEmail: ['personal', 'email'],
        inputPhone: ['personal', 'phone'],
        inputLocation: ['personal', 'location'],
        inputAbout: ['personal', 'about'],
        inputSkills: ['skills'],
        inputLangs: ['languages'],
        inputCert: ['certificates']
    });

    // Tekrarlı bölümlerin form tanımı (etiketler ve kurgusal örnekler)
    const LIST_EDITORS = Object.freeze({
        projects: {
            containerId: 'projectsContainer',
            addBtnId: 'btnAddProject',
            fields: [
                { key: 'name', label: 'Proje Adı', placeholder: 'Örn: E-Ticaret Uygulaması' },
                { key: 'tech', label: 'Teknolojiler', placeholder: 'Örn: React, Node.js' },
                { key: 'description', label: 'Açıklama', placeholder: 'Proje detayları...', multiline: true }
            ]
        },
        education: {
            containerId: 'educationContainer',
            addBtnId: 'btnAddEducation',
            fields: [
                { key: 'school', label: 'Okul / Üniversite', placeholder: 'Örn: Örnek Üniversitesi' },
                { key: 'department', label: 'Bölüm', placeholder: 'Örn: Bilgisayar Mühendisliği' },
                { key: 'date', label: 'Tarih', placeholder: 'Örn: 2018 - 2022' }
            ]
        },
        experience: {
            containerId: 'experienceContainer',
            addBtnId: 'btnAddExperience',
            fields: [
                { key: 'company', label: 'Şirket', placeholder: 'Örn: Örnek Teknoloji A.Ş.' },
                { key: 'position', label: 'Pozisyon', placeholder: 'Örn: Frontend Developer' },
                { key: 'date', label: 'Tarih', placeholder: 'Örn: 2022 - Günümüz' },
                { key: 'description', label: 'Açıklama', placeholder: 'Yaptığınız işleri kısaca anlatın...', multiline: true }
            ]
        }
    });

    const PHOTO_MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB üstü dosyayı hiç okuma
    const PHOTO_MAX_SIDE = 360;                     // Kaydedilen fotoğrafın en uzun kenarı (px)

    let store = null;

    // ------------------------------------------------------------------
    // Yardımcılar
    // ------------------------------------------------------------------
    function getPath(obj, path) {
        return path.reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : ''), obj);
    }

    function setPath(obj, path, value) {
        const last = path[path.length - 1];
        const parent = path.slice(0, -1).reduce((acc, key) => acc[key], obj);
        parent[last] = value;
    }

    function on(el, type, handler) {
        if (el) el.addEventListener(type, handler);
    }

    // ------------------------------------------------------------------
    // Basit alanlar
    // ------------------------------------------------------------------
    function bindSimpleFields() {
        Object.keys(FIELD_MAP).forEach(id => {
            const input = $(id);
            if (!input) return;
            input.addEventListener('input', () => {
                const value = input.value;
                store.update(draft => { setPath(draft, FIELD_MAP[id], value); }, { source: 'form' });
            });
        });
    }

    function syncSimpleFields(state) {
        Object.keys(FIELD_MAP).forEach(id => {
            const input = $(id);
            if (!input) return;
            const value = getPath(state, FIELD_MAP[id]);
            if (input.value !== value) input.value = value;
        });
    }

    // ------------------------------------------------------------------
    // Doğrulama (engellemez, sadece uyarır)
    // ------------------------------------------------------------------
    const VALIDATORS = {
        inputEmail: {
            errorId: 'emailError',
            test: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)
        },
        inputPhone: {
            errorId: 'phoneError',
            test: v => /^[+()\d\s-]+$/.test(v) && (v.replace(/\D/g, '').length >= 10 && v.replace(/\D/g, '').length <= 15)
        }
    };

    function validateField(id, showErrors) {
        const input = $(id);
        const rule = VALIDATORS[id];
        if (!input || !rule) return true;
        const value = input.value.trim();
        const valid = !value || rule.test(value);
        const errorEl = $(rule.errorId);
        if (valid) {
            input.removeAttribute('aria-invalid');
            if (errorEl) errorEl.style.display = 'none';
        } else if (showErrors) {
            input.setAttribute('aria-invalid', 'true');
            if (errorEl) errorEl.style.display = 'block';
        }
        return valid;
    }

    function bindValidation() {
        Object.keys(VALIDATORS).forEach(id => {
            const input = $(id);
            if (!input) return;
            const errorEl = $(VALIDATORS[id].errorId);
            if (errorEl) input.setAttribute('aria-describedby', errorEl.id);
            // Yazarken sadece hata kalktığında güncelle; hatayı alan terk edilince göster.
            input.addEventListener('input', () => validateField(id, input.getAttribute('aria-invalid') === 'true'));
            input.addEventListener('blur', () => validateField(id, true));
        });
    }

    // ------------------------------------------------------------------
    // Tekrarlı bölümler (Proje / Eğitim / Deneyim)
    // ------------------------------------------------------------------
    function buildItemEditor(listName, item, index) {
        const config = LIST_EDITORS[listName];
        const wrap = document.createElement('div');
        wrap.className = 'dynamic-item form-section';
        wrap.dataset.id = item.id;

        const grid = document.createElement('div');
        grid.className = 'form-grid';

        config.fields.forEach(field => {
            const group = document.createElement('div');
            group.className = 'form-group' + (field.multiline ? ' form-group--full' : '');
            const inputId = `${listName}-${item.id}-${field.key}`;

            const label = document.createElement('label');
            label.htmlFor = inputId;
            label.textContent = field.label;

            const input = document.createElement(field.multiline ? 'textarea' : 'input');
            if (field.multiline) input.rows = 3;
            else input.type = 'text';
            input.id = inputId;
            input.className = 'dyn-input';
            input.placeholder = field.placeholder;
            input.value = item[field.key] || '';
            input.dataset.field = field.key;

            group.append(label, input);
            grid.appendChild(group);
        });

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-outline btn-delete-item';
        del.dataset.action = 'delete';
        del.setAttribute('aria-label', `${index + 1}. kaydı sil`);
        del.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Sil';

        wrap.append(grid, del);
        return wrap;
    }

    function renderListEditor(listName, state) {
        const config = LIST_EDITORS[listName];
        const container = $(config.containerId);
        if (!container) return;
        const frag = document.createDocumentFragment();
        state[listName].forEach((item, i) => frag.appendChild(buildItemEditor(listName, item, i)));
        container.replaceChildren(frag);

        const addBtn = $(config.addBtnId);
        if (addBtn) addBtn.disabled = state[listName].length >= S.MAX_LIST_ITEMS;
    }

    function bindListEditors() {
        Object.keys(LIST_EDITORS).forEach(listName => {
            const config = LIST_EDITORS[listName];
            const container = $(config.containerId);
            const addBtn = $(config.addBtnId);
            if (!container) return;

            on(addBtn, 'click', () => {
                const newItem = S.createEmptyItem(listName);
                store.update(draft => { draft[listName].push(newItem); }, { source: 'list' });
                renderListEditor(listName, store.getState());
                const first = container.querySelector(`[data-id="${newItem.id}"] .dyn-input`);
                if (first) first.focus();
            });

            // Olay delegasyonu: her kayıt için ayrı dinleyici yok → sızıntı yok.
            container.addEventListener('input', e => {
                const input = e.target.closest('.dyn-input');
                const itemEl = e.target.closest('.dynamic-item');
                if (!input || !itemEl) return;
                const id = itemEl.dataset.id;
                const field = input.dataset.field;
                const value = input.value;
                store.update(draft => {
                    const target = draft[listName].find(it => it.id === id);
                    if (target) target[field] = value;
                }, { source: 'form' });
            });

            container.addEventListener('click', e => {
                const btn = e.target.closest('[data-action="delete"]');
                const itemEl = e.target.closest('.dynamic-item');
                if (!btn || !itemEl) return;
                const id = itemEl.dataset.id;
                const item = store.getState()[listName].find(it => it.id === id);
                if (item && !S.isItemEmpty(listName, item) &&
                    !window.confirm('Bu kaydı silmek istediğinize emin misiniz?')) {
                    return;
                }
                store.update(draft => {
                    draft[listName] = draft[listName].filter(it => it.id !== id);
                }, { source: 'list' });
                renderListEditor(listName, store.getState());
            });
        });
    }

    // ------------------------------------------------------------------
    // Fotoğraf: küçültüp JPEG data URL olarak sakla (kota dostu)
    // ------------------------------------------------------------------
    function resizeImage(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Dosya okunamadı.'));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error('Görsel açılamadı.'));
                img.onload = () => {
                    const ratio = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.width, img.height));
                    const w = Math.max(1, Math.round(img.width * ratio));
                    const h = Math.max(1, Math.round(img.height * ratio));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff'; // şeffaf PNG'ler JPEG'de siyah olmasın
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.85));
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    function bindPhoto() {
        const input = $('inputPhoto');
        const removeBtn = $('btnRemovePhoto');
        on(input, 'change', async () => {
            const file = input.files && input.files[0];
            if (!file) return;
            if (!/^image\//.test(file.type)) {
                window.alert('Lütfen bir görsel dosyası seçin (JPG, PNG, WebP).');
                input.value = '';
                return;
            }
            if (file.size > PHOTO_MAX_INPUT_BYTES) {
                window.alert('Fotoğraf 10 MB\'dan küçük olmalı.');
                input.value = '';
                return;
            }
            try {
                const dataUrl = await resizeImage(file);
                store.update(draft => { draft.personal.photo = dataUrl; }, { source: 'photo' });
            } catch (err) {
                console.error('[CVYap] Fotoğraf işlenemedi:', err);
                window.alert('Fotoğraf yüklenemedi. Farklı bir dosya deneyin.');
            }
        });
        on(removeBtn, 'click', () => {
            if (input) input.value = '';
            store.update(draft => { draft.personal.photo = ''; }, { source: 'photo' });
        });
    }

    function syncPhotoControls(state) {
        const removeBtn = $('btnRemovePhoto');
        if (removeBtn) removeBtn.hidden = !state.personal.photo;
    }

    // ------------------------------------------------------------------
    // Sayfa geçişleri
    // ------------------------------------------------------------------
    function showLandingPage() {
        const landing = $('landingPage');
        const workspace = $('editorWorkspace');
        if (workspace) workspace.classList.remove('active');
        if (landing) landing.classList.add('active');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function showEditorWorkspace() {
        const landing = $('landingPage');
        const workspace = $('editorWorkspace');
        if (landing) landing.classList.remove('active');
        if (workspace) workspace.classList.add('active');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function bindNavigation() {
        on($('btnStartNow'), 'click', showEditorWorkspace);
        on($('quickStartBtn'), 'click', showEditorWorkspace);
        on($('btnBackToHome'), 'click', showLandingPage);

        document.querySelectorAll('.btn-select').forEach(btn => {
            btn.addEventListener('click', e => {
                const card = e.currentTarget.closest('.template-card');
                const template = card ? card.getAttribute('data-template') : null;
                if (template && S.isValidTemplate(template)) {
                    store.update(draft => { draft.template = template; }, { source: 'template' });
                }
                showEditorWorkspace();
            });
        });
    }

    // ------------------------------------------------------------------
    // Adımlar
    // ------------------------------------------------------------------
    function renderSteps(step) {
        const total = S.TOTAL_STEPS;
        document.querySelectorAll('.step-tab').forEach(tab => {
            const active = parseInt(tab.getAttribute('data-step'), 10) === step;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        document.querySelectorAll('.step-content').forEach(content => {
            content.classList.toggle('active', content.id === `step-${step}`);
        });

        const btnPrev = $('btnPrev');
        const btnNext = $('btnNext');
        if (btnPrev) {
            btnPrev.innerHTML = step === 1
                ? '<i class="fa-solid fa-house" aria-hidden="true"></i> Ana Sayfa'
                : '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i> Geri';
        }
        if (btnNext) {
            if (step === total) {
                btnNext.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Tamamla';
                btnNext.classList.add('btn-finish');
            } else {
                btnNext.innerHTML = 'Devam <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
                btnNext.classList.remove('btn-finish');
            }
        }

        const bar = $('progressBar');
        const text = $('progressText');
        if (bar) bar.style.width = `${(step / total) * 100}%`;
        if (text) text.textContent = `Adım ${step} / ${total}`;
    }

    function goToStep(step) {
        const clamped = Math.min(Math.max(step, 1), S.TOTAL_STEPS);
        store.update(draft => { draft.step = clamped; }, { source: 'step' });
        const panel = document.querySelector('.editor-panel');
        if (panel) panel.scrollTo(0, 0);
    }

    function finish() {
        // Son adım: kullanıcıyı önizleme ve PDF butonuna götür.
        const btn = $('downloadPdf');
        const preview = document.querySelector('.preview-panel');
        if (preview) preview.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (btn) {
            btn.focus({ preventScroll: true });
            btn.classList.remove('attention');
            void btn.offsetWidth; // animasyonu yeniden başlat
            btn.classList.add('attention');
        }
    }

    function bindSteps() {
        document.querySelectorAll('.step-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const step = parseInt(tab.getAttribute('data-step'), 10);
                if (step) goToStep(step);
            });
        });
        on($('btnNext'), 'click', () => {
            const step = store.getState().step;
            if (step < S.TOTAL_STEPS) goToStep(step + 1);
            else finish();
        });
        on($('btnPrev'), 'click', () => {
            const step = store.getState().step;
            if (step > 1) goToStep(step - 1);
            else showLandingPage();
        });
    }

    // ------------------------------------------------------------------
    // Şablon galerisi (editör) ve zoom
    // ------------------------------------------------------------------
    function thumbSrc(id) { return 'img/sablonlar/' + id + '.webp?v=3'; }

    function closePicker() {
        const dialog = $('templatePicker');
        if (!dialog) return;
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else dialog.removeAttribute('open');
        const btn = $('btnTemplatePicker');
        if (btn) btn.focus({ preventScroll: true });
    }

    function openPicker() {
        const dialog = $('templatePicker');
        if (!dialog) return;
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
        const current = dialog.querySelector('.tpl-option[aria-checked="true"]');
        if (current) current.focus({ preventScroll: false });
    }

    function buildPicker() {
        const grid = $('templatePickerGrid');
        if (!grid || !CVYap.templates) return;
        const frag = document.createDocumentFragment();
        S.TEMPLATES.forEach((id, i) => {
            const def = CVYap.templates.get(id);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tpl-option';
            btn.setAttribute('role', 'radio');
            btn.setAttribute('aria-checked', 'false');
            btn.dataset.template = id;

            const figure = document.createElement('span');
            figure.className = 'tpl-option-thumb';
            const img = document.createElement('img');
            img.src = thumbSrc(id);
            img.width = 240;
            img.height = 340;
            img.loading = 'lazy';
            img.decoding = 'async';
            img.alt = '';
            figure.appendChild(img);

            const body = document.createElement('span');
            body.className = 'tpl-option-body';
            const num = document.createElement('span');
            num.className = 'tpl-option-tag';
            num.textContent = String(i + 1).padStart(2, '0') + ' · ' + def.tag;
            const name = document.createElement('strong');
            name.className = 'tpl-option-name';
            name.textContent = def.name;
            const desc = document.createElement('span');
            desc.className = 'tpl-option-desc';
            desc.textContent = def.summary || '';
            body.append(num, name, desc);

            const check = document.createElement('span');
            check.className = 'tpl-option-check';
            check.setAttribute('aria-hidden', 'true');
            check.innerHTML = '<i class="fa-solid fa-check"></i>';

            btn.append(figure, body, check);
            frag.appendChild(btn);
        });
        grid.replaceChildren(frag);
    }

    function bindTemplatePicker() {
        buildPicker();
        const dialog = $('templatePicker');
        on($('btnTemplatePicker'), 'click', openPicker);
        if (!dialog) return;

        dialog.addEventListener('click', e => {
            const option = e.target.closest('.tpl-option');
            if (option) {
                const id = option.dataset.template;
                if (S.isValidTemplate(id)) {
                    store.update(draft => { draft.template = id; }, { source: 'template' });
                }
                closePicker();
                return;
            }
            // Kapat butonu veya pencere dışındaki karartılmış alan
            if (e.target.closest('[data-close-picker]') || e.target === dialog) closePicker();
        });

        // Ok tuşlarıyla seçenekler arasında gezinme
        dialog.addEventListener('keydown', e => {
            const options = Array.from(dialog.querySelectorAll('.tpl-option'));
            const idx = options.indexOf(document.activeElement);
            if (idx === -1) return;
            const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!delta) return;
            e.preventDefault();
            options[(idx + delta + options.length) % options.length].focus();
        });
    }

    function syncTemplateSelect(state) {
        const def = CVYap.templates ? CVYap.templates.get(state.template) : null;
        const name = $('currentTemplateName');
        const thumb = $('currentTemplateThumb');
        if (name && def && name.textContent !== def.name) name.textContent = def.name;
        if (thumb && thumb.getAttribute('src') !== thumbSrc(state.template)) thumb.src = thumbSrc(state.template);
        document.querySelectorAll('#templatePickerGrid .tpl-option').forEach(opt => {
            opt.setAttribute('aria-checked', opt.dataset.template === state.template ? 'true' : 'false');
        });
    }

    function bindZoom() {
        const canvas = $('cvCanvas');
        const container = document.querySelector('.canvas-container');
        const buttons = Array.from(document.querySelectorAll('.btn-zoom'));
        if (!canvas || !buttons.length) return;

        // Dar ekranlarda (telefon) sayfa varsayılan olarak genişliğe sığdırılır.
        const narrow = () => window.matchMedia('(max-width: 900px)').matches;
        let mode = narrow() ? 'Sığdır' : '100%';
        if (mode === 'Sığdır') {
            buttons.forEach(b => b.classList.toggle('active', b.textContent.trim() === 'Sığdır'));
        }

        function apply() {
            let scale = 1;
            if (mode === '75%') scale = 0.75;
            else if (mode === 'Sığdır' && container) {
                const cs = getComputedStyle(container);
                const inner = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
                scale = Math.min(inner / 794, 1);
            }
            scale = Math.max(scale, 0.2);
            canvas.style.transform = `scale(${scale})`;
            canvas.style.transformOrigin = 'top center';
            // transform yerleşim kutusunu küçültmez; boşluğu negatif kenar boşluğuyla kapat.
            const dx = (794 * (scale - 1)) / 2;
            canvas.style.marginLeft = dx + 'px';
            canvas.style.marginRight = dx + 'px';
            canvas.style.marginBottom = (1123 * (scale - 1)) + 'px';
        }
        apply();

        buttons.forEach(btn => {
            btn.addEventListener('click', e => {
                const target = e.currentTarget;
                buttons.forEach(b => b.classList.toggle('active', b === target));
                mode = target.textContent.trim();
                apply();
            });
        });

        // Editör açıldığında (display:none → görünür) ve ekran boyutu değiştiğinde yeniden sığdır.
        let resizeTimer = null;
        const refit = () => {
            if (mode !== 'Sığdır') return;
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(apply, 60);
        };
        if (container && 'ResizeObserver' in window) new ResizeObserver(refit).observe(container);
        window.addEventListener('resize', refit);
    }

    // ------------------------------------------------------------------
    // Kayıt göstergesi ve sıfırlama
    // ------------------------------------------------------------------
    const STATUS_TEXT = {
        pending: 'Kaydediliyor…',
        restored: 'Önceki taslağınız geri yüklendi',
        cleared: 'Taslak silindi',
        saved: 'Taslak bu tarayıcıya kaydedildi',
        'saved-without-photo': 'Taslak kaydedildi (fotoğraf çok büyük olduğu için kaydedilemedi)',
        unavailable: 'Tarayıcı depolaması kapalı: sayfa yenilenirse veriler kaybolur',
        error: 'Taslak kaydedilemedi'
    };

    function showSaveStatus(status) {
        const el = $('saveStatus');
        if (!el) return;
        el.textContent = STATUS_TEXT[status] || '';
        el.dataset.status = status;
    }

    function bindReset(onReset) {
        on($('btnResetDraft'), 'click', () => {
            const ok = window.confirm(
                'Tüm CV bilgileriniz bu tarayıcıdan silinecek ve form boşaltılacak. Bu işlem geri alınamaz.\n\nDevam etmek istiyor musunuz?'
            );
            if (ok) onReset();
        });
    }

    function syncCompleteness(result) {
        const el = $('completenessValue');
        if (!el) return;
        el.textContent = '%' + result.percent;
        el.dataset.level = result.percent >= 80 ? 'high' : result.percent >= 45 ? 'mid' : 'low';
        const holder = el.parentElement;
        if (holder) {
            holder.title = result.missing.length
                ? 'Eksik bölümler: ' + result.missing.join(', ')
                : 'Temel bölümlerin hepsi dolu';
        }
    }

    /**
     * Taşma uyarısı ve otomatik küçültme bilgisi.
     * @param {boolean} isOverflowing  en küçük ölçekte bile sığmıyor mu
     * @param {number} [scale]         uygulanan yazı ölçeği (1 = %100)
     */
    function syncOverflowWarning(isOverflowing, scale) {
        const warn = $('overflowWarning');
        if (warn) warn.hidden = !isOverflowing;
        const info = $('fitInfo');
        if (info) {
            const shrunk = !isOverflowing && typeof scale === 'number' && scale < 0.995;
            info.hidden = !shrunk;
            if (shrunk) info.textContent = 'Sayfaya sığması için yazılar %' + Math.round((1 - scale) * 100) + ' küçültüldü';
        }
    }

    /** Tüm form alanlarını state'ten yeniden doldurur (yükleme / sıfırlama sonrası). */
    function syncAll(state) {
        syncSimpleFields(state);
        Object.keys(LIST_EDITORS).forEach(listName => renderListEditor(listName, state));
        Object.keys(VALIDATORS).forEach(id => validateField(id, Boolean($(id) && $(id).value)));
        const photoInput = $('inputPhoto');
        if (photoInput && !state.personal.photo) photoInput.value = '';
    }

    function init(appStore, handlers) {
        store = appStore;
        bindSimpleFields();
        bindValidation();
        bindListEditors();
        bindPhoto();
        bindNavigation();
        bindSteps();
        bindTemplatePicker();
        bindZoom();
        bindReset(handlers.onReset);
    }

    CVYap.ui = {
        init,
        syncAll,
        renderSteps,
        syncTemplateSelect,
        syncPhotoControls,
        showSaveStatus,
        syncOverflowWarning,
        syncCompleteness,
        showEditorWorkspace,
        showLandingPage
    };
})(window.CVYap = window.CVYap || {});
