// Go box suggestions (3.38.0): your own places first, then Photon's matches (simulated, in Photon's documented GeoJSON format),
// highlighted as you type, nearest to you asked for; a tap or ↓ + Enter goes there and records it in Places; links,
// coordinates and one letter get none; requests wait for a pause in typing.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const F = (name, lon, lat, p = {}) => ({type: 'Feature', geometry: {type: 'Point', coordinates: [lon, lat]}, properties: {name, osm_key: 'tourism', osm_value: 'attraction', ...p}});
(async () => {
  const srv = await require('./serve.js')(8803);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const asked = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs|fonts\.|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'photon.komoot.io'){ asked.push(Object.fromEntries(u.searchParams)); const q = u.searchParams.get('q').toLowerCase();
      return J(r, {type: 'FeatureCollection', features: /^gri/.test(q) ? [
        F('Griffith Observatory', -118.3004, 34.1184, {street: 'West Observatory Road', housenumber: '2800', city: 'Los Angeles', state: 'California', country: 'United States'}),
        F('Griffith Park', -118.2942, 34.1365, {osm_key: 'leisure', osm_value: 'park', city: 'Los Angeles', state: 'California', country: 'United States'}),
        F('Griffith Park', -118.2942, 34.1365, {osm_key: 'leisure', osm_value: 'park', city: 'Los Angeles', state: 'California', country: 'United States'})] : /^gio/.test(q) ? [
        F('Gion', 135.7751, 35.0037, {osm_key: 'place', osm_value: 'quarter', city: 'Kyoto', country: 'Japan'})] : []}); }
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Somewhere', addresstype: 'city', address: {city: 'Los Angeles', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.goto('http://localhost:8803/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  const list = () => pg.evaluate(() => { const b = $('#goSug'); return {shown: !!b && !b.hidden, rows: b ? [...b.querySelectorAll('.sug')].map(x => (x.classList.contains('mine') ? '★ ' : '') + x.querySelector('.sug-n').textContent + ' | ' + ((x.querySelector('small') || {}).textContent || '')) : [], bold: b ? [...b.querySelectorAll('.sug-n b')].map(x => x.textContent) : []}; });

  await pg.click('#placeInput'); await pg.keyboard.type('Griffith', {delay: 40}); await pg.waitForTimeout(700);
  let l = await list(); console.log(JSON.stringify(l), asked.length, 'requests');
  ok('typing "Griffith" lists Photon\'s matches with their town, state and country', l.shown && l.rows[0] === 'Griffith Observatory | 2800 West Observatory Road, Los Angeles, California, United States' && l.rows[1] === 'Griffith Park | Los Angeles, California, United States');
  ok('…the same place twice shown once', l.rows.length === 2);
  ok('…what you typed in bold', l.bold[0] === 'Griffith');
  ok('…asked after a pause, not once a letter (8 letters, at most 2 requests)', asked.length >= 1 && asked.length <= 2 && asked[asked.length - 1].q === 'Griffith' && asked[asked.length - 1].limit === '7');
  await pg.screenshot({path: require('./paths').OUT + '/go-suggest.png'});
  await pg.click('#goSug [data-sug="0"]'); await pg.waitForTimeout(1500);
  const went = await pg.evaluate(() => ({pos: state.pos, manual: state.manual, field: $('#placeInput').value, hidden: $('#goSug').hidden}));
  ok('tapping one goes there (the field empties, the list closes)', Math.abs(went.pos.lat - 34.1184) < 1e-4 && Math.abs(went.pos.lon + 118.3004) < 1e-4 && went.manual && !went.field && went.hidden);
  await pg.waitForTimeout(1500);
  ok('…and Places records it as Searched', await pg.evaluate(() => libLoad().some(e => e.kinds.includes('searched') && Math.abs(e.lat - 34.1184) < 1e-3)));

  // with a position: asked near you; your own places come first
  asked.length = 0;
  await pg.click('#placeInput'); await pg.keyboard.type('gio', {delay: 40}); await pg.waitForTimeout(700);
  l = await list(); console.log(JSON.stringify(l));
  await pg.screenshot({path: require('./paths').OUT + '/go-suggest-row.png'});
  ok('your own places come first (the sample "Gion, Kyoto"), then Photon\'s', /^★ Gion, Kyoto \| Sample/.test(l.rows[0]) && /^Gion \| Kyoto, Japan$/.test(l.rows[1]));
  ok('…Photon asked for what is nearest to where you are', asked.length && Math.abs(+asked[0].lat - 34.1184) < .001 && Math.abs(+asked[0].lon + 118.3004) < .001);
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowDown');
  ok('↓ moves through the list', await pg.evaluate(() => $('#placeInput').getAttribute('aria-activedescendant') === 'sug1' && document.querySelector('#goSug .sug.on').dataset.sug === '1'));
  await pg.keyboard.press('Enter'); await pg.waitForTimeout(1500);
  ok('Enter goes to the picked one (Gion, Kyoto)', await pg.evaluate(() => Math.abs(state.pos.lat - 35.0037) < 1e-3 && Math.abs(state.pos.lon - 135.7751) < 1e-3));

  // nothing asked for coordinates, links or one letter; Escape closes
  asked.length = 0;
  for(const t of ['34.1, -118.3', 'https://maps.google.com/?q=34.1,-118.3', 'g']){
    await pg.click('#placeInput'); await pg.fill('#placeInput', ''); await pg.keyboard.type(t, {delay: 10}); await pg.waitForTimeout(500);
    ok(`"${t.slice(0, 24)}": no list, nothing asked`, !(await list()).shown && asked.length === 0);
  }
  await pg.fill('#placeInput', ''); await pg.keyboard.type('gri'); await pg.waitForTimeout(700);
  ok('the list is back for "gri"', (await list()).shown);
  await pg.keyboard.press('Escape');
  ok('Escape closes it', !(await list()).shown);
  // Enter with nothing picked searches as before (Nominatim)
  await pg.keyboard.type('f'); await pg.waitForTimeout(100); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
  ok('Enter with nothing picked searches as before', await pg.evaluate(() => $('#goSug').hidden));
  // 3.42.2: the empty Go box shows your 3 most recent places as soon as it opens (not where you are now, not the samples)
  await pg.evaluate(() => { const t = Date.now(), e = (n, lat, lon, k, ago) => ({id: 'p' + n, name: n, lat, lon, kinds: [k], at: t - ago * 60000});
    store.set('places', [e('Burbank', 34.1808, -118.3090, 'searched', 50), e('Pasadena', 34.1478, -118.1445, 'visited', 5), e('Glendale', 34.1425, -118.2551, 'searched', 20),
      e('Santa Monica', 34.0195, -118.4912, 'searched', 90), e('Here now', state.pos.lat, state.pos.lon, 'searched', 1)]); });
  asked.length = 0;
  await pg.fill('#placeInput', ''); await pg.evaluate(() => $('#placeInput').blur()); await pg.waitForTimeout(250);
  await pg.click('#placeInput'); await pg.waitForTimeout(250);
  l = await list(); const head = await pg.evaluate(() => (document.querySelector('#goSug .sug-head') || {}).textContent);
  console.log(head, JSON.stringify(l.rows));
  ok('opening the empty Go box: "Recent" with the newest places first, with when (not the spot you are at, not the samples)',
    l.shown && head === 'Recent' && l.rows.length === 4 && /^★ Santa Monica/.test(l.rows[3]) && /^★ Pasadena \| Been to · /.test(l.rows[0]) && /^★ Glendale \| Searched/.test(l.rows[1]) && /^★ Burbank/.test(l.rows[2]));
  ok('…nothing asked of Photon for that', asked.length === 0);
  await pg.screenshot({path: require('./paths').OUT + '/go-suggest-recent.png'});
  await pg.keyboard.type('gl'); await pg.waitForTimeout(150); l = await list();
  ok('typing replaces them with matches', l.shown && !(await pg.evaluate(() => !!document.querySelector('#goSug .sug-head'))) && /^★ Glendale/.test(l.rows[0]));
  await pg.fill('#placeInput', ''); await pg.waitForTimeout(150); l = await list();
  ok('emptying the field brings the recent places back', l.rows.length === 4);
  // 3.51.0: a longer history, 3 rows in view and the rest a scroll away, each with × to take it out
  const view = () => pg.evaluate(() => { const b = $('#goSug'), bt = b.getBoundingClientRect(), rows = [...b.querySelectorAll('.sug-row')];
    return {n: rows.length, inView: rows.filter(r => { const q = r.getBoundingClientRect(); return q.bottom <= bt.bottom + 1 && q.top >= bt.top - 1; }).length,
      peek: rows[3] ? rows[3].getBoundingClientRect().top < bt.bottom - 4 : false, scrolls: b.scrollHeight > b.clientHeight + 4, xs: b.querySelectorAll('.sug-x').length,
      xLabel: (b.querySelector('.sug-x') || {}).ariaLabel}; });
  let v = await view(); console.log(JSON.stringify(v));
  ok('…3 in view, the 4th peeking out, and the list scrolls; every row has a ×', v.n === 4 && v.inView === 3 && v.peek && v.scrolls && v.xs === 4 && v.xLabel === 'Remove Pasadena from history');
  await pg.screenshot({path: require('./paths').OUT + '/go-suggest-recent-more.png'});
  await pg.evaluate(() => { const t = Date.now(), list = store.get('places', []);
    for(let i = 0; i < 18; i++) list.push({id: 'x' + i, name: 'Town ' + i, lat: 35 + i * .1, lon: -117, kinds: ['searched'], at: t - (200 + i) * 60000});
    store.set('places', list); });
  await pg.fill('#placeInput', 'a'); await pg.fill('#placeInput', ''); await pg.waitForTimeout(150);
  v = await view(); ok('a longer history: up to 15, still 3 in view', v.n === 15 && v.inView === 3 && v.scrolls);
  // 3.67.3 (the owner: sometimes only a sliver): scrolled down, then a × or a redraw measured the rows from the scrolled spot
  const h0 = await pg.evaluate(() => $('#goSug').getBoundingClientRect().height);
  await pg.evaluate(() => { $('#goSug').scrollTop = 9999; });
  await pg.click('#goSug [data-sug-x="12"]'); await pg.waitForTimeout(200);
  let h1 = await pg.evaluate(() => $('#goSug').getBoundingClientRect().height);
  await pg.evaluate(() => { $('#goSug').scrollTop = 9999; }); await pg.fill('#placeInput', 'a'); await pg.fill('#placeInput', ''); await pg.waitForTimeout(150);
  const h2 = await pg.evaluate(() => $('#goSug').getBoundingClientRect().height); v = await view(); console.log(h0, h1, h2);
  ok('…scrolled to the bottom, then a × or a redraw: still full height, 3 in view from the top', Math.abs(h1 - h0) < 3 && Math.abs(h2 - h0) < 3 && v.inView === 3);
  // × on Glendale: out of Recent and out of Places (as Places' own ×), the field keeps the focus, the list stays open
  await pg.click('#goSug [data-sug-x="1"]'); await pg.waitForTimeout(200);
  l = await list(); const after = await pg.evaluate(() => ({focus: document.activeElement === $('#placeInput'), lib: libEntries().some(r => r.name === 'Glendale' && r.tags.has('searched'))}));
  console.log(JSON.stringify(l.rows.slice(0, 3)), JSON.stringify(after));
  ok('× takes a place out of the history: gone from Recent and from Places, the list stays open', l.shown && !l.rows.some(r => /Glendale/.test(r)) && /Pasadena/.test(l.rows[0]) && /Burbank/.test(l.rows[1]) && !after.lib && after.focus);
  // a pinned place leaves Recent only, keeps its pin, and comes back when you go there again
  await pg.evaluate(() => { const list = store.get('places', []); list.find(e => e.name === 'Burbank').kinds = ['searched', 'pin']; list.find(e => e.name === 'Burbank').pinned = true; store.set('places', list); });
  await pg.fill('#placeInput', 'a'); await pg.fill('#placeInput', ''); await pg.waitForTimeout(150);
  const bi = await pg.evaluate(() => SUG.list.findIndex(x => x.name === 'Burbank'));
  await pg.click(`#goSug [data-sug-x="${bi}"]`); await pg.waitForTimeout(200);
  ok('…a pinned place leaves Recent but keeps its place and pin in Places', !(await list()).rows.some(r => /Burbank/.test(r)) && await pg.evaluate(() => libEntries().some(r => r.name === 'Burbank' && r.pinned)));
  await pg.evaluate(() => { const list = store.get('places', []); list.find(e => e.name === 'Burbank').at = Date.now(); store.set('places', list); });
  await pg.fill('#placeInput', 'a'); await pg.fill('#placeInput', ''); await pg.waitForTimeout(150);
  ok('…and comes back once you go there again', /Burbank/.test((await list()).rows[0]));
  await pg.evaluate(() => { const list = store.get('places', []).filter(e => !/^x/.test(e.id)); store.set('places', list); });
  await pg.fill('#placeInput', 'a'); await pg.fill('#placeInput', ''); await pg.waitForTimeout(150);
  await pg.click('#goSug [data-sug="0"]'); await pg.waitForTimeout(1500);
  ok('tapping one goes there (Burbank)', await pg.evaluate(() => Math.abs(state.pos.lat - 34.1808) < 1e-3 && $('#goSug').hidden));
  await pg.evaluate(() => store.set('places', []));
  await pg.click('#placeInput'); await pg.waitForTimeout(200);
  ok('no recent places: no list', !(await list()).shown);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
