// sample/mails.json から src/SampleData.gs を作る（GASの画面から架空メールを受信箱に入れるため）。
// 実行：node tools/build-sample-gs.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const mails = JSON.parse(fs.readFileSync(path.join(ROOT, 'sample', 'mails.json'), 'utf8'));

function buildSampleDataGs(list) {
  return (
    '// このファイルは tools/build-sample-gs.js で sample/mails.json から作っています。直接書き換えないでください。\n' +
    '// 架空の問い合わせメール20通と、正解のカテゴリ。\n' +
    'var SAMPLE_MAILS = ' +
    JSON.stringify(list, null, 2) +
    ';\n'
  );
}

if (require.main === module) {
  fs.writeFileSync(path.join(ROOT, 'src', 'SampleData.gs'), buildSampleDataGs(mails));
  console.log('src/SampleData.gs を作りました（' + mails.length + '通）');
}

module.exports = { buildSampleDataGs };
