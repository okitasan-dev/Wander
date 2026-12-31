/* Wander version: major.minor.patch — major for big changes, minor for medium, patch for small.
   When it changes, also update ?v= on the common.js script tags in index.html and place.html, and APP in sw.js. */
const WANDER_VERSION = '3.91.1';

/* Wander: helpers shared by index.html and place.html.
   Pages must define `state.userLang` (the reader's language) before calling fmtNum or translateLink. */
"use strict";

/* ---------- text ---------- */
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const cap = s => s ? s.charAt(0).toUpperCase()+s.slice(1) : s;

/* ---------- units (imperial display) ---------- */
const FT = 3.28084;
function fmtDist(m){ const ft = m*FT, mi = m/1609.344;
  return ft<1000 ? Math.round(ft/10)*10+' ft' : mi.toFixed(mi<10?1:0)+' mi'; }
/* Convert a metric quantity to imperial for display; imperial units pass through. */
function toImperial(n, u){
  if(u==='m') return {n:n*FT, u:'ft'};
  if(u==='km²') return {n:n*0.386102, u:'sq mi'};
  if(u==='ha') return {n:n*2.47105, u:'acres'};
  if(u==='m²') return n>=4046.86 ? {n:n/4046.86, u:'acres'} : {n:n*10.7639, u:'sq ft'};
  return {n, u};
}

/* ---------- language names, trimming, fetch ---------- */
let langNames; try{ langNames = new Intl.DisplayNames(['en'],{type:'language'}); }catch(e){ langNames=null; }
const langName = l => { try{ return (langNames && langNames.of(l)) || l; }catch(e){ return l; } };
function trimText(s, n){
  s = (s||'').trim(); if(s.length<=n) return s;
  const slice = s.slice(0,n); let idx=-1;
  for(const p of ['. ','。','！','？','! ','? ','۔ ','। ']){ idx=Math.max(idx, slice.lastIndexOf(p)); }
  return idx > n*0.4 ? slice.slice(0,idx+1) : slice.replace(/\s+\S*$/,'')+'…';
}
async function fetchJSON(url, ms=15000, signal, cache="default", decode=null, onHttpError=null){
  const c=new AbortController(); const t=setTimeout(()=>c.abort(), ms);
  const abort = () => c.abort();
  if(signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, {once:true});
  try{
    const r=await fetch(url,{signal:c.signal,cache});
    if(!r.ok){
      if(onHttpError) await onHttpError(r);
      throw Object.assign(new Error('HTTP '+r.status), {retryAfter:r.headers?.get('Retry-After')});
    }
    return await (decode ? decode(r) : r.json());
  }
  finally{ clearTimeout(t); signal?.removeEventListener('abort', abort); }
}

/* ---------- Wikidata factoids ---------- */
function fmtTime(t, prec){
  const m = /^([+-]?)(\d+)-/.exec(t||''); if(!m) return null;
  let y = parseInt(m[2],10); const bce = m[1]==='-'; const suf = bce?' BCE':'';
  prec = parseInt(prec,10);
  if(prec>=9) return y+suf;
  if(prec===8) return (Math.floor(y/10)*10)+'s'+suf;
  if(prec===7){ const c=Math.ceil(y/100)||1; const o=(c%100>10&&c%100<14)?'th':({1:'st',2:'nd',3:'rd'}[c%10]||'th'); return c+o+' century'+suf; }
  return null;
}

/* ---------- page language ---------- */
/* Browsers offer to translate a page based on its declared language (<html lang>). When most of what is on
   screen is in the local language (Japanese in Kyoto, say), declare that, so the browser's translator is offered.
   Wander's own buttons and labels sit under <body lang="en">; content passages carry their own lang attributes. */
function updatePageLang(root, readerLang){
  const weight = {ja:2.5, zh:2.5, ko:2}, counts = {}; let total = 0;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for(let n; (n = walk.nextNode());){
    const t = n.nodeValue.trim(), el = n.parentElement; if(!t || !el || el.closest('[hidden],script,style')) continue;
    const owner = el.closest('[lang]'), l = ((owner && owner !== document.documentElement && owner.lang) || 'en').split('-')[0].toLowerCase();
    const c = t.length * (weight[l] || 1); counts[l] = (counts[l] || 0) + c; total += c;
  }
  const ranked = Object.entries(counts).sort((a,b)=>b[1]-a[1]); if(!ranked.length) return;
  const other = ranked.find(([l])=>l !== readerLang);
  const pick = other && other[1]/total >= .4 ? other[0] : ranked[0][0];
  if(document.documentElement.lang !== pick) document.documentElement.lang = pick;
}

/* ---------- Google Maps ---------- */
/* Opens Google Maps (the app if installed) with a pin dropped on the exact spot */
const mapsURL = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${(+lat).toFixed(6)},${(+lon).toFixed(6)}`;

/* ---------- Wikipedia ---------- */
function wikiURL(lang, params){
  return `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({format:'json', formatversion:'2', origin:'*', ...params});
}

async function extractsFor(lang, titles, chars){
  const out = {};
  for(let i=0;i<titles.length;i+=20){
    const batch = titles.slice(i,i+20);
    const d = await fetchJSON(wikiURL(lang, {action:'query', titles:batch.join('|'), redirects:'1', prop:'extracts|info|pageimages',
      exintro:'1', explaintext:'1', exlimit:'20', inprop:'url', piprop:'thumbnail', pithumbsize:'250', pilimit:'20'}));
    const map = {}; batch.forEach(t=>map[t]=t);
    (d.query?.normalized||[]).forEach(n=>{ for(const k in map) if(map[k]===n.from) map[k]=n.to; });
    (d.query?.redirects||[]).forEach(n=>{ for(const k in map) if(map[k]===n.from) map[k]=n.to; });
    const pages = {}; (d.query?.pages||[]).forEach(p=>{ if(!p.missing) pages[p.title]=p; });
    for(const k in map){ const p=pages[map[k]]; if(p) out[k]={title:p.title, extract:p.extract||'', url:p.fullurl, thumb:p.thumbnail?.source}; }
  }
  return out;
}

function translateLink(lang, title){
  const host = lang.replace(/-/g,'--') + '-wikipedia-org.translate.goog';
  return `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g,'_'))}?_x_tr_sl=${lang}&_x_tr_tl=${state.userLang}&_x_tr_hl=${state.userLang}`;
}

/* ---------- Wikidata queries, numbers and history timelines ---------- */
const sparql = q => fetchJSON('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(q), 25000).then(d=>d.results.bindings);
const UNITS = {Q712226:'km²', Q25343:'m²', Q35852:'ha', Q232291:'sq mi', Q11573:'m', Q3710:'ft', Q81292:'acres'};
const unitOf = uri => UNITS[(uri||'').split('/').pop()] || '';
const isQ = s => /^Q\d+$/.test(s||'');
function fmtNum(n, compact){
  try{ return new Intl.NumberFormat(state.userLang, compact && n>=1e6 ? {notation:'compact', compactDisplay:'long', maximumSignificantDigits:3} : {maximumFractionDigits: n<100?1:0}).format(n); }
  catch(e){ return String(Math.round(n)); }
}
const HIST_RE = /histor|geschicht|storia|dějiny|dejiny|dzieje|tarih|歴史|历史|歷史|沿革|역사|lịch sử|ιστορ|истори|істор|geschiedenis|sejarah|ประวัติ|تاريخ|היסטוריה|povijest|istorija|zgodovina|történet/i;
function historySection(text){
  const lines = text.split('\n'); const out=[]; let inHist=false, level=0;
  for(const ln of lines){
    const m = /^(=+)\s*(.*?)\s*=+\s*$/.exec(ln);
    if(m){ const lv=m[1].length; if(inHist && lv<=level) break; if(!inHist && HIST_RE.test(m[2])){ inHist=true; level=lv; } continue; }
    if(inHist) out.push(ln);
  }
  return out.join(' ').trim();
}
/* ---------- The earliest peoples and the place's name, from the article's own sections ---------- */
// Section headings about Indigenous peoples and prehistory, and about the name, in the languages Wander reads
const EARLY_RE = /indigen|aborigin|first nations|first peoples|native americans?|native peoples?|native inhabitants|original inhabitants|first inhabitants|early inhabitants|pre-?columbian|pre-?colonial|pre-?contact|pre-?hispanic|pre-?european|pre-?settlement|prehistor|^early (?:history|settlement|peoples?)$|^before (?:the )?(?:europeans?|spaniards|spanish|british|colonists|colonization|colonisation|settlement)|māori|maori|ainu|urgeschicht|vorgeschicht|frühgeschicht|préhistoire|protohistoire|prehistoria|prehispán|precolomb|preistoria|pré-história|pré-colonial|prehistorie|oergeschiedenis|先史|原始|縄文|史前|선사|доистор|первобыт/i;
const NAME_RE = /etymolog|toponym|^names?$|^naming$|^the name$|origin of the name|name origin|namensherkunft|^name und |^nom$|toponymie|origine du nom|toponimia|^nombre$|toponimo|origine del nome|^nome$|toponímia|^naam$|^herkomst van de naam|地名|名称|名稱|由来|語源|지명|топоним|назван/i;
// Opening history paragraphs that are about the first peoples (used when no section has its own heading)
const EARLY_TEXT_RE = /indigenous|aborigin|first nations|native american|tribe|tribal|inhabited by|originally home to|ancestral|prehistor|archaeolog|hunter-gatherer|years ago|\bBCE?\b|neolithic|mesolithic|palaeolithic|paleolithic|bronze age|iron age|paleo-?indian|jōmon|jomon|ainu|māori|maori|ureinwohner|indigène|autochtone|indígena|originari/i;
/* Text of the first section whose heading matches re (with its subsections), as paragraphs */
function sectionText(text, re){
  const out = []; let inSec = false, level = 0, head = '';
  for(const ln of String(text || '').split('\n')){
    const m = /^(=+)\s*(.*?)\s*=+\s*$/.exec(ln);
    if(m){ const lv = m[1].length; if(inSec && lv <= level) break; if(!inSec && re.test(m[2])){ inSec = true; level = lv; head = m[2]; } continue; }
    if(inSec && ln.trim()) out.push(ln.trim());
  }
  return out.length ? {head, paras: out} : null;
}
/* A few opening sentences, at most n characters */
const leadSentences = (paras, k, n) => trimText(sentences(paras.join(' ')).slice(0, k).join(' '), n);
const longEnough = (t, n) => t.length >= (/[぀-ヿ一-鿿가-힯]/.test(t) ? n / 3 : n);   // Chinese, Japanese and Korean say more per character
/* The earliest peoples here: a section of their own, or the history section's opening paragraph when it is about them */
function earlyPeoples(text){
  const s = sectionText(text, EARLY_RE);
  if(s){ const t = leadSentences(s.paras, 4, 700); if(longEnough(t, 60)) return {head: s.head, text: t}; }
  const h = sectionText(text, HIST_RE);
  if(h && h.paras[0] && EARLY_TEXT_RE.test(h.paras[0])){ const t = leadSentences([h.paras[0]], 3, 600); if(longEnough(t, 60)) return {head: h.head, text: t}; }
  return null;
}
/* Where the name comes from */
function nameOrigin(text){
  const s = sectionText(text, NAME_RE); if(!s) return null;
  const t = leadSentences(s.paras, 3, 500); return longEnough(t, 40) ? {head: s.head, text: t} : null;
}
/* Wikidata's native-language and official names (P1705, P1448) in the place's Indigenous or older languages, as facts:
   [["Name in Māori", "Tāmaki Makaurau"], …]. Wikidata's ordinary labels in these languages are mostly translations
   of the modern name (a Navajo label for New York), so only these two properties count. */
const ORIG_LANGS = new Set(('mi haw sm to fj ty rap mh ch ain ryu se smn sms sma smj sjd kl iu ike ikt cr crk oj ojb otw moe mic chr nv lkt dak hai lut tli ik esu ale '
  + 'nah yua qu quz ay gn arn gd ga cy kw gv br eu').split(' '));
function origNameFacts(names, skip){   // skip: names already shown (titles)
  const seen = new Set(), drop = new Set((skip || []).map(x => String(x || '').toLowerCase())), out = [];
  for(const n of names){
    const lang = String(n.lang || '').toLowerCase(), base = lang.split('-')[0], v = String(n.v || '').trim();
    if(!v || !ORIG_LANGS.has(base) || seen.has(base) || drop.has(v.toLowerCase())) continue;
    seen.add(base); out.push(['Name in ' + langName(base), esc(v)]);
  }
  return out.slice(0, 3);
}
let SENT_RE = null;
try{ SENT_RE = new RegExp('(?<=[.!?])\\s+(?=[A-ZÀ-ÖØ-Þ0-9"“‘(\\u0370-\\u03FF\\u0400-\\u04FF\\u0590-\\u05FF\\u0600-\\u06FF])|(?<=[。！？])'); }catch(e){}
function sentences(t){
  t = t.replace(/\s+/g,' ').trim(); if(!t) return [];
  let parts = SENT_RE ? t.split(SENT_RE) : (t.match(/[^.!?。！？]+[.!?。！？]*/g) || []);
  const out = [];
  for(const p of parts.map(s=>s.trim()).filter(Boolean)){
    const prev = out[out.length-1];
    if(prev && /(?:^|\s)(St|Dr|Mt|Mr|Mrs|Ms|Jr|Sr|ca|c|Ft|No|vs|Ste|Sta|Sto|Hl|hl|bzw|z\.B|u\.a|e\.g|i\.e|[A-Z])\.$/.test(prev)) out[out.length-1] = prev+' '+p;
    else out.push(p);
  }
  return out;
}
function yearOf(s){
  let m;
  // deep time: "c. 15 million years ago", "2.6 Ma", "12,000 years ago", "約1万年前" (y counts back from now, so it sorts before any calendar year)
  if((m = /(\d+(?:[.,]\d+)?)\s*(billion|million|thousand)\s+years?\b/i.exec(s)) || (m = /(\d+(?:\.\d+)?)\s*(Ga|Ma|ka|mya)\b/.exec(s))){
    const mult = {billion: 1e9, ga: 1e9, million: 1e6, ma: 1e6, mya: 1e6, thousand: 1e3, ka: 1e3}[m[2].toLowerCase()], n = parseFloat(m[1].replace(',', '.'));
    if(isFinite(n)) return {y: Math.round(new Date().getFullYear() - n * mult), label: `${m[1]} ${mult >= 1e9 ? 'billion' : mult >= 1e6 ? 'million' : 'thousand'} years ago`};
  }
  if((m = /(\d{1,3}(?:,\d{3})+|\d{5,})\s+years?\s+ago/i.exec(s))){ const n = +m[1].replace(/,/g, ''); return {y: new Date().getFullYear() - n, label: `${m[1]} years ago`}; }
  if((m = /(\d+(?:\.\d+)?)\s*(億|万)年前/.exec(s))){ const n = parseFloat(m[1]) * (m[2] === '億' ? 1e8 : 1e4); return {y: Math.round(new Date().getFullYear() - n), label: m[0]}; }
  if((m = /紀元前\s*(\d{1,4})\s*年/.exec(s)) || (m = /公元前\s*(\d{1,4})\s*年/.exec(s))) return {y:-m[1], label:m[1]+' BC'};
  if((m = /(?:^|[^\d])(\d{3,4})\s*年/.exec(s))) return {y:+m[1], label:m[1]};
  if((m = /\b(\d{1,4})\s*(?:BCE|BC|v\. ?Chr\.|av\. J\.-C\.|a\. ?C\.|a\.C\.|до н\. ?э\.|п\.н\.е\.|př\. n\. l\.)/.exec(s))) return {y:-m[1], label:m[1]+' BC'};
  // 3.68.2 (the owner: "a $1500 loan" became the year 1500): not after a currency sign or #, and not a count or measure
  // ("1500 acres", "a 1200-seat theatre"); the search goes on to a real year later in the sentence
  if((m = /(?:^|[^\d.,\/:\-–$£€¥₩#])(1[0-9]{3}|20[0-2][0-9])(?![\d])(?!\s*-?\s*(?:dollars?|yen|euros?|pounds?|francs?|marks?|lire|pesos?|acres?|hectares?|ha|feet|foot|ft|met(?:re|er)s?|m|km|kilomet(?:re|er)s?|miles?|mi|yards?|sq|square|tons?|tonnes?|kg|lbs?|people|persons?|residents|inhabitants|workers|employees|members|students|pupils|soldiers|troops|men|women|children|families|seats?|rooms?|beds?|homes|houses|units|cars|copies|visitors|spectators|graves|burials|trees|signatures|votes)\b)(s?)(?![\d])/i.exec(s))) return {y:+m[1], label:m[1]+m[2]};
  if((m = /\b(?:in|In|im|Im|en|En|em|Em|nel|Nel|w|W|в|В|AD|CE|anno|Anno)\s+(\d{3})(?![\d])/.exec(s))) return {y:+m[1], label:m[1]};
  if((m = /\b(\d{1,2})(?:th|st|nd|rd)\s+century/i.exec(s))) return {y:m[1]*100-50, label:m[1]+(['th','st','nd','rd'][(m[1]%100>10&&m[1]%100<14)?0:(m[1]%10<4?m[1]%10:0)])+' c.'};
  return null;
}
function timeline(text, n=5){
  const pick = src => {
    const cjk = /[぀-ヿ一-鿿가-힯]/;
    const seen = new Set(), rows = [];
    for(const s of sentences(src)){
      const L = s.length, isC = cjk.test(s);
      if(isC ? (L<12 || L>170) : (L<40 || L>320)) continue;
      const y = yearOf(s); if(!y || seen.has(y.y)) continue;
      seen.add(y.y); rows.push({...y, s}); if(rows.length>=80) break;
    }
    rows.sort((a,b)=>a.y-b.y);
    if(rows.length<=n) return rows;
    const out=[]; for(let i=0;i<n;i++){ const r=rows[Math.round(i*(rows.length-1)/(n-1))]; if(!out.includes(r)) out.push(r); }
    return out;
  };
  let src = historySection(text);
  const early = sectionText(text, EARLY_RE), flat = t => t.replace(/\s+/g, ' ');
  if(early){ const e = early.paras.join(' '); if(!flat(src).includes(flat(e).slice(0, 120))) src = e + ' ' + src; }
  let rows = pick(src);
  if(rows.length<3) rows = pick(text.replace(/^=+.*=+\s*$/gm,' '));
  return rows;
}
async function fullText(lang, title){
  const d = await fetchJSON(wikiURL(lang, {action:'query', prop:'extracts', explaintext:'1', exsectionformat:'wiki', redirects:'1', titles:title}), 20000);
  return (d.query && d.query.pages && d.query.pages[0] && d.query.pages[0].extract) || '';
}

/* ---------- Wikidata names linked to their Wikipedia articles ---------- */
/* Names from Wikidata (people who died or are buried here, architects, works set here…) are drawn as
   <span class="wdn" data-q="Q…">. After each redraw, linkWdNames looks up the articles of the ones it hasn't seen,
   in one small query, and turns each into a link that opens the article panel: the reader's language, else English.
   The facts never wait for this; the answers are remembered for the visit. */
const wdName = (iri, html) => { const q = String(iri || '').split('/').pop(); return /^Q\d+$/.test(q) ? `<span class="wdn" data-q="${q}">${html}</span>` : html; };
const WDN = {got: new Map(), asked: new Set()};
function linkWdNames(root = document){
  const ul = (typeof state !== 'undefined' && state.userLang) || 'en', need = new Set();
  for(const el of root.querySelectorAll('span.wdn[data-q]')){
    const k = ul + '|' + el.dataset.q;
    if(!WDN.got.has(k)){ if(!WDN.asked.has(k)) need.add(el.dataset.q); continue; }
    const a = WDN.got.get(k); el.removeAttribute('data-q'); if(!a) continue;
    const link = document.createElement('a'); link.className = 'wl'; link.href = a.href; link.dataset.lang = a.lang; link.dataset.title = a.title;
    link.innerHTML = el.innerHTML; el.replaceWith(link);
  }
  if(!need.size) return;
  const ids = [...need].slice(0, 100); ids.forEach(q => WDN.asked.add(ul + '|' + q));
  sparql(`SELECT ?x ?u ?e WHERE { VALUES ?x { ${ids.map(q => 'wd:' + q).join(' ')} }
    OPTIONAL { ?u schema:about ?x; schema:isPartOf <https://${ul}.wikipedia.org/>. } OPTIONAL { ?e schema:about ?x; schema:isPartOf <https://en.wikipedia.org/>. } }`)
    .then(rows => {
      const by = new Map(rows.map(r => [r.x.value.split('/').pop(), r]));
      for(const q of ids){
        const r = by.get(q), a = r && (r.u || r.e), m = a && /^https:\/\/([a-z0-9-]+)\.wikipedia\.org\/wiki\/(.+)$/.exec(a.value);
        let title = null; if(m) try{ title = decodeURIComponent(m[2]).replace(/_/g, ' '); }catch(e){}
        WDN.got.set(ul + '|' + q, title ? {href: a.value, lang: m[1], title} : null);
      }
      linkWdNames(document);
    })
    .catch(() => ids.forEach(q => WDN.got.set(ul + '|' + q, null)));   // no links this visit rather than asking again on every redraw
}

/* ---------- "Did you know" factoids from Wikidata ---------- */
const joinAnd = L => L.length < 2 ? (L[0]||'') : L.slice(0,-1).join(', ') + ' and ' + L[L.length-1];
/* One query per place: each part picks the best-known few items (by number of Wikipedia editions). */
function qFactoids(q, kind, ul){
  const top = (rel, pred) => `{ SELECT ("${rel}" AS ?rel) ?x ?links WHERE { ?x ${pred} wd:${q}; wikibase:sitelinks ?links. FILTER(?links > 0) } ORDER BY DESC(?links) LIMIT 3 }`;
  const count = (rel, pred) => `{ SELECT ("${rel}#" AS ?rel) (COUNT(DISTINCT ?x) AS ?n) WHERE { ?x ${pred} wd:${q} } }`;
  const parts = [
    top('set', 'wdt:P840'), count('set', 'wdt:P840'),          // works set here
    top('film', 'wdt:P915'), count('film', 'wdt:P915'),        // filmed here
    top('named', 'wdt:P138'),                                   // named after this place
    `{ SELECT ("event" AS ?rel) ?x ?links (MIN(?t) AS ?date) WHERE { ?x wdt:P276 wd:${q}; wdt:P585 ?t; wikibase:sitelinks ?links. FILTER(?links > 1) } GROUP BY ?x ?links ORDER BY DESC(?links) LIMIT 3 }`,
    `{ SELECT ("depict" AS ?rel) ?x ?links (SAMPLE(?c) AS ?by) WHERE { ?x wdt:P180 wd:${q}; wdt:P170 ?c; wikibase:sitelinks ?links. FILTER(?links > 0) } GROUP BY ?x ?links ORDER BY DESC(?links) LIMIT 3 }`
  ];
  if(kind==='area') parts.push(
    `{ SELECT ("oldest" AS ?rel) ?x ?date ?prec WHERE { ?x wdt:P131 wd:${q}; wdt:P625 []; p:P571/psv:P571 [ wikibase:timeValue ?date; wikibase:timePrecision ?prec ]. FILTER(?prec >= 7) } ORDER BY ?date LIMIT 1 }`,
    `{ SELECT ("tallest" AS ?rel) ?x ?amt ?unit WHERE { ?x wdt:P131 wd:${q}; wdt:P625 []; p:P2048/psv:P2048 [ wikibase:quantityAmount ?amt; wikibase:quantityUnit ?unit ]. } ORDER BY DESC(?amt) LIMIT 1 }`,
    `{ SELECT ("heritage#" AS ?rel) (COUNT(DISTINCT ?x) AS ?n) WHERE { ?x wdt:P131 wd:${q}; wdt:P1435 []. } }`);
  else parts.push(
    top('lived', 'wdt:P551'),                                  // residents
    top('buried', 'wdt:P119'), count('buried', 'wdt:P119'),    // burials
    top('died', 'wdt:P20'),                                    // died here
    `{ SELECT ("home" AS ?rel) ?x ?links WHERE { wd:${q} wdt:P466 ?x. ?x wikibase:sitelinks ?links. } ORDER BY DESC(?links) LIMIT 3 }`);   // occupants
  return `SELECT ?rel ?x ?xLabel ?links ?n ?date ?prec ?amt ?unit ?by ?byLabel WHERE {
    ${parts.join('\n    UNION ')}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "${ul},en". } }`;
}
/* Turn factoid rows into short sentences (HTML). */
function factoidList(rows, self){
  const by = {}, real = v => v && !isQ(v) && !/^https?:/.test(v);
  const same = v => self && (v.toLowerCase()===self.toLowerCase() || v.toLowerCase().startsWith(self.toLowerCase()+' ('));
  for(const r of rows) (by[r.rel.value] = by[r.rel.value] || []).push(r);
  const items = rel => { const seen = new Set(); return (by[rel]||[]).filter(r=>r.xLabel && real(r.xLabel.value) && !(rel==='named' && same(r.xLabel.value)))
    .sort((a,b)=>(+(b.links||{}).value||0)-(+(a.links||{}).value||0)).filter(r=>!seen.has(r.xLabel.value) && seen.add(r.xLabel.value)); };
  const count = rel => { const r = (by[rel+'#']||[])[0]; return r && r.n ? +r.n.value : 0; };
  const work = s => `<i>${esc(s)}</i>`, out = [], nm = r => wdName(r.x && r.x.value, esc(r.xLabel.value));   // names link to their articles once linkWdNames finds them
  const list = (rel, fmt, one, many) => { const L = items(rel); if(!L.length) return; const n = count(rel), l = joinAnd(L.map(fmt)); out.push(n > L.length ? many(fmtNum(n), l) : one(l)); };
  list('set', r=>wdName(r.x.value, work(r.xLabel.value)), l=>`The setting of ${l}.`, (n,l)=>`The setting of ${n} books, films and other works, including ${l}.`);
  list('film', r=>wdName(r.x.value, work(r.xLabel.value)), l=>`A filming location for ${l}.`, (n,l)=>`A filming location for ${n} films and shows, including ${l}.`);
  list('event', r=>{ const y = r.date ? fmtTime(r.date.value, 9) : ''; return nm(r) + (y && !r.xLabel.value.includes(y) ? ` (${esc(y)})` : ''); }, l=>`Scene of ${l}.`);
  list('depict', r=>wdName(r.x.value, work(r.xLabel.value)) + (r.byLabel && real(r.byLabel.value) ? ` by ${wdName(r.by && r.by.value, esc(r.byLabel.value))}` : ''), l=>`Pictured in ${l}.`);
  list('lived', nm, l=>`Once home to ${l}.`);
  list('home', nm, l=>`Home to ${l}.`);
  list('buried', nm, l=>`The final resting place of ${l}.`, (n,l)=>`The final resting place of ${n} notable people, including ${l}.`);
  list('died', nm, l=>`Where ${l} died.`);
  list('named', nm, l=>`Gave its name to ${l}.`);
  const old = items('oldest')[0];
  if(old && yearNum(old.date.value) <= new Date().getFullYear() - 75){ const y = fmtTime(old.date.value, old.prec && old.prec.value); if(y) out.push(`Among its oldest landmarks is ${nm(old)}, from ${esc(y)}.`); }
  const tall = items('tallest')[0];
  if(tall && tall.amt){ const q = toImperial(+tall.amt.value, unitOf(tall.unit && tall.unit.value)); if(q.u==='ft') out.push(`Among its tallest structures is ${nm(tall)}, at ${esc(fmtNum(q.n))} ft.`); }
  const her = count('heritage');
  if(her >= 3) out.push(`At least ${esc(fmtNum(her))} heritage-listed places lie within its borders.`);
  return out;
}
const factoidsHTML = F => F && F.length ? `<h4>Did you know</h4><ul class="factoids">${F.map(f=>`<li>${f}</li>`).join('')}</ul>` : '';

/* ---------- Per-place fact sheet (loaded when "More" is tapped) ---------- */
const yearNum = t => { const m = /^([+-]?)(\d+)-/.exec(t||''); return m ? (m[1]==='-' ? -m[2] : +m[2]) : null; };
function qPlace(q, ul){
  return `SELECT ?kind ?pid ?val ?valLabel ?name ?amt ?unit ?time ?prec WHERE {
    { BIND("v" AS ?kind)
      VALUES ?pid { wd:P31 wd:P84 wd:P149 wd:P1435 wd:P138 wd:P417 wd:P140 wd:P112 wd:P170 wd:P547 wd:P186 wd:P361 wd:P88 wd:P127 }
      ?pid wikibase:directClaim ?wdt. wd:${q} ?wdt ?val. FILTER(isIRI(?val)) }
    UNION
    { BIND("n" AS ?kind)
      VALUES ?pid { wd:P571 wd:P1619 wd:P3999 wd:P576 wd:P2048 wd:P1101 wd:P1174 wd:P2049 }
      ?pid wikibase:claim ?p; wikibase:statementValue ?psv.
      wd:${q} ?p ?st. ?st ?psv ?node. ?st wikibase:rank ?r. FILTER(?r != wikibase:DeprecatedRank)
      OPTIONAL { ?node wikibase:timeValue ?time; wikibase:timePrecision ?prec }
      OPTIONAL { ?node wikibase:quantityAmount ?amt; wikibase:quantityUnit ?unit } }
    UNION
    { BIND("o" AS ?kind) VALUES ?pid { wd:P1705 wd:P1448 }
      ?pid wikibase:directClaim ?wdt. wd:${q} ?wdt ?name. FILTER(isLiteral(?name)) }
    UNION
    { BIND("e" AS ?kind) BIND(wd:P793 AS ?pid)
      wd:${q} p:P793 ?st. ?st ps:P793 ?val.
      OPTIONAL { ?st pqv:P585 ?tn. ?tn wikibase:timeValue ?time; wikibase:timePrecision ?prec } }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "${ul},en". }
  } LIMIT 300`;
}
function placeFacts(rows, m){
  const by = {};
  for(const r of rows){ const pid = r.pid.value.split('/').pop(); (by[pid] = by[pid] || []).push(r); }
  const labels = pid => [...new Set((by[pid]||[]).filter(r=>r.kind.value==='v').map(r=>r.valLabel && r.valLabel.value).filter(v=>v && !isQ(v)))];
  const time = pid => { const r = (by[pid]||[]).find(r=>r.kind.value==='n' && r.time); return r ? fmtTime(r.time.value, r.prec && r.prec.value) : null; };
  const qty = pid => { const r = (by[pid]||[]).find(r=>r.kind.value==='n' && r.amt); return r ? {n:Math.abs(+r.amt.value), u:unitOf(r.unit && r.unit.value)} : null; };
  const add = (l, v) => { if(v) m.facts.push([l, esc(v)]); };
  const list = (pid, n) => { const L = labels(pid); return L.length ? L.slice(0,n).map(cap).join(', ') : null; };
  const linked = (pid, n) => { const seen = new Set();   // people and places: names that link to their articles
    const L = (by[pid]||[]).filter(r=>r.kind.value==='v' && r.valLabel && !isQ(r.valLabel.value) && !seen.has(r.valLabel.value) && seen.add(r.valLabel.value));
    return L.length ? L.slice(0,n).map(r=>wdName(r.val.value, esc(cap(r.valLabel.value)))).join(', ') : null; };
  const addH = (l, h) => { if(h) m.facts.push([l, h]); };
  add('Type', list('P31', 2));
  // Its name in an Indigenous or older language (native label first, then official name)
  const names = ['P1705', 'P1448'].flatMap(pid => (by[pid]||[]).filter(r=>r.kind.value==='o' && r.name).map(r=>({lang: r.name['xml:lang'], v: r.name.value})));
  m.facts.push(...origNameFacts(names, m.titles));
  add('Founded or built', time('P571')); add('Opened', time('P1619')); add('Closed', time('P3999')); add('Closed or demolished', time('P576'));
  addH('Architect', linked('P84', 2)); add('Style', list('P149', 2));
  addH('Founded by', linked('P112', 2)); addH('Created by', linked('P170', 2)); addH('Commissioned by', linked('P88', 1));
  addH('Named after', linked('P138', 2)); addH('Dedicated to', linked('P417', 2)); addH('Commemorates', linked('P547', 2));
  add('Religion', list('P140', 1)); add('Material', list('P186', 3)); addH('Part of', linked('P361', 1)); addH('Owned by', linked('P127', 1));
  const h = qty('P2048'); if(h){ const q = toImperial(h.n, h.u||'m'); add('Height', fmtNum(q.n)+' '+q.u); }
  const f = qty('P1101'); if(f) add('Floors', fmtNum(f.n));
  const v = qty('P1174'); if(v) add('Visitors a year', fmtNum(v.n, true));
  add('Heritage', list('P1435', 1));
  // the same dates as timeline moments (a Wikidata date joins any moment of its year)
  const tm = pid => { const r = (by[pid]||[]).find(r=>r.kind.value==='n' && r.time); return r ? {y: yearNum(r.time.value), date: fmtTime(r.time.value, r.prec && r.prec.value)} : null; };
  m.keys = [['P571', 'Founded or built'], ['P1619', 'Officially opened'], ['P3999', 'Closed'], ['P576', 'Closed or demolished']].map(([pid, text]) => { const t = tm(pid); return t && t.y != null && t.date ? {...t, text} : null; }).filter(Boolean);
  m.events = (by.P793||[]).filter(r=>r.kind.value==='e' && r.time && r.valLabel && !isQ(r.valLabel.value))
    .map(r=>({y:yearNum(r.time.value), label:fmtTime(r.time.value, r.prec && r.prec.value), s:cap(r.valLabel.value)}))
    .filter(e=>e.y!=null && e.label);
}

/* ---------- Personal collections on this device (3.69.0, Phase 4) ----------
   Seen ticks, badges, AI guides, Places and saved offline areas are never trimmed to make room, and a write that fails says so:
   jSet and saveGuides return false, and nothing is shown as saved. Each change reads what is stored now, changes that and writes
   it back (seenCommit, addGuide…), so a tab left open with an older copy can't write over another tab's newer entries.
   A collection whose stored text can't be read is "unreadable", not empty: it is never written over, and backups keep its text. */
const STORE = {err: null};
const COLL_SHAPES = {seen: Array.isArray, guides: Array.isArray, places: Array.isArray, savedAreas: Array.isArray,
  badges: v => !!v && typeof v === 'object' && !Array.isArray(v)};
const STORE_MSG = {
  full: 'Wander couldn’t save that: its storage on this device is full. Nothing was changed. Back up (Settings → Backup), remove guides or saved areas you no longer need, and try again.',
  denied: 'Wander couldn’t save that: this browser isn’t letting it store anything (private browsing, or site storage turned off). Nothing was changed.',
  unreadable: 'Wander couldn’t read what it saved here before, so it won’t write over it. Nothing was changed. Back up now (the backup keeps that text) and restore an earlier backup.'};
const storeErrKind = e => { const n = (e && e.name) || '', c = e && e.code; return /quota/i.test(n) || n === 'NS_ERROR_DOM_QUOTA_REACHED' || c === 22 || c === 1014 ? 'full' : 'denied'; };
class StoreError extends Error{ constructor(why){ super(STORE_MSG[why || STORE.err || 'denied']); this.name = 'StoreError'; this.why = why || STORE.err || 'denied'; } }
// Large collections. Each original key is either its complete array or a pointer to a
// verified database generation. Older 3.69 tabs reject the pointer as a non-array.
// Web Locks serialize switches, edits and restores across both pages.
const largeKeys = ['guides','seen'], largeCache = new Map();
const largeLock = fn => navigator.locks.request('wander.collections', fn);
const largePointer = raw => raw?.startsWith('{"wanderDB":') && JSON.parse(raw)?.wanderDB;
const largeLocal = k => localStorage.getItem('wander.' + k);
let largeChannel;
try{ largeChannel = new BroadcastChannel('wander.collections'); }catch(e){ /* refresh on return */ }
STORE_MSG.stale = 'Collections changed in another tab. Reload Wander and retry. Your change was not saved.';
function largeDB(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('wander.collections', 1);
    let expired = false;
    const timer = setTimeout(() => { expired = true; reject(new Error('Storage unavailable')); }, 8000);
    req.onupgradeneeded = () => req.result.createObjectStore('lists');
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
    req.onsuccess = () => { clearTimeout(timer); if(expired) req.result.close(); else resolve(req.result); };
  });
}
async function largeTransaction(mode, run){
  const db = await largeDB();
  try{
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('lists', mode);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Write aborted'));
      try{ run(tx.objectStore('lists')); }catch(e){ tx.abort(); reject(e); }
    });
  }finally{ db.close(); }
}
async function largeRead(k, token){
  let req;
  await largeTransaction('readonly', s => { req = s.get(k); });
  const row = req.result;
  if(!row || row.token !== token || !Array.isArray(JSON.parse(row.raw))) throw new StoreError('unreadable');
  return row;
}
function collectionRaw(k){
  const local = largeLocal(k);
  if(!largeKeys.includes(k)) return local;
  const token = largePointer(local), row = largeCache.get(k);
  if(!token && !row) return local;
  if(!row || row.token !== token) throw new StoreError('stale');
  return row.raw;
}
async function moveCollection(k, toDB){
  await largeLock(async () => {
    const local = largeLocal(k), token = largePointer(local);
    if(token) await recoverRestore();
    if(toDB){
      if(token) return;
      const raw = local ?? '[]';
      if(!Array.isArray(JSON.parse(raw))) throw new StoreError('unreadable');
      const next = crypto.randomUUID();
      await largeTransaction('readwrite', s => s.put({token:next, raw}, k));
      const verified = await largeRead(k, next);
      if(verified.raw !== raw || largeLocal(k) !== local) throw new StoreError('stale');
      localStorage.setItem('wander.' + k, JSON.stringify({wanderDB:next}));
      largeCache.set(k, verified);
    }else if(token){
      const row = await largeRead(k, token);
      if(largeLocal(k) !== local) throw new StoreError('stale');
      localStorage.setItem('wander.' + k, row.raw);
      largeCache.delete(k);
      await largeTransaction('readwrite', s => s.delete(k)).catch(() => {});
    }
  });
}
function largeUpdate(k, row){
  if(largeCache.get(k)?.raw === row.raw) return;
  largeCache.set(k, row);
  dispatchEvent(new StorageEvent('storage', {key:'wander.' + k}));
}
async function largeRefresh(keys = largeKeys){
  if(!largeCache.size) return;
  try{ await largeLock(async () => {
    for(const [k, row] of largeCache){
      if(!keys.includes(k)) continue;
      collectionRaw(k);
      largeUpdate(k, await largeRead(k, row.token));
    }
  }); return true; }catch(e){ storeToast(STORE_MSG.stale); return false; }
}
if(largeChannel) largeChannel.onmessage = e => largeRefresh(e.data);
addEventListener('pageshow', e => { if(e.persisted) largeRefresh(); });
addEventListener('visibilitychange', () => { if(!document.hidden) largeRefresh(); });
addEventListener('storage', e => {
  if(e.storageArea && largeKeys.some(k => e.key === 'wander.' + k && (largeCache.has(k) || e.newValue?.startsWith('{"wanderDB":')))){
    e.stopImmediatePropagation(); storeToast(STORE_MSG.stale);
  }
});
// A restore may also change local settings. Persist their before-images first.
// Deleting this journal in the same transaction as the lists makes interrupted
// restores distinguishable from complete restores, even after closing the tab.
async function recoverRestore(){
  let request;
  await largeTransaction('readonly', s => { request = s.get('restore'); });
  if(!request.result) return;
  for(const [key, before, written] of request.result.reverse()){
    if(largeLocal(key) !== written) continue; // already undone, or edited independently
    if(before == null) localStorage.removeItem('wander.' + key);
    else localStorage.setItem('wander.' + key, before);
  }
  await largeTransaction('readwrite', s => s.delete('restore'));
}
// Keep the synchronous map readers on a committed snapshot. Guide edits compare
// with the version they used. Seen operations can replay on the latest list.
async function largeWrite(values, seenOp, settings){
  const expected = new Map(largeCache);
  try{
    return await largeLock(async () => {
      const rows = new Map();
      for(const [k, value] of Object.entries(values)){
        const base = expected.get(k), current = await largeRead(k, base.token);
        collectionRaw(k);
        let list = value;
        if(seenOp){
          list = JSON.parse(current.raw);
          const valid = seenNorm(list);
          seenOp(valid);
          list = [...list.filter(e => !e?.id), ...valid];
        }else if(current.raw !== base.raw){
          largeUpdate(k, current); throw new StoreError('stale');
        }
        rows.set(k, {token:base.token, raw:JSON.stringify(list)});
      }
      let journal;
      if(settings){
        await recoverRestore();
        journal = Object.entries(settings.values).map(([k,v]) => [k,largeLocal(k),JSON.stringify(v)]);
        await largeTransaction('readwrite', s => s.put(journal, 'restore'));
      }
      try{
        await largeTransaction('readwrite', s => {
          for(const [k, row] of rows){ collectionRaw(k); s.put(row, k); }
          if(settings){
            if(journal.some(([k, before]) => largeLocal(k) !== before)) throw new StoreError('stale');
            s.delete('restore');
            settings.apply();
          }
        });
      }catch(e){
        if(settings){
          try{ await recoverRestore(); }catch(failure){ settings.back = false; }
        }
        throw e;
      }
      for(const [k, row] of rows) largeCache.set(k, row);
      if(rows.has('seen')){ SEEN = seenLoad(); seenFresh(); }
      largeChannel?.postMessage([...rows.keys()]);
      STORE.err = null; return true;
    });
  }catch(e){ STORE.err = e.why || storeErrKind(e); return false; }
}
// Defer the page's classic script until both collections are readable.
async function startWander(){
  try{
    let active = false;
    try{ active = largeKeys.some(k => largeLocal(k)?.startsWith('{"wanderDB":')); }catch(e){}
    if(active) await largeLock(async () => {
      await recoverRestore();
      for(const k of largeKeys){
        const token = largePointer(largeLocal(k));
        if(token) largeCache.set(k, await largeRead(k, token));
      }
      SEEN = seenLoad(); seenFresh();
    });
  }catch(e){
    const retry = document.createElement('button');
    retry.textContent = 'Saved collections unavailable. Allow site storage, close other Wander tabs and tap to retry.';
    retry.onclick = () => location.reload();
    document.body.replaceChildren(retry); return;
  }
  const script = document.createElement('script');
  script.textContent = document.getElementById('wanderPage').textContent;
  document.getElementById('wanderPage').replaceWith(script);
}

// {ok, v, raw}: ok is false when storage can't be reached (why "denied") or a collection's text isn't what it should be ("unreadable")
function wRead(key){
  let raw; try{ raw = collectionRaw(key); }catch(e){ return {ok: false, why: e.why || 'denied', raw: null}; }
  if(raw == null) return {ok: true, v: undefined, raw: null};
  let v; try{ v = JSON.parse(raw); }catch(e){ return {ok: false, why: 'unreadable', raw}; }
  return COLL_SHAPES[key] && !COLL_SHAPES[key](v) ? {ok: false, why: 'unreadable', raw} : {ok: true, v, raw};
}
function wWrite(key, v){
  if(largeCache.has(key)) return largeWrite({[key]:v});
  if(COLL_SHAPES[key]){ const cur = wRead(key); if(!cur.ok){ STORE.err = cur.why; return false; } }   // never over a collection that can't be read
  try{ localStorage.setItem('wander.' + key, JSON.stringify(v)); STORE.err = null; return true; }catch(e){ STORE.err = storeErrKind(e); return false; }
}
// A short message over the page when something couldn't be saved (both pages)
function storeToast(msg, good){
  let el = document.getElementById('storeToast');
  if(!el){ el = document.createElement('div'); el.id = 'storeToast'; el.className = 'stoast'; el.setAttribute('role', 'alert');
    el.innerHTML = '<span></span><button type="button" aria-label="Close">×</button>'; el.querySelector('button').onclick = () => { el.hidden = true; }; document.body.append(el); }
  el.querySelector('span').textContent = msg || STORE_MSG[STORE.err || 'denied']; el.classList.toggle('good', !!good); el.hidden = false;
  clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 15000);
}
const storeFail = () => { storeToast(); return false; };

/* ---------- AI guides: research done in Claude or ChatGPT, handed back to Wander ---------- */
/* A guide is the data block the assistant adds to its pamphlet. It arrives as a "Send to Wander" link
   (…#import=<base64url JSON>) or as pasted JSON. Everything in it came from web pages via the assistant,
   so it is treated as untrusted text: plain strings only, http(s) links only, sizes capped. */
const GUIDE_KEY = 'wander.guides';   // no limit since 3.69.0: guides are never dropped to make room
function decodeGuidePayload(text){
  let s = String(text || '').trim();
  const hash = s.indexOf('#import=');
  if(hash >= 0) s = s.slice(hash + 8).trim();
  if(!s.includes('{')){   // a link's code: base64url (or percent-encoded) JSON
    try{ s = decodeURIComponent(s); }catch(e){}
    if(!s.includes('{')){
      try{
        const b64 = s.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/=]/g, '').replace(/=+$/, '');
        const bin = atob(b64 + '==='.slice((b64.length + 3) % 4).slice(0, (4 - b64.length % 4) % 4));
        s = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
      }catch(e){ throw new Error('No guide data found'); }
    }
  }
  const a = s.indexOf('{'), z = s.lastIndexOf('}');
  if(a < 0 || z <= a) throw new Error('No guide data found');
  let data; try{ data = JSON.parse(s.slice(a, z + 1)); }catch(e){ data = salvageGuide(s.slice(a)); }
  const g = normalizeGuide(data);
  if(data.partial) g.partial = true;
  return g;
}
/* Guides sent in parts (to keep each reply short): one paste may hold several ```json blocks, e.g. a whole chat.
   Each block that looks like guide data is read on its own; a single block reads exactly as before. */
function decodeGuidePayloads(text){
  const s = String(text || '');
  if(s.includes('#import=') || !s.includes('{')) return [decodeGuidePayload(s)];
  const blocks = [];
  for(let i = s.indexOf('{'); i >= 0; ){ const end = endOf(s, i), chunk = s.slice(i, end);
    if(/"(wander|places|area|tours)"\s*:/.test(chunk)) blocks.push(chunk);
    i = s.indexOf('{', end); }
  if(blocks.length <= 1) return [decodeGuidePayload(s)];
  const out = []; let err = null;
  for(const b of blocks){ try{ out.push(decodeGuidePayload(b)); }catch(e){ err = err || e; } }
  if(!out.length) throw err || new Error('No guide data found');
  return out;
}
/* A reply that stopped partway: keep the area and every place whose data arrived complete */
function salvageGuide(s){
  const take = i => { const end = endOf(s, i); try{ return {o: JSON.parse(s.slice(i, end)), end}; }catch(e){ return null; } };
  const rm = /"research"\s*:\s*\{/.exec(s), research = rm && take(rm.index + rm[0].length - 1)?.o;
  const am = /"area"\s*:\s*\{/.exec(s), area = am ? (take(am.index + am[0].length - 1) || {}).o : null;
  const pm = /"places"\s*:\s*\[/.exec(s), places = [];
  if(pm){
    let i = pm.index + pm[0].length;
    for(;;){
      while(i < s.length && /[\s,]/.test(s[i])) i++;
      if(s[i] !== '{') break;
      const t = take(i); if(!t) break;   // this place was cut off: stop here
      places.push(t.o); i = t.end;
    }
  }
  if(!places.length && !area) throw new Error('The guide data is incomplete — copy the whole block');
  const topic = (/"topic"\s*:\s*"(springs|fishing|swimming|trips)"/.exec(s) || [])[1];
  const part = +(/"part"\s*:\s*(\d+)/.exec(s) || [])[1] || undefined, parts = +(/"parts"\s*:\s*(\d+)/.exec(s) || [])[1] || undefined;   // which part was cut off
  return {wander: 1, mode: /"mode"\s*:\s*"nature"/.test(s) || (topic && topic !== 'trips') ? 'nature' : undefined, topic, part, parts, research, by: (/"by"\s*:\s*"([^"]{1,40})"/.exec(s) || [])[1], area: area || {}, places, partial: true};
}
/* Index just past the {...} that starts at s[i] (the end of the text if it never closes) */
function endOf(s, i){
  let depth = 0, str = false, esc = false;
  for(let j = i; j < s.length; j++){
    const c = s[j];
    if(str){ if(esc) esc = false; else if(c === '\\') esc = true; else if(c === '"') str = false; continue; }
    if(c === '"') str = true; else if(c === '{') depth++; else if(c === '}' && --depth === 0) return j + 1;
  }
  return s.length;
}
function normalizeGuide(g){
  if(!g || typeof g !== 'object') throw new Error('Not a guide');
  const str = (v, n) => typeof v === 'string' ? v.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, n) : '';   // plain text only
  const num = (v, lo, hi) => { const x = typeof v === 'string' ? parseFloat(v) : v; return typeof x === 'number' && isFinite(x) && x >= lo && x <= hi ? x : null; };
  const arr = (v, n, f) => Array.isArray(v) ? v.slice(0, n).map(f).filter(Boolean) : [];
  const url = v => { const u = str(v, 600); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
  const sources = v => arr(v, 8, s => { const u = url(s && s.url); return u ? {title: str(s.title, 120) || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], url: u} : null; });
  const timeline = v => arr(v, 12, t => { const text = str(t && t.text, 300), date = str(t && t.date, 40); return text ? {date, text} : null; });
  const body = p => ({ summary: str(p.summary, 900), indigenousName: str(p.indigenousName || p.originalName, 240), keyPoints: arr(p.keyPoints, 12, k => str(k, 300)), timeline: timeline(p.timeline),
    trivia: arr(p.trivia, 12, k => str(k, 300)), sources: sources(p.sources),
    terms: arr(p.terms, 8, t => { const text = str(t && t.text, 80), title = str(t && (t.wiki || t.title), 150), lang = String((t && t.lang) || 'en').toLowerCase();
      return text && title && /^[a-z]{2,3}(-[a-z]+)?$/.test(lang) ? {text, title, lang} : null; }) });
  // Nature guides: what the ground is made of, for the card's sections (each a sentence or two)
  const ground = v => { if(!v || typeof v !== 'object') return null; const b = v.bedrock && typeof v.bedrock === 'object' ? v.bedrock : {};
    const bed = {name: str(b.name, 120), rock: str(b.rock, 160), age: str(b.age, 80), notes: str(b.notes, 500), mapSheet: str(b.mapSheet, 160)};
    const out = {bedrock: Object.values(bed).some(Boolean) ? bed : null, surface: str(v.surface, 400), soil: str(v.soil, 400), water: str(v.water, 500), climate: str(v.climate, 400),
      plants: str(v.plants || v.vegetation, 600), trees: str(v.trees, 400), hazards: str(v.hazards, 500),
      // 3.39.0: what only the AI guide can dig out of reports, maps and city data (the owner's picks from a guide's research notes)
      official: arr(v.official || v.figures, 10, m => { const what = str(m && m.what, 40), value = str(m && m.value, 120);   // measured figures, each with its source
        return what && value ? {what, value, source: str(m.source, 200), url: url(m.url)} : null; }),
      flow: (typeof v.flow === 'string' ? v.flow.split(/\s*(?:→|->|>|,)\s*/) : Array.isArray(v.flow) ? v.flow : []).map(x => str(x, 80)).filter(Boolean).slice(0, 8),   // where the water goes, upstream first
      changes: arr(v.changes, 10, t => { const text = str(t && t.text, 300); return text ? {date: str(t.date, 40), text, url: url(t.url)} : null; }),   // how people changed this land
      inventories: arr(v.inventories, 4, x => { const title = str(x && x.title, 120), text = str(x && x.text, 500); return title && text ? {title, text, url: url(x.url)} : null; })};   // local counts and lists
    return out.bedrock || out.surface || out.soil || out.water || out.climate || out.plants || out.trees || out.hazards
      || out.official.length || out.flow.length || out.changes.length || out.inventories.length ? out : null; };
  /* 3.40.0 (History, from a ChatGPT research handoff for Glendale): when it was built and, for a lost place, when it went and what
     stands there now; records that disagree (each claim with its source); its listings by name; people tied to the address;
     old photos with the spot to stand in to match them. */
  const hist = (p, at) => ({built: str(p.built, 40), lost: p.lost === true || !!str(p.gone, 40), gone: str(p.gone, 40), standsNow: str(p.standsNow, 200),
    conflicts: arr(p.conflicts, 4, c => { const what = str(c && c.what, 60), claims = arr(c && c.claims, 4, x => { const value = str(x && x.value, 100); return value ? {value, source: str(x.source, 120), url: url(x.url)} : null; });
      return what && claims.length >= 2 ? {what, claims} : null; }),
    designations: arr(p.designations, 6, d => { const name = str(d && d.name, 140); return name ? {name, year: str(d.year, 20), url: url(d.url)} : null; }),
    people: arr(p.people, 8, x => { const name = str(x && x.name, 100); return name ? {name, role: str(x.role, 120), years: str(x.years, 40), url: url(x.url)} : null; }),
    photos: arr(p.photos, 4, x => { const u = url(x && x.url); if(!u) return null; const v = view(x, at);
      return {title: str(x.title, 160), year: str(x.year, 20), url: u, facing: str(x.facing, 40), note: str(x.note, 200), ...(v ? {lat: v.lat, lon: v.lon} : {})}; })});
  // 3.39.0: a public spot to see a place from, when the place itself isn't where you stand (a lake, a creek, a restricted reserve); within 5 km of it
  const view = (v, p) => { if(!v || typeof v !== 'object') return null; const lat = num(v.lat, -90, 90), lon = num(v.lon, -180, 180);
    if(lat == null || lon == null || (p.lat != null && p.lon != null && metres({lat, lon}, p) > 5000)) return null;
    return {lat, lon, note: str(v.note, 200)}; };
  const topic = ['springs', 'fishing', 'swimming', 'trips'].includes(g.topic) ? g.topic : undefined;   // a hot-springs, fishing or swimming-holes guide (Nature mode), or a day-trips guide (3.60.0, either mode), kept apart from the rest
  const gmode = g.mode === 'nature' || (topic && topic !== 'trips') ? 'nature' : 'history';
  /* 3.62.0 focused searches (step 5 of the tags redesign): why a place is included, since when, the films shot there, notable
     graves, a plaque's inscription, its architect and style, and when to go */
  const focus = p => ({why: str(p.why, 300), since: str(p.since, 40), happened: str(p.happened, 60), season: str(p.season, 160), inscription: str(p.inscription, 600), architect: str(p.architect, 120), style: str(p.style, 80),
    films: arr(p.films, 10, x => { const title = str(x && x.title, 120); return title ? {title, year: str(x.year, 12), scene: str(x.scene, 200), url: url(x.url)} : null; }),
    graves: arr(p.graves, 20, x => { const name = str(x && x.name, 100); return name ? {name, role: str(x.role, 120), years: str(x.years, 40), where: str(x.where, 160), url: url(x.url)} : null; })});
  const mkPlace = p => {
    if(!p || typeof p !== 'object') return null;
    const name = str(p.name, 120); if(!name) return null;
    const id = typeof p.id === 'string' && /^Q\d+$/.test(p.id.trim()) ? p.id.trim() : null;
    const lat = num(p.lat, -90, 90), lon = num(p.lon, -180, 180);
    const address = str(p.address, 200);
    const spotAnswer = typeof p.atSpot === 'boolean' && g.places?.length === 1 && !topic &&
      num(g.area?.lat,-90,90) != null && num(g.area?.lon,-180,180) != null;
    if(!id && (lat == null || lon == null) && !address && !spotAnswer) return null;   // a new place needs a position, or an address Wander can look up
    const extra = topic === 'trips' ? {access: str(p.access, 400), season: str(p.season, 160), why: str(p.why, 300), time: str(p.time, 80)} : topic ? {developed: typeof p.developed === 'boolean' ? p.developed : null, temperature: str(p.temperature, 80), access: str(p.access, 400), land: str(p.land, 200),
      season: str(p.season, 160), species: str(p.species, 300), rules: str(p.rules, 300), safety: str(p.safety, 300),
      ...(topic === 'swimming' ? {water: str(p.water, 100), pool: str(p.pool, 300), flow: str(p.flow, 300), to: view(p.to, {lat, lon}) && metres(view(p.to, {lat, lon}), {lat, lon}) <= 3000 ? view(p.to, {lat, lon}) : null} : {})} : {};   // 3.57.0 swimming holes: the creek, the pool, good and bad flows, and a stretch's other end (within 3 km)
    return {id, name, localName: str(p.localName, 120), kind: str(p.kind, 60), type: kindFromType(gmode, p.type), themes: themesFrom(gmode, p.themes), seeToday: str(p.seeToday, 300), located: str(p.located, 200), address, folklore: p.folklore === true, lat, lon, ...(typeof p.atSpot === 'boolean' ? {atSpot: p.atSpot} : {}), confidence: ['high','medium','low'].includes(p.confidence) ? p.confidence : '',
      view: view(p.view, {lat, lon}), access: str(p.access, topic ? 400 : 300), notChecked: str(p.notChecked || p.unchecked, 240), ...hist(p, {lat, lon}), ...focus(p), ...body(p), ...extra};
  };
  const places = arr(g.places, topic ? 80 : 40, mkPlace);
  /* 3.61.0 walking tours (step 4 of the tags redesign): published walks and trails, their stops in order. A stop that isn't
     among the guide's places becomes one (name, position, its note as summary), so it gets a card and a pin like any other. */
  const tours = topic ? [] : arr(g.tours || g.walks || g.routes, 12, t => {
    if(!t || typeof t !== 'object') return null; const name = str(t.name || t.title, 120); if(!name) return null;
    const stops = arr(t.stops, 30, x => { if(!x || typeof x !== 'object') return null; const n = str(x.name, 120), lat = num(x.lat, -90, 90), lon = num(x.lon, -180, 180);
      if(!n || lat == null || lon == null) return null;
      return {name: n, localName: str(x.localName, 120), id: typeof x.id === 'string' && /^Q\d+$/.test(x.id.trim()) ? x.id.trim() : null, lat, lon, note: str(x.note, 220)}; });
    if(stops.length < 2) return null;
    return {name, source: str(t.source || t.by, 160), url: url(t.url), length: str(t.length || t.distance, 40), time: str(t.time || t.duration, 40), loop: t.loop === true,
      themes: themesFrom(gmode, t.themes), summary: str(t.summary, 500), stops};
  });
  for(const t of tours) for(const x of t.stops) if(places.length < 80 && !places.some(q => samePlace(q, x))){
    const q = mkPlace({...x, summary: x.note, themes: t.themes, located: 'A stop on ' + t.name + (t.source ? ' (' + t.source + ')' : '')}); if(q) places.push(q); }
  const ar = g.area && typeof g.area === 'object' ? g.area : {};
  const area = {name: str(ar.name, 120), lat: num(ar.lat, -90, 90), lon: num(ar.lon, -180, 180), ...body(ar),
    oldMaps: arr(ar.oldMaps, 8, m => { const u = url(m && m.url), title = str(m && m.title, 140); return u && title ? {title, year: str(m.year, 20), url: u} : null; }),   // 3.40.0
    ground: ground(ar.ground),
    checked: arr(ar.checked, 20, c => { const lat = num(c && c.lat, -90, 90), lon = num(c && c.lon, -180, 180); return lat != null && lon != null && typeof c.swim === 'boolean' ? {name: str(c.name, 120), lat, lon, swim: c.swim, why: str(c.why, 200)} : null; }),   // 3.63.0: the app's possible pools, as an AI guide checked them
    species: arr(ar.species, 16, x => { const name = str(x && x.name, 80), sci = str(x && (x.scientific || x.sci), 100);
      return name || sci ? {name: name || sci, sci, note: str(x.note, 220), months: str(x.months, 60)} : null; })};
  if(!places.length && !area.summary && !tours.length) throw new Error('The guide has no places');
  const parts = num(g.parts, 1, 50), part = num(g.part, 1, 50);   // "part 2 of 4" when the assistant sent the guide in parts
  // The reply may have been generated elsewhere or days ago. Never infer its
  // settings from the current guide sheet. Older files simply omit research.
  const r = g.research;
  let research;
  if(r && typeof r === 'object'){
    const lat = num(r.lat,-90,90), lon = num(r.lon,-180,180), radius = num(r.radius,1,200000);
    const kind = topic || (r.kind === 'tours' ? 'tours' : 'land');
    if(lat != null && lon != null && radius && ['quick','deep'].includes(r.depth)){
      research = {kind, lat, lon, radius, depth:r.depth, focus:str(r.focus,40),
        locality:str(r.locality,120), region:str(r.region,100), country:str(r.country,3)};
    }
  }
  return guideBy({mode: gmode, ...(research ? {research} : {}), ...(topic ? {topic} : {}), area, places, ...(tours.length ? {tours} : {}),   // which Wander mode the guide belongs to
    ...(parts > 1 && part ? {part: Math.round(part), parts: Math.round(parts)} : {})}, g.by || g.author || g.writer || g.assistant);
}
/* 3.42.0 (the owner's request): who wrote a guide (Claude, ChatGPT…). When two assistants write about the same place, each one's
   own words (summary, what to look for, key points, local finds) are kept apart under its name (voices), and a switch on the card
   picks whose to read (wander.guideVoice, remembered, for every card). Facts (position, timeline, sources, listings, people,
   photos…) stay shared, merged as before. A guide with no writer keeps its words only as the shared ones, as before 3.42.0. */
const WRITERS = {claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', copilot: 'Copilot', perplexity: 'Perplexity', other: 'Other AI'};
const VOICE_FIELDS = ['summary', 'seeToday', 'keyPoints', 'trivia'];
function writerKey(v){
  const s = String(v || '').toLowerCase().trim(); if(!s) return '';
  if(/claude|anthropic/.test(s)) return 'claude'; if(/chat\s*gpt|\bgpt|openai/.test(s)) return 'chatgpt'; if(/gemini|bard|google/.test(s)) return 'gemini';
  if(/copilot|bing/.test(s)) return 'copilot'; if(/perplexity/.test(s)) return 'perplexity'; if(/^other/.test(s)) return 'other';
  return s.replace(/[^\p{L}\p{N} ]+/gu, '').trim().slice(0, 20);
}
const writerName = k => WRITERS[k] || (k ? k[0].toUpperCase() + k.slice(1) : '');
const hasWords = w => VOICE_FIELDS.some(f => Array.isArray(w[f]) ? w[f].length : w[f]);
function guideBy(g, by){   // label a normalised guide as written by `by`: each place's and the area's own words go under that name
  const k = writerKey(by); if(!k) return g;
  const stamp = e => { if(!e) return e; const w = {}; for(const f of VOICE_FIELDS) w[f] = e[f] || (f === 'keyPoints' || f === 'trivia' ? [] : '');
    return hasWords(w) ? {...e, voices: {[k]: w}} : e; };   // a later part's area (name and position only) has no words of its own
  return {...g, by: k, area: stamp(g.area), places: (g.places || []).map(stamp)};
}
function mergeVoices(a, b){   // the same writer's newer words win field by field; the writer written last moves to the end
  if(!a && !b) return undefined;
  const out = {...(a || {})};
  for(const [k, w] of Object.entries(b || {})){ const o = out[k] || {}; delete out[k];
    out[k] = {summary: w.summary || o.summary || '', seeToday: w.seeToday || o.seeToday || '',
      keyPoints: unionBy([...(w.keyPoints||[]), ...(o.keyPoints||[])], normText, 20), trivia: unionBy([...(w.trivia||[]), ...(o.trivia||[])], normText, 20)}; }
  return out;
}
function voicePref(){ try{ return JSON.parse(localStorage.getItem('wander.guideVoice') || '""') || ''; }catch(e){ return ''; } }
/* A guide entry with the chosen writer's summary (the one written last when the chosen writer wrote none); _voice is whose,
   _voices every writer with a summary to switch to. 3.42.1 (the owner: switching and scrolling back and forth was hard): only the
   summary switches. Everything else melds: every writer's key points and local finds (each distinct one, no cap of 8; the
   writers' own lists also bring back points an older merge cut), and each different "What to look for", the chosen one first. */
function voiced(e){
  if(!e || !e.voices) return e;
  const ws = Object.values(e.voices); if(!ws.length) return e;
  const ks = Object.keys(e.voices).filter(k => e.voices[k].summary), pref = voicePref(), k = ks.includes(pref) ? pref : ks[ks.length - 1];
  const v = {...e, _voice: k, _voices: ks};
  if(k) v.summary = e.voices[k].summary;
  v.keyPoints = unionBy([...(e.keyPoints || []), ...ws.flatMap(w => w.keyPoints || [])], normText, 40);
  v.trivia = unionBy([...(e.trivia || []), ...ws.flatMap(w => w.trivia || [])], normText, 40);
  v.seeToday = unionBy([k && e.voices[k].seeToday, ...ws.map(w => w.seeToday), e.seeToday].filter(Boolean), normText, 4).join(' ');
  return v;
}
(function(){   // the writer switch, on both pages: a small segmented pill
  const css = document.createElement('style');
  css.textContent = `
.gvoice{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:8px 0 2px;font-size:12.5px;line-height:1.3;color:var(--muted)}
.gvoice.one{margin:4px 0 0}
.gvoice span{margin-right:2px}
.gvoice button{font:600 13px/1 var(--sans);min-height:32px;padding:0 13px;border-radius:999px;border:0;background:none;color:var(--brass);cursor:pointer;
  box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--brass) 45%,transparent);transition:background .2s,color .2s}
.gvoice button[aria-pressed="true"]{background:var(--brass);color:var(--on-brass,#fff);box-shadow:none}
.gvoice button:active{transform:scale(.96)}`;
  document.head.append(css);
})();
/* 3.42.0: whose words these are, and a switch when more than one assistant wrote about this place (the choice holds for every card) */
function voiceHTML(g){
  const ks = g._voices || []; if(!ks.length) return '';
  if(ks.length === 1) return `<p class="gvoice one">Summary by ${esc(writerName(ks[0]))}</p>`;
  return `<p class="gvoice" role="group" aria-label="Whose summary to show"><span>Summary by</span>${ks.map(k => `<button type="button" data-voice="${esc(k)}" aria-pressed="${k === g._voice}">${esc(writerName(k))}</button>`).join('')}</p>`;
}
const guideWriters = g => { const s = new Set(g.by ? [g.by] : []); for(const e of [g.area, ...(g.places || [])]) for(const k of Object.keys((e && e.voices) || {})) s.add(k); return [...s]; };
function loadGuides(){ const r = wRead('guides'); return r.ok && r.v ? r.v : []; }   // for reading; unreadable guides read as none, but are never written over
// For a change: what's stored now, or a StoreError when it can't be read (so nothing is written over it)
function guidesFresh(){ const r = wRead('guides'); if(!r.ok) throw new StoreError(r.why); return guidesUniq(r.v || []).list; }   // ids made unique (guides before 3.69.0 could share one)
const saveGuides = list => wWrite('guides', list);   // false (and STORE.err says why) when it couldn't be saved
// Read-only uses inside loops and redraws: parsed once per stored version (don't change what it returns)
const GUIDE_RO = {raw: undefined, v: []};
function guidesRO(){ let raw = null; try{ raw = collectionRaw("guides"); }catch(e){}
  if(raw !== GUIDE_RO.raw){ const r = wRead('guides'); GUIDE_RO.raw = raw; GUIDE_RO.v = r.ok && r.v ? r.v : []; } return GUIDE_RO.v; }
/* A guide's content apart from what the address check changes by itself (pins' positions), to tell whether it changed since */
const guideSig = g => g ? JSON.stringify({...g, places: (g.places || []).map(({lat, lon, geocoded, located, ...p}) => p)}) : null;
const guideSigs = (list, ids) => Object.fromEntries(ids.map(id => [id, guideSig(list.find(g => g.id === id))]));
class GuideConflict extends Error{ constructor(){ super('That guide has changed since then (another tab, or another import into the same area), so nothing was changed back. Nothing was lost.'); this.name = 'StoreError'; this.why = 'conflict'; } }
/* Put guides back as they were (before) for the given ids, leaving every other guide as it is now (another tab's new ones too).
   after: each id's content right after the action (guideSigs); if any has changed since, nothing is reverted (Codex's review:
   choosing a writer in one tab erased a place another tab had imported into the same guide) */
function guidesRevert(list, before, ids, after){
  if(after) for(const id of ids) if(guideSig(list.find(g => g.id === id)) !== after[id]) throw new GuideConflict();
  for(const id of ids){ const prev = before.find(g => g.id === id), i = list.findIndex(g => g.id === id);
    if(prev){ if(i >= 0) list[i] = prev; else list.push(prev); } else if(i >= 0) list.splice(i, 1); }
  return list;
}
/* ---- merging: guides for the same area combine; the same place found twice becomes one ---- */
const GUIDE_AREA_M = 800, GUIDE_PLACE_M = 150;   // guides centred within half a mile merge; places normally within ~500 ft to match
const metres = (a, b) => { const r = Math.PI/180, dLat = (b.lat-a.lat)*r, dLon = (b.lon-a.lon)*r;
  const x = Math.sin(dLat/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLon/2)**2; return 2*6371000*Math.asin(Math.sqrt(x)); };
const GUIDE_STOP = new Set(['the','a','an','of','and','at','in','on','site','former','old','historic','historical','area','reported']);
const nameTokens = n => new Set(String(n||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase()
  .replace(/['’]s\b/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').split(' ').filter(w => w && !GUIDE_STOP.has(w)));
function nameOverlap(a, b){ const A = nameTokens(a), B = nameTokens(b); if(!A.size || !B.size) return {jac: 0, cont: 0, shared: 0};
  let n = 0; for(const w of A) if(B.has(w)) n++; return {jac: n / (A.size + B.size - n), cont: n / Math.min(A.size, B.size), shared: n}; }
const nameSim = (a, b) => nameOverlap(a, b).jac;
const hasPos = p => p && p.lat != null && p.lon != null;
/* Same place? Same Wikidata ID: yes. Different IDs: no. Otherwise similar names close together
   (a stricter name match when only one of them has an ID, so "City Hall" and "First City Hall site" stay apart). */
/* 3.89.0: something that happened somewhere (happened: its date) isn't the place it happened at, nor another event there, however
   alike the names ("The Beatles at Hobby Airport" / "Kennedy at Hobby Airport"): the same date, or nearly the same name. */
const eventDay = p => normText(p.happened).split(' ').filter(Boolean).sort().join(' '), eventYear = p => (/\b\d{4}\b/.exec(p.happened || '') || [''])[0];
const eventLike = p => !!p.happened || !!p.event || themesFromText('history', String(p.kind || ''), '').includes('events');   // older guides have no date, only a kind such as "Site of a presidential visit"
const otherEvent = (a, b, close) => { const x = eventLike(a), y = eventLike(b); if(!x && !y) return false; if(!x || !y) return !close;
  return !!(a.happened && b.happened) && (eventYear(a) !== eventYear(b) || (eventDay(a) !== eventDay(b) && !close)); };
// an event's date: its own, or in an older guide the first full date in its summary ("On November 21, 1963, …")
const eventDate = p => !p || !eventLike(p) ? '' : p.happened || (/\b(?:\d{1,2} )?(?:January|February|March|April|May|June|July|August|September|October|November|December) (?:\d{1,2}, )?\d{4}\b/.exec(p.summary || '') || [''])[0];
// a Seen tick (ev: the event's date) is for the event itself, not its venue or another event there
const seenOther = (e, name, p) => otherEvent({happened: e.ev, event: (e.th || []).includes('events')}, p || {}, nameSim(e.name, name) >= .8);
function samePlace(a, b){
  if(otherEvent(a, b, nameSim(a.name, b.name) >= .8)) return false;
  if(a.happened && b.happened && hasPos(a) && hasPos(b) && eventDay(a) === eventDay(b) && metres(a, b) <= GUIDE_PLACE_M && nameOverlap(a.name, b.name).shared >= 2) return true;   // the same day there, whatever ID it was given
  if(a.id && b.id) return a.id === b.id;
  if(!hasPos(a) || !hasPos(b)) return false;
  const d = metres(a, b), o = nameOverlap(a.name, b.name);
  if(a.id || b.id) return d <= GUIDE_PLACE_M && o.jac >= .8;
  // Assistants' pins for the same place can disagree by a lot, so a more distinctive name match allows a wider gap
  return (d <= GUIDE_PLACE_M && o.jac >= .5)
      || (d <= 400 && o.shared >= 2 && o.cont >= .66)
      || (d <= 2500 && o.shared >= 3 && o.jac >= .75);
}
const CONF = {high:3, medium:2, low:1};
const normText = t => String(t||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const unionBy = (list, key, max) => { const seen = new Set(), out = []; for(const x of list){ const k = key(x); if(k && !seen.has(k)){ seen.add(k); out.push(x); } } return out.slice(0, max); };
/* Redraw a part of the page from new HTML, changing only what differs. Rebuilding it whole made every photo reload
   (a flash) and sideways rows jump back to their first tile each time more data arrived. Elements are matched by
   data-key (cards), a section's heading (the land card's sections) or a species tile's link, otherwise by position. */
function morphKey(el){
  if(el.nodeType !== 1) return null;
  const k = el.getAttribute('data-key'); if(k) return 'k:' + k;
  if(el.classList.contains('layer')){ const h = el.querySelector('h4'); if(h) return 'layer:' + h.textContent; }
  if(el.classList.contains('sp') && el.hasAttribute('href')) return 'sp:' + el.getAttribute('href');
  return null;
}
function morphNode(old, neu){
  if(old.nodeType !== 1){ if(old.nodeValue !== neu.nodeValue) old.nodeValue = neu.nodeValue; return; }
  for(const a of [...old.attributes]) if(!neu.hasAttribute(a.name)) old.removeAttribute(a.name);
  for(const a of neu.attributes) if(old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  morphChildren(old, neu);
}
function morphChildren(from, to){
  const keyed = new Map();   // key → its elements in order (the same species can appear twice in a row)
  for(const c of from.children){ const k = morphKey(c); if(k){ if(!keyed.has(k)) keyed.set(k, []); keyed.get(k).push(c); } }
  let cur = from.firstChild;
  for(const nc of [...to.childNodes]){
    const k = morphKey(nc); let match = null;
    if(k){ const q = keyed.get(k); match = q && q.shift() || null; }
    else if(cur && !morphKey(cur) && cur.nodeType === nc.nodeType && cur.nodeName === nc.nodeName) match = cur;
    // A keyed element (a card, a land-card section, a species tile) whose HTML is what it was last time is left alone: with 150
    // cards, comparing them all again took most of each redraw, about once a second while walking. What other code added to it
    // since (Wikipedia links, a translation) stays, as it would have been redrawn the same way.
    const html = k ? nc.outerHTML : null;
    // a keyed element seen for the first time fades in (.arrive, in each page's CSS); the class goes when it has played, so a card that
    // only moves (the list reorders as you walk) doesn't play it again
    if(!match){ if(k){ nc._html = html; if(nc.classList){ nc.classList.add('arrive'); nc.addEventListener('animationend', () => nc.classList.remove('arrive'), {once: true}); } }
      from.insertBefore(nc, cur); continue; }
    if(match === cur) cur = cur.nextSibling; else from.insertBefore(match, cur);
    if(k && match._html === html) continue;
    morphNode(match, nc);
    if(k) match._html = html;
  }
  while(cur){ const n = cur.nextSibling; cur.remove(); cur = n; }
}
function morphHTML(el, html){
  if(!el.firstChild){ el.innerHTML = html; return; }
  const t = document.createElement('template'); t.innerHTML = html; morphChildren(el, t.content);
}
const byDate = list => list.map((t, i) => ({t, i, y: (yearOf(t.date) || yearOf(t.text) || {}).y})).sort((a, b) => (a.y ?? 1e9) - (b.y ?? 1e9) || a.i - b.i).map(x => x.t);
/* Combine two versions of a place or area; b is the newer one */
// The newer guide's ground fields win where it has them
function mergeGround(a, b){
  if(!a || !b) return a || b;
  const pick = (x, y) => y || x || '';
  const bed = a.bedrock || b.bedrock ? Object.fromEntries(['name', 'rock', 'age', 'notes', 'mapSheet'].map(k => [k, pick((a.bedrock || {})[k], (b.bedrock || {})[k])])) : null;
  return {bedrock: bed, surface: pick(a.surface, b.surface), soil: pick(a.soil, b.soil), water: pick(a.water, b.water), climate: pick(a.climate, b.climate),
    plants: pick(a.plants, b.plants), trees: pick(a.trees, b.trees), hazards: pick(a.hazards, b.hazards),
    official: unionBy([...(b.official||[]), ...(a.official||[])], m => normText(m.what), 10),   // the newer figure for the same measure
    flow: (b.flow && b.flow.length ? b.flow : a.flow) || [],
    changes: byDate(unionBy([...(a.changes||[]), ...(b.changes||[])], t => (t.date||'') + '|' + normText(t.text).slice(0, 40), 12)),
    inventories: unionBy([...(b.inventories||[]), ...(a.inventories||[])], x => normText(x.title), 4)};
}
function mergeEntry(a, b){
  const pin = x => hasPos(x) && /^Placed at your pin\./.test(x.located || '');   // 3.50.1: a place you put a pin on stays there
  const better = pin(b) ? b : pin(a) ? a : (CONF[b.confidence]||0) >= (CONF[a.confidence]||0) && hasPos(b) ? b : hasPos(a) ? a : b;   // the more precisely located
  return {...a, ...b,
    id: a.id || b.id || null, name: b.name || a.name, localName: b.localName || a.localName, kind: b.kind || a.kind, type: b.type || a.type || '', themes: [...new Set([...(a.themes || []), ...(b.themes || [])])],
    lat: better.lat ?? a.lat ?? null, lon: better.lon ?? a.lon ?? null, located: better.located || b.located || a.located || '', confidence: better.confidence || b.confidence || a.confidence || '',
    summary: b.summary || a.summary, seeToday: b.seeToday || a.seeToday, ...(a.voices || b.voices ? {voices: mergeVoices(a.voices, b.voices)} : {}), indigenousName: b.indigenousName || a.indigenousName || '',
    view: b.view || a.view || null, access: b.access || a.access || '', notChecked: b.notChecked || a.notChecked || '',
    built: b.built || a.built || '', lost: !!(b.lost || a.lost), gone: b.gone || a.gone || '', standsNow: b.standsNow || a.standsNow || '',
    conflicts: unionBy([...(b.conflicts||[]), ...(a.conflicts||[])], c => normText(c.what), 4),
    designations: unionBy([...(b.designations||[]), ...(a.designations||[])], d => normText(d.name), 6),
    people: unionBy([...(b.people||[]), ...(a.people||[])], x => normText(x.name), 8),
    photos: unionBy([...(b.photos||[]), ...(a.photos||[])], x => x.url, 4),
    ...Object.fromEntries(['why', 'since', 'happened', 'season', 'inscription', 'architect', 'style'].map(k => [k, b[k] || a[k] || ''])),   // 3.62.0
    films: unionBy([...(b.films||[]), ...(a.films||[])], x => normText(x.title), 10), graves: unionBy([...(b.graves||[]), ...(a.graves||[])], x => normText(x.name), 20),
    ...(a.oldMaps || b.oldMaps ? {oldMaps: unionBy([...(b.oldMaps||[]), ...(a.oldMaps||[])], m => m.url, 8)} : {}),
    keyPoints: unionBy([...(b.keyPoints||[]), ...(a.keyPoints||[])], normText, 40),   // 3.42.1: every distinct point (was 8), as the owner asked
    timeline: byDate(unionBy([...(a.timeline||[]), ...(b.timeline||[])], t => (t.date||'') + '|' + normText(t.text).slice(0, 40), 14)),
    trivia: unionBy([...(b.trivia||[]), ...(a.trivia||[])], normText, 40),
    sources: unionBy([...(b.sources||[]), ...(a.sources||[])], s => s.url, 12),
    terms: unionBy([...(b.terms||[]), ...(a.terms||[])], t => t.text.toLowerCase(), 10),
    ...(a.ground || b.ground ? {ground: mergeGround(a.ground, b.ground)} : {}),
    ...(a.found || b.found ? {found: [...new Set([...(a.found || []), ...(b.found || [])])]} : {}),   // 3.88.1: the imports that found it
    ...(a.checked || b.checked ? {checked: unionBy([...(b.checked||[]), ...(a.checked||[])], c => c.lat.toFixed(3) + ',' + c.lon.toFixed(3), 30)} : {}),
    ...('developed' in a || 'developed' in b ? {developed: b.developed ?? a.developed ?? null,
      ...Object.fromEntries(['temperature', 'access', 'land', 'season', 'species', 'rules', 'safety'].map(k => [k, b[k] || a[k] || '']))} : {}),
    ...(a.species || b.species ? {species: unionBy([...(b.species||[]), ...(a.species||[])], x => (x.sci || x.name).toLowerCase(), 16)} : {})};
}
const guideCentre = g => { if(g.area && hasPos(g.area)) return g.area;
  const ps = (g.places||[]).filter(hasPos); return ps.length ? {lat: ps.reduce((s, p) => s + p.lat, 0)/ps.length, lon: ps.reduce((s, p) => s + p.lon, 0)/ps.length} : null; };
/* Fold a newly imported guide into storage: merge with a guide for the same area, or add it. Returns what happened. */
function afterGuideSave(list, finish){
  const done = ok => { if(!ok) throw new StoreError(); return finish(); };
  const result = saveGuides(list);
  return result instanceof Promise ? result.then(done) : done(result);
}
function addGuide(g){   // throws a StoreError, changing nothing, when it can't be saved
  const list = guidesFresh(), r = addGuideTo(list, g);
  return afterGuideSave(list, () => r);
}
// Unique even for several guides in the same millisecond (Codex's review: five areas added in a loop shared one id)
function newGuideId(list){ let id; do{ id = 'g-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }while(list.some(g => g.id === id)); return id; }
/* Guides saved before 3.69.0 could share an id. Each later one with the same id but another area gets a new id made from its own
   area (the same every time, so repeated restores and both pages agree); the first keeps its id. */
function guideKeyOf(g){
  // New ids stay with the guide even when Keep only the newest replaces its area.
  if(String(g.id).startsWith('g-') || /^[a-z0-9]{13}$/.test(g.id)) return g.id;  // Includes unprefixed preview ids
  if(!Array.isArray(g.places)) return g.id;
  const centre = guideCentre(g);
  const location = centre ? [centre.lat, centre.lon] : (g.places || []).map(p => p && [p.id, p.name, p.address]);
  return JSON.stringify([g.mode || 'history', g.topic || '', g.area?.name || '', location]);
}
const hash36 = t => { let h = 2166136261; for(const ch of t){ h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const guideAltId = g => g.id + '~' + hash36(guideKeyOf(g));
function guidesUniq(list){
  const keyOf = new Map(); let changed = false;
  const out = list.map(g => { if(!g || !g.id) return g; let x = g;
    if(keyOf.has(x.id) && keyOf.get(x.id) !== guideKeyOf(x)){ x = {...x, id: guideAltId(x)}; changed = true; }
    if(!keyOf.has(x.id)) keyOf.set(x.id, guideKeyOf(x)); return x; });
  return {list: out, changed};
}
function guidesRepair(){ const r = wRead('guides'); if(!r.ok || !Array.isArray(r.v)) return; const u = guidesUniq(r.v); if(u.changed) saveGuides(u.list); }
// The same, onto a list in memory (an import of several parts is saved once, at the end)
// Keep only a compact record per import. The combined guide and latest
// reply still own the text, photos and places.
function importHistory(host, g, cont, added, updated, at, id){
  const log = Array.isArray(host?.imports) ? host.imports.slice() : [];
  const previous = cont && log.length ? log.pop() : null;
  const row = {...(g.research || previous || {}), id, at:previous?.at || at,
    by:g.by || previous?.by || '', added:(previous?.added || 0)+added,
    updated:(previous?.updated || 0)+updated};
  log.push(row);
  return log;
}
/* Which search found a place (3.88.0, for Filter's "From my AI guides"; by import since 3.88.1, so one import can be removed from a
   merged guide). Each import row has an id, and each place (and tour) lists the imports that found it (found). askedOf: a row's
   Focus key ("film", "everything") and, for the other kinds of guide, the kind ("tours", "trips", "springs"…). */
function askedOf(topic, r){
  const kind = topic || r?.kind || '', out = kind && kind !== 'land' ? [kind] : [];
  if(r?.focus && (r.focus !== 'everything' || !out.length)) out.push(r.focus);
  return out;
}
const sameGuidePlace = (a, b) => !!(a.id && a.id === b.id) || normText(a.name) === normText(b.name) || samePlace(a, b);
/* A guide saved before 3.88.1, with ids and found filled in from what is certain: new places were always added at the end, so each
   row's "added" count says which places it brought; the newest reply is kept whole; a walking tour's stops came with the only tours
   import; and a writer's words on another's place came with the only import of theirs that updated any. A place from before imports were listed keeps none. */
const importRows = g => (Array.isArray(g.imports) ? g.imports : []).filter(r => r && typeof r === 'object').map((r, i) => r.id ? r : {...r, id: 'i' + (+r.at || 0).toString(36) + '-' + i});
function stampGuide(g){
  const places = g.places || [], old = Array.isArray(g.imports) ? g.imports : [];
  if(old.every(r => r?.id) && places.every(p => p.found) && old.length) return g;
  const rows = importRows(g), n = rows.length, L = g.latest;
  const whole = n >= (g.count || 1), from = places.map(() => new Set());
  let at = places.length - rows.reduce((s, r) => s + (+r.added || 0), 0);
  if(at >= 0 && n){
    if(whole && at <= (+rows[0].updated || 0)) for(let i = 0; i < at; i++) from[i].add(rows[0].id);   // Start fresh kept its places without counting them again
    for(const r of rows) for(let k = 0; k < (+r.added || 0); k++) from[at++].add(r.id);
  }
  const walks = rows.filter(r => r.kind === 'tours'), walk = whole && walks.length === 1 ? walks[0].id : null;
  const by = (w, f) => { const x = rows.filter(r => r.by === w); if(x.some(r => f.has(r.id))) return null; const u = x.filter(r => +r.updated); return whole && u.length === 1 ? u[0].id : null; };   // the only one of theirs that added to a place already here
  const out = places.map((p, i) => { const f = from[i], {asked, ...rest} = p; if(p.found) return p;
    if(n && L && (L.places || []).some(q => sameGuidePlace(p, q))) f.add(rows[n-1].id);
    if(walk && (g.tours || []).some(t => t.stops.some(q => sameGuidePlace(p, q)))) f.add(walk);
    for(const w of Object.keys(p.voices || {})) { const id = by(w, f); if(id) f.add(id); }
    for(const k of asked || []) if(!rows.some(r => f.has(r.id) && askedOf(g.topic, r).includes(k))) rows.filter(r => askedOf(g.topic, r).includes(k)).forEach(r => f.add(r.id));
    return {...rest, found: rows.map(r => r.id).filter(id => f.has(id))}; });
  const tours = g.tours && g.tours.map(t => t.found ? t : {...t, found: walk ? [walk] : L && n && (L.tours || []).some(x => normText(x.name) === normText(t.name)) ? [rows[n-1].id] : []});
  return {...g, places: out, imports: rows, ...(tours ? {tours} : {})};
}
function guideTags(g){   // for each place, in order: {asked, by: the searches of each import that found it, last: in the newest import}
  const s = stampGuide(g), rows = s.imports || [], last = rows[rows.length - 1];
  return (s.places || []).map(p => { const mine = rows.filter(r => (p.found || []).includes(r.id));
    return {last: !last || mine.includes(last), by: mine.length ? mine.map(r => askedOf(g.topic, r)) : [askedOf(g.topic)], asked: [...new Set([...askedOf(g.topic), ...mine.flatMap(r => askedOf(g.topic, r))])]}; });
}
/* Take one import back out of a merged guide ('early': those from before imports were listed). A place only it found goes; one that
   another import found too stays. Its writer's words go when nothing else here is by that writer. null: nothing left of the guide. */
function guideWithout(g, id){
  const s = stampGuide(g), row = s.imports.find(r => r.id === id), early = id === 'early', extra = Math.max(0, (g.count || 1) - s.imports.length);
  if(!row && !(early && extra)) return s;
  const imports = s.imports.filter(r => r !== row); if(!imports.length && (early || !extra)) return null;
  const left = new Set(imports.map(r => r.by).filter(Boolean)), gone = row?.by && !left.has(row.by) && !extra ? row.by : '';
  const tours = (s.tours || []).map(t => ({...t, found: t.found.filter(x => x !== id)})).filter((t, i) => t.found.length || (!s.tours[i].found.includes(id) && !(early && !s.tours[i].found.length)));
  const stop = p => tours.some(t => t.stops.some(q => sameGuidePlace(p, q)));
  const words = e => { if(!gone || !e?.voices?.[gone]) return e; const {[gone]: v, ...voices} = e.voices, ks = Object.keys(voices), k = ks[ks.length - 1]; if(!k) return e;
    const own = f => new Set((v[f] || []).map(normText)), others = f => new Set(ks.flatMap(x => (voices[x][f] || []).map(normText))), cut = f => { const a = own(f), b = others(f); return (e[f] || []).filter(x => !a.has(normText(x)) || b.has(normText(x))); };
    return {...e, voices, summary: e.summary === v.summary ? voices[k].summary || '' : e.summary, seeToday: e.seeToday === v.seeToday ? voices[k].seeToday || '' : e.seeToday, keyPoints: cut('keyPoints'), trivia: cut('trivia')}; };
  const places = s.places.filter(p => { if(early ? p.found.length : !p.found.includes(id) || p.found.length > 1) return true;
    return stop(p) || (!early && Object.keys(p.voices || {}).some(w => w !== row.by && left.has(w))); })   // words by another writer: one of theirs found it too
    .map(p => words({...p, found: imports.length === 1 && !(extra && !early) ? [imports[0].id] : p.found.filter(x => x !== id)}));   // one import left: everything here is its
  if(!places.length && !tours.length) return null;
  const last = row && row === s.imports[s.imports.length - 1], {latest, ...rest} = s;
  return {...rest, ...(last ? {} : {latest}), area: words(s.area), places, imports, count: Math.max(1, (g.count || 1) - (early ? extra : 1)), ...(s.tours ? {tours} : {})};
}
function addGuideTo(list, g){
  const c = guideCentre(g);
  const mode = g.mode || 'history', topic = g.topic || '';   // history, nature, hot-springs and fishing guides for the same spot stay separate
  const reach = topic ? 8000 : GUIDE_AREA_M;   // regional guides merge when centred within five miles
  const host = c && list.slice().reverse().find(x => { const xc = guideCentre(x); return (x.mode || 'history') === mode && (x.topic || '') === topic && xc && metres(xc, c) <= reach; });
  const at = Date.now();
  // the next part of the same reply: not another guide, and "keep only the newest" keeps every part of it
  const L = host?.latest, cont = !!(host && g.parts && L && L.parts === g.parts && !(L.partsSeen || []).includes(g.part) &&
    (!L.research || !g.research || JSON.stringify(L.research) === JSON.stringify(g.research)));
  const known = host && stampGuide(host), rows = known?.imports || [], id = cont && rows.length ? rows[rows.length - 1].id : newGuideId(rows);
  g = {...g, places: g.places.map(p => ({...p, found: [id]})), ...(g.tours ? {tours: g.tours.map(t => ({...t, found: [id]}))} : {})};
  const first = g.part ? {...g, partsSeen: [g.part]} : g;
  if(!host){
    const saved = {...g, id: newGuideId(list), savedAt: at, count: 1, latest: first, imports:importHistory(null,g,false,g.places.length,0,at,id)};
    list.push(saved); return {guide: saved, merged: false, added: g.places.length, updated: 0};
  }
  const {area, places, added, updated, tours} = foldGuide(known, g);
  const latest = cont ? {...L, ...foldGuide(L, g), partsSeen: [...L.partsSeen, g.part]} : first;
  delete latest.added; delete latest.updated;
  const merged = {...host, area, places, ...(tours ? {tours} : {}), count: cont ? (host.count || 1) : (host.count || 1) + 1, savedAt: at, latest, imports:importHistory(known,g,cont,added,updated,at,id)};
  list.splice(list.indexOf(host), 1); list.push(merged);
  return {guide: merged, merged: true, added, updated, cont};
}
/* Fold guide g's area and places into base's: the same place found twice becomes one */
function foldGuide(base, g){
  const places = (base.places || []).slice(); let added = 0, updated = 0;
  for(const p of g.places){
    // Re-pasting a spot answer can repair an older address-only entry.
    const repair = p.geocoded === 'kept' && p.address && p.located?.startsWith('Placed at your pin.');
    const i = places.findIndex(q => samePlace(q, p) || (repair && !hasPos(q) && q.address === p.address &&
      q.name === p.name && !(q.id && p.id && q.id !== p.id)));
    if(i >= 0){ places[i] = mergeEntry(places[i], p); updated++; } else { places.push(p); added++; }
  }
  const area = mergeEntry(base.area || {}, g.area || {});
  area.name = (base.area && base.area.name) || area.name; area.lat = base.area && base.area.lat != null ? base.area.lat : area.lat; area.lon = base.area && base.area.lon != null ? base.area.lon : area.lon;
  const tours = foldTours(base.tours, g.tours);
  return {area, places, added, updated, ...(tours.length ? {tours} : {})};
}
/* 3.61.0: walking tours of two guides for the same spot: the same tour (by name) takes the newer copy */
function foldTours(a, b){ const out = (a || []).slice();
  for(const t of b || []){ const i = out.findIndex(x => normText(x.name) === normText(t.name)); if(i >= 0) out[i] = {...t, found: [...new Set([...(out[i].found || []), ...(t.found || [])])]}; else out.push(t); }
  return out.slice(-12); }
/* Keep only the newest guide imported for that area */
function guideStartFresh(id){ const list = guidesFresh(); const i = list.findIndex(g => g.id === id); if(i < 0 || !list[i].latest) return true;
  const last = list[i].imports?.slice(-1) || [];
  list[i] = {...list[i], imports:last, area: list[i].latest.area, places: list[i].latest.places, tours: list[i].latest.tours, count: 1, savedAt: Date.now()}; return saveGuides(list); }
/* The newest guide entry for a Wikidata ID, if any */
function guideFor(qid){ let hit = null; for(const g of loadGuides()) for(const p of g.places || []) if(p.id === qid) hit = p; return voiced(hit); }

/* ---------- Translation: in place, Google Translate, or Claude ---------- */
/* Under any passage in another language: [Translate] translates it here; [Google] and [Claude] open it there.
   Translations are kept on the device so a passage is only translated once. */
const XL = {texts: new Map(), shown: new Set(), cache: null};
function xlCache(){ if(!XL.cache){ try{ XL.cache = JSON.parse(localStorage.getItem('wander.xl') || '{}'); }catch(e){ XL.cache = {}; } } return XL.cache; }
function xlSave(){ try{ const c = xlCache(), keys = Object.keys(c); for(const k of keys.slice(0, Math.max(0, keys.length - 300))) delete c[k]; localStorage.setItem('wander.xl', JSON.stringify(c)); }catch(e){} }
const xlKey = (lang, text) => { const s = lang + '|' + text; let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return 'x' + (h >>> 0).toString(36) + s.length.toString(36); };
function claudeTranslateURL(text, lang, about){
  const to = langName(state.userLang);
  const prompt = `Translate this ${langName(lang)} text into ${to}${about ? ` (it is about ${about})` : ''}.
- Translate faithfully and completely; do not summarise.
- The first time a place or person is named, give the name in ${to === 'English' ? 'romanised' : 'your'} form with the original script in brackets.
- Where a ${to}-speaking reader would need it, explain a historical or cultural term briefly in brackets.
- Reply with the translation only, then one line listing any terms you explained.

${text.slice(0, 4000)}`;
  return 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
}
function xlateHTML(text, lang, opts = {}){
  const ul = state.userLang; text = String(text || '').trim();
  if(!text || !lang || lang.split('-')[0] === ul) return '';
  const k = xlKey(lang, text); XL.texts.set(k, {text, lang, opts});
  const tr = XL.shown.has(k) && xlCache()[k];
  const google = opts.googleURL || `https://translate.google.com/?sl=${encodeURIComponent(lang)}&tl=${ul}&op=translate&text=${encodeURIComponent(text.slice(0, 1800))}`;
  return `<div class="xl" data-xl="${k}">${tr ? `<p class="xl-out" lang="${esc(ul)}">${esc(tr)}<small>Machine translation · ${esc(langName(lang))}</small>${listenHTML(tr, langName(ul))}</p>` : ''}<span class="xl-row">`
    + `<button type="button" class="xl-b" data-xl-act="in">${tr ? 'Hide translation' : 'Translate'}</button>`
    + `<a class="xl-b" target="_blank" rel="noopener" href="${esc(google)}">Google</a>`
    + `<a class="xl-b" target="_blank" rel="noopener" href="${esc(claudeTranslateURL(text, lang, opts.about))}">Claude</a></span></div>`;
}
/* Split text into pieces of at most n UTF-8 bytes, at sentence breaks where possible */
function xlChunks(text, n){
  const enc = new TextEncoder(), out = []; let cur = '';
  const push = piece => { if(enc.encode(piece).length <= n){ out.push(piece); return; } let part = ''; for(const ch of piece){ if(enc.encode(part + ch).length > n){ out.push(part); part = ''; } part += ch; } if(part) out.push(part); };
  for(const line of text.split(/\n+/)){
    for(const s of sentences(line)){ const next = cur ? cur + ' ' + s : s; if(enc.encode(next).length > n && cur){ push(cur); cur = s; } else cur = next; }
    if(cur){ push(cur); cur = ''; }
    out.push('\n');
  }
  return out.filter((x, i, a) => !(x === '\n' && (i === 0 || a[i-1] === '\n'))).slice(0, -1);
}
function translationEmail(){
  const email = wRead('translationEmail').v;
  return typeof email === 'string' ? email.trim() : '';
}
async function machineTranslate(text, from, to){
  // The browser's own on-device translator where it has one (desktop Chrome); otherwise MyMemory, a free service
  // (only when the language is already on the device, and never waiting long: it can stall)
  const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);
  try{
    if('Translator' in self){
      const av = await within(1500, self.Translator.availability({sourceLanguage: from, targetLanguage: to}));
      if(av === 'available'){ const t = await within(4000, self.Translator.create({sourceLanguage: from, targetLanguage: to})); return await within(8000, t.translate(text)); }
    }
  }catch(e){}
  let out = '';
  for(const c of xlChunks(text, 480)){
    if(c === '\n'){ out += '\n'; continue; }
    const params = new URLSearchParams({q: c, langpair: `${from}|${to}`});
    const email = translationEmail();
    if(email) params.set('de', email);
    let d;
    try{ d = await fetchJSON('https://api.mymemory.translated.net/get?' + params, 15000, undefined, email ? 'no-store' : 'default'); }
    catch(e){ if(/^HTTP 429/.test(e.message || '')) xlLimit(''); throw e; }
    const t = d && d.responseData && d.responseData.translatedText;
    if(/USED ALL AVAILABLE FREE TRANSLATIONS/i.test(t || '') || +(d && d.responseStatus) === 429) xlLimit(t);
    if(!t || +d.responseStatus !== 200 || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(t)) throw new Error('quota');
    out += (out && !out.endsWith('\n') ? ' ' : '') + t;
  }
  if(XL.limit){ XL.limit = null; dispatchEvent(new Event('wander:xllimit')); }
  return out;
}
// MyMemory's daily limit: it answers "YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN 10 HOURS 28 MINUTES…"
// in place of a translation. Remembered for the visit until then (the main page shows it in the sources chip).
function xlLimit(text){
  const m = /NEXT AVAILABLE IN\s+(?:(\d+)\s*HOURS?)?\s*(?:(\d+)\s*MINUTES?)?/i.exec(text || '');
  const ms = m && (m[1] || m[2]) ? ((+m[1] || 0) * 60 + (+m[2] || 0) + 1) * 60000 : 0;
  XL.limit = {at: Date.now(), until: ms ? Date.now() + ms : 0, email: !!translationEmail()};
  dispatchEvent(new Event('wander:xllimit'));
}
function xlLimitNow(){
  const L = XL.limit; if(!L) return null;
  if(L.until ? Date.now() > L.until : Date.now() - L.at > 6 * 3600e3){ XL.limit = null; return null; }
  return L;
}
function xlLimitText(L){
  const left = L.until ? Math.max(1, Math.round((L.until - Date.now()) / 60000)) : 0;
  const when = !left ? '' : left >= 90 ? ' It resets in about ' + Math.round(left / 60) + ' hours.' : ' It resets in about ' + left + ' minutes.';
  return 'Today’s free translation limit is used up.' + when + (L.email ? '' : ' Adding a translation email in Settings → Search & display raises it.');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-xl-act]'); if(!b) return;
  const box = b.closest('[data-xl]'), k = box.dataset.xl, item = XL.texts.get(k); if(!item) return;
  if(XL.shown.has(k)){ XL.shown.delete(k); box.outerHTML = xlateHTML(item.text, item.lang, item.opts); return; }
  if(!xlCache()[k]){
    b.disabled = true; b.textContent = 'Translating…';
    try{ xlCache()[k] = await machineTranslate(item.text, item.lang.split('-')[0], state.userLang); xlSave(); }
    catch(err){ b.disabled = false; b.textContent = 'Translate';
      box.querySelector('.xl-note')?.remove(); const L = xlLimitNow();
      box.insertAdjacentHTML('beforeend', '<small class="xl-note">' + (L ? esc(xlLimitText(L)) + ' Try Google or Claude meanwhile.' : 'The free translator isn’t answering (it allows a limited amount a day). Try Google or Claude.') + '</small>'); return; }
  }
  XL.shown.add(k);
  const fresh = document.querySelector(`[data-xl="${k}"]`); if(fresh) fresh.outerHTML = xlateHTML(item.text, item.lang, item.opts);
});

/* ---------- Installable app: keep the app and what it has loaded for use offline ---------- */
/* The app opens from its saved copy; a newer version downloads in the background and is used from the next open.
   Settings → App shows the version and, once a newer one is saved, a Reload button to switch now (#appVer, #appReload);
   a small pop-up over the bottom of the map offers the same (#updPop) until it is closed for that version (wander.updSkip). */
const APPV = {saved: false, ready: ''};
function appVerShow(){
  const el = document.getElementById('appVer'), btn = document.getElementById('appReload'); if(!el) return;
  const newer = APPV.ready && APPV.ready !== WANDER_VERSION;
  el.textContent = newer ? `Version ${APPV.ready} is ready` : `Version ${WANDER_VERSION}${APPV.saved ? ' · saved for offline' : ''}`;
  if(btn) btn.hidden = !newer;
  const pop = document.getElementById('updPop'); if(!pop) return;
  let skip = ''; try{ skip = JSON.parse(localStorage.getItem('wander.updSkip')) || ''; }catch(e){}
  pop.hidden = !newer || skip === APPV.ready;
  if(!pop.hidden) pop.querySelector('b').textContent = APPV.ready;
}
if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
  const sw = navigator.serviceWorker;
  sw.addEventListener('message', e => { const v = e.data && e.data.wanderVersion; if(v){ APPV.saved = true; APPV.ready = v; appVerShow(); } });
  addEventListener('load', () => {
    sw.register('sw.js').then(reg => {
      if(sw.controller) sw.controller.postMessage('wander-version');
      // A phone app is often brought back rather than reopened: look for a new version then too (at most every 30 min)
      let last = Date.now();
      document.addEventListener('visibilitychange', () => {
        if(document.visibilityState === 'visible' && Date.now() - last > 30 * 60e3){ last = Date.now(); reg.update().catch(() => {}); }
      });
    }).catch(() => {});
    sw.addEventListener('controllerchange', () => sw.controller && sw.controller.postMessage('wander-version'));
    // Ask the phone not to clear the saved app when space runs low (home-screen apps only: some browsers ask the user)
    const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if(installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    appVerShow();
  });
  document.addEventListener('click', e => {
    if(!e.target.closest) return;
    if(e.target.closest('#appReload, #updReload')) location.reload();
    else if(e.target.closest('#updClose')){ try{ localStorage.setItem('wander.updSkip', JSON.stringify(APPV.ready)); }catch(err){} appVerShow(); }
  });
}

/* ---------- Wikipedia links in text, with a preview panel ---------- */
/* Two sources of links, both checked against Wikipedia before use:
   - Wikipedia text: the links that article itself contains (plain-text summaries lose them; this puts them back).
   - AI guide text: the terms the assistant listed with their Wikipedia titles.
   Elements opt in with data-wl="a:<lang>:<article title>" or data-wl="t:<key>" (a term list registered with wlTerms). */
const WL = {links: new Map(), terms: new Map(), pending: new Map(), seen: null};
function wlSeen(){ if(!WL.seen){ try{ WL.seen = JSON.parse(localStorage.getItem('wander.wl') || '{}'); }catch(e){ WL.seen = {}; } } return WL.seen; }
function wlSaveSeen(){ try{ const c = wlSeen(), k = Object.keys(c); for(const x of k.slice(0, Math.max(0, k.length - 1500))) delete c[x]; localStorage.setItem('wander.wl', JSON.stringify(c)); }catch(e){} }
/* Register a guide's term list; returns the key for data-wl="t:<key>" */
function wlTerms(terms){ if(!terms || !terms.length) return ''; const k = 'g' + xlKey('t', JSON.stringify(terms)); WL.terms.set(k, terms); return k; }
const wlUsable = t => t && t.length >= 4 && !/^\d+(s| BC| BCE| AD)?$/.test(t) && !/^(January|February|March|April|May|June|July|August|September|October|November|December) \d+$/.test(t)
  && !/^(List|Lists|Index|Outline|Category|Template|Portal|Help|Wikipedia) /.test(t);
async function wlLoad(spec){
  if(WL.pending.has(spec)) return WL.pending.get(spec);
  const job = (async () => {
    if(spec.startsWith('a:')){
      const [, lang, ...rest] = spec.split(':'), title = rest.join(':');
      const d = await fetchJSON(wikiURL(lang, {action:'query', titles:title, redirects:'1', prop:'links', pllimit:'max', plnamespace:'0'}), 15000);
      const page = d.query && d.query.pages && d.query.pages[0], out = [];
      for(const l of (page && page.links) || []){ const text = l.title.replace(/\s*\([^)]*\)$/, ''); if(wlUsable(text) && text !== title) out.push({text, title: l.title, lang}); }
      WL.links.set(spec, out);
    } else {
      const terms = WL.terms.get(spec.slice(2)) || [], seen = wlSeen(), byLang = {};
      for(const t of terms){ const k = t.lang + '|' + t.title; if(!(k in seen)) (byLang[t.lang] = byLang[t.lang] || []).push(t.title); }
      for(const lang in byLang){
        const titles = [...new Set(byLang[lang])].slice(0, 50);
        const d = await fetchJSON(wikiURL(lang, {action:'query', titles:titles.join('|'), redirects:'1', prop:'pageprops', ppprop:'disambiguation'}), 15000);
        const map = {}; for(const n of [...(d.query?.normalized || []), ...(d.query?.redirects || [])]) map[n.from] = n.to;
        const ok = {}; for(const p of d.query?.pages || []) if(!p.missing && !p.invalid && !(p.pageprops && 'disambiguation' in p.pageprops)) ok[p.title] = true;
        for(const t of titles){ let r = t; for(let i = 0; i < 3 && map[r]; i++) r = map[r]; seen[lang + '|' + t] = ok[r] ? r : ''; }
      }
      wlSaveSeen();
    }
  })().catch(() => { if(spec.startsWith('a:')) WL.links.set(spec, []); }).finally(() => WL.pending.delete(spec));
  WL.pending.set(spec, job); return job;
}
function wlListFor(spec){
  if(spec.startsWith('a:')) return WL.links.has(spec) ? WL.links.get(spec) : null;
  const terms = WL.terms.get(spec.slice(2)); if(!terms) return [];
  const seen = wlSeen(); if(terms.some(t => !((t.lang + '|' + t.title) in seen))) return null;
  return terms.filter(t => seen[t.lang + '|' + t.title]).map(t => ({text: t.text, title: seen[t.lang + '|' + t.title], lang: t.lang}));
}
/* Wrap the first mention of each linkable term inside el (text only; never inside links, buttons or translations) */
function wlLinkIn(el, list, max = 12){
  const isWord = c => !!c && /[\p{L}\p{N}]/u.test(c);
  const cjk = s => /[　-鿿가-힯]/.test(s);
  let made = 0;
  for(const t of [...list].sort((a, b) => b.text.length - a.text.length)){
    if(made >= max) break;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {acceptNode: n => n.parentElement.closest('a,button,.xl,.wl,.wdn,script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    for(let n; (n = walk.nextNode());){
      const s = n.nodeValue; let i = s.indexOf(t.text);
      if(i < 0 && !cjk(t.text)){ const j = s.toLowerCase().indexOf(t.text.toLowerCase()); if(j >= 0 && t.text.length >= 8) i = j; }
      if(i < 0) continue;
      if(!cjk(t.text) && (isWord(s[i - 1]) || isWord(s[i + t.text.length]))) continue;   // whole words only
      const a = document.createElement('a');
      a.className = 'wl'; a.href = `https://${t.lang}.wikipedia.org/wiki/${encodeURIComponent(t.title.replace(/ /g, '_'))}`;
      a.dataset.lang = t.lang; a.dataset.title = t.title; a.textContent = s.slice(i, i + t.text.length);
      const rest = n.splitText(i); rest.nodeValue = rest.nodeValue.slice(t.text.length); n.parentNode.insertBefore(a, rest);
      made++; break;
    }
  }
}
/* Link every opted-in element on the page; elements whose links are still loading are linked when they arrive */
function applyWikiLinks(root = document){
  linkWdNames(root);
  for(const el of root.querySelectorAll('[data-wl]:not([data-wl-done])')){
    const spec = el.dataset.wl, list = wlListFor(spec);
    if(list === null){ wlLoad(spec).then(() => applyWikiLinks(document)); continue; }
    if(list.length) wlLinkIn(el, list);
    el.dataset.wlDone = '1';
  }
}

/* The panel a link opens: the article's summary, then Read on Wikipedia (in the browser) or open it as a place */
(function(){
  const css = document.createElement('style');
  css.textContent = `a.wl{color:inherit;text-decoration:underline;text-decoration-style:dotted;text-decoration-color:var(--brass);text-decoration-thickness:1.5px;text-underline-offset:3px}
.wlp{position:fixed;inset:0;z-index:1200;background:rgba(5,16,17,.5);display:flex;align-items:flex-end;justify-content:center;padding-top:calc(env(safe-area-inset-top) + 12px)}
.wlp[hidden]{display:none}
.wlp-panel{position:relative;width:100%;max-width:560px;max-height:100%;overflow:auto;overscroll-behavior:contain;background:var(--raise);color:var(--ink);border-radius:20px 20px 0 0;box-shadow:var(--shadow);padding-bottom:calc(env(safe-area-inset-bottom) + 18px)}
.wlp-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:16px 16px 10px 20px;background:var(--raise)}
.wlp-head b{flex:1;font:600 21px/1.25 var(--serif)}
.wlp-x{width:38px;height:38px;border-radius:50%;flex:none;display:grid;place-items:center;background:var(--surface);color:var(--ink);border:1px solid var(--rule)}
.wlp-body{padding:0 20px}
.wlp img{display:block;width:100%;max-height:34vh;max-height:34dvh;object-fit:cover;margin-bottom:12px}
.wlp-desc{font-size:13.5px;color:var(--muted);margin:0 0 8px}
.wlp-text{font-size:15.5px;line-height:1.6;margin:0}
.wlp-btns{display:flex;flex-direction:column;gap:8px;margin-top:16px}
.wlp-btns a{display:flex;align-items:center;justify-content:center;height:46px;border-radius:12px;font-weight:500;font-size:15px;text-decoration:none}
.wlp-open{background:var(--brass);color:var(--on-brass)}
.wlp-place{border:1px solid var(--rule);color:var(--ink);background:var(--surface)}
.wlp-src{font-size:12px;color:var(--muted);margin:12px 0 0}
.wlp-load{color:var(--muted);font-size:14px;margin:6px 0 0}`;
  document.head.append(css);
})();
function wlPanel(){
  let p = document.getElementById('wlp'); if(p) return p;
  p = document.createElement('div'); p.id = 'wlp'; p.className = 'wlp'; p.hidden = true;
  p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-label', 'Wikipedia article');
  p.innerHTML = `<div class="wlp-panel"><div class="wlp-head"><b id="wlpTitle"></b><button type="button" class="wlp-x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div id="wlpContent"></div></div>`;
  document.body.append(p);
  const close = () => { p.hidden = true; document.body.style.overflow = ''; };
  p.addEventListener('click', e => { if(e.target === p || e.target.closest('.wlp-x')) close(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !p.hidden) close(); });
  return p;
}
async function openWikiPanel(lang, title){
  const p = wlPanel(), url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
  const buttons = qid => `<div class="wlp-btns"><a class="wlp-open" href="${esc(url)}" target="_blank" rel="noopener">Read on Wikipedia ↗</a>`
    + (qid ? `<a class="wlp-place" href="place.html?${esc(new URLSearchParams({id: qid, lang: state.userLang, t: title}).toString())}">Open as a place in Wander</a>` : '') + `</div>`;
  $('#wlpTitle').textContent = title; $('#wlpTitle').lang = lang;
  $('#wlpContent').innerHTML = `<div class="wlp-body"><p class="wlp-load"><span class="spin"></span>Loading…</p>${buttons('')}</div>`;
  p.hidden = false; document.body.style.overflow = 'hidden';
  try{
    const d = await fetchJSON(wikiURL(lang, {action:'query', titles:title, redirects:'1', prop:'extracts|pageimages|pageprops|info', exintro:'1', explaintext:'1',
      piprop:'thumbnail', pithumbsize:'500', ppprop:'wikibase_item|wikibase-shortdesc', inprop:'url'}), 15000);
    const pg = d.query && d.query.pages && d.query.pages[0];
    if(!pg || pg.missing) throw new Error('missing');
    if($('#wlpTitle').textContent !== title) return;   // another link was opened meanwhile
    const pp = pg.pageprops || {}, text = trimText((pg.extract || '').replace(/\n+/g, '\n'), 1100);
    $('#wlpTitle').textContent = pg.title;
    $('#wlpContent').innerHTML = (pg.thumbnail ? `<img alt="" src="${esc(pg.thumbnail.source)}">` : '')
      + `<div class="wlp-body">${pp['wikibase-shortdesc'] ? `<p class="wlp-desc">${esc(cap(pp['wikibase-shortdesc']))}</p>` : ''}`
      + `<p class="wlp-text" lang="${esc(lang)}" style="white-space:pre-line">${esc(text || 'This article has no summary.')}</p>`
      + (text ? xlateHTML(text, lang, {about: pg.title, googleURL: translateLink(lang, pg.title)}) : '')
      + buttons(pp.wikibase_item) + `<p class="wlp-src">From ${esc(langName(lang))} Wikipedia (CC BY-SA)</p></div>`;
  }catch(e){
    $('#wlpContent').innerHTML = `<div class="wlp-body"><p class="wlp-load">Couldn’t load a preview${navigator.onLine === false ? ' while offline' : ''}.</p>${buttons('')}</div>`;
  }
}
document.addEventListener('click', e => {
  const a = e.target.closest('a.wl'); if(!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); openWikiPanel(a.dataset.lang, a.dataset.title);
});

/* ---------- A light haptic tap ---------- */
/* Android: the vibration API. iPhone: Safari has no vibration API, but toggling its built-in switch control
   (an <input type="checkbox" switch>) plays the system's light haptic on iOS 18 and later, so tap a hidden one.
   Call only from a tap or click. Silently does nothing where neither is available. */
const haptic = (() => {
  let label = null;
  return () => {
    try{ if(navigator.vibrate && navigator.vibrate(12)) return; }catch(e){}
    try{
      if(!label){
        label = document.createElement('label'); label.setAttribute('aria-hidden', 'true');
        label.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
        const input = document.createElement('input'); input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
        label.append(input); document.body.append(label);
      }
      label.click();
    }catch(e){}
  };
})();

/* ---------- Timeline (3.30.0): one vertical timeline for an area or a place, oldest at the top ----------
   Moments come from Wikipedia (dated sentences), Wikidata (founded, opened, events…), the AI guide and old photos;
   tlMerge joins the same moment from two sources. A card shows tlPreviewHTML: a bar of the whole span to scale,
   the first four moments (tap one to read it) and "Open timeline", which opens the full view (tlOpen):
   true-scale line coloured by world era, the country's own period names in a strip beside it, centuries,
   empty stretches folded, crowded moments grouped, moments opened in place, the deep past on a ×10 scale above.
   The preview is plain HTML (it survives morphHTML redraws); its clicks are handled from document. */
const TL = {sets: new Map(), liOpen: new Set(), V: null};
const TL_NOW = new Date().getFullYear();
/* Eras: worldwide, rough on purpose (local periods differ); "Living memory" is the last 80 years. They colour the line. */
const TL_ERAS = [{n: 'Ancient & earlier', s: 'Ancient', to: 500}, {n: 'Medieval', to: 1500}, {n: 'Early modern', to: 1800}, {n: 'Modern', to: TL_NOW - 80}, {n: 'Living memory', to: 1e9}];
const tlEraOf = y => TL_ERAS.findIndex(e => y < e.to);
/* Each country's own periods, named in a strip beside the line. A period ends where the next begins, unless it gives an end. */
const TL_PERIODS = {
  jp: [['Jōmon', -14000], ['Yayoi', -300], ['Kofun', 250], ['Asuka', 538], ['Nara', 710], ['Heian', 794], ['Kamakura', 1185, 1333], ['Muromachi', 1336],
       ['Azuchi–Momoyama', 1573], ['Edo', 1603], ['Meiji', 1868], ['Taishō', 1912], ['Shōwa', 1926], ['Heisei', 1989], ['Reiwa', 2019]],
  gb: [['Neolithic', -4000], ['Bronze Age', -2500], ['Iron Age', -800], ['Roman', 43], ['Anglo-Saxon', 410], ['Norman', 1066], ['Plantagenet', 1154], ['Tudor', 1485],
       ['Stuart', 1603], ['Georgian', 1714], ['Victorian', 1837], ['Edwardian', 1901, 1914]],
  'gb-sct': [['Neolithic', -4000], ['Bronze Age', -2500], ['Iron Age', -800], ['Pictish', 300], ['Kingdom of Alba', 900], ['Stewart', 1371], ['Georgian', 1714],
       ['Victorian', 1837], ['Edwardian', 1901, 1914]],
  'gb-wls': [['Neolithic', -4000], ['Bronze Age', -2500], ['Iron Age', -800], ['Roman', 48], ['Early Medieval', 410], ['Age of the Princes', 1066], ['Late Medieval', 1283],
       ['Tudor', 1485], ['Stuart', 1603], ['Georgian', 1714], ['Victorian', 1837], ['Edwardian', 1901, 1914]],
  ie: [['Mesolithic', -8000], ['Neolithic', -4000], ['Bronze Age', -2500], ['Iron Age', -600], ['Early Christian', 431], ['Viking Age', 795], ['Anglo-Norman', 1169],
       ['Tudor', 1534], ['Plantation', 1609], ['Georgian', 1714], ['Union', 1801], ['Free State', 1922], ['Republic', 1949]],
  'gb-nir': [['Mesolithic', -8000], ['Neolithic', -4000], ['Bronze Age', -2500], ['Iron Age', -600], ['Early Christian', 431], ['Viking Age', 795], ['Anglo-Norman', 1169],
       ['Tudor', 1534], ['Plantation', 1609], ['Georgian', 1714], ['Victorian', 1837], ['Edwardian', 1901, 1914]],
  us: [['Paleo-Indian', -13000], ['Archaic', -8000], ['Formative', -1000], ['Colonial', 1565], ['Revolutionary', 1765], ['Early Republic', 1789], ['Antebellum', 1815],
       ['Civil War', 1861], ['Reconstruction', 1865], ['Gilded Age', 1877], ['Progressive Era', 1896], ['Interwar', 1918], ['World War II', 1941], ['Postwar', 1945, 1965]],
  cn: [['Neolithic', -8000], ['Xia', -2070], ['Shang', -1600], ['Western Zhou', -1046], ['Spring and Autumn', -770], ['Warring States', -475], ['Qin', -221], ['Han', -202],
       ['Three Kingdoms', 220], ['Jin', 266], ['Northern and Southern', 420], ['Sui', 581], ['Tang', 618], ['Five Dynasties', 907], ['Song', 960], ['Yuan', 1271],
       ['Ming', 1368], ['Qing', 1644], ['Republic', 1912], ['People\'s Republic', 1949]],
  kr: [['Jeulmun', -8000], ['Mumun', -1500], ['Proto–Three Kingdoms', -300], ['Three Kingdoms', -57], ['Unified Silla', 668], ['Goryeo', 918], ['Joseon', 1392],
       ['Korean Empire', 1897], ['Japanese rule', 1910], ['Liberation', 1945], ['Republic', 1948]],
  fr: [['Neolithic', -6000], ['Bronze Age', -2200], ['Iron Age', -800], ['Gallo-Roman', -50], ['Merovingian', 481], ['Carolingian', 751], ['Capetian', 987], ['Valois', 1328],
       ['Bourbon', 1589], ['Revolution', 1789], ['First Empire', 1804], ['Restoration', 1815], ['July Monarchy', 1830], ['Second Republic', 1848], ['Second Empire', 1852],
       ['Third Republic', 1870], ['Vichy', 1940], ['Fourth Republic', 1946], ['Fifth Republic', 1958]],
  it: [['Neolithic', -6000], ['Bronze Age', -2200], ['Iron Age', -900], ['Roman Republic', -509], ['Roman Empire', -27], ['Early Middle Ages', 476], ['High Middle Ages', 1000],
       ['Renaissance', 1400], ['Baroque', 1600], ['Enlightenment', 1700], ['Napoleonic', 1796], ['Risorgimento', 1815], ['Kingdom of Italy', 1861], ['Fascist era', 1922], ['Republic', 1946]],
  de: [['Neolithic', -5500], ['Bronze Age', -2200], ['Iron Age', -800], ['Roman', -15], ['Migration Period', 375], ['Frankish', 481], ['Ottonian', 919], ['Salian', 1024],
       ['Hohenstaufen', 1138], ['Late Middle Ages', 1254], ['Reformation', 1517], ['Thirty Years\' War', 1618], ['Baroque', 1648], ['Napoleonic', 1803], ['German Confederation', 1815],
       ['German Empire', 1871], ['Weimar', 1918], ['Nazi era', 1933], ['Divided Germany', 1945], ['Reunified', 1990]],
  mx: [['Archaic', -8000], ['Preclassic', -2000], ['Classic', 250], ['Postclassic', 900], ['Conquest', 1519], ['New Spain', 1521], ['War of Independence', 1810],
       ['Early Republic', 1821], ['Reform', 1855], ['Porfiriato', 1876], ['Revolution', 1910, 1920]],
};
/* Which table: the country code from OpenStreetMap, and for the UK its nation (GB-SCT, GB-WLS, GB-NIR) */
/* A year for a date the guide gave in words: "Middle Jōmon period", "Edo period", "late Victorian". The current country's
   periods first, then any; early/middle/late pick a part of the period. Jōmon has its own sub-periods (its span is uneven). */
const TL_SUB = {'incipient jomon': -14000, 'initial jomon': -9000, 'early jomon': -5000, 'middle jomon': -3500, 'late jomon': -2500, 'final jomon': -1300};
const tlPlain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function tlYearOf(s, cc){
  const y = yearOf(s || ''); if(y) return y;
  const t = tlPlain(s); if(!t) return null;
  for(const k in TL_SUB) if(t.includes(k)) return {y: TL_SUB[k], label: tlFmtY(TL_SUB[k])};
  const order = [cc, ...Object.keys(TL_PERIODS).filter(c => c !== cc)].filter(c => TL_PERIODS[c]);
  for(const c of order) for(const p of tlPeriods(c)){
    const n = tlPlain(p.n); if(!new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(t)) continue;
    const to = Math.min(p.to, TL_NOW), part = /\bearly\b/.test(t) ? .15 : /\blate\b/.test(t) ? .85 : .5;   // a bare period: its middle
    const yy = Math.round(p.from + (to - p.from) * part); return {y: yy, label: tlFmtY(yy)};
  }
  return null;
}
const tlCountry = (cc, sub) => { cc = String(cc || '').toLowerCase(); sub = String(sub || '').toLowerCase(); return cc === 'gb' && TL_PERIODS[sub] ? sub : cc; };
const tlPeriods = cc => (TL_PERIODS[cc] || []).map(([n, from, to], i, a) => ({n, from, to: to ?? (a[i + 1] ? a[i + 1][1] : 1e9)}));
// a gradient through the eras between years y0 and y1; pos(year) gives where a year sits; blend: half the soft change at a boundary
const tlEraGrad = (pos, y0, y1, blend, unit) => { let i = Math.max(0, tlEraOf(y0)); const st = [`var(--e${i}) 0${unit}`];
  for(; i < TL_ERAS.length - 1 && TL_ERAS[i].to < y1; i++){ const p = pos(TL_ERAS[i].to); st.push(`var(--e${i}) ${(p - blend).toFixed(2)}${unit}`, `var(--e${i + 1}) ${(p + blend).toFixed(2)}${unit}`); }
  return st.join(', '); };
const tlFmtY = y => y < 0 ? `${-y} BCE` : y === 0 ? '1 CE' : String(y);
const tlAgo = y => { const a = TL_NOW - y; return a >= 1e6 ? `${fmtNum(+(a / 1e6).toPrecision(3))} million years ago` : a >= 10000 ? `${Math.round(a / 1000).toLocaleString('en')},000 years ago` : `c. ${(Math.round(a / 100) * 100).toLocaleString('en')} years ago`; };
const tlOrd = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const tlCentName = c => { const n = Math.floor(c / 100) + 1; return n <= 0 ? `${tlOrd(-Math.floor(c / 100))} century BCE` : `${tlOrd(n)} century`; };
const tlCentLabel = c => c > 0 ? `${c}s` : c === 0 ? '1 CE' : `${-c} BCE`;
const TL_SRC = {wiki: 'Wikipedia', wd: 'Wikidata', ai: 'AI guide', photo: 'Wikimedia Commons'};

/* Moments in: {y, date, text, src: wiki|wd|ai|photo, url, lang, wl (a data-wl spec), thumb, big, credit, qid, key (a Wikidata date:
   it joins any moment of its year)}. The same moment from two sources (same year, and the shorter text's words mostly
   in the longer, or a Wikidata date) becomes one, with Wikipedia's words. Out: sorted by year, each with srcs and i. */
const tlWords = s => new Set(String(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(the|and|was|were|its|for|with|became|becomes|from|this|that|into|has|had)$/.test(w)));
function tlMerge(raw){
  const out = [];
  for(const r of raw){
    if(!r || r.y == null || !isFinite(r.y) || r.y > TL_NOW || !String(r.text || '').trim()) continue;
    const same = r.src !== 'photo' && out.find(e => e.y === r.y && e.srcs[0] !== 'photo' && (r.key || e.key || (() => {
      const a = tlWords(r.text), b = tlWords(e.text), [s, l] = a.size <= b.size ? [a, b] : [b, a]; let n = 0; s.forEach(w => l.has(w) && n++); return s.size && n / s.size >= .5; })()));
    if(same){
      if(!same.srcs.includes(r.src)) same.srcs.push(r.src);
      same.links[r.src] = same.links[r.src] || r.url || ''; if(r.qid && !same.qid) same.qid = r.qid; if(r.thumb && !same.thumb) Object.assign(same, {thumb: r.thumb, big: r.big, credit: r.credit});
      if(r.src === 'wiki' && same.srcs[0] !== 'wiki' || same.key && !r.key){   // Wikipedia's words lead; any sentence beats a bare Wikidata label
        Object.assign(same, {text: r.text, date: r.date || same.date, lang: r.lang, wl: r.wl, key: r.key && same.key}); same.srcs = [r.src, ...same.srcs.filter(s => s !== r.src)]; }
      continue;
    }
    out.push({...r, text: String(r.text).trim(), date: r.date || tlFmtY(r.y), srcs: [r.src], links: {[r.src]: r.url || ''}});
  }
  out.sort((a, b) => a.y - b.y);
  out.forEach((e, i) => { e.i = i; e.kind = e.srcs.includes('photo') ? 'photo' : e.srcs.some(s => s === 'wiki' || s === 'wd') ? 'svc' : 'ai'; });
  return out;
}
/* The date a closed row shows: the year, or a short "c. 300 BCE" when the source gave words ("Middle Jōmon period") */
const tlShort = e => e.y < -10000 ? (TL_NOW - e.y >= 1e6 ? `${fmtNum(+((TL_NOW - e.y) / 1e6).toPrecision(3))}M yrs ago` : `${Math.round((TL_NOW - e.y) / 1000)},000 yrs ago`)
  : /\d/.test(e.date) ? e.date.replace(/^(\d+ )?[A-Z][a-z]+ (\d{4})$/, '$2') : `c. ${tlFmtY(e.y)}`;
const tlDot = e => 'k-' + e.kind;   // k-svc, k-ai, k-photo (plain .ai is taken by the main page)
function tlSrcLinks(e){
  const a = (href, t, ext = true) => href ? `<a href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t} ›</a>` : '';
  return e.srcs.map(s => s === 'ai' ? `<span>From your AI guide${e.links.ai ? ' · ' + a(e.links.ai, 'source') : ''}</span>`
    : s === 'photo' ? (a(e.links.photo, 'Wikimedia Commons') || '<span>Wikimedia Commons</span>') + (e.credit ? `<span class="cr">${esc(e.credit)}</span>` : '')
    : s === 'wd' && e.qid ? a(`place.html?${new URLSearchParams({id: e.qid, lang: (typeof state !== 'undefined' && state.userLang) || 'en', t: e.text})}`, 'More about this', false)
    : a(e.links[s], TL_SRC[s]) || `<span>${TL_SRC[s]}</span>`).join(' ');
}

/* ---------- the preview in a card ---------- */
function tlPreviewHTML(id, ev, o = {}){   // o: title (of the full view), cc (whose periods), head (heading; '' for none), n (moments listed)
  if(!ev || !ev.length) return '';
  TL.sets.set(id, {ev, title: o.title || 'Timeline', cc: o.cc || ''});
  const deepCut = Math.round((TL_NOW - 3000) / 100) * 100, main = ev.filter(e => e.y >= deepCut), old = ev.length - main.length;
  let rib = '';
  if(main.length && ev.length >= 3){
    const y0 = Math.floor(Math.min(main[0].y, TL_NOW - 20) / 10) * 10, span = TL_NOW - y0, W = 340, x = y => (y - y0) / span * 100;
    let dots = '';
    const cols = new Map();   // dots stack upward where they crowd; past 4 high, a count
    for(const e of main){ const c = Math.round(x(e.y) / 100 * W / 8), n = (cols.get(c) || 0) + 1; cols.set(c, n);
      if(n <= 4) dots += `<i class="tlp-dot ${tlDot(e)}" style="left:${(c * 8 / W * 100).toFixed(2)}%;top:${42 - (n - 1) * 8}px"></i>`; }
    for(const [c, n] of cols) if(n > 4) dots += `<span class="tlp-n" style="left:${(c * 8 / W * 100).toFixed(2)}%;top:4px">+${n - 4}</span>`;
    const step = [10, 20, 50, 100, 200, 500, 1000].find(s => span / s <= 6) || 1000;
    let tks = `<span class="tlp-tk start" style="left:0">${tlFmtY(y0)}</span>`;
    for(let t = Math.ceil((y0 + 1) / step) * step; t < TL_NOW; t += step){ const p = x(t) / 100 * W; if(p > 62 && W - p > 40) tks += `<span class="tlp-tk" style="left:${x(t).toFixed(2)}%">${tlFmtY(t)}</span>`; }
    tks += `<span class="tlp-tk end" style="left:100%">Now</span>`;
    rib = `<button type="button" class="tlp-rib" data-tlopen="${esc(id)}" aria-label="Open the timeline">${old ? `<span class="tlp-old">◂ and ${old} older, back to ${esc(tlAgo(ev[0].y))}</span>` : ''}`
      + `<span class="tlp-bar"><i class="tlp-band" style="background:linear-gradient(to right in oklab, ${tlEraGrad(x, y0, TL_NOW, .6, '%')})"></i></span>${dots}${tks}</button>`;
  }
  const li = ev.slice(0, o.n || 4).map(e => { const k = id + '|' + e.y + '|' + e.text.slice(0, 40);
    return `<li data-tli="${e.i}"${TL.liOpen.has(k) ? ' class="open"' : ''}><span class="yr">${esc(e.date)}</span><span class="tx"${e.lang ? ` lang="${esc(e.lang)}"` : ''}${e.wl ? ` data-wl="${esc(e.wl)}"` : ''}>${esc(e.text)}</span><span class="src">${tlSrcLinks(e)}</span></li>`; }).join('');
  const head = o.head === '' ? '' : `<div class="tlp-h"><h4>${esc(o.head || 'Timeline')}</h4><span>${ev.length} moment${ev.length > 1 ? 's' : ''}${rib ? ' · drawn to scale' : ''}</span></div>`;
  return `<div class="tlp" data-tlid="${esc(id)}">${head}${rib}<ol class="tlp-list">${li}</ol>`
    + (ev.length > (o.n || 4) || rib ? `<button type="button" class="tlp-open" data-tlopen="${esc(id)}">Open timeline · ${ev.length} moments</button>` : '') + `</div>`;
}
document.addEventListener('click', ev => {
  const o = ev.target.closest('[data-tlopen]'); if(o){ ev.preventDefault(); tlOpen(o.dataset.tlopen); return; }
  const li = ev.target.closest('.tlp-list li[data-tli]'); if(!li || ev.target.closest('a')) return;
  const box = li.closest('[data-tlid]'), set = box && TL.sets.get(box.dataset.tlid), e = set && set.ev[+li.dataset.tli]; if(!e) return;
  const k = box.dataset.tlid + '|' + e.y + '|' + e.text.slice(0, 40);
  TL.liOpen.has(k) ? TL.liOpen.delete(k) : TL.liOpen.add(k); li.classList.toggle('open', TL.liOpen.has(k));
});

/* ---------- the full view ----------
   The line is drawn to scale (one zoom level each): moments too close to show one by one become a group row, with a
   bracket on the line over the years they span. Opening a group makes room for it (a dotted stretch of line). Stretches
   with nothing recorded fold away; the deep past (over 3,000 years ago) is on a ×10 scale above. */
const TL_ZOOM = {dec: {k: 9, fold: 60}, cen: {k: 3, fold: 250}, all: {k: 0, fold: 300}};
const TL_ROW = 44, TL_FOLD = 62;
function tlView(){
  if(TL.el) return TL.el;
  const v = document.createElement('div'); v.className = 'tlv'; v.id = 'tlv'; v.hidden = true;
  v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', 'Timeline');
  v.innerHTML = `<div class="tlv-head"><div class="tlv-top"><h2 class="tlv-title"></h2><button type="button" class="tlv-x" aria-label="Close timeline">×</button></div>
    <div class="tlv-zoom" role="group" aria-label="Zoom"><button type="button" data-z="dec">Decades</button><button type="button" data-z="cen">Centuries</button><button type="button" data-z="all">All</button></div>
    <div class="tlv-key"><span><i></i>Wikipedia / Wikidata</span><span><i class="k-ai"></i>AI guide</span><span><i class="k-photo"></i>Photo</span></div>
    <div class="tlv-where"><div class="tlv-nm"></div><div class="tlv-bar" aria-hidden="true"></div><div class="tlv-ticks" aria-hidden="true"></div></div></div>
    <div class="tlv-body"><div class="tlv-scroll"><div class="tlv-canvas"></div></div><div class="tlv-photo" hidden></div></div>`;
  document.body.append(v); TL.el = v;
  const q = s => v.querySelector(s), canvas = q('.tlv-canvas');
  TL.parts = {sc: q('.tlv-scroll'), canvas, bar: q('.tlv-bar'), ticks: q('.tlv-ticks'), nm: q('.tlv-nm'), photo: q('.tlv-photo')};
  tlBarDrag(TL.parts.bar);
  q('.tlv-x').onclick = () => tlClose();
  q('.tlv-zoom').onclick = e => { const b = e.target.closest('[data-z]'); if(b) tlKeepPlace(() => tlSetZoom(b.dataset.z)); };
  TL.parts.photo.onclick = () => { TL.parts.photo.hidden = true; };
  canvas.onclick = e => {
    const V = TL.V, sc = TL.parts.sc;
    const dp = e.target.closest('[data-deep]'); if(dp){ V.deepOpen = dp.dataset.deep === '1'; tlLayout(); sc.scrollTop = 0; return; }   // the deep past folds into one row
    const f = e.target.closest('[data-fold]'); if(f){ const a = +f.dataset.fold; V.unfolded.add(a); tlLayout(); tlScrollTo(a, .15); return; }
    const x = e.target.closest('[data-expand]'); if(x){ const a = +x.dataset.expand, off = x.getBoundingClientRect().top; V.expanded.add(a); tlLayout();
      const c = sc.querySelector(`[data-collapse="${a}"]`); if(c) sc.scrollTop += c.getBoundingClientRect().top - off; return; }
    const rf = e.target.closest('[data-refold]'); if(rf){ const a = +rf.dataset.refold, off = rf.getBoundingClientRect().top; V.unfolded.delete(a); tlLayout();
      const fo = sc.querySelector(`[data-fold="${a}"]`); if(fo) sc.scrollTop += fo.getBoundingClientRect().top - Math.min(off, sc.getBoundingClientRect().top + 40); return; }
    const c = e.target.closest('[data-collapse]'); if(c){ V.expanded.delete(+c.dataset.collapse); tlKeepPlace(tlLayout); return; }
    const r = e.target.closest('.tlv-row'); if(!r || e.target.closest('a')) return;
    if(e.target.closest('.big')) return tlPhoto(V.ev[+r.dataset.i]);
    tlToggleRow(+r.dataset.i);
  };
  canvas.onkeydown = e => { if((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')){ e.preventDefault(); e.target.click(); } };
  addEventListener('keydown', e => { const wl = document.getElementById('wlp'); if(e.key !== 'Escape' || v.hidden || wl && !wl.hidden) return;
    if(!TL.parts.photo.hidden) TL.parts.photo.hidden = true; else if(TL.V.open != null){ TL.V.open = null; tlKeepPlace(tlLayout); } else tlClose(); });
  addEventListener('resize', () => { if(!v.hidden) tlKeepPlace(tlLayout); });
  // the phone's Back button closes the timeline rather than leaving the page
  addEventListener('popstate', () => { if(!v.hidden) tlClose(true); });
  return v;
}
/* The zoom fits the moments (3.41.0, the owner's request): Decades when they crowd (more than 3 in 10 of the drawn-to-scale
   moments within a row's height of the one before at Centuries, about 15 years, which Centuries would bundle into groups),
   with at least 8 of them; otherwise Centuries, which keeps a few spread-out moments on one or two screens. The buttons still
   switch for that view; nothing is remembered, so every timeline opens at its own best fit. */
function tlAutoZoom(ev){
  const deepCut = Math.round((TL_NOW - 3000) / 100) * 100, ys = ev.map(e => e.y).filter(y => y >= deepCut).sort((a, b) => a - b);
  if(ys.length < 8) return 'cen';
  const gap = TL_ROW / TL_ZOOM.cen.k; let close = 0;
  for(let i = 1; i < ys.length; i++) if(ys[i] - ys[i - 1] < gap) close++;
  return close / ys.length > .3 ? 'dec' : 'cen';
}
function tlOpen(id){
  const set = TL.sets.get(id); if(!set) return;
  const v = tlView();
  TL.V = {id, ev: set.ev, cc: set.cc, zoom: tlAutoZoom(set.ev), unfolded: new Set(), expanded: new Set(), open: null, map: null, deepOpen: false};
  v.querySelector('.tlv-title').textContent = set.title;
  v.hidden = false; document.body.style.overflow = 'hidden'; TL.parts.photo.hidden = true;
  try{ history.pushState({tlv: 1}, ''); TL.pushed = true; }catch(e){ TL.pushed = false; }
  tlSetZoom(TL.V.zoom, true);
  TL.parts.sc.scrollTop = 0;   // oldest at the top
  v.querySelector('.tlv-x').focus({preventScroll: true});
}
function tlClose(fromBack){
  if(!TL.el || TL.el.hidden) return;
  TL.el.hidden = true; document.body.style.overflow = '';
  if(!fromBack && TL.pushed){ TL.pushed = false; try{ history.back(); }catch(e){} } else TL.pushed = false;
}
function tlSetZoom(z, first){
  TL.V.zoom = z;
  TL.el.querySelectorAll('.tlv-zoom button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.z === z)));
  tlLayout();
}
const tlRowCls = e => `tlv-row k-${e.kind}${e.thumb ? ' has-img' : ''}${TL.V.open === e.i ? ' open' : ''}`;
function tlRowInner(e){
  const V = TL.V, sh = tlShort(e), lead = sh !== e.date && !/^\d/.test(e.date) ? `<i>${esc(e.date)}.</i> ` : '', L = e.lang ? ` lang="${esc(e.lang)}"` : '';
  if(V.open !== e.i) return `<span class="d">${esc(sh)}</span><span class="t"${L}>${lead}${esc(e.text)}</span>${e.thumb ? `<img alt="" loading="lazy" src="${esc(e.thumb)}">` : ''}<span class="c" aria-hidden="true">▾</span>`;
  const per = tlPeriods(V.cc).find(p => e.y >= p.from && e.y < p.to);
  return `<span class="d">${esc(e.date)}${per ? `<small>${esc(per.n)} period</small>` : ''}${e.y < -1000 ? `<small>${esc(tlAgo(e.y))}</small>` : ''}</span><span class="t"${L}${e.wl ? ` data-wl="${esc(e.wl)}"` : ''}>${esc(e.text)}</span>`
    + (e.thumb ? `<img class="big" alt="${esc(e.text)}" src="${esc(e.big || e.thumb)}">` : '') + `<span class="foot">${tlSrcLinks(e)}<button type="button" class="cl">close ▴</button></span>`;
}
function tlLayout(keep){   // keep: the data-k of an element to hold still on the screen
  const V = TL.V, EV = V.ev, NOW = TL_NOW, {canvas, sc} = TL.parts, W = canvas.clientWidth, viewH = sc.clientHeight;
  const deepCut = Math.round((NOW - 3000) / 100) * 100, deep = EV.filter(e => e.y < deepCut), main = EV.filter(e => e.y >= deepCut);
  const Z = TL_ZOOM[V.zoom], padY = Math.max(10, Math.round(Z.fold * .15)), pers = tlPeriods(V.cc);
  let html = '', top = 0;
  // 1. the deep past: years ago, each step ×10
  const aMax = deep.length ? Math.max(...deep.map(e => NOW - e.y)) * 1.5 : 0, LOG = V.zoom === 'all' ? 60 : 150, FH = V.zoom === 'all' ? 36 : TL_FOLD;
  const deepPx = a => 36 + (Math.log10(aMax) - Math.log10(a)) / (Math.log10(aMax) - Math.log10(NOW - deepCut)) * LOG;
  const rows = [];   // {top, ev:[...], group}
  // a moment's row: 40 px closed; opened, as tall as its text, photo and sources need (measured)
  const rowH = e => { if(V.open !== e.i) return 40; const m = document.createElement('div'); m.className = tlRowCls(e); m.style.cssText = 'visibility:hidden;top:0';
    m.innerHTML = tlRowInner(e); canvas.append(m); const h = m.offsetHeight; m.remove(); return h; };
  const dotOff = e => V.open === e.i ? 18 : 12;
  if(deep.length && !V.deepOpen){   // 3.45.0 (the owner): folded into one row; tap it, or the deep part of the bar, to open
    const last = deep[deep.length - 1];
    html += `<button type="button" class="tlv-deepfold" data-k="df" data-deep="1"><span class="h"><b>Deep past</b> · ${deep.length} moment${deep.length > 1 ? 's' : ''}</span><span>${esc(tlAgo(deep[0].y))}${deep.length > 1 ? ` to ${esc(tlAgo(last.y))}` : ''} · tap to open</span></button>`;
    top = 64; html += `<div class="tlv-scale" style="top:${top}px;height:22px">drawn to scale from here</div>`; top += 34;
  }
  if(deep.length && V.deepOpen){
    let bottom = 0;
    for(const e of deep){ e.dotY = deepPx(NOW - e.y); e.h = rowH(e); const t = Math.max(e.dotY - dotOff(e), bottom + 4); e.dotY = t + dotOff(e); rows.push({top: t, ev: [e]}); bottom = t + e.h; }
    const h = Math.max(36 + LOG, bottom + 10);
    let ticks = ''; for(let a = 10 ** Math.ceil(Math.log10(NOW - deepCut)); a < aMax; a *= 10) ticks += `<i class="tlv-tick" style="top:${deepPx(a)}px"><span>${a >= 1e6 ? a / 1e6 + 'M' : a.toLocaleString('en')} yrs</span></i>`;
    html += `<div class="tlv-deep" style="height:${h}px"><h5>Deep past · years ago, each step ×10<button type="button" class="tlv-deepback" data-deep="0">fold ▴</button></h5></div>${ticks}<i class="tlv-rail open deep" style="top:36px;height:${h - 36}px"></i>`;
    top = h + 6; html += `<div class="tlv-scale" style="top:${top}px;height:22px">drawn to scale from here</div>`; top += 34;
  }
  // 2. the scale: true years, long empty stretches folded
  const first = main.length ? main[0].y : NOW - 50;
  const start = Math.floor((first - padY) / 10) * 10, pts = [...new Set([start, ...main.map(e => e.y), NOW])].sort((a, b) => a - b), segs = [];
  for(let i = 1; i < pts.length; i++){ const a = pts[i - 1], b = pts[i];
    if(b - a > Z.fold && !V.unfolded.has(a)) segs.push({y0: a, y1: a + padY, lin: 1}, {y0: a + padY, y1: b - padY, fold: a}, {y0: b - padY, y1: b, lin: 1});
    else segs.push({y0: a, y1: b, lin: 1, unf: b - a > Z.fold ? a : null}); }
  const linYears = segs.filter(s => s.lin).reduce((n, s) => n + s.y1 - s.y0, 0) || 1, nFold = segs.filter(s => s.fold != null).length;
  const k = Z.k || Math.max(.1, (viewH - top - nFold * FH - 70) / linYears);
  let p = top, l = 0; for(const s of segs){ s.p0 = p; s.l0 = l; const d = s.fold != null ? FH : (s.y1 - s.y0) * k; p += d; if(s.fold == null) l += d; s.p1 = p; }
  const segOf = y => segs.find(s => y >= s.y0 && y <= s.y1) || segs[segs.length - 1];
  const lin = y => { const s = segOf(y); return s.fold != null ? s.l0 : s.l0 + (y - s.y0) * k; };   // px of drawn-to-scale line, folds left out
  const base = y => { const s = segOf(y); return s.p0 + (y - s.y0) / ((s.y1 - s.y0) || 1) * (s.p1 - s.p0); };
  // 3. rows: one per moment where there's room, else a group. Where an opened moment or group needs more room than
  //    its years give it, the line after it is spread out to make room (drawn dotted: not to scale there).
  const groups = []; let cur = null;
  for(const e of main){ const d = base(e.y);
    if(cur && d - 12 < cur.top + TL_ROW) cur.ev.push(e); else { cur = {top: d - 12, ev: [e]}; groups.push(cur); } }
  let shift = 0, bottom = rows.length ? -1e9 : -1e9;
  for(const g of groups){
    g.first = g.ev[0].y; g.last = g.ev[g.ev.length - 1].y; g.group = g.ev.length > 1; g.open = g.group && V.expanded.has(g.first);
    // an opened moment inside a closed group opens the group
    if(g.group && !g.open && g.ev.some(e => e.i === V.open)){ V.expanded.add(g.first); g.open = true; }
    const e0 = g.ev[0], off = g.group ? 12 : dotOff(e0);
    g.top = base(g.first) + shift - off;
    if(g.top < bottom + 4){ shift += bottom + 4 - g.top; g.top = bottom + 4; }
    if(!g.group){ e0.h = rowH(e0); e0.dotY = g.top + off; rows.push({top: g.top, ev: [e0]}); bottom = g.top + e0.h; continue; }
    if(!g.open){ g.ev.forEach(e => { e.dotY = base(e.y) + shift; }); rows.push({top: g.top, ev: g.ev, group: g}); bottom = g.top + 40; continue; }
    html += `<button type="button" class="tlv-close" data-k="c${g.first}" data-collapse="${g.first}" style="top:${g.top}px">${tlFmtY(g.first)}–${tlFmtY(g.last)} · spread out to read · close ▴</button>`;
    let y = g.top + 24;
    for(const e of g.ev){ e.h = rowH(e); e.dotY = y + dotOff(e); rows.push({top: y, ev: [e]}); y += e.h + 4; }
    bottom = y - 4; const last = g.ev[g.ev.length - 1]; shift = last.dotY - base(last.y);
  }
  // year → px: true scale plus each moment's shift, the change in shift spread over the line between two moments
  const A = main.map(e => ({y: e.y, s: e.dotY - base(e.y), l: lin(e.y)})).sort((a, b) => a.y - b.y || a.s - b.s);
  const map = y => { const b = base(y); if(!A.length) return b;
    if(y <= A[0].y) return b + A[0].s;
    for(let i = 0; i < A.length - 1; i++){ const a0 = A[i], a1 = A[i + 1]; if(y >= a0.y && y < a1.y) return b + a0.s + (a1.s - a0.s) * ((lin(y) - a0.l) / ((a1.l - a0.l) || 1)); }
    return b + A[A.length - 1].s; };
  const stretched = []; for(let i = 0; i < A.length - 1; i++) if(Math.abs(A[i + 1].s - A[i].s) > .5) stretched.push([A[i].y, A[i + 1].y, map(A[i].y), A[i + 1].s + base(A[i + 1].y)]);
  const end = map(NOW);
  // local periods: a strip just left of the line; its name stands in the visible part of the strip (tlPlacePeriods)
  const pos = y => y < deepCut ? (deep.length && V.deepOpen ? deepPx(Math.min(aMax, Math.max(NOW - y, NOW - deepCut))) : map(start)) : y < start ? map(start) : map(Math.min(y, NOW));
  pers.forEach((pr, i) => { if(pr.to <= EV[0].y - 2000 || pr.from >= NOW) return; let pieces = [[pos(pr.from), pos(Math.min(pr.to, NOW))]];
    for(const s of segs.filter(s => s.fold != null)){ const fa = map(s.y0), fb = map(s.y1);   // a fold cuts the strip: each side gets its own piece
      pieces = pieces.flatMap(([a, b]) => fb <= a || fa >= b ? [[a, b]] : [[a, fa], [fb, b]].filter(([x, y]) => y - x > 3)); }
    pieces.forEach(([a, b], j) => { if(b - a < 3) return;
      html += `<div class="tlv-per ${i % 2 ? 'odd' : ''}" data-k="p${i}-${j}" style="top:${a + 1}px;height:${b - a - 2}px" title="${esc(pr.n)} period">${b - a > 30 ? `<span>${esc(pr.n)}</span>` : ''}</div>`; }); });
  // 4. centuries, decade ticks, the line, folds, Now
  let shownEra = -1;
  for(let c = Math.floor(start / 100) * 100; c < NOW; c += 100){
    const a = map(Math.max(c, start)), b = map(Math.min(c + 100, NOW)); if(b - a < 2) continue;
    const big = b - a > (c < 0 ? 44 : 26), er = tlEraOf(Math.max(c, start));
    const eraTag = !pers.length && b - a > 70 && er !== shownEra ? `<span class="era"><i style="background:var(--e${er})"></i>${TL_ERAS[er].s || TL_ERAS[er].n}</span>` : '';
    if(big) shownEra = tlEraOf(Math.min(c + 100, NOW) - 1);   // the era this band ends in: the next band names a new one
    html += `<div data-k="b${c}" class="tlv-band ${((c / 100) % 2 + 2) % 2 ? 'odd' : 'even'}" style="top:${a}px;height:${b - a}px">${big ? `<b>${tlCentLabel(c)}${b - a > 64 ? `<small>${tlCentName(c)}</small>` : ''}${eraTag}</b>` : ''}</div>`;
  }
  if(k * 10 >= 40) for(let t = Math.ceil(start / 10) * 10; t < NOW; t += 10){ if(t % 100 === 0) continue; const s = segs.find(s => t > s.y0 && t < s.y1); if(!s || !s.lin || stretched.some(([a, b]) => t > a && t < b)) continue;
    html += `<i class="tlv-tick" data-k="t${t}" style="top:${map(t)}px"><span>'${String(Math.abs(t)).slice(-2)}</span></i>`; }
  let r0 = map(start);
  const rail = (a, b, cls = '') => b - a > 0 ? `<i class="tlv-rail${cls}" style="top:${a}px;height:${b - a}px;background-position:0 ${-a}px"></i>` : '';
  for(const [, , a, b] of stretched){ if(a > r0) html += rail(r0, a); html += rail(a, b, ' open'); r0 = Math.max(r0, b); }
  html += rail(r0, end);
  for(const s of segs.filter(s => s.fold != null)){ const a = map(s.y0), b = map(s.y1), yrs = s.y1 - s.y0 + 2 * padY, c0 = tlCentName(s.y0), c1 = tlCentName(s.y1);
    html += `<button type="button" class="tlv-fold" data-k="f${s.fold}" data-fold="${s.fold}" style="top:${a}px;height:${b - a}px"><b>⋯ ${yrs.toLocaleString('en')} years ⋯</b>${FH === TL_FOLD ? `<span>${c0 !== c1 ? `${c0.replace(' century', '')} to ${c1} · ` : ''}nothing recorded · tap to open</span>` : ''}</button>`; }
  for(const s of segs.filter(s => s.unf != null)){ const a = map(s.y0 + padY), b = map(s.y1 - padY);
    html += `<div class="tlv-unf" data-k="u${s.unf}" style="top:${a}px;height:${b - a}px"><button type="button" class="tlv-refold" data-refold="${s.unf}">⋯ ${(s.y1 - s.y0).toLocaleString('en')} empty years · fold back ▴</button></div>`; }
  const lastBottom = rows.length ? Math.max(...rows.map(r => r.top + (r.group ? 40 : r.ev[0].h) + 4)) : end, nowTop = Math.max(end - 12, lastBottom);
  html += `<i class="tlv-nowdot" data-k="nd" style="top:${end}px"></i><div class="tlv-now" data-k="n" style="top:${nowTop}px">Now · ${NOW}</div>`;
  // 5. dots, group brackets, rows and their connectors
  let paths = ''; const dotsSeen = new Set();
  for(const r of rows){
    const g = r.group;
    if(g){
      const a = map(g.first), b = map(g.last);
      html += `<i class="tlv-brk" data-k="k${g.first}" style="top:${a - 6}px;height:${b - a + 12}px"></i>`;
      g.ev.forEach(e => { if(!dotsSeen.has(e.y)){ dotsSeen.add(e.y); html += `<i class="tlv-dot sm ${tlDot(e)}" data-k="d${e.i}" style="top:${e.dotY}px"></i>`; } });
      html += `<div role="button" tabindex="0" class="tlv-grp" data-k="g${g.first}" data-expand="${g.first}" style="top:${r.top}px"><span class="d">${g.first === g.last ? tlFmtY(g.first) : `${tlFmtY(g.first)}–${tlFmtY(g.last)}`}</span>`
        + `<span class="n">${g.ev.length} moments</span><span class="p">${esc(g.ev.map(e => e.text.split(/[,:.;]/)[0]).join(' · '))}</span><span class="c">▾</span></div>`;
      const cy = r.top + 20; paths += `<path d="M87 ${(a + b) / 2}C92 ${(a + b) / 2} 94 ${cy} 98 ${cy}"/>`;
      continue;
    }
    const e = r.ev[0];
    html += `<i class="tlv-dot ${tlDot(e)}" data-k="d${e.i}" style="top:${e.dotY}px"></i>`;
    html += `<div role="button" tabindex="0" aria-expanded="${V.open === e.i}" class="${tlRowCls(e)}" data-k="r${e.i}" data-i="${e.i}" style="top:${r.top}px">${tlRowInner(e)}</div>`;
    const cy = r.top + dotOff(e); paths += Math.abs(cy - e.dotY) < 1.5 ? `<path d="M88 ${e.dotY}H100"/>` : `<path d="M88 ${e.dotY}C94 ${e.dotY} 96 ${cy} 102 ${cy}"/>`;
  }
  if(nowTop > end) paths += `<path d="M92 ${end}C100 ${end} 98 ${nowTop + 12} 104 ${nowTop + 12}"/>`;
  const H = Math.max(end, lastBottom) + 70;
  canvas.style.height = H + 'px';
  canvas.style.setProperty('--eg', `linear-gradient(to bottom in oklab, ${tlEraGrad(map, start, NOW, 10, 'px')})`); canvas.style.setProperty('--egh', H + 'px');
  const was = new Map([...canvas.querySelectorAll('[data-k]')].map(el => [el.dataset.k, parseFloat(el.style.top)]));
  canvas.innerHTML = html + `<svg class="tlv-lines" width="${W}" height="${H}">${paths}</svg>`;
  // for the overview bar and keeping your place: year ↔ px, sampled
  const samp = []; if(deep.length && V.deepOpen) for(let a = aMax; a > NOW - deepCut; a /= 1.1) samp.push([NOW - a, deepPx(a)]);
  else if(deep.length) samp.push([deep[0].y, 6], [deepCut - 1, 58]);   // folded: the deep past is its one row
  for(let t = start; t <= NOW; t += Math.max(1, Math.round((NOW - start) / 3000))) samp.push([t, map(t)]);
  samp.push([NOW, end]);
  V.map = {samp, first: EV[0].y};
  canvas.querySelectorAll('.tlv-row:not(.open) .t').forEach(t => t.classList.toggle('tl-fade', t.scrollHeight > t.clientHeight + 1));
  if(typeof applyWikiLinks === 'function') applyWikiLinks(canvas);
  let dy = 0; const kEl = keep && canvas.querySelector(`[data-k="${keep}"]`);
  if(kEl && was.has(keep)){ dy = parseFloat(kEl.style.top) - was.get(keep); sc.scrollTop += dy; }
  // what moved slides to its new place on the screen; the line fades in
  if(was.size && canvas.animate) canvas.querySelectorAll('[data-k]').forEach(el => { const o = was.get(el.dataset.k), n = parseFloat(el.style.top);
    if(o != null && Math.abs(o - n + dy) > .5) el.animate([{transform: `translateY(${o - n + dy}px)`}, {transform: 'none'}], {duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)'}); });
  if(was.size && canvas.animate) canvas.querySelectorAll('.tlv-rail,.tlv-lines').forEach(el => el.animate([{opacity: 0}, {opacity: getComputedStyle(el).opacity}], {duration: 280}));
  tlOverview();
}
const tlPxOf = y => { const s = TL.V.map.samp; if(y <= s[0][0]) return s[0][1]; for(let i = 1; i < s.length; i++) if(s[i][0] >= y){ const [ya, pa] = s[i - 1], [yb, pb] = s[i]; return pa + (pb - pa) * ((y - ya) / ((yb - ya) || 1)); } return s[s.length - 1][1]; };
const tlYearAt = p => { const s = TL.V.map.samp; if(p <= s[0][1]) return s[0][0]; for(let i = 1; i < s.length; i++) if(s[i][1] >= p){ const [ya, pa] = s[i - 1], [yb, pb] = s[i]; return ya + (yb - ya) * ((p - pa) / ((pb - pa) || 1)); } return TL_NOW; };
// a period's name stands in the visible part of its strip, shortened with "…" when only a little of it shows
function tlPlacePeriods(){
  const sc = TL.parts.sc, t0 = sc.scrollTop + 8, t1 = sc.scrollTop + sc.clientHeight - 8;
  sc.querySelectorAll('.tlv-per').forEach(el => { const sp = el.firstElementChild; if(!sp) return;
    const top = parseFloat(el.style.top), h = parseFloat(el.style.height), a = Math.max(top + 6, t0), room = Math.min(top + h - 6, t1) - a;
    sp.style.visibility = room < 26 ? 'hidden' : ''; sp.style.transform = `translateY(${a - top}px)`; sp.style.maxHeight = Math.max(0, room) + 'px'; });
}
/* The bar at the top of the full view (3.45.0, designed with the owner in design/timeline-eras-mockup.html). It replaced a bar
   on the right drawn to true scale from the oldest moment, which was almost all deep past with every recorded moment in a
   sliver. Now: the deep past squeezed into the left fifth on a years-ago scale, a break, then recorded history (from the
   century of its first moment) to true scale, coloured by world era, with the country's own periods in a stripe under it;
   moments as dots; a box shows what is on screen; tap or drag to move. Above it, the era and local period at the top of the
   view, with the year; the view's head takes the era's colour. */
function tlBarScale(){
  const V = TL.V, NOW = TL_NOW, deepCut = Math.round((NOW - 3000) / 100) * 100, ys = V.ev.map(e => e.y);
  const main = ys.filter(y => y >= deepCut), deep = ys.filter(y => y < deepCut);
  const S = main.length ? Math.floor(main[0] / 100) * 100 : NOW - 100, SPLIT = deep.length ? .2 : 0;
  const aS = Math.max(1, NOW - S), aMax = deep.length ? Math.max(NOW - deep[0], aS * 10) : aS, LA = Math.log10(aMax), LS = Math.log10(aS);
  const pos = y => y >= S ? SPLIT + (1 - SPLIT) * Math.min(1, (y - S) / ((NOW - S) || 1)) : SPLIT * (LA - Math.log10(Math.min(aMax, Math.max(aS, NOW - y)))) / ((LA - LS) || 1);
  const yearAt = f => f >= SPLIT ? S + (f - SPLIT) / ((1 - SPLIT) || 1) * (NOW - S) : NOW - 10 ** (LA - f / SPLIT * (LA - LS));
  return {S, SPLIT, deepCut, aMax, aS, pos, yearAt};
}
function tlOverview(){
  const V = TL.V, {bar, ticks, sc} = TL.parts, NOW = TL_NOW, B = V.bar = tlBarScale(), {S, SPLIT, pos} = B, W = bar.clientWidth || 300, X = f => (f * W).toFixed(1);
  let eras = SPLIT ? `<i class="deep" style="left:0;width:${X(SPLIT)}px"></i>` : '';
  for(let e = Math.max(0, tlEraOf(S)); e < TL_ERAS.length; e++){ const a = Math.max(e ? TL_ERAS[e - 1].to : -1e9, S), b = Math.min(TL_ERAS[e].to, NOW);
    if(b > a) eras += `<i style="left:${X(pos(a))}px;width:${(pos(b) - pos(a)) * W}px;background:var(--e${e})"></i>`; }
  const pers = tlPeriods(V.cc).filter(p => p.to > S && p.from < NOW).map(p => `<i data-p="${esc(p.n)}" style="left:${X(pos(Math.max(p.from, S)))}px;width:${(pos(Math.min(p.to, NOW)) - pos(Math.max(p.from, S))) * W}px"></i>`).join('');
  const dots = V.ev.map(e => `<span class="dot ${tlDot(e)}" style="left:${X(pos(e.y))}px"></span>`).join('');
  bar.innerHTML = `<div class="eras">${eras}</div><div class="pers">${pers}</div>${SPLIT ? `<span class="brk" style="left:${X(SPLIT)}px"></span>` : ''}${dots}<span class="win"></span>`;
  // years under it: the deep past in years ago, recorded history in calendar years, each only where it doesn't touch another
  const tk = [], put = (y, t, cls = '') => { const x = pos(y) * W, w = t.length * 5.6 + 6, [a, b] = cls === 'l' ? [x, x + w] : cls === 'r' ? [x - w, x] : [x - w / 2, x + w / 2];
    if(a >= -1 && b <= W + 1 && tk.every(o => b < o.a || a > o.b)) tk.push({x, t, cls, a, b}); };
  put(NOW, 'today', 'r'); put(S, tlFmtY(S), SPLIT ? '' : 'l');
  if(SPLIT){ const a = B.aMax; put(NOW - a, `${a >= 1e6 ? +(a / 1e6).toPrecision(2) + 'M' : Math.round(a / 1e3) + 'k'} ago`, 'l');
    for(const g of [1e6, 1e4, 1e5, 1e7]) if(g < a * .7 && g > B.aS * 3) put(NOW - g, g >= 1e6 ? `${g / 1e6}M` : `${g / 1e3}k`); }
  const step = NOW - S > 1500 ? 500 : NOW - S > 600 ? 100 : NOW - S > 200 ? 50 : 10;
  for(let y = Math.ceil((S + 1) / step) * step; y < NOW - 8; y += step) put(y, tlFmtY(y));
  ticks.innerHTML = tk.map(o => `<span class="${o.cls}" style="left:${o.x.toFixed(1)}px">${esc(o.t)}</span>`).join('');
  V.where = null;
  sc.onscroll = () => { tlWhere(); tlPlacePeriods(); }; tlWhere(); tlPlacePeriods();
}
// the era, local period and year at the top of the view, and the box on the bar
function tlWhere(){
  const V = TL.V, {sc, bar, nm} = TL.parts, B = V.bar; if(!B || !V.map) return;
  const W = bar.clientWidth || 300, y = Math.min(TL_NOW, tlYearAt(sc.scrollTop + 30)), yb = Math.min(TL_NOW, tlYearAt(sc.scrollTop + sc.clientHeight));
  const deep = y < B.deepCut, era = deep ? -1 : tlEraOf(y), per = tlPeriods(V.cc).find(p => y >= p.from && y < p.to), key = era + '|' + (per ? per.n : '');
  if(V.where !== key){ const was = V.where; V.where = key;
    TL.el.style.setProperty('--c', `var(--e${Math.max(0, era)})`);
    nm.innerHTML = `<i></i><b>${deep ? 'Deep past' : esc(TL_ERAS[era].n)}</b>${per ? `<span class="per">· ${esc(per.n)} <span>${esc(tlFmtY(per.from))}–${per.to >= 1e9 ? 'today' : esc(tlFmtY(per.to))}</span></span>` : ''}<span class="yr"></span>`;
    if(was !== null){ nm.classList.remove('swap'); void nm.offsetWidth; nm.classList.add('swap'); }
    bar.querySelectorAll('.pers i').forEach(i => i.classList.toggle('on', !!per && i.dataset.p === per.n)); }
  nm.querySelector('.yr').textContent = deep ? (V.deepOpen ? tlAgo(y).replace(/^c\. /, '') : '') : tlFmtY(Math.round(y));   // folded, the deep past has no year in between
  const win = bar.querySelector('.win'), a = B.pos(y) * W, z = Math.max(a + 6, B.pos(Math.max(y, yb)) * W);
  win.style.left = (a - 3) + 'px'; win.style.width = (z - a + 6) + 'px';
}
// tap or drag the bar to move; the deep past opens when you go there
function tlBarDrag(bar){
  const go = e => { const V = TL.V, B = V && V.bar; if(!B) return; const r = bar.getBoundingClientRect(), y = B.yearAt(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
    if(y < B.deepCut && !V.deepOpen && V.ev.some(x => x.y < B.deepCut)){ V.deepOpen = true; tlLayout(); }
    tlScrollTo(y, .06); };
  bar.onpointerdown = e => { try{ bar.setPointerCapture(e.pointerId); }catch(_){} go(e); bar.onpointermove = go; };
  bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; };
}
function tlScrollTo(y, where = .3){ const sc = TL.parts.sc; sc.scrollTop = tlPxOf(y) - sc.clientHeight * where; }
const tlKeepPlace = fn => { const sc = TL.parts.sc, y = tlYearAt(sc.scrollTop + sc.clientHeight * .3); fn(); tlScrollTo(y); };
// open or close a moment in place, keeping it where it was on the screen; an opened one is scrolled into view if it runs off
function tlToggleRow(i){
  const V = TL.V, sc = TL.parts.sc;
  V.open = V.open === i ? null : i; tlLayout(`r${i}`);
  if(V.open === i){ const el = sc.querySelector(`[data-i="${i}"]`); if(!el) return; const t = parseFloat(el.style.top) - sc.scrollTop, over = t + el.offsetHeight + 12 - sc.clientHeight;
    if(over > 0) setTimeout(() => sc.scrollBy({top: Math.min(over, t - 12), behavior: 'smooth'}), 120); }
}
function tlPhoto(e){ const p = TL.parts.photo; p.innerHTML = `<img alt="" src="${esc(e.big || e.thumb)}"><p>${esc(e.date)} · ${esc(e.text)}${e.credit ? `<small>${esc(e.credit)}</small>` : ''}</p>`; p.hidden = false; }

(function(){
  const css = document.createElement('style');
  css.textContent = `
.tlp-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.tlp-h h4{margin-bottom:2px}
.tlp-h span{font-size:12.5px;color:var(--muted);white-space:nowrap}
.tlp-rib{position:relative;display:block;width:100%;height:84px;margin:2px 0;padding:0;background:none;border:0;cursor:pointer}
.tlp-bar{position:absolute;left:0;right:0;top:52px;height:10px;border-radius:5px;overflow:hidden;background:var(--surface);box-shadow:inset 0 0 0 1px var(--rule)}
.tlp-band{position:absolute;inset:0}
.tlp-dot{position:absolute;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:var(--brass)}
.tlp-dot.k-ai{background:var(--ground);box-shadow:inset 0 0 0 1.5px var(--brass)}
.tlp-dot.k-photo{background:var(--patina)}
.tlp-n{position:absolute;transform:translateX(-50%);font:600 10.5px/1 var(--sans);color:var(--brass)}
.tlp-tk{position:absolute;top:68px;transform:translateX(-50%);font:500 11px/1 var(--sans);color:var(--muted);white-space:nowrap;font-variant-numeric:lining-nums}
.tlp-tk.end{transform:translateX(-100%)}.tlp-tk.start{transform:none}
.tlp-old{position:absolute;left:0;top:4px;font:500 11px/1.2 var(--sans);color:var(--muted);max-width:75%;text-align:left}
.tlp-list{list-style:none;margin:6px 0 0;padding:0}
.tlp-list li{display:grid;grid-template-columns:86px 1fr;gap:4px 10px;padding:8px 0;border-top:1px solid var(--rule);font-size:14.5px;line-height:1.4;cursor:pointer}
.tlp-list .yr{font:600 15px/1.35 var(--serif);color:var(--brass);font-variant-numeric:lining-nums;overflow-wrap:anywhere}
.tlp-list .tx{height:2.8em;overflow:hidden;-webkit-mask:linear-gradient(#000,#000) 0 0/100% 50% no-repeat,linear-gradient(90deg,#000 calc(100% - 64px),transparent calc(100% - 4px)) 0 100%/100% 50% no-repeat;
  mask:linear-gradient(#000,#000) 0 0/100% 50% no-repeat,linear-gradient(90deg,#000 calc(100% - 64px),transparent calc(100% - 4px)) 0 100%/100% 50% no-repeat}
.tlp-list .src{display:none;grid-column:2;font-size:13px;font-weight:500;color:var(--muted)}
.tlp-list .src a,.tlv-row .foot a{color:var(--brass);text-decoration:none;margin-right:12px;white-space:nowrap}
.tlp-list .src .cr,.tlv-row .foot .cr{display:block;font-weight:400;font-size:12px;color:var(--muted)}
.tlp-list li.open .tx{height:auto;-webkit-mask:none;mask:none}
.tlp-list li.open .src{display:block}
.tlp-open{display:flex;align-items:center;justify-content:center;width:100%;margin-top:10px;padding:12px;border-radius:12px;background:var(--brass);color:var(--on-brass);font-weight:600;font-size:15px;border:0;cursor:pointer}
.tlv{position:fixed;inset:0;z-index:1100;background:var(--ground);color:var(--ink);display:flex;flex-direction:column;font:400 16px/1.55 var(--sans)}
.tlv[hidden]{display:none}
.tlv button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit;-webkit-tap-highlight-color:transparent}
.tlv-head{flex:none;padding:calc(env(safe-area-inset-top) + 12px) 16px 10px;border-bottom:1px solid var(--rule);background:var(--ground);position:relative;z-index:5}
.tlv-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.tlv .tlv-top h2{margin:0;padding:0;display:block;font:600 22px/1.15 var(--serif);color:var(--ink)}
.tlv .tlv-x{width:36px;height:36px;border-radius:50%;background:var(--surface);display:grid;place-items:center;font-size:20px;line-height:1;color:var(--muted);flex:none;text-align:center}
.tlv-zoom{display:flex;margin-top:10px;padding:3px;border-radius:10px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--rule)}
.tlv .tlv-zoom button{flex:1;padding:6px 0;border-radius:8px;font-size:13.5px;font-weight:500;color:var(--muted);text-align:center}
.tlv .tlv-zoom button[aria-pressed="true"]{background:var(--raise);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.tlv-key{display:flex;gap:14px;margin-top:9px;font-size:11.5px;color:var(--muted)}
.tlv-key i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:var(--brass)}
.tlv-key i.k-ai{background:transparent;box-shadow:inset 0 0 0 1.6px var(--brass)}
.tlv-key i.k-photo{background:var(--patina)}
.tlv-body{position:relative;flex:1;min-height:0}
.tlv-scroll{position:absolute;inset:0;overflow-y:auto;overscroll-behavior:contain}
.tlv-canvas{position:relative;margin-right:8px;margin-bottom:45vh}   /* room to bring the last moments up to the top (and the label) */
.tlv-band{position:absolute;left:0;right:0;border-top:1px solid var(--rule)}
.tlv-band.odd{background:color-mix(in srgb,var(--brass) 8.5%,transparent)}
.tlv-band.even{background:color-mix(in srgb,var(--ink) 2%,transparent)}
.tlv-band b{position:sticky;top:6px;display:block;padding:6px 0 0 10px;width:58px;font:600 14.5px/1.1 var(--serif);color:var(--brass);font-variant-numeric:lining-nums}
.tlv-band small{display:block;font:500 10px/1.25 var(--sans);color:var(--muted);margin-top:3px;width:48px}
.tlv-band .era{display:block;margin-top:5px;font:600 9.5px/1.2 var(--sans);letter-spacing:.03em;text-transform:uppercase;color:var(--ink)}
.tlv-band .era i{display:inline-block;width:4px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.tlv-rail{position:absolute;left:82px;width:4px;margin-left:-2px;border-radius:2px;background:var(--eg,var(--brass)) 0 0/100% var(--egh,100%) no-repeat}
.tlv-rail.open{-webkit-mask:repeating-linear-gradient(#000 0 4px,transparent 4px 8px);mask:repeating-linear-gradient(#000 0 4px,transparent 4px 8px)}
.tlv-rail.deep{background:var(--e0)}
.tlv-per{position:absolute;left:63px;width:13px;border-radius:4px;background:color-mix(in srgb,var(--ink) 7%,transparent);z-index:1}
.tlv-per.odd{background:color-mix(in srgb,var(--ink) 12%,transparent)}
.tlv-per span{position:absolute;left:0;right:0;top:0;display:block;margin:0 auto;writing-mode:vertical-rl;font:600 9.5px/13px var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--ink);opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tlv-tick{position:absolute;left:58px;width:24px;height:1px;background:var(--muted);opacity:.55}
.tlv-tick span{position:absolute;right:26px;top:-6px;font:500 10px/1 var(--sans);color:var(--muted);white-space:nowrap;font-variant-numeric:lining-nums}
.tlv-dot{position:absolute;left:82px;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;background:var(--brass);box-shadow:0 0 0 2.5px var(--ground);z-index:2}
.tlv-dot.k-ai{background:var(--ground);box-shadow:inset 0 0 0 2px var(--brass),0 0 0 2.5px var(--ground)}
.tlv-dot.k-photo{background:var(--patina)}
.tlv-dot.sm{width:7px;height:7px;margin:-3.5px 0 0 -3.5px}
.tlv-brk{position:absolute;left:77px;width:10px;border:2px solid var(--brass);border-right:0;border-radius:5px 0 0 5px;z-index:1;opacity:.85}
.tlv-lines{position:absolute;left:0;top:0;pointer-events:none;z-index:1}
.tlv-lines path{fill:none;stroke:var(--brass);stroke-opacity:.4;stroke-width:1.2}
.tlv-row{cursor:pointer;position:absolute;left:98px;right:2px;height:40px;display:grid;grid-template-columns:62px 1fr 10px;gap:8px;align-items:start;padding:2px 6px 0 6px;border-radius:9px;z-index:4}
.tlv-row.has-img{grid-template-columns:62px 1fr 34px 10px}
.tlv-row:active,.tlv-row:focus-visible{background:var(--brass-soft)}
.tlv-row .d{font:600 14px/1.2 var(--serif);color:var(--brass);font-variant-numeric:lining-nums;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.tlv-row .t{font-size:13.5px;line-height:1.33;height:2.72em;overflow:hidden}
.tlv-row .t i{font-style:normal;color:var(--brass)}
.tlv-row.k-ai .t{color:color-mix(in srgb,var(--ink) 88%,var(--brass))}
.tlv-row .c{align-self:end;margin-bottom:5px;font-size:10px;color:var(--brass);opacity:.7}
.tlv-row .t.tl-fade{-webkit-mask:linear-gradient(#000,#000) 0 0/100% 50% no-repeat,linear-gradient(90deg,#000 calc(100% - 64px),transparent calc(100% - 4px)) 0 100%/100% 50% no-repeat;
  mask:linear-gradient(#000,#000) 0 0/100% 50% no-repeat,linear-gradient(90deg,#000 calc(100% - 64px),transparent calc(100% - 4px)) 0 100%/100% 50% no-repeat}
.tlv-row img{width:34px;height:34px;border-radius:6px;object-fit:cover}
.tlv-row.open,.tlv-row.open.has-img{height:auto;grid-template-columns:62px 1fr;row-gap:4px;padding:8px 10px 6px;background:var(--raise);box-shadow:0 0 0 1px var(--rule),0 6px 18px rgba(0,0,0,.08);border-radius:12px;cursor:default;z-index:6;animation:tlvIn .28s ease-out}
.tlv-row.open .d{display:block;overflow:visible;padding-top:1px}
.tlv-row.open .d small{display:block;font:500 11px/1.3 var(--sans);color:var(--muted);margin-top:3px}
.tlv-row.open .t{height:auto;font-size:14.5px;line-height:1.5;color:var(--ink)}
.tlv-row.open .big{grid-column:1/-1;width:100%;height:170px;border-radius:9px;object-fit:cover;margin-top:4px;cursor:zoom-in}
.tlv-row.open .foot{grid-column:1/-1;display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;font-size:13px;font-weight:500;padding-top:2px;color:var(--muted)}
.tlv-row.open .foot a{margin-right:0}
.tlv .tlv-row.open .foot .cl{margin-left:auto;padding:6px 2px 6px 10px;color:var(--brass);font-size:12.5px}
@keyframes tlvIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.tlv-photo{position:absolute;inset:0;z-index:9;background:rgba(0,0,0,.86);display:grid;place-items:center;padding:20px;cursor:zoom-out}
.tlv-photo[hidden]{display:none}
.tlv-photo img{width:100%;max-height:75%;object-fit:contain;border-radius:8px}
.tlv-photo p{position:absolute;left:20px;right:20px;bottom:calc(env(safe-area-inset-bottom) + 24px);margin:0;color:#fff;font-size:14px;text-align:center}
.tlv-photo small{display:block;margin-top:4px;font-size:12px;opacity:.75}
.tlv-unf{position:absolute;left:98px;right:12px;pointer-events:none;z-index:5}
.tlv .tlv-refold{position:sticky;top:10px;display:block;margin:10px auto 0;pointer-events:auto;padding:8px 14px;border-radius:999px;background:var(--raise);color:var(--brass);font:600 13px/1 var(--sans);box-shadow:0 2px 10px rgba(0,0,0,.14),inset 0 0 0 1px var(--rule)}
.tlv-grp{position:absolute;left:98px;right:2px;height:40px;display:flex;align-items:center;gap:10px;padding:0 10px;border-radius:10px;z-index:4;cursor:pointer;background:var(--raise);box-shadow:0 0 0 1px var(--rule),0 1px 2px rgba(0,0,0,.05)}
.tlv-grp .d{font:600 14.5px/1 var(--serif);color:var(--brass);font-variant-numeric:lining-nums;white-space:nowrap}
.tlv-grp .n{font-size:13px;color:var(--ink);font-weight:500;white-space:nowrap}
.tlv-grp .p{font-size:12.5px;color:var(--muted);flex:1;min-width:0;white-space:nowrap;overflow:hidden;-webkit-mask:linear-gradient(90deg,#000 calc(100% - 36px),transparent);mask:linear-gradient(90deg,#000 calc(100% - 36px),transparent)}
.tlv-grp .c{font-size:13px;color:var(--brass)}
.tlv .tlv-close{position:absolute;left:98px;height:22px;padding:0 8px;font-size:12px;font-weight:500;color:var(--brass);z-index:2}
.tlv .tlv-fold{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:3;background:var(--ground);text-align:center;
  border-top:1.5px dashed color-mix(in srgb,var(--brass) 45%,transparent);border-bottom:1.5px dashed color-mix(in srgb,var(--brass) 45%,transparent)}
.tlv-fold b{font:600 14px/1.2 var(--serif);color:var(--ink)}
.tlv-fold span{font-size:11.5px;color:var(--muted);margin-top:2px}
.tlv-deep{position:absolute;left:0;right:0;top:0;background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--ink) 3%,transparent) 0 6px,transparent 6px 12px)}
.tlv-deep h5{margin:0;padding:10px 12px 6px;font:600 11px/1.3 var(--sans);letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}
.tlv-scale{position:absolute;left:0;right:0;display:flex;align-items:center;gap:8px;padding:0 12px;font:500 11px/1.3 var(--sans);color:var(--muted);z-index:2}
.tlv-scale::before,.tlv-scale::after{content:"";flex:1;border-top:1.5px solid var(--muted);opacity:.45}
.tlv-now{position:absolute;left:106px;height:24px;display:flex;align-items:center;gap:6px;font:600 13px/1 var(--sans);color:var(--brass);z-index:2}
.tlv-nowdot{position:absolute;left:82px;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:var(--brass);box-shadow:0 0 0 4px var(--brass-soft);z-index:3}
.tlv{--c:var(--e4)}
.tlv-head{background:color-mix(in oklab,var(--c) 9%,var(--ground));transition:background-color .6s}
.tlv-where{margin-top:8px}
.tlv-nm{display:flex;align-items:baseline;gap:7px;min-height:24px;white-space:nowrap;overflow:hidden}
.tlv-nm i{width:10px;height:10px;border-radius:50%;background:var(--c);flex:none;transform:translateY(-1px);transition:background-color .6s}
.tlv-nm b{font:600 17px/1.2 var(--serif)}
.tlv-nm .per{font:500 13px var(--sans);color:var(--ink);overflow:hidden;text-overflow:ellipsis}
.tlv-nm .per span{color:var(--muted)}
.tlv-nm .yr{margin-left:auto;font:600 13px var(--sans);color:var(--muted);padding-left:6px}
.tlv-nm.swap b,.tlv-nm.swap .per{animation:tlswap .4s ease}
@keyframes tlswap{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.tlv-nm.swap b,.tlv-nm.swap .per{animation:none}}
.tlv-bar{position:relative;height:28px;margin-top:4px;touch-action:none;cursor:pointer}
.tlv-bar .eras,.tlv-bar .pers{position:absolute;left:0;right:0;overflow:hidden}
.tlv-bar .eras{top:4px;height:12px;border-radius:6px}
.tlv-bar .pers{top:18px;height:5px;border-radius:3px}
.tlv-bar .eras i,.tlv-bar .pers i{position:absolute;top:0;bottom:0}
.tlv-bar .eras .deep{background:repeating-linear-gradient(135deg,var(--e0) 0 3px,color-mix(in oklab,var(--e0) 50%,var(--ground)) 3px 6px)}
.tlv-bar .pers i{background:color-mix(in oklab,var(--ink) 38%,transparent);border-right:1.5px solid var(--ground)}
.tlv-bar .pers i:nth-child(odd){background:color-mix(in oklab,var(--ink) 20%,transparent)}
.tlv-bar .pers i.on{background:var(--ink)}
.tlv-bar .brk{position:absolute;top:0;width:10px;height:20px;margin-left:-5px;background:color-mix(in oklab,var(--c) 9%,var(--ground));transition:background-color .6s}
.tlv-bar .brk::before,.tlv-bar .brk::after{content:"";position:absolute;top:1px;bottom:1px;width:2px;background:var(--muted);transform:skewX(-18deg)}
.tlv-bar .brk::before{left:2px}.tlv-bar .brk::after{right:2px}
.tlv-bar .dot{position:absolute;top:7px;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.4)}
.tlv-bar .dot.k-ai{background:transparent;box-shadow:inset 0 0 0 1.5px #fff,0 0 0 1px rgba(0,0,0,.4)}
.tlv-bar .win{position:absolute;top:0;height:24px;border:2px solid var(--ink);border-radius:6px;background:color-mix(in oklab,var(--ink) 10%,transparent);pointer-events:none}
.tlv-ticks{position:relative;height:13px;font:600 10px/1 var(--sans);color:var(--muted)}
.tlv-ticks span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.tlv-ticks span.l{transform:none}.tlv-ticks span.r{transform:translateX(-100%)}
.tlv .tlv-deepfold{position:absolute;left:8px;right:8px;top:6px;height:50px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:0 14px;border:0;border-radius:12px;text-align:left;
  font:500 14px/1.3 var(--sans);color:var(--ink);background:repeating-linear-gradient(135deg,color-mix(in oklab,var(--e0) 14%,var(--surface)) 0 6px,var(--surface) 6px 12px);box-shadow:inset 0 0 0 1px var(--rule);cursor:pointer;z-index:2}
.tlv-deepfold b{font-weight:600}
.tlv-deepfold span{font-size:12.5px;color:var(--muted)}
.tlv-deepfold span.h{font-size:14px;color:var(--ink)}
.tlv-deepback{float:right;font:600 11px var(--sans);letter-spacing:0;text-transform:none;color:var(--brass);background:none;border:0;padding:0 2px;cursor:pointer}`;
  document.head.append(css);
})();

/* ---------- Kinds and themes (3.58.0, designed in design/tags-mockup.html) ----------
   Every place gets one KIND (what it is: the pin's colour and number, the Types filter, badges) and any number of THEMES (what it's
   about: Film & TV, Ghosts & folklore, Old shops & local food…). The AI guides pick both from the fixed lists below ("type" and
   "themes"); for everything else they come from rules, first on what sources say a place is (strong: types, register entries,
   OSM tags, the AI guide's kind), then on its name and first lines (weak). Kinds take the first rule that matches; themes take
   every one. Protection labels are set aside first: they say how a place is listed, not what it is. (Before 3.58.0 these were
   "categories", with Events & stories and Folklore as kinds; those are themes now, and Indigenous & ancient became Ancient &
   archaeological plus the Indigenous theme.) */
// cjk: Japanese and Chinese words, matched anywhere (they have no spaces around them)
const W = (alts, cjk) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${alts})(?=$|[^\\p{L}\\p{N}])${cjk ? '|' + cjk : ''}`, 'iu');
const CATS = {
  history: {
    labels: {bldg: 'Buildings & streets', relig: 'Religious sites', monu: 'Monuments & markers', anc: 'Ancient & archaeological', grave: 'Cemeteries & graves', ruin: 'Ruins & lost places', art: 'Public art & oddities', museum: 'Museums', other: 'Other'},
    rules: [
      ['anc', W('archaeolog\\p{L}*|prehistor\\p{L}*|neolithic|mesolithic|palaeolithic|paleolithic|bronze age|iron age|hill ?forts?|barrows?|tumul\\p{L}*|cairns?|dolmens?|cromlechs?|menhirs?|standing stones?|stone (?:circle|row)s?|henges?|petroglyph\\p{L}*|pictograph\\p{L}*|rock art|cup and ring|middens?|earthworks?|burial mounds?|mounds?|kofun|pueblos?|cliff dwellings?|village sites?|marae|pā|heiau|ahu|crannogs?|brochs?|souterrains?|ring ?forts?|raths?|ogham|roman (?:forts?|villas?|roads?|camps?|walls?)|ancient|antiquity|crop ?marks?|enclosures?|findspots?|stone age|shell mounds?|geoglyphs?')],
      ['ruin', W('ruins?|ruined|remains of|former site|site of (?:the )?former|demolished|destroyed|razed|vanished|lost (?:place|building)s?|abandoned|ghost towns?|disused|derelict')],
      ['museum', W('museums?|galler(?:y|ies)|heritage cent(?:re|er)s?|visitor cent(?:re|er)s?|exhibitions?|archives?|interpretive cent(?:re|er)s?')],
      ['grave', W('cemeter(?:y|ies)|graveyards?|burial grounds?|necropol\\p{L}*|mausole\\p{L}*|tombs?|graves?|crypts?|ossuar(?:y|ies)|columbari\\p{L}*|churchyards?|memorial parks?|burial places?')],
      ['relig', W('church\\p{L}*|cathedrals?|chapels?|abbe(?:y|ys)|prior(?:y|ies)|monaster\\p{L}*|convents?|friar(?:y|ies)|nunner(?:y|ies)|temples?|shrines?|mosques?|synagogues?|basilicas?|minsters?|kirks?|jinja|pagodas?|stupas?|gurdwaras?|missions?|religious|place of worship|parish\\p{L}*|orator(?:y|ies)|meeting ?houses?|torii|wayside (?:cross|shrine)|calvar(?:y|ies)|holy wells?|hermitages?')],
      ['art', W('murals?|public art|sculptures?|artworks?|graffiti|street art|mosaics?|installations?|neon|signs?|time capsules?|curiosit\\p{L}*|oddit\\p{L}*|quirky')],
      ['monu', W('monuments?|memorial\\p{L}*|statues?|plaques?|markers?|obelisks?|cenotaphs?|fountains?|stolperstein\\p{L}*|bust|columns?|milestones?|boundary stones?|commemorat\\p{L}*')],
      ['bldg', W('building\\p{L}*|houses?|halls?|castles?|palaces?|towers?|bridges?|stations?|hotels?|theat(?:re|er)s?|cinemas?|schools?|colleges?|universit\\p{L}*|mills?|factor(?:y|ies)|warehouses?|lighthouses?|forts?|fortress\\p{L}*|fortifications?|gates?|gatehouses?|walls?|pubs?|inns?|taverns?|bars?|restaurants?|caf[eé]s?|shops?|stores?|markets?|manors?|mansions?|villas?|cottages?|barns?|farm\\p{L}*|structures?|architect\\p{L}*|residences?|offices?|banks?|librar(?:y|ies)|court ?houses?|hospitals?|almshouses?|terraces?|tenements?|dwellings?|stadium|arcades?|aqueducts?|viaducts?|tunnels?|canals?|docks?|piers?|quays?|harbou?rs?|mines?|kilns?|brewer(?:y|ies)|distiller(?:y|ies)|streets?|squares?|parks?|gardens?|homes?|estates?|houses? museum|baker(?:y|ies)|confectioner\\p{L}*')],
      ['monu', W('battlefields?|battle sites?|site of|scene of')]   // where something happened, with nothing else to go on: a sign or a monument marks it
    ],
    order: ['bldg', 'relig', 'monu', 'anc', 'grave', 'ruin', 'art', 'museum', 'other'],
    // the AI guides' "type" (one word from the prompt's list) → kind
    types: {building: 'bldg', street: 'bldg', religious: 'relig', monument: 'monu', marker: 'monu', ancient: 'anc', archaeological: 'anc', cemetery: 'grave', grave: 'grave', ruin: 'ruin', lost: 'ruin', art: 'art', oddity: 'art', museum: 'museum', other: 'other'},
    themes: {film: 'Film & TV', ghosts: 'Ghosts & folklore', food: 'Old shops & local food', people: 'Notable people', architecture: 'Architecture', indigenous: 'Indigenous',
      war: 'War & conflict', crime: 'Disasters & crime', events: 'Notable events', roads: 'Old roads & pilgrimage', industry: 'Industry & transport', lost: 'Lost places'},
    themeRules: [
      ['film', W('film(?:ing)? locations?|filmed (?:here|at|in)|film studios?|movie studios?|studio lots?|movie ranch\\p{L}*|movie palaces?|film sets?|shooting locations?', 'ロケ地|撮影地')],
      ['ghosts', W('haunted|ghosts?|hauntings?|legends?|legendary|folklore|folk ?tales?|myths?|mythical|yōkai|yokai|curse[ds]?|miracles?|apparitions?|witch\\p{L}*|fair(?:y|ies) (?:tree|hill|fort|ring)s?', '妖怪|伝説|幽霊')],
      ['war', W('battle\\p{L}*|war memorials?|wars?|military|siege\\p{L}*|massacres?|bombings?|bombed|air raids?|bunkers?|pillboxes?|fortifications?|barracks|internment|prisoner of war|uprisings?|rebellions?|veterans?|soldiers?', '戦争|戦跡|空襲')],
      ['crime', W('murders?|murdered|assassinat\\p{L}*|crimes?|criminals?|gangsters?|outlaws?|robber(?:y|ies)|heists?|disasters?|earthquakes?|great fire|fires? of|burned down|floods?|tsunamis?|shipwrecks?|wrecks?|explosions?|riots?|plague|epidemic|executions?|gallows|prisons?|jails?')],
      ['events', W('(?:site|scene) of (?:an?|the) (?:[\\p{L}-]+ ){0,4}?(?:visits?|arrivals?|homecomings?|speech(?:es)?|concerts?|performances?|mobs?|riots?|protests?|demonstrations?|strikes?|sit-ins?|rall(?:y|ies)|crash(?:es)?|explosions?|shootings?|assassinations?|robber(?:y|ies)|hijackings?|kidnappings?|duels?|landings?|first flights?|world records?)')],
      ['roads', W('pilgrim\\p{L}*|old roads?|post towns?|post stations?|shukuba|kaidō|kaido|tōkaidō|tokaido|nakasendō|nakasendo|camino|stagecoach\\p{L}*|toll roads?|turnpikes?|toll ?houses?|coaching inns?|waystations?|route 66|mission trail|el camino real|wagon roads?|trading posts?|ichirizuka', '宿場|街道')],
      ['industry', W('mills?|factor(?:y|ies)|mines?|mining|collier(?:y|ies)|quarr(?:y|ies)|kilns?|furnaces?|foundr(?:y|ies)|ironworks|gasworks|waterworks|pumping stations?|power stations?|railway\\p{L}*|railroad\\p{L}*|railway stations?|train stations?|depots?|tramways?|streetcars?|canals?|docks?|wharf|wharves|harbou?rs?|lighthouses?|airfields?|aviation|industrial|warehouses?|signal box|roundhouses?|viaducts?|aqueducts?')],
      ['food', W('oldest (?:restaurant|bar|pub|inn|shop|store|bakery|café|cafe|tavern|saloon|brewery|confectioner\\p{L}*|tea ?house)s?|first (?:restaurant|bar|shop)|birthplace of the|where the first|legacy business\\p{L}*|botteghe storiche|bottega storica|negozi storici|royal warrant', '老舗|元祖|百年企業')],
      ['architecture', W('architect(?:ed)? by|architect|architecture|architectural|art deco|art nouveau|beaux[- ]arts|gothic revival|romanesque|baroque|neoclassical|brutalis\\p{L}*|mid-century modern|craftsman|bungalows?|victorian|georgian|tudor revival|queen anne|spanish colonial revival|mission revival|streamline moderne|googie')],
      ['indigenous', W('indigenous|aborigin\\p{L}*|first nations?|native americans?|tribal|māori|maori|tongva|kizh|chumash|ohlone|cahuilla|luiseño|kumeyaay|lakota|navajo|diné|hopi|ainu|ryukyuan|sámi|inuit|métis|haudenosaunee|cherokee|marae|pā|heiau|puebloans?')],
      ['people', W('birthplace|born here|residence of|lived here|once home to|died here|grave of|tomb of|final resting place|buried here|former home|childhood home', '生家|旧居|旧宅|墓所')],
      ['lost', W('demolished|destroyed|razed|vanished|former site|site of (?:the )?former|no longer (?:stands|exists)|lost (?:place|building)s?|torn down|burned down|ghost towns?')]
    ]
  },
  nature: {
    labels: {water: 'Water', peak: 'Peaks & landforms', rock: 'Rocks & minerals', tree: 'Trees & plants', wild: 'Wildlife', park: 'Parks & reserves', view: 'Viewpoints', camp: 'Camping & trails', other: 'Other'},
    rules: [
      ['view', W('viewpoints?|vistas?|overlooks?|lookouts?|scenic|panoram\\p{L}*|observation|tourism viewpoint')],
      ['camp', W('camp\\p{L}*|trails?|trailheads?|huts?|shelters?|picnic\\p{L}*|footpaths?|bothies|bothy|greenways?|towpaths?|hik\\p{L}*')],
      ['wild', W('birds?|birding|wildlife|refuges?|sanctuar(?:y|ies)|rooker(?:y|ies)|colon(?:y|ies)|nesting|roosts?|fauna|seals?|whales?|butterfl\\p{L}*|bats?')],
      ['water', W('springs?|hot springs?|geysers?|lakes?|ponds?|rivers?|streams?|creeks?|brooks?|burns?|becks?|waterfalls?|falls|cascades?|wetlands?|marsh\\p{L}*|swamps?|bogs?|fens?|bays?|beach\\p{L}*|reservoirs?|canals?|wells?|estuar(?:y|ies)|lagoons?|glaciers?|water|waterway \\p{L}+|tarns?|lochs?|loughs?|onsen|coves?|coast\\p{L}*|shores?|seas?|ocean|aquifers?|watersheds?|deltas?|rapids?|dams?')],
      ['peak', W('mountains?|mount|mt|peaks?|hills?|volcan\\p{L}*|summits?|ridges?|saddles?|pass(?:es)?|valle(?:y|ys)|gorges?|canyons?|cliffs?|arch(?:es)?|caves?|caverns?|cave entrance|capes?|headlands?|points?|dunes?|sinkholes?|plateaus?|craters?|islands?|isles?|bluffs?|buttes?|mesas?|knolls?|tors?|fells?|crags?|landforms?|escarpments?|scarps?|cirques?|moraines?')],
      ['rock', W('rocks?|stones?|boulders?|outcrops?|quarr\\p{L}*|mines?|mineshafts?|adits?|fossil\\p{L}*|geolog\\p{L}*|erratics?|minerals?|formations?|strata|lava|basalt|granite|sandstone|limestone|chalk|exposures?|road ?cuts?|survey points?')],
      ['tree', W('trees?|groves?|forests?|woods?|woodlands?|botanic\\p{L}*|gardens?|arboret\\p{L}*|meadows?|flora|plants?|orchards?|heath\\p{L}*|grasslands?|prairies?|redwoods?|oaks?|yews?|pines?|cedars?|sakura|cherr(?:y|ies)|bamboo|vegetation|copses?|thickets?')],
      ['park', W('parks?|reserves?|preserves?|protected|conservation|national (?:park|forest|monument)s?|nature reserves?|sssi|wilderness|open spaces?|recreation areas?|commons?|biosphere|ramsar|area of outstanding')]
    ],
    order: ['water', 'peak', 'rock', 'tree', 'wild', 'park', 'view', 'camp', 'other'],
    types: {water: 'water', peak: 'peak', landform: 'peak', rock: 'rock', mineral: 'rock', tree: 'tree', plant: 'tree', wildlife: 'wild', park: 'park', reserve: 'park', viewpoint: 'view', trail: 'camp', camp: 'camp', other: 'other'},
    themes: {soaking: 'Soaking', swimming: 'Swimming', fishing: 'Fishing', birding: 'Birding', geology: 'Geology', wildflowers: 'Wildflowers', film: 'Film & TV', indigenous: 'Indigenous'},
    themeRules: [
      ['soaking', W('hot springs?|thermal springs?|warm springs?|onsen|hot pools?|soaking|geothermal', '温泉')],
      ['swimming', W('swimming(?: holes?| areas?| spots?)?|bathing (?:places?|spots?|areas?)|plunge pools?|wild swimming')],
      ['fishing', W('fishing|angling|anglers?|trout|fly fishing|boat ramps?', '釣り')],
      ['birding', W('birds?|birding|birdwatching|bird hides?|ornitholog\\p{L}*|rooker(?:y|ies)|heronr(?:y|ies)|wildfowl|waterfowl|raptors?|ebird')],
      ['geology', W('geolog\\p{L}*|fossil\\p{L}*|outcrops?|strata|lava|basalt|granite|sandstone|limestone|volcan\\p{L}*|faults?|fault scarps?|erratics?|minerals?|caves?|caverns?|rock formations?|road ?cuts?|quarr(?:y|ies)')],
      ['wildflowers', W('wildflowers?|wild flowers?|flower fields?|meadows?|poppies|poppy|lupines?|bluebells?|superbloom|azaleas?|rhododendrons?', '花畑')],
      ['film', W('film(?:ing)? locations?|filmed (?:here|at|in)|movie ranch\\p{L}*|film sets?', 'ロケ地')],
      ['indigenous', W('indigenous|aborigin\\p{L}*|first nations?|native americans?|tribal|māori|maori|tongva|chumash|ainu|sacred (?:site|mountain|place)s?|petroglyph\\p{L}*|pictograph\\p{L}*|rock art')]
    ]
  }
};
const kindLabel = (mode, k) => CATS[mode === 'nature' ? 'nature' : 'history'].labels[k] || '';
const themeLabel = (mode, t) => CATS[mode === 'nature' ? 'nature' : 'history'].themes[t] || '';
// The AI guides' "type" → a kind key; a kind key or its label is taken as is (older guides wrote free words in "kind", which the rules read)
function kindFromType(mode, v){
  const C = CATS[mode === 'nature' ? 'nature' : 'history'], s = String(v || '').toLowerCase().trim(); if(!s) return '';
  if(C.types[s]) return C.types[s]; if(C.labels[s]) return s;
  const hit = Object.entries(C.labels).find(([, l]) => l.toLowerCase() === s); return hit ? hit[0] : '';
}
// The AI guides' "themes" → the known theme keys (a label or a near spelling, "ghost", "Film & TV", counts too)
function themesFrom(mode, v){
  const C = CATS[mode === 'nature' ? 'nature' : 'history'], out = new Set();
  for(const x of Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;|]/) : []){
    const s = String(x || '').toLowerCase().trim(); if(!s) continue;
    const key = C.themes[s] ? s : Object.keys(C.themes).find(k => C.themes[k].toLowerCase() === s || s.replace(/s$/, '') === k.replace(/s$/, '') || C.themes[k].toLowerCase().startsWith(s + ' '));
    if(key) out.add(key);
  }
  return [...out];
}
function themesFromText(mode, strong, weak){
  const C = CATS[mode === 'nature' ? 'nature' : 'history'], out = [];
  if(mode !== 'nature') strong = strong.replace(DESIG_RE, ' ');
  for(const [k, re] of C.themeRules) if(re.test(strong) || (weak && re.test(weak))) out.push(k);
  return out;
}
// Protection labels say how a place is listed, not what it is ("Scheduled monument" can be a castle), so they're set aside
const DESIG_RE = /scheduled (?:ancient )?monument|ancient monument|listed building|(?:grade|category) [^|,;]{1,6}listed|\blisted\b|monument historique|historic monument|registered (?:park|garden)s?(?: and garden)?|national register of historic places|\bnrhp\b|world heritage site|propert(?:y|ies) in care|heritage (?:site|asset|register)|(?:important )?cultural propert(?:y|ies)|national treasure|historic site/gi;
const CAT_TAGS = ['historic', 'memorial', 'tourism', 'amenity', 'building', 'man_made', 'natural', 'waterway', 'leisure', 'landuse', 'boundary', 'geological', 'religion', 'artwork_type', 'highway', 'garden:type'];
function catFromText(mode, strong, weak){
  const C = CATS[mode === 'nature' ? 'nature' : 'history'];
  const listed = mode !== 'nature' && strong.search(DESIG_RE) >= 0;
  if(mode !== 'nature') strong = strong.replace(DESIG_RE, ' ');
  for(const text of [strong, weak || '']) for(const [k, re] of C.rules) if(re.test(text)) return k;
  return listed ? 'bldg' : 'other';
}
const KIND_OLD = {indig: 'anc'};   // Seen ticks and hidden types saved before 3.58.0

/* ---------- Your journal: Seen and badges, shared by both pages ----------
   Seen (wander.seen) is ticked on the main page's cards and species tiles and on the place page; badges are worked out from it
   here, so a badge earned on either page pops up there. The main page draws the journal (index.html, after the Places library). */
const jGet = (k, d) => { try{ const v = localStorage.getItem('wander.' + k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } };
const jSet = (k, v) => wWrite(k, v);   // true when saved
const SEEN_NEAR = 150;   // no limit on ticks since 3.69.0 (5,000 before, the oldest dropped)
const seenNorm = v => Array.isArray(v) ? v.filter(e => e && e.id).map(e => KIND_OLD[e.cat] ? {...e, cat: KIND_OLD[e.cat]} : e) : [];
const seenLoad = () => { const r = wRead('seen'); return r.ok ? seenNorm(r.v) : []; };
let SEEN = seenLoad(), seenVer = 0, seenIx = null;
const seenFresh = () => { seenIx = null; seenVer++; };
// A change to Seen: op changes the list as stored now; false (nothing changed, SEEN as stored) when it couldn't be saved
function seenCommit(op){
  if(largeCache.has('seen')) return largeWrite({seen:null}, op);
  const r = wRead('seen'); if(!r.ok){ STORE.err = r.why; return false; }
  const raw = Array.isArray(r.v) ? r.v : [], odd = raw.filter(e => !(e && e.id)), list = seenNorm(raw);   // entries it can't use are kept as they were
  op(list);
  if(!wWrite('seen', [...odd, ...list])){ SEEN = seenNorm(raw); seenFresh(); return false; }
  SEEN = list; seenFresh(); return true;
}
function seenSave(){ const ok = jSet('seen', SEEN); seenFresh(); return ok; }   // writes the list in memory as it is (tests, a restore)
/* What a ticked place is, from Wikidata, saved with the tick so city badges can recognise it in any reading language:
   wd = {t: types (P31), h: listings (P1435), p: part of (P361), s: styles (P149), d: English description, f: a filming location,
   b: someone notable buried here}. Fetched once in the background after a tick (badges are checked again when it arrives),
   and for older ticks on opening, quietly. An item Wikidata no longer has gets {} so it isn't asked again. */
let seenEnrichBusy = false, seenEnrichT = 0;
const seenEnrichSoon = () => { clearTimeout(seenEnrichT); seenEnrichT = setTimeout(() => seenEnrich(false), 600); };
async function seenEnrich(quiet){
  if(seenEnrichBusy) return; const need = SEEN.filter(e => e.qid && /^Q\d+$/.test(e.qid) && !e.wd).slice(-80); if(!need.length) return;
  seenEnrichBusy = true;
  const q = `SELECT ?item (GROUP_CONCAT(DISTINCT ?t) AS ?ts) (GROUP_CONCAT(DISTINCT ?h) AS ?hs) (GROUP_CONCAT(DISTINCT ?p) AS ?ps) (GROUP_CONCAT(DISTINCT ?s) AS ?ss)
    (SAMPLE(?d) AS ?desc) (SAMPLE(?fl) AS ?f) (SAMPLE(?bu) AS ?b) WHERE {
    VALUES ?item { ${[...new Set(need.map(e => 'wd:' + e.qid))].join(' ')} }
    BIND(EXISTS { ?w wdt:P915 ?item } AS ?fl) BIND(EXISTS { ?x wdt:P119 ?item } AS ?bu)
    OPTIONAL { ?item wdt:P31 ?t } OPTIONAL { ?item wdt:P1435 ?h } OPTIONAL { ?item wdt:P361 ?p } OPTIONAL { ?item wdt:P149 ?s }
    OPTIONAL { ?item schema:description ?d FILTER(lang(?d) = 'en') }
  } GROUP BY ?item`;
  try{
    const r = await fetchJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), 20000), by = new Map();
    const ids = v => v ? v.value.split(' ').filter(Boolean).map(u => u.split('/').pop()).filter(x => /^Q\d+$/.test(x)) : [];
    for(const b of r.results.bindings){
      const w = {t: ids(b.ts), h: ids(b.hs), p: ids(b.ps), s: ids(b.ss), d: b.desc ? b.desc.value.slice(0, 120) : ''};
      if(b.f && b.f.value === 'true') w.f = 1; if(b.b && b.b.value === 'true') w.b = 1;
      for(const k of ['t', 'h', 'p', 's', 'd']) if(!w[k].length) delete w[k];
      by.set(b.item.value.split('/').pop(), w);
    }
    const ask = new Set(need.map(e => e.qid));
    if(await seenCommit(list => { for(const e of list) if(e.qid && ask.has(e.qid) && !e.wd) e.wd = by.get(e.qid) || {}; })) badgeCheck(quiet);
  }catch(err){ /* offline or busy: tried again after the next tick or opening */ }
  seenEnrichBusy = false;
}
const CHECK_SVG = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2 5 8.6 9.5 3.6"/></svg>';
const seenBtnInner = e => `<i>${CHECK_SVG}</i>Seen${e ? ` <small>· ${esc(libWhen(e.at))}</small>` : ''}`;
// Today, Yesterday, 3 days ago, Dec 3
function libWhen(t){
  if(!t) return '';
  const d = Math.floor((new Date().setHours(0,0,0,0) - new Date(t).setHours(0,0,0,0)) / 864e5);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? d + ' days ago' : new Date(t).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined});
}
// Keep the evidence separate from the interval used by What stood here.
// An institution can predate both its arrival and its current building.
const DATE_LABELS = {
  'moved to its present location':'Moved here', 'moved to this location':'Moved here',
  'founded or built':'Established', 'closed or demolished':'Ended', 'officially opened':'Opened',
  'moved to its current location':'Moved here', 'moved to this site':'Moved here',
  'established here':'Moved here', 'moved here':'Moved here', 'opened here':'Moved here',
  'moved away':'Moved away', rebuilt:'Rebuilt', reconstructed:'Rebuilt',
  built:'Built', erected:'Built', constructed:'Built', completed:'Built',
  demolished:'Demolished', razed:'Demolished', closed:'Closed', opened:'Opened',
  founded:'Founded', established:'Established', est:'Established', consecrated:'Consecrated',
  planted:'Planted', 'first recorded':'First recorded', 'dates from':'Dates from',
  'dating from':'Dates from', 'dates back to':'Dates from'
};
const DATE_WORDS = Object.keys(DATE_LABELS).join('|');
const DATE_FACT = new RegExp('^('+DATE_WORDS+')\\b[.: ]+(.+)', 'i');
const DATE_PROSE = new RegExp('\\b('+DATE_WORDS+')\\s+((?:in |on |by )?(?:(?:around|about|circa|the|early|late|mid) |c\\. *)*\\d{1,4}(?:st|nd|rd|th)?(?: century|s| BCE?)?)(?![a-z0-9])', 'gi');
function placeDates(facts, keys, extract, cc, guide){
  const events = [];
  function add(kind, date, source, rank){
    if(!date) return;
    const d = String(date).trim(), parsed = tlYearOf(/^(?:around )?\d{3}$/.test(d) ? 'in '+d.slice(-3) : d, cc);
    if(!parsed || parsed.y > TL_NOW || parsed.y <= -12000) return;
    const approximate = /\b(?:by|around|about|circa|approx\w*|century|\d{3,4}s|early|late|mid)\b|\bc\.|[~?]|\d\s*[-–]\s*\d/i.test(d) || !/\d/.test(d);
    events.push({kind, date:d.replace(/^in /i,''), y:parsed.y, approximate, source, rank});
  }
  for(const f of facts || []){
    const m = DATE_FACT.exec(f);
    if(m) add(DATE_LABELS[m[1].toLowerCase()], m[2], 'Fact', 3);
  }
  for(const k of keys || []){
    const label = String(k?.text).toLowerCase();
    const kind = Object.hasOwn(DATE_LABELS, label) && DATE_LABELS[label];
    if(kind) add(kind, k.date || k.y, 'Wikidata', 3);
  }
  add('Built', guide?.built, 'Guide', 2);
  add('Gone', guide?.gone, 'Guide', 2);
  // Require the date immediately after the verb. Avoid assigning the date
  // of a later clause, a price or a dimension to this event.
  const lead = (extract || '').slice(0,600);
  for(const m of lead.matchAll(DATE_PROSE)){
    const tail = lead.slice(m.index + m[0].length);
    // Let yearOf see the unit following a number, just as it does on the timeline.
    if(/^\d{3}$/.test(m[2]) && /^\s*[-a-z]/i.test(tail)) continue;
    if(/\d{4}/.test(m[2]) && yearOf(m[2]+tail.slice(0,30))?.y !== yearOf(m[2])?.y) continue;
    add(DATE_LABELS[m[1].toLowerCase()], m[2], 'Article', 1);
  }
  let conflict = false;
  function choose(kind){
    const candidates = events.filter(e => e.kind === kind).sort((a,b) => b.rank-a.rank);
    if(new Set(candidates.map(e => e.y)).size > 1) conflict = true;
    // Use the latest documented replacement when a building was rebuilt repeatedly.
    if(kind === 'Rebuilt' && candidates.length) return candidates.filter(e => e.rank === candidates[0].rank).sort((a,b) => b.y-a.y)[0];
    return candidates[0];
  }
  const rebuilt = choose('Rebuilt'), built = choose('Built');
  const building = rebuilt || built;
  const move = choose('Moved here');
  const start = move && (!building || move.y > building.y) ? move : building || choose('Opened') ||
    choose('Established') || choose('Consecrated') || choose('Planted') || choose('Dates from') || choose('First recorded');
  const closure = choose('Closed') || choose('Moved away');
  const demolition = choose('Demolished'), gone = choose('Gone'), ended = choose('Ended');
  if(demolition && gone && demolition.y !== gone.y) conflict = true;
  const end = demolition || gone || ended || (building ? undefined : closure);
  if(start && end && end.y <= start.y) conflict = true;
  return {events, start, end, conflict, vanished:!!(guide?.lost || end || closure)};
}
function guideDateMoments(guide, cc){
  if(!guide?.built && !guide?.gone) return [];
  return placeDates([], [], '', cc, guide).events.map(e => ({
    y:e.y, date:e.date, text:e.kind, src:'ai', url:guide.sources?.[0]?.url
  }));
}
// Time traveller can still count institutional history without dating a building by it.
function oldestYearOf(facts, keys, extract, cc){
  const years = placeDates(facts, keys, extract, cc).events.filter(e => !['Closed','Gone','Ended','Demolished','Moved away'].includes(e.kind)).map(e => e.y);
  return years.length ? Math.min(...years) : null;
}


/* ---------- Badges ---------- */
const B_IC = {
  film: '<rect x="3.5" y="10" width="17" height="10" rx="1.5"/><path d="M3.5 10 18.6 5.6l.9 3.1L4.4 13"/><path d="M8.2 8.6l1.9-2.4M13 7.2l1.9-2.4M8 14h8M8 17h5"/>',
  lighthouse: '<path d="M10 3.5h4l.8 3.5H9.2z"/><path d="M9.2 7h5.6l1.4 13H7.8z"/><path d="M8.7 11.5h6.6M8.2 15.5h7.6M4.5 20h15M5.5 5l2.5 1M18.5 5 16 6"/>',
  ship: '<path d="M3 14.5h18l-2.6 5H5.6z"/><path d="M12 14.5V3.5M12 4.5l5.5 8H12M11 6.5 6.5 12.5H11"/>',
  rocket: '<path d="M12 2.5c3 2.6 4.4 6.2 3.8 11h-7.6C7.6 8.7 9 5.1 12 2.5z"/><circle cx="12" cy="8.8" r="1.6"/><path d="M8.2 11.5 5.5 14.5v4l3-1.6M15.8 11.5l2.7 3v4l-3-1.6M10.5 17.5 12 21.5l1.5-4"/>',
  ticket: '<path d="M3.5 7h17v3.2a1.8 1.8 0 0 0 0 3.6V17h-17v-3.2a1.8 1.8 0 0 0 0-3.6z"/><path d="M14.5 7.5v1.5M14.5 11v2M14.5 15v1.5"/>',
  news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2h-1M7 8.5h7M7 12h7M7 15.5h4"/>',
  hops: '<path d="M3.5 18h17"/><path d="M4 15.5a4 5 0 0 1 8 0M12 15.5a4 7.5 0 0 1 8 0"/><circle cx="8" cy="7" r="1.2"/>',
  calday: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><circle cx="12" cy="15" r="1.8"/>',
  encore: '<path d="M5 11V9a3 3 0 0 1 3-3h10M15 3l3 3-3 3M19 13v2a3 3 0 0 1-3 3H6M9 21l-3-3 3-3"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>',
  bat: '<path d="M12 10.2c-.9 0-1.4-.9-1.5-1.9l-.9.9C7.3 7.6 5 7.4 2.5 8.4c1.4 1.1 1.9 2.9 1.4 4.9 1.5-.9 3.4-.9 4.6.1.6-1.4 2-1.9 3.5-1 1.5-.9 2.9-.4 3.5 1 1.2-1 3.1-1 4.6-.1-.5-2 0-3.8 1.4-4.9-2.5-1-4.8-.8-7.1.8l-.9-.9c-.1 1-.6 1.9-1.5 1.9z"/>',
  mask: '<path d="M3.5 5c3 1.1 7 1.1 10 0v5.2c0 3.5-2.2 6-5 6s-5-2.5-5-6z"/><path d="M6.6 9h.6M10 9h.6M6.8 12.3c1.1.8 2.4.8 3.5 0"/><path d="M15.5 8.2c1.7.4 3.3.4 5 0v4.2c0 3-1.8 5.4-4.5 5.6-1.2 0-2.3-.5-3.2-1.4"/>',
  flower: '<circle cx="12" cy="8.5" r="1.8"/><path d="M12 6.7c-.3-2.6 3-2.9 2.8-.2M13.8 8.5c2.6-.3 2.9 3 .2 2.8M12 10.3c.3 2.6-3 2.9-2.8.2M10.2 8.5c-2.6.3-2.9-3-.2-2.8"/><path d="M12 12.5V21M12 17c-1.6-1.9-3.6-2.2-5-1.4M12 18.5c1.6-1.9 3.6-2.2 5-1.4"/>',
  gate: '<path d="M3.5 6.5h17M5 9.5h14M7 6.5V20M17 6.5V20M12 9.5v3.5M4.5 4.5l1.5 2M19.5 4.5 18 6.5"/>',
  deco: '<path d="M12 2.5V5M9 20V8.5l3-3.5 3 3.5V20M5.5 20v-7l3.5-2.5M18.5 20v-7L15 10.5M4 20h16M12 10v10"/>',
  steps: '<path d="M8 4c1.5 0 2.3 2 2 4.5S8.4 12 7.2 12 5.3 10 5.6 7.6 6.7 4 8 4z"/><path d="M6.2 14.5h3l-.4 2.3c-.2 1-2.3 1-2.4 0z"/><path d="M16 9c1.5 0 2.3 2 2 4.5s-1.9 3.5-3.1 3.5-1.9-2-1.6-4.4S14.7 9 16 9z"/><path d="M14.2 19.5h3l-.4 2c-.2 1-2.3 1-2.4 0z"/>',
  pennant: '<path d="M6 21V4"/><path d="M6 4.5h11l-2.5 3.5L17 11.5H6"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5 13.2 13.2 8.5 15.5l2.3-4.7z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M9 14.5l2 2 4-4"/>',
  flame: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.6 3-5.4 3.6-9.4 2.4 1.6 3.4 3.6 3.4 5.6 1-.6 1.6-1.8 1.8-3 1.8 1.6 3.2 4 3.2 6.8 0 3.2-2.4 5.6-6 5.6z"/>',
  torii: '<path d="M3.5 6c3 1 14 1 17 0"/><path d="M5 9h14"/><path d="M7.5 7v13M16.5 7v13"/><path d="M12 9v3"/>',
  obelisk: '<path d="M12 3l2 3v12H10V6z"/><path d="M7.5 21h9M8.5 18h7"/>',
  stones: '<path d="M5 20V9.5C5 8 6 7 7 7s2 1 2 2.5V20"/><path d="M15 20V7c0-1.5 1-2.5 2-2.5s2 1 2 2.5v13"/><path d="M10.5 20v-6c0-1 .7-1.8 1.5-1.8s1.5.8 1.5 1.8v6"/><path d="M3 20h18"/>',
  house: '<path d="M4 11 12 4.5 20 11"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  columns: '<path d="M4 9 12 4l8 5z"/><path d="M6 9v9M10 9v9M14 9v9M18 9v9"/><path d="M4 18h16M3.5 20.5h17"/>',
  headstone: '<path d="M7 20V9a5 5 0 0 1 10 0v11"/><path d="M5 20h14M12 9v6M9.5 11.5h5"/>',
  ruin: '<path d="M5 20h14M7 20V9h3v11M14 20v-6l3-2v8"/><path d="M6 9h5M7 6.5l2-1 1.5 1.5"/>',
  lantern: '<path d="M9 4h6M12 4v2"/><path d="M8 7h8c1 2 1 8 0 10H8C7 15 7 9 8 7z"/><path d="M8 12h8M10 17v2h4v-2"/>',
  book: '<path d="M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1V19c-3-1-5.5-1-8 1-2.5-2-5-2-8-1z"/><path d="M12 6.5V20"/>',
  brush: '<path d="M14.5 4.5 19.5 9.5 11 18l-5-5z"/><path d="M6 13c-2 1-2.5 4-2.5 7 3 0 6-.5 7-2.5"/>',
  scroll: '<path d="M7 4h10a2 2 0 0 1 2 2v1H9"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M9 11h6M9 14.5h6"/>',
  hourglass: '<path d="M7 3.5h10M7 20.5h10"/><path d="M8 3.5c0 4 4 5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5"/><path d="M10 18h4"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="M12 8.5 13.2 10.8 15.5 12l-2.3 1.2L12 15.5l-1.2-2.3L8.5 12l2.3-1.2z"/>',
  list: '<path d="M9 7h11M9 12h11M9 17h11"/><path d="M4 7l1 1 2-2M4 12l1 1 2-2M4 17l1 1 2-2"/>',
  bird: '<path d="M4 13c3 0 5-2 6.5-5C12 5 15 4 17 5.5l3 .5-2.5 1.5C18 13 14 17 8 17c-2 0-3.5-1-4-4z"/><circle cx="16.3" cy="7.2" r=".6"/><path d="M9 17l-1 3M12 16.5l-.5 3"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19 13 11"/>',
  bug: '<ellipse cx="12" cy="13.5" rx="4.5" ry="6"/><path d="M12 7.5v12M9.5 5.5 8 3.5M14.5 5.5 16 3.5M7.5 11H4M7.5 15H4.5M16.5 11H20M16.5 15h3"/>',
  mushroom: '<path d="M4 12c0-4.5 3.6-7.5 8-7.5s8 3 8 7.5z"/><path d="M10 12v6.5a2 2 0 0 0 4 0V12"/><circle cx="9" cy="8.5" r=".8"/><circle cx="14.5" cy="7.8" r=".8"/>',
  paw: '<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6.5" r="1.8"/><circle cx="14.5" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12.5 11.5c-3 0-5.5 4-4.5 6s3.2 1 4.5 1 3.5 1 4.5-1-1.5-6-4.5-6z"/>',
  wave: '<path d="M3 9c3-2.5 6 2.5 9 0s6 2.5 9 0M3 14c3-2.5 6 2.5 9 0s6 2.5 9 0M3 19c3-2.5 6 2.5 9 0s6 2.5 9 0"/>',
  peak: '<path d="M2.5 19.5 9.5 7l3.5 6 2-3 6.5 9.5z"/><path d="M7.6 10.4l1.9 1.6 1.8-1.4"/>',
  rock: '<path d="M4 18.5 6.5 10l5-4 6 2.5 2.5 10z"/><path d="M6.5 10 11 13l6.5-4.5M11 13v5.5"/>',
  tree: '<path d="M12 3.5 6.5 11h3L6 16h12l-3.5-5h3z"/><path d="M12 16v4.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  boot: '<path d="M7 3.5h5v8l6.5 3c1.5.7 2 1.8 2 3v1.5H5.5V12z"/><path d="M5.5 16.5h15M12 7h-3M12 10h-3"/>',
  steam: '<path d="M4 17c2.5 2.5 13.5 2.5 16 0"/><path d="M3 14.5h18"/><path d="M8.5 11.5c-1.5-1.5 1.5-2.5 0-4.5M12 11.5c-1.5-1.5 1.5-2.5 0-4.5M15.5 11.5c-1.5-1.5 1.5-2.5 0-4.5"/>',
  fish: '<path d="M3.5 12c3-4.5 10-5.5 14 0-4 5.5-11 4.5-14 0z"/><path d="M17.5 12l3-3v6z"/><circle cx="8" cy="11.2" r=".7"/>',
  rare: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 2.5 14.5 0 17M12 3.5c-2.5 2.5-2.5 14.5 0 17"/>',
  both: '<path d="M5 20V10l3-3 3 3v10"/><path d="M4 20h16"/><path d="M14 20c0-5 2-8 6-9-.5 5-2.5 8-6 9z"/>',
  route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 17.5c6 0 2-7 8-10"/>',
  map: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z"/>',
  dawn: '<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0"/><path d="M12 5v3M5 9.5l1.8 1.8M19 9.5l-1.8 1.8"/>',
  ghost: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><circle cx="10" cy="10.5" r=".9"/><circle cx="14" cy="10.5" r=".9"/>',
  firework: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.2 3.2M15.2 15.2l3.2 3.2M5.6 18.4l3.2-3.2M15.2 8.8l3.2-3.2"/>',
  seasons: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 7.5a4.5 4.5 0 0 1 0 9"/>',
  fossil: '<path d="M12 12a1.5 1.5 0 1 1 1.5 1.5A3 3 0 0 1 10.5 10.5a4.5 4.5 0 0 1 4.5-4.5 6 6 0 0 1 6 6"/><path d="M21 12a9 9 0 1 1-9-9"/>',
  runner: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2.5V21M6 11l3.5-3.5h4l2.5 3.5 3 1"/><path d="M11 15l1.5-5"/>',
  cards: '<rect x="3.5" y="6" width="8" height="12" rx="1.5"/><rect x="12.5" y="6" width="8" height="12" rx="1.5"/><path d="M7.5 10v4M16.5 10v4"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M9.5 17h5"/>',
  castle: '<path d="M4 20V8h3v2h2V8h2v2h2V8h2v2h2V8h3v12z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>',
  mug: '<path d="M5 7h10v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M15 9.5h2a2.5 2.5 0 0 1 0 5h-2M7.5 4v1.5M10 3.5v2M12.5 4v1.5"/>',
  bell: '<path d="M12 4a5.5 5.5 0 0 1 5.5 5.5c0 4.5 2 6 2 6h-15s2-1.5 2-6A5.5 5.5 0 0 1 12 4z"/><path d="M10 18.5a2 2 0 0 0 4 0"/>',
  pyramid: '<path d="M12 4 3 20h18z"/><path d="M7.5 12h9M5.3 16h13.4"/>',
  lock: '<rect x="6" y="10.5" width="12" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'
};
const bIcon = (k, size) => `<svg${size ? ` width="${size}" height="${size}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${B_IC[k] || B_IC.rare}</svg>`;
const TIERC = ['bz', 'sv', 'au'], TIERN = ['Bronze', 'Silver', 'Gold'];
const dayNum = t => { const d = new Date(t); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); };
// Everything the badges count, worked out once from Seen
// [month, day] of an event's date as guides write it ("August 19, 1965", "19 August 1965", "1965-08-19", "1965年8月19日"), or null
function eventMD(s){ s = String(s || ''); let m;
  if((m = /\b\d{4}-(\d{1,2})-(\d{1,2})\b/.exec(s)) || (m = /年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(s))) return [+m[1], +m[2]];
  const M = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?', n = x => 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(x.toLowerCase()) / 3 + 1;
  if((m = new RegExp('\\b' + M + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d)', 'i').exec(s))) return [n(m[1]), +m[2]];
  if((m = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + M + '(?![a-z])', 'i').exec(s))) return [n(m[2]), +m[1]];
  return null; }
function jStats(){
  const P = SEEN.filter(e => e.k !== 'sp'), SP = SEEN.filter(e => e.k === 'sp'), byDay = new Map(), sides = new Map();
  for(const e of SEEN){ const d = dayNum(e.at); byDay.set(d, (byDay.get(d) || 0) + 1);
    (sides.get(d) || sides.set(d, new Set()).get(d)).add(e.k === 'place' && e.mode === 'history' ? 'h' : 'n'); }
  const days = [...byDay.keys()].sort((a, b) => a - b); let run = 0, best = 0;
  days.forEach((d, i) => { run = i && d === days[i - 1] + 1 ? run + 1 : 1; best = Math.max(best, run); });
  const hist = c => P.filter(e => e.k === 'place' && e.mode === 'history' && e.cat === c).length,
    // 3.58.0: themes; ticks from before then kept Folklore and Events & stories as their category
    theme = (...t) => P.filter(e => e.k === 'place' && e.mode === 'history' && ((e.th || []).some(x => t.includes(x)) || (t.includes('ghosts') && e.cat === 'folk') || ((t.includes('war') || t.includes('crime')) && e.cat === 'event'))).length, nat = c => P.filter(e => e.k === 'place' && e.mode === 'nature' && e.cat === c).length;
  const events = P.filter(e => e.k === 'place' && e.mode === 'history' && (e.th || []).includes('events'));
  const grp = (...g) => SP.filter(e => g.includes(e.grp)).length;
  const hour = e => new Date(e.at).getHours(), md = e => { const d = new Date(e.at); return [d.getMonth() + 1, d.getDate()]; };
  const ages = P.filter(e => e.yr != null).map(e => TL_NOW - e.yr);
  // the farthest two things you've seen, in miles (one point per half-degree square keeps this quick)
  const pts = [...new Map(SEEN.filter(e => e.lat != null).map(e => [Math.round(e.lat * 2) + ':' + Math.round(e.lon * 2), e])).values()].slice(0, 400);
  let far = 0; for(let i = 0; i < pts.length; i++) for(let j = i + 1; j < pts.length; j++) far = Math.max(far, metres(pts[i], pts[j]));
  return {P, SP, all: SEEN.length, byDay, maxDay: Math.max(0, ...byDay.values()), days: days.length, streak: best, hist, theme, nat, grp,
    places: P.filter(e => e.k === 'place').length, springs: P.filter(e => e.k === 'spring').length, fish: P.filter(e => e.k === 'fish').length,
    events: events.length, decades: new Set(events.map(e => eventYear({happened: e.ev})).filter(Boolean).map(y => Math.floor(y / 10))).size,
    onDay: +events.some(e => { const x = eventMD(e.ev), d = new Date(e.at); return x && x[0] === d.getMonth() + 1 && x[1] === d.getDate(); }),
    encore: +events.some((e, i) => e.ev && e.lat != null && events.slice(i + 1).some(o => o.ev && o.lat != null && eventDay({happened: e.ev}) !== eventDay({happened: o.ev}) && metres(e, o) <= SEEN_NEAR)),
    both: [...sides.values()].some(s => s.size === 2) ? 1 : 0, age: ages.length ? Math.max(...ages) : 0,
    listed: P.filter(e => e.listed).length, ai: P.filter(e => e.ai).length, rare: SP.filter(e => e.rare).length, seasonal: SP.filter(e => e.seasonal).length,
    groups: new Set(SP.map(e => e.grp).filter(Boolean)).size, towns: new Set(SEEN.filter(e => e.town).map(e => e.cc + '|' + e.town)).size,
    ccs: new Set(SEEN.map(e => e.cc).filter(Boolean)), subs: new Set(SEEN.map(e => e.sub).filter(Boolean)), miles: Math.floor(far / 1609.344),
    hourAny: f => SEEN.some(e => f(hour(e), e)), dateAny: f => SEEN.some(e => f(...md(e))),
    histCats: ['bldg', 'relig', 'monu', 'anc', 'grave', 'ruin', 'art', 'museum'].filter(c => hist(c) > 0).length,
    inCC: (ccs, f) => SEEN.filter(e => ccs.includes(e.cc) && f(e)).length};
}
/* The badges: id, icon, name, what's counted (for "3 of 5 …"), steps (bronze, silver, gold; one step = a gold badge), group, count.
   Hidden ones show only once earned. Ideas from Seek (badges per kind of wildlife, with levels), Geocaching (a souvenir for each
   country and state) and Swarm (category stickers that level up, plus some kept secret). */
const B = (id, ic, name, what, steps, group, val, more) => ({id, ic, name, what, steps, group, val, ...more});
const BADGES = [
  B('first', 'steps', 'First steps', 'your first tick', [1], 'Getting started', S => S.all),
  // 3.81.0: the guided tour finished to its last screen (wander.tourDone, set by tour.js)
  B('tour', 'pennant', 'Tour complete', 'finished the Wander tour', [1], 'Getting started', () => { try{ return +!!localStorage.getItem('wander.tourDone'); }catch(e){ return 0; } }),
  B('wanderer', 'compass', 'Wanderer', 'places seen', [10, 50, 200], 'Getting started', S => S.P.length),
  B('bigday', 'sun', 'Big day', 'things seen in one day', [5, 10, 25], 'Getting started', S => S.maxDay),
  B('regular', 'cal', 'Regular', 'days out with something seen', [3, 10, 30], 'Getting started', S => S.days),
  B('streak', 'flame', 'On a roll', 'days in a row', [3, 7, 14], 'Getting started', S => S.streak),
  B('pilgrim', 'torii', 'Pilgrim', 'religious sites', [5, 15, 40], 'History', S => S.hist('relig')),
  B('monument', 'obelisk', 'Monument hunter', 'monuments and plaques', [5, 20, 50], 'History', S => S.hist('monu')),
  B('stones', 'stones', 'Old stones', 'Indigenous and ancient sites', [3, 10, 25], 'History', S => S.hist('anc')),
  B('architect', 'house', 'Architecture buff', 'historic buildings', [10, 30, 75], 'History', S => S.hist('bldg')),
  B('curator', 'columns', 'Curator', 'museums', [3, 10, 25], 'History', S => S.hist('museum')),
  B('graves', 'headstone', 'Grave matters', 'cemeteries and graves', [3, 10, 25], 'History', S => S.hist('grave')),
  B('ruins', 'ruin', 'Ruin hunter', 'ruins and lost places', [3, 10, 25], 'History', S => S.hist('ruin')),
  B('folklorist', 'lantern', 'Folklorist', 'places of ghosts and folklore', [3, 8, 15], 'History', S => S.theme('ghosts')),
  B('stories', 'book', 'Story seeker', 'places of war, disasters and crime', [3, 10, 25], 'History', S => S.theme('war', 'crime')),
  // 3.91.0 (the owner's request): notable events, by the dates your AI guides give them
  B('events', 'news', 'I was there', 'places where something notable happened', [3, 10, 25], 'History', S => S.events),
  B('decades', 'hops', 'Decade hopper', 'decades, from the events you\'ve seen', [3, 6, 10], 'History', S => S.decades),
  B('artwalk', 'brush', 'Art walk', 'art and quirky places', [3, 10, 25], 'History', S => S.hist('art')),
  B('register', 'scroll', 'On the register', 'listed or registered places', [5, 20, 50], 'History', S => S.listed),
  B('time', 'hourglass', 'Time traveller', 'years old', [500, 1000, 2000], 'History', S => S.age, {unit: 'years'}),
  B('guided', 'spark', 'Well guided', 'places from your AI guides', [5, 15, 40], 'History', S => S.ai),
  B('lifelist', 'list', 'Life list', 'species seen', [10, 50, 150], 'Nature', S => S.SP.length),
  B('birder', 'bird', 'Birder', 'birds', [10, 30, 75], 'Nature', S => S.grp('Bird')),
  B('botanist', 'leaf', 'Botanist', 'plants', [10, 30, 75], 'Nature', S => S.grp('Plant')),
  B('bugs', 'bug', 'Bug hunter', 'insects and spiders', [5, 20, 50], 'Nature', S => S.grp('Insect', 'Arachnid')),
  B('fungi', 'mushroom', 'Forager', 'fungi and lichens', [3, 10, 25], 'Nature', S => S.grp('Fungus')),
  B('critters', 'paw', 'Critter spotter', 'mammals, reptiles and amphibians', [3, 10, 25], 'Nature', S => S.grp('Mammal', 'Reptile', 'Amphibian')),
  B('allround', 'grid', 'All-rounder', 'kinds of life (birds, plants, insects…)', [3, 6, 9], 'Nature', S => S.groups),
  B('water', 'wave', "Water's edge", 'lakes, rivers, falls and coasts', [5, 15, 40], 'Nature', S => S.nat('water')),
  B('peaks', 'peak', 'Peak bagger', 'peaks and landforms', [1, 5, 15], 'Nature', S => S.nat('peak')),
  B('rocks', 'rock', 'Rockhound', 'rocks and minerals', [3, 10, 25], 'Nature', S => S.nat('rock')),
  B('trees', 'tree', 'Tree hugger', 'notable trees and gardens', [3, 10, 25], 'Nature', S => S.nat('tree')),
  B('views', 'eye', 'Room with a view', 'viewpoints', [3, 10, 25], 'Nature', S => S.nat('view')),
  B('trails', 'boot', 'Trailblazer', 'trails and camps', [3, 10, 25], 'Nature', S => S.nat('camp')),
  B('springs', 'steam', 'Hot water', 'hot springs', [1, 5, 12], 'Nature', S => S.springs),
  B('angler', 'fish', 'Angler', 'fishing spots', [1, 5, 12], 'Nature', S => S.fish),
  B('rare', 'rare', 'Rare find', 'birds eBird flags as rare here', [1, 3, 10], 'Nature', S => S.rare),
  B('season', 'clock', 'Right on time', 'seasonal visitors, in their season', [1, 5, 15], 'Nature', S => S.seasonal),
  B('explorer', 'pin', 'Explorer', 'towns', [3, 10, 25], 'Travel', S => S.towns),
  B('regions', 'map', 'Map filler', 'states, provinces or prefectures', [2, 5, 15], 'Travel', S => S.subs.size),
  B('globe', 'globe', 'Globetrotter', 'countries', [2, 5, 10], 'Travel', S => S.ccs.size),
  B('farwide', 'route', 'Far and wide', 'miles between two things you saw', [100, 1000, 5000], 'Travel', S => S.miles, {unit: 'miles'}),
  B('both', 'both', 'Both worlds', 'a History place and some Nature on one day', [1], 'Travel', S => S.both),
  // surprises: hidden until earned
  B('night', 'moon', 'Night owl', 'ticked something between 10 pm and 4 am', [1], 'Surprises', S => +S.hourAny(h => h >= 22 || h < 4), {hidden: 1}),
  B('lark', 'dawn', 'Up with the lark', 'ticked something before 6 am', [1], 'Surprises', S => +S.hourAny(h => h >= 4 && h < 6), {hidden: 1}),
  B('ghost', 'ghost', 'Ghost hunter', 'a place of ghosts or folklore, after dark', [1], 'Surprises', S => +S.hourAny((h, e) => (e.cat === 'folk' || (e.th || []).includes('ghosts')) && e.mode === 'history' && (h >= 19 || h < 5)), {hidden: 1}),
  B('onthisday', 'calday', 'On this day', 'stood where it happened, on its anniversary', [1], 'Surprises', S => S.onDay, {hidden: 1}),
  B('encore', 'encore', 'Encore', 'two events seen at the same spot', [1], 'Surprises', S => S.encore, {hidden: 1}),
  B('newyear', 'firework', 'First footing', 'out exploring on New Year\'s Day', [1], 'Surprises', S => +S.dateAny((m, d) => m === 1 && d === 1), {hidden: 1}),
  B('solstice', 'seasons', 'Turn of the season', 'out on a solstice or equinox', [1], 'Surprises', S => +S.dateAny((m, d) => (m === 3 && d >= 19 && d <= 21) || (m === 6 && d >= 20 && d <= 22) || (m === 9 && d >= 22 && d <= 23) || (m === 12 && d >= 21 && d <= 22)), {hidden: 1}),
  B('deep', 'fossil', 'Deep time', 'a place over 3,000 years old', [1], 'Surprises', S => +(S.age >= 3000), {hidden: 1}),
  B('marathon', 'runner', 'Marathon', 'things seen in one day', [26], 'Getting started', S => S.maxDay),
  B('fullhouse', 'cards', 'Full house', 'kinds of History place (all eight)', [8], 'History', S => S.histCats),
  B('hattrick', 'trophy', 'Hat trick', 'three badges (not souvenirs) earned in one day', [1], 'Surprises', (S, rec) => { const n = new Map();
    for(const [id, r] of Object.entries(rec)) if(!/^(first|tour|hattrick|cc:|sub:)/.test(id) && !(badgeById(id) || {}).hidden) for(const t of r.at || []) if(t){ const d = dayNum(t); n.set(d, (n.get(d) || 0) + 1); }   // not First steps, souvenirs or other surprises: the first tick alone would earn it
    return +(Math.max(0, ...n.values()) >= 3); }, {hidden: 1}),
];
// Regional badges: listed once you've seen something in that country
const WEST_US = ['US-CA', 'US-NV', 'US-OR', 'US-WA', 'US-ID', 'US-MT', 'US-WY', 'US-UT', 'US-CO', 'US-NM', 'US-AZ'];
const isH = (e, c) => e.k === 'place' && e.mode === 'history' && e.cat === c;
const REGIONAL = [
  B('jp-goshuin', 'torii', 'Goshuin trail', 'temples and shrines in Japan', [10, 30, 88], 'Regional', S => S.inCC(['jp'], e => isH(e, 'relig')), {cc: ['jp']}),
  B('jp-onsen', 'steam', 'Onsen hopper', 'hot springs in Japan', [1, 3, 10], 'Regional', S => S.inCC(['jp'], e => e.k === 'spring'), {cc: ['jp']}),
  B('jp-kofun', 'stones', 'Ancient Japan', 'kofun, shell mounds and other ancient sites in Japan', [1, 5, 15], 'Regional', S => S.inCC(['jp'], e => isH(e, 'anc')), {cc: ['jp']}),
  B('jp-sakura', 'tree', 'Hanami', 'plants seen in Japan in cherry blossom season (late March to April)', [3], 'Regional', S => S.inCC(['jp'], e => e.k === 'sp' && e.grp === 'Plant' && [3, 4].includes(new Date(e.at).getMonth() + 1)), {cc: ['jp']}),
  B('uk-castle', 'castle', 'Castle keeper', 'castles in Britain and Ireland', [1, 5, 15], 'Regional', S => S.inCC(['gb', 'ie'], e => e.k === 'place' && /\b(castle|caisleán|castell)\b/i.test(e.name)), {cc: ['gb', 'ie']}),
  B('uk-pubs', 'mug', 'Last orders', 'historic pubs and inns in Britain and Ireland', [1, 5, 15], 'Regional', S => S.inCC(['gb', 'ie'], e => e.k === 'place' && /\b(inn|tavern|arms|pub|public house|alehouse)\b/i.test(e.name)), {cc: ['gb', 'ie']}),
  B('uk-listed', 'scroll', 'Listed', 'listed and scheduled places in the UK', [10, 40, 100], 'Regional', S => S.inCC(['gb'], e => e.listed), {cc: ['gb']}),
  B('ie-ancient', 'stones', 'Ancient Ireland', 'ring forts, tombs and other ancient sites in Ireland', [3, 10, 25], 'Regional', S => S.inCC(['ie', 'gb'], e => (e.cc === 'ie' || e.sub === 'GB-NIR') && isH(e, 'anc')), {cc: ['ie']}),
  B('us-missions', 'bell', 'Mission trail', 'of the California missions', [1, 5, 21], 'Regional', S => S.inCC(['us'], e => e.sub === 'US-CA' && e.k === 'place' && /\bmission\b/i.test(e.name)), {cc: ['us']}),
  B('us-west', 'steam', 'Wild West waters', 'hot springs in the western states', [1, 5, 15], 'Regional', S => S.inCC(['us'], e => e.k === 'spring' && WEST_US.includes(e.sub)), {cc: ['us']}),
  B('us-nrhp', 'scroll', 'National Register', 'registered historic places in the US', [5, 20, 50], 'Regional', S => S.inCC(['us'], e => e.listed), {cc: ['us']}),
  B('nz-aotearoa', 'stones', 'Aotearoa', 'marae, pā and other Māori and ancient sites', [1, 5, 15], 'Regional', S => S.inCC(['nz'], e => isH(e, 'anc')), {cc: ['nz']}),
  B('fr-mh', 'scroll', 'Monuments historiques', 'listed monuments in France', [5, 20, 50], 'Regional', S => S.inCC(['fr'], e => e.listed), {cc: ['fr']}),
  B('it-roman', 'columns', 'Roman holiday', 'ancient sites in Italy', [3, 10, 25], 'Regional', S => S.inCC(['it'], e => isH(e, 'anc')), {cc: ['it']}),
  B('de-burgen', 'castle', 'Burgen und Schlösser', 'castles and palaces in Germany, Austria and Switzerland', [1, 5, 15], 'Regional', S => S.inCC(['de', 'at', 'ch'], e => e.k === 'place' && /(burg|schloss|schloß|festung|château)/i.test(e.name)), {cc: ['de', 'at', 'ch']}),
  B('mx-ancient', 'pyramid', 'Ancient Mexico', 'ancient sites in Mexico', [1, 5, 15], 'Regional', S => S.inCC(['mx'], e => isH(e, 'anc')), {cc: ['mx']}),
];
/* City badges, researched one by one against Wikidata (Dec 2026): each counts specific places (by Wikidata item, its listing,
   type or style, or a name) or species, inside its own area (centre and km). A city's group is listed once something is seen
   in its area; secret ones (hidden) are the odd things you'd stumble on. Places need the details a tick fetches (seenEnrich). */
const L_AREAS = {'Los Angeles': [34.06, -118.30, 38], 'Orange County': [33.70, -117.83, 32], 'San Diego': [32.80, -117.15, 35],
  'Lake Arrowhead': [34.24, -117.20, 18], 'Houston': [29.70, -95.30, 50]};
const L_GROUPS = Object.keys(L_AREAS);
const inAt = (e, a) => e.lat != null && e.lon != null && metres(e, {lat: a[0], lon: a[1]}) <= a[2] * 1000;
const isP = e => e.k === 'place';
const qIn = (e, ids) => !!e.qid && ids.includes(e.qid);
const wdHas = (e, k, ids) => !!(e.wd && e.wd[k] && e.wd[k].some(q => ids.includes(q)));
const eTxt = e => (e.name || '') + ' | ' + ((e.wd && e.wd.d) || '');
const spIn = (e, list) => e.k === 'sp' && !!e.sci && list.some(s => e.sci === s || e.sci.startsWith(s + ' '));
const LB = (id, ic, name, what, steps, group, at, f, more) => B(id, ic, name, what, steps, group, () => SEEN.filter(e => inAt(e, at || L_AREAS[group]) && f(e)).length, {local: 1, ...more});
const LA_STUDIOS = ['Q4439850', 'Q7641261', 'Q1337576', 'Q14681732', 'Q30632606', 'Q16683162', 'Q5882664', 'Q28446161', 'Q3471130', 'Q7312287', 'Q7720617', 'Q16668873',
  'Q2078595', 'Q1047410', 'Q2380474', 'Q3030464', 'Q5009284', 'Q5009278', 'Q570910', 'Q6681995', 'Q434841', 'Q3699365', 'Q2499130'];
const LA_DTLA = ['Q368489', 'Q198019', 'Q1069719', 'Q136955229', 'Q27676389', 'Q474326', 'Q495106', 'Q1631067', 'Q17060100', 'Q1134646', 'Q57900', 'Q3857987', 'Q5919683', 'Q7170179', 'Q981112', 'Q1250287'];
const LA_JTOWN = ['Q5574772', 'Q1590419', 'Q6435145', 'Q6973868', 'Q114500136', 'Q8069228', 'Q1780798'];
const LA_KTOWN = ['Q2362291', 'Q48802572', 'Q456685', 'Q3520148', 'Q30612337', 'Q28222713', 'Q55616825', 'Q7161584', 'Q85802872', 'Q4996997', 'Q7344190'];
const OC_SURF = ['Q377996', 'Q804688', 'Q195361', 'Q804685', 'Q804689', 'Q804691', 'Q7774093', 'Q15959655', 'Q5945277', 'Q1142350', 'Q1142351'];
const SD_SHIPS = ['Q1581178', 'Q907779', 'Q3329805', 'Q3125114', 'Q3651673', 'Q2897187', 'Q7194400', 'Q11670481', 'Q5225893', 'Q131824457', 'Q7415288', 'Q3330638'];
const SD_ORIGINS = ['Q617891', 'Q692520', 'Q605760', 'Q122981420', 'Q3364381', 'Q782631', 'Q54958961', 'Q19881024', 'Q122981388', 'Q122999933', 'Q7990553'];
const HOU_SPACE = ['Q994165', 'Q5112041', 'Q208371', 'Q2749172', 'Q7572341', 'Q7572544', 'Q6703691'];
const HOU_SANJAC = ['Q1500182', 'Q841278', 'Q1111991', 'Q7414336', 'Q6708475'];
const THEATRE = e => wdHas(e, 't', ['Q41253', 'Q24354']) || /\b(theat(?:er|re)s?|cinemas?|playhouse|movie palace)\b/i.test(e.name || '');
const LOCAL = [
  // Los Angeles
  LB('la-studios', 'film', 'Studio lot hopper', 'film and TV studio lots', [2, 5, 10], 'Los Angeles', null, e => isP(e) && (qIn(e, LA_STUDIOS) || wdHas(e, 't', ['Q375336', 'Q511355']))),
  LB('la-hcm', 'scroll', 'Cultural monument', 'Los Angeles Historic-Cultural Monuments', [5, 20, 60], 'Los Angeles', null, e => isP(e) && wdHas(e, 'h', ['Q5335134'])),
  LB('la-palace', 'ticket', 'Movie palace', 'historic theatres', [2, 5, 12], 'Los Angeles', null, e => isP(e) && THEATRE(e) && (e.listed || wdHas(e, 'h', ['Q5335134', 'Q2933979']) || (e.wd && e.wd.h && e.wd.h.length > 0) || (e.yr && e.yr < 1950))),
  LB('la-screen', 'film', 'Seen on screen', 'filming locations', [3, 10, 30], 'Los Angeles', null, e => isP(e) && !!(e.wd && e.wd.f)),
  LB('la-missions', 'bell', 'Mission bells', 'of the San Gabriel and San Fernando missions and the Plaza church', [1, 2, 3], 'Los Angeles', null, e => qIn(e, ['Q1939046', 'Q6878715', 'Q7068579']) || isP(e) && /mission san (gabriel|fernando)/i.test(e.name || '')),
  LB('la-tongva', 'stones', 'Tovaangar', 'Tongva places in the Los Angeles basin', [1, 3, 5], 'Los Angeles', null, e => qIn(e, ['Q104864809', 'Q7455190']) || isP(e) && (/tongva|kizh|gabriele[nñ]o|puvung|kuruvung|yaanga/i.test(eTxt(e)) || isH(e, 'anc'))),
  LB('la-dtla', 'star', 'Downtown icons', 'Downtown landmarks (City Hall, Union Station, Angels Flight…)', [2, 5, 10], 'Los Angeles', null, e => qIn(e, LA_DTLA)),
  LB('la-broadway', 'ticket', 'Broadway lights', 'historic buildings on Broadway', [3, 10, 20], 'Los Angeles', [34.0470, -118.2510, 0.65], e => isP(e) && (e.listed || (e.wd && e.wd.h && e.wd.h.length > 0) || THEATRE(e) || /\b(building|block|arcade|market|exchange|bradbury)\b/i.test(eTxt(e)))),
  LB('la-jtown', 'torii', 'Nikkei roots', 'Little Tokyo places', [2, 4, 6], 'Los Angeles', [34.0505, -118.2400, 0.6], e => qIn(e, LA_JTOWN) || isP(e) && /japan|nikkei|buddhist|hongwanji|honganji|\bzen\b|tokyo/i.test(eTxt(e))),
  LB('la-ktown', 'deco', 'Wilshire Deco', 'Koreatown landmarks', [2, 5, 8], 'Los Angeles', [34.0618, -118.3005, 1.4], e => qIn(e, LA_KTOWN) || isP(e) && (wdHas(e, 's', ['Q173782', 'Q12720942']) || /korea/i.test(eTxt(e)))),
  LB('la-pueblo', 'bell', 'El Pueblo', 'places around the Plaza and Olvera Street', [2, 5, 10], 'Los Angeles', [34.0570, -118.2378, 0.25], isP),
  LB('la-chinatown', 'gate', 'Gate to Chinatown', 'Chinatown places', [2, 4, 8], 'Los Angeles', [34.0635, -118.2385, 0.45], isP),
  LB('la-curtain', 'mask', 'Final curtain', 'a cemetery where famous people are buried', [1], 'Los Angeles', null, e => isP(e) && !!(e.wd && e.wd.b) && (wdHas(e, 't', ['Q39614']) || /cemetery|memorial park|mausoleum/i.test(e.name || '')), {hidden: 1}),
  LB('la-tar', 'fossil', 'Tar pit', 'the La Brea Tar Pits', [1], 'Los Angeles', null, e => qIn(e, ['Q1147168']) || isP(e) && /la brea tar|tar pits|page museum/i.test(e.name || ''), {hidden: 1}),
  // Orange County
  LB('oc-eticket', 'ticket', 'E-ticket', 'rides and lands at the Disneyland Resort', [5, 15, 35], 'Orange County', [33.8095, -117.9200, 0.85], isP),
  LB('oc-knotts', 'star', 'Ghost Town', 'places at Knott\'s Berry Farm', [1, 5, 10], 'Orange County', [33.8443, -117.9986, 0.5], isP),
  LB('oc-capistrano', 'bell', 'Jewel of the missions', 'places at the mission and Los Rios in San Juan Capistrano', [1, 3, 6], 'Orange County', [33.5017, -117.6625, 1.0], isP),
  LB('oc-oldtowne', 'house', 'Old Towne', 'places in Old Towne Orange', [2, 4, 6], 'Orange County', [33.7879, -117.8531, 0.7], isP),
  LB('oc-surf', 'wave', 'Surf City', 'piers, pavilions and surf spots', [1, 4, 8], 'Orange County', null, e => qIn(e, OC_SURF) || isP(e) && /\b(pier|surfing)\b/i.test(e.name || '')),
  LB('oc-laguna', 'brush', 'Laguna arts', 'art places in Laguna Beach', [1, 2, 4], 'Orange County', [33.5427, -117.7854, 2.5], e => isP(e) && (['art', 'museum'].includes(e.cat) || /\bart|festival|galler|pageant|\bbowl\b/i.test(eTxt(e)))),
  LB('oc-swallows', 'bird', 'Swallows return', 'a cliff swallow at San Juan Capistrano', [1], 'Orange County', [33.5017, -117.6625, 3], e => spIn(e, ['Petrochelidon pyrrhonota']), {hidden: 1}),
  // San Diego
  LB('sd-lights', 'lighthouse', 'Keeper of the light', 'of San Diego\'s three lighthouses', [1, 2, 3], 'San Diego', null, e => qIn(e, ['Q4851545', 'Q7084751', 'Q12066064']) || isP(e) && /point loma light|ballast point light/i.test(e.name || '')),
  LB('sd-ships', 'ship', 'All hands on deck', 'historic ships', [2, 5, 9], 'San Diego', null, e => qIn(e, SD_SHIPS) || isP(e) && /star of india|uss midway|hms surprise/i.test(e.name || '')),
  LB('sd-balboa', 'columns', 'Balboa Park', 'places in Balboa Park', [3, 10, 25], 'San Diego', [32.7315, -117.1500, 1.0], isP),
  LB('sd-origins', 'bell', 'Where California began', 'places at the mission, the Presidio and Old Town', [1, 4, 8], 'San Diego', null, e => qIn(e, SD_ORIGINS) || isP(e) && (inAt(e, [32.7546, -117.1975, 0.35]) || /mission san diego|presidio|serra museum/i.test(e.name || ''))),
  LB('sd-landmark', 'scroll', 'San Diego landmark', 'San Diego and California historical landmarks', [3, 10, 20], 'San Diego', null, e => isP(e) && wdHas(e, 'h', ['Q6596347', 'Q2933979'])),
  LB('sd-torrey', 'tree', 'Rarest pine', 'a Torrey pine, which grows wild only here and on one island', [1], 'San Diego', null, e => spIn(e, ['Pinus torreyana']) || isP(e) && /torrey pines/i.test(e.name || '')),
  LB('sd-lajolla', 'wave', 'La Jolla locals', 'of the sea lion, harbor seal, Garibaldi, brown pelican, leopard shark and Brandt\'s cormorant', [2, 4, 6], 'San Diego', null, e => spIn(e, ['Zalophus californianus', 'Phoca vitulina', 'Hypsypops rubicundus', 'Pelecanus occidentalis', 'Triakis semifasciata', 'Urile penicillatus', 'Phalacrocorax penicillatus'])),
  LB('sd-whaley', 'ghost', 'Most haunted', 'the Whaley House', [1], 'San Diego', null, e => qIn(e, ['Q7990553']) || isP(e) && /whaley house/i.test(e.name || ''), {hidden: 1}),
  // Lake Arrowhead
  LB('ar-rim', 'peak', 'Rim of the World', 'mountain peaks', [3, 8, 15], 'Lake Arrowhead', null, e => isP(e) && e.mode === 'nature' && e.cat === 'peak' && /\b(peak|mount|mountain|mtn|summit|pinnacles?|rock|point|hill|knob|dome|crest)\b/i.test(e.name || '')),
  LB('ar-bays', 'wave', 'Bay hopper', 'of the lake\'s bays and coves', [3, 6, 12], 'Lake Arrowhead', [34.258, -117.19, 4], e => isP(e) && /\b(bay|cove|harbou?r)\b/i.test(e.name || '')),
  LB('ar-conifers', 'tree', 'Mountain conifers', 'of the mountain pines, firs and cedars (and black oak)', [3, 5, 7], 'Lake Arrowhead', null, e => spIn(e, ['Pinus jeffreyi', 'Pinus lambertiana', 'Pinus ponderosa', 'Pinus coulteri', 'Calocedrus decurrens', 'Abies concolor', 'Pseudotsuga macrocarpa', 'Quercus kelloggii'])),
  LB('ar-regulars', 'bird', 'Mountain regulars', 'of the jays, woodpeckers, chickadees, nuthatches, juncos and gray squirrels', [2, 4, 6], 'Lake Arrowhead', null, e => spIn(e, ['Cyanocitta stelleri', 'Melanerpes formicivorus', 'Poecile gambeli', 'Sitta carolinensis', 'Sitta pygmaea', 'Junco hyemalis', 'Sciurus griseus'])),
  LB('ar-roads', 'route', 'Toll road', 'old mountain roads', [1, 2, 3], 'Lake Arrowhead', null, e => qIn(e, ['Q85755556', 'Q140073766', 'Q624327']) || isP(e) && /toll road|lumber road|rim of the world (highway|drive|scenic)/i.test(e.name || '')),
  LB('ar-eagle', 'bird', 'Eagle eye', 'a bald eagle in the mountains (they winter at the lakes)', [1], 'Lake Arrowhead', null, e => spIn(e, ['Haliaeetus leucocephalus'])),
  LB('ar-snow', 'flower', 'Snow plant', 'the red snow plant, in bloom May to July', [1], 'Lake Arrowhead', null, e => spIn(e, ['Sarcodes sanguinea']), {hidden: 1}),
  // Houston
  LB('hou-space', 'rocket', 'Houston, we have a badge', 'places at the Johnson Space Center', [1, 2, 4], 'Houston', null, e => qIn(e, HOU_SPACE) || isP(e) && /space center|mission control|rocket park/i.test(e.name || '')),
  LB('hou-sanjac', 'star', 'Remember San Jacinto', 'places at the San Jacinto battleground', [1, 2, 4], 'Houston', null, e => qIn(e, HOU_SANJAC) || isP(e) && /san jacinto (monument|battle)|lynchburg ferry/i.test(e.name || '')),
  LB('hou-rthl', 'star', 'Lone Star landmark', 'Recorded Texas Historic Landmarks', [3, 10, 30], 'Houston', [31.0, -99.5, 900], e => isP(e) && wdHas(e, 'h', ['Q7302881'])),
  LB('hou-museums', 'columns', 'Museum District', 'museums and gardens in the Museum District (and the Menil)', [3, 8, 15], 'Houston', [29.7290, -95.3930, 1.9], e => qIn(e, ['Q1888308', 'Q2956755', 'Q5004699']) || isP(e) && (['museum', 'art'].includes(e.cat) || /museum|garden|\bzoo\b|galler|chapel|cent(?:er|re) for/i.test(eTxt(e)))),
  LB('hou-weird', 'spark', 'Keep Houston weird', 'folk-art oddities (the Orange Show, the Beer Can House…)', [1, 2, 3], 'Houston', null, e => qIn(e, ['Q7755259', 'Q4879943']) || isP(e) && /orange show|beer can house|art ?car museum|smither park|cistern/i.test(e.name || '')),
  LB('hou-bayou', 'bird', 'Bayou City', 'of the herons, egrets, ibises and spoonbills', [3, 6, 10], 'Houston', null, e => spIn(e, ['Ardea herodias', 'Ardea alba', 'Egretta thula', 'Egretta caerulea', 'Egretta tricolor', 'Nycticorax nycticorax', 'Nyctanassa violacea', 'Butorides virescens', 'Bubulcus ibis', 'Ardea ibis', 'Platalea ajaja', 'Eudocimus albus', 'Plegadis falcinellus', 'Plegadis chihi', 'Anhinga anhinga'])),
  LB('hou-bats', 'bat', 'Bat bridge', 'Mexican free-tailed bats', [1], 'Houston', null, e => spIn(e, ['Tadarida brasiliensis']), {hidden: 1}),
];
const badgeById = id => BADGES.find(b => b.id === id) || REGIONAL.find(b => b.id === id) || LOCAL.find(b => b.id === id);
// Souvenirs: one for each country and each state, province or prefecture you see something in (as Geocaching does)
const flagOf = cc => /^[a-z]{2}$/.test(cc) ? String.fromCodePoint(...cc.toUpperCase().split('').map(c => 127397 + c.charCodeAt(0))) : '';
const ccName = cc => { try{ return new Intl.DisplayNames([(typeof state !== 'undefined' && state.userLang) || 'en', 'en'], {type: 'region'}).of(cc.toUpperCase()); }catch(e){ return cc.toUpperCase(); } };
function souvenirs(S){
  const out = [];
  for(const cc of S.ccs) out.push(B('cc:' + cc, '', ccName(cc), 'things seen in ' + ccName(cc), [1, 10, 40], 'Souvenirs', () => S.inCC([cc], () => true), {txt: flagOf(cc) || cc.toUpperCase(), flag: 1}));
  for(const sub of S.subs){
    const e = SEEN.slice().reverse().find(x => x.sub === sub && x.region), name = (e && e.region) || sub, code = sub.split('-')[1] || sub;
    out.push(B('sub:' + sub, '', name, 'things seen in ' + name, [1, 10, 40], 'Souvenirs', () => SEEN.filter(x => x.sub === sub).length, {txt: /^[A-Z]{2,3}$/.test(code) ? code : name.replace(/[^\p{L}]/gu, '').slice(0, 2).toUpperCase()}));
  }
  return out;
}
const B_GROUPS = ['Getting started', 'History', 'Nature', 'Travel', 'Regional', ...L_GROUPS, 'Souvenirs', 'Surprises'];
const badgeRec = () => { const r = jGet('badges', {}); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; };
// Every badge with its count and tier (the higher of what the count gives now and what was earned before)
function badgeState(){
  const S = jStats(), rec = badgeRec(), here = new Set(L_GROUPS.filter(g => SEEN.some(e => inAt(e, L_AREAS[g]))));
  const list = [...BADGES, ...REGIONAL.filter(b => b.cc.some(c => S.ccs.has(c))), ...LOCAL.filter(b => here.has(b.group)), ...souvenirs(S)].map(b => {
    const v = b.val(S, rec) || 0, r = rec[b.id] || {}, t = Math.max(b.steps.filter(s => v >= s).length, r.t || 0);
    return {b, v, t, at: (r.at || []).filter(Boolean)}; });
  return {S, rec, list, shown: list.filter(x => !x.b.hidden || x.t), hiddenLeft: list.filter(x => x.b.hidden && !x.t).length,
    regionalLeft: REGIONAL.filter(b => !b.cc.some(c => S.ccs.has(c))).length, localLeft: L_GROUPS.filter(g => !here.has(g))};
}
// After every tick: record new tiers and say so (quiet after a restore)
let bToastQ = [], bToastT = 0;
function badgeCheck(quiet){
  const {rec, list} = badgeState(), fresh = [];
  for(const x of [...list.filter(x => x.b.id !== 'hattrick'), ...list.filter(x => x.b.id === 'hattrick')]){
    const r = rec[x.b.id] || {t: 0, at: []}, now = x.b.id === 'hattrick' ? x.b.steps.filter(s => (x.b.val(null, rec) || 0) >= s).length : x.b.steps.filter(s => x.v >= s).length;
    if(now > (r.t || 0)){ r.at = r.at || []; for(let i = r.t || 0; i < now; i++) r.at[i] = Date.now(); r.t = now; rec[x.b.id] = r; fresh.push({...x, t: now}); }
  }
  if(!fresh.length) return;
  if(!jSet('badges', rec)){ if(!quiet) storeToast(); return; }   // not saved: no pop-up (checked again after the next tick)
  if(quiet) return;
  bToastQ.push(...fresh); if(!bToastT) bToastNext();
  if(typeof renderJournal === 'function') renderJournal();
}
function medalHTML(x, sm){
  const b = x.b, t = x.t, n = b.steps.length, cls = t ? TIERC[n === 1 ? 2 : Math.min(t, 3) - 1] : 'locked';
  const face = b.txt ? `<span class="mtx${b.flag ? ' flag' : ''}">${esc(b.txt)}</span>` : bIcon(b.ic);
  return `<span class="medal ${cls}${sm ? ' sm' : ''}" aria-hidden="true">${face}${n > 1 && t ? `<span class="pips" title="${['Bronze', 'Silver', 'Gold'].slice(0, n).map((m, i) => m + (i < t ? ' ✓' : '')).join(' · ')}">${b.steps.map((_, i) => `<i class="${i < t ? 'on' : ''}"></i>`).join('')}</span>` : ''}</span>`;
}
const nextStep = x => x.b.steps.find(s => x.v < s);
const bNum = (n, x) => n.toLocaleString();
function progText(x){
  const n = nextStep(x), b = x.b; if(!n) return b.steps.length > 1 ? 'Gold · all done' : 'Earned';
  if(b.unit === 'years') return x.v ? `oldest so far ${bNum(x.v)} years · next ${bNum(n)}` : `a place ${bNum(n)} years old`;
  if(b.unit === 'miles') return `${bNum(Math.min(x.v, n))} of ${bNum(n)} miles apart`;
  return `${bNum(Math.min(x.v, n))} of ${bNum(n)} ${b.what}`;
}
const bWhen = x => x.at.length ? libWhen(Math.max(...x.at)) : '';
function bToastNext(){
  const x = bToastQ.shift(), el = bToastEl();
  if(!x){ el.hidden = true; bToastT = 0; return; }
  const multi = x.b.steps.length > 1, step = x.b.steps[x.t - 1];
  el.innerHTML = `${medalHTML(x)}<span class="tx"><small>Badge earned${multi ? ' · ' + TIERN[x.t - 1] : ''}</small><b>${esc(x.b.name)}</b><span>${x.b.hidden || x.b.steps.length === 1 && step === 1 ? esc(cap(x.b.what)) : x.b.unit ? `${bNum(step)} ${esc(x.b.unit === 'years' ? 'years old' : 'miles apart')}` : `${bNum(step)} ${esc(x.b.what)}`}</span></span>`;
  el.dataset.badge = x.b.id; el.hidden = false;
  el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  try{ navigator.vibrate && navigator.vibrate([12, 60, 12]); }catch(e){}
  clearTimeout(bToastT); bToastT = setTimeout(bToastNext, 4200);
}
function bToastEl(){
  let el = document.getElementById('bToast');
  if(!el){ el = document.createElement('div'); el.className = 'btoast'; el.id = 'bToast'; el.hidden = true; el.setAttribute('role', 'status'); document.body.append(el);
    el.onclick = () => { bToastQ = []; clearTimeout(bToastT); bToastT = 0; el.hidden = true; }; }   // the place page: tap to close (the main page opens the journal)
  return el;
}
(function(){   // the Seen button, medals and the badge pop-up, on both pages
  const css = document.createElement('style');
  css.textContent = `
.seenbtn.seenbtn{display:inline-flex;border:0;background:none;align-items:center;gap:6px;height:30px;padding:0 12px 0 9px;border-radius:999px;font-size:13.5px;font-weight:500;color:var(--brass);
  box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--brass) 55%,transparent);transition:background .2s,color .2s}
.seenbtn i{width:16px;height:16px;border-radius:50%;box-shadow:inset 0 0 0 1.5px currentColor;display:grid;place-items:center}
.seenbtn i svg{width:10px;height:10px;opacity:0}
.seenbtn.seenbtn[aria-pressed="true"]{background:var(--patina);color:#fff;box-shadow:none}
.seenbtn[aria-pressed="true"] i{background:#fff;box-shadow:none;color:var(--patina)}
.seenbtn[aria-pressed="true"] i svg{opacity:1}
.seenbtn small{font-size:12px;font-weight:400;opacity:.85}
.seenbtn.pop,.sptick.pop i{animation:jpop .35s cubic-bezier(.3,1.6,.5,1)}
@keyframes jpop{0%{transform:scale(.85)}100%{transform:none}}
.medal{--bz1:#E3A86B;--bz2:#9C5B25;--sv1:#E9EEF1;--sv2:#8E99A1;--au1:#F7DB78;--au2:#B8860B;
  position:relative;width:52px;height:52px;flex:none;border-radius:50%;display:grid;place-items:center;
  background:radial-gradient(circle at 32% 28%,var(--m1),var(--m2) 70%);box-shadow:0 2px 6px rgba(0,0,0,.18),inset 0 -2px 3px rgba(0,0,0,.15)}
.medal::before{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--raise);box-shadow:inset 0 1px 3px rgba(0,0,0,.18)}
.medal svg{position:relative;width:24px;height:24px;color:var(--m2)}
.medal.bz{--m1:var(--bz1);--m2:var(--bz2)} .medal.sv{--m1:var(--sv1);--m2:var(--sv2)} .medal.au{--m1:var(--au1);--m2:var(--au2)}
.medal.sv svg,.medal.sv .mtx{color:var(--sv-ink,#5E6A72)}
.medal.locked{--m1:var(--surface);--m2:var(--surface);box-shadow:inset 0 0 0 1.5px var(--rule)}
.medal.locked svg,.medal.locked .mtx{color:var(--muted);opacity:.55}
.medal .mtx{position:relative;font:700 15px/1 var(--serif);color:var(--m2);letter-spacing:.02em}
.medal .mtx.flag{font:22px/1 system-ui,sans-serif;letter-spacing:0}
.medal.locked .mtx.flag{filter:grayscale(1)}
.medal.sm{width:40px;height:40px}.medal.sm::before{inset:4px}.medal.sm svg{width:19px;height:19px}
.medal.sm .mtx{font-size:12px}.medal.sm .mtx.flag{font-size:17px}
.medal .pips{position:absolute;bottom:-5px;left:50%;transform:translateX(-50%);display:flex;gap:2px}
.medal .pips{gap:3px;padding:2px 3px;border-radius:6px;background:var(--raise)}
/* 3.48.1 (the owner couldn't make out the empty dots in dark mode, or tell what they meant): one dot per step, in its own metal,
   bronze · silver · gold; filled once earned, a ring of that metal until then */
.medal .pips i{width:7px;height:7px;border-radius:50%;background:transparent;box-shadow:inset 0 0 0 1.5px var(--pc)}
.medal .pips i:nth-child(1){--pc:#C07A3C} .medal .pips i:nth-child(2){--pc:#9AA6AE} .medal .pips i:nth-child(3){--pc:#D4A017}
.medal .pips i.on{background:var(--pc);box-shadow:none}
.latest{display:flex;gap:10px;align-items:center;padding:8px 0 10px;overflow-x:auto;scrollbar-width:none}
.latest button{flex:none;padding:0}
.btoast{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 14px);z-index:1200;transform:translateX(-50%);width:calc(100% - 28px);max-width:400px;display:flex;align-items:center;gap:14px;
  padding:12px 16px 12px 12px;border-radius:18px;background:var(--raise);color:var(--ink);box-shadow:0 12px 34px rgba(0,0,0,.25),inset 0 0 0 1px var(--rule);cursor:pointer}
.btoast[hidden]{display:none}
.stoast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 92px);z-index:1250;transform:translateX(-50%);width:calc(100% - 28px);max-width:420px;display:flex;align-items:flex-start;gap:10px;
  padding:12px 10px 12px 16px;border-radius:16px;background:var(--raise);color:var(--ink);box-shadow:0 10px 30px rgba(0,0,0,.25);border-left:4px solid #C4321F;font-size:14px;line-height:1.4}
.stoast[hidden]{display:none}
.stoast.good{border-left-color:#248A3D}
.stoast span{flex:1}
.stoast button{border:0;background:none;color:inherit;font-size:20px;line-height:1;padding:0 6px;cursor:pointer}
.btoast.in{animation:bdrop .5s cubic-bezier(.2,1.4,.4,1)}
.btoast.in .medal{animation:bspin .9s .15s cubic-bezier(.2,.8,.3,1) backwards}
.btoast .tx{flex:1;min-width:0}
.btoast .tx small{display:block;font:600 11px/1.3 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--brass)}
.btoast .tx b{display:block;font:600 18px/1.2 var(--serif);margin-top:1px}
.btoast .tx span{display:block;font-size:13px;color:var(--muted)}
@keyframes bdrop{from{transform:translate(-50%,-30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
@keyframes bspin{from{transform:rotateY(180deg) scale(.6)}to{transform:none}}
@media (prefers-reduced-motion:reduce){.btoast.in,.btoast.in .medal,.seenbtn.pop,.sptick.pop i{animation:none}}`;
  document.head.append(css);
})();

// Keep the key outside Wander's backup and restore namespace. Only a tap sends text.
// label: the text's language, when a card shows the original and its translation, so the two Listen buttons differ
function listenHTML(text, label = ''){
  return text?.trim() ? `<button type="button" class="listen" data-speak="${esc(text)}"${label ? ` aria-label="Listen in ${esc(label)}"` : ''}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3l5-4v13l-5-4H4z"/><path d="M16 9q2.5 3 0 6M18.8 6.5q5 5.5 0 11"/></svg>Listen${label ? `<span class="listen-lang">· ${esc(label)}</span>` : ''}</button>` : '';
}
(()=>{
  const field = name => document.getElementById('speech'+name);
  const pref = 'azureSpeech.settings', meter = 'azureSpeech.usage', cacheName = 'azure-speech-v1';
  function read(k){
    try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; }
  }
  const validRegion = region => typeof region === 'string' && /^[a-z][a-z0-9]{1,23}$/.test(region);
  const month = () => new Date().toISOString().slice(0,7);
  function count(){
    const m = read(meter);
    return m.month === month() ? m.characters : 0;
  }
  const allowance = cfg => Number.isSafeInteger(cfg.limit) && cfg.limit > 0 ? cfg.limit : 500000;
  function warning(used, limit){
    if(used >= limit) return 'Monthly estimate reached';
    if(used >= limit * .95) return 'At least 95% used';
    if(used >= limit * .8) return 'At least 80% used';
    return '';
  }
  function usage(){
    if(!field('Usage')) return;
    const used = count(), limit = allowance(read(pref)), left = Math.max(0, limit - used);
    const now = new Date(), reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()+1, 1));
    const date = reset.toLocaleDateString(undefined,{day:'numeric', month:'long', timeZone:'UTC'});
    const pct = Math.floor(left * 100 / limit);
    field('Left').textContent = (left && !pct ? '<1' : pct)+'% left · '+left.toLocaleString()+' characters';
    field('Bar').max = limit;
    field('Bar').value = left;
    field('Estimate').textContent = used.toLocaleString()+' used · resets '+date+' · about '+Math.floor(left/500).toLocaleString()+' cards left';
    field('Warning').textContent = warning(used,limit);
  }
  window.addEventListener('storage', e=>{ if(e.key === meter) usage(); });
  if(field('Settings')){
    field('Settings').addEventListener('toggle', usage);
    document.addEventListener('visibilitychange', usage);
    setInterval(()=>{ if(field('Settings').open) usage(); },60000);
  }
  function sync(){
    const cfg = read(pref);
    document.documentElement.classList.toggle('speech-on', !!cfg.key);
    if(!field('Settings')) return;
    field('Region').value = cfg.region || 'australiaeast';
    field('Voice').selectedIndex = 0;
    if(cfg.voice) field('Voice').value = cfg.voice;
    field('Limit').value = allowance(cfg);
    field('Cap').checked = !!cfg.cap;
    field('Speed').value = cfg.speed || '1';
    field('Key').value = '';
    field('Key').placeholder = cfg.key ? 'Saved' : 'Paste Key 1 or 2';
    field('Summary').textContent = cfg.key ? [field('Voice').selectedOptions[0]?.textContent.split(' · ')[0], cfg.speed && cfg.speed !== '1' ? cfg.speed+'×' : ''].filter(Boolean).join(' · ') : 'Off · needs an Azure key';
    field('Forget').disabled = !cfg.key;
    usage();
  }
  const bar = document.createElement('div');
  bar.className = 'speech-player';
  bar.hidden = true;
  const ICON = {Pause:'<path d="M8 5v14M16 5v14"/>', Play:'<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', Close:'<path d="M6 6l12 12M18 6L6 18"/>'};
  const icon = k => '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'+ICON[k]+'</svg>';
  bar.innerHTML = '<span class="sp-wave" aria-hidden="true"><i></i><i></i><i></i></span><span role="status"></span><button type="button" class="sp-toggle"></button><button type="button" class="sp-close">'+icon('Close')+'</button>';
  const [, message, toggle, close] = bar.children;
  const audio = new Audio();
  let job, url;
  function stop(){
    job?.abort(); job = null;
    audio.onended = audio.onerror = null;
    audio.pause(); audio.removeAttribute('src'); audio.load();
    if(url) URL.revokeObjectURL(url);
    url = null;
    bar.hidden = true;
  }
  close.onclick = stop;
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', e => { if(e.persisted) sync(); });
  window.addEventListener('storage', e => { if(!e.key || e.key === pref){ stop(); sync(); } });
  function status(text, action){
    message.textContent = text;
    toggle.hidden = !action;
    if(action){ toggle.setAttribute('aria-label', action); toggle.title = action; toggle.innerHTML = icon(action === 'Pause' ? 'Pause' : 'Play'); }
    close.setAttribute('aria-label', job ? 'Stop' : 'Close'); close.title = job ? 'Stop' : 'Close';
    bar.classList.toggle('playing', action === 'Pause');
    bar.classList.toggle('busy', !action && !!job);
    bar.hidden = false;
  }
  async function play(){
    const current = job;
    try{
      await audio.play();
      if(current === job) status(warning(count(), allowance(read(pref))) || 'Playing', 'Pause');
    }catch{
      if(current === job) status('Ready to listen', 'Play');
    }
  }
  toggle.onclick = () => {
    if(audio.paused) play();
    else { audio.pause(); status('Paused', 'Resume'); }
  };
  async function recording(text, cfg, signal, preview){
    let cache, id;
    if(!preview){
      try{
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cfg.voice+'\n'+text));
        id = new URL('./speech/'+Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join(''), location.href).href;
        cache = await caches.open(cacheName);
        const hit = await cache.match(id);
        if(hit) return await hit.blob();
      }catch{ cache = null; } // Storage is optional, including in private browsing.
    }
    // Check after the cache lookup. Serialize generation across tabs where supported.
    const generate = () => synthesize(text,cfg,signal,cache,id);
    return navigator.locks ? navigator.locks.request(meter,{signal},generate) : generate();
  }
  async function synthesize(text,cfg,signal,cache,id){
    const chars = Array.from(text).length;
    if(cfg.cap && count()+chars > allowance(cfg)){
      throw Error('This would exceed your monthly estimate. Try a shorter card or saved audio.');
    }
    const body = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${cfg.voice.slice(0,5)}"><voice name="${cfg.voice}">${esc(text)}</voice></speak>`;
    const timer = setTimeout(()=>{ if(job?.signal === signal) job.abort(); }, 45000);
    try{
      const res = await fetch('https://'+cfg.region+'.tts.speech.microsoft.com/cognitiveservices/v1', {
        method:'POST', signal, redirect:'error', credentials:'omit', referrerPolicy:'no-referrer',
        headers:{'Ocp-Apim-Subscription-Key':cfg.key, 'Content-Type':'application/ssml+xml',
          'X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3'}, body
      });
      if(!res.ok) throw Error(({401:'Check your Speech key and region.',403:'Check Azure access and quota.',429:'Azure is busy or at its limit. Try later.',400:'Check the selected voice and text in Azure.'})[res.status] || 'Azure returned '+res.status+'.');
      const blob = await res.blob();
      if(!blob.size) throw Error('Azure returned no audio.');
      try{ localStorage.setItem(meter, JSON.stringify({month:month(), characters:count()+chars})); usage(); }catch{}
      if(cache && !signal.aborted){
        cache.put(id,new Response(blob)).then(async()=>{
          const keys = await cache.keys();
          for(const key of keys.slice(0,-30)) await cache.delete(key);
        }).catch(()=>{});
      }
      return blob;
    }finally{ clearTimeout(timer); }
  }
  async function speak(text, parent, preview=false){
    stop();
    const cfg = read(pref);
    parent.append(bar);
    if(!cfg.key || !validRegion(cfg.region) || !/^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(cfg.voice)){
      status('Check Listen with Azure in Settings.'); return;
    }
    const current = job = new AbortController();
    status('Preparing audio…');
    try{
      const blob = await recording(text,cfg,current.signal,preview);
      if(job !== current) return;
      audio.onended = stop;
      audio.onerror = () => { stop(); status('Cannot play audio. Try clearing saved audio.'); };
      audio.src = url = URL.createObjectURL(blob);
      audio.playbackRate = Number(cfg.speed);
      await play();
    }catch(e){
      if(job !== current) return;
      stop();
      status(e.name === 'AbortError' ? 'Azure timed out.' : e instanceof TypeError ? 'Cannot reach Azure. Check the region and connection.' : e.message);
    }
  }
  document.addEventListener('click', e=>{
    const b = e.target.closest('[data-speak]');
    if(!b) return;
    e.stopPropagation();
    speak(b.dataset.speak, b.closest('dialog[open]') || document.body);
  },true);
  document.addEventListener('close', e=>{ if(e.target.contains(bar)) stop(); },true);
  sync();
  if(!field('Settings')) return;
  const say = text => field('Status').textContent = text;
  function save(){
    const limit = field('Limit').valueAsNumber;
    if(!Number.isSafeInteger(limit) || limit < 1){ say('Enter a positive whole number of characters.'); return false; }
    const key = field('Key').value.trim() || read(pref).key;
    const region = field('Region').value.toLowerCase().replace(/\s+/g,'');
    if(!key || !validRegion(region)){ say('Enter a Speech key and region, such as australiaeast.'); return false; }
    try{
      localStorage.setItem(pref, JSON.stringify({key,region,limit,cap:field('Cap').checked,voice:field('Voice').value,speed:field('Speed').value}));
    }catch{ say('Cannot save on this device.'); return false; }
    stop(); sync(); say('Saved on this device.'); return true;
  }
  field('Save').onclick = save;
  field('Preview').onclick = () => {
    if(save()) speak('Welcome to Kyoto. Our walk starts at 京都駅 and continues to 伏見稲荷大社.', document.body, true);
  };
  field('Clear').onclick = async()=>{
    stop();
    try{ await caches.delete(cacheName); say('Saved audio cleared.'); }catch{ say('Audio storage unavailable.'); }
  };
  field('Forget').onclick = ()=>{
    stop();
    try{ localStorage.removeItem(pref); sync(); say('Key removed. Saved audio can be cleared separately.'); }
    catch{ say('Could not remove key.'); }
  };
})();
