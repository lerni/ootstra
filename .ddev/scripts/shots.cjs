#!/usr/bin/env node
// Capture full-page screenshot snapshots of an environment and compare any two of them.
// Snapshots live in screenshots/<label>/, comparisons in screenshots/compare/<A>__vs__<B>/.
// Project defaults (base aliases, viewports, hidden/masked selectors): .ddev/scripts/shots.config.json
// Run `node .ddev/scripts/shots.cjs help` for usage.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execSync } = require('node:child_process');

const GLOBAL = execSync('npm root -g').toString().trim();
const requireGlobal = (name) => {
	try {
		return require(path.join(GLOBAL, name));
	} catch {
		console.error(`Missing global npm package "${name}" — run: sudo npm i -g playwright pixelmatch@5 pngjs@7 (or rebuild the DDEV web image)`);
		process.exit(1);
	}
};

const PROJECT = path.resolve(__dirname, '../..');
const ROOT = path.join(PROJECT, 'screenshots');
const CONFIG_FILE = path.join(__dirname, 'shots.config.json');
const CONFIG = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};

// Base URL aliases without duplicating URLs: remote stages from deploy/config.php (define('DEP_<STAGE>_URL', '…'),
// e.g. DEP_LIVE_URL → "live"), "local" from DDEV. Read statically: `dep config` would evaluate callbacks via SSH.
const deployerUrls = () => {
	const file = path.join(PROJECT, 'deploy', 'config.php');
	if (!fs.existsSync(file)) return {};
	const src = fs.readFileSync(file, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|#)/.test(l)).join('\n');
	const urls = {};
	for (const m of src.matchAll(/define\(\s*['"]DEP_([A-Z0-9]+)_URL['"]\s*,\s*['"](https?:\/\/[^'"]+)['"]\s*\)/g)) {
		urls[m[1].toLowerCase()] = m[2];
	}
	return urls;
};
const BASE_SOURCES = [
	['deploy/config.php', deployerUrls()],
	['DDEV_PRIMARY_URL', process.env.DDEV_PRIMARY_URL ? { local: process.env.DDEV_PRIMARY_URL } : {}],
	['shots.config.json', CONFIG.bases || {}],
];
const BASES = Object.assign({}, ...BASE_SOURCES.map(([, b]) => b));
const BASE_ORIGIN = Object.fromEntries(BASE_SOURCES.flatMap(([src, b]) => Object.keys(b).map((k) => [k, src])));

const PRESETS = {
	desktop: { width: 1440, height: 900 },
	laptop: { width: 1280, height: 800 },
	tablet: { width: 768, height: 1024, isMobile: true, hasTouch: true },
	mobile: { width: 390, height: 844, isMobile: true, hasTouch: true },
};

const HELP = `Usage:
  shots.cjs capture <base-url|alias> [label] [options]
      --urls=sitemap|<file>|/a,/b   page list (default: sitemap of the base URL)
      --urls-from=<label>           reuse the page list of an existing snapshot
      --viewports=desktop,mobile    presets: ${Object.keys(PRESETS).join(', ')}; custom: 1920x1080, mobile@3, 1280x800@2
      --filter=<regex>              only paths matching
      --only=<n>                    only the first n pages
      --concurrency=<n>             parallel pages (default 3)
      --max-height=<px>             cap full-page height in CSS px (default 25000)
      --hide=<css> / --mask=<css>   override config: hidden elements / masked (pink) regions (default: none)
      --force                       re-capture pages in viewports that already exist (combine with --filter)
  shots.cjs compare <labelA> <labelB> [--viewports=...] [--threshold=0.5]
      writes screenshots/compare/<A>__vs__<B>/index.html + results.json
  shots.cjs list

Aliases: ${Object.entries(BASES).map(([k, v]) => `${k}=${v} (${BASE_ORIGIN[k]})`).join(', ') || '-'}
  sources: define('DEP_<STAGE>_URL', …) in deploy/config.php, DDEV_PRIMARY_URL for "local", optional "bases" in shots.config.json
Default label: <alias|host>-<YYYY-MM-DD>, e.g. live-2026-12-02`;

// ---------- helpers ----------

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith('--'));
const opt = (name, fallback) => {
	const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
	if (!hit) return fallback;
	return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};

const today = () => new Date().toISOString().slice(0, 10);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, data) => fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const slugify = (p) => {
	const s = p.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').toLowerCase() || 'home';
	return s.length > 120 ? `${s.slice(0, 100)}_${crypto.createHash('md5').update(p).digest('hex').slice(0, 8)}` : s;
};

const parseViewport = (spec) => {
	const [base, dprRaw] = spec.split('@');
	const dpr = dprRaw ? Number(dprRaw) : 1;
	let vp = PRESETS[base];
	if (!vp) {
		const m = base.match(/^(\d+)x(\d+)$/);
		if (!m) throw new Error(`Unknown viewport "${spec}"`);
		const width = Number(m[1]);
		vp = { width, height: Number(m[2]), isMobile: width < 768, hasTouch: width < 768 };
	}
	return { name: spec, ...vp, dpr };
};

const gitInfo = () => {
	try {
		const commit = execSync('git rev-parse --short HEAD', { cwd: PROJECT }).toString().trim();
		const dirty = execSync('git status --porcelain', { cwd: PROJECT }).toString().trim() !== '';
		return { commit, dirty };
	} catch {
		return null;
	}
};

const resolveBase = (input) => {
	const alias = BASES[input] ? input : null;
	let base = alias ? BASES[input] : input;
	if (!/^https?:\/\//.test(base)) {
		throw new Error(`"${input}" is neither a URL nor a known alias (${Object.keys(BASES).join(', ') || 'none'}). Add define('DEP_${input.toUpperCase()}_URL', 'https://…') to deploy/config.php.`);
	}
	base = base.replace(/\/+$/, '');
	const host = new URL(base).host;
	const name = alias || (host.endsWith('.ddev.site') ? 'local' : host);
	return { base, name };
};

const pool = async (items, n, fn) => {
	let i = 0;
	const worker = async () => {
		while (i < items.length) {
			const idx = i++;
			await fn(items[idx], idx);
		}
	};
	await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
};

// ---------- page list ----------

async function sitemapPaths(request, base) {
	const seen = new Set();
	const locs = [];
	const visit = async (url) => {
		if (seen.has(url)) return;
		seen.add(url);
		const res = await request.get(url, { timeout: 30000 });
		if (!res.ok()) throw new Error(`Sitemap ${url} → HTTP ${res.status()}`);
		const xml = await res.text();
		const found = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
		if (/<sitemapindex/i.test(xml)) {
			for (const sub of found) await visit(sub);
		} else {
			locs.push(...found);
		}
	};
	await visit(`${base}/sitemap.xml`);
	return locs.map((u) => {
		const url = new URL(u);
		return url.pathname + url.search;
	});
}

async function resolvePaths(request, base) {
	let paths;
	const from = opt('urls-from');
	const urls = opt('urls', 'sitemap');
	if (from) {
		paths = readJson(path.join(ROOT, from, 'manifest.json')).pages.map((p) => p.path);
	} else if (urls === 'sitemap') {
		paths = await sitemapPaths(request, base);
	} else if (fs.existsSync(urls) && fs.statSync(urls).isFile()) {
		paths = fs.readFileSync(urls, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
	} else {
		paths = urls.split(',').map((p) => p.trim()).filter(Boolean);
	}
	paths = [...new Set(paths.map((p) => (p.startsWith('http') ? new URL(p).pathname + new URL(p).search : p)))];
	if (opt('filter')) paths = paths.filter((p) => new RegExp(opt('filter')).test(p));
	if (opt('only')) paths = paths.slice(0, Number(opt('only')));
	return paths;
}

// ---------- capture ----------

async function capturePage(context, base, p, pngFile, settings) {
	const page = await context.newPage();
	const origin = new URL(base).origin;
	const errors = [];
	page.on('pageerror', (e) => errors.push(`js: ${String(e.message).split('\n')[0].slice(0, 200)}`));
	page.on('console', (m) => {
		// ignore messages from 3rd-party scripts/iframes (YouTube, HubSpot, Maps …)
		const src = m.location()?.url || '';
		if (m.type() === 'error' && (!src || src.startsWith(origin)) && !/ERR_BLOCKED_BY|net::ERR_ABORTED/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`);
	});
	page.on('response', (r) => {
		if (r.status() >= 400 && r.url().startsWith(origin)) errors.push(`http ${r.status()}: ${r.url().slice(origin.length, origin.length + 150)}`);
	});
	page.on('requestfailed', (r) => {
		const f = r.failure()?.errorText || '';
		if (r.url().startsWith(origin) && !/ERR_ABORTED/.test(f) && !/\.(mp4|webm|mov)(\?|$)/.test(r.url())) errors.push(`failed: ${r.url().slice(origin.length, origin.length + 150)} ${f}`);
	});

	const started = Date.now();
	let status = 0;
	let finalUrl = '';
	try {
		// one retry for transient network errors (seen: ERR_QUIC_PROTOCOL_ERROR / timeouts on live)
		const res = await page.goto(base + p, { waitUntil: 'domcontentloaded', timeout: 45000 })
			.catch(() => page.goto(base + p, { waitUntil: 'domcontentloaded', timeout: 60000 }));
		status = res ? res.status() : 0;
		await page.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
		finalUrl = page.url().startsWith(origin) ? page.url().slice(origin.length) : page.url();
		await page.addStyleTag({
			content: `${settings.hide} { display: none !important; }
				*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }`,
		});
		// lazy content: load eagerly, scroll through the page, wait for decode
		await page.evaluate(async () => {
			for (const img of document.images) img.loading = 'eager';
			for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
				window.scrollTo(0, y);
				await new Promise((r) => setTimeout(r, 50));
			}
			await Promise.race([
				Promise.all([...document.images].map((i) => (i.complete ? i.decode().catch(() => {}) : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })))),
				new Promise((r) => setTimeout(r, 8000)),
			]);
			await document.fonts?.ready;
			for (const el of document.querySelectorAll('.swiper, .swiper-container')) {
				el.swiper?.autoplay?.stop();
				el.swiper?.slideTo?.(0, 0);
			}
			for (const v of document.querySelectorAll('video')) {
				try { v.pause(); v.currentTime = 0; } catch {}
			}
			window.scrollTo(0, 0);
		});
		await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
		await page.waitForTimeout(400);

		const info = await page.evaluate(() => {
			const q = (s) => [...document.querySelectorAll(s)];
			const text = (e) => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
			const jsonld = q('script[type="application/ld+json"]').map((s) => {
				try { return JSON.parse(s.textContent); } catch { return { _invalid: s.textContent.slice(0, 200) }; }
			});
			return {
				title: document.title,
				description: document.querySelector('meta[name="description" i]')?.content || '',
				canonical: document.querySelector('link[rel="canonical"]')?.href || '',
				robots: document.querySelector('meta[name="robots" i]')?.content || '',
				headings: q('h1, h2, h3, h4').filter((h) => h.checkVisibility()).map((h) => `${h.tagName}: ${text(h).slice(0, 100)}`),
				text: (document.querySelector('main') || document.body).innerText.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean),
				jsonld,
				height: document.documentElement.scrollHeight,
				scrollWidth: document.documentElement.scrollWidth,
			};
		});

		const maxHeight = settings.maxHeight;
		const truncated = info.height > maxHeight;
		await page.screenshot({
			path: pngFile,
			fullPage: true,
			animations: 'disabled',
			caret: 'hide',
			mask: settings.mask ? [page.locator(settings.mask)] : [],
			timeout: 60000,
			...(truncated ? { clip: { x: 0, y: 0, width: page.viewportSize().width, height: maxHeight } } : {}),
		});
		return { path: p, status, finalUrl, ...info, truncated, errors, ms: Date.now() - started };
	} catch (e) {
		errors.push(`CAPTURE FAILED: ${String(e.message).split('\n')[0]}`);
		return { path: p, status, finalUrl, height: 0, errors, ms: Date.now() - started, failed: true };
	} finally {
		await page.close();
	}
}

async function capture() {
	const [input, labelArg] = positional.slice(1);
	if (!input) return console.log(HELP);
	const { base, name } = resolveBase(input);
	const label = labelArg || `${name}-${today()}`;
	const dir = path.join(ROOT, label);
	const viewports = String(opt('viewports', (CONFIG.viewports || ['desktop', 'mobile']).join(','))).split(',').map(parseViewport);
	const settings = {
		hide: opt('hide', CONFIG.hide || '.klaro, #klaro, #BetterNavigator'),
		mask: opt('mask', CONFIG.mask ?? ''),
		maxHeight: Number(opt('max-height', 25000)),
	};
	const concurrency = Number(opt('concurrency', 3));

	const { chromium } = requireGlobal('playwright');
	const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-quic'] });
	const helper = await browser.newContext({ ignoreHTTPSErrors: true });
	const paths = await resolvePaths(helper.request, base);
	await helper.close();
	if (!paths.length) throw new Error('No pages to capture');

	fs.mkdirSync(dir, { recursive: true });
	const manifestFile = path.join(dir, 'manifest.json');
	const manifest = fs.existsSync(manifestFile) ? readJson(manifestFile) : { label, viewports: [], pages: [] };
	if (manifest.base && manifest.base !== base) throw new Error(`Snapshot "${label}" was taken from ${manifest.base}, not ${base}`);

	const slugs = new Map(manifest.pages.map((pg) => [pg.path, pg.slug]));
	const used = new Set(slugs.values());
	for (const p of paths) {
		if (slugs.has(p)) continue;
		let s = slugify(p);
		for (let n = 2; used.has(s); n++) s = `${slugify(p)}_${n}`;
		slugs.set(p, s);
		used.add(s);
	}

	console.log(`Capturing ${paths.length} pages of ${base} → screenshots/${label}/ (${viewports.map((v) => v.name).join(', ')})`);
	const t0 = Date.now();
	for (const vp of viewports) {
		const vpDir = path.join(dir, vp.name);
		if (fs.existsSync(vpDir) && !opt('force')) {
			console.log(`  skip ${vp.name}: already captured (use --force to overwrite)`);
			continue;
		}
		// --force only replaces the pages of this run, other pages of the snapshot stay
		fs.mkdirSync(vpDir, { recursive: true });
		const context = await browser.newContext({
			viewport: { width: vp.width, height: vp.height },
			deviceScaleFactor: vp.dpr,
			isMobile: !!vp.isMobile,
			hasTouch: !!vp.hasTouch,
			ignoreHTTPSErrors: true,
			locale: 'de-CH',
			reducedMotion: 'reduce',
		});
		let done = 0;
		await pool(paths, concurrency, async (p) => {
			const slug = slugs.get(p);
			const r = await capturePage(context, base, p, path.join(vpDir, `${slug}.png`), settings);
			writeJson(path.join(vpDir, `${slug}.json`), { slug, viewport: vp.name, ...r });
			done++;
			const flag = r.failed ? 'FAIL' : r.errors.length ? `${r.errors.length} err` : '';
			console.log(`  [${vp.name}] ${String(done).padStart(3)}/${paths.length} ${r.status} ${String(r.height).padStart(6)}px ${(r.ms / 1000).toFixed(1)}s ${p} ${flag}`);
		});
		await context.close();
		manifest.viewports = [...manifest.viewports.filter((v) => v.name !== vp.name), vp];
	}
	await browser.close();

	Object.assign(manifest, {
		label,
		base,
		created: manifest.created || new Date().toISOString(),
		updated: new Date().toISOString(),
		git: name === 'local' ? gitInfo() : null,
		settings,
		pages: [...slugs].map(([p, slug]) => ({ path: p, slug })),
	});
	writeJson(manifestFile, manifest);
	console.log(`Done in ${Math.round((Date.now() - t0) / 1000)}s → screenshots/${label}/manifest.json`);
}

// ---------- compare ----------

const multisetDiff = (a = [], b = []) => {
	const count = new Map();
	for (const x of a) count.set(x, (count.get(x) || 0) + 1);
	const onlyB = [];
	for (const x of b) {
		if (count.get(x)) count.set(x, count.get(x) - 1);
		else onlyB.push(x);
	}
	const onlyA = [...count].flatMap(([x, n]) => Array(n).fill(x));
	return { onlyA, onlyB };
};

const flatten = (o, prefix = '', out = {}) => {
	if (o && typeof o === 'object') {
		const entries = Array.isArray(o) ? o.map((v, i) => [i, v]) : Object.entries(o);
		if (!entries.length) out[prefix] = Array.isArray(o) ? '[]' : '{}';
		for (const [k, v] of entries) flatten(v, prefix ? `${prefix}${Array.isArray(o) ? `[${k}]` : `.${k}`}` : String(k), out);
	} else {
		out[prefix] = o;
	}
	return out;
};

// JSON-LD as a map keyed by @type/@id so reordering inside @graph doesn't count as a change
const jsonldNodes = (blocks, norm) => {
	const nodes = {};
	const normalized = JSON.parse(norm(blocks));
	for (const block of normalized) {
		const { '@context': _ctx, '@graph': graph, ...rest } = block;
		for (const node of graph || [rest]) {
			let key = `${[].concat(node['@type'] || '?').join(',')}${node['@id'] ? ` ${node['@id']}` : ''}`;
			while (nodes[key]) key += "'";
			nodes[key] = node;
		}
	}
	return nodes;
};

const jsonldDiff = (a, b, norm) => {
	const na = jsonldNodes(a, norm);
	const nb = jsonldNodes(b, norm);
	const changes = [];
	for (const key of new Set([...Object.keys(na), ...Object.keys(nb)])) {
		if (!na[key]) { changes.push(`+ ${key}`); continue; }
		if (!nb[key]) { changes.push(`− ${key}`); continue; }
		const fa = flatten(na[key]);
		const fb = flatten(nb[key]);
		for (const k of new Set([...Object.keys(fa), ...Object.keys(fb)])) {
			if (JSON.stringify(fa[k]) === JSON.stringify(fb[k])) continue;
			const show = (v) => (v === undefined ? '∅' : JSON.stringify(v).slice(0, 120));
			changes.push(`~ ${key} › ${k}: ${show(fa[k])} → ${show(fb[k])}`);
		}
	}
	return changes;
};

// Environments of the same site: treat both origins (e.g. canonical pointing to live) and cache busters as equal
const normalizer = (origins) => (value) => {
	let s = typeof value === 'string' ? value : JSON.stringify(value ?? '');
	for (const o of origins) s = s.split(o).join('{origin}');
	return s.replace(/([?&])m=\d{6,}/g, '$1m=…');
};

const pad = (PNG, png, w, h) => {
	if (png.width === w && png.height === h) return png;
	const out = new PNG({ width: w, height: h });
	out.data.fill(255);
	PNG.bitblt(png, out, 0, 0, png.width, png.height, 0, 0);
	return out;
};

async function compare() {
	const [labelA, labelB] = positional.slice(1);
	if (!labelA || !labelB) return console.log(HELP);
	const { PNG } = requireGlobal('pngjs');
	const pixelmatch = requireGlobal('pixelmatch');
	const A = readJson(path.join(ROOT, labelA, 'manifest.json'));
	const B = readJson(path.join(ROOT, labelB, 'manifest.json'));
	const originA = new URL(A.base).origin;
	const originB = new URL(B.base).origin;
	const threshold = Number(opt('threshold', 0.5));
	const norm = normalizer([originA, originB, originA.replace('https:', 'http:'), originB.replace('https:', 'http:')]);
	const out = path.join(ROOT, 'compare', `${labelA}__vs__${labelB}`);

	const vpNamesB = new Set(B.viewports.map((v) => v.name));
	const wanted = opt('viewports') ? String(opt('viewports')).split(',') : A.viewports.map((v) => v.name);
	const viewports = wanted.filter((v) => A.viewports.some((x) => x.name === v) && vpNamesB.has(v));
	if (!viewports.length) throw new Error('No common viewports between the snapshots');

	const slugB = new Map(B.pages.map((p) => [p.path, p.slug]));
	const common = A.pages.filter((p) => slugB.has(p.path));
	const pathsA = new Set(A.pages.map((p) => p.path));
	const onlyA = A.pages.filter((p) => !slugB.has(p.path)).map((p) => p.path);
	const onlyB = B.pages.filter((p) => !pathsA.has(p.path)).map((p) => p.path);

	fs.rmSync(out, { recursive: true, force: true });
	const results = [];
	console.log(`Comparing ${labelA} ↔ ${labelB}: ${common.length} common pages × ${viewports.join(', ')}`);
	for (const vp of viewports) {
		fs.mkdirSync(path.join(out, vp), { recursive: true });
		for (const pg of common) {
			const sa = pg.slug;
			const sb = slugB.get(pg.path);
			const fileA = path.join(ROOT, labelA, vp, `${sa}.png`);
			const fileB = path.join(ROOT, labelB, vp, `${sb}.png`);
			const metaA = fs.existsSync(fileA.replace(/\.png$/, '.json')) ? readJson(fileA.replace(/\.png$/, '.json')) : { failed: true, errors: ['missing'] };
			const metaB = fs.existsSync(fileB.replace(/\.png$/, '.json')) ? readJson(fileB.replace(/\.png$/, '.json')) : { failed: true, errors: ['missing'] };
			const r = {
				path: pg.path,
				viewport: vp,
				a: `../../${labelA}/${vp}/${sa}.png`,
				b: `../../${labelB}/${vp}/${sb}.png`,
				diff: null,
				pixelDiff: null,
				status: [metaA.status, metaB.status],
				height: [metaA.height, metaB.height],
				findings: {},
			};

			if (!metaA.failed && !metaB.failed && fs.existsSync(fileA) && fs.existsSync(fileB)) {
				const bufA = fs.readFileSync(fileA);
				const bufB = fs.readFileSync(fileB);
				if (bufA.equals(bufB)) {
					r.pixelDiff = 0;
				} else {
					const pa = PNG.sync.read(bufA);
					const pb = PNG.sync.read(bufB);
					const w = Math.max(pa.width, pb.width);
					const h = Math.max(pa.height, pb.height);
					const d = new PNG({ width: w, height: h });
					const n = pixelmatch(pad(PNG, pa, w, h).data, pad(PNG, pb, w, h).data, d.data, w, h, { threshold: 0.1, alpha: 0.25 });
					r.pixelDiff = Math.round((n / (w * h)) * 10000) / 100;
					if (n) {
						fs.writeFileSync(path.join(out, vp, `${sa}.png`), PNG.sync.write(d));
						r.diff = `${vp}/${sa}.png`;
					}
				}
			}

			const f = r.findings;
			if (metaA.failed || metaB.failed) f.capture = [...(metaA.failed ? [`A: ${metaA.errors.at(-1)}`] : []), ...(metaB.failed ? [`B: ${metaB.errors.at(-1)}`] : [])];
			for (const k of ['status', 'finalUrl', 'title', 'description', 'canonical', 'robots']) {
				const va = norm(String(metaA[k] ?? ''));
				const vb = norm(String(metaB[k] ?? ''));
				if (va !== vb) (f.meta ||= []).push(`${k}: ${va || '∅'} → ${vb || '∅'}`);
			}
			if (metaA.truncated || metaB.truncated) f.notes = [`screenshot cut at max-height; page height ${metaA.height} / ${metaB.height}px`];
			const vpWidth = B.viewports.find((v) => v.name === vp)?.width || Infinity;
			if (metaB.scrollWidth > vpWidth + 1 && !(metaA.scrollWidth > vpWidth + 1)) (f.meta ||= []).push(`B: new horizontal overflow (${metaB.scrollWidth}px)`);
			const h = multisetDiff(metaA.headings, metaB.headings);
			if (h.onlyA.length || h.onlyB.length) f.headings = h;
			const t = multisetDiff([...new Set(metaA.text)], [...new Set(metaB.text)]);
			if (t.onlyA.length || t.onlyB.length) f.text = t;
			if (metaA.jsonld && metaB.jsonld) {
				const j = jsonldDiff(metaA.jsonld, metaB.jsonld, norm);
				if (j.length) f.jsonld = j;
			}
			const e = multisetDiff(metaA.errors, metaB.errors);
			if (e.onlyB.length) f.newErrors = e.onlyB;
			if (e.onlyA.length) f.fixedErrors = e.onlyA;

			const contentChanged = f.capture || f.meta || f.headings || f.text || f.newErrors;
			r.severity = f.capture || (f.meta && metaA.status !== metaB.status) || f.newErrors
				? 'error'
				: r.pixelDiff > threshold || contentChanged
					? 'changed'
					: r.pixelDiff > 0 || f.jsonld
						? 'minor'
						: 'same';
			results.push(r);
			console.log(`  [${vp}] ${r.severity.padEnd(7)} ${r.pixelDiff === null ? '   –  ' : `${String(r.pixelDiff).padStart(5)}%`} ${pg.path}`);
		}
	}

	const report = {
		generated: new Date().toISOString(),
		threshold,
		a: { label: labelA, base: A.base, created: A.created, git: A.git, mask: A.settings?.mask || '' },
		b: { label: labelB, base: B.base, created: B.created, git: B.git, mask: B.settings?.mask || '' },
		viewports,
		onlyA,
		onlyB,
		summary: Object.fromEntries(viewports.map((vp) => [vp, results.filter((r) => r.viewport === vp).reduce((s, r) => ({ ...s, [r.severity]: (s[r.severity] || 0) + 1 }), {})])),
		pages: results,
	};
	writeJson(path.join(out, 'results.json'), report);
	fs.writeFileSync(path.join(out, 'index.html'), renderReport(report));
	console.log(`Report: screenshots/compare/${labelA}__vs__${labelB}/index.html`);
	console.log(JSON.stringify(report.summary));
}

function renderReport(r) {
	const order = { error: 0, changed: 1, minor: 2, same: 3 };
	const pages = [...r.pages].sort((x, y) => order[x.severity] - order[y.severity] || (y.pixelDiff ?? 999) - (x.pixelDiff ?? 999));
	const list = (items, cls, sign) => items.map((l) => `<div class="${cls}">${sign} ${esc(l)}</div>`).join('');
	const block = (title, html) => `<details><summary>${title}</summary>${html}</details>`;
	const findings = (f) => [
		f.capture && block('capture', list(f.capture, 'm', '!')),
		f.meta && block(`meta (${f.meta.length})`, list(f.meta, 'n', '•')),
		f.headings && block(`headings −${f.headings.onlyA.length}/+${f.headings.onlyB.length}`, list(f.headings.onlyA, 'm', '−') + list(f.headings.onlyB, 'p', '+')),
		f.text && block(`text −${f.text.onlyA.length}/+${f.text.onlyB.length}`, list(f.text.onlyA, 'm', '−') + list(f.text.onlyB, 'p', '+')),
		f.jsonld && block(`JSON-LD (${f.jsonld.length})`, list(f.jsonld, 'n', '')),
		f.newErrors && block(`new errors (${f.newErrors.length})`, list(f.newErrors, 'm', '!')),
		f.fixedErrors && block(`fixed errors (${f.fixedErrors.length})`, list(f.fixedErrors, 'p', '✓')),
		f.notes && list(f.notes, 'dim', 'ℹ'),
	].filter(Boolean).join('') || '<span class="dim">–</span>';
	const thumb = (src, label) => (src ? `<a href="${esc(src)}" target="_blank" title="${label}"><img loading="lazy" src="${esc(src)}" alt="${label}"></a>` : '<span class="noimg">–</span>');
	const rows = pages.map((p) => `<tr class="${p.severity}" data-vp="${esc(p.viewport)}" data-sev="${p.severity}" data-path="${esc(p.path)}">
	<td><code>${esc(p.path)}</code><div class="links"><a href="${esc(r.a.base + p.path)}" target="_blank">A</a> · <a href="${esc(r.b.base + p.path)}" target="_blank">B</a></div></td>
	<td>${esc(p.viewport)}</td>
	<td class="sev">${p.severity}</td>
	<td class="num">${p.pixelDiff === null ? '–' : `${p.pixelDiff}%`}</td>
	<td class="num">${p.height[0] ?? '–'}<br>${p.height[1] ?? '–'}</td>
	<td class="num">${p.status[0] ?? '–'}<br>${p.status[1] ?? '–'}</td>
	<td class="findings">${findings(p.findings)}</td>
	<td class="shots">${thumb(p.a, 'A')}${thumb(p.b, 'B')}${thumb(p.diff, 'diff')}</td>
</tr>`).join('\n');
	const side = (s, n) => `<b>${n}</b> <code>${esc(s.label)}</code> — ${esc(s.base)} — ${esc(s.created?.slice(0, 16).replace('T', ' '))}${s.git ? ` — git ${esc(s.git.commit)}${s.git.dirty ? ' (dirty)' : ''}` : ''}`;
	const summary = Object.entries(r.summary).map(([vp, s]) => `<b>${esc(vp)}</b>: ${['error', 'changed', 'minor', 'same'].map((k) => `<span class="${k}">${s[k] || 0} ${k}</span>`).join(' · ')}`).join('<br>');
	return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(r.a.label)} vs ${esc(r.b.label)}</title>
<style>
body{font:14px/1.4 system-ui,sans-serif;margin:20px;color:#222}table{border-collapse:collapse;width:100%}
td,th{border-bottom:1px solid #ddd;padding:6px;vertical-align:top;text-align:left}th{position:sticky;top:0;background:#fff}
.num{text-align:right;white-space:nowrap}.sev{font-weight:bold}.error .sev,span.error{color:#c00}.changed .sev,span.changed{color:#c60}
.minor .sev,span.minor{color:#888}.same .sev,span.same{color:#2a2}.shots{white-space:nowrap}
.shots img{width:150px;height:220px;object-fit:cover;object-position:top;border:1px solid #ccc;margin-right:4px}
.noimg{display:inline-block;width:150px;text-align:center;color:#aaa}.findings{max-width:520px;font-size:12px}
.m{color:#c00}.p{color:#080}.n{color:#333;word-break:break-all}.dim{color:#aaa}.links{font-size:12px}
summary{cursor:pointer}details div{padding-left:8px}.filters{margin:12px 0;padding:8px;background:#f5f5f5}
</style>
<h1>${esc(r.a.label)} ↔ ${esc(r.b.label)}</h1>
<p>${side(r.a, 'A')}<br>${side(r.b, 'B')}</p>
<p>${summary}</p>
<p class="dim">Pixel diff: pixelmatch (threshold 0.1), images padded to equal height; "changed" &gt; ${r.threshold}% or content/meta differences.
Origins are normalised to {origin} for meta/JSON-LD. Masked regions (pink): A ${esc(r.a.mask || 'none')}, B ${esc(r.b.mask || 'none')}.
${r.onlyA.length ? `<br>Only in A: ${r.onlyA.map(esc).join(', ')}` : ''}${r.onlyB.length ? `<br>Only in B: ${r.onlyB.map(esc).join(', ')}` : ''}</p>
<div class="filters">
	Viewport <select id="vp"><option value="">all</option>${r.viewports.map((v) => `<option>${esc(v)}</option>`).join('')}</select>
	Show <select id="sev"><option value="3">all</option><option value="2" selected>minor and above</option><option value="1">changed and errors</option><option value="0">errors only</option></select>
	<input id="q" placeholder="filter path" size="30">
</div>
<table><thead><tr><th>Page</th><th>Viewport</th><th>Result</th><th>Pixels</th><th>Height A/B</th><th>HTTP A/B</th><th>Findings</th><th>A · B · diff</th></tr></thead>
<tbody>
${rows}
</tbody></table>
<script>
const apply = () => {
	const order = { error: 0, changed: 1, minor: 2, same: 3 };
	const vp = document.getElementById('vp').value, max = Number(document.getElementById('sev').value), q = document.getElementById('q').value;
	for (const tr of document.querySelectorAll('tbody tr')) {
		tr.hidden = (vp && tr.dataset.vp !== vp) || order[tr.dataset.sev] > max || (q && !tr.dataset.path.includes(q));
	}
};
for (const id of ['vp', 'sev', 'q']) document.getElementById(id).addEventListener('input', apply);
apply();
</script>
</html>
`;
}

// ---------- list ----------

function list() {
	if (!fs.existsSync(ROOT)) return console.log('No snapshots yet (screenshots/ missing).');
	const dirs = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, d.name, 'manifest.json')));
	console.log('Snapshots:');
	for (const d of dirs) {
		const m = readJson(path.join(ROOT, d.name, 'manifest.json'));
		console.log(`  ${m.label.padEnd(32)} ${m.base.padEnd(32)} ${m.created.slice(0, 16)}  ${m.pages.length} pages  ${m.viewports.map((v) => v.name).join(',')}${m.git ? `  git ${m.git.commit}${m.git.dirty ? '*' : ''}` : ''}`);
	}
	const cmp = path.join(ROOT, 'compare');
	if (fs.existsSync(cmp)) {
		console.log('Comparisons:');
		for (const c of fs.readdirSync(cmp)) {
			const f = path.join(cmp, c, 'results.json');
			if (fs.existsSync(f)) console.log(`  screenshots/compare/${c}/index.html  ${JSON.stringify(readJson(f).summary)}`);
		}
	}
}

const commands = { capture, compare, list };
const cmd = commands[positional[0]];
if (!cmd) {
	console.log(HELP);
} else {
	Promise.resolve(cmd()).catch((e) => {
		console.error(e.message);
		process.exit(1);
	});
}
