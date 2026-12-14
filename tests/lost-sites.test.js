// Same parcel, different lifetimes. No outside services needed for the records.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>/cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('file://'+require('path').resolve(__dirname,'../index.html'));
    const today = await page.evaluate(async () => {
      const pos = {lat:34,lon:-118};
      Object.assign(state,{pos,manual:true,mode:'history',langs:['en'],userLang:'en',items:new Map()});
      const node = (id,tags,lat=34)=>({...pos,lat,type:'node',id,tags});
      mergeOSM([
        node(1,{name:'Grand Theatre','demolished:building':'theatre',start_date:'1912',end_date:'1968'}),
        node(2,{name:'Grand Theatre',building:'yes',start_date:'1972',old_name:'Regent','was:amenity':'cinema',wikidata:'Q2'}),
        node(3,{name:'Grand Theatre Annex',building:'yes',start_date:'1973',wikidata:'Q3'},34.0002),
        node(4,{name:'Uncertain','razed:building':'yes',fixme:'check location'})
      ]);
      loadGuides = () => [{places:[{name:'Unknown address',lost:true,confidence:'low',address:'Near downtown',...pos}]}];
      const value = value=>({value});
      nearbyJSON = async () => ({results:{bindings:['Q2','Q3'].map(id=>({
        item:value('http://www.wikidata.org/entity/'+id),arch:value('http://www.wikidata.org/entity/Q99'),
        archLabel:value('A. Smith'),...(id==='Q2' ? {image:value('http://commons.wikimedia.org/wiki/Special:FilePath/Grand.jpg')} : {})
      }))}});
      const it = state.items.get('Q2');
      articlePhoto(it,'article');
      await factsFor([it,state.items.get('Q3')]);
      articlePhoto(it,'late article');
      render();
      return [[...M.pins.keys()],it.thumb,document.querySelector('#listWrap').innerText];
    });
    // 3.76.0: vanished places from before 1976 show by default; the 1972 theatre keeps its old use as a cinema, so it counts as vanished too
    assert.deepEqual(today[0].sort(),['Q2','Q3','osm:node/1']);
    assert.match(today[1],/Grand.jpg/);
    for(const text of ['Former name: Regent','Previous use: cinema','A. Smith also designed Grand Theatre Annex']) assert.ok(today[2].includes(text),text);
    for(const [hist,keys] of [[{status:'standing'},['Q3']],[{status:'vanished'},['Q2','osm:node/1']],[{status:'vanished',before:100},['osm:node/1']]]){
      assert.deepEqual(await page.evaluate(h=>{
        setHist(h); return [[...state.cards.keys()].sort(),[...M.pins.keys()].sort()];
      },hist),[keys,keys]);
    }
    const photos = await page.evaluate(async ()=>{
      setHist({status:'vanished',before:100});
      const old = state.items.get('osm:node/1');
      const annex = state.items.get('Q3');
      const view = {...state.pos,title:'Grand Theatre Annex exterior',thumb:'weak',url:'https://commons.wikimedia.org/wiki/File:View.jpg'};
      state.photos={list:[view]}; matchPhotos();
      const ambiguous = [old.thumb || null,annex.thumb || null];
      view.title='Annex exterior'; annex.versions.en.title='Annex'; matchPhotos();
      const weak = photoCaption(annex,false);
      old.commonsCategory='Grand Theatre (former)';
      fetchJSON = async url=>{
        if(!url.includes('categorymembers')) throw Error('Expected category lookup');
        return {query:{pages:[{title:'File:Grand.jpg',imageinfo:[{thumburl:'archive',extmetadata:{
          DateTimeOriginal:{value:'1932'},Artist:{value:'A. Example'},LicenseShortName:{value:'CC BY'}
        }}]}]}};
      };
      await categoryPhotos(old); render();
      return [ambiguous,weak,[...M.pins.keys()],document.querySelector('#listWrap').innerText,photoCaption(old,true)];
    });
    assert.deepEqual(photos[0],[null,null]);
    assert.match(photos[1],/Nearby view/);
    assert.deepEqual(photos[2],['osm:node/1']);
    for(const text of ['Demolished 1968','What was here before?','OpenStreetMap']) assert.ok(photos[3].includes(text),text);
    assert.match(photos[4],/commons.wikimedia.org.*Historical photograph · 1932 · A. Example · CC BY/);
    const discovery = await page.evaluate(async () => {
      state.useWd = true;
      state.only.clear();
      let requests = 0;
      const value = value=>({value});
      nearbyJSON = async (source,url)=>{
        requests++;
        const query = new URL(url).searchParams.get('query');
        if(!query.includes('wikibase:geoPrecision') || !query.includes('pq:P1480')) throw Error('Missing location checks');
        return {results:{bindings:['Q10','Q11'].map((id,i)=>({
          item:value('http://www.wikidata.org/entity/'+id),itemLabel:value('Former station '+id),
          ended:value('1955-01-01T00:00:00Z'),precision:value('9'),coord:value(i ? 'Point(-118 38)' : 'Point(-118 34.001)')
        }))}};
      };
      loadFacts = async () => {};
      setHist({status:'both',before:0});
      await discoverLost();
      const initial = requests;
      const pinned = M.pins.has('Q10');
      setHist({status:'vanished',before:50});
      await discoverLost();
      return [initial,requests,pinned,state.items.has('Q11'),state.items.get('Q10').facts];
    });
    // 3.76.0: asked on every History search, once; changing the sheet only filters
    assert.deepEqual(discovery,[1,1,true,false,['Closed or demolished 1955']]);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})();
