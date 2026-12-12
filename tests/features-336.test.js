// Features from Dec 2026 (simulated services): Ask Claude on a card, hot-spring temperature filter and drive time, original names
// on the map, the featured card and its switch, grouped pins, softer arrivals, then and now, and the old-map layer menu entry.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const {FIX} = require('./paths'); const fs = require('fs');
const LAT = 35.0037, LON = 135.7788;
(async () => {
  const srv = await require('./serve.js')(8785);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); const opened = [];
  await ctx.exposeFunction('noteOpen', u => opened.push(u));
  // the Ask buttons are links (3.43.2): note where a tap would go, after the app has set the address, and stay on the page
  await pg.addInitScript(() => { window.open = (u) => { window.noteOpen('window.open:' + u); return null; };
    window.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[data-act="ask"], a[data-hist]'); if(a){ e.preventDefault(); window.noteOpen(a.href); } }); });
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(/tile\.openstreetmap|upload\.wikimedia/.test(h)) return r.fulfill({status: 200, contentType: 'image/jpeg', headers: {'access-control-allow-origin': '*'}, body: fs.readFileSync(FIX + '/sp2.jpg')});
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Gion', addresstype: 'quarter', address: {quarter: 'Gion', city: 'Kyoto', country_code: 'jp'}, extratags: {}});
    if(h === 'query.wikidata.org'){ const q = u.searchParams.get('query') || '';
      if(/wdt:P1705 \?n \} UNION/.test(q)) return J(r, {results: {bindings: [{item: {value: 'http://www.wikidata.org/entity/Q900'}, n: {value: 'Pa Kōrero', 'xml:lang': 'mi'}},
        {item: {value: 'http://www.wikidata.org/entity/Q901'}, n: {value: 'Same name', 'xml:lang': 'mi'}}, {item: {value: 'http://www.wikidata.org/entity/Q902'}, n: {value: 'Name in French', 'xml:lang': 'fr'}}]}});
      return J(r, {results: {bindings: []}}); }
    return r.abort(); });
  await pg.goto('http://localhost:8785/index.html'); await pg.evaluate(o => { localStorage.clear(); if(o.st) localStorage.setItem('wander.style', JSON.stringify(o.st)); if(o.dk) localStorage.setItem('wander.appearance', JSON.stringify('dark')); }, {st: process.env.WANDER_STYLE, dk: process.env.WANDER_DARK}); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };

  // 40 places packed into a small square (grouped pins), three with Wikidata IDs for names, one with a photo near you (featured)
  await pg.evaluate(([la, lo]) => {
    state.items.clear();
    for(let i = 0; i < 40; i++) state.items.set('Q' + (900 + i), {key: 'Q' + (900 + i), qid: 'Q' + (900 + i), lat: la + (i % 7) * .00025, lon: lo + Math.floor(i / 7) * .0003,
      versions: {en: {title: i === 1 ? 'Same name' : 'Temple ' + i, extract: 'A Buddhist temple founded long ago. It has a fine gate.', url: '#'}}, facts: ['Buddhist temple', 'Important Cultural Property'],
      thumb: i === 5 ? 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/T.jpg/250px-T.jpg' : undefined, factsLoaded: true, chainChecked: true});
    render(); return document.querySelectorAll('#listWrap .arrive').length; }, [LAT, LON]).then(n => { global.arriveNow = n; });
  await pg.waitForTimeout(900);
  // softer arrivals: new cards carry .arrive until their fade has played, then lose it
  const arrive = global.arriveNow, arriveLater = await pg.evaluate(() => document.querySelectorAll('#listWrap .arrive').length);
  ok('new cards fade in (marked .arrive), and the mark goes once the fade has played', arrive > 0 && arriveLater === 0);
  // grouped pins at the starting zoom
  const g = await pg.evaluate(() => ({groups: document.querySelectorAll('.pin-group').length, pins: document.querySelectorAll('.leaflet-marker-pane .pin').length, known: M.pins.size}));
  console.log('pins', JSON.stringify(g));
  ok('crowded pins are grouped into circles with a count', g.groups > 0 && g.pins < 40 && g.known === 40);
  await pg.evaluate(() => M.map.setZoom(18)); await pg.waitForTimeout(900);
  ok('zoomed right in, every pin is shown', await pg.evaluate(() => document.querySelectorAll('.leaflet-marker-pane .pin').length === 40));
  // the Map button on a card in a group opens that pin
  await pg.evaluate(() => M.map.setZoom(15)); await pg.waitForTimeout(700);
  await pg.evaluate(() => showOnMap(state.items.get('Q930'))); await pg.waitForTimeout(1500);
  ok('Map on a grouped card zooms to it and opens its pin', await pg.evaluate(() => !!document.querySelector('.leaflet-popup-content') && /Temple 30/.test(document.querySelector('.leaflet-popup-content').textContent)));

  // featured card and its switch
  const feat = await pg.evaluate(() => { const f = document.querySelector('#listWrap .feat'); return f && {title: f.querySelector('h3').textContent, img: f.querySelector('img').getAttribute('src')}; });
  console.log('featured', JSON.stringify(feat));
  ok('the featured card shows the place with a photo, at 960 px', feat && /Temple 5/.test(feat.title) && /\/960px-T\.jpg/.test(feat.img));
  await pg.evaluate(() => { $('#settings').open = true; $('#setMain').open = true; }); await pg.click('#optFeat'); await pg.waitForTimeout(300);
  ok('Settings → Show → Featured card off hides it, and is remembered', await pg.evaluate(() => !document.querySelector('#listWrap .feat') && localStorage.getItem('wander.featured') === 'false'));
  await pg.click('#optFeat'); await pg.evaluate(() => { $('#settings').open = false; }); await pg.waitForTimeout(300);

  // original names on the map (History)
  await pg.evaluate(() => loadOrigNames([...state.items.values()]).then(() => render())); await pg.waitForTimeout(600);
  const orig = await pg.evaluate(() => { M.map.setZoom(18); return new Promise(res => setTimeout(() => res([...document.querySelectorAll('.leaflet-tooltip.orig-label')].map(t => t.textContent)), 900)); });
  console.log('labels', orig);
  ok('a Māori name from Wikidata labels its pin', orig.includes('Pa Kōrero (Māori)'));
  ok('a name the place already goes by, or in a non-Indigenous language, is not a label', !orig.some(t => /Same name|French/.test(t)));
  await pg.evaluate(() => { const it = state.items.get('Q903');
    addGuide(normalizeGuide({wander: 1, area: {name: 'Gion', lat: state.pos.lat, lon: state.pos.lon, summary: 'An area.'}, places: [{id: 'Q903', name: 'Temple 3', lat: it.lat, lon: it.lon, summary: 'A temple.', indigenousName: 'Tāmaki Makaurau (Māori): Tāmaki desired by many'}]})); render(); });
  await pg.waitForTimeout(400);
  ok("an AI guide's original name labels its pin (name and people only)", await pg.evaluate(() => [...document.querySelectorAll('.leaflet-tooltip.orig-label')].some(t => t.textContent === 'Tāmaki Makaurau (Māori)')));
  await pg.evaluate(() => { $('#optOrig').checked = false; $('#optOrig').dispatchEvent(new Event('change')); }); await pg.waitForTimeout(300);
  ok('Settings → Original names on the map off removes the labels', await pg.evaluate(() => document.querySelectorAll('.leaflet-tooltip.orig-label').length === 0));

  // Ask Claude
  const askBtns = await pg.evaluate(() => [...document.querySelectorAll('article[data-key="Q905"] [data-act="ask"]')].map(b => ({ai: b.dataset.ai, label: b.getAttribute('aria-label'), text: b.textContent.trim(), icon: !!b.querySelector('svg'),
    link: b.tagName === 'A' && b.target === '_blank' && /noopener/.test(b.rel), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height)})));
  console.log(JSON.stringify(askBtns));
  ok('two round icon buttons, ChatGPT first, then Claude, side by side (no words, named for screen readers)', askBtns.length === 2 && askBtns[0].ai === 'gpt' && askBtns[1].ai === 'claude'
    && askBtns.every(b => b.icon && !b.text) && /Ask ChatGPT/.test(askBtns[0].label) && /Ask Claude/.test(askBtns[1].label));
  ok('…real links opening a new tab (not window.open, which left a blank window behind on iPhone), still round icons', askBtns.every(b => b.link && b.w >= 30 && b.w <= 40 && b.h >= 28 && b.h <= 40));
  await pg.evaluate(() => document.querySelector('article[data-key="Q905"] [data-act="ask"][data-ai="claude"]').click()); await pg.waitForTimeout(200);
  const q = opened.length ? decodeURIComponent(opened[0].split('?q=')[1] || '') : '';
  console.log(q.slice(0, 300));
  ok('Claude\'s opens claude.ai with a prompt about that place', /^https:\/\/claude\.ai\/new\?q=/.test(opened[0] || '') && /Temple 5/.test(q) && /35\.00/.test(q) && /Buddhist temple/.test(q) && /folklore/.test(q) && /Nearby: /.test(q));
  await pg.evaluate(() => document.querySelector('article[data-key="Q905"] [data-act="ask"][data-ai="gpt"]').click()); await pg.waitForTimeout(200);
  const gq = opened[1] ? decodeURIComponent(opened[1].split('?q=')[1] || '') : '';
  console.log('link lengths', opened[0].length, opened[1].length);
  const question = t => t.slice(t.indexOf('Temple 5'), t.indexOf('only Wikipedia'));
  ok('ChatGPT opens with the same subject, coordinates, facts, nearby pins and research question as Claude',
    opened[1]?.startsWith('https://chatgpt.com/?q=') && question(gq) === question(q) && /museum exhibition/.test(gq));
  ok('…each asked for a museum exhibit in what it can show (ChatGPT: carousel, interactive map, clickable timeline, follow-up questions; Claude: plain text, no artifact), nearby places with positions for the map, nothing invented',
    /carousel/.test(gq) && /interactive map/.test(gq) && /clickable timeline/.test(gq) && /follow-up questions I can tap/.test(gq) && /plain text, without building an artifact/.test(q) && !/carousel|museum exhibit/.test(q)
    && /Nearby: [^\n]*\(35\.\d{4}, 135\.\d{4}\)/.test(q) && [q, gq].every(t => /never invent images, media or details/.test(t) && /reconstruction/.test(t)));
  ok('…links short enough to open (under 6,000 characters), and window.open never used', opened[0].length < 6000 && opened[1].length < 6000 && !opened.some(u => /^window\.open/.test(u)));
  // 3.44.0: what ChatGPT is asked to show depends on the place; hot springs and fishing look for soakers' and anglers' own pages
  const kinds = await pg.evaluate(() => { const was = state.mode, langs = state.langs; state.langs = ['en', 'ja'];
    const it = state.items.get('Q905'), sp = {key: 'far:x', topic: 'spring', name: 'Test onsen', lat: 35.1, lon: 135.8, facts: []}, fi = {key: 'far:y', topic: 'fish', name: 'Test river', lat: 35.1, lon: 135.8, facts: []};
    const o = {}; for(const [k, x, m] of [['nature', it, 'nature'], ['spring', sp, 'nature'], ['fish', fi, 'nature']]){ state.mode = m; o[k] = {gpt: askPrompt(x, 'gpt'), quick: askPrompt(x, 'gpt', 'quick'), deep: askPrompt(x, 'gpt', 'investigate'), claude: askPrompt(x, 'claude')}; }
    state.mode = was; state.langs = langs; return o; });
  ok('Nature: ChatGPT asked for species look-alikes side by side, how the ground formed, a month-by-month chart', /look-alikes side by side/.test(kinds.nature.gpt) && /cross-section/.test(kinds.nature.gpt) && /month-by-month/.test(kinds.nature.gpt) && !/archival photographs, postcards/.test(kinds.nature.gpt));
  ok('Hot springs: a trip-planning page (map from parking to the pools, pool temperatures, dated trip reports), soakers\' own pages in Japanese too, their photos and hand-drawn maps only if it can see them, a pasted map screenshot welcome',
    /trip-planning page/.test(kinds.spring.gpt) && /parking and the trailhead to the pools/.test(kinds.spring.gpt) && /temperatures/.test(kinds.spring.gpt) && /soakers' own pages too: old personal sites/.test(kinds.spring.gpt) && /in Japanese as well/.test(kinds.spring.gpt)
    && /If you can see the images on those pages/.test(kinds.spring.gpt) && /hand-drawn/.test(kinds.spring.gpt) && /If I paste a screenshot of a map/.test(kinds.spring.gpt));
  ok('every kind looks for local enthusiasts\' own pages, not only in Japan (History: historians\', Nature: naturalists\' and birders\')', /local historians' and enthusiasts' own pages too: old personal sites/.test(gq) && /local naturalists' and birders' own pages too/.test(kinds.nature.gpt)
    && /local historians' and enthusiasts' own sites, blogs and forums/.test(q));
  ok('Fishing: fish to tell apart, access points and ramps, stocking chart, flow gauge, rules page, anglers\' own pages', /how to tell them apart/.test(kinds.fish.gpt) && /boat ramps/.test(kinds.fish.gpt) && /stocking/.test(kinds.fish.gpt) && /flow gauge/.test(kinds.fish.gpt) && /anglers' own pages too/.test(kinds.fish.gpt));
  ok('…Claude stays plain text for all three, linking anglers\' and soakers\' own sites; every link short enough', ['nature', 'spring', 'fish'].every(k => /plain text, without building an artifact/.test(kinds[k].claude) && !/carousel|interactive map/.test(kinds[k].claude))
    && /anglers' own sites, forums and blogs in Japanese/.test(kinds.fish.claude) && Object.values(kinds).every(v => encodeURIComponent(v.gpt).length < 5900));
  ok('depth adapts to nature and keeps safety and access for trips', /scientific papers/.test(kinds.nature.deep) &&
    [kinds.spring, kinds.fish].every(k => /verify current access/.test(k.quick) && /dated field reports/.test(k.deep)));
  const card = 'article[data-key="Q905"] ';
  await pg.click(card + '[data-act="askdepth"]');
  ok('chooser marks Explore as default with a tick', await pg.$('.depth-pop [data-depth="explore"][aria-current] .tick svg') && !await pg.$('.depth-pop [data-depth="quick"] .tick svg'));
  ok('…no title, no Cancel, opens beside the arrow; What was here before? last, after a divider', await pg.evaluate(() => { const p = document.querySelector('.depth-pop'), a = document.querySelector('article[data-key="Q905"] [data-act="askdepth"]').getBoundingClientRect(), r = p.getBoundingClientRect();
    return !p.querySelector('strong') && ![...p.querySelectorAll('button')].some(b => /Cancel/.test(b.textContent)) && !/depth for this question/i.test(p.textContent)
      && p.lastElementChild.classList.contains('hist-open') && p.lastElementChild.previousElementSibling.matches('hr.depth-sep') && (Math.abs(r.top - a.bottom) < 20 || Math.abs(a.top - r.bottom) < 20); }));
  ok('…no row highlighted when it opens (the menu itself has the focus)', await pg.evaluate(() => document.activeElement === document.querySelector('.depth-pop') && !document.querySelector('.depth-pop a:focus')));
  await pg.waitForTimeout(300);
  await pg.screenshot({path: `tests/out/depth-menu${process.env.WANDER_STYLE ? '-' + process.env.WANDER_STYLE : ''}${process.env.WANDER_DARK ? '-dark' : ''}.png`, clip: await pg.evaluate(() => { const r = document.querySelector('.depth-pop').getBoundingClientRect(); return {x: 0, y: Math.max(0, r.top - 70), width: innerWidth, height: r.height + 100}; })});
  await pg.mouse.click(20, 20);
  ok('…a tap outside closes it', !await pg.$('.depth-pop') && !await pg.$('.depth-bg'));
  await pg.click(card + '[data-act="askdepth"]');
  await pg.keyboard.press('Escape');
  ok('…and Escape, back on the arrow', !await pg.$('.depth-pop') && await pg.evaluate(() => document.activeElement.dataset.act === 'askdepth'));
  // keyboard (Codex's review of #6)
  const focusedDepth = () => pg.evaluate(() => document.activeElement.dataset.depth || document.activeElement.className);
  await pg.click(card + '[data-act="askdepth"]');
  const keys = [];
  for(const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home']){ await pg.keyboard.press(k); keys.push(await focusedDepth()); }
  ok('↓ ↑ Home End move through the three choices and What was here before?, round the ends', keys.join() === 'quick,explore,investigate,hist-open,quick,hist-open,hist-open,quick');
  const y0 = await pg.evaluate(() => scrollY);
  await pg.keyboard.press('Tab');
  ok('Tab leaves the menu: menu and backdrop gone, focus on the arrow, the page where it was', !await pg.$('.depth-pop') && !await pg.$('.depth-bg')
    && await pg.evaluate(() => document.activeElement.dataset.act === 'askdepth') && Math.abs(await pg.evaluate(() => scrollY) - y0) < 5);
  await pg.click(card + '[data-act="askdepth"]');
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Shift+Tab');
  ok('…Shift+Tab too', !await pg.$('.depth-pop') && await pg.evaluate(() => document.activeElement.dataset.act === 'askdepth') && Math.abs(await pg.evaluate(() => scrollY) - y0) < 5);
  await pg.click(card + '[data-act="askdepth"]');
  await pg.evaluate(() => scrollBy(0, 120)); await pg.waitForTimeout(100);
  ok('a scroll of the page closes it', !await pg.$('.depth-pop') && !await pg.$('.depth-bg'));
  ok('the Filter button still opens a dialog (sheet), only the depth arrow a menu', await pg.getAttribute('.lg-filtbtn', 'aria-haspopup') === 'dialog' && await pg.getAttribute(card + '[data-act="askdepth"]', 'aria-haspopup') === 'menu');
  await pg.evaluate(() => { $('#gptDepth').value = 'quick'; $('#gptDepth').dispatchEvent(new Event('change')); });
  await pg.click(card + '[data-act="askdepth"]');
  await pg.click('.depth-pop [data-depth="investigate"]');
  await pg.click(card + '[data-ai="gpt"]');
  await pg.click(card + '[data-ai="claude"]');
  await pg.waitForTimeout(150);
  const [deep, brief, unchanged] = opened.slice(2).map(url => new URL(url).searchParams.get('q'));
  ok('one-time investigation retains exhibition and removes word cap', /local-language archives/.test(deep) &&
    /museum exhibition/.test(deep) && !/300–400/.test(deep) && !await pg.$('.depth-pop'));
  ok('next tap uses saved Quick look and Claude stays unchanged', /100–150/.test(brief) &&
    /interactive map/.test(brief) && !/300–400|museum exhibition/.test(brief) && unchanged === q);
  await pg.evaluate(() => { $('#gptDepth').value = 'explore'; $('#gptDepth').dispatchEvent(new Event('change')); });
  const variants = await pg.evaluate(async ()=>{
    const it = state.items.get('Q905'), {remote,manual,watchId} = state;
    const sample = ai => askPrompt({...it,ai},'gpt');
    state.remote = true;
    const temple = sample({type:'relig'});
    state.remote = state.manual = false; state.watchId = 0;
    const lost = sample({type:'bldg',lost:true,themes:['film']});
    Object.assign(state,{remote,manual,watchId});
    const facts = it.facts;
    it.facts = ['京都'.repeat(450)];
    const full = askPrompt(it,'gpt');
    const link = document.querySelector('article[data-key="Q905"] [data-act="ask"][data-ai="gpt"]');
    const blocked = !link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
    it.facts = facts;
    const box = document.querySelector('dialog[open]');
    if(!box) return {};
    const field = box.querySelector('textarea'), copy = box.querySelector('button');
    let copied;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{copied=t;}}});
    copy.click(); await Promise.resolve();
    navigator.clipboard.writeText = async ()=>{ throw Error('denied'); };
    copy.click(); await Promise.resolve();
    delete navigator.clipboard;
    const selected = field.selectionStart === 0 && field.selectionEnd === full.length;
    box.close();
    return {temple,lost,blocked,selected,exact:copied===full && field.value===full && link.href==='https://chatgpt.com/'};
  });
  ok('remote temple opens with story, facts and timeline, omits activities and ends with three suggestions',
    /remotely.*Temple 5/.test(variants.temple) && /Founding traditions/.test(variants.temple) &&
    /flowing story.*At a glance.*clickable timeline/.test(variants.temple) && /No quizzes/.test(variants.temple) && /three distinct illustrated/.test(variants.temple));
  ok('GPS context avoids assuming arrival and combines film and lost themes',
    /out exploring.*reached the site/.test(variants.lost) && /film stills/.test(variants.lost) && /original footprint/.test(variants.lost));
  ok('long encoded prompts stay complete, copy and allow manual selection on denial', variants.blocked && variants.exact && variants.selected);

  // ---- Phase 3: What was here before? under the depth choices ----
  const SUF = `${process.env.WANDER_STYLE ? '-' + process.env.WANDER_STYLE : ''}${process.env.WANDER_DARK ? '-dark' : ''}`;
  await pg.evaluate(() => document.querySelector('article[data-key="Q905"]').scrollIntoView({block: 'center'})); await pg.waitForTimeout(200);
  const n0 = opened.length;
  await pg.click(card + '[data-act="askdepth"]'); await pg.click('.depth-pop .hist-open'); await pg.waitForTimeout(250);
  const hm = await pg.evaluate(() => { const p = document.querySelector('.depth-pop'), r = p.getBoundingClientRect(), a = document.querySelector('article[data-key="Q905"] [data-act="askdepth"]').getBoundingClientRect();
    return {rows: [...p.querySelectorAll('[role=menuitem]')].map(x => x.dataset.hist || x.className), head: (p.querySelector('.depth-h') || {}).textContent, depths: p.querySelectorAll('[data-depth]').length,
      inView: r.top >= 0 && r.bottom <= innerHeight, beside: Math.abs(r.top - a.bottom) < 20 || Math.abs(a.top - r.bottom) < 20, focus: document.activeElement === p,
      links: [...p.querySelectorAll('a[data-hist]')].map(x => ({k: x.dataset.hist, t: x.target, len: x.href.length, q: decodeURIComponent(x.href.split('?q=')[1] || '')}))}; });
  ok('What was here before? swaps the menu for Back and its three choices (no depths), still beside the arrow, nothing asked yet', hm.rows.join() === 'hist-back,land,biz,decades' && hm.head === 'What was here before?' && hm.depths === 0 && hm.inView && hm.beside && hm.focus && opened.length === n0);
  ok('…each a ChatGPT link with this place’s name and position, the reader’s language, and only its own section', hm.links.every(x => x.t === '_blank' && x.len < 6000 && /^What was here before\? Investigate Temple 5 at 35\.00\d+, 135\.\d+/.test(x.q) && /Write in English/.test(x.q) && /Skip quizzes/.test(x.q) && !/"wander"/.test(x.q))
    && /Buildings & Land: Work backward/.test(hm.links[0].q) && /Businesses & Occupants: Build a chronological table/.test(hm.links[1].q) && /Through the Decades: Walk the same short stretch/.test(hm.links[2].q)
    && hm.links.every(x => (x.q.match(/^(Buildings & Land|Businesses & Occupants|Through the Decades):/gm) || []).length === 1));
  await pg.waitForTimeout(200);
  await pg.screenshot({path: `tests/out/depth-menu-before${SUF}.png`, clip: await pg.evaluate(() => { const r = document.querySelector('.depth-pop').getBoundingClientRect(); return {x: 0, y: Math.max(0, r.top - 70), width: innerWidth, height: r.height + 100}; })});
  await pg.click('.depth-pop .hist-back'); await pg.waitForTimeout(100);
  ok('Back returns to the depth choices (Explore still ticked) without asking anything', await pg.evaluate(() => [...document.querySelectorAll('.depth-pop [role=menuitem]')].map(x => x.dataset.depth || x.className).join() === 'quick,explore,investigate,hist-open'
    && !!document.querySelector('.depth-pop [data-depth="explore"][aria-current] .tick svg')) && opened.length === n0);
  await pg.click('.depth-pop .hist-open'); await pg.click('.depth-pop a[data-hist="decades"]'); await pg.waitForTimeout(150);
  const dq = decodeURIComponent((opened[n0] || '').split('?q=')[1] || '');
  ok('…a tap on Through the Decades opens ChatGPT with that question and closes the menu', /^https:\/\/chatgpt\.com\/\?q=/.test(opened[n0] || '') && /Through the Decades:/.test(dq) && !await pg.$('.depth-pop'));
  await pg.click(card + '[data-ai="gpt"]'); await pg.waitForTimeout(100);
  ok('…the saved depth is untouched: the next ChatGPT tap is the usual Explore question', await pg.evaluate(() => store.get('gptDepth', 'explore')) === 'explore' && /300–400/.test(decodeURIComponent((opened[n0 + 1] || '').split('?q=')[1] || '')) && !/What was here before/.test(opened[n0 + 1] || ''));
  // keyboard: Enter on What was here before? lands on its first choice; Enter on Back returns to it; Escape closes, back on the arrow
  await pg.click(card + '[data-act="askdepth"]'); await pg.keyboard.press('End'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(100);
  const k1 = await pg.evaluate(() => document.activeElement.dataset.hist);
  const k2 = []; for(const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'Home']){ await pg.keyboard.press(k); k2.push(await pg.evaluate(() => document.activeElement.dataset.hist || document.activeElement.className)); }
  await pg.keyboard.press('Enter'); await pg.waitForTimeout(100);
  const k3 = await pg.evaluate(() => document.activeElement.className);
  await pg.keyboard.press('Escape');
  ok('…by keyboard: Enter opens it on its first choice, ↓ and Home move round, Enter on Back returns to What was here before?, Escape closes on the arrow', k1 === 'land' && k2.join() === 'biz,decades,hist-back,hist-back' && k3 === 'hist-open'
    && !await pg.$('.depth-pop') && await pg.evaluate(() => document.activeElement.dataset.act === 'askdepth'));
  ok('far card omits unrelated search area and landmarks', await pg.evaluate(() => {
    const t = histTargetCard({key:'far:trip:example',name:'Day trip',lat:34.7,lon:135.5});
    return !t.area && !t.near.length && !t.langs.length;
  }));
  await pg.setViewportSize({width:640,height:290}); await pg.waitForTimeout(300);
  await pg.evaluate(() => document.querySelector('article[data-key="Q905"] [data-act="askdepth"]').click());
  await pg.waitForTimeout(250);
  const startY = await pg.evaluate(() => scrollY);
  for(const key of ['End','Enter','End','Home','Enter']){
    await pg.keyboard.press(key);
    ok('short menu keeps focused row visible after ' + key, await pg.evaluate(y => {
      const menu = document.querySelector('.depth-pop'), row = document.activeElement;
      if(!menu || !row.matches('[role=menuitem]')) return false;
      const m = menu.getBoundingClientRect(), r = row.getBoundingClientRect();
      return r.top >= m.top-1 && r.bottom <= m.bottom+1 && scrollY === y;
    }, startY));
  }
  await pg.keyboard.press('Escape');
  // near the bottom of the screen: the taller choices still all fit
  await pg.setViewportSize({width: 390, height: 520}); await pg.waitForTimeout(150);   // a short screen, so the arrow can sit near its bottom
  await pg.evaluate(() => { const a = document.querySelector('article[data-key="Q905"] [data-act="askdepth"]'); scrollBy(0, a.getBoundingClientRect().bottom - innerHeight + 12); }); await pg.waitForTimeout(150);
  await pg.click(card + '[data-act="askdepth"]'); await pg.click('.depth-pop .hist-open'); await pg.waitForTimeout(150);
  ok('…on a short screen, every choice stays on screen', await pg.evaluate(() => { const p = document.querySelector('.depth-pop'), r = p.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight
    && [...p.querySelectorAll('[role=menuitem]')].every(x => { const q = x.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight; }); }));
  await pg.mouse.click(20, 20);
  ok('…a tap outside closes it', !await pg.$('.depth-pop'));
  await pg.setViewportSize({width: 390, height: 844}); await pg.waitForTimeout(150);
  // a very long non-Latin address: the whole question to copy instead, with the copy and manual selection fallbacks
  const longH = await pg.evaluate(async () => {
    const it = state.items.get('Q905'), was = it.ai; it.ai = Object.assign({}, was || {}, {address: '京都府京都市東山区祇園町北側'.repeat(60)});
    document.querySelector('article[data-key="Q905"] [data-act="askdepth"]').click(); document.querySelector('.depth-pop .hist-open').click();
    const a = document.querySelector('.depth-pop a[data-hist="biz"]'), full = histPrompt(histTargetCard(it), 'biz'), href = a.href;
    const blocked = !a.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
    const box = document.querySelector('dialog[open]'); it.ai = was; if(!box) return {href, blocked};
    const field = box.querySelector('textarea'), copy = box.querySelector('button'); let copied;
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async t => { copied = t; }}});
    copy.click(); await Promise.resolve();
    navigator.clipboard.writeText = async () => { throw Error('denied'); };
    copy.click(); await Promise.resolve(); delete navigator.clipboard;
    const out = {href, blocked, exact: copied === full && field.value === full && /祇園町北側/.test(full), selected: field.selectionStart === 0 && field.selectionEnd === full.length, menu: !!document.querySelector('.depth-pop')};
    box.close(); return out; });
  ok('a long Japanese address makes the link too long: the tap shows the whole question to copy (copied exactly; selected when copying is refused), the menu closed', longH.href === 'https://chatgpt.com/' && longH.blocked && longH.exact && longH.selected && !longH.menu);
  // iPad (the list in a panel down the left): the menu and What was here before? work there, and scrolling the panel closes it
  await pg.setViewportSize({width: 1180, height: 820}); await pg.waitForTimeout(600);
  const wide = await pg.evaluate(() => document.documentElement.classList.contains('wide'));
  await pg.evaluate(() => { const a = document.querySelector('article[data-key="Q905"] [data-act="askdepth"]'); a.scrollIntoView({block: 'center'}); }); await pg.waitForTimeout(250);
  await pg.click(card + '[data-act="askdepth"]'); await pg.click('.depth-pop .hist-open'); await pg.waitForTimeout(150);
  const ip = await pg.evaluate(() => { const r = document.querySelector('.depth-pop').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && document.querySelectorAll('.depth-pop a[data-hist]').length === 3; });
  await pg.evaluate(() => { pageScroller().scrollBy(0, 150); }); await pg.waitForTimeout(150);
  ok('iPad: from a card in the side panel, What was here before? opens on screen, and scrolling the panel closes it', wide && ip && !await pg.$('.depth-pop'));
  await pg.setViewportSize({width: 390, height: 844}); await pg.waitForTimeout(300);
  await pg.evaluate(() => document.querySelector('article[data-key="Q905"]').scrollIntoView({block: 'center'})); await pg.waitForTimeout(300);
  await pg.screenshot({path: require('./paths').OUT + '/ask-ai.png', clip: await pg.evaluate(() => { const r = document.querySelector('article[data-key="Q905"] .actions').getBoundingClientRect(); return {x: 0, y: r.top + scrollY - 10, width: 390, height: r.height + 20}; }), fullPage: true});

  // then and now: a 1920 Commons photo and a 2015 one naming the place, 30 m away
  await pg.evaluate(() => { const it = state.items.get('Q905');
    state.photos = {lat: state.pos.lat, lon: state.pos.lon, list: [{title: 'Temple 5 gate in 1920', thumb: 'https://upload.wikimedia.org/x/250px-old.jpg', url: 'https://commons.wikimedia.org/wiki/File:old.jpg', year: 1920, lat: it.lat + .0002, lon: it.lon},
      {title: 'Temple 5 gate today', thumb: 'https://upload.wikimedia.org/x/250px-new.jpg', url: 'https://commons.wikimedia.org/wiki/File:new.jpg', year: 2015, lat: it.lat, lon: it.lon + .0002}]};
    render(); });
  ok('a card with a then-and-now pair says so when closed', await pg.evaluate(() => /Then & now/.test(document.querySelector('article[data-key="Q905"] .meta').textContent)));
  await pg.evaluate(() => document.querySelector('article[data-key="Q905"] [data-act="more"]').click()); await pg.waitForTimeout(400);
  const tn = await pg.evaluate(() => { const t = document.querySelector('article[data-key="Q905"] .tn'); if(!t) return null; const r = t.querySelector('input'); r.value = 20; r.dispatchEvent(new Event('input', {bubbles: true}));
    return {imgs: [...t.querySelectorAll('img')].map(i => i.getAttribute('src')), years: [...t.querySelectorAll('.tn-y')].map(y => y.textContent), cut: t.style.getPropertyValue('--cut')}; });
  console.log(JSON.stringify(tn));
  ok('opened, it shows the 1920 photo over the 2015 one, both at 960 px', tn && tn.imgs.some(s => /960px-old/.test(s)) && tn.imgs.some(s => /960px-new/.test(s)) && tn.years.join() === '1920,2015');
  ok('the slider moves the cut', tn && tn.cut === '20%');
  await pg.evaluate(() => render()); await pg.waitForTimeout(200);
  ok('…and keeps it through a redraw', await pg.evaluate(() => document.querySelector('article[data-key="Q905"] .tn').style.getPropertyValue('--cut') === '20%'));

  // hot springs (Nature): temperature filter and drive time
  await pg.evaluate(() => { setMode('nature'); }); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000}); await pg.waitForTimeout(1500);
  await pg.evaluate(([la, lo]) => { state.far.clear();
    [['Soak', 102, 9000], ['Scald', 160, 20000], ['Tepid', 80, 30000], ['Unknown', null, 40000]].forEach(([n, t, d], i) =>
      state.far.set('far:t' + i, {key: 'far:t' + i, topic: 'spring', name: n, lat: la + d / 111320, lon: lo, src: 'NOAA thermal springs list', tempF: t, developed: false, facts: []}));
    // a hot-springs AI guide's spring, with its temperature in words
    addGuide(normalizeGuide({wander: 1, mode: 'nature', topic: 'springs', area: {name: 'Hills', lat: la, lon: lo, summary: 'Springs.'},
      places: [{name: 'AI warm', lat: la + 12000 / 111320, lon: lo, temperature: '38 °C', developed: false, summary: 'A warm pool.'}]}));
    state.farAt = {lat: la, lon: lo, r: state.farRadius}; render(); }, [LAT, LON]);
  const names = () => pg.evaluate(() => [...document.querySelectorAll('#listWrap article.card.far h3')].map(h => h.textContent.trim()));
  ok('All temperatures shows all five', (await names()).length === 5);
  await pg.click('[data-springt="soak"]'); await pg.waitForTimeout(200);
  ok('Soakable 95–108°F: the 102°F spring and the AI guide\'s 38 °C one', (await names()).join() === 'Soak,AI warm');
  await pg.click('[data-springt="hot"]'); await pg.waitForTimeout(200);
  ok('Too hot: the 160°F one', (await names()).join() === 'Scald');
  await pg.click('[data-springt="warm"]'); await pg.waitForTimeout(200);
  ok('Warm: the 80°F one; unknown temperatures only under All', (await names()).join() === 'Tepid' && await pg.evaluate(() => localStorage.getItem('wander.springTemp') === '"warm"'));
  await pg.click('[data-springt="all"]'); await pg.waitForTimeout(200);
  const meta = await pg.evaluate(() => [...document.querySelectorAll('#listWrap article.card.far .meta')].map(m => m.textContent));
  console.log(meta.slice(0, 3));
  ok('spring cards give a rough drive time', /about \d+ min drive/.test(meta[0]) && /drive/.test(meta[4]));

  // old map in the layer menu
  ok('the map styles include Old map', await pg.evaluate(() => !!document.querySelector('#layerMenu [data-layer="old"]')));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
