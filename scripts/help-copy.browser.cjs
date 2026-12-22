'use strict';
// Native JA/EN Help and header regression; the app stays fully local.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const evidence = path.resolve('test-results/help-copy');

// Check rendered geometry, including clipping by an ancestor (isVisible alone misses it).
async function auditHeader(page, label) {
  assert.equal(await page.locator('header #versionBadge').count(), 0, label + ': no version in header');
  const title = page.locator('header #brandName');
  assert.equal(await title.isVisible(), true, label + ': title visible');
  const clipped = await title.evaluate(el => {
    const r = el.getBoundingClientRect(), problems = [];
    if (r.width <= 0 || r.height <= 0 || r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) problems.push('outside viewport');
    if (el.scrollWidth > el.clientWidth + 1) problems.push('title text clipped');
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p), b = p.getBoundingClientRect();
      if (/hidden|clip|auto|scroll/.test(s.overflowX) && (r.left < b.left - 1 || r.right > b.right + 1)) problems.push('ancestor clips x: ' + p.className);
      if (/hidden|clip|auto|scroll/.test(s.overflowY) && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) problems.push('ancestor clips y: ' + p.className);
    }
    return problems;
  });
  assert.deepEqual(clipped, [], label + ': full title remains readable');
  const help = page.locator('#helpButton svg');
  assert.equal(await help.isVisible(), true, label + ': Help icon visible');
  assert.ok(await help.evaluate(svg => {
    const paths = [...svg.querySelectorAll('path')], shape = paths.map(p => p.getAttribute('d')).join(' ');
    return /[aAcC]/.test(shape) && paths.some(p => /[hH]\.01/.test(p.getAttribute('d')) && getComputedStyle(p).strokeLinecap === 'round') && svg.getBBox().width > 0;
  }), label + ': question-mark curve and painted dot, not information icon');
  const shield = page.locator('.local-badge svg');
  if (await shield.count()) {
    assert.ok(await shield.evaluate(svg => [...svg.querySelectorAll('path')].some(p => /^M12 3 5 6/.test(p.getAttribute('d')))), label + ': local-processing shield');
  }
}

// A scrollable body can reach its own scroll limit while its parent dialog
// still clips the last rows. Measure actual clipped label text, not DOM visibility.
async function assertTextReachable(locator, label, { lastLine = false } = {}) {
  const end = await locator.evaluate((el, lastLine) => {
    const range = document.createRange(); range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter(r => r.width && r.height);
    const first = lastLine ? rects.at(-1) : rects[0], last = rects.at(-1);
    let top = 0, bottom = innerHeight;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowY)) {
        const r = p.getBoundingClientRect(), clientTop = r.top + p.clientTop;
        top = Math.max(top, clientTop); bottom = Math.min(bottom, clientTop + p.clientHeight);
      }
    }
    return { top:first?.top, bottom:last?.bottom, clipTop:top, clipBottom:bottom };
  }, lastLine);
  assert.ok(end.top >= end.clipTop - 1 && end.bottom <= end.clipBottom + 1, label + ' ' + JSON.stringify(end));
}

async function wheelToEnd(page, body, label, { forceOverflow = false } = {}) {
  const initial = await body.evaluate(el => {
    const rect = el.getBoundingClientRect(); const shell = el.closest('dialog').getBoundingClientRect();
    return {x:(Math.max(rect.left,shell.left)+Math.min(rect.right,shell.right))/2,
      y:(Math.max(rect.top,shell.top)+Math.min(rect.bottom,shell.bottom))/2,
      distance:el.scrollHeight-el.clientHeight};
  });
  if (forceOverflow) assert.ok(initial.distance > 100, label + ': test must overflow');
  if (initial.distance <= 1) return;
  await page.mouse.move(initial.x, initial.y);
  await page.mouse.wheel(0, initial.distance + 1000);
  await page.waitForFunction(el => el.scrollTop >= el.scrollHeight - el.clientHeight - 2, await body.elementHandle());
}

async function stressHelpScrolling(page, dialog, label) {
  const body = dialog.locator('.dialog-body');
  const headBefore = await dialog.locator('.dialog-header').boundingBox();
  // A longer translation or wider fallback fonts must remain reachable; force
  // this case even on machines where the current English paragraph lines fit.
  await body.evaluate(el => {
    const before = el.querySelector('#appInfo');
    const extra = document.createElement('p');
    extra.textContent = ('An offline handover can include longer translated guidance or a larger fallback font. ').repeat(80);
    before.before(extra);
  });
  await wheelToEnd(page, body, label, { forceOverflow: true });
  await assertTextReachable(dialog.locator('#appInfo [data-i18n="buildInfo"]'), label + ': About at maximum scroll');
  await dialog.locator('#appInfo > summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await dialog.isVisible(),true,label + ': keyboard Enter is not a backdrop click');
  await dialog.locator('#appInfo[open]').waitFor();
  await wheelToEnd(page, body, label, { forceOverflow: true });
  await assertTextReachable(dialog.locator('#buildTime'), label + ': build time at maximum scroll');
  await dialog.locator('.license-details > summary').focus();
  await page.keyboard.press('Space');
  assert.equal(await dialog.isVisible(),true,label + ': keyboard Space is not a backdrop click');
  await dialog.locator('.license-details[open]').waitFor();
  await wheelToEnd(page, body, label, { forceOverflow: true });
  await assertTextReachable(dialog.locator('#licenseText'), label + ': final MIT license line', { lastLine: true });
  assert.equal((await dialog.locator('.dialog-header').boundingBox()).y, headBefore.y, label + ': Help header does not move while the body scrolls');
}

async function main() {
  fs.mkdirSync(evidence, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const file of ['dist/index.html', 'dist/index.self-extract.html', 'interactive-guide-maker.html']) {
      for (const language of ['ja', 'en']) {
        for (const [width, height] of [[1360, 900], [320, 568], [360, 640], [390, 844]]) {
          const label = `${file} ${language} ${width}x${height}`;
          const context = await browser.newContext({ viewport: { width, height }, locale: language, reducedMotion: 'reduce' });
          const page = await context.newPage(), errors = [], requests = [];
          page.on('pageerror', error => errors.push(error.message));
          page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
          page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
          try {
            await page.goto(pathToFileURL(path.resolve(file)).href);
            await page.locator('#helpButton').waitFor();
            // init() loads IndexedDB before applying the initial language and rendering blocks.
            await page.waitForFunction(() => document.querySelector('#blockList')?.childElementCount > 0);
            if (await page.locator('html').getAttribute('lang') !== language) await page.locator('#languageButton').click();
            await page.waitForFunction(lang => document.documentElement.lang === lang, language);
            await auditHeader(page, label);
            const columns = await page.locator('.template-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
            assert.equal(columns, 1, label + ': template rows');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ': no page overflow');
            if (file === 'dist/index.html') await page.screenshot({ path: path.join(evidence, `${language}-${width}-main.png`) });
            const dialog = page.locator('#helpDialog');
            await page.locator('#helpButton').click();
            assert.equal(await dialog.isVisible(), true, label + ': Help opens');
            assert.equal(await page.locator('#helpTitle').textContent(), language === 'ja' ? '使い方と注意事項' : 'How to use & notes');
            const text = await dialog.innerText();
            assert.doesNotMatch(text, /(?:EN\s*\/\s*JA|JA\s*[\/／]\s*EN|ヘッダーのEN|Use EN in the header)/, label + ': redundant switching instructions absent');
            assert.match(await dialog.locator('[data-i18n="helpStep3"]').innerText(), language === 'ja' ? /自動保存.*元に戻す/ : /saved on this device automatically.*Undo/i, label + ': useful save guidance retained');
            assert.match(await dialog.locator('[data-i18n="helpNoteDrag"]').innerText(), language === 'ja' ? /上へ.*下へ/ : /Move up.*Move down/i, label + ': accessible reorder guidance retained');
            const body = dialog.locator('.dialog-body');
            await wheelToEnd(page, body, label);
            assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), label + ': no Help overflow');
            await assertTextReachable(dialog.locator('#appInfo [data-i18n="buildInfo"]'), label + ': final About control reachable');
            await dialog.locator('#appInfo > summary').click();
            assert.equal(await page.locator('#helpVersion').innerText(), 'v' + require('../app.config.json').version);
            assert.match(await page.locator('#buildTime').innerText(), / UTC$/);
            if (file === 'dist/index.html') await page.screenshot({ path: path.join(evidence, `${language}-${width}-help.png`) });
            if (file === 'dist/index.html' && language === 'en' && width === 1360) {
              await dialog.locator('#appInfo > summary').click();
              await stressHelpScrolling(page, dialog, label);
            }
            await page.keyboard.press('Escape');
            assert.equal(await dialog.isVisible(), false, label + ': Escape closes');
            await page.locator('#helpButton').click();
            await page.locator('#closeHelpButton').click();
            assert.equal(await dialog.isVisible(), false, label + ': Close button works');
            await page.locator('#helpButton').click();
            const box = await dialog.boundingBox();
            const point = [[1, 1], [width - 1, 1], [1, height - 1], [width - 1, height - 1]].find(([x, y]) => x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height);
            assert.ok(point, label + ': genuine backdrop available');
            await page.mouse.click(...point);
            assert.equal(await dialog.isVisible(), false, label + ': backdrop closes');
            assert.deepEqual(errors, [], label + ': no console errors');
            assert.deepEqual(requests, [], label + ': no external requests');
            console.log('PASS ' + label);
          } catch (error) {
            await page.screenshot({ path: path.join(evidence, 'failure.png') }).catch(() => {});
            throw new Error(label + ': ' + error.message, { cause: error });
          } finally { await context.close(); }
        }
      }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
