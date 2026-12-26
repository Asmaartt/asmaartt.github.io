// Asmaart: menu, navigation bar, painting reveals and a slight parallax inside each painting's frame.
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function toggleMenu(force) {
    const button = document.getElementById('menu-button');
    const menu = document.getElementById('menu-container');
    if (!button || !menu) return;
    const open = typeof force === 'boolean' ? force : button.getAttribute('aria-expanded') !== 'true';
    if (open === menu.classList.contains('is-open')) return;
    button.setAttribute('aria-expanded', String(open));
    button.querySelector('span').textContent = open ? 'Fermer' : 'Menu';
    menu.classList.toggle('is-open', open);
    if (open) document.getElementById('nav')?.classList.remove('is-hidden');
    else button.focus({ preventScroll: true });
}
document.querySelectorAll('#menu-container a').forEach((a) => a.addEventListener('click', () => toggleMenu(false)));
window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) toggleMenu(false); });

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggleMenu(false);
});

// in-page links glide (CSS smooth scrolling would also delay keyboard focus)
document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.classList.contains('skip') || a.getAttribute('href').length < 2) return;
    const t = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', a.getAttribute('href'));
});

// the bar: clear over the hero, frosted once the page moves, tucked away while reading down
(function navBar() {
    const nav = document.getElementById('nav');
    if (!nav) return;
    let last = window.scrollY, up = 0;
    const band = nav.classList.contains('nav--over') ? document.querySelector('.hero__band') : null;
    const update = () => {
        const y = window.scrollY;
        // on the home page the bar stays transparent over the photo and turns solid once the photo has scrolled up under it
        const solid = band ? band.offsetHeight - y <= nav.offsetHeight : y > 24;
        nav.classList.toggle('is-scrolled', solid);
        const menuOpen = document.getElementById('menu-container')?.classList.contains('is-open');
        // back only after a real scroll upwards: a focus, a layout shift or a small jump must not bring it back
        up = y < last ? up + (last - y) : 0;
        if (y > 400 && solid && y > last + 4 && !menuOpen) nav.classList.add('is-hidden');
        else if (up > 60 || y <= 400 || menuOpen) nav.classList.remove('is-hidden');
        last = y;
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
})();

// home: "Entrez dans mon univers" - the ring opens as you scroll until the photograph fills the whole page
(function gate() {
    const g = document.querySelector('[data-gate]');
    if (!g || reduced) return;
    const photo = g.querySelector('.gate__photo'), cta = g.querySelector('.explore'), ring = g.querySelector('.explore__ring');
    let raf = 0;
    const clamp = (t) => Math.max(0, Math.min(1, t));
    const ease = (t) => t * t * (3 - 2 * t);
    const apply = () => {
        raf = 0;
        const vh = innerHeight, box = g.getBoundingClientRect(), stage = photo.parentElement.getBoundingClientRect(), rr = ring.getBoundingClientRect();
        const t = -box.top / vh;                                 // screens scrolled since the section was pinned; negative before
        const open = ease(clamp((t + 0.35) / 0.95));             // starts while the section is still arriving, so no scroll feels empty
        const away = ease(clamp((t - 0.7) / 0.5));               // then the photograph melts into the white page as the first painting rises
        const cy = rr.top + rr.height / 2 - stage.top;
        photo.style.setProperty('--cy', cy.toFixed(0) + 'px');
        photo.style.setProperty('--r', (open * Math.hypot(innerWidth / 2, vh - cy) * 1.05).toFixed(1) + 'px');
        photo.style.setProperty('--z', (1.3 - 0.3 * open).toFixed(4));
        photo.style.opacity = (1 - away).toFixed(3);
        const gone = clamp((t - 0.4) / 0.25);
        cta.style.opacity = (1 - gone).toFixed(3);
        cta.style.visibility = gone === 1 ? 'hidden' : '';
        const ink = clamp((t + 0.35) / 0.12);
        cta.style.setProperty('--p', ink.toFixed(3));
        cta.classList.toggle('is-inked', ink > 0.3);             // arrow turns white
        cta.classList.toggle('is-full', open > 0.12);            // the photograph is behind the words: they turn white
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(apply); }, { passive: true });
    addEventListener('resize', apply);
    apply();
})();

// each painting is unveiled once, from its foot, as it comes on screen
(function reveals() {
    const els = [...document.querySelectorAll('.reveal')];
    if (!els.length) return;
    if (reduced) { els.forEach((el) => el.classList.add('is-in')); return; }
    let pending = els, ticking = false;
    const check = () => {
        ticking = false;
        const line = window.innerHeight * 0.92;
        pending = pending.filter((el) => {
            const r = el.getBoundingClientRect();
            if (r.top < line) { el.classList.add('is-in'); return false; }
            return true;
        });
        if (!pending.length) window.removeEventListener('scroll', ask);
    };
    const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    check();
})();

// a slight drift of the painting inside its own frame (never the text), pointer screens only
(function parallax() {
    if (reduced || !window.matchMedia('(min-width: 900px) and (pointer: fine)').matches) return;
    const frames = [...document.querySelectorAll('[data-parallax]')];
    if (!frames.length) return;
    let ticking = false;
    const run = () => {
        ticking = false;
        const vh = window.innerHeight;
        frames.forEach((f) => {
            const r = f.getBoundingClientRect();
            if (r.bottom < -100 || r.top > vh + 100) return;
            const t = (r.top + r.height / 2 - vh / 2) / vh;   // -1..1 around the middle of the screen
            const img = f.querySelector('img');
            if (img) img.style.translate = `0 ${(t * -3).toFixed(2)}%`;
        });
    };
    const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    run();
})();

// ---------------------------------------------------------------------------------------------
// Répliques: format picker, room preview at real scale, and a cart kept in the browser.
// No payment: the cart turns into a request sent through the contact form.
const CART_KEY = 'asmaart-cart';
const euro = (n) => `${n.toLocaleString('fr-FR')} €`;
const readCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } };
const writeCart = (lines) => { try { localStorage.setItem(CART_KEY, JSON.stringify(lines)); } catch { /* storage refused: the cart lasts for this page only */ } renderCart(lines); };

function renderCart(lines = readCart()) {
    document.querySelectorAll('[data-cart-count]').forEach((c) => { c.textContent = lines.length; c.hidden = !lines.length; });
    document.querySelectorAll('[data-cart-open]').forEach((b) => b.setAttribute('aria-label', lines.length ? `Ouvrir le panier, ${lines.length} article${lines.length > 1 ? 's' : ''}` : 'Ouvrir le panier'));
    const list = document.querySelector('[data-cart-lines]');
    if (!list) return;
    list.replaceChildren();
    lines.forEach((l, i) => {
        const li = document.createElement('li');
        li.className = 'cart__line';
        const img = document.createElement('img');
        img.src = l.image; img.alt = ''; img.width = 64; img.height = 80;
        const text = document.createElement('div');
        const name = document.createElement('b');
        name.textContent = l.name;
        const meta = document.createElement('span');
        meta.textContent = `${l.kind || 'Réplique'} ${l.size} · ${l.price ? euro(l.price) : 'Sur devis'}`;
        text.append(name, meta);
        const rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'cart__remove'; rm.textContent = 'Retirer';
        rm.setAttribute('aria-label', `Retirer ${l.name}, ${l.size}`);
        rm.addEventListener('click', () => writeCart(readCart().filter((_, k) => k !== i)));
        li.append(img, text, rm);
        list.append(li);
    });
    document.querySelector('[data-cart-empty]').hidden = lines.length > 0;
    document.querySelector('[data-cart-foot]').hidden = lines.length === 0;
    const known = lines.filter((l) => l.price), quotes = lines.length - known.length;
    const sum = known.reduce((t, l) => t + l.price, 0);
    document.querySelector('[data-cart-total]').textContent = known.length ? `${euro(sum)}${quotes ? ` + ${quotes} sur devis` : ''}` : 'Sur devis';
}

(function cart() {
    const dlg = document.getElementById('cart');
    if (!dlg) return;
    const open = () => { renderCart(); if (!dlg.open) { dlg.showModal(); } };
    document.querySelectorAll('[data-cart-open]').forEach((b) => b.addEventListener('click', open));
    dlg.querySelector('[data-cart-close]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.querySelector('[data-cart-send]').addEventListener('click', () => {
        const lines = readCart();
        if (!lines.length) return;
        const rows = lines.map((l) => `- ${l.name}, ${l.kind === 'Original' ? 'œuvre originale' : 'réplique imprimée sur toile'}, ${l.size}${l.price ? ` (${euro(l.price)})` : ' (sur devis)'}`);
        const field = document.getElementById('message');
        if (field) {
            field.value = `Bonjour, je souhaite commander :\n${rows.join('\n')}\n\nMerci de me confirmer le prix et les délais.`;
            dlg.close();
            document.getElementById('contact')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
            setTimeout(() => field.focus({ preventScroll: true }), 600);
        }
    });
    window.__openCart = open;
    renderCart();
})();

(function product() {
    const info = document.querySelector('[data-product]');
    if (!info) return;
    const p = JSON.parse(info.dataset.product);
    const radios = [...info.querySelectorAll('input[name="option"]')];
    const price = info.querySelector('[data-price]');
    const stage = document.querySelector('[data-room-stage]');
    const roomButtons = [...document.querySelectorAll('[data-room-format]')];
    const find = (id) => p.options.find((o) => o.id === id);
    const current = () => find(radios.find((r) => r.checked).value);
    const priceText = (o) => (o.price ? euro(o.price) : (o.id === 'original' ? 'Prix sur demande' : 'Sur devis'));
    const set = (id) => {
        const o = find(id);
        if (o.sold) return;
        radios.forEach((r) => { r.checked = r.value === id; });
        price.textContent = priceText(o);
        if (o.short && stage) {
            stage.style.setProperty('--w', p.landscape ? o.long : o.short);
            stage.style.setProperty('--h', p.landscape ? o.short : o.long);
        }
        if (o.short) roomButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.roomFormat === id)));
    };
    radios.forEach((r) => r.addEventListener('change', () => set(r.value)));
    if (new URLSearchParams(location.search).get('option') === 'replique' && p.options[1]) set(p.options[1].id);
    roomButtons.forEach((b) => b.addEventListener('click', () => set(b.dataset.roomFormat)));
    // the painting's photographs and the room preview: a swipeable track, the thumbnails follow it
    const track = document.querySelector('.pdp__track');
    const thumbs = document.querySelector('.pdp__thumbs');
    if (track && thumbs) {
        const buttons = [...thumbs.querySelectorAll('button')];
        const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
        buttons.forEach((b, k) => b.addEventListener('click', () => track.scrollTo({ left: k * track.clientWidth, behavior: smooth })));
        // the track is as tall as the slide in view, so the room's format bar leaves no gap under the photo
        const slides = [...track.children];
        const fit = (k) => { track.style.height = slides[k].offsetHeight + 'px'; };
        addEventListener('resize', () => fit(Math.round(track.scrollLeft / track.clientWidth)), { passive: true });
        addEventListener('load', () => fit(0));
        let tick = 0;
        track.addEventListener('scroll', () => {
            cancelAnimationFrame(tick);
            tick = requestAnimationFrame(() => {
                const k = Math.round(track.scrollLeft / track.clientWidth);
                buttons.forEach((o, i) => o.setAttribute('aria-pressed', String(i === k)));
                fit(k);
            });
        }, { passive: true });
    }
    const add = () => {
        const o = current();
        const lines = readCart();
        if (lines.some((l) => l.slug === p.slug && l.opt === o.id)) return false;
        lines.push({ slug: p.slug, name: p.name, image: p.image, opt: o.id, kind: o.kind, size: o.size, price: o.price || null });
        writeCart(lines);
        return true;
    };
    const said = info.querySelector('[data-added]');
    info.querySelector('[data-add]').addEventListener('click', () => {
        const o = current();
        const fresh = add();
        said.textContent = fresh ? `${p.name}, ${o.kind.toLowerCase()} ${o.size} : ajouté au panier.` : 'Déjà dans votre panier.';
        said.hidden = false;
    });
    info.querySelector('[data-order]').addEventListener('click', () => { add(); window.__openCart?.(); });
})();

/* works: each painting grows from a small frame to full size as it reaches the screen (damped, one at a time) */
(function works() {
    const items = [...document.querySelectorAll('[data-rw]')];
    if (!items.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const state = items.map((el, k) => ({ last: k === items.length - 1, el, img: el.querySelector('.rw__img'), meta: el.querySelector('.rw__meta'), s: 0.5, m: 0, o: 0, l: 0 }));
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    let raf = 0;
    const frame = () => {
        raf = 0;
        let moving = false;
        const vh = innerHeight;
        for (const it of state) {
            const r = it.el.getBoundingClientRect();
            if (r.bottom < -vh * 0.2 || r.top > vh * 1.2) continue;
            const enter = clamp(1 - r.top / vh);                                  // 0 below the screen, 1 once pinned
            // the painting lets go before the page carries it away; the last one just scrolls off, so the page never looks stuck
            const out = it.last ? 0 : clamp((vh * 1.5 - r.bottom) / (vh * 0.5));
            const held = clamp(-r.top / Math.max(1, r.height - vh));              // 0 to 1 while pinned: a slow drift keeps it alive
            const targetS = 0.5 + 0.5 * ease(clamp(enter * 1.15));
            const targetO = ease(clamp(enter * 1.7)) * (1 - ease(out));
            const targetM = ease(clamp((enter - 0.55) / 0.35)) * (1 - ease(clamp(out * 2.2)));
            it.s += (targetS - it.s) * 0.12;
            it.o += (targetO - it.o) * 0.12;
            it.l += (out - it.l) * 0.12;
            it.m += (targetM - it.m) * 0.14;
            if (Math.abs(targetS - it.s) > 0.001 || Math.abs(targetO - it.o) > 0.002 || Math.abs(out - it.l) > 0.002 || Math.abs(targetM - it.m) > 0.002) moving = true;
            it.img.style.setProperty('--s', (it.s * (1 + 0.07 * ease(it.l) + 0.035 * held)).toFixed(4));
            it.img.style.setProperty('--o', it.o.toFixed(3));
            it.img.style.setProperty('--b', (ease(it.l) * 6).toFixed(2) + 'px');
            it.meta.style.setProperty('--m', it.m.toFixed(3));
        }
        if (moving) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', kick);
    kick();
})();


