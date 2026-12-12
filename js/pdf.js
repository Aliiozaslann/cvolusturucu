/*
 * CVYap — PDF dışa aktarma
 * Mevcut ve test edilmiş "gerçek canvas'ı viewport sıfırına taşı" yaklaşımı
 * korunmuştur. Farklar: önizleme örnek verileri PDF'e girmez (export modu),
 * dosya adı kullanıcının adından üretilir, taşma varsa kullanıcı uyarılır.
 */
(function (CVYap) {
    'use strict';

    const A4_WIDTH = 794;
    const A4_HEIGHT = 1123;
    const CDN_FALLBACK = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';

    function waitForHtml2Pdf() {
        if (typeof window.html2pdf === 'function') return Promise.resolve();
        // Yerel bundle yüklenemediyse CDN'i dene.
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = CDN_FALLBACK;
            script.onload = () => (typeof window.html2pdf === 'function'
                ? resolve()
                : reject(new Error('PDF kütüphanesi yüklenemedi.')));
            script.onerror = () => reject(new Error('PDF kütüphanesi indirilemedi.'));
            document.head.appendChild(script);
        });
    }

    // requestAnimationFrame arka sekmede çalışmayabilir; kısa timer yeterli.
    const nextFrame = () => new Promise(resolve => setTimeout(resolve, 50));

    function slug(text) {
        const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' };
        return String(text || '')
            .replace(/[çğıöşüÇĞİÖŞÜ]/g, ch => map[ch])
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');
    }

    function buildFilename(state) {
        const name = slug([state.personal.name, state.personal.surname].join(' '));
        return (name ? 'CVYap_' + name : 'CVYap_Ozgecmis') + '.pdf';
    }

    /**
     * @param {object} opts
     * @param {HTMLElement} opts.canvas   #cvCanvas
     * @param {HTMLButtonElement} opts.button
     * @param {() => object} opts.getState
     * @param {(mode: 'preview'|'export') => void} opts.renderAs
     */
    function bindPdfButton(opts) {
        const { canvas, button, getState, renderAs } = opts;
        if (!canvas || !button) return;

        let busy = false;

        button.addEventListener('click', async () => {
            if (busy) return;

            // Taşma kontrolü örnek veriler olmadan yapılmalı.
            renderAs('export');
            const overflowing = CVYap.render.isOverflowing();
            if (overflowing) {
                const proceed = window.confirm(
                    'CV içeriğiniz tek A4 sayfasına sığmıyor. Taşan kısım PDF\'de görünmeyecek.\n\n' +
                    'Metinleri kısaltmanızı öneririz. Yine de indirmek istiyor musunuz?'
                );
                if (!proceed) {
                    renderAs('preview');
                    return;
                }
            }

            busy = true;
            const originalButtonHtml = button.innerHTML;
            const originalCanvasStyle = canvas.getAttribute('style');
            const originalBodyOverflow = document.body.style.overflow;

            button.disabled = true;
            button.setAttribute('aria-busy', 'true');
            button.dataset.pdfStatus = 'preparing';
            button.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> PDF hazırlanıyor...';

            try {
                await waitForHtml2Pdf();

                // Aynı A4 canvas'ı geçici olarak viewport'un sıfır noktasına al;
                // html2canvas kullanıcının gördüğü gerçek CV'yi yakalar.
                canvas.setAttribute('style', [
                    'position: fixed', 'left: 0', 'top: 0',
                    `width: ${A4_WIDTH}px`, `height: ${A4_HEIGHT}px`,
                    `min-width: ${A4_WIDTH}px`, `min-height: ${A4_HEIGHT}px`,
                    `max-width: ${A4_WIDTH}px`, `max-height: ${A4_HEIGHT}px`,
                    'margin: 0', 'transform: none', 'transform-origin: top left',
                    'z-index: 2147483647', 'background: #ffffff',
                    'overflow: hidden', 'visibility: visible'
                ].join(';'));
                document.body.style.overflow = 'hidden';
                await nextFrame();

                const options = {
                    margin: 0,
                    filename: buildFilename(getState()),
                    image: { type: 'jpeg', quality: 1.0 },
                    pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
                    html2canvas: {
                        scale: 2,
                        useCORS: true,
                        allowTaint: false,
                        backgroundColor: '#ffffff',
                        width: A4_WIDTH,
                        height: A4_HEIGHT,
                        windowWidth: A4_WIDTH,
                        windowHeight: A4_HEIGHT,
                        x: 0, y: 0, scrollX: 0, scrollY: 0
                    },
                    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
                };

                const worker = window.html2pdf().set(options).from(canvas);
                const pdf = await worker.toPdf().get('pdf');
                for (let page = pdf.internal.getNumberOfPages(); page > 1; page--) {
                    pdf.deletePage(page);
                }
                await worker.save();
                button.dataset.pdfStatus = 'success';
            } catch (error) {
                console.error('[CVYap] PDF oluşturulamadı:', error);
                button.dataset.pdfStatus = 'error';
                window.alert('PDF oluşturulamadı. Lütfen sayfayı yenileyip tekrar deneyin.');
            } finally {
                if (originalCanvasStyle === null) canvas.removeAttribute('style');
                else canvas.setAttribute('style', originalCanvasStyle);
                document.body.style.overflow = originalBodyOverflow;
                button.disabled = false;
                button.removeAttribute('aria-busy');
                button.innerHTML = originalButtonHtml;
                renderAs('preview');
                busy = false;
            }
        });
    }

    CVYap.pdf = { bindPdfButton, buildFilename };
})(window.CVYap = window.CVYap || {});
