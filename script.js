(function () {
  'use strict';
  const azHareket = matchMedia('(prefers-reduced-motion: reduce)');

  const mercek = (uzaklik, yaricap, enBuyuk) => {
    if (uzaklik >= yaricap) return 1;
    const t = 1 - uzaklik / yaricap;
    return 1 + (enBuyuk - 1) * t * t * (3 - 2 * t);
  };

  // Menü
  const menu = document.getElementById('menu');
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover();
  });

  // Telefonda Mars Rover bölümünü açıp kapatma
  const detay = document.getElementById('rover-detay');
  const acKapa = document.querySelector('[aria-controls="rover-detay"]');
  const detayAyarla = (acik) => {
    detay.classList.toggle('is-open', acik);
    acKapa.setAttribute('aria-expanded', String(acik));
    acKapa.textContent = acik ? 'Projeyi kapat' : 'Projeyi aç';
  };
  acKapa.addEventListener('click', () => detayAyarla(!detay.classList.contains('is-open')));
  detay.querySelector('[data-fold-end]').addEventListener('click', () => {
    detayAyarla(false);
    acKapa.focus({ preventScroll: true });
    acKapa.scrollIntoView({ block: 'center', behavior: 'instant' });
  });

  // İletişim formu
  const form = document.querySelector('.form');
  const durum = document.getElementById('form-durum');
  const gonder = form.querySelector('button');
  const yaz = (metin, hata) => {
    durum.textContent = metin;
    durum.classList.toggle('is-error', Boolean(hata));
  };
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const alanlar = [...form.querySelectorAll('[required]')];
    alanlar.forEach((a) => a.setAttribute('aria-invalid', String(!a.value.trim() || !a.checkValidity())));
    const eksik = alanlar.find((a) => a.getAttribute('aria-invalid') === 'true');
    if (eksik) {
      yaz(eksik.type === 'email' && eksik.value ? 'E-posta adresini kontrol edin.' : 'Lütfen bütün alanları doldurun.', true);
      eksik.focus();
      return;
    }
    if (!form.elements.access_key.value) {
      yaz('Form henüz bağlı değil, mesaj gönderilmedi. E-posta adresimden yazabilirsiniz.', true);
      return;
    }
    gonder.disabled = true;
    yaz('Gönderiliyor…');
    try {
      const yanit = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      const sonuc = await yanit.json();
      if (!yanit.ok || !sonuc.success) throw new Error(sonuc.message);
      form.reset();
      yaz('Mesajınız ulaştı, teşekkürler.');
    } catch (hata) {
      yaz('Mesaj gönderilemedi. Tekrar deneyin ya da e-posta adresimden yazın.', true);
    } finally {
      gonder.disabled = false;
    }
  });

  // Yetenekler
  const yetenekler = document.querySelector('[data-skills]');
  const aciklama = document.querySelector('[data-detail-out]');
  const dugmeler = [...yetenekler.querySelectorAll('button')];
  const yetenekSec = (b) => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    dugmeler.forEach((d) => d.setAttribute('aria-pressed', String(d === b)));
    aciklama.textContent = b.textContent + ': ' + b.dataset.detail;
  };
  dugmeler.forEach((b) => {
    b.addEventListener('click', () => yetenekSec(b));
    b.addEventListener('focus', () => yetenekSec(b));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') yetenekSec(b); });
  });

  let kare = 0;
  yetenekler.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || azHareket.matches || kare) return;
    kare = requestAnimationFrame(() => {
      kare = 0;
      const k = yetenekler.getBoundingClientRect();
      dugmeler.forEach((b) => {
        const sol = k.left + b.offsetLeft - yetenekler.offsetLeft;
        const ust = k.top + b.offsetTop - yetenekler.offsetTop;
        const dx = Math.max(sol - e.clientX, 0, e.clientX - sol - b.offsetWidth);
        const dy = Math.max(ust - e.clientY, 0, e.clientY - ust - b.offsetHeight);
        b.style.setProperty('--s', mercek(Math.hypot(dx, dy * 1.6), 200, 1.28).toFixed(3));
      });
    });
  });
  yetenekler.addEventListener('pointerleave', () => {
    cancelAnimationFrame(kare); kare = 0;
    dugmeler.forEach((b) => b.style.removeProperty('--s'));
  });

  // Mars Rover sinir ağı
  const M = window.PROVISION;
  const kok = document.querySelector('[data-rover]');
  if (!M || !kok) return;

  const SINIF = ['Boş zemin', 'Gökyüzü', 'Genel jeoloji', 'Katmanlı kayaç', 'Olağandışı morfoloji', 'Hidratlı mineral'];
  const ONCELIK = ['gereksiz', 'gereksiz', 'normal', 'yüksek', 'yüksek', 'yüksek'];
  const OZELLIK = ['parlaklık', 'kontrast', 'kenar yoğunluğu', 'kenar şiddeti', 'yatay bantlılık', 'satır varyansı', 'yön tutarlılığı', 'yatay kenar ağırlığı', 'doku entropisi', 'yerel pürüzlülük', 'parlak leke oranı', 'koyu leke oranı', 'dikey parlaklık eğimi', 'doygunluk', 'mavi kırmızı farkı', 'renk değişkenliği'];
  const ESIK = 0.7;

  const softmax = (z) => {
    const enb = Math.max(...z), u = z.map((v) => Math.exp(v - enb)), t = u.reduce((a, b) => a + b, 0);
    return u.map((v) => v / t);
  };

  // sinir_agi.py tahmin() karşılığı
  const tahmin = (ham) => {
    let a = ham.map((v, i) => (v - M.ort[i]) / (M.std[i] || 1));
    const katman = [a];
    M.W.forEach((W, i) => {
      const z = W.map((satir, r) => satir.reduce((t, w, c) => t + w * a[c], M.b[i][r]));
      a = i === M.W.length - 1 ? z : z.map((v) => Math.max(0, v));
      katman.push(a);
    });
    let p = softmax(a.map((v) => v / M.T));
    const uzaklik = katman[0].reduce((t, v) => t + v * v, 0) / katman[0].length;
    if (M.esik && uzaklik > M.esik) {
      const g = M.esik / uzaklik, d = 1 / p.length;
      p = p.map((v) => d + (v - d) * g);
    }
    katman[3] = p;
    return { p, katman };
  };

  const svg = kok.querySelector('.chart'), NS = 'http://www.w3.org/2000/svg';
  const X = [30, 223, 416, 610], cizgiler = [], dugumler = [];
  const ekle = (ad, oz) => { const el = document.createElementNS(NS, ad); for (const k in oz) el.setAttribute(k, oz[k]); svg.append(el); return el; };
  const yer = (k, i) => { const n = M.katmanlar[k], ara = Math.min(500 / n, 62); return 260 + (i - (n - 1) / 2) * ara; };

  M.W.forEach((W, k) => W.forEach((satir, r) => satir.forEach((w, c) => {
    cizgiler.push({ k, r, c, w, el: ekle('line', { x1: X[k], y1: yer(k, c), x2: X[k + 1], y2: yer(k + 1, r) }) });
  })));
  M.katmanlar.forEach((n, k) => {
    for (let i = 0; i < n; i++) dugumler.push({ k, i, x: X[k], y: yer(k, i), el: ekle('circle', { cx: X[k], cy: yer(k, i), r: k === 3 ? 10 : 6 }) });
  });

  const liste = kok.querySelector('[data-probs]');
  const satirlar = SINIF.map((ad) => {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><b></b><i aria-hidden="true"></i>';
    li.firstChild.textContent = ad;
    liste.append(li);
    return li;
  });
  const dugumNotu = kok.querySelector('[data-node]');
  if (matchMedia('(hover: none)').matches) dugumNotu.textContent = 'Bağlantıları görmek için bir düğüme dokunun.';
  const bosNot = dugumNotu.textContent;
  const sayi = (v) => v.toFixed(2).replace('.', ',').replace('-', '\u2212');

  const yuzde = (v) => (v > 0.995 ? '>%99' : '%' + Math.round(v * 100));

  let son = null, secili = null;

  const cizgileriBoya = () => {
    const enb = [0, 0, 0];
    cizgiler.forEach((c) => { c.v = Math.abs(c.w * son.katman[c.k][c.c]); enb[c.k] = Math.max(enb[c.k], c.v); });
    cizgiler.forEach((c) => {
      const g = c.v / (enb[c.k] || 1);
      let o;
      if (secili) o = (c.k === secili.k && c.c === secili.i) || (c.k + 1 === secili.k && c.r === secili.i) ? 0.15 + 0.85 * g : 0;
      else o = g > 0.22 ? g * 0.7 : 0;
      c.el.style.opacity = o.toFixed(2);
    });
  };

  const goster = (sira) => {
    son = tahmin(M.ornekler[sira]);
    const kazanan = son.p.indexOf(Math.max(...son.p)), emin = son.p[kazanan] >= ESIK;
    dugumler.forEach((d) => {
      const satir = son.katman[d.k].map(Math.abs);
      d.el.style.fillOpacity = (0.12 + 0.88 * satir[d.i] / (Math.max(...satir) || 1)).toFixed(2);
      d.el.classList.toggle('is-win', d.k === 3 && d.i === kazanan);
    });
    satirlar.forEach((li, i) => {
      li.children[1].textContent = yuzde(son.p[i]);
      li.children[2].style.setProperty('--p', son.p[i].toFixed(3));
      li.classList.toggle('is-win', i === kazanan);
    });
    kok.querySelector('[data-verdict]').textContent = emin ? SINIF[kazanan] : 'Ağ emin değil';
    kok.querySelector('[data-priority]').textContent = emin ? 'İletim önceliği: ' + ONCELIK[kazanan] : 'En yüksek olasılık %70 eşiğinin altında';
    cizgileriBoya();
  };

  const karolar = [...kok.querySelectorAll('.tile')];
  karolar.forEach((t, i) => t.addEventListener('click', () => {
    karolar.forEach((o) => o.setAttribute('aria-pressed', String(o === t)));
    goster(i);
  }));

  const dugumMetni = (d) => {
    const v = son.katman[d.k][d.i];
    if (d.k === 0) return 'Girdi, ' + OZELLIK[d.i] + ': ' + sayi(v);
    if (d.k === 3) return SINIF[d.i] + ': ' + yuzde(v);
    return d.k + '. gizli katman, ' + (d.i + 1) + '. düğüm: ' + sayi(v);
  };

  let agKare = 0;
  const agGez = (e) => {
    if (agKare) return;
    agKare = requestAnimationFrame(() => {
      agKare = 0;
      const n = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      let yakin = null, enAz = 34;
      dugumler.forEach((d) => {
        const u = Math.hypot(d.x - n.x, d.y - n.y);
        if (u < enAz) { enAz = u; yakin = d; }
        if (!azHareket.matches) d.el.style.setProperty('--s', mercek(u, 80, d.k === 3 ? 1.8 : 2).toFixed(2));
      });
      if (yakin !== secili) {
        secili = yakin;
        dugumNotu.textContent = secili ? dugumMetni(secili) : bosNot;
        cizgileriBoya();
      }
    });
  };
  svg.addEventListener('pointermove', agGez);
  svg.addEventListener('pointerdown', agGez);
  svg.addEventListener('pointerleave', () => {
    cancelAnimationFrame(agKare); agKare = 0; secili = null;
    dugumler.forEach((d) => d.el.style.removeProperty('--s'));
    dugumNotu.textContent = bosNot;
    cizgileriBoya();
  });

  goster(0);
})();
