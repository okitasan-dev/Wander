const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const server = await require('./serve.js')(8874);
  const browser = await chromium.launch();
  try {
    for(const mobile of [false,true]){
      const pg = await browser.newPage({isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
      const errors = [];
      pg.on('pageerror', e => errors.push(e.message));
      await pg.route(/^https?:/, r => /localhost|cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
      await pg.goto('http://localhost:8874/');
      for(const name of ['species','grp','lens-row','tours']){
        await pg.evaluate(name => {
          document.querySelector('#example')?.remove();
          const tiles = Array.from({length:20},(_,i)=>'<button class="sp" style="flex:none;width:82px;height:44px">Tile '+i+'</button>');
          document.body.insertAdjacentHTML('beforeend',name==='species'?speciesRow(tiles):'<div class="'+name+'">'+tiles.join('')+'</div>');
          const row = document.body.lastElementChild;
          row.id='example';
          row.style.cssText='position:fixed;top:100px;left:10px;width:320px;z-index:999999';
          window.hits=0;
          row.onclick=()=>window.hits++;
        },name);
        const row = pg.locator('#example');
        assert.equal(await row.evaluate(r=>getComputedStyle(r).scrollbarWidth),mobile?'none':'auto');
        if(mobile) continue;
        const tile = row.locator('button').nth(name==='species'?4:2);
        const {x,y}=await tile.boundingBox();
        // Short drag into the left boundary, then a diagonal start and return.
        for(const path of [[[4,0]], [[7,10],[22,0],[0,0]]]){
          await pg.mouse.move(x+30,y+15);
          await pg.mouse.down();
          for(const [dx,dy] of path) await pg.mouse.move(x+30+dx,y+15+dy);
          await pg.mouse.up();
          assert.equal(await pg.evaluate(()=>window.hits),0,name);
        }
        await pg.mouse.move(x+30,y+15);
        await pg.mouse.down();
        await pg.mouse.move(x-120,y+15,{steps:10});
        await pg.mouse.up();
        assert.ok(await row.evaluate(r=>r.scrollLeft>90 && !r.classList.contains('mouse-scroll')),name);
        assert.equal(await pg.evaluate(()=>window.hits),0);
        await tile.click();
        assert.equal(await pg.evaluate(()=>window.hits),1);
      }
      assert.deepEqual(errors,[]);
      await pg.close();
    }
    console.log('PASS horizontal rows, drag vs click, mobile scrollbar styles');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
