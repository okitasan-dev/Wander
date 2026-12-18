// Japanese map names on a phone-sized screen, without an AI guide.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>/cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('file://'+require('path').resolve(__dirname,'../index.html'));
    const result = await page.evaluate(async ()=>{
      Object.assign(state,{langs:['ja'],userLang:'en',cc:'jp',pos:{lat:35,lon:139},manual:true});
      const wiki = {qid:'Q123',versions:{ja:{title:'浄楽寺',extract:'浄楽寺（じょうらくじ）は、神奈川県の寺院。'}}};
      const osm = name=>({tags:{name},versions:{ja:{title:name,extract:'台座部分が郵便ポストになっている'}}});
      const tagged = osm('東京駅');
      tagged.tags['name:ja_kana']='トウキョウエキ';
      const school = {qid:'Q456',versions:{ja:{title:'横須賀市立大楠小学校'}}};
      const calls = [];
      nearbyJSON = async (source,url)=>{
        calls.push([source,decodeURIComponent(url).includes('wdt:P1814')]);
        return {results:{bindings:[{item:{value:'http://www.wikidata.org/entity/Q456'},
          jaName:{value:school.versions.ja.title},kana:{value:'よこすかしりつ おおぐすしょうがっこう'}}]}};
      };
      await factsFor([school]);
      const html = [wiki,tagged,school].map(it=>titleLink(it,it.versions.ja.title,'ja'));
      const el = document.createElement('article');
      el.className='card';
      el.innerHTML=html.map(h=>'<h3>'+h+'</h3>').join('');
      document.body.append(el);
      const readings=[...el.querySelectorAll('rt')].map(rt=>rt.textContent);
      const visible = [...el.querySelectorAll('rt')].every(rt=>{
        const base = document.createRange();
        base.selectNodeContents(rt.parentNode.firstChild);
        const box = rt.getBoundingClientRect();
        return box.height > 0 && box.top < base.getBoundingClientRect().top;
      });
      const mismatch = mapNameHTML(wiki,'浄土寺');
      const missing = mapNameHTML(osm('前島密翁の像'),'前島密翁の像');
      const qualified = mapNameHTML(wiki,'浄楽寺 (横須賀市)').endsWith('</ruby> (横須賀市)');
      store.set('furigana',false);
      return {readings,visible,calls,mismatch,missing,qualified,off:mapNameHTML(wiki,'浄楽寺')};
    });
    assert.deepEqual(result,{readings:['じょうらくじ','とうきょうえき','よこすかしりつ おおぐすしょうがっこう'],visible:true,
      calls:[['Wikidata',true]],mismatch:'浄土寺',missing:'前島密翁の像',qualified:true,off:'浄楽寺'});
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})();
