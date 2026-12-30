// Kinds and themes (3.58.0): what each place is (pin colour, chips under the map) and what it's about, and the Sources menu
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
const H = [   // [expected kind, item, expected themes (only these, when given)]
  ['relig', {facts: ['Church building', 'Grade I listed building'], title: 'St Mary'}],
  ['anc', {facts: ['Scheduled monument'], title: 'Bowl barrow 300m south of Manor Farm'}, []],
  ['bldg', {facts: ['Scheduled monument'], title: 'Castle Rushen'}],
  ['bldg', {facts: ['Grade II* listed building'], title: 'The George'}],
  ['monu', {tags: {historic: 'memorial', memorial: 'plaque'}, title: 'Blue plaque to Charles Dickens'}],
  ['art', {tags: {tourism: 'artwork', artwork_type: 'mural'}, title: 'Hope Mural'}],
  ['bldg', {ai: {kind: 'Film location'}, src: 'AI guide', title: 'Back to the Future clock tower scene'}, ['film']],
  ['bldg', {ai: {kind: 'Haunted house', folklore: true}, src: 'AI guide', title: 'The Grey Lady'}, ['ghosts']],
  ['anc', {facts: ['Marae'], title: 'Ōrākei Marae'}, ['indigenous']],
  ['anc', {facts: ['Village site'], title: 'X̱wáýx̱way'}],
  ['museum', {facts: ['Art museum'], title: 'Museum of Neon Art'}],
  ['monu', {facts: ['Colossal statue'], title: 'Statue of Liberty'}],
  ['bldg', {extract: 'The Burbank Central Library is a public library in Burbank, California.', title: 'Burbank Central Library'}],
  ['monu', {facts: ['Battlefield'], title: 'Battle of Bannockburn'}, ['war']],
  ['other', {title: 'Smith'}, []],
  ['grave', {facts: ['Cemetery'], title: 'Hollywood Forever Cemetery', extract: 'Hollywood Forever Cemetery is a cemetery where many film stars are buried.'}],
  ['grave', {tags: {historic: 'tomb'}, title: 'Tomb of the Unknown'}],
  ['ruin', {facts: ['Abbey ruins'], title: 'Tintern Abbey'}],
  ['ruin', {ai: {kind: 'Hotel', lost: true, gone: '1959', people: [{name: 'A'}]}, src: 'AI guide', title: 'Garden of Allah'}, ['people', 'lost']],
  ['museum', {ai: {kind: 'Bookshop', type: 'museum', themes: ['film', 'food', 'nonsense']}, src: 'AI guide', title: 'Typed by the guide'}, ['film', 'food']],
  ['bldg', {extract: 'Musso & Frank Grill is the oldest restaurant in Hollywood, a filming location for many films.', title: 'Musso & Frank Grill'}, ['film', 'food']],
  ['bldg', {extract: 'Aritsugu is a knife shop. 創業1560年の老舗.', title: '有次'}, ['food']],
  ['monu', {facts: ['Milestone'], extract: 'A milestone on the old Tōkaidō post road.', title: 'Tōkaidō milestone'}, ['roads']],
  ['bldg', {facts: ['Art Deco', 'Architect: Claud Beelman'], title: 'Board of Trade Building'}, ['architecture']]
];
const N = [
  ['peak', {facts: ['Mountain', '5,000 ft elevation'], title: 'Mount Lee'}],
  ['water', {tags: {natural: 'spring'}, title: 'Sycamore Spring'}],
  ['view', {tags: {tourism: 'viewpoint'}, title: 'Hollywood Sign view'}],
  ['wild', {src: 'eBird', title: 'Lake Balboa'}],
  ['rock', {facts: ['Quarry'], title: 'Old Quarry'}],
  ['tree', {tags: {natural: 'tree'}, title: 'Big Oak'}],
  ['park', {tags: {leisure: 'nature_reserve'}, title: 'Lake Wood Reserve'}],
  ['camp', {facts: ['Trail'], title: 'Brush Canyon Trail'}],
  ['wild', {facts: ['Bird sanctuary'], title: 'Ballona'}, ['birding']],
  ['water', {tags: {natural: 'hot_spring'}, title: 'Deep Creek Hot Springs'}, ['soaking']],
  ['peak', {facts: ['Cave'], extract: 'Bronson Caves, a filming location in Griffith Park.', title: 'Bronson Caves'}, ['geology', 'film']]
];
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2});
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => /cdnjs|fonts|tile\.openstreetmap/.test(r.request().url()) ? r.continue() : r.abort());
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
  const ok = (what, cond) => console.log((cond ? 'ok   ' : 'FAIL ') + what);
  const res = await pg.evaluate(([H, N]) => {
    localStorage.clear(); state.pos = {lat: 34.18172, lon: -118.31143}; state.manual = true; state.langs = ['en']; state.place = 'Burbank'; state.loading = false; state.lastLoadTime = Date.now();
    const mk = ([want, x], i) => ({want, it: {key: 'k' + i, src: x.src, lat: 34.18172 + i * .0003, lon: -118.31143, facts: x.facts || [], tags: x.tags, ai: x.ai, versions: {en: {title: x.title, extract: x.extract || '', url: '#'}}}});
    const run = list => list.map(mk).map(({want, it}, i) => ({want, got: catOf(it), title: it.versions.en.title, th: themesOf(it), wantTh: list[i][2]}));
    state.mode = 'history'; const h = run(H); state.mode = 'nature'; const n = run(N); state.mode = 'history';
    H.map(mk).filter(({it}) => !it.ai).forEach(({it}) => state.items.set(it.key, it));
    // AI guide places come from a saved guide (render rebuilds them from storage)
    addGuide(normalizeGuide({wander: 1, area: {name: 'Burbank', lat: 34.18172, lon: -118.31143, summary: 'Stand-in.'}, places: [
      {name: 'The Grey Lady', kind: 'Haunted house', folklore: true, lat: 34.1822, lon: -118.3118, summary: 'A ghost story (stand-in).'},
      {name: 'Clock tower scene', kind: 'Film location', lat: 34.1812, lon: -118.3109, summary: 'Filmed here (stand-in).'}]}));
    state.items.set('w1', {key: 'w1', lat: 34.1819, lon: -118.3112, versions: {en: {title: 'Burbank City Hall', extract: 'Burbank City Hall is a city hall building.', url: '#'}}, facts: []});
    render();
    return {h, n}; }, [H, N]);
  for(const r of [...res.h, ...res.n]) ok(`${r.title} → ${r.got}${r.got !== r.want ? ' (wanted ' + r.want + ')' : ''}`, r.got === r.want);
  const parsed = await pg.evaluate(() => { const g = normalizeGuide({wander: 1, places: [{name: 'A', lat: 1, lon: 1, kind: 'Bookshop', type: 'Building', themes: ['Old shops & local food', 'ghost', 'Film & TV', 'nonsense']},
    {name: 'B', lat: 1, lon: 1, type: 'Cemeteries & graves'}, {name: 'C', lat: 1, lon: 1, type: 'castle'}]}); return g.places.map(p => [p.type, p.themes]); });
  ok('guide type and themes read loosely ' + JSON.stringify(parsed), JSON.stringify(parsed) === JSON.stringify([['bldg', ['food', 'ghosts', 'film']], ['grave', []], ['', []]]));
  for(const r of [...res.h, ...res.n].filter(r => r.wantTh)) ok(`${r.title} themes ${JSON.stringify(r.th)}${JSON.stringify(r.th) !== JSON.stringify(r.wantTh) ? ' (wanted ' + JSON.stringify(r.wantTh) + ')' : ''}`, JSON.stringify(r.th) === JSON.stringify(r.wantTh));
  const chips = () => pg.evaluate(() => { render(); return [...document.querySelectorAll('.lg-cats [data-cat]')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'false' ? ' (off)' : '')); });
  console.log('chips:', (await chips()).join(' · '));
  // every pin, also those inside a group circle (grouped pins, 3.33.0), from its icon
  const pins = await pg.evaluate(() => [...M.pins.values()].map(p => (/class="pin ([^"]+)"/.exec(p.options.icon.options.html) || [])[1] || '').slice(0, 6));
  console.log('pins:', pins.join(' / '));
  ok('pins coloured by kind', pins.some(c => /c-relig/.test(c)) && pins.some(c => /src-ai/.test(c)));
  await pg.evaluate(() => document.querySelector('.legend').scrollIntoView({block: 'center'}));
  const clip = async () => { const r = await pg.$eval('.legend', e => { const x = e.getBoundingClientRect(); return {y: x.y}; }); return {x: 0, y: Math.max(0, r.y - 60), width: 390, height: 420}; };
  await pg.screenshot({path: OUT + '/categories-chips.png', clip: await clip()});

  // the theme lens (3.59.0): chips over the list for the themes here; a pick shows only places about it, list and map; remembered per mode
  const lensChips = () => pg.evaluate(() => [...document.querySelectorAll('[data-lens]')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')));
  console.log('theme chips:', (await lensChips()).join(' · '));
  ok('theme chips for the themes here, with counts', (await lensChips()).some(t => /^Ghosts & folklore\d/.test(t)) && (await lensChips()).some(t => /^Film & TV\d/.test(t)));
  await pg.click('[data-lens="ghosts"]'); await pg.waitForTimeout(200);
  const lensed = await pg.evaluate(() => ({cards: [...document.querySelectorAll('#listWrap article[data-key]')].map(a => a.querySelector('h3').textContent.trim()), pins: M.pins.size, line: document.querySelector('.lens-line').textContent,
    first: document.querySelector('[data-lens]').dataset.lens, saved: localStorage.getItem('wander.lens.history'), feat: !!document.querySelector('.feat')}));
  console.log('ghosts lens:', JSON.stringify(lensed));
  ok('a theme shows only its places, on the list and the map, says how many, comes first, and is remembered', lensed.cards.length === 1 && /Grey Lady/.test(lensed.cards[0]) && lensed.pins === 1 && /^1 of \d+ places · Ghosts & folklore$/.test(lensed.line) && lensed.first === 'ghosts' && /ghosts/.test(lensed.saved || '') && !lensed.feat);
  await pg.screenshot({path: OUT + '/categories-lens.png', clip: await clip()});
  await pg.click('[data-lens="film"]'); await pg.waitForTimeout(200);
  ok('two themes: places about either', await pg.evaluate(() => document.querySelectorAll('#listWrap article[data-key]').length >= 3 && /Ghosts & folklore or Film & TV|Film & TV or Ghosts & folklore/.test(document.querySelector('.lens-line').textContent)));
  await pg.click('[data-lens-clear]'); await pg.waitForTimeout(200);
  ok('Clear brings everything back', await pg.evaluate(() => !document.querySelector('.lens-line') && state.lens.size === 0 && document.querySelectorAll('#listWrap article[data-key]').length > 10));

  // the Filter sheet: one button in the row (named for screen readers), kinds, Show only, sources
  await pg.click('.lg-filtbtn'); await pg.waitForTimeout(250);
  ok('Filter opens its sheet; no Types or Sources buttons any more', await pg.evaluate(() => $('#filter').open && document.querySelector('.lg-filtbtn').getAttribute('aria-label') === 'Filter' && !document.querySelector('.lg-catbtn, .lg-srcbtn')));
  await pg.screenshot({path: OUT + '/categories-filter.png'});
  await pg.click('#filter [data-cat="relig"]'); await pg.waitForTimeout(200);
  const afterCat = await pg.evaluate(() => ({cards: document.querySelectorAll('#listWrap article[data-key]').length, note: (document.querySelector('.hidden-note') || {}).innerText, saved: localStorage.getItem('wander.hiddenCat'), sheet: $('#fltNote').textContent}));
  console.log('after hiding Religious:', JSON.stringify(afterCat));
  ok('kind hidden and remembered, the sheet says so', /Religious sites/.test(afterCat.note || '') && /relig/.test(afterCat.saved || '') && /1 place hidden/.test(afterCat.sheet));
  ok('Filter button shows a dot, Show everything appears', await pg.evaluate(() => !document.querySelector('.lg-filtbtn .lg-dot').hidden && !$('#fltReset').hidden));
  await pg.click('#filter [data-all="cat"]:not([data-show])'); await pg.waitForTimeout(150);
  ok('Kinds: Hide all hides every card', await pg.evaluate(() => document.querySelectorAll('#listWrap article[data-key]').length === 0 && [...document.querySelectorAll('#filter [data-cat]')].every(b => b.getAttribute('aria-pressed') === 'false')));
  await pg.click('#filter [data-all="cat"][data-show]'); await pg.waitForTimeout(150);
  ok('Kinds: Show all brings them back', await pg.evaluate(() => state.hiddenCat.size === 0 && document.querySelectorAll('#listWrap article[data-key]').length > 0 && document.querySelector('.lg-filtbtn .lg-dot').hidden));
  await pg.click('#filter [data-cat="relig"]'); await pg.waitForTimeout(150);
  const menu = await pg.evaluate(() => ({rows: [...document.querySelectorAll('#lgMenu [data-src]')].filter(b => !b.hidden).map(b => b.textContent)}));
  console.log('sources:', JSON.stringify(menu));
  await pg.click('#lgMenu [data-src="ai"]'); await pg.waitForTimeout(150);
  const afterSrc = await pg.evaluate(() => ({open: $('#filter').open, note: document.querySelector('.hidden-note').innerText}));
  ok('the sheet stays open while choosing; a source hidden', afterSrc.open && /AI guide/.test(afterSrc.note));
  await pg.click('#filter [data-all="src"]:not([data-show])'); await pg.waitForTimeout(150);
  ok('Sources: Hide all hides every card', await pg.evaluate(() => document.querySelectorAll('#listWrap article[data-key]').length === 0 && [...document.querySelectorAll('#lgMenu [data-src]')].every(b => b.getAttribute('aria-pressed') === 'false')));
  await pg.click('#filter [data-all="src"][data-show]'); await pg.waitForTimeout(150);
  ok('Sources: Show all brings them back, kinds left alone', await pg.evaluate(() => state.hiddenSrc.size === 0 && state.hiddenCat.has('relig')));
  // Show only
  const n0 = await pg.evaluate(() => document.querySelectorAll('#listWrap article[data-key]').length);
  await pg.evaluate(() => { const it = [...state.items.values()].find(x => !x.ai && catOf(x) !== 'relig'); it.thumb = 'x.jpg'; render(); });
  await pg.click('#filter [data-only="photo"]'); await pg.waitForTimeout(150);
  console.log('photo only:', await pg.evaluate(() => [document.querySelectorAll('#listWrap article[data-key]').length, (document.querySelector('.hidden-note')||{}).innerText, localStorage.getItem('wander.only')]));
  ok('Show only With a photo', await pg.evaluate(() => document.querySelectorAll('#listWrap article[data-key]').length === 1 && /With a photo only/.test(document.querySelector('.hidden-note').innerText) && /photo/.test(localStorage.getItem('wander.only'))));
  await pg.click('#filter [data-only="photo"]'); await pg.waitForTimeout(150);
  const shownNow = () => pg.evaluate(() => document.querySelectorAll('#listWrap article[data-key]').length), withAi = await shownNow(), fromAi = await pg.evaluate(() => state.nearby.filter(r => r.it.src === 'AI guide').length);
  await pg.click('#filter [data-all="ask"]:not([data-show])'); await pg.waitForTimeout(150);
  ok('From my AI guides, Hide all: only the guides\' own places go', fromAi > 0 && await shownNow() === withAi - fromAi);
  await pg.click('#filter [data-all="ask"][data-show]'); await pg.waitForTimeout(150);
  ok('and Show all brings them back', await shownNow() === withAi);
  ok('Filter no longer has Still standing (Then and now has it)', await pg.evaluate(() => !document.querySelector('#filter [data-only="standing"]')));
  await pg.evaluate(() => setHist({status: 'standing'})); await pg.waitForTimeout(150);
  ok('Then and now: Still here leaves out ruins and lost places', await pg.evaluate(([n0]) => { const t = [...document.querySelectorAll('#listWrap article[data-key] h3')].map(h => h.textContent); return t.length < n0 && !t.some(x => /Tintern|Garden of Allah/.test(x)); }, [n0]));
  await pg.evaluate(() => setHist({status: 'both'}));
  await pg.click('#fltDone'); await pg.waitForTimeout(150);
  ok('Done closes the sheet', await pg.evaluate(() => !$('#filter').open));
  await pg.click('#showAllSrc'); await pg.waitForTimeout(150);
  ok('Show all brings everything back', await pg.evaluate(() => !document.querySelector('.hidden-note') && state.hiddenCat.size === 0 && state.hiddenSrc.size === 0 && state.only.size === 0));

  // Nature mode: its own categories
  await pg.evaluate(([N]) => { state.mode = 'nature'; state.items.clear(); N.forEach(([, x], i) => state.items.set('n' + i, {key: 'n' + i, src: x.src, lat: 34.18172 + i * .0004, lon: -118.31143, facts: x.facts || [], tags: x.tags, versions: {en: {title: x.title, extract: '', url: '#'}}})); applyModeUI(); render(); }, [N]);
  console.log('nature chips:', (await chips()).join(' · '));
  await pg.screenshot({path: OUT + '/categories-nature.png', clip: await clip()});
  console.log('errors', errs); await b.close();
})();
