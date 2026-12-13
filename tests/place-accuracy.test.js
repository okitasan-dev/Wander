// Controlled source responses for places that look alike and events that mention venues.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch();
  try {
    const pg = await b.newPage(), errors = [];
    pg.on('pageerror', e => errors.push(e.message));
    await pg.route(/^https?:/, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await pg.goto('file://' + require('path').resolve(__dirname, '../index.html'));
    const result = await pg.evaluate(async () => {
      Object.assign(state, {mode:'history', userLang:'en', langs:['en'], city:'Glendale', pos:{lat:34,lon:-118}, radius:2000, items:new Map()});
      const cases = [
        ['First held in Glendale.', 'Q15275719'],
        ['Held in a historic building.', 'Q288514'],
        ['First shop in Glendale.', 'Q65553774'],
        ['Market', 'Q15275719', 'market'],
        ['Venue', 'Q15275719', 'building']
      ];
      const items = cases.map(([extract],i) => ({qid:'Q'+i,versions:{en:{extract}},chainChecked:2}));
      fetchJSON = async () => ({results:{bindings:cases.flatMap(([,root,kind],i) => {
        const item = {value:'wd/Q'+i};
        const rows = [{item,t:{value:'wd/Q100'},root:{value:'wd/'+root},place:{value:String(kind==='market')}}];
        if(kind==='building') rows.push({item,t:{value:'wd/Q41176'}});
        return rows;
      })}});
      await chainCheck(items);
      const hidden = items.map(it => !!it.chain);
      items.forEach((it,i) => {
        it.versions.en.title = ['Festival','Fair','Shop','Market','Venue'][i];
        state.items.set(it.qid,Object.assign(it,{key:it.qid,lat:34+i*.001,lon:-118,facts:[]}));
      });
      render();
      const visible = () => [...document.querySelectorAll('#listWrap article[data-key]')].map(a => a.dataset.key).sort();
      const cards = visible(), pins = [...M.pins.keys()].sort();
      state.items.clear();
      const sight = (title,lat) => ({title,lat,lon:-118,kind:'see',text:'Guide',lang:'en'});
      mergeVoyage([sight('Central Library',34),sight('Central Library',34.009),sight('Glendale City Hall',34),
        sight('Glendale City Hall Memorial',34.001),sight('Glendale City Hall',34.0001)]);
      mergeDupes();
      const sights = state.items.size;
      state.items.clear();
      mergeOSM(['First library opened here','Rail station stood here','Site of the old mill'].map((inscription,i) =>
        ({id:i,type:'node',lat:34+i*.001,lon:-118,tags:{historic:'memorial',memorial:'plaque',inscription}})));
      mergeDupes();
      render();
      return {hidden,cards,pins,sights,plaques:visible().length,plaquePins:M.pins.size};
    });
    console.log(result);
    assert.deepEqual(result,{hidden:[true,true,false,false,false],cards:['Q2','Q3','Q4'],pins:['Q2','Q3','Q4'],sights:4,plaques:3,plaquePins:3});
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await b.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
