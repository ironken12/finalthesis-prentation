// Checks that the defence deck is neat on the screens it will be shown on.
//
// Run from the repository root:
//   node tests/check-deck.js            (checks index.html)
//   node tests/check-deck.js other.html (checks another copy)
//
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
// Exit code 0 means every check passed. Screenshots of any problem slide go to tests/out/.

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const FILE = path.resolve(process.argv[2] || 'index.html');
const OUT = path.join(__dirname, 'out');
const SCREENS = [
  { name: 'projector 1920x1080', width: 1920, height: 1080 },
  { name: 'laptop 1366x768', width: 1366, height: 768 },
  { name: 'tablet 1000x461', width: 1000, height: 461 },
];
const SKIPPED = [2, 11, 12, 25, 31];
const TOTAL_TIME = '29:18';
const MIN_TEXT_PX_ON_PROJECTOR = 11;

const failures = [];
const warnings = [];
let passed = 0;
const check = (ok, label) => { if (ok) passed++; else failures.push(label); return ok; };

// Measures the slide on screen: where its text sits and whether any lines collide.
function measureSlide(minFont) {
  const panels = [...document.querySelectorAll('.panel')];
  const pn = panels[panels.length - 1];
  const rail = document.getElementById('rail').getBoundingClientRect();
  const head = document.querySelector('.head');
  const headBottom = head ? head.getBoundingClientRect().bottom : 0;
  const boxes = [];
  const small = new Set();
  const walker = document.createTreeWalker(pn, NodeFilter.SHOW_TEXT);
  let node, id = 0;
  while ((node = walker.nextNode())) {
    if (!node.textContent.trim()) continue;
    const el = node.parentElement;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const zoom = parseFloat(pn.style.zoom || 1);
    const scale = pn.getBoundingClientRect().width / pn.offsetWidth / zoom || 1;
    const px = parseFloat(cs.fontSize) * zoom * scale;
    if (px < minFont) small.add(node.textContent.trim().slice(0, 40));
    id++;
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      boxes.push({ id, el, text: node.textContent.trim().slice(0, 30), l: r.left, r: r.right, t: r.top, b: r.bottom });
    }
  }
  const pr = pn.getBoundingClientRect();
  const lowest = Math.max(...boxes.map(b => b.b));
  const highest = Math.min(...boxes.map(b => b.t));
  const widest = Math.max(...boxes.map(b => b.r));
  const collisions = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.id === b.id || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      const minH = Math.min(a.b - a.t, b.b - b.t);
      if (w > 2 && h > minH * 0.35) collisions.push(`"${a.text}" / "${b.text}"`);
    }
  }
  return {
    lowest, highest, widest, railTop: rail.top, headBottom, panelRight: pr.right,
    viewport: innerWidth, collisions: [...new Set(collisions)].slice(0, 3), small: [...small].slice(0, 3),
  };
}

// Opens a slide and waits until it has finished fitting itself to the screen.
async function goTo(page, n) {
  await page.evaluate(n => { location.hash = '#' + n; }, n);
  await page.waitForTimeout(2600); // the deck refits each slide 0.7 s and 1.6 s after it opens; cards settle after that
  let last = '';
  for (let k = 0; k < 12; k++) {
    const now = await page.evaluate(() => {
      const ps = [...document.querySelectorAll('.panel')];
      const pn = ps[ps.length - 1];
      const kids = [...pn.querySelectorAll('*')].filter(e => !e.childElementCount).map(e => Math.round(e.getBoundingClientRect().bottom));
      return ps.length + '|' + pn.style.zoom + '|' + pn.scrollHeight + '|' + JSON.stringify(pn.getBoundingClientRect()) + '|' + Math.max(0, ...kids);
    });
    if (now === last && now.startsWith('1|')) return;
    last = now;
    await page.waitForTimeout(250);
  }
}

(async () => {
  if (!fs.existsSync(FILE)) { console.error('No such file: ' + FILE); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  // 1. Every slide, on every screen: no errors, clear of the bars, no colliding text.
  let slideCount = 0;
  for (const s of SCREENS) {
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('file://' + FILE + '#1');
    await page.waitForTimeout(2500);
    slideCount = await page.evaluate(() => STORY.length);
    for (let n = 1; n <= slideCount; n++) {
      await goTo(page, n);
      const m = await page.evaluate(measureSlide, s.width === 1920 ? MIN_TEXT_PX_ON_PROJECTOR : 0);
      const where = `${s.name}, slide ${n}`;
      const ok = [
        check(m.lowest <= m.railTop + 1, `${where}: text runs into the bottom bar (${Math.round(m.lowest)} > ${Math.round(m.railTop)})`),
        check(m.highest >= m.headBottom - 1, `${where}: text runs into the header`),
        check(m.widest <= m.viewport + 1, `${where}: text runs off the right edge`),
        check(m.collisions.length === 0, `${where}: text overlaps: ${m.collisions.join('; ')}`),
      ].every(Boolean);
      if (m.small.length) warnings.push(`${where}: text smaller than ${MIN_TEXT_PX_ON_PROJECTOR}px: ${m.small.join(' | ')}`);
      if (!ok) await page.screenshot({ path: path.join(OUT, `${s.width}x${s.height}-slide${n}.png`) });
    }
    check(errors.length === 0, `${s.name}: page errors: ${errors.join(' | ')}`);
    await ctx.close();
  }

  // 2. Talk flow on the projector: skipped slides, timer, Q&A key, slide 13 demo.
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('file://' + FILE + '#1');
  await page.waitForTimeout(2500);
  // The counter reads "07 / 33" on talk slides and "Q&A · 41" on the extras.
  const folio = () => page.evaluate(() => (document.querySelector('.head .fol') || {}).textContent || '');
  const slideNo = async () => parseInt(((await folio()).match(/\d+/) || ['0'])[0], 10);
  const press = async key => { await page.keyboard.press(key); await page.waitForTimeout(500); };

  check((await folio()).trim() === '01 / 33', `Slide counter should read "01 / 33" on slide 1, got "${await folio()}"`);
  check((await page.evaluate(() => document.body.innerText)).includes('/ ' + TOTAL_TIME),
    `Timer does not show the planned total of ${TOTAL_TIME}`);

  const seen = [];
  for (let k = 0; k < slideCount; k++) {
    const f = await slideNo();
    if (seen.includes(f)) break;
    seen.push(f);
    if (f >= 33) break;
    await press('ArrowRight');
  }
  for (const n of SKIPPED) check(!seen.includes(n), `The arrow keys stop on slide ${n}, which should be skipped`);
  check(seen[seen.length - 1] === 33, `The arrow keys do not reach Thank you (slide 33); last reached ${seen[seen.length - 1]}`);

  await press('q');
  check(await slideNo() === 41, 'Pressing Q does not open the question index (slide 41)');

  await goTo(page, 13);
  const result = () => page.evaluate(() => {
    const o = document.querySelectorAll('#dOut .o strong');
    return { model: +o[1].textContent, level: o[2].textContent.trim(), why: document.querySelector('#dOut .oy').textContent };
  });
  let r = await result();
  check(r.level === 'High' && Math.abs(r.model - 0.60) < 0.005, `Slide 13 start: expected High at 0.60, got ${r.level} at ${r.model}`);
  await page.evaluate(() => { const e = document.getElementById('iMH'); e.value = 160; e.dispatchEvent(new Event('input')); });
  r = await result();
  check(r.level === 'Medium', `Slide 13: a taller mother should give Medium, got ${r.level}`);
  await page.click('#dTT button[data-v="2T"]');
  r = await result();
  check(r.level === 'High' && r.why.includes('2T'), `Slide 13: 2T should raise it to High with 2T as the reason, got ${r.level}: ${r.why}`);
  await ctx.close();
  await browser.close();

  console.log(`\nChecked ${slideCount} slides on ${SCREENS.length} screens, plus the talk flow.`);
  console.log(`${passed} checks passed, ${failures.length} failed.`);
  if (warnings.length) { console.log(`\nWarnings (${warnings.length}):`); warnings.forEach(w => console.log('  - ' + w)); }
  if (failures.length) {
    console.log('\nFailed:'); failures.forEach(f => console.log('  - ' + f));
    console.log('\nScreenshots of the failing slides are in tests/out/.');
    process.exit(1);
  }
  console.log('\nAll checks passed.');
})();
