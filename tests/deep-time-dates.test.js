const {ROOT, FIX, OUT} = require('./paths');
const {chromium}=require('playwright');
(async()=>{ const b=await chromium.launch(); const pg=await b.newPage(); await pg.route(/^https?:/, r=>r.abort());
  await pg.goto('file://'+ROOT+'/index.html'); await pg.waitForTimeout(300);
  console.log(await pg.evaluate(()=>{ const out=[]; for(const t of ['c. 15 million years ago','2.6 Ma','c. 12,000 years ago','約1万年前','1938','c. 80 million years ago','8000 BC','12th century','about 4.5 billion years ago','In 1066 the abbey','Cenozoic, 66 million years']) out.push(t.padEnd(30)+JSON.stringify(yearOf(t)));
    out.push(byDate([{date:'1938',text:'a'},{date:'c. 15 million years ago',text:'b'},{date:'c. 12,000 years ago',text:'c'},{date:'c. 80 million years ago',text:'d'},{date:'8000 BC',text:'e'}]).map(x=>x.date).join(' | ')); return out.join('\n'); }));
  // 3.68.2 (the owner: "a $1500 loan" was placed at 1500): money, counts and measures aren't years
  const cases = [['Cornelius offered employment to Dosan, as well as a $1500 loan to lease housing.', null],
    ['A $1500 loan in 1905 paid for the office.', 1905], ['£1750 was raised in 1850.', 1850], ['Main St #1900 was rebuilt in 1910.', 1910],
    ['The ranch covered 1800 acres.', null], ['The 1200-seat theatre opened in 1926.', 1926], ['Lot 1900 m from the shore', null],
    ['Built in 1887.', 1887], ['In 1500 the village was founded.', 1500], ['In the 1880s the camp grew.', 1880], ['In 1066 the abbey', 1066]];
  const got = await pg.evaluate(cs => cs.map(([t]) => { const r = yearOf(t); return r ? r.y : null; }), cases);
  let bad = 0; cases.forEach(([t, want], i) => { const ok = got[i] === want; if(!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + t + ' → ' + got[i]); });
  console.log(bad ? 'FAIL ' + bad : 'PASS');
  await b.close(); })();
