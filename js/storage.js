/*
 * CVYap — Tarayıcı depolama (localStorage)
 * - Sürüm bilgili anahtar, bozuk veride güvenli geri dönüş
 * - Debounce'lu otomatik kayıt + sayfa kapanırken anında kayıt
 * - Kota dolarsa fotoğrafsız kaydetmeyi dener ve durumu bildirir
 */
(function (CVYap) {
    'use strict';

    const KEY = 'cvyap:draft:v1';
    const CORRUPT_KEY = 'cvyap:draft:corrupt';
    const SAVE_DELAY = 400;

    function isAvailable() {
        try {
            const probe = '__cvyap_probe__';
            window.localStorage.setItem(probe, '1');
            window.localStorage.removeItem(probe);
            return true;
        } catch (e) {
            return false; // Gizli mod / engellenmiş depolama
        }
    }

    const available = isAvailable();

    /** Kayıtlı taslağı döndürür; yoksa veya okunamazsa null. */
    function load() {
        if (!available) return null;
        let raw;
        try {
            raw = window.localStorage.getItem(KEY);
        } catch (e) {
            return null;
        }
        if (!raw) return null;

        try {
            const parsed = JSON.parse(raw);
            return CVYap.state.normalizeState(parsed);
        } catch (err) {
            // Veriyi silmek yerine kenara al: kullanıcı verisi asla sessizce yok olmasın.
            console.warn('[CVYap] Kayıtlı taslak okunamadı, yedeklendi:', err);
            try { window.localStorage.setItem(CORRUPT_KEY, raw); } catch (e) { /* yoksay */ }
            return null;
        }
    }

    function isQuotaError(err) {
        return err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
    }

    /**
     * Anında kaydeder. Dönüş: 'saved' | 'saved-without-photo' | 'unavailable' | 'error'
     */
    function saveNow(state) {
        if (!available) return 'unavailable';
        try {
            window.localStorage.setItem(KEY, JSON.stringify(state));
            return 'saved';
        } catch (err) {
            if (isQuotaError(err) && state.personal && state.personal.photo) {
                try {
                    const lite = JSON.parse(JSON.stringify(state));
                    lite.personal.photo = '';
                    window.localStorage.setItem(KEY, JSON.stringify(lite));
                    return 'saved-without-photo';
                } catch (e) { /* aşağıya düş */ }
            }
            console.error('[CVYap] Taslak kaydedilemedi:', err);
            return 'error';
        }
    }

    function clear() {
        if (!available) return;
        try { window.localStorage.removeItem(KEY); } catch (e) { /* yoksay */ }
    }

    /**
     * Store'a bağlanır: her değişiklikte debounce ile kaydeder.
     * onStatus(status) → 'pending' | saveNow dönüşleri
     */
    function attachAutosave(store, onStatus) {
        let timer = null;
        const report = typeof onStatus === 'function' ? onStatus : function () {};

        function flush() {
            if (timer === null) return;
            clearTimeout(timer);
            timer = null;
            report(saveNow(store.getState()));
        }

        store.subscribe((state, meta) => {
            if (meta && meta.skipSave) return;
            if (timer !== null) clearTimeout(timer);
            report('pending');
            timer = setTimeout(() => {
                timer = null;
                report(saveNow(store.getState()));
            }, SAVE_DELAY);
        });

        // Sekme kapanırken / arka plana alınırken bekleyen kaydı yaz.
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flush();
        });

        return { flush };
    }

    CVYap.storage = { KEY, available, load, saveNow, clear, attachAutosave };
})(window.CVYap = window.CVYap || {});
