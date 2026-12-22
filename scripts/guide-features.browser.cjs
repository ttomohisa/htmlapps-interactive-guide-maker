'use strict';
// Actual Chromium editor and downloaded standalone reader (offline file://).
// GUIDE_BROWSER and GUIDE_BROWSER_PATH permit the same suite on other engines.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const engines = require('playwright');
const editor = pathToFileURL(path.resolve(process.argv[2] || 'dist/index.html')).href;
const engine = process.env.GUIDE_BROWSER || 'chromium';
const evidence = process.env.GUIDE_FEATURE_EVIDENCE
  ? path.resolve(process.env.GUIDE_FEATURE_EVIDENCE, engine)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'guide-features-'));
const t = {
  en: { source: 'Check the light', yes: 'Turn the panel off', no: 'Check the cable', restored: 'Confirm the socket', left: 'Indicator', right: 'Power socket', choiceYes: 'Light is on', choiceNo: 'Light is off', up: 'Move up', down: 'Move down', remove: 'Delete', replaceImage: 'Replace image', removeImage: 'Remove image', title: 'Desk lamp check' },
  ja: { source: 'ランプを確認する', yes: 'パネルの電源を切る', no: 'ケーブルを確認する', restored: 'コンセントを確認する', left: '作動ランプ', right: '電源コネクター', choiceYes: 'ランプが点く', choiceNo: 'ランプが点かない', up: '上へ移動', down: '下へ移動', remove: '削除', replaceImage: '画像を変更', removeImage: '画像を外す', title: 'デスクライトの点検' },
};
const click = (el, mobile) => mobile ? el.tap() : el.click();

async function add(p, kind, mobile) {
  if (mobile) {
    await p.locator('#mobileAddBlockButton').tap();
    await p.locator('#mobileBlockChoices button[data-type="' + kind + '"]').tap();
  } else {
    await p.locator('#add' + kind[0].toUpperCase() + kind.slice(1) + 'Button').click();
  }
}
async function choose(p, action, file, filename = 'desk-lamp.png') {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), action()]);
  await chooser.setFiles(file instanceof Buffer ? { name:filename, mimeType:'image/png', buffer:file } : file);
}
async function screenshotFixture(p, alt = false) {
  const data = await p.evaluate(useAlt => {
    const c = document.createElement('canvas'); c.width = useAlt ? 460 : 480; c.height = 260;
    const g = c.getContext('2d'); g.fillStyle='#eae7db'; g.fillRect(0,0,c.width,c.height);
    g.fillStyle=useAlt?'#424c46':'#363e39'; g.fillRect(c.width/12,44,c.width*5/6,174);
    g.fillStyle='#acc66d'; g.beginPath(); g.arc(c.width*.24,96,14,0,2*Math.PI); g.fill();
    g.fillStyle='#1a1d1c'; g.fillRect(c.width*.68,126,c.width*.20,48);
    g.fillStyle='#aeb5b0'; g.fillRect(c.width*.73,146,c.width*.10,8);
    return c.toDataURL().split(',')[1];
  }, alt);
  return Buffer.from(data,'base64');
}
async function addStep(p, mobile, title) {
  await add(p,'step',mobile);
  const selected = p.locator('.step-card.selected');
  await selected.locator('.step-title-input').fill(title);
  return selected.getAttribute('data-block-id');
}
function block(p, id) {
  return p.locator('[data-block-id="' + id + '"]');
}
function coord(row, axis) {
  return row.locator('input[data-marker-axis="' + axis + '"]');
}
async function fit(p, where) {
  const [scroll,width] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(scroll <= width + 1, where + ': whole-page overflow ' + scroll + '/' + width);
}
async function waitSaved(p) {
  await p.locator('#saveStatus[data-state="saved"]').waitFor();
}
async function canNotExport(p) {
  await p.locator('#exportButton').click();
  await p.waitForFunction(() => document.querySelector('#exportDialog')?.open
    || document.querySelector('#appToast.show[data-tone="danger"]'));
  assert.equal(await p.locator('#exportDialog').isVisible(),false,'incomplete or stale branches cannot open export');
  await p.waitForFunction(()=>document.activeElement?.matches('.step-choice-label,.step-choice-target'));
}
async function download(p, label, folder) {
  await p.locator('#exportButton').click();
  const pathOnDisk = path.join(folder, label + '.html');
  const [d] = await Promise.all([p.waitForEvent('download'),p.locator('#downloadExportButton').click()]);
  await d.saveAs(pathOnDisk);
  await p.keyboard.press('Escape');
  return pathOnDisk;
}
async function branchClicks(p, section, labels, nativeViewer) {
  for (const [label, dest] of labels) {
    const link = section.getByRole('link',{name:label,exact:true});
    const href = await link.getAttribute('href');
    assert.match(href,/^#[a-z\d_-]+$/i,'branch stays inside the guide');
    const fragment = decodeURIComponent(href.slice(1));
    const target = p.locator('[id="' + fragment + '"]');
    assert.match(await target.innerText(), new RegExp(dest),'branch links to the intended step despite reordered numbering');
    await link.focus(); await p.keyboard.press('Enter');
    if(nativeViewer) await p.waitForFunction(hash => location.hash === hash,href);
    await p.waitForFunction(id => {
      const b = document.getElementById(id)?.getBoundingClientRect(); return b && b.top < innerHeight && b.bottom > 0;
    },fragment);
  }
}

async function run(p, ctx, lang, mobile, label) {
  const $=s=>p.locator(s), txt=t[lang];
  const intro = $('#startScreen [data-i18n="startLead"]');
  assert.match(await intro.innerText(), lang==='ja' ? /HTML/ : /HTML/i, 'first-run copy explains the output');
  assert.match(await intro.innerText(), lang==='ja' ? /検索/ : /search/i, 'first-run copy describes interactive output');
  await click($('#startBlankButton'),mobile);
  await $('#documentTitle').fill(txt.title);
  const photo=await screenshotFixture(p);
  await choose(p,()=>add(p,'image',mobile),[]);
  assert.equal(await $('.image-card').count(),0,'cancelling image picker leaves no empty image block');
  await choose(p,()=>add(p,'image',mobile),photo);
  await $('.image-preview').waitFor();
  const image = $('.image-card');
  const stage = image.locator('.image-marker-stage');
  const pins = image.locator('.image-marker-pin'), rows=image.locator('.image-marker-row');
  const place = image.locator('.image-marker-place');
  await click(place,mobile); await click(place,mobile); // cancel without placing
  assert.equal(await pins.count(),0);
  await click(place,mobile); await stage.scrollIntoViewIfNeeded();
  const box=await stage.boundingBox();
  const position={x: Math.round(box.width*.24),y: Math.round(box.height*.37)};
  if(mobile) await stage.tap({position}); else await stage.click({position});
  assert.equal(await pins.count(),1,'one pointer placement inserts one pin');
  assert.ok(Math.abs(Number(await coord(rows.first(),'x').inputValue())-24) <= 1);
  assert.ok(Math.abs(Number(await coord(rows.first(),'y').inputValue())-37) <= 1);
  await rows.first().locator('.image-marker-label').fill(txt.left);
  const keyboardAdd = image.locator('.image-marker-add');
  await keyboardAdd.focus(); await p.keyboard.press('Enter');
  assert.equal(await pins.count(),2);
  assert.equal(Number(await coord(rows.nth(1),'x').inputValue()),50);
  assert.equal(Number(await coord(rows.nth(1),'y').inputValue()),50);
  await coord(rows.nth(1),'x').fill('78'); await p.keyboard.press('Tab');
  await coord(rows.nth(1),'y').fill('59'); await p.keyboard.press('Tab');
  await rows.nth(1).locator('.image-marker-label').fill(txt.right);
  await coord(rows.nth(1),'x').fill('120'); await p.keyboard.press('Tab');
  assert.equal(Number(await coord(rows.nth(1),'x').inputValue()),100,'marker coordinates are clamped to image bounds');
  await coord(rows.nth(1),'x').fill('78'); await p.keyboard.press('Tab');
  await rows.first().locator('.image-marker-remove').click();
  assert.equal(await pins.count(),1);
  assert.equal(await pins.first().innerText(),'1');
  assert.equal(await rows.first().locator('.image-marker-label').inputValue(),txt.right);
  await p.keyboard.press('Control+z');
  assert.equal(await pins.count(),2);
  assert.equal(await rows.first().locator('.image-marker-label').inputValue(),txt.left);
  await p.keyboard.press('Control+Shift+z');
  assert.equal(await pins.count(),1,'redo removes the same pin');
  await p.keyboard.press('Control+z');
  assert.equal(await pins.count(),2);
  await waitSaved(p);
  await choose(p,()=>click(image.getByRole('button',{name:txt.replaceImage,exact:true}),mobile),[]);
  assert.equal(await pins.count(),2,'cancelling replacement does not affect pin labels or position');
  const replacement = await screenshotFixture(p,true);
  await choose(p,()=>click(image.getByRole('button',{name:txt.replaceImage,exact:true}),mobile),replacement, 'desk-lamp-replacement.png');
  await p.waitForFunction(()=>document.querySelector('.image-name')?.textContent==='desk-lamp-replacement.png');
  assert.equal(await pins.count(),2);
  assert.equal(Number(await coord(rows.nth(1),'x').inputValue()),78);
  assert.equal(Number(await coord(rows.nth(1),'y').inputValue()),59);
  assert.equal(await rows.nth(1).locator('.image-marker-label').inputValue(),txt.right);
  await fit(p, label+' editor pins');
  await stage.scrollIntoViewIfNeeded();
  await p.screenshot({path:path.join(evidence,label+'-pins.png')});

  const sid=await addStep(p,mobile,txt.source), yes=await addStep(p,mobile,txt.yes), no=await addStep(p,mobile,txt.no);
  const source=block(p,sid), yesStep=block(p,yes), noStep=block(p,no);
  const enable=source.locator('.step-choices-enable');
  await enable.focus(); await p.keyboard.press('Space');
  const choices=source.locator('.step-choice-row');
  await choices.nth(1).waitFor();
  await canNotExport(p);
  assert.equal(await choices.first().locator('select option[value="' + sid + '"]').count(),0, 'cannot link a step to itself');
  await choices.first().locator('.step-choice-label').fill(txt.choiceYes);
  await choices.first().locator('.step-choice-target').selectOption(yes);
  await choices.nth(1).locator('.step-choice-label').fill(txt.choiceNo);
  await choices.nth(1).locator('.step-choice-target').selectOption(yes);
  await canNotExport(p);
  await choices.nth(1).locator('.step-choice-target').selectOption(no);
  await noStep.getByRole('button',{name:txt.up,exact:true}).focus(); await p.keyboard.press('Enter');
  assert.equal(await choices.first().locator('.step-choice-target').inputValue(), yes);
  assert.equal(await choices.nth(1).locator('.step-choice-target').inputValue(), no);
  await yesStep.getByRole('button',{name:txt.remove,exact:true}).click();
  assert.equal(await yesStep.count(),0);
  await canNotExport(p);
  await p.keyboard.press('Control+z');
  assert.equal(await yesStep.count(),1,'undo restores a deleted destination');
  assert.equal(await choices.first().locator('.step-choice-target').inputValue(),yes);
  await yesStep.getByRole('button',{name:txt.remove,exact:true}).click();
  const newTarget=await addStep(p,mobile,txt.restored);
  await choices.first().locator('.step-choice-target').selectOption(newTarget);
  await waitSaved(p); await p.reload();
  await p.waitForFunction(x=>document.querySelector('#documentTitle')?.value===x,txt.title);
  assert.equal(await choices.first().locator('.step-choice-target').inputValue(),newTarget,'retargeting persists');
  assert.equal(await choices.nth(1).locator('.step-choice-target').inputValue(),no);
  assert.equal(await rows.first().locator('.image-marker-label').inputValue(),txt.left);
  await fit(p,label+' author');
  if(mobile){
    await $('#languageButton').click(); await $('#languageButton').click();
    await $('[data-mobile-tab="preview"]').tap();
    const preview = $('#mobilePreviewContent');
    assert.match(await preview.locator('.guide-marker-legend').innerText(), new RegExp(txt.left));
    await branchClicks(p,preview.locator('.guide-choices'), [[txt.choiceNo,txt.no],[txt.choiceYes,txt.restored]],false);
    await preview.locator('.image-button').tap();
    assert.equal(await $('#previewImageDialog .guide-marker-pin').count(),2,'mobile preview enlarges the complete annotated image');
    await p.keyboard.press('Escape');
    await $('#previewImageDialog').waitFor({state:'hidden'});
    if (await p.evaluate(()=>matchMedia('(pointer:coarse)').matches)) {
      await p.setViewportSize({width:844,height:390});
      await fit(p,'touch landscape');
      assert.equal(await preview.locator('.guide-marker-pin').count(),2);
      await branchClicks(p,preview.locator('.guide-choices'),[[txt.choiceNo,txt.no]],false);
      await p.setViewportSize({width:320,height:568});
    }
    await $('[data-mobile-tab="edit"]').tap();
  }
  const saved=await download(p,label,evidence);
  const v=await ctx.newPage(); v.setDefaultTimeout(6000); await v.goto(pathToFileURL(saved).href);
  const viewerChoices=v.locator('.guide-choices');
  assert.equal(await viewerChoices.getByRole('link').count(),2);
  await branchClicks(v,viewerChoices,[[txt.choiceYes,txt.restored],[txt.choiceNo,txt.no]],true);
  const legend=v.locator('.guide-marker-legend');
  assert.match(await legend.innerText(),new RegExp(txt.left));
  assert.match(await legend.innerText(),new RegExp(txt.right));
  const legendItems = legend.locator('li');
  assert.equal(await legendItems.count(),2);
  assert.match(await legendItems.first().innerText(),new RegExp(txt.left));
  assert.match(await legendItems.nth(1).innerText(),new RegExp(txt.right));
  for (const [query,type] of [[txt.right,'figure'],[txt.choiceYes,'.guide-step']]) {
    await v.locator('#guideSearch').fill(query);
    const result=v.locator('.search-result');
    assert.equal(await result.count(),1);
    assert.match(await result.locator('span').innerText(),new RegExp(query));
    await result.click();
    await v.locator('#searchResults').waitFor({state:'hidden'});
    await v.locator(type+'.viewer-highlight').waitFor({state:'visible'});
  }
  const geometry=await v.locator('.guide-image .image-button').evaluate(image=>{
    const rect=image.getBoundingClientRect();
    return [...image.querySelectorAll('.guide-marker-pin')].map(pin=>{
      const p=pin.getBoundingClientRect();
      return [(p.x+p.width/2-rect.x)/rect.width*100,(p.y+p.height/2-rect.y)/rect.height*100];
    });
  });
  assert.equal(geometry.length,2);
  assert.ok(Math.abs(geometry[1][0]-78)<1 && Math.abs(geometry[1][1]-59)<1,'pin remains fixed to the same percentage at this viewport');
  const openPhoto=v.locator('.image-button');
  for (const close of ['escape','button']) {
    await openPhoto.click();
    assert.equal(await v.locator('#lightbox .guide-marker-pin').count(),2,'number markers survive image magnification');
    if(close==='escape')await v.keyboard.press('Escape');
    else await v.locator('#lightbox [data-lightbox-close]').click();
    await v.locator('#lightbox').waitFor({state:'hidden'});
    assert.equal(await v.locator('#lightbox .guide-marker-pin').count(),0,'closed magnifier clears its clone');
    assert.ok(await openPhoto.evaluate(el=>el===document.activeElement),'magnification returns focus to its trigger');
  }
  await v.emulateMedia({media:'print'});
  assert.equal(await legend.isVisible(),true);
  assert.equal(await v.locator('.guide-image .guide-marker-pin:visible').count(),2);
  await v.emulateMedia({media:'screen'});
  const data64=await v.locator('#interactive-guide-source').textContent();
  const payload=JSON.parse(Buffer.from(data64,'base64').toString('utf8'));
  assert.equal(payload.schemaVersion,1);
  assert.deepEqual(payload.document.blocks.find(b=>b.id===sid).choices, [
    {label:txt.choiceYes,targetId:newTarget},{label:txt.choiceNo,targetId:no}
  ]);
  const im=payload.document.blocks.find(b=>b.type==='image');
  assert.equal(im.markers.length,2);
  assert.equal(Number(im.markers[1].x),78);
  assert.equal(Number(im.markers[1].y),59);
  assert.equal(im.markers[1].label,txt.right);
  assert.equal(payload.assets[im.assetId].data, 'data:image/png;base64,' + replacement.toString('base64'));
  await fit(v,label+' viewer'); await legend.scrollIntoViewIfNeeded();
  await v.screenshot({path:path.join(evidence,label+'-viewer.png')});
  await v.close();

  await $('#documentTitle').fill('Unsaved version');
  await choose(p,()=>click($('#openGuideButton'),mobile),saved);
  await $('#appConfirmCancel').click(); assert.equal(await $('#documentTitle').inputValue(),'Unsaved version');
  await choose(p,()=>click($('#openGuideButton'),mobile),saved);
  await $('#appConfirmOk').click();
  await p.waitForFunction(x=>document.querySelector('#documentTitle')?.value===x,txt.title);
  assert.equal(await choices.first().locator('.step-choice-target').inputValue(),newTarget);
  assert.equal(await choices.nth(1).locator('.step-choice-target').inputValue(),no);
  assert.equal(await rows.nth(1).locator('.image-marker-label').inputValue(),txt.right);
  await image.getByRole('button',{name:txt.removeImage,exact:true}).click();
  assert.equal(await pins.count(),0,'removing image clears its marker overlay');
  await p.keyboard.press('Control+z');
  assert.equal(await pins.count(),2,'undoing image removal restores both image and annotations');
  assert.equal(await rows.nth(1).locator('.image-marker-label').inputValue(),txt.right);
  await enable.focus(); await p.keyboard.press('Space');
  assert.equal(await choices.count(),0,'turning off choices restores linear guide editing');
  if(process.env.GUIDE_LEGACY_EXPORT) {
    await choose(p,()=>click($('#openGuideButton'),mobile),process.env.GUIDE_LEGACY_EXPORT);
    await $('#appConfirmOk').click();
    await p.waitForFunction(()=>document.querySelector('#documentTitle').value==='Old workshop');
    assert.equal(await $('.block-textarea').inputValue(),'Zero results   across sites\n保存');
    assert.equal(await $('.image-marker-pin,.step-choice-row').count(),0,'legacy guides never acquire annotation or branch data');
  }
  await p.close();
}
(async()=>{
  fs.mkdirSync(evidence,{recursive:true});
  const browser=await engines[engine].launch(process.env.GUIDE_BROWSER_PATH ? {executablePath:process.env.GUIDE_BROWSER_PATH}:{});
  try{
    for(const [lang,width,height,mobile] of [['en',1360,900,false],['ja',320,568,true]]) {
      const ctx=await browser.newContext({viewport:{width,height},locale:lang,hasTouch:mobile,...(engine!=='firefox'&&mobile?{isMobile:true}:{}),reducedMotion:'reduce'});
      const errors=[], network=[];
      ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
      await ctx.route(/^https?:/,r=>{network.push(r.request().url());return r.abort('internetdisconnected');});
      try{
        const p=await ctx.newPage(), label=lang+'-'+width;
        p.setDefaultTimeout(6500); await p.goto(editor); await p.locator('#startBlankButton').waitFor();
        if(await p.locator('html').getAttribute('lang')!==lang)await p.locator('#languageButton').click();
        await run(p,ctx,lang,mobile,label);
        assert.deepEqual(errors,[],'no uncaught browser errors');
        assert.deepEqual(network,[],'no runtime HTTPS/HTTP calls');
        console.log('ok - '+engine+' '+label+' pins, keyboard, branching, reload, deletion, offline viewer, old HTML and re-edit; evidence '+evidence);
      }finally{await ctx.close();}
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
