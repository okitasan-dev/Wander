// What's here? (3.46.0): a dropped pin asks ChatGPT or Claude about one spot, with the street address (the reader's language and
// the local one) and what OpenStreetMap marks within 70 m (often a place with no name); the answer's one-place block pastes back
// in as a place on the map; Photo & ask sends a photo with the question through the share sheet. Simulated Nominatim, Overpass,
// share sheet and clipboard, at the owner's spot in Akiya, Yokosuka, by a small temple no other source knew.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const AT = {lat: 35.2404019, lon: 139.6078621};
(async () => {
  const srv = await require('./serve.js')(8817);
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'});
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: 'http://localhost:8817'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const asked = {nomi: [], over: []}; let nomiDelay = 0;
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, sp = u.searchParams;
    if(h === 'localhost' || /cdnjs|fonts/.test(h)) return r.continue();
    if(/tile\.openstreetmap/.test(h)) return r.fulfill({status: 200, contentType: 'image/png', body: require('fs').readFileSync(require('path').join(__dirname, 'fixtures', require('fs').readdirSync(require('path').join(__dirname, 'fixtures')).find(f => /\.png$/.test(f))))});
    if(h === 'nominatim.openstreetmap.org' && nomiDelay) return new Promise(res => setTimeout(res, nomiDelay)).then(() => J(r, {display_name: 'Slow Street 9, Elsewhere, Japan', address: {road: 'Slow Street', country_code: 'jp'}}));
    if(h === 'nominatim.openstreetmap.org'){ const ja = sp.get('accept-language') === 'ja'; asked.nomi.push(sp.get('accept-language') + (sp.get('zoom') || ''));
      return J(r, {name: '', display_name: ja ? '国道134号, 秋谷一丁目, 横須賀市, 神奈川県, 238-0242, 日本' : 'National Highway Route 134, Akiya 1-chome, Yokosuka, Kanagawa Prefecture, 238-0242, Japan',
        address: {road: 'National Highway Route 134', neighbourhood: 'Akiya 1-chome', city: 'Yokosuka', province: 'Kanagawa Prefecture', 'ISO3166-2-lvl4': 'JP-14', country: 'Japan', country_code: 'jp'}, extratags: {}}); }
    if(/overpass/.test(h)){ const q = sp.get('data') || ''; if(/around:70,/.test(q)){ asked.over.push(q);
        return J(r, {elements: [{type: 'node', id: 4066138006, lat: 35.2402387, lon: 139.6082530, tags: {amenity: 'place_of_worship', religion: 'buddhist'}},
          {type: 'node', id: 2, lat: 35.2405, lon: 139.6079, tags: {man_made: 'well'}},
          {type: 'node', id: 3, lat: 35.2406, lon: 139.6076, tags: {tourism: 'information', information: 'board', board_type: 'history', name: '秋谷の歴史'}}]}); }
      return J(r, {elements: []}); }
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.addInitScript(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = d => { window.__shared = {text: d.text, files: (d.files || []).map(f => f.name)}; return Promise.resolve(); }; });
  await pg.goto('http://localhost:8817/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(a => setManual(a.lat, a.lon), AT); await pg.waitForTimeout(2500);
  await pg.evaluate(a => { M.map.setView([a.lat, a.lon], 17); }, AT); await pg.waitForTimeout(400);
  const pt = await pg.evaluate(a => { const p = M.map.latLngToContainerPoint([a.lat, a.lon]), r = document.getElementById('map').getBoundingClientRect(); return {x: r.x + p.x, y: r.y + p.y}; }, AT);
  asked.nomi.length = 0;
  await pg.mouse.click(pt.x, pt.y, {button: 'right'}); await pg.waitForTimeout(600);
  // 3.46.1: What's here? starts folded, and looks nothing up until opened
  const closed = await pg.evaluate(() => { const t = document.querySelector('.leaflet-popup-content .spot-l'), p = document.querySelector('.leaflet-popup-content .spot'); return {open: t.getAttribute('aria-expanded'), hidden: p.hidden, h: document.querySelector('.leaflet-popup').offsetHeight, txt: document.querySelector('.leaflet-popup-content').innerText}; });
  console.log('closed:', closed.h, JSON.stringify(closed.txt));
  ok('What’s here? starts folded in a compact pin (title and distance on one line, Look around here and What’s here? side by side) and looks nothing up until opened', closed.open === 'false' && closed.hidden && closed.h < 100 && /Dropped pin · right where you are/.test(closed.txt) && asked.nomi.length === 0 && asked.over.length === 0);
  await pg.click('.spot-l'); await pg.waitForTimeout(3500);   // the two address lookups go one a second
  const pop = await pg.evaluate(() => { const c = document.querySelector('.leaflet-popup-content'); return {txt: c.innerText, h: document.querySelector('.leaflet-popup').offsetHeight, photo: c.querySelector('.spot-photo').getAttribute('aria-label'), links: [...c.querySelectorAll('.spot-ai')].map(a => ({ai: a.dataset.ai, href: a.href, target: a.target, label: a.getAttribute('aria-label'), words: a.textContent.trim()}))}; });
  console.log('opened:', pop.h);
  console.log(pop.txt.replace(/\n+/g, ' | '));
  ok('opened: ChatGPT first, then Claude, as round icons with no words (named for screen readers), links that open in a new tab, and a camera icon; still compact', /What’s here\?/.test(pop.txt) && pop.links.map(l => l.ai).join() === 'gpt,claude' && pop.links.every(l => l.target === '_blank' && !l.words && /^Ask (ChatGPT|Claude) what is here$/.test(l.label)) && /Take a photo/.test(pop.photo) && /Look around here/.test(pop.txt) && pop.h < 215);   // 3.50.0: + the question field
  ok('…it looked the spot up: the address in English and in Japanese, and the map within 70 m (once)', asked.nomi.includes('en18') && asked.nomi.includes('ja18') && asked.over.length === 1);
  ok('…and says what it found in one short line: 3 things marked, 2 unnamed', /The map marks 3 things here, 2 unnamed\./.test(pop.txt));
  await pg.screenshot({path: OUT + '/whats-here.png', clip: await pg.evaluate(() => { const r = document.querySelector('.leaflet-popup').getBoundingClientRect(); return {x: 0, y: Math.max(0, r.top - 10), width: 390, height: r.height + 40}; })});
  const q = l => decodeURIComponent(l.href.split('?q=')[1] || '');
  const g = q(pop.links[0]), c = q(pop.links[1]);
  console.log(g.slice(0, 900));
  ok('the question carries the spot, the address in both languages, and the unnamed Buddhist temple 40 m away', /35\.2404\d\d, 139\.6078\d\d/.test(g) && /Akiya 1-chome, Yokosuka/.test(g) && /秋谷一丁目/.test(g) && /Buddhist temple with no name on the map, \d\d m (east|south-east)/.test(g) && /秋谷の歴史, information board/.test(g));
  ok('…asks it to look the coordinates up on a map and search by them and the address, in Japanese too, in local lists, routes, directories and local history pages, and to say if nothing reliable turns up', /Use the coordinates to see exactly what is at this spot on a map, and search by them and by the address as well as any name, in Japanese as well as English/.test(g) && /pilgrimage routes, temple, shrine and church directories/.test(g) && /say so rather than guess/.test(g));
  ok('…and to end with a one-place Wander block (by, mode, area named for the neighbourhood, this spot)', /"wander":1,"by":"…","mode":"history","area":\{"name":"Akiya 1-chome","lat":35\.2404\d\d/.test(g) && /"built":"…"/.test(g));
  ok('ChatGPT is asked for photos and a small map in the chat; Claude for plain text, no artifact; the same question otherwise', /small interactive map/.test(g) && /plain text, without building an artifact/.test(c) && !/interactive map/.test(c) && g.split('\n')[0] === c.split('\n')[0]);
  ok('links short enough to open', pop.links.every(l => l.href.length < 6000));
  ok('with no question typed, it still asks what is here, and says a question added at the end comes first', /What is here: the place/.test(g) && /If I add a question of my own at the end of this message, answer that first/.test(g) && !/My question:/.test(g));
  // 3.50.0: an optional question of your own leads
  await pg.fill('.leaflet-popup-content .spot-q', 'Why are there so many small shrines along this coast road?');
  const qa = await pg.evaluate(() => [...document.querySelectorAll('.leaflet-popup-content .spot-ai')].map(a => decodeURIComponent(a.href.split('?q=')[1] || '')));
  console.log(qa[0].slice(0, 700));
  ok('a typed question comes right after the position and is answered first, about the spot or the wider area', qa.every(t => /^I'm standing at 35\.2404\d\d, 139\.6078\d\d.*\nMy question: Why are there so many small shrines along this coast road\?\nAnswer my question first and fully\. It may be about this exact spot or about the wider area/s.test(t)));
  ok('…with the map marks as context, what is here only briefly, length as needed, and the block only if it identified a place', qa.every(t => /Buddhist temple with no name/.test(t) && /also say briefly what is right at this spot/.test(t) && /as long as the question needs/.test(t) && /otherwise leave the block out/.test(t) && !/What is here: the place/.test(t)) && /interactive map/.test(qa[0]) && /plain text/.test(qa[1]));

  // tapping ChatGPT (the tap noted; opening the assistant is the phone's job) then coming back: offer to add its answer
  await pg.evaluate(() => { document.querySelector('.spot-ai[data-ai="gpt"]').addEventListener('click', e => e.preventDefault()); document.querySelector('.spot-ai[data-ai="gpt"]').click(); });
  await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await pg.waitForTimeout(200);
  ok('back from the assistant: “Found out what it is? Add it to my map” over the map', await pg.evaluate(() => !$('#spotPop').hidden && /Found out what it is/.test($('#spotPop').textContent)));
  await pg.evaluate(() => navigator.clipboard.writeText('No block in this answer, just words.'));
  await pg.click('#spotPaste'); await pg.waitForTimeout(200);
  ok('…a clipboard with no block says to tap Copy on the code block first', /Tap Copy on the code block/.test(await pg.textContent('#spotPop')));
  const answer = 'This is Senpuku-ji (泉福寺), a small Jōdo temple… ```json\n' + JSON.stringify({wander: 1, by: 'ChatGPT', mode: 'history', area: {name: 'Akiya 1-chome', lat: AT.lat, lon: AT.lon},
    places: [{id: null, name: 'Senpuku-ji', localName: '泉福寺', furigana:'せんぷくじ', kind: 'Buddhist temple', lat: 35.24024, lon: 139.60825, built: '1590', summary: 'A small temple of the Jōdo school beside the coast road.', seeToday: 'The stone Jizō by the gate.', sources: [{title: 'Yokosuka city', url: 'https://example.org/senpukuji'}], confidence: 'medium'}]}) + '\n```';
  await pg.evaluate(t => navigator.clipboard.writeText(t), answer);
  await pg.click('#spotPaste'); await pg.waitForTimeout(500);
  const added = await pg.evaluate(() => ({pop: $('#spotPop').textContent, it: [...state.items.values()].find(i => i.ai && i.ai.name === 'Senpuku-ji'), guides: loadGuides().map(g => g.area.name + ':' + g.places.length + ':' + guideWriters(g).join())}));
  console.log(JSON.stringify({pop: added.pop, guides: added.guides}));
  ok('…pasting the answer adds the temple to the map as a place, written by ChatGPT', /Added Senpuku-ji at your pin\./.test(added.pop) && !!added.it && added.guides.includes('Akiya 1-chome:1:chatgpt'));
  ok('…its card has the summary and what to look for', await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'Senpuku-ji'); state.expanded.add(it.key); render();
    const el = document.querySelector(`article[data-key="${CSS.escape(it.key)}"]`); return !!el && /small temple of the Jōdo school/.test(el.innerText) && /stone Jizō/.test(el.innerText); }));
  ok('Japanese prompts request readings from both assistants', [g,c].every(t=>t.includes('"furigana":"…"') && t.includes('hiragana')));
  ok('the imported card and My guides show optional readings', await pg.evaluate(()=>{
    guideLibrary();
    const shown = selector=>document.querySelector(selector+' ruby rt')?.textContent === 'せんぷくじ';
    if(!shown('article.card') || !shown('#gList')) return false;
    $('#optFurigana').click();
    const hidden = !shown('article.card') && !shown('#gList');
    $('#optFurigana').click();
    return hidden && shown('article.card') && shown('#gList');
  }));
  // 3.50.1: the answer goes on the pin you dropped, not where the AI or the address lookup put it
  const spotted = await pg.evaluate(a => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'Senpuku-ji'); return {d: Math.round(metres(it, a)), st: store.get('spotAt', null)}; }, AT);
  console.log('Senpuku-ji from the spot:', JSON.stringify(spotted));
  const paste = async (place, at) => { await pg.evaluate(() => { store.set('spotPending', Date.now()); });
    await pg.evaluate(t => navigator.clipboard.writeText(t), '```json\n' + JSON.stringify({wander: 1, by: 'Claude', mode: 'history', area: {name: 'Akiya 1-chome', lat: AT.lat, lon: AT.lon}, places: [place]}) + '\n```');
    await pg.evaluate(() => { $('#spotPop').hidden = false; $('#spotPaste').hidden = false; }); await pg.click('#spotPaste'); await pg.waitForTimeout(300);
    return pg.evaluate(n => ({pop: $('#spotPop').textContent, it: (({lat, lon}) => ({lat, lon}))([...state.items.values()].find(i => i.ai && i.ai.name === n))}), place.name); };
  const far = await paste({name: 'Shōfuku-ji', localName: '正福寺', kind: 'Buddhist temple', lat: AT.lat + .0029, lon: AT.lon, address: '秋谷1丁目', summary: 'A temple.', confidence: 'high'});
  const dFar = await pg.evaluate(([i, a]) => Math.round(metres(i, a)), [far.it, AT]);
  console.log(far.pop, dFar);
  ok('an answer the AI placed 320 m off goes on the pin you dropped, and says so', dFar < 5 && /Added Shōfuku-ji at your pin \(the AI had put it (0\.2 mi|1,0\d\d ft|3\d\d m) away\)/.test(far.pop));
  await pg.waitForTimeout(2500);
  ok('…and the address lookup doesn’t move it off your pin', await pg.evaluate(a => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'Shōfuku-ji'); return metres(it, a) < 5; }, AT));
  const else_ = await paste({name: 'Mount Fuji', kind: 'Mountain', atSpot: false, lat: 35.3606, lon: 138.7274, summary: 'Seen across the bay.'});
  ok('even atSpot false and distant coordinates keep the exact dropped point', /at your pin/.test(else_.pop) &&
    else_.it.lat === spotted.st.lat && else_.it.lon === spotted.st.lon);
  const temple = {name:'Shogyo-in',localName:'正行院',atSpot:false,confidence:'low',address:'神奈川県横須賀市秋谷2-16-2',summary:'Buddhist temple.'};
  const result = await paste(temple);
  console.log(result);
  ok('an address-only answer stays at the pin, even when marked elsewhere', /Added Shogyo-in at your pin/.test(result.pop) &&
    result.it.lat === spotted.st.lat && result.it.lon === spotted.st.lon);
  ok('a nearby guess also uses the exact pin', spotted.d < 2);
  const repaired = await pg.evaluate(async temple=>{
    const area = {name:'Akiya 1-chome',lat:35.240188,lon:139.608529};
    const text = JSON.stringify({wander:1,by:'ChatGPT',mode:'history',area,places:[temple]});
    const list = guidesFresh(), old = list.flatMap(g=>g.places).find(p=>p.name===temple.name);
    Object.assign(old,{lat:null,lon:null,geocoded:'none',located:''});
    await saveGuides(list);
    await importGuide(text);
    if(geocoding) await geocoding;
    const found = loadGuides().flatMap(g=>g.places).filter(p=>p.name===temple.name);
    const it = [...state.items.values()].find(i=>i.ai?.name===temple.name);
    const pin = it && M.pins.get(it.key)?.getLatLng();
    return found.length===1 && found[0].lat===area.lat && found[0].lon===area.lon &&
      pin?.lat===area.lat && pin.lng===area.lon;
  },temple);
  ok('AI guide paste repairs an older missing pin at the original question coordinates', repaired);
  ok('the prompt asks whether the place is the thing at the spot', /"atSpot":true/.test(g) && /"atSpot" true if it is the thing at my spot/.test(g));
  ok('…and the offer is done (not shown again on coming back)', await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); return store.get('spotPending', 0) === 0; }));

  // Photo & ask: the photo, then Send: the share sheet gets the photo and the question (read the sign)
  await pg.evaluate(() => M.drop && M.drop.closePopup()); await pg.waitForTimeout(200);
  await pg.mouse.click(pt.x, pt.y, {button: 'right'}); await pg.waitForTimeout(300); await pg.click('.spot-l'); await pg.waitForTimeout(3500);
  const [chooser] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('.spot-photo')]);
  await chooser.setFiles(require('path').join(__dirname, 'fixtures', require('fs').readdirSync(require('path').join(__dirname, 'fixtures')).find(f => /\.(png|jpe?g)$/.test(f))));
  await pg.waitForTimeout(200);
  ok('a new pin starts with an empty question', await pg.evaluate(() => document.querySelector('.leaflet-popup-content .spot-q').value === ''));
  ok('Photo & ask: the photo shows in the pin with a Send to AI button', await pg.evaluate(() => !document.querySelector('.spot-shot').hidden && !!document.querySelector('.spot-shot img') && document.querySelector('.spot-send').textContent === 'Send to AI'));
  await pg.click('.spot-send'); await pg.waitForTimeout(200);
  const sh = await pg.evaluate(() => window.__shared); console.log(JSON.stringify({files: sh && sh.files, text: sh && sh.text.slice(0, 160)}));
  ok('…Send hands the photo and the question to the share sheet: read and translate any sign, then search further on what it mentions, with the location, in Japanese too', sh && sh.files.length === 1 && /read any sign or inscription in it and translate it/.test(sh.text) && /use what it says as leads \(the place's name, and the people, dates and events it mentions\): search further on them, with the coordinates and address above for context and in Japanese/.test(sh.text) && /Akiya 1-chome/.test(sh.text) && /```json/.test(sh.text));
  ok('…and the offer to add the answer is waiting', await pg.evaluate(() => store.get('spotPending', 0) > 0));
  const clip = await pg.evaluate(() => navigator.clipboard.readText());
  ok('…the question, starting with the coordinates, is copied too, and the pin says to paste it if the app shows only the photo', /^I'm standing at 35\.2404\d\d, 139\.6078\d\d/.test(clip) && /read any sign/.test(clip)
    && /copied too: if the app shows only the photo, paste it in/.test(await pg.textContent('.spot-st')));
  await pg.fill('.leaflet-popup-content .spot-q', 'What does the sign say about who founded it?');
  await pg.click('.spot-send'); await pg.waitForTimeout(200);
  const sq = await pg.evaluate(() => window.__shared.text);
  ok('…with a question typed, the photo goes with your question first, to answer from the sign and the spot', /\nMy question: What does the sign say about who founded it\?\nAnswer my question first/.test(sq) && /I've attached a photo with my question: read any sign/.test(sq) && /otherwise leave the block out/.test(sq));
  await pg.fill('.leaflet-popup-content .spot-q', '');
  // no share sheet with files: the question goes to the clipboard
  await pg.evaluate(() => { navigator.canShare = () => false; }); await pg.click('.spot-send'); await pg.waitForTimeout(200);
  ok('without a share sheet for photos: the question is copied, with what to do', /Question copied/.test(await pg.textContent('.spot-st')) && /read any sign/.test(await pg.evaluate(() => navigator.clipboard.readText())));
  // 3.48.0: What's here? on the dock, in refresh's old place; refresh is a quick button beside Search & display in Settings
  await pg.evaluate(() => { if(M.drop) M.drop.closePopup(); store.set('spotPending', 0); }); await pg.waitForTimeout(200);
  const dock = await pg.evaluate(() => ({ids: [...document.querySelectorAll('.dock > button')].map(b => b.id), here: $('#hereBtn').getAttribute('aria-label'),
    refreshIn: !!document.querySelector('#settings .set-top #refreshBtn') && !document.querySelector('.dock #refreshBtn')}));
  console.log(JSON.stringify(dock));
  ok('the dock has What’s here? where refresh was (after Look, before the AI guide); refresh sits in Settings beside Search & display', dock.ids.join() === 'gpsBtn,lookBtn,hereBtn,guideBtn,settingsBtn,modeBtn' && dock.here === 'What’s here?' && dock.refreshIn);
  asked.nomi.length = 0; asked.over.length = 0;
  await pg.click('#hereBtn'); await pg.waitForTimeout(3500);
  const hp = await pg.evaluate(() => { const p = $('#herePop'); return {shown: !p.hidden, txt: p.innerText, on: $('#hereBtn').getAttribute('aria-expanded'),
    links: [...p.querySelectorAll('.spot-ai')].map(a => ({ai: a.dataset.ai, q: decodeURIComponent(a.href.split('?q=')[1] || '')})), photo: !!p.querySelector('.spot-photo')}; });
  console.log(hp.txt.replace(/\n+/g, ' | '));
  ok('tapping it opens a pop-up for the spot you’re at (its name), with ChatGPT, Claude and the camera, looked up as it opens', hp.shown && hp.on === 'true' && /What’s here\?.*Akiya 1-chome/s.test(hp.txt) && hp.links.map(l => l.ai).join() === 'gpt,claude' && hp.photo
    && asked.nomi.length >= 1 && asked.over.length === 1 && /The map marks 3 things here, 2 unnamed/.test(hp.txt));
  ok('…its question opens with your exact position (the search spot) and the address', hp.links.every(l => /^I'm standing at 35\.240402, 139\.607862, National Highway Route 134, Akiya 1-chome/.test(l.q)));
  await pg.fill('#herePop .spot-q', 'When was this neighbourhood first settled?');
  const hq = await pg.evaluate(() => ({t: $('#herePop .here-h b').innerText, q: [...$('#herePop').querySelectorAll('.spot-ai')].map(a => decodeURIComponent(a.href.split('?q=')[1] || ''))}));
  ok('…a question typed there leads its prompt too, and the title becomes “Ask about here”', hq.t === 'Ask about here' && hq.q.every(t => /\nMy question: When was this neighbourhood first settled\?\n/.test(t)));
  await pg.screenshot({path: OUT + '/whats-here-ask.png', clip: {x: 0, y: 480, width: 390, height: 364}});
  await pg.click('#hereBtn'); await pg.waitForTimeout(100); await pg.click('#hereBtn'); await pg.waitForTimeout(300);
  ok('…kept while it is open, cleared once closed', await pg.evaluate(() => $('#herePop .spot-q').value === '' && /What’s here\?/.test($('#herePop .here-h b').innerText)));
  ok('a long press on the map can’t select text (only the question field can)', await pg.evaluate(() => { const m = getComputedStyle($('#map')); return (m.webkitUserSelect || m.userSelect) === 'none' && getComputedStyle($('#herePop .spot-q')).userSelect !== 'none'; }));
  await pg.screenshot({path: OUT + '/whats-here-dock.png', clip: {x: 0, y: 520, width: 390, height: 324}});
  await pg.mouse.click(200, 300); await pg.waitForTimeout(150);
  ok('…a tap elsewhere closes it', await pg.evaluate(() => $('#herePop').hidden && $('#hereBtn').getAttribute('aria-expanded') === 'false'));
  await pg.click('#hereBtn'); await pg.waitForTimeout(300); await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  ok('…so does Escape, and a second tap on the button', await pg.evaluate(() => $('#herePop').hidden) && (await pg.click('#hereBtn'), await pg.waitForTimeout(200), await pg.click('#hereBtn'), await pg.evaluate(() => $('#herePop').hidden)));

  // ---- What was here before? inside What's here? (the dock's pop-up and a dropped pin): one ChatGPT link (3.67.0) ----
  const histOf = sel => pg.evaluate(sel => { const a = document.querySelector(sel + ' a.spot-past'); return a ? {tag: a.tagName, t: a.target, len: a.href.length, q: decodeURIComponent(a.href.split('?q=')[1] || '')} : null; }, sel);
  await pg.click('#hereBtn'); await pg.waitForTimeout(3500);
  const dh = await histOf('#herePop');
  ok('the dock’s What’s here? has What was here before? beside ChatGPT, Claude and the camera, as one ChatGPT link (no sub-menu)', await pg.evaluate(() => { const b = $('#herePop .spot-row a.spot-past'); return !!b && /What was here before\?/.test(b.textContent) && !document.querySelector('#herePop .spot-hist, #herePop .spot-back'); })
    && dh.tag === 'A' && dh.t === '_blank' && dh.len < 6000);
  console.log(dh.q.slice(0, 900));
  ok('…its question is about this spot: position, address in both spellings, area, landmarks as clues', /^WHAT WAS HERE BEFORE\?\nThe spot I’m exploring at 35\.240402, 139\.607862, National Highway Route 134, Akiya 1-chome.*local spelling: 国道134号, 秋谷一丁目/s.test(dh.q) && /Nearby, as orientation clues only: .*unnamed Buddhist temple, 40 m/.test(dh.q));
  ok('…in Japan: written in English, but Japanese sources searched first and English articles second, original names kept', /Write in English\./.test(dh.q) && /Search in Japanese first if local here/.test(dh.q) && /English-language articles come second/.test(dh.q) && /Translate the findings into English and preserve original names/.test(dh.q) && /or their local equivalents/.test(dh.q));
  ok('…the owner’s combined prompt: thorough research, brief writing, the five parts only where found, neighbours too, accuracy rules, no map block', /Research thoroughly and follow every promising lead, but write briefly: aim for about 500–800 words/.test(dh.q)
    && /only the parts you found something for/.test(dh.q) && /1\. The find:/.test(dh.q) && /2\. At a glance:/.test(dh.q) && /3\. This building and its occupants:/.test(dh.q) && /4\. Neighbours and lost places: start with the same building and the storefronts on either side/.test(dh.q) && /5\. Then and now:/.test(dh.q)
    && /whether gone or still there/.test(dh.q) && /Never invent businesses, dates, photos or sources/.test(dh.q) && /don't identify private residents/.test(dh.q) && !/```json|"wander"|Buildings & Land|Through the Decades/.test(dh.q));
  await pg.screenshot({path: OUT + '/whats-here-before.png', clip: {x: 0, y: 440, width: 390, height: 404}});
  // GPS moving while the pop-up is open (or exploring elsewhere) never replaces the spot it was opened for
  await pg.evaluate(() => { state.pos = {lat: 35.68, lon: 139.76}; document.querySelector('#herePop a.spot-past').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); });
  ok('…a later GPS position doesn’t replace the spot the pop-up was opened for', /at 35\.240402, 139\.607862/.test((await histOf('#herePop')).q));
  await pg.evaluate(a => { state.pos = {lat: a.lat, lon: a.lon}; }, AT);
  // a tap opens ChatGPT (the link, set before the tap)
  await pg.evaluate(() => { window.__opened = null; addEventListener('click', e => { const a = e.target.closest('a.spot-past'); if(a){ window.__opened = a.href; e.preventDefault(); } }, {once: true}); });
  await pg.click('#herePop a.spot-past');
  const openedUrl = await pg.evaluate(() => window.__opened || '');
  ok('…a tap opens ChatGPT with that question at once', /^https:\/\/chatgpt\.com\/\?q=WHAT%20WAS%20HERE%20BEFORE/.test(openedUrl));
  ok('…by keyboard it is an ordinary link (focusable, Enter follows it)', await pg.evaluate(() => { const a = $('#herePop a.spot-past'); a.focus(); return document.activeElement === a && !!a.href; }));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  // a dropped pin: unnamed, coordinates only until its lookup answers; a later pin never takes an older answer
  await pg.evaluate(() => M.drop && M.drop.closePopup()); nomiDelay = 4000;
  const ptAt = (dl = 0) => pg.evaluate(([a, dl]) => { M.map.setView([a.lat, a.lon], 17, {animate: false}); const p = M.map.latLngToContainerPoint([a.lat + dl, a.lon + dl]), r = document.getElementById('map').getBoundingClientRect(); return {x: r.x + p.x, y: r.y + p.y}; }, [AT, dl]);
  let pq = await ptAt(); await pg.mouse.click(pq.x, pq.y, {button: 'right'}); await pg.waitForTimeout(300); await pg.click('.leaflet-popup-content .spot-l'); await pg.waitForTimeout(400);
  const ph = await histOf('.leaflet-popup-content');
  ok('a dropped pin: What was here before? right away, with the pin’s coordinates only while its address is still being looked up', ph && /^WHAT WAS HERE BEFORE\?\nThe spot where I dropped a map pin at 35\.2404\d\d, 139\.6078\d\d, in Akiya 1-chome, Yokosuka, Japan\. /.test(ph.q) && !/National Highway|Slow Street/.test(ph.q) && /Identify the country and local languages at these exact coordinates/.test(ph.q) && /Translate the findings into English/.test(ph.q));
  await pg.screenshot({path: OUT + '/drop-pin-before.png', clip: await pg.evaluate(() => { const r = document.querySelector('.leaflet-popup').getBoundingClientRect(); return {x: 0, y: Math.max(0, r.top - 10), width: 390, height: r.height + 40}; })});
  ok('…on screen inside the map', await pg.evaluate(() => { const r = document.querySelector('.leaflet-popup a.spot-past').getBoundingClientRect(), map = $('#map').getBoundingClientRect(); return r.top >= map.top && r.bottom <= map.bottom; }));
  await pg.evaluate(() => M.drop && M.drop.closePopup()); await pg.waitForTimeout(100);
  nomiDelay = 0;
  await pg.evaluate(a => dropPin(L.latLng(a.lat + .0006, a.lon + .0006)), AT); await pg.waitForTimeout(300);   // (a second right-click this soon reads as a double tap)
  await pg.click('.leaflet-popup-content .spot-l'); await pg.waitForTimeout(5400);   // the first pin's slow answer arrives meanwhile
  const ph2 = await histOf('.leaflet-popup-content');
  ok('…a second pin elsewhere asks about its own spot, and the first pin’s late answer doesn’t land on it', ph2 && /at 35\.241002, 139\.608462/.test(ph2.q) && /Akiya 1-chome/.test(ph2.q) && !/Slow Street/.test(ph2.q));
  ok('…and its ordinary What’s here? question is unchanged (still the map block)', await pg.evaluate(() => /"wander":1/.test(decodeURIComponent(document.querySelector('.leaflet-popup-content .spot-ai').href))));
  const gen0 = await pg.evaluate(() => state.gen);
  await pg.click('#settingsBtn'); await pg.waitForTimeout(400); await pg.click('#refreshBtn'); await pg.waitForTimeout(700);
  ok('Settings’ refresh button searches again and closes Settings so you see it', await pg.evaluate(g => state.gen > g && !$('#settings').open, gen0));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
