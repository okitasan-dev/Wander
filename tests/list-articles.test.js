// Wikipedia list articles ("List of people from Glendale, California") aren't places: left off the list and map, and offered
// on the first area card under "Lists about this area" (3.49.0). One caught by its title, one (German) by its Wikidata type.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const P = (id, title, q, lat, lon, lang = 'en') => ({pageid: id, title, extract: `${title} (stand-in text).`, fullurl: `https://${lang}.wikipedia.org/wiki/` + encodeURIComponent(title.replace(/ /g, '_')),
  coordinates: [{lat, lon}], pageprops: {wikibase_item: q}});
const GEO = {en: [P(1, 'List of people from Glendale, California', 'Q6593799', 34.1425, -118.2551), P(2, 'Alex Theatre', 'Q4718597', 34.1468, -118.2551)],
  de: [P(3, 'Glendale-Galerie (Übersicht)', 'Q999999901', 34.1430, -118.2550, 'de')]};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, sp = u.searchParams;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', county: 'Los Angeles County', state: 'California', country: 'United States', country_code: 'us'}, extratags: {wikidata: 'Q489197'}});
    if(h === 'www.wikidata.org') return J(r, {entities: {Q489197: {sitelinks: {enwiki: {title: 'Glendale, California'}}}}});
    if(/wikipedia\.org$/.test(h) && sp.get('generator') === 'geosearch'){ const l = h.split('.')[0]; return J(r, {query: {pages: GEO[l] || []}}); }
    if(/wikipedia\.org$/.test(h) && sp.get('titles')) return J(r, {query: {pages: sp.get('titles').split('|').map(t => ({title: t, extract: `${t} is a city in California.`, fullurl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(t)}))}});
    if(/wikipedia\.org$/.test(h)) return J(r, {query: {pages: []}});
    if(h === 'query.wikidata.org'){ const q = sp.get('query') || '';
      // the not-a-place check: the German page is a Wikimedia list article
      if(/Q13406463/.test(q) && /Q999999901/.test(q)) return J(r, {results: {bindings: [
        {item: {value: 'http://www.wikidata.org/entity/Q999999901'}, t: {value: 'http://www.wikidata.org/entity/Q13406463'}, root: {value: 'http://www.wikidata.org/entity/Q13406463'}, listed: {value: 'false'}},
        {item: {value: 'http://www.wikidata.org/entity/Q4718597'}, t: {value: 'http://www.wikidata.org/entity/Q24354'}, listed: {value: 'true'}}]}});
      return J(r, {results: {bindings: []}}); }
    return r.abort(); });
  await pg.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.userLang', JSON.stringify('en')); }); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(() => { setManual(34.1425, -118.2551); });
  await pg.waitForFunction(() => document.querySelector('#areaWrap .card.area'), null, {timeout: 20000}).catch(() => {});
  await pg.waitForTimeout(3000);
  await pg.evaluate(() => { state.langs = [...new Set([...state.langs, 'de'])]; return loadNearby(state.pos.lat, state.pos.lon).then(() => loadFacts()); });
  await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => ({cards: [...document.querySelectorAll('#listWrap article[data-key] h3')].map(h => h.textContent.trim()), pins: M.pins.size,
    langs: state.langs}));
  console.log(JSON.stringify(r));
  ok('the Alex Theatre is a card', r.cards.some(c => /Alex Theatre/.test(c)));
  ok('no list article in the list', !r.cards.some(c => /List of|Übersicht/.test(c)));
  ok('pins match the cards', r.pins === r.cards.length);
  await pg.evaluate(() => { const k = document.querySelector('#areaWrap .card.area').dataset.key; state.expanded.add(k); render(); });
  await pg.waitForTimeout(300);
  const a = await pg.evaluate(() => { const c = document.querySelector('#areaWrap .card.area'); const h = [...c.querySelectorAll('h4')].find(x => /Lists about/.test(x.textContent));
    return {head: !!h, links: h ? [...h.nextElementSibling.querySelectorAll('a')].map(x => x.textContent + ' → ' + x.href) : []}; });
  console.log(JSON.stringify(a));
  ok('the area card has "Lists about this area"', a.head);
  ok('with People from Glendale, linked to its article', a.links.some(l => /^People from Glendale, California → https:\/\/en\.wikipedia\.org/.test(l)));
  ok('and the German list caught by its Wikidata type', a.links.some(l => /Übersicht/.test(l)));
  await pg.locator('#areaWrap .card.area h4', {hasText: 'Lists about'}).scrollIntoViewIfNeeded().catch(() => {});
  await pg.screenshot({path: OUT + '/list-articles.png'});
  console.log(fails ? `${fails} FAILED` : 'PASS'); console.log('errors', errs);
  await b.close(); process.exit(fails ? 1 : 0);
})();
