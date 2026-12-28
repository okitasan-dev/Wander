// 3.88.3: the photo credit under a card's title, and any link with no colour of its own, can be read in light and dark, both styles.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  const srv = await require('./serve')(0), base = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  for(const style of ['ios', 'material']) for(const dark of [true, false]){
    const pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: dark ? 'dark' : 'light'}); pg.on('pageerror', e => errs.push(e.message));
    await pg.addInitScript(s => localStorage['wander.style'] = JSON.stringify(s), style);
    await pg.route(u => !u.href.startsWith(base), r => r.abort()); await pg.goto(base + '/index.html');
    const r = await pg.evaluate(() => {
      Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, city: 'Example', cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
      state.items.set('Q1', {key: 'Q1', qid: 'Q1', lat: 34.001, lon: -118, facts: ['City in the United States'], versions: {en: {title: 'Example Village', extract: 'A small city.', url: ''}}, thumb: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="250" height="200"><rect width="250" height="200" fill="%23567"/></svg>', photo: {url: 'https://example.org/', thumb: 'x', label: 'Wikidata image'}, factsLoaded: true, chainChecked: CHAIN_V});
      render();
      const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const art = document.querySelector('#listWrap article'), ground = getComputedStyle(art).backgroundColor, con = e => { const a = lum(getComputedStyle(e).color), g = lum(ground); return +((Math.max(a, g) + .05) / (Math.min(a, g) + .05)).toFixed(1); };
      const plain = document.createElement('a'); plain.href = '#x'; plain.textContent = 'x'; art.append(plain); const p = con(plain); plain.remove();
      return {credit: con(art.querySelector('.meta.by a')), plain: p};
    });
    const t = `${style} ${dark ? 'dark' : 'light'}: `;
    ok(t + 'the photo credit is readable', r.credit >= 3, r); ok(t + 'a link with no colour of its own too', r.plain >= 4.4, r);
    if(style === 'ios' && dark){ await pg.evaluate(() => scrollTo(0, document.querySelector('#listWrap article').getBoundingClientRect().top + scrollY - 120)); await pg.waitForTimeout(700); await pg.screenshot({path: OUT + '/link-color.png'}); }
    await pg.close();
  }
  await b.close(); srv.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
