'use strict';
// Real file:// editor -> downloaded standalone HTML -> reopened editable guide.
// Only the test runner requires Playwright; the distributed app has no dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const engines = require('playwright');
const root = path.resolve(__dirname, '..');
const editor = pathToFileURL(path.resolve(process.argv[2] || path.join(root, 'dist/index.html'))).href;
const engine = process.env.GUIDE_BROWSER || 'chromium';
const evidence = path.resolve(process.env.GUIDE_EVIDENCE || path.join(root, 'test-results/user-flow'), engine);
const png = { name: 'workshop.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAYCAIAAAAzn+mLAAAAU0lEQVR4nGN8//4+w2ACTAPtAHQw6iBCYNA5iAWXhHpxAU0tvtk7Aav4oAuhUQcRAqMOIgRGHUQIjDqIEBh1ECEw6iBCgHG0CUsAjDqIEBh0DgIAmXEIq6BG9iIAAAAASUVORK5CYII=', 'base64') };
const sourceText = 'Zero results   across sites\n保存';
const ordered = p => p.locator('#blockList .block-card').evaluateAll(es => es.map(e => e.dataset.blockId));
const title = p => p.locator('#documentTitle');
const point = async (el, mobile) => mobile ? el.tap() : el.click();
async function add(p, kind, mobile) {
  if (mobile) {
    await point(p.locator('#mobileAddBlockButton'), true);
    await point(p.locator('#mobileBlockChoices button[data-type="' + kind + '"]'), true);
  } else await p.locator('#add' + kind[0].toUpperCase() + kind.slice(1) + 'Button').click();
}
async function choose(p, action, file) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), action()]);
  await chooser.setFiles(file); // [] models cancel/empty selection at the input boundary, not native OS dialog chrome.
}
async function fit(p, context) {
  const sizes = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(sizes[0] <= sizes[1] + 1, context + ' horizontal overflow: ' + sizes);
}
const hasSaved = p => p.locator('#saveStatus[data-state="saved"]').waitFor();
async function openGuide(p, file, mobile, button = '#openGuideButton') {
  await choose(p, () => point(p.locator(button), mobile), file);
}
// Legacy storage schema 1 contained no save timestamp. Keep the old IndexedDB
// preference on a tie; a lone old localStorage draft must still be recoverable.
async function legacyDraft(browser, stored) {
  const ctx=await browser.newContext({locale:'en'});
  try {
    const p=await ctx.newPage();
    await p.goto(editor);
    await p.waitForFunction(()=>document.documentElement.dataset.editorReady==='true'); await p.locator('#startBlankButton').waitFor();
    await p.evaluate(async ({stored,data})=>{
      const asset={id:'older-photo',name:'older.png',mime:'image/png',size:100,width:48,height:24,data};
      function value(title){return {schemaVersion:1,document:{id:'older-guide',title,blocks:[
        {id:'old-p',type:'paragraph',text:'席順を確認'},{id:'old-i',type:'image',assetId:'older-photo'}]},assets:{'older-photo':asset}};}
      localStorage.setItem('interactive-guide-maker:draft:v1',JSON.stringify(value('Legacy local')));
      if(!stored)return;
      await new Promise((resolve,reject)=>{
        const request=indexedDB.open('interactive-guide-maker',1);
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
          const db=request.result,tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(value('Legacy IDB'),'current');
          tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);
        };
      });
    },{stored,data:'data:image/png;base64,'+png.buffer.toString('base64')});
    await p.reload();
    await p.waitForFunction(t=>document.querySelector('#documentTitle').value===t,stored?'Legacy IDB':'Legacy local');
    assert.deepEqual(await ordered(p),['old-p','old-i']);
    assert.equal(await p.locator('.block-textarea').inputValue(),'席順を確認');
    assert.equal(await p.locator('.image-preview').getAttribute('src'),'data:image/png;base64,'+png.buffer.toString('base64'));
  } finally{await ctx.close();}
}
async function checkPrivacyBadge(p, visible, stage) {
  assert.equal(await p.locator('.local-badge').isVisible(), visible, stage + ': the badge appears only on desktop home');
  if (!visible) assert.equal(await p.locator('.privacy-line').isVisible(), false, stage + ': no visible or empty badge row');
}
async function auditEditorButtons(p,mobile,lang,label) {
  const $=selector=>p.locator(selector);
  const names=lang==='ja'
    ? {newDocumentButton:'ホームに戻る',openGuideButton:'HTMLを開いて編集',settingsButton:'文書設定',exportButton:'HTMLを書き出す'}
    : {newDocumentButton:'Back to home',openGuideButton:'Open HTML to edit',settingsButton:'Document settings',exportButton:'Export HTML'};
  await $('.editor-head').scrollIntoViewIfNeeded();
  const boxes=[];
  for (const [id,name] of Object.entries(names)) {
    const control=$('#'+id);
    assert.ok((await control.innerText()).trim(), label+' visible text on '+id);
    assert.equal(await p.getByRole('button',{name,exact:true}).getAttribute('id'),id,label+' action announces its purpose');
    const area=await control.evaluate(el=>{
      const box=el.getBoundingClientRect();
      const text=el.scrollWidth<=el.clientWidth+1;
      return {x:box.x,y:box.y,width:box.width,height:box.height,text,viewport:innerWidth};
    });
    assert.ok(area.width >= (mobile ? 44 : 32) && area.height >= (mobile ? 44 : 32),label+' usable hit area on '+id+': '+JSON.stringify(area));
    assert.ok(area.text && area.x >= -1 && area.x+area.width <= area.viewport+1,label+' label is not clipped: '+id);
    boxes.push(area);
  }
  for (const [i,a] of boxes.entries()) for (const b of boxes.slice(0,i)) {
    const overlap=Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)+1 && Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y)+1;
    assert.ok(!overlap,label+': toolbar actions do not overlap');
  }
}
async function checkEditorEntryActions(p, mobile, lang, label) {
  const $ = selector => p.locator(selector);
  const current = await title(p).inputValue();
  await auditEditorButtons(p,mobile,lang,label);
  await $('#settingsButton').focus();
  await p.keyboard.press('Enter');
  await $('#settingsDialog').waitFor();
  await checkPrivacyBadge(p,false,label+' document settings');
  await p.keyboard.press('Escape');
  await $('#settingsDialog').waitFor({state:'hidden'});

  await $('#newDocumentButton').focus();
  await p.keyboard.press('Enter');
  await $('#startScreen').waitFor();
  await checkPrivacyBadge(p,!mobile,label+' return to home');
  await p.waitForFunction(() => document.activeElement?.id === 'startBlankButton');
  await $('#resumeCurrentButton').focus();
  await p.keyboard.press('Enter');
  await $('#startScreen').waitFor({state:'hidden'});
  await p.waitForFunction(() => document.activeElement?.id === 'newDocumentButton');
  await checkPrivacyBadge(p,false,label+' resume editing');
  assert.equal(await title(p).inputValue(),current,'returning from home preserves the current draft');
}
async function fixtureExport(p, mobile, lang, label) {
  const $ = s => p.locator(s);
  await point($('#startBlankButton'), mobile);
  await checkPrivacyBadge(p,false,label+' first editor entry');
  await title(p).fill('受付メモ');
  await checkEditorEntryActions(p,mobile,lang,label);
  await add(p, 'paragraph', mobile);
  await $('.block-textarea').fill(sourceText);
  await add(p, 'heading', mobile);
  await $('.heading-card input').fill('Materials');
  const before = await ordered(p);
  const up = $('.heading-card').getByRole('button', { name: lang === 'ja' ? '上へ移動' : 'Move up', exact: true });
  await up.focus(); await p.keyboard.press('Enter');
  assert.deepEqual(await ordered(p), [before[1], before[0]], 'keyboard reorder');
  await p.waitForFunction(expected => document.activeElement?.getAttribute('aria-label') === expected
    && document.activeElement.closest('.heading-card'), lang === 'ja' ? '下へ移動' : 'Move down');
  await p.keyboard.press('Enter');
  assert.deepEqual(await ordered(p), before, 'keyboard focus permits an immediate second move');
  await p.waitForFunction(expected => document.activeElement?.getAttribute('aria-label') === expected, lang === 'ja' ? '上へ移動' : 'Move up');
  await p.keyboard.press('Enter');
  if (engine === 'chromium' && !mobile) {
    await $('.paragraph-card .drag-handle').dragTo($('.heading-card'), {targetPosition:{x:12,y:7}});
    assert.deepEqual(await ordered(p), before, 'native pointer reorder');
    assert.equal(await $('.drag-source,.drag-after,.drag-before').count(), 0, 'drop clears active handles and insertion indicators');
  }
  await add(p, 'checklist', mobile);
  await $('.checklist-input').first().fill('Count handouts');
  const preImage = await ordered(p);
  await choose(p, () => add(p, 'image', mobile), []);
  assert.deepEqual(await ordered(p), preImage, 'empty picker leaves document intact');
  await choose(p, () => add(p, 'image', mobile), { name:'notes.txt', mimeType:'text/plain', buffer:Buffer.from('not an image') });
  await p.waitForFunction(() => /(?:PNG|JPEG)/i.test(document.querySelector('#appToastMessage').textContent));
  assert.deepEqual(await ordered(p), preImage, 'invalid file leaves document intact');
  if (mobile) {
    await point($('#mobileAddBlockButton'), true);
    await choose(p, () => point($('#mobileFileFallbackButton'), true), png);
  } else await choose(p, () => add(p, 'image', false), png);
  await $('.image-preview').waitFor();
  assert.equal(await $('.image-preview').evaluate(el => el.complete && el.naturalWidth), 48);
  const editedIds = await ordered(p);
  if (mobile) {
    await point($('[data-mobile-tab="outline"]'), true);
    assert.match(await $('#outlineList').innerText(), /Materials/);
    await checkPrivacyBadge(p,false,label+' outline');
    await point($('[data-mobile-tab="preview"]'), true);
    assert.match(await $('#mobilePreviewContent').innerText(), /Zero results/);
    await checkPrivacyBadge(p,false,label+' mobile preview');
    await point($('[data-mobile-tab="edit"]'), true);
    if (await p.evaluate(()=>matchMedia('(pointer:coarse)').matches)) {
      await p.setViewportSize({width:844,height:390});
      await $('#mobileTabbar').waitFor(); await fit(p,'touch landscape');
      await auditEditorButtons(p,true,lang,label+' touch landscape toolbar');
      assert.equal(await $('footer').isVisible(),false); assert.equal(await $('.local-badge').isVisible(),false);
      await point($('[data-mobile-tab="preview"]'),true);
      assert.match(await $('#mobilePreviewContent').innerText(),/Materials/);
      await p.screenshot({path:path.join(evidence,label+'-landscape.png')});
      await point($('[data-mobile-tab="edit"]'),true);
      await p.setViewportSize({width:320,height:568});
    }
  }
  await hasSaved(p); await p.reload();
  await p.waitForFunction(() => document.querySelector('#documentTitle')?.value === '受付メモ');
  await checkPrivacyBadge(p,false,label+' reload existing draft');
  assert.deepEqual(await ordered(p), editedIds);
  assert.equal(await $('.block-textarea').inputValue(), sourceText);
  assert.equal(await $('.image-name').innerText(), 'workshop.png');
  await fit(p, 'editor ' + label);
  await title(p).scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(evidence, label + '-editor.png')});
  // Real pre-debounce reload must prefer the interrupted edit over an older IndexedDB draft.
  await title(p).fill('Latest revision'); await p.reload();
  await p.waitForFunction(() => document.querySelector('#documentTitle')?.value === 'Latest revision');
  await title(p).fill('Workshop guide'); await hasSaved(p); await p.reload();
  await p.waitForFunction(() => document.querySelector('#documentTitle')?.value === 'Workshop guide');
  await $('#languageButton').click(); await $('#languageButton').click();
  assert.equal(await $('.block-textarea').inputValue(), sourceText);
  await $('#exportButton').click();
  const file = path.join(evidence, label + '-guide.html');
  const [d] = await Promise.all([p.waitForEvent('download'), $('#downloadExportButton').click()]);
  await d.saveAs(file);
  assert.equal(d.suggestedFilename(), 'Workshop-guide.html');
  await p.keyboard.press('Escape');
  const v = await p.context().newPage();
  await v.goto(pathToFileURL(file).href);
  await checkPrivacyBadge(v,false,label+' standalone reader');
  await v.locator('#guideSearch').fill('ReSuLtS');
  assert.equal(await v.locator('.search-result span').textContent(), 'Zero results across sites 保存', 'do not corrupt lowercase s; collapse only whitespace');
  await v.locator('.search-result').click();
  assert.equal(await v.locator('#searchResults').isVisible(), false);
  assert.equal(await v.locator('.viewer-highlight').getAttribute('data-search-text'), sourceText, 'search opens the right block');
  await v.locator('#guideSearch').fill('not-present');
  assert.equal(await v.locator('.search-empty').innerText(), lang === 'ja' ? '該当する内容がありません' : 'No matching content');
  await v.locator('#guideSearch').fill('');
  await v.locator('.viewer-checklist input').check();
  assert.ok(await v.locator('.viewer-checklist input').isChecked());
  await v.locator('.image-button').click(); assert.ok(await v.locator('#lightbox').isVisible());
  await v.keyboard.press('Escape'); assert.ok(!await v.locator('#lightbox').isVisible());
  const data64 = await v.locator('#interactive-guide-source').textContent();
  const payload = JSON.parse(Buffer.from(data64,'base64').toString());
  assert.equal(payload.schemaVersion,1);
  assert.equal('savedAt' in payload,false,'local recovery metadata stays out of exported files');
  assert.equal(Object.values(payload.assets)[0].data, 'data:image/png;base64,' + png.buffer.toString('base64'));
  await fit(v, 'viewer ' + label); await v.close();
  // Both cancel and confirm while importing a previous save have distinct meanings.
  await title(p).fill('Local change');
  await openGuide(p,file,mobile);
  await $('#appConfirmCancel').click(); assert.equal(await title(p).inputValue(), 'Local change');
  await openGuide(p,file,mobile);
  await $('#appConfirmOk').click();
  await p.waitForFunction(() => document.querySelector('#documentTitle').value === 'Workshop guide');
  assert.deepEqual(await ordered(p), editedIds);
  assert.equal(await $('.block-textarea').inputValue(), sourceText);
  assert.equal(await $('.image-name').innerText(), 'workshop.png');
  await openGuide(p, {name:'unrelated.html',mimeType:'text/html',buffer:Buffer.from('<!doctype html><title>Unrelated</title>')}, mobile);
  await p.waitForFunction(() => document.querySelector('#appToast').dataset.tone === 'danger');
  assert.equal(await title(p).inputValue(),'Workshop guide');
  assert.deepEqual(await ordered(p),editedIds);
  if (process.env.GUIDE_LEGACY_EXPORT) {
    await openGuide(p, process.env.GUIDE_LEGACY_EXPORT, mobile); await $('#appConfirmOk').click();
    await p.waitForFunction(() => document.querySelector('#documentTitle').value === 'Old workshop');
    assert.equal(await $('.block-textarea').inputValue(), sourceText, 'genuine previous-version standalone reopens');
  }
}
async function compactDesktop(browser, lang) {
  const ctx=await browser.newContext({viewport:{width:650,height:720},locale:lang,reducedMotion:'reduce'});
  try {
    const p=await ctx.newPage();
    p.setDefaultTimeout(7000);
    await p.goto(editor);
    await p.waitForFunction(()=>document.documentElement.dataset.editorReady==='true');
    await p.locator('#startBlankButton').waitFor();
    if(await p.locator('html').getAttribute('lang')!==lang)await p.locator('#languageButton').click();
    // The shared header hides this badge at 820px and narrower.
    await checkPrivacyBadge(p,false,lang+' 650px home');
    await p.locator('#startBlankButton').click();
    await checkPrivacyBadge(p,false,lang+' 650px editor');
    await auditEditorButtons(p,false,lang,lang+' 650px editor toolbar');
    await fit(p,lang+' compact desktop');
    console.log('ok - '+engine+' '+lang+'-650: compact desktop toolbar');
  } finally { await ctx.close(); }
}
(async () => {
  fs.mkdirSync(evidence,{recursive:true});
  const browser = await engines[engine].launch(process.env.GUIDE_BROWSER_PATH ? {executablePath:process.env.GUIDE_BROWSER_PATH} : {});
  try {
    for(const [width,height,lang] of [[1360,900,'en'],[320,568,'ja']]) {
      const mobile = width === 320, label = lang + '-' + width;
      const ctx = await browser.newContext({viewport:{width,height},locale:lang,hasTouch:mobile,...(engine !== 'firefox' && mobile ? {isMobile:true}:{}),reducedMotion:'reduce'});
      const errors=[],network=[];
      ctx.on('page', p=>p.on('pageerror',err=>errors.push(err.message)));
      await ctx.route(/^https?:/, r=>{network.push(r.request().url());return r.abort('internetdisconnected');});
      try {
        const p = await ctx.newPage(); p.setDefaultTimeout(7000);
        // Arm the native chooser interception before fast Enter key activation.
        p.on('filechooser', () => {});
        await p.goto(editor);
    await p.waitForFunction(()=>document.documentElement.dataset.editorReady==='true');
        await p.locator('#startBlankButton').waitFor();
        if(await p.locator('html').getAttribute('lang') !== lang)await p.locator('#languageButton').click();
        await checkPrivacyBadge(p,!mobile,label+' fresh home');
        await fit(p, 'start ' + label); await p.screenshot({path:path.join(evidence,label+'-start.png')});
        await p.locator('#startBlankButton').focus();
        await p.keyboard.press('Tab');
        assert.equal(await p.evaluate(()=>document.activeElement?.id),'startOpenHtmlButton',label+' keyboard can reach the adjacent Open action');
        await choose(p,()=>p.keyboard.press('Enter'),[]);
        assert.equal(await p.locator('#startScreen').isVisible(),true,label+' cancelling Open keeps start screen');
        await checkPrivacyBadge(p,!mobile,label+' after cancelling home picker');
        await fixtureExport(p,mobile,lang,label);
        assert.deepEqual(errors,[],'uncaught browser errors');assert.deepEqual(network,[],'unexpected external traffic');
        console.log('ok - '+engine+' '+label+': home-only badge, toolbar, native picker, reorder, fast reload, saved guide, viewer, recovery and offline checks');
      } finally {await ctx.close();}
    }
    await compactDesktop(browser,'ja'); await compactDesktop(browser,'en');
    await legacyDraft(browser,true); await legacyDraft(browser,false);
    console.log('ok - '+engine+': unchanged legacy IndexedDB and localStorage drafts, image bytes and old-store precedence');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
