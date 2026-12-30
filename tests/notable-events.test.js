// 3.89.0 Notable events: Everything looks for them on purpose; a Focus of their own; a dated event is a card of its own (not
// folded into its venue or another event there), with its date and why, the Notable events theme and chip; older guides' events
// are known from their kind.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  const srv = await require('./serve')(0), base = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'}); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(u => !u.href.startsWith(base), r => r.abort()); await pg.goto(base + '/index.html');
  await pg.evaluate(() => { Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, city: 'Example', cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
    const w = (q, t, x, lat) => state.items.set(q, {key: q, qid: q, lat, lon: -118, facts: [], versions: {en: {title: t, extract: x, url: ''}}, factsLoaded: true, chainChecked: CHAIN_V});
    w('Q11', 'Example Field Airport', 'Example Field Airport is an airport.', 34.003); w('Q12', 'Battle of Example Creek', 'The Battle of Example Creek was a battle in 1846.', 34.006); render(); openGuide(); });
  const pick = v => pg.evaluate(v => { const s = $('#gFocus'); s.value = v; s.dispatchEvent(new Event('change')); return $('#gPrompt').value; }, v), n = (p, x) => p.split(x).length - 1;
  const all = await pick(''), ev = await pick('events'), film = await pick('film');
  ok('Everything makes a separate search for events and asks for the date', /Make a separate search for these/.test(all) && n(all, '"happened"') === 1 && n(all, 'happened is the date') === 1 && n(all, 'Give each event its own entry') === 1 && !/FOCUS:/.test(all));
  ok('the Notable events focus, each rule and field once', /FOCUS: Notable events/.test(ev) && /theme "events"/.test(ev) && n(ev, '"happened"') === 1 && n(ev, 'happened is the date') === 1 && n(ev, 'Give each event its own entry') === 1 && !/Make a separate search/.test(ev), [n(ev, '"happened"'), n(ev, 'happened is the date')]);
  ok('another focus has no separate search', !/Make a separate search/.test(film));
  const more = await pg.evaluate(() => { store.set('guideFocus.history', 'events'); return [tourPrompt(false, 1609), tripPrompt(false, 80467)].map(applyFocus).map(p => p.split('"happened"').length - 1); });
  ok('walking tours and day trips take it too', more.join() === '1,1', more);
  const r = await pg.evaluate(async () => {
    const E = (name, lat, x = {}) => ({id: null, name, type: 'other', kind: 'Site of a concert', lat, lon: -118, summary: 'A made-up event.', ...x});
    const G = places => JSON.stringify({wander: 1, by: 'Claude', area: {name: 'Example', lat: 34, lon: -118}, places});
    await importGuide(G([E('The Comets at Example Field Airport', 34.003, {id: 'Q11', happened: 'August 19, 1965', why: 'Two thousand fans ran onto the runway.'}),
      E('The Rockets at Example Field Airport', 34.003, {happened: 'May 2, 1971'}), E('Battle of Example Creek', 34.006, {id: 'Q12', kind: 'Battle site', happened: '1846'}),
      E('Old Mill Road', 34.0095, {kind: 'Road'}), E('2016 Old Mill Road plane crash site', 34.0095, {kind: 'Site of an air crash'}),
      E('The mayor lands', 34.008, {kind: 'Site of a presidential visit'}), E('Old Mill', 34.009, {kind: 'Mill', summary: 'A mill.'})]));
    await importGuide(G([E('The Comets land at Example Airport', 34.0031, {happened: '19 August 1965', summary: 'Again.'})]));
    $('#guide').open = false; render();
    const card = q => [...document.querySelectorAll('#listWrap article')].find(a => a.querySelector('h3')?.innerText.includes(q));
    return {places: loadGuides()[0].places.map(p => p.name + '|' + p.happened), titles: [...document.querySelectorAll('#listWrap article h3')].map(h => h.innerText.trim()), comets: card('Comets')?.innerText, air: !!state.items.get('Q11').ai, battle: !!state.items.get('Q12').ai,
      themes: ['Comets', 'mayor', 'Old Mill'].map(q => themesOf([...state.items.values()].find(i => i.ai?.name.includes(q))).includes('events')), chip: [...document.querySelectorAll('.lens-row button')].map(x => x.innerText.replace(/\s+/g, ' ')).find(x => /Notable events/.test(x))};
  });
  ok('two events at one venue stay apart; the same one again merges', r.places.length === 7 && r.places.filter(x => /1965/.test(x)).length === 1, r.places);
  ok('an event given its venue\'s ID is its own card, the airport keeps its own', !r.air && r.titles.some(t => /Field Airport/.test(t) && !/at /.test(t)) && r.titles.filter(t => /Comets|Rockets/.test(t)).length === 2, r.titles);
  ok('an older guide\'s undated crash isn\'t folded into the road', r.titles.some(t => /plane crash/.test(t)) && r.titles.some(t => /Old Mill Road$/.test(t) && !/crash/.test(t)), r.titles);
  ok('a battle\'s own item takes its event', r.battle && r.titles.filter(t => /Battle/.test(t)).length === 1, r.titles);
  ok('the date and why on the card', /August 19, 1965|19 August 1965/.test(r.comets) && /ran onto the runway/.test(r.comets), r.comets);
  ok('theme from the date or an older guide\'s kind, not on a mill', r.themes.join() === 'true,true,false', r.themes);
  ok('theme chip counts them', /Notable events ?5/.test(r.chip || ''), r.chip);
  await pg.evaluate(() => { const a = [...document.querySelectorAll('#listWrap article')].find(a => a.innerText.includes('Comets')); scrollTo(0, a.getBoundingClientRect().top + scrollY - 140); }); await pg.waitForTimeout(700); await pg.screenshot({path: OUT + '/notable-events.png'});
  if(process.env.GUIDE){ const g = require('fs').readFileSync(process.env.GUIDE, 'utf8'); console.log(await pg.evaluate(async g => { const j = JSON.parse(g); state.items.clear(); localStorage.removeItem('wander.guides'); Object.assign(state, {pos: {lat: j.area.lat, lon: j.area.lon}, radius: 4828}); await importGuide(g); render(); return loadGuides()[0].places.length + ' of ' + j.places.length + ' places; events: ' + [...state.items.values()].filter(i => themesOf(i).includes('events')).map(i => i.ai.name).join('; '); }, g)); }
  await b.close(); srv.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
