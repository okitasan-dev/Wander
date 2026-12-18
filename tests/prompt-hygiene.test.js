// Prompt hygiene (3.67.2, the owner): every AI prompt, for every search type, in five countries, has no sentence said twice
// and no other country's examples (Japanese terms only in Japan, US ones only in the US, and so on). Builds each prompt the
// way the app does: the AI guide (Around me / Land & life, Walking tours, Day trips, with every Focus), hot springs, fishing,
// swimming holes, Ask Claude / ChatGPT (each kind of place, Explore, Audio tour and Quick look), What's here? and What was here before?
const {ROOT} = require('./paths');
const {chromium} = require('playwright');
const COUNTRIES = [['us', ['en'], 'Glendale', 34.1425, -118.2551], ['jp', ['ja'], 'Gion', 35.0037, 135.7788], ['it', ['it'], 'Trastevere', 41.8897, 12.4692],
  ['gb', ['en'], 'Bath', 51.3811, -2.359], ['mx', ['es'], 'Coyoacán', 19.35, -99.162]];
// Words that belong to one country's sources or examples; the guidebook list, Find a Grave and format examples are meant for everywhere
const MARKS = {
  jp: [/[぀-ヿ一-鿿]/, /\bJapan/, /\bonsen\b/i, /y[oō]kai/, /machiya/, /wagashi/, /\bsake\b/, /\bMeiji/],
  us: [/California/, /CEQA/, /\bUSGS\b/, /\bPCT\b/, /Pacific Crest/, /James Beard/, /\bWPA\b/, /Sanborn/, /Glendale/, /Pasadena/, /Los Angeles/, /Craftsman|Mission Revival/, /hmdb/, /American Battlefield/, /Archipedia/, /Audubon/, /in the US\b/],
  gb: [/Britain|British/, /Historic England/, /Royal Warrant/, /Pevsner/, /Gatehouse/, /Open Plaques/],
  it: [/botteghe/], fr: [/\bParis\b/, /Routard/, /patrimoine vivant/]};
const sentences = t => t.split(/(?<=[.;!?])\s+|\n+/).map(s => s.replace(/\s+/g, ' ').trim().toLowerCase()).filter(s => s.length >= 45);
const shingles = (t, n = 9) => { const w = t.toLowerCase().match(/[\w'’…]+/g) || [], c = new Map();
  for(let i = 0; i + n <= w.length; i++){ const k = w.slice(i, i + n).join(' '); c.set(k, (c.get(k) || 0) + 1); }
  return [...c].filter(([k, v]) => v > 1 && !/…|https|q123/.test(k)).map(([k]) => k); };
(async () => {
  const b = await chromium.launch(), pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
  let fails = 0, total = 0; const ok = (what, cond) => { if(!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + what); };
  for(const c of COUNTRIES){
    const P = await pg.evaluate(([cc, langs, place, lat, lon]) => {
      Object.assign(state, {pos: {lat, lon}, cc, langs, place, userLang: 'en', manual: true, remote: true}); const o = {};
      const it = {key: 'x', lat: lat + .001, lon, versions: {en: {title: 'Old Shop'}}, facts: ['Built 1890']};
      const far = t => ({key: 'far:t', topic: t, name: 'Spot', lat: lat + .05, lon});
      for(const mode of ['history', 'nature']){ state.mode = mode;
        for(const k of ['', ...Object.keys(FOCUS[mode])]){ store.set('guideFocus.' + mode, k); const t = k || 'everything';
          o[`${mode} guide ${t}`] = applyFocus(guidePrompt(false, 1609));
          o[`${mode} tours ${t}`] = applyFocus(tourPrompt(false, 1609));
          o[`${mode} trips ${t}`] = applyFocus(tripPrompt(false, 80467)); }
        store.set('guideFocus.' + mode, '');
        o[`${mode} ask claude`] = askPrompt(it, 'claude'); o[`${mode} ask gpt`] = askPrompt(it, 'gpt', 'explore'); o[`${mode} audio`] = askPrompt(it,'gpt','audio'); o[`${mode} ask gpt quick`] = askPrompt(it, 'gpt', 'quick'); }
      state.mode = 'nature';
      for(const t of ['springs', 'fishing', 'swimming']) o[`far ${t}`] = farPrompt(t, false, 80467);
      for(const t of ['spring', 'fish', 'swim']){ o[`ask ${t} audio`] = askPrompt(far(t),'gpt','audio'); o[`ask ${t} claude`] = askPrompt(far(t), 'claude'); o[`ask ${t} gpt`] = askPrompt(far(t), 'gpt', 'explore'); }
      state.mode = 'history';
      const s = {lat, lon, addr: '1 Main St', addrLocal: '', near: [], local: langs[0] !== 'en' ? langs[0] : ''};
      o['whats here claude'] = spotPrompt(s, 'claude', false, ''); o['whats here gpt'] = spotPrompt(s, 'gpt', false, '');
      o['whats here question'] = spotPrompt(s, 'gpt', false, 'Who lived here?'); o['whats here photo'] = spotPrompt(s, 'gpt', true, '');
      o['what was here before'] = histPrompt({label: 'the spot I am exploring', lat, lon, addr: '1 Main St', area: place, near: [], langs});
      return o; }, c);
    const bad = [];
    for(const [name, t] of Object.entries(P)){ total++;
      const seen = new Map(); sentences(t).forEach(x => seen.set(x, (seen.get(x) || 0) + 1));
      for(const [x, n] of seen) if(n > 1) bad.push(`${name}: said ${n}× "${x.slice(0, 90)}"`);
      const sh = shingles(t); if(sh.length) bad.push(`${name}: repeated words "${sh[0]}"`);
      for(const [cc, pats] of Object.entries(MARKS)) if(cc !== c[0]) for(const re of pats){ const m = t.match(new RegExp('.{0,30}' + re.source + '.{0,20}', re.flags)); if(m) bad.push(`${name}: ${cc} example "${m[0]}"`); } }
    bad.slice(0, 12).forEach(x => console.log('     ' + x));
    ok(`${c[2]} (${c[0]}): ${Object.keys(P).length} prompts, nothing said twice and no other country's examples`, bad.length === 0);
  }
  // the local examples still reach their own country
  const local = await pg.evaluate(() => { Object.assign(state, {pos: {lat: 35.0037, lon: 135.7788}, cc: 'jp', langs: ['ja'], place: 'Gion', mode: 'history'});
    store.set('guideFocus.history', 'food'); const food = applyFocus(guidePrompt(false, 1609)); store.set('guideFocus.history', 'film'); const film = applyFocus(guidePrompt(false, 1609));
    store.set('guideFocus.history', ''); const tours = tourPrompt(false, 1609);
    state.cc = 'us'; state.langs = ['en']; state.mode = 'nature'; const swim = farPrompt('swimming', false, 80467); store.set('guideFocus.history', 'food'); state.mode = 'history'; const usFood = applyFocus(guidePrompt(false, 1609)); store.set('guideFocus.history', '');
    return {food, film, tours, swim, usFood}; });
  ok('Japan keeps its own: 老舗 lists, wagashi and 元祖 in the food rule, 聖地巡礼 for film, まち歩きマップ for walking tours', /老舗 and 百年企業 lists/.test(local.food) && /wagashi maker/.test(local.food) && /元祖/.test(local.food) && /聖地巡礼/.test(local.film) && /まち歩きマップ/.test(local.tours));
  ok('the US keeps its own: James Beard for food, a city legacy-business registry, PCT miles for swimming holes', /James Beard/.test(local.usFood) && /city legacy-business registry/.test(local.usFood) && /PCT mile 308/.test(local.swim));
  ok('with the food focus the rule is written once, in FOCUS, and the notes point back to it', (local.usFood.match(/food is only for shops/g) || []).length === 1 && /food follows the food rule in FOCUS above/.test(local.usFood) && local.usFood.indexOf('food is only for shops') < local.usFood.indexOf('RESEARCH'));
  ok('history uses the target country even across borders and stays generic during lookup', await pg.evaluate(() => {
    const history = cc => histPrompt({label:'Pin',lat:35.68,lon:139.76,cc});
    state.cc = 'us';
    const abroad = !history('jp').includes('Sanborn') && !history().includes('Sanborn') && history().includes('Identify the country');
    state.cc = 'jp';
    return abroad && history('us').includes('Sanborn');
  }));
  console.log(`${total} prompts checked`);
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
