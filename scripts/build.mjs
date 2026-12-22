// Builds the static site into public/: web images (trimmed, resized, WebP), the pages, the CSS.
// Usage: node scripts/build.mjs        (npm run build)
import { readFile, writeFile, mkdir, readdir, stat, cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import ejs from 'ejs';
import yaml from 'js-yaml';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public');
const SRC = path.join(ROOT, 'src');
const IMG_IN = path.join(ROOT, 'img');
const IMG_OUT = path.join(OUT, 'img');
const SITE = `https://${(await readFile(path.join(ROOT, 'CNAME'), 'utf8')).trim()}`;
const WIDTHS = [800, 1600, 2400];
// photographs of people and the logo keep their whole frame; every painting photograph is cropped to its canvas
const KEEP_FRAME = new Set(['profile.jpeg', 'hero.jpeg', 'Art.jpeg', 'logo.png', 'background.png', 'amine.jpg', 'dorothee.jpg', 'houdaifa.jpg', 'judith.jpg', 'laurent.jpg', 'sandra.jpg']);

const newer = async (out, src) => existsSync(out) && (await stat(out)).mtimeMs >= (await stat(src)).mtimeMs;

async function images() {
    await mkdir(IMG_OUT, { recursive: true });
    const manifestPath = path.join(IMG_OUT, 'manifest.json');
    const old = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : {};
    const manifest = {};
    const files = (await readdir(IMG_IN)).filter((f) => /\.(jpe?g|png)$/i.test(f));
    let made = 0;
    for (const file of files) {
        const src = path.join(IMG_IN, file);
        const base = path.parse(file).name.replace(/[^\w-]+/g, '_');
        const key = `/img/${file}`.toLowerCase();   // the data's file names do not always match the files' case
        if (old[key] && await newer(path.join(OUT, old[key].large), src)) { manifest[key] = old[key]; continue; }
        let pipeline = sharp(src).rotate();
        if (!KEEP_FRAME.has(file) && !/\.png$/i.test(file) || file === 'IMG_7199.png') {
            pipeline = pipeline.flatten({ background: '#ffffff' }).trim({ background: '#ffffff', threshold: 28 });
        }
        let { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
        if (!KEEP_FRAME.has(file)) {
            // photos of canvases carry a soft drop shadow down the left edge, ending at a sharp edge: crop up to it
            try {
                const { data: g, info: gi } = await sharp(data).greyscale().raw().toBuffer({ resolveWithObject: true });
                const colMean = (x) => { let sum = 0; for (let y = 0; y < gi.height; y++) sum += g[y * gi.width + x]; return sum / gi.height; };
                let best = 0, at = 0;
                for (let x = 1; x < gi.width * 0.09; x++) {
                    const d = Math.abs(colMean(x) - colMean(x - 1));
                    if (d > best) { best = d; at = x; }
                }
                let left = best >= 8 && at <= gi.width * 0.075 ? at + 2 : 0;
                if (!left) {
                    // a dark painting next to a grey shadow: the shadow is neutral, the paint is not
                    const { data: c, info: ci } = await sharp(data).removeAlpha().raw().toBuffer({ resolveWithObject: true });
                    const sat = (x) => { let sum = 0; for (let y = 0; y < ci.height; y++) { const o = (y * ci.width + x) * 3; sum += Math.max(c[o], c[o + 1], c[o + 2]) - Math.min(c[o], c[o + 1], c[o + 2]); } return sum / ci.height; };
                    const edge = Math.floor(ci.width * 0.075);
                    if (sat(0) < 14) for (let x = 1; x < edge; x++) if (sat(x) > 38 && sat(x + 1) > 38 && sat(x + 2) > 38) { left = x + 1; break; }
                }
                if (left) ({ data, info } = await sharp(data).extract({ left, top: 0, width: info.width - left, height: info.height }).toBuffer({ resolveWithObject: true }));
            } catch { /* nothing to trim */ }
        }
        const entry = { w: info.width, h: info.height, srcset: [] };
        for (const w of WIDTHS) {
            const width = Math.min(w, info.width);
            const name = `${base}-${w}.webp`;
            await sharp(data).resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(IMG_OUT, name));
            entry.srcset.push(`/img/${name} ${width}w`);
            if (width === info.width) break;
        }
        entry.src = entry.srcset[Math.min(1, entry.srcset.length - 1)].split(' ')[0];
        entry.large = entry.srcset.at(-1).split(' ')[0];
        manifest[key] = entry;
        made++;
    }
    await writeFile(manifestPath, JSON.stringify(manifest));
    // the logo stays a PNG (transparent)
    await cp(path.join(IMG_IN, 'logo.png'), path.join(IMG_OUT, 'logo.png'));
    await cp(path.join(IMG_IN, 'rooms'), path.join(IMG_OUT, 'rooms'), { recursive: true });
    console.log(`images: ${files.length} (${made} rebuilt)`);
    return manifest;
}

// <img> with width, height, srcset and sizes from the manifest
const slugify = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const picture = (manifest) => (src, { alt = '', sizes = '100vw', lazy = true, cls = '', attrs = '' } = {}) => {
    const m = manifest[String(src).toLowerCase()];
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    if (!m) console.warn(`image not found: ${src}`);
    if (!m) return `<img src="${esc(src)}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''}${lazy ? ' loading="lazy" decoding="async"' : ''} ${attrs}>`;
    return `<img src="${m.src}" srcset="${m.srcset.join(', ')}" sizes="${sizes}" width="${m.w}" height="${m.h}" alt="${esc(alt)}"`
        + `${cls ? ` class="${cls}"` : ''}${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'} ${attrs}>`;
};
const large = (manifest) => (src) => { const m = manifest[String(src).toLowerCase()]; if (!m) console.warn(`image not found: ${src}`); return m ? m.large : src; };

async function pages(manifest) {
    const data = async (...names) => Object.assign({}, ...await Promise.all(names.map(async (n) => yaml.load(await readFile(path.join(SRC, 'data', `${n}.yaml`), 'utf8')))));
    const views = (paths) => JSON.stringify(paths.map((p) => { const m = manifest[String(p).toLowerCase()]; return m ? { src: m.src, srcset: m.srcset.join(', '), w: m.w, h: m.h, big: m.large } : { src: p, big: p }; }));
    const dims = (src) => { const m = manifest[String(src).toLowerCase()]; return m ? { w: m.w, h: m.h } : { w: 3, h: 4 }; };
    const helpers = { pic: picture(manifest), big: large(manifest), views, dims, slug: slugify, v: Date.now().toString(36) };
    const render = async (tpl, locals, out) => {
        const html = await ejs.renderFile(path.join(SRC, `${tpl}.ejs`), { ...locals, ...helpers, site: SITE, url: `${SITE}/${out === 'index.html' ? '' : out}` }, { root: SRC });
        await writeFile(path.join(OUT, out), html);
    };
    const custom = await data('custom');
    const shop = await data('repliques', 'gallery');
    // a painting is one product: its original and its replicas
    shop.paints = shop.paints.map((p) => {
        const n = (String(p.size).match(/\d+/g) || []).map(Number);
        return { ...p, slug: slugify(p.name), cm: n.length >= 2 ? { short: Math.min(...n), long: Math.max(...n) } : null };
    });
    for (const f of await readdir(OUT)) if (f.endsWith('.html')) await rm(path.join(OUT, f));
    await render('index', await data('index', 'gallery', 'repliques').then((d) => ({ ...d, paints: shop.paints })), 'index.html');
    await render('gallery', { ...custom, ...shop }, 'gallery.html');
    await render('custom', custom, 'custom.html');
    await render('bio', custom, 'bio.html');
    for (const item of shop.paints) await render('toile', { ...shop, item }, `toile-${item.slug}.html`);
    console.log(`pages: ${4 + shop.paints.length}`);
}

async function main() {
    await mkdir(path.join(OUT, 'dist'), { recursive: true });
    await writeFile(path.join(OUT, '.nojekyll'), '');
    await cp(path.join(ROOT, 'CNAME'), path.join(OUT, 'CNAME'));
    await cp(path.join(ROOT, 'orpheus.ttf'), path.join(OUT, 'dist', 'orpheus.ttf'));
    await cp(path.join(ROOT, 'script.js'), path.join(OUT, 'script.js'));
    await rm(path.join(OUT, 'assets'), { recursive: true, force: true });
    await cp(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true });
    const manifest = await images();
    await pages(manifest);
    execFileSync(path.join(ROOT, 'node_modules', '.bin', 'tailwindcss'), ['-c', 'tailwind.config.js', '-i', 'src/input.css', '-o', 'public/dist/output.css', '--minify'], { cwd: ROOT, stdio: 'inherit' });
}

main().catch((e) => { console.error(e); process.exit(1); });
