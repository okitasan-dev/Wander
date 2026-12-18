// Rebuild from npm kuromoji@0.1.2: node data/kana/build.cjs /path/to/node_modules/kuromoji
// IPADIC's token records store a signed cost and an offset into the feature table.
const fs = require('node:fs'), z = require('node:zlib');
const root = process.argv[2];
const read = key => z.gunzipSync(fs.readFileSync(root+'/dict/'+key+'.dat.gz'));
const tokens = read('tid'), features = read('tid_pos'), words = new Map();
for(let i=0;i+10<=tokens.length;i+=10){
  const pos = tokens.readUInt32LE(i+6);
  if(i && !pos) break;
  const [word,posTag,kind,category,,,,,kana] = features.toString('utf8',pos,features.indexOf(0,pos)).split(',');
  if(!['名詞','接頭詞'].includes(posTag) || !/^[\p{Script=Han}々ぁ-ゖヶケノー]{1,20}$/u.test(word) ||
     !/\p{Script=Han}/u.test(word) || !/^[ァ-ヶー]+$/.test(kana)) continue;
  const cost = tokens.readInt16LE(i+4) - (category==='地域' && word.length>1 ? 1800 : 0);
  if(words.has(word) && words.get(word).cost <= cost) continue;
  const reading = kana.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
  words.set(word,{cost,reading});
}
// Compound proper names whose individual words have other common readings.
for(const [word,reading] of Object.entries({
  前島密:'まえじまひそか', 横須賀市立大楠小学校:'よこすかしりつおおぐすしょうがっこう',
  東京駅:'とうきょうえき', 富士山:'ふじさん', 浅草寺:'せんそうじ', 清水寺:'きよみずでら',
  東大寺:'とうだいじ', 厳島神社:'いつくしまじんじゃ', 伏見稲荷大社:'ふしみいなりたいしゃ'
})) words.set(word,{reading});
const lines = [...words.keys()].sort().map(w=>w+'\t'+words.get(w).reading);
console.log(lines.length,lines.filter(x=>/^(前島|密|翁|墓|像|寺|大楠|小学校|横須賀|市立|正行|浄楽寺|東京|京都|駅)\t/.test(x)));
fs.writeFileSync(__dirname+'/names-v1.bin',z.gzipSync(lines.join('\n'),{level:9}));
fs.copyFileSync(root+'/NOTICE.md',__dirname+'/NOTICE.txt');
