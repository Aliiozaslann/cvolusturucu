/*
 * CVYap — Şablon tanımları
 * Her şablon; yerleşimini (layout), bölüm sırasını, bölümlerin hangi sütunda
 * duracağını, liste stillerini ve başlık etiketlerini burada tanımlar.
 * Görsel kimlik css/cv-templates.css içindeki .cv--<id> sınıfındadır.
 *
 * Kimlikler (id) eski sürümlerle aynı tutuldu: kayıtlı taslaklar ve
 * ?template= bağlantıları bozulmaz. Görünen adlar yenidir.
 *
 * layout değerleri:
 *   single          — tek sütun
 *   band-left       — üstte tam genişlik başlık bandı, altta solda dar sütun
 *   rail-left       — tam yükseklikte sol ray (başlık sağ sütunun üstünde)
 *   band-right      — üstte başlık, altta sağda dar sütun
 *   gutter-dates    — tek sütun, tarihler solda ayrı bir sütunda
 *   gutter-titles   — tek sütun, bölüm başlıkları solda ayrı bir sütunda
 *
 * Bölüm anahtarları: about, experience, education, projects, skills,
 *                    languages, certificates, contact
 */
(function (CVYap) {
    'use strict';

    const DEFAULT_LABELS = Object.freeze({
        about: 'Profil',
        experience: 'İş Deneyimi',
        education: 'Eğitim',
        projects: 'Projeler',
        skills: 'Beceriler',
        languages: 'Diller',
        certificates: 'Sertifikalar',
        contact: 'İletişim'
    });

    const LIST = Object.freeze({
        // Tanımlar CVYap.state.TEMPLATES ile aynı sırada olmalı.
        'minimal-slate': {
            name: 'Kompakt ATS',
            tag: 'ATS & Genel',
            summary: 'Tek sütun, siyah-beyaz ve yoğun: online başvuru sistemlerinin en rahat okuduğu düzen.',
            layout: 'single',
            photo: false,
            contactInHeader: true,
            main: ['about', 'experience', 'education', 'projects', 'skills', 'languages', 'certificates'],
            listStyle: { skills: 'inline', languages: 'inline', certificates: 'inline' },
            labels: { about: 'Özet' }
        },
        'corporate-navy': {
            name: 'Kurumsal İki Sütun',
            tag: 'Kurumsal & Finans',
            summary: 'Lacivert başlık bandı ve gri bilgi sütunu: kurumsal başvurular için derli toplu, güven veren düzen.',
            layout: 'band-left',
            photo: true,
            contactInHeader: false,
            side: ['contact', 'skills', 'languages', 'certificates'],
            main: ['about', 'experience', 'education', 'projects'],
            listStyle: { skills: 'list', languages: 'list', certificates: 'list' }
        },
        'modern-tech': {
            name: 'Tech',
            tag: 'Yazılım & Veri',
            summary: 'Koyu ray, kod esintili başlıklar ve etiketli teknolojiler; deneyimler bir zaman çizgisinde.',
            layout: 'rail-left',
            photo: true,
            monogram: true,
            contactInHeader: false,
            side: ['contact', 'skills', 'languages', 'certificates'],
            main: ['about', 'experience', 'projects', 'education'],
            listStyle: { skills: 'chips', languages: 'list', certificates: 'list' },
            labels: { about: 'Hakkımda', skills: 'Teknolojiler' }
        },
        'creative-magenta': {
            name: 'Portfolyo',
            tag: 'Tasarım & İletişim',
            summary: 'Büyük serif ad, sağda koyu bir sütun ve kart görünümlü "Seçili İşler": CV\'niz de bir tasarım örneği olsun.',
            layout: 'band-right',
            photo: true,
            monogram: true,
            contactInHeader: true,
            side: ['skills', 'languages', 'certificates'],
            main: ['about', 'projects', 'experience', 'education'],
            listStyle: { skills: 'chips', languages: 'list', certificates: 'list' },
            labels: { about: 'Merhaba', projects: 'Seçili İşler', skills: 'Araçlar & Yetkinlikler' }
        },
        'elegant-emerald': {
            name: 'Akademik',
            tag: 'Akademi & Araştırma',
            summary: 'Baştan sona serif dizgi ve ortalanmış başlık; eğitim önce gelir, yayınlar ve burslar ayrı başlıklarda.',
            layout: 'single',
            photo: false,
            contactInHeader: true,
            centered: true,
            main: ['about', 'education', 'experience', 'projects', 'certificates', 'skills', 'languages'],
            listStyle: { skills: 'inline', languages: 'inline', certificates: 'list' },
            labels: {
                about: 'Araştırma İlgi Alanları',
                experience: 'Akademik ve Mesleki Deneyim',
                projects: 'Yayınlar ve Projeler',
                certificates: 'Burslar, Ödüller ve Sertifikalar',
                skills: 'Yöntemler ve Araçlar'
            }
        },
        'classic-burgundy': {
            name: 'Klasik Finans & Hukuk',
            tag: 'Finans & Hukuk',
            summary: 'Tarihler solda kendi sütununda, serif metin ve bordo çizgiler: geleneksel ve kusursuz hizalı.',
            layout: 'gutter-dates',
            photo: false,
            contactInHeader: true,
            centered: true,
            main: ['about', 'experience', 'education', 'projects'],
            footer: ['skills', 'languages', 'certificates'],
            listStyle: { skills: 'list', languages: 'list', certificates: 'list' },
            labels: { about: 'Mesleki Özet', projects: 'Önemli Dosyalar ve Projeler', skills: 'Yetkinlikler' }
        },
        'clean-aurora': {
            name: 'Yeni Mezun',
            tag: 'Yeni Mezun & Stajyer',
            summary: 'Canlı degrade başlık; eğitim, projeler ve kulüp çalışmaları deneyimden önce gelir.',
            layout: 'band-right',
            photo: true,
            monogram: true,
            contactInHeader: false,
            side: ['contact', 'skills', 'languages', 'certificates'],
            main: ['about', 'education', 'projects', 'experience'],
            listStyle: { skills: 'chips', languages: 'list', certificates: 'list' },
            labels: { about: 'Hakkımda', experience: 'Staj ve İş Deneyimi', projects: 'Projeler ve Kulüp Çalışmaları' }
        },
        'professional-copper': {
            name: 'Executive',
            tag: 'Yönetici & Danışman',
            summary: 'Geniş boşluklar, display serif ad, solda bölüm başlıkları ve italik bir yönetici özeti.',
            layout: 'gutter-titles',
            photo: true,
            contactInHeader: true,
            main: ['about', 'experience', 'education', 'projects', 'skills', 'languages', 'certificates'],
            listStyle: { skills: 'inline', languages: 'inline', certificates: 'inline' },
            labels: { about: 'Yönetici Özeti', experience: 'Kariyer', projects: 'Öne Çıkan Başarılar', skills: 'Uzmanlık' }
        }
    });

    function get(id) {
        return LIST[id] || LIST[CVYap.state.DEFAULT_TEMPLATE];
    }

    function label(def, key) {
        return (def.labels && def.labels[key]) || DEFAULT_LABELS[key] || key;
    }

    CVYap.templates = { LIST, get, label, DEFAULT_LABELS };
})(window.CVYap = window.CVYap || {});
