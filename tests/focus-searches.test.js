// Focused searches (3.62.0): the AI guide's Focus (History: film, ghosts, old shops, graves, architecture, plaques, lost places,
// old roads, castles, war, people; Nature: birding, geology, wildflowers, film) for Around me, Walking tours and Day trips: the
// FOCUS block, the theme, the focus's own fields in the schema, remembered per mode; a focused guide's fields read, merged and
// shown on the cards (why it's here and since when, Seen on screen, Graves here, Architecture, the inscription, when to go)
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
const P = {lat: 34.1016, lon: -118.3387};
const at = (dx, dy) => ({lat: P.lat + dy * .0009, lon: P.lon + dx * .0011});
const guide = {wander: 1, by: 'Claude', mode: 'history', area: {name: 'Hollywood', lat: P.lat, lon: P.lon}, places: [
  {id: null, name: 'Musso & Frank Grill', type: 'building', themes: ['food'], ...at(1, 0), since: '1919', why: 'The oldest restaurant in Hollywood, on the city\'s Legacy Business Registry.', summary: 'A grill room.'},
  {id: null, name: 'Hollywood Forever Cemetery', type: 'cemetery', themes: ['people', 'film'], ...at(0, -3), summary: 'A cemetery.', graves: [{name: 'Judy Garland', role: 'actor', years: '1922–1969', where: 'Judy Garland Pavilion, near the lake', url: 'https://example.org/jg'}, {name: 'Rudolph Valentino', role: 'actor', years: '1895–1926', where: 'Cathedral Mausoleum'}], films: [{title: 'Cinespia screenings', year: '2002–', scene: 'Films shown on the mausoleum wall'}]},
  {id: null, name: 'Bronson Canyon', type: 'other', themes: ['film'], ...at(-2, 3), summary: 'A quarry.', films: [{title: 'Batman', year: '1966', scene: 'The Batcave entrance: stand at the tunnel mouth', url: 'https://example.org/bat'}]},
  {id: null, name: 'Hollywood Pacific Theatre', type: 'building', themes: ['architecture'], ...at(2, 1), summary: 'A movie palace.', architect: 'G. Albert Lansburgh', style: 'Art Deco', built: '1928'},
  {id: null, name: 'Hollywood Hotel marker', type: 'monument', ...at(-1, 1), summary: 'A marker.', inscription: 'On this site stood the Hollywood Hotel, 1902–1956.'}]};
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 1});
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
  let fails = 0; const ok = (what, cond) => { if(!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + what); };
  await pg.evaluate(P => { localStorage.clear(); state.pos = P; state.manual = true; state.langs = ['en']; state.place = 'Hollywood'; state.loading = false; render(); openGuide(); }, P);
  const sheet = await pg.evaluate(() => ({opts: [...$('#gFocus').options].map(o => o.textContent), shown: !$('#gFocusRow').hidden, p: $('#gPrompt').value}));
  ok('History: Focus shown for Around me, Everything plus 12 focuses', sheet.shown && sheet.opts.length === 13 && sheet.opts[0] === 'Everything' && sheet.opts.includes('Film & TV locations') && sheet.opts.includes('Old shops & local food') && sheet.opts.includes('Graves & notable burials') && sheet.opts.includes('Battlefields & war'));
  ok('Everything: brief vanished-site search without a focus', /brief search for vanished places/.test(sheet.p) && !/FOCUS:/.test(sheet.p) && /"films"/.test(sheet.p) === false);
  const pick = async v => pg.evaluate(v => { const s = $('#gFocus'); s.value = v; s.dispatchEvent(new Event('change')); return $('#gPrompt').value; }, v);
  const vanished = await pick('vanished');
  ok('Vanished places checks parcels and separate lifetimes', sheet.opts.includes('Vanished places') &&
    ['FOCUS: Vanished places','street renumbering','realignments','successive buildings','demolition or removal','archival photographs','Omit uncertain sites'].every(t => vanished.includes(t)) &&
    vanished.includes('"lost":true') && !vanished.includes('brief search') && vanished.split('"standsNow":').length === 2);
  const routes = await pg.evaluate(() => [tourPrompt(false,1609),tripPrompt(false,80467)].map(applyFocus));
  ok('tours and trips include a single set of historical fields', routes.every(p => p.split('"standsNow":').length === 2 && p.includes('"gone":') && p.includes('"photos":')));
  const abandoned = await pick('lost');
  ok('the existing lost focus covers surviving sites', sheet.opts.includes('Ghost towns & abandoned places') &&
    abandoned.includes('physical traces still visible') && !abandoned.includes('street renumbering') && !abandoned.includes('brief search'));
  const film = await pick('film');
  ok('Film: a FOCUS block before RESEARCH, the film theme, film sources, the films field in the places and its note', /FOCUS: Film & TV locations\. Find only places about this: places used as filming locations[^]*\n\nRESEARCH\n/.test(film) && film.indexOf('FOCUS:') < film.indexOf('RESEARCH')
    && /Give each place the theme "film"/.test(film) && !/聖地巡礼|Japan/.test(film) && /"themes":\["…"\],"films":\[\{"title"/.test(film) && /films lists each film or show shot there/.test(film) && /Leave out places that aren't about this/.test(film));
  const food = await pick('food');
  ok('Old shops & local food: since and why fields, and the food rule', /"since":"…","why":"…"/.test(food) && /food is only for shops/.test(food) && /legacy-business registries/.test(food) && /why says in one line why it is included/.test(food));
  ok('the focus is remembered for History', await pg.evaluate(() => store.get('guideFocus.history') === 'food'));
  await pg.click('input[name="gTopic"][value="tours"]'); await pg.waitForTimeout(100);
  const graves = await pick('graves');
  ok('Walking tours with Graves: the focus in the tours prompt, graves in its places (not in the tours\' stops)', /FOCUS: Graves & notable burials/.test(graves) && /Walking tours|walking tours and trails/.test(graves) && /"stops":\[\{"id"[^\]]*\]\}\],"places":\[\{[^\]]*"themes":\["…"\],"graves":\[/.test(graves) && /type "cemetery"/.test(graves));
  await pg.click('input[name="gTopic"][value="trips"]'); await pg.waitForTimeout(100);
  const war = await pick('war');
  ok('Day trips with Battlefields & war: the focus in the day-trips prompt', /FOCUS: Battlefields & war/.test(war) && /day trip/.test(war) && /Give each place the theme "war"/.test(war));
  await pick('');
  ok('back to Everything: no focus', !/FOCUS:/.test(await pg.evaluate(() => $('#gPrompt').value)));
  // Nature
  const nat = await pg.evaluate(() => { $('#guide').open = false; setMode('nature'); state.pos = {lat: 34.1016, lon: -118.3387}; state.loading = false; render(); openGuide();
    document.querySelector('input[name="gTopic"][value="land"]').click(); const s = $('#gFocus'); const opts = [...s.options].map(o => o.textContent); s.value = 'birding'; s.dispatchEvent(new Event('change'));
    const p = $('#gPrompt').value; document.querySelector('input[name="gTopic"][value="springs"]').click(); return {opts, p, hiddenSprings: $('#gFocusRow').hidden, hist: store.get('guideFocus.history')}; });
  ok('Nature: its own four focuses; Birding asks for birding spots and when to go; History\'s focus kept apart', nat.opts.join() === 'Everything,Birding,Geology,Wildflowers,Film & TV locations' && /FOCUS: Birding/.test(nat.p) && /"season":"…"/.test(nat.p) && /eBird hotspots/.test(nat.p) && nat.hist === '');
  ok('no Focus for hot springs', nat.hiddenSprings);
  // a focused guide's places on the cards
  const c = await pg.evaluate(G => { $('#guide').open = false; setMode('history'); state.pos = {lat: 34.1016, lon: -118.3387}; state.loading = false; state.radius = 1609;
    importGuide(JSON.stringify(G)); $('#guide').open = false;
    const again = {...G, by: 'ChatGPT', places: [{...G.places[2], films: [{title: 'The Searchers', year: '1956'}], summary: 'Another.'}]}; importGuide(JSON.stringify(again)); $('#guide').open = false;
    for(const it of state.items.values()) state.expanded.add(it.key); render();
    const card = n => { const a = [...document.querySelectorAll('#listWrap article.card')].find(x => x.querySelector('h3').textContent.includes(n)); return a ? a.innerText : ''; };
    return {musso: card('Musso'), cem: card('Hollywood Forever'), bronson: card('Bronson'), pacific: card('Pacific'), marker: card('marker'), chips: [...document.querySelectorAll('.lens-row button')].map(b => b.textContent.replace(/\s+/g, ' ').trim())}; }, guide);
  console.log(JSON.stringify(c, null, 1).slice(0, 1500));
  ok('why it\'s here, and since when, on the card', /Since 1919\s*The oldest restaurant in Hollywood/.test(c.musso));
  ok('Graves here: who, years and where to find each', /Graves here/.test(c.cem) && /Judy Garland, actor 1922–1969\s*Judy Garland Pavilion/.test(c.cem) && /Rudolph Valentino/.test(c.cem));
  ok('Seen on screen, with both guides\' films merged', /Seen on screen/.test(c.bronson) && /Batman 1966\s*The Batcave entrance/.test(c.bronson) && /The Searchers/.test(c.bronson));
  ok('Architecture: style, architect and year', /Architecture\s*Art Deco · by G\. Albert Lansburgh · 1928/.test(c.pacific));
  ok('a plaque\'s inscription from the guide', /Inscription · from your AI guide\s*On this site stood the Hollywood Hotel/.test(c.marker));
  ok('the theme chips count the focused places', c.chips.some(x => /^Film & TV ?[23]$/.test(x)) && c.chips.some(x => /^Architecture ?1$/.test(x)) && c.chips.some(x => /^Old shops & local food ?1$/.test(x)));
  await pg.evaluate(() => { const a = [...document.querySelectorAll('#listWrap article.card')].find(x => x.querySelector('h3').textContent.includes('Musso')); a.scrollIntoView({block: 'start'}); });
  await pg.screenshot({path: OUT + '/focus-card.png'});
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
