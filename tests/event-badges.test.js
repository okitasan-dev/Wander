// 3.91.0: badges for notable events (I was there, Decade hopper, and the secret On this day and Encore), a Seen tick on an event
// kept to that event, and ticks from before events had a theme and date filled in from the guides. Made-up events, no network.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  const srv = await require('./serve')(0), base = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'}); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(u => !u.href.startsWith(base), r => r.abort()); await pg.goto(base + '/index.html');
  const start = () => pg.evaluate(() => { Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, city: 'Example', cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
    state.items.set('Q11', {key: 'Q11', qid: 'Q11', lat: 34.003, lon: -118, facts: [], versions: {en: {title: 'Example Field Airport', extract: 'An airport.', url: ''}}, factsLoaded: true, chainChecked: CHAIN_V}); render();
    window.it = q => [...state.items.values()].find(i => (i.ai?.name || bestVersion(i).v.title).includes(q)); window.on = q => !!seenOf(it(q)); window.T = id => badgeState().list.find(x => x.b.id === id); });
  await start();
  ok('event dates read in the ways guides write them', await pg.evaluate(() => ['August 19, 1965', '19 August 1965', '1965-08-19', '1965年8月19日', 'the night of Aug. 19th, 1965', '19th of August 1965', 'August 1965', '1965', 'May 1971', ''].map(s => (eventMD(s) || []).join('/')).join()) === '8/19,8/19,8/19,8/19,8/19,8/19,,,,');
  ok('an older guide\'s event: the date from its text; a mill\'s isn\'t one', await pg.evaluate(() => [{kind: 'Site of a presidential visit', summary: 'On November 21, 1963, the day before, they landed.'}, {kind: 'Site of a mob', summary: 'It was 19 August 1965.'}, {kind: 'Mill', summary: 'Burned on May 1, 1901.'}, null].map(eventDate).join('|')) === 'November 21, 1963|19 August 1965||');
  await pg.evaluate(() => { const d = new Date(), M = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const other = new Date(d.getTime() + 40 * 864e5), E = (name, lat, happened, x = {}) => ({id: null, name, type: 'other', kind: 'Site of a concert', lat, lon: -118, summary: 'Made up.', happened, ...x});
    return Promise.resolve(importGuide(JSON.stringify({wander: 1, by: 'Claude', area: {name: 'Example', lat: 34, lon: -118}, places: [
      E('The Comets at Example Field Airport', 34.003, `${M[other.getMonth()]} ${other.getDate()}, 1965`), E('The Rockets at Example Field Airport', 34.003, `${M[d.getMonth()]} ${d.getDate()}, 1971`), E('Dock strike begins', 34.006, 'May 1934'),
      E('Old Mill', 34.007, '', {kind: 'Mill'})]}))).then(() => { $('#guide').open = false; render(); }); });
  const tick = q => pg.evaluate(async q => { seenToggle(it(q)); await new Promise(r => setTimeout(r, 60)); }, q);
  await tick('Comets');
  ok('a tick is that event\'s alone: not the other one there, nor the airport', await pg.evaluate(() => [on('Comets'), on('Rockets'), on('Example Field Airport') && it('Field Airport').qid === 'Q11' && !!seenOf(state.items.get('Q11'))].join()) === 'true,false,false', await pg.evaluate(() => [on('Comets'), on('Rockets'), !!seenOf(state.items.get('Q11'))]));
  ok('saved with its date', await pg.evaluate(() => /1965/.test(SEEN[0].ev) && SEEN[0].th.includes('events')));
  ok('one event: no surprises yet', await pg.evaluate(() => { const r = jGet('badges', {}); return !r.encore && !r.onthisday && T('events').v === 1; }));
  await tick('Rockets');
  ok('two events at one spot: Encore; on its date: On this day', await pg.evaluate(() => { const r = jGet('badges', {}); return r.encore?.t === 1 && r.onthisday?.t === 1; }), await pg.evaluate(() => jGet('badges', {})));
  await tick('Dock strike'); await tick('Old Mill');
  const s = await pg.evaluate(() => { const r = jGet('badges', {}); return [T('events').v, r.events?.t, T('decades').v, r.decades?.t]; });
  ok('three events in three decades: I was there and Decade hopper, bronze; the mill doesn\'t count', s.join() === '3,1,3,1', s);
  await pg.evaluate(() => { $('#settings').open = false; bToastQ.length = 0; const x = document.createElement('div'); x.style.cssText = 'position:fixed;inset:0;z-index:99999;background:var(--ground);display:flex;gap:26px;flex-wrap:wrap;padding:60px 20px;align-content:start';
    x.innerHTML = ['events', 'decades', 'onthisday', 'encore'].map(id => `<div style="width:150px;text-align:center;font:600 15px var(--sans)">${medalHTML(T(id))}<br>${T(id).b.name}</div>`).join(''); document.body.append(x); });
  await pg.waitForTimeout(300); await pg.screenshot({path: OUT + '/event-badges.png', clip: {x: 0, y: 0, width: 390, height: 400}});
  // ticks saved before events had a theme and a date
  await pg.evaluate(() => { localStorage['wander.seen'] = JSON.stringify(SEEN.map(({ev, ...e}) => ({...e, th: (e.th || []).filter(t => t !== 'events')}))); localStorage.removeItem('wander.badges'); });
  await pg.reload(); await pg.waitForTimeout(400); await start();
  const o = await pg.evaluate(() => [SEEN.filter(e => (e.th || []).includes('events') && e.ev).length, jGet('badges', {}).events?.t, !!document.querySelector('#bToast.show')]);
  ok('older ticks learn it from the guides on opening, quietly', o.join() === '3,1,false', o);
  await b.close(); srv.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
