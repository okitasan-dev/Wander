// Native names (3.67.2, the owner): AI guide places carry their name as written locally (and the address the local way), shown
// under the English name, and their Google Maps button searches by that name and address instead of the AI's coordinates,
// which are often a little off. Places with another source's position, or placed at your pin, keep their coordinates.
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
const P = {lat: 35.0050, lon: 135.7650};   // Nishiki market, Kyoto
const at = (dx, dy) => ({lat: P.lat + dy * .0009, lon: P.lon + dx * .0011});
const guide = {wander: 1, by: 'Claude', mode: 'history', area: {name: 'Nishiki', lat: P.lat, lon: P.lon}, places: [
  {id: null, name: 'Aritsugu', localName: '有次', type: 'building', themes: ['food'], ...at(1, 0), address: '京都市中京区錦小路通御幸町西入ル鍛冶屋町219', since: '1560', why: 'A knife maker since 1560.', summary: 'A knife shop.'},
  {id: null, name: 'Uchida Pickles', localName: 'Uchida Pickles', type: 'building', themes: ['food'], ...at(-1, 1), summary: 'Pickles.'},
  {id: null, name: 'Shrine at the pin', localName: '錦天満宮', type: 'religious', ...at(0, -1), located: 'Placed at your pin. From a dropped pin.', summary: 'A shrine.'}]};
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 1});
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
  let fails = 0; const ok = (what, cond) => { if(!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + what); };
  const pr = await pg.evaluate(P => { localStorage.clear(); Object.assign(state, {pos: P, manual: true, cc: 'jp', langs: ['ja'], place: 'Nishiki, Kyoto, Japan', city: 'Kyoto', userLang: 'en', mode: 'history', loading: false});
    const jp = {guide: guidePrompt(false, 1609), tours: tourPrompt(false, 1609), trips: tripPrompt(false, 80467)}; state.mode = 'nature'; jp.springs = farPrompt('springs', false, 80467); state.mode = 'history';
    jp.spot = spotPrompt({lat: P.lat, lon: P.lon, addr: 'Nishiki', addrLocal: '錦', near: [], local: 'ja'}, 'gpt', false, '');
    state.cc = 'us'; state.langs = ['en']; const us = guidePrompt(false, 1609); state.cc = 'jp'; state.langs = ['ja']; return {jp, us}; }, P);
  ok('in Japan every guide prompt asks for the name in Japanese script and the address the local way (around me, walking tours, day trips, hot springs)',
    Object.entries(pr.jp).filter(([k]) => k !== 'spot').every(([, t]) => /localName is the name as written in Japanese, in its own script/.test(t) && /Write address as it is written locally, in Japanese/.test(t)));
  ok('…and the What\'s here? block asks for them too', /"localName" is its name as written locally, in Japanese script, and "address" as written locally in Japanese/.test(pr.jp.spot));
  ok('in the US only a short line (a name in another local language, if any)', /localName is its name in another local language, if it has one/.test(pr.us) && !/own script/.test(pr.us));
  const c = await pg.evaluate(G => { importGuide(JSON.stringify(G)); $('#guide').open = false; render();
    const card = n => [...document.querySelectorAll('#listWrap article.card')].find(a => a.querySelector('h3').textContent.includes(n));
    const info = n => { const a = card(n); if(!a) return null; const s = a.querySelector('.sub.native'), m = [...a.querySelectorAll('a.btn')].find(x => x.textContent === 'Google Maps');
      return {native: s && s.textContent, lang: s && s.lang, maps: m && decodeURIComponent(m.href)}; };
    return {ari: info('Aritsugu'), uchida: info('Uchida'), pin: info('Shrine at the pin')}; }, guide);
  ok('the native name sits under the English one (有次 under Aritsugu, marked Japanese)', c.ari && c.ari.native === '有次' && c.ari.lang === 'ja');
  ok('Google Maps searches by the native name and the local address, not the AI\'s coordinates', c.ari && /maps\/search\/\?api=1&query=有次 京都市中京区錦小路通御幸町西入ル鍛冶屋町219$/.test(c.ari.maps));
  ok('a local name that is the English name again is not shown twice; Maps includes the locality', c.uchida && !c.uchida.native && /query=Uchida Pickles Nishiki, Kyoto, Japan$/.test(c.uchida.maps));
  ok('a place placed at your pin keeps its coordinates for Google Maps', c.pin && c.pin.native === '錦天満宮' && /query=35\.\d+,135\.\d+$/.test(c.pin.maps));
  const links = await pg.evaluate(() => {
    const query = (ai, topic) => new URL(mapsFor({src:'AI guide', lat:34, lon:135, topic, ai:{name:'Central Park', ...ai}})).searchParams.get('query');
    return [query({}), query({address:'Main St', geocoded:'address',lat:34.1,lon:135.2}), query({address:'Access Road'},'swim'), query({view:{lat:33,lon:134}})];
  });
  ok('distant names, corrected addresses, swimming holes and viewpoints retain the right coordinates', links.join('|') === '34.000000,135.000000|34.100000,135.200000|34.000000,135.000000|33.000000,134.000000');
  // a Wikipedia card with a guide's local name keeps its coordinates
  const w = await pg.evaluate(() => { const it = {key: 'Q1', qid: 'Q1', lat: 35.0052, lon: 135.7661, src: '', versions: {en: {title: 'Nishiki Market', extract: 'A market.'}}, facts: []};
    state.items.set(it.key, it); importGuide(JSON.stringify({wander: 1, by: 'Claude', mode: 'history', area: {name: 'Nishiki', lat: 35.005, lon: 135.765}, places: [{id: 'Q1', name: 'Nishiki Market', localName: '錦市場', address: '京都市中京区', lat: 35.0049, lon: 135.7640, summary: 'A market.'}]}));
    $('#guide').open = false; render(); const a = [...document.querySelectorAll('#listWrap article.card')].find(x => x.querySelector('h3').textContent.includes('Nishiki Market'));
    return a && {native: (a.querySelector('.sub.native') || {}).textContent, maps: decodeURIComponent([...a.querySelectorAll('a.btn')].find(x => x.textContent === 'Google Maps').href)}; });
  ok('a Wikipedia card shows the guide\'s native name but keeps Wikipedia\'s coordinates for Google Maps', w && w.native === '錦市場' && /query=35\.0052\d*,135\.7661\d*$/.test(w.maps));
  // a day trip / excursion card from an AI guide
  const f = await pg.evaluate(() => { const it = {key: 'far:ai:x', topic: 'trip', name: 'Kurama Onsen', lat: 35.12, lon: 135.77, src: 'AI guide', facts: [], ai: {name: 'Kurama Onsen', localName: 'くらま温泉', address: '京都市左京区鞍馬本町520'}};
    const h = farCardHTML({it, d: 13000}); const d = document.createElement('div'); d.innerHTML = h;
    return {native: (d.querySelector('.sub.native') || {}).textContent, maps: decodeURIComponent([...d.querySelectorAll('a')].find(x => x.textContent === 'Google Maps').href)}; });
  ok('day trip cards too: くらま温泉 under the name, Google Maps by name and address', f.native === 'くらま温泉' && /query=くらま温泉 京都市左京区鞍馬本町520$/.test(f.maps));
  await pg.evaluate(() => { const a = [...document.querySelectorAll('#listWrap article.card')].find(x => x.querySelector('h3').textContent.includes('Aritsugu')); a.scrollIntoView({block: 'start'}); });
  await pg.screenshot({path: OUT + '/native-names.png'});
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
