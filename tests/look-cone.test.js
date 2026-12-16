// The Look cone on the map (3.30.2): bright orange with a white edge and a shadow, on the street map and satellite, light and dark;
// in iOS and Material styles (3.34.1) the location dot's colour, which since 3.47.0 (Wander's own look gone, iOS by default) is
// what everyone sees; the path keeps the amber in its attributes, under the styles' CSS
const {ROOT, FIX, OUT} = require('./paths');
const {chromium} = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; }; const errs = [];
  for(const scheme of ['light', 'dark']){
    const pg = await b.newPage({viewport: {width: 390, height: 700}, deviceScaleFactor: 2, colorScheme: scheme}); pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\//, r => { const u = r.request().url();
      if(/cdnjs|fonts|tile\.openstreetmap/.test(u)) return r.continue();
      const k = /World_Imagery/.test(u) ? 't-sat' : /Reference\/|World_Boundaries/.test(u) ? 't-lbl' : null;
      if(k) return r.fulfill({status: 200, contentType: 'image/png', body: fs.readFileSync(`${FIX}/${k}.png`)});
      return r.abort(); });
    await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
    await pg.evaluate(() => { localStorage.setItem('wander.mapLayer', JSON.stringify('street')); state.pos = {lat: 34.18172, lon: -118.31143}; state.manual = true; state.loading = false; state.lastLoadTime = Date.now(); render(); });
    await pg.waitForTimeout(1200);
    await pg.evaluate(() => { look.on = true; look.heading = 40; lookApply(true); });
    const cone = await pg.evaluate(() => { const p = document.querySelector('path.look-cone'); return p && {fill: p.getAttribute('fill'), fo: p.getAttribute('fill-opacity'), stroke: p.getAttribute('stroke'), sw: p.getAttribute('stroke-width'), filter: getComputedStyle(p).filter}; });
    console.log(scheme, JSON.stringify(cone));
    ok(`${scheme}: the cone is drawn bright (its own amber, under the style), white-edged, with a shadow`, cone && cone.fill === '#FFA21F' && +cone.fo >= .75 && cone.stroke === '#FFFFFF' && +cone.sw >= 2 && /drop-shadow/.test(cone.filter));
    // iOS and Material styles: the location dot's colour (blue; orange in Nature), still white-edged
    for(const [st, nat, want] of [['ios', 0, 'rgb(10, 132, 255)'], ['material', 0, 'rgb(10, 132, 255)'], ['ios', 1, 'rgb(255, 159, 10)']]){
      const c = await pg.evaluate(([st, nat]) => { applyStyle(st); state.mode = nat ? 'nature' : 'history'; applyModeUI(); const p = document.querySelector('path.look-cone'), cs = getComputedStyle(p);
        return {fill: cs.fill, stroke: cs.stroke, you: getComputedStyle(document.documentElement).getPropertyValue('--you').trim()}; }, [st, nat]);
      ok(`${scheme} ${st}${nat ? ' Nature' : ''}: the cone takes the location dot's colour (${c.you}), white-edged`, c.fill === want && c.stroke === 'rgb(255, 255, 255)');
      if(!nat) await pg.screenshot({path: `${OUT}/cone-${scheme}-${st}.png`, clip: {x: 0, y: 0, width: 390, height: 380}});
    }
    await pg.evaluate(() => { applyStyle('wander'); state.mode = 'history'; applyModeUI(); });
    ok(`${scheme}: an old saved Wander choice is iOS now: the cone is iOS blue`, await pg.evaluate(() => /st-ios/.test(document.documentElement.className) && getComputedStyle(document.querySelector('path.look-cone')).fill === 'rgb(10, 132, 255)'));
    await pg.waitForTimeout(1200); await pg.screenshot({path: `${OUT}/cone-${scheme}-street.png`, clip: {x: 0, y: 0, width: 390, height: 380}});
    await pg.click('#layerBtn'); await pg.click('[data-layer="sat"]'); await pg.waitForTimeout(1500);
    ok(`${scheme}: still there on satellite`, await pg.evaluate(() => !!document.querySelector('path.look-cone')));
    await pg.screenshot({path: `${OUT}/cone-${scheme}-sat.png`, clip: {x: 0, y: 0, width: 390, height: 380}});
    await pg.close();
  }
  console.log(fails ? `${fails} FAILED` : 'all passed'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
