// Every script in the app parses (3.44.1): an unescaped apostrophe inside a quoted prompt string once broke the whole main page,
// and tests that crash before their first check print no FAIL line, so counting FAIL lines alone missed it. Runs in a second.
const fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..');
let fails = 0;
const check = (name, code) => { try{ new Function(code); console.log('ok   ' + name); }catch(e){ fails++; console.log('FAIL ' + name + ': ' + e.message); } };
for(const f of ['index.html', 'place.html']){
  const h = fs.readFileSync(path.join(root, f), 'utf8');
  // 3.89.0: a name declared in both common.js and the page's script stops the whole page, so they must parse together too
  const page = /<script[^>]*id="?wanderPage"?[^>]*>([\s\S]*?)<\/script>/.exec(h);
  check(`${f} with common.js (no name declared twice)`, page ? fs.readFileSync(path.join(root, 'common.js'), 'utf8') + '\n' + page[1] : 'missing(');
  [...h.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => check(`${f} inline script ${i + 1}`, m[1]));
}
for(const f of ['common.js', 'tour.js', 'sw.js']) check(f, fs.readFileSync(path.join(root, f), 'utf8'));
console.log(fails ? 'FAIL' : 'PASS', 'errors []'); process.exit(fails ? 1 : 0);
