// Run the real merge and redraw using synthetic Wikipedia and OpenStreetMap records.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const browser = await chromium.launch();
  try {
    const pg = await browser.newPage(), errors = [];
    pg.on('pageerror', e => errors.push(e.message));
    await pg.route(/^https?:/, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await pg.goto('file://' + require('path').resolve(__dirname, '../index.html'));
    const result = await pg.evaluate(() => {
      Object.assign(state, {mode:'history', userLang:'en', langs:['en'], pos:{lat:34,lon:-118}, radius:2000, items:new Map()});
      const make = () => ({key:'Q123', qid:'Q123',lat:34.001,lon:-118, facts:[],
        versions:{en:{title:'Library Memorial',extract:'Local history',url:'#'}}});
      const tags = {wikidata:'Q123',historic:'memorial',memorial:'statue',name:'Library Memorial'};
      const node = {type:'node',id:4,lat:34.0013,lon:-118,tags};
      const check = (elements, changes={}) => {
        const it = {...make(), ...changes};
        state.items.clear(); state.items.set(it.key,it);
        mergeOSM(elements); mergeDupes();
        return it.lat;
      };
      const unchanged = [
        check([{...node,tags:{...tags,name:'Library Memorial Plaque'}}]),
        check([{...node,tags:{...tags,wikidata:undefined}}]),
        check([{...node,type:'way',lat:undefined,lon:undefined,center:{lat:node.lat,lon:node.lon}}]),
        check([{...node,lat:34.005}]),
        check([node,{...node,id:5,lat:34.0014}]),
        check([{...node,tags:{wikidata:'Q123',name:tags.name,tourism:'museum'}}]),
        check([node],{src:'AI guide'}),
        check([{...node,tags:{...tags,inscription:'Other'}}],{inscription:'First'})
      ];
      state.items.clear(); const it=make(); state.items.set(it.key,it);
      render();
      const before = M.pins.get(it.key).getLatLng().lat;
      mergeOSM([node]); render();
      const link = [...document.querySelectorAll('#listWrap article a')].find(a=>a.textContent==='Google Maps');
      return {unchanged,before,after:M.pins.get(it.key).getLatLng().lat, count:M.pins.size,
        query:new URL(link.href).searchParams.get('query'),text:it.versions.en.extract};
    });
    console.log(result);
    assert.ok(result.unchanged.every(lat=>lat===34.001));
    assert.equal(result.before,34.001);
    assert.equal(result.after,34.0013);
    assert.equal(result.count,1);
    assert.equal(result.query,'34.001300,-118.000000');
    assert.equal(result.text,'Local history');
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
