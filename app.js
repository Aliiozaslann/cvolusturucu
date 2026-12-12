/*
 * CVYap — Uygulama girişi
 * Modüller (js/state.js, js/storage.js, js/render.js, js/pdf.js, js/ui.js)
 * bu dosyadan önce yüklenir. Burada sadece birbirlerine bağlanırlar:
 *
 *   form (ui) ──update──▶ store (state) ──subscribe──▶ önizleme (render)
 *                                         └──────────▶ otomatik kayıt (storage)
 */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const CVYap = window.CVYap || {};
    const { state: S, storage, render: R, ui, pdf } = CVYap;

    if (!S || !CVYap.templates || !storage || !R || !ui || !pdf) {
        console.error('[CVYap] Modüller yüklenemedi. js/ klasörünün yayınlandığından emin olun.');
        return;
    }

    // 1) Başlangıç state'i: kayıtlı taslak > boş state
    const saved = storage.load();
    const store = S.createStore(saved || S.createEmptyState());

    // 2) Önizleme: tek bir kare içinde toplu render (her tuşta en fazla bir boyama)
    let frameRequested = false;
    let lastStep = null;

    function paint() {
        frameRequested = false;
        const state = store.getState();

        // 1) Örnek veriler olmadan (PDF ile aynı içerik) ölç ve gerekirse yazıyı küçült.
        const fit = R.render(state, { mode: 'export', fit: true });
        // 2) Kullanıcıya aynı ölçekte, boş alanlarda soluk örnekli önizleme göster.
        R.render(state, { mode: 'preview', scale: fit.scale });

        ui.syncOverflowWarning(fit.overflowing, fit.scale);
        ui.syncCompleteness(R.completeness(state));
        ui.syncTemplateSelect(state);
        ui.syncPhotoControls(state);
        if (state.step !== lastStep) {
            ui.renderSteps(state.step);
            lastStep = state.step;
        }
    }

    function schedulePaint() {
        if (frameRequested) return;
        frameRequested = true;
        // Arka plan sekmesinde rAF durabilir; bu yüzden kısa timer kullanılıyor.
        setTimeout(paint, 16);
    }

    store.subscribe(schedulePaint);

    // 3) Otomatik kayıt
    storage.attachAutosave(store, ui.showSaveStatus);

    // URL'den gelen şablon (sablonlar.html bağlantıları) kayıtlı şablonun önüne geçer.
    const params = new URLSearchParams(window.location.search);
    const requestedTemplate = params.get('template');
    if (requestedTemplate && S.isValidTemplate(requestedTemplate) &&
        store.getState().template !== requestedTemplate) {
        store.update(draft => { draft.template = requestedTemplate; }, { source: 'url' });
    }

    // 4) Arayüz
    ui.init(store, {
        onReset() {
            const fresh = S.createEmptyState();
            fresh.template = store.getState().template;
            storage.clear();
            store.replace(fresh, { source: 'reset', skipSave: true });
            ui.syncAll(store.getState());
            ui.showSaveStatus(storage.available ? 'cleared' : 'unavailable');
        }
    });

    pdf.bindPdfButton({
        canvas: document.getElementById('cvCanvas'),
        button: document.getElementById('downloadPdf'),
        getState: () => store.getState(),
        renderAs: mode => (mode === 'export'
            ? R.render(store.getState(), { mode: 'export', fit: true })
            : paint())
    });

    // Yazı tipleri yüklendiğinde ölçüler değişir: yeniden ölç ve çiz.
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(schedulePaint);
        if (typeof document.fonts.addEventListener === 'function') {
            document.fonts.addEventListener('loadingdone', schedulePaint);
        }
    }

    // 5) İlk boyama ve form doldurma
    ui.syncAll(store.getState());
    paint();
    if (saved) ui.showSaveStatus('restored');
    else if (!storage.available) ui.showSaveStatus('unavailable');

    // Google tarafından taranabilir iç bağlantılar için URL üzerinden editör açma.
    if (window.location.hash === '#editorWorkspace' || requestedTemplate) {
        ui.showEditorWorkspace();
    }

    // Geliştirici konsolundan inceleme için: CVYap.store.getState()
    CVYap.store = store;
});
