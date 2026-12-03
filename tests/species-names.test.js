// Species names from GBIF and eBird: looked up in iNaturalist one a second (in the background, so lists show at once), an older
// name iNaturalist knows (Anas penelope → Mareca penelope) is accepted and the two entries merge, an earlier miss stored on the
// phone is tried again once, and a new miss is remembered. Simulated iNaturalist.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const TAXA = {'Anas penelope': {id: 7004, name: 'Mareca penelope', matched_term: 'Anas penelope', preferred_common_name: 'Eurasian Wigeon'},
  'Anas falcata': {id: 7005, name: 'Mareca falcata', matched_term: 'Anas falcata', preferred_common_name: 'Falcated Duck'},
  'Turdus eunomus': {id: 7006, name: 'Turdus eunomus', matched_term: 'Turdus eunomus', preferred_common_name: 'Dusky Thrush'},
  'Fringilla montifringilla': {id: 7007, name: 'Fringilla montifringilla', preferred_common_name: 'Brambling'}};
(async () => {
  const srv = await require('./serve.js')(8778);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); const asked = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url());
    if(u.hostname === 'localhost' || /cdnjs/.test(u.hostname)) return r.continue();
    if(u.hostname === 'api.inaturalist.org' && u.pathname === '/v1/taxa'){ const q = u.searchParams.get('q'); asked.push({q, t: Date.now()});
      const t = TAXA[q]; return J(r, {results: t ? [{...t, iconic_taxon_name: 'Aves', default_photo: {square_url: 'https://example.org/' + t.id + '.jpg'}}] : []}); }
    return r.abort(); });
  await pg.goto('http://localhost:8778/index.html');
  // the phone remembers an earlier miss for Anas penelope (from before synonyms were accepted)
  await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.taxa', JSON.stringify({'en|Anas penelope': {}})); }); await pg.reload(); await pg.waitForTimeout(300);
  const r = await pg.evaluate(async () => {
    const list = [{id: 1, sci: 'Mareca penelope', common: 'Eurasian Wigeon', count: 21, url: '#'}, {sci: 'Anas penelope', common: 'Anas penelope', count: 30, src: 'gbif'},
      {sci: 'Anas falcata', common: 'Anas falcata', count: 6, src: 'gbif'}, {sci: 'Turdus eunomus', common: 'Turdus eunomus', count: 3, src: 'gbif'},
      {sci: 'Fringilla montifringilla', common: 'Fringilla montifringilla', count: 4, src: 'gbif'}, {sci: 'Nonexistus fakeus', common: 'Nonexistus fakeus', count: 2, src: 'gbif'}];
    const t0 = performance.now(); const p = enrichTaxa(list); const atOnce = performance.now() - t0, firstLen = list.length;
    await p; await new Promise(res => setTimeout(res, 2500));
    return {atOnce, firstLen, list: list.map(x => ({sci: x.sci, common: x.common, count: x.count})), cache: JSON.parse(localStorage.getItem('wander.taxa') || '{}')};
  });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  console.log(JSON.stringify(r.list), asked.map(a => a.q));
  const gaps = asked.slice(1).map((a, i) => a.t - asked[i].t);
  ok('the list is ready at once (lookups run in the background)', r.atOnce < 50 && r.firstLen === 6);
  ok('Anas penelope becomes Mareca penelope and merges with it (one entry, the larger count)', r.list.filter(x => x.sci === 'Mareca penelope').length === 1 && r.list.find(x => x.sci === 'Mareca penelope').count === 30);
  ok('Anas falcata gets its name: Falcated Duck', r.list.some(x => x.sci === 'Mareca falcata' && x.common === 'Falcated Duck'));
  ok('an exact name still works (Brambling)', r.list.some(x => x.common === 'Brambling'));
  ok('the earlier miss was tried again', asked.some(a => a.q === 'Anas penelope'));
  ok('a new miss is remembered', r.cache['en|Nonexistus fakeus'] && r.cache['en|Nonexistus fakeus'].miss === 1);
  ok('lookups go one at a time, about a second apart', asked.length === 5 && gaps.every(g => g >= 900));
  console.log('gaps ms', gaps);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
