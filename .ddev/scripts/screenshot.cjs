#!/usr/bin/env node
// Usage: node .ddev/scripts/screenshot.cjs <url> <out.png|jpg> [--selector=CSS] [--width=1280] [--height=900] [--full-page] [--wait=1500]
const { execSync } = require('node:child_process');
const path = require('node:path');

// playwright is installed globally in the web image
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));

const args = process.argv.slice(2);
const [url, out] = args.filter((a) => !a.startsWith('--'));
const opt = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? fallback;

if (!url || !out) {
	console.error('Usage: screenshot.cjs <url> <out.png|jpg> [--selector=CSS] [--width=N] [--height=N] [--full-page] [--wait=ms]');
	process.exit(1);
}

(async () => {
	const browser = await chromium.launch({ args: ['--no-sandbox'] });
	const context = await browser.newContext({
		viewport: { width: Number(opt('width', 1280)), height: Number(opt('height', 900)) },
		ignoreHTTPSErrors: true, // DDEV's mkcert CA isn't trusted inside the container
	});
	const page = await context.newPage();
	await page.goto(url, { waitUntil: 'load' });
	// Hide overlays that cover content in screenshots
	await page.addStyleTag({
		content: '.klaro,#klaro,#betternavigator,.preview-edit{display:none!important}',
	});

	const selector = opt('selector');
	const shot = { path: out };
	if (selector) {
		const el = page.locator(selector).first();
		await el.scrollIntoViewIfNeeded();
		await page.waitForTimeout(Number(opt('wait', 1500))); // lazy images
		await el.screenshot(shot);
	} else {
		await page.waitForTimeout(Number(opt('wait', 1500)));
		await page.screenshot({ ...shot, fullPage: args.includes('--full-page') });
	}
	console.log(`saved ${out}`);
	await browser.close();
})().catch((e) => {
	console.error(e.message);
	process.exit(1);
});
