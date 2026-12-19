// GASのコード（src/*.gs）をそのまま読み込み、Gmail・シート・HTTPに触らない関数をテストする。
// 実行：npm test
// Claude API は呼ばない。AIの返事は sample/ai-responses.json の作り物を使う。
// 期待値は手で書いた値をそのまま書く（本体と同じ計算で作らない）。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = { module: { exports: {} }, console };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src', 'Logic.gs'), 'utf8'), ctx);
const f = ctx.module.exports;
const mails = require('../sample/mails.json');
const responses = require('../sample/ai-responses.json');
const { buildSampleDataGs } = require('../tools/build-sample-gs.js');
// vm の中で作られた配列は別の世界の Array なので、比べるときは JSON で作り直す
const plain = (x) => JSON.parse(JSON.stringify(x));
const categories = f.DEFAULT_SETTINGS.categories;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    console.error('  NG  ' + name + '\n' + e.stack);
    process.exitCode = 1;
  }
}

function parse(name) {
  return f.parseAiResult(JSON.stringify(responses[name]), categories);
}

// ---------- 伏せ字 ----------

test('メールアドレスがあるとき、*** になる', () => {
  const text = '返信はこちらへ：ai.k.second@example.jp までお願いします';

  const masked = f.maskPersonalInfo(text);

  assert.strictEqual(masked, '返信はこちらへ：*** までお願いします');
});

test('ハイフン付きの携帯番号があるとき、*** になる', () => {
  const masked = f.maskPersonalInfo('連絡先：090-0000-1234');

  assert.strictEqual(masked, '連絡先：***');
});

test('空白で区切った携帯番号があるとき、*** になる', () => {
  const masked = f.maskPersonalInfo('携帯：080 0000 5678');

  assert.strictEqual(masked, '携帯：***');
});

test('市外局番つきの固定電話とフリーダイヤルがあるとき、どちらも *** になる', () => {
  const masked = f.maskPersonalInfo('電話 03-1234-5678、TEL 0120-000-000');

  assert.strictEqual(masked, '電話 ***、TEL ***');
});

test('全角数字の電話番号があるとき、*** になる', () => {
  const masked = f.maskPersonalInfo('電話：０９０－００００－１２３４');

  assert.strictEqual(masked, '電話：***');
});

test('ハイフンの無い11桁の携帯番号があるとき、*** になる', () => {
  const masked = f.maskPersonalInfo('09000001234に電話ください');

  assert.strictEqual(masked, '***に電話ください');
});

test('+81から始まる番号があるとき、*** になる', () => {
  const masked = f.maskPersonalInfo('+81-90-0000-1234');

  assert.strictEqual(masked, '***');
});

test('注文番号や日付や金額のとき、伏せ字にしない', () => {
  const text = '注文番号 20261208-0033、12月10日、金額は 4,950円、番地は 3-5-12';

  const masked = f.maskPersonalInfo(text);

  assert.strictEqual(masked, text);
});

test('空文字や null のとき、空文字になる', () => {
  assert.strictEqual(f.maskPersonalInfo(''), '');
  assert.strictEqual(f.maskPersonalInfo(null), '');
});

test('架空メール20通を伏せ字にしたとき、アドレスと電話番号が1つも残らない', () => {
  const all = mails.map((m) => f.maskPersonalInfo(m.subject + '\n' + m.body)).join('\n');

  assert.doesNotMatch(all, /@|＠/);
  assert.doesNotMatch(all, /(?<!\d)0\d{1,4}[- ]?\d{1,4}[- ]?\d{4}(?!\d)/);
});

// ---------- 設定シート ----------

test('設定シートが空のとき、既定値になる', () => {
  const settings = f.parseSettings([]);

  assert.strictEqual(settings.batchSize, 10);
  assert.deepStrictEqual(plain(settings.categories), [
    '注文',
    '返品・交換',
    '商品の質問',
    'クレーム',
    '営業',
    'その他・要確認',
  ]);
});

test('カテゴリに「その他・要確認」が無いとき、最後に足される', () => {
  const settings = f.parseSettings([['カテゴリ', '注文、返品、質問']]);

  assert.deepStrictEqual(plain(settings.categories), ['注文', '返品', '質問', 'その他・要確認']);
});

test('処理件数が上限ちょうどの20のとき、20になる', () => {
  const settings = f.parseSettings([['1回の処理件数', 20]]);

  assert.strictEqual(settings.batchSize, 20);
});

test('処理件数が上限＋1の21のとき、20に抑える', () => {
  const settings = f.parseSettings([['1回の処理件数', 21]]);

  assert.strictEqual(settings.batchSize, 20);
});

test('処理件数が0や文字のとき、既定の10になる', () => {
  assert.strictEqual(f.parseSettings([['1回の処理件数', 0]]).batchSize, 10);
  assert.strictEqual(f.parseSettings([['1回の処理件数', 'たくさん']]).batchSize, 10);
});

// ---------- AIへの依頼 ----------

test('依頼文を作るとき、件名と本文の電話番号とアドレスは伏せ字になる', () => {
  const mail = { subject: '連絡ください 090-0000-1234', body: 'a.b@example.jp に返信を' };

  const body = f.buildRequestBody(f.parseSettings([]), mail);

  assert.strictEqual(body.messages[0].content, '件名：連絡ください ***\n\n本文：\n*** に返信を');
});

test('依頼文を作るとき、モデルと出力の形（カテゴリの一覧）が入る', () => {
  const body = f.buildRequestBody(f.parseSettings([]), { subject: 'a', body: 'b' });

  assert.strictEqual(body.model, 'claude-haiku-5-5');
  assert.strictEqual(body.output_config.format.type, 'json_schema');
  assert.deepStrictEqual(
    plain(body.output_config.format.schema.properties.category.enum),
    plain(categories),
  );
  assert.strictEqual('temperature' in body, false);
});

// ---------- HTTPの状態とやり直し ----------

test('状態コードが200のとき、成功になる', () => {
  assert.strictEqual(f.classifyHttpStatus(200), 'ok');
});

test('状態コードが429や529のとき、やり直しになる', () => {
  assert.strictEqual(f.classifyHttpStatus(429), 'retry');
  assert.strictEqual(f.classifyHttpStatus(529), 'retry');
});

test('状態コードが400や401のとき、やり直さずに失敗になる', () => {
  assert.strictEqual(f.classifyHttpStatus(400), 'fail');
  assert.strictEqual(f.classifyHttpStatus(401), 'fail');
});

test('retry-after が無いとき、5秒待つ', () => {
  assert.strictEqual(f.calcRetryWaitMs(undefined), 5000);
});

test('retry-after が120秒のとき、30秒に抑える', () => {
  assert.strictEqual(f.calcRetryWaitMs('120'), 30000);
});

// ---------- AIの返事を読む ----------

test('thinking のあとにJSONが来るとき、カテゴリ・緊急度・要約・下書きを取り出す', () => {
  const result = parse('ok');

  assert.deepStrictEqual(plain(result), {
    category: '返品・交換',
    urgency: '中',
    summary: '届いたエプロンがMサイズで小さい\nLサイズへの交換を希望\n交換の送料を知りたい',
    draft:
      '田中さま\n\nお問い合わせありがとうございます。\nLサイズへの交換を承ります。\n\n〇〇ショップ（架空） カスタマーサポート',
    status: '処理済み',
    usage: { inputTokens: 812, outputTokens: 236 },
  });
});

test('JSONが ``` で囲まれているとき、中身を読む', () => {
  const result = parse('fencedJson');

  assert.strictEqual(result.category, '注文');
});

test('AIの回答がJSONでないとき、「その他・要確認」になる', () => {
  const result = parse('notJson');

  assert.strictEqual(result.category, 'その他・要確認');
  assert.strictEqual(result.status, '要確認：AIの回答がJSONとして読めません');
});

test('APIの返事そのものが壊れているとき、「その他・要確認」になる', () => {
  const result = f.parseAiResult('<html>Bad Gateway', categories);

  assert.strictEqual(result.category, 'その他・要確認');
  assert.strictEqual(result.status, '要確認：APIの返事がJSONではありません');
});

test('カテゴリが一覧に無いとき、「その他・要確認」になり、要約と下書きは残す', () => {
  const result = parse('unknownCategory');

  assert.strictEqual(result.category, 'その他・要確認');
  assert.strictEqual(result.status, '要確認：カテゴリが一覧にありません（見積もり）');
  assert.strictEqual(result.summary, '30枚の見積もり依頼');
});

test('AIが回答を断ったとき、「その他・要確認」で緊急度は高になる', () => {
  const result = parse('refusal');

  assert.strictEqual(result.category, 'その他・要確認');
  assert.strictEqual(result.urgency, '高');
  assert.strictEqual(result.status, '要確認：AIが回答を断りました');
});

test('回答が max_tokens で切れたとき、「その他・要確認」になる', () => {
  const result = parse('maxTokens');

  assert.strictEqual(result.status, '要確認：回答が途中で切れました（max_tokens）');
});

test('カテゴリに空白が混ざっているとき、一覧の書き方にそろえる', () => {
  assert.strictEqual(f.normalizeCategory('返品 ・交換', categories), '返品・交換');
});

test('要約が4行あるとき、3行までにする', () => {
  const response = {
    stop_reason: 'end_turn',
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          category: '注文',
          urgency: '低',
          summary: '1\n2\n3\n4',
          draft: 'x',
        }),
      },
    ],
  };

  const result = f.parseAiResult(JSON.stringify(response), categories);

  assert.strictEqual(result.summary, '1\n2\n3');
});

// ---------- 下書き・二重処理・料金 ----------

test('営業のとき、返信の下書きを作らない', () => {
  const settings = f.parseSettings([]);

  assert.strictEqual(f.shouldCreateDraft({ category: '営業', draft: 'x' }, settings), false);
});

test('下書きが空のとき、下書きを作らない', () => {
  const settings = f.parseSettings([]);

  assert.strictEqual(f.shouldCreateDraft({ category: '注文', draft: '' }, settings), false);
});

test('処理ログに載っているメッセージのとき、もう一度は処理しない', () => {
  const ids = f.filterUnprocessed(['m1', 'm2', 'm3'], ['m2']);

  assert.deepStrictEqual(plain(ids), ['m1', 'm3']);
});

test('同じメッセージが2回渡されたとき、1回分だけ残る', () => {
  const ids = f.filterUnprocessed(['m1', 'm1'], []);

  assert.deepStrictEqual(plain(ids), ['m1']);
});

test('経過時間が上限ちょうどのとき、次のメールに進まない', () => {
  assert.strictEqual(f.hasTimeLeft(0, 270000, 270000), false);
  assert.strictEqual(f.hasTimeLeft(0, 269999, 270000), true);
});

test('入力812・出力236トークンのとき、費用は約0.03円になる', () => {
  const settings = f.parseSettings([]);

  // (812×0.1 + 236×0.5) ÷ 100万 = 0.0001992ドル × 155円 = 0.0309円
  const yen = f.estimateCostYen({ inputTokens: 812, outputTokens: 236 }, settings);

  assert.strictEqual(yen, 0.03);
});

test('ログの行を作るとき、件名・要約・下書きの電話番号とアドレスは伏せ字になる', () => {
  const mail = { id: 'm1', date: 'd', subject: '090-0000-1234 から' };
  const result = {
    category: '注文',
    urgency: '低',
    summary: 'a@example.jp',
    draft: '03-1234-5678',
    status: '処理済み',
    usage: { inputTokens: 1, outputTokens: 2 },
  };

  const row = f.buildLogRow('now', mail, result, 0.01);

  assert.deepStrictEqual(plain(row), [
    'now',
    'm1',
    'd',
    '*** から',
    '注文',
    '低',
    '***',
    '***',
    '処理済み',
    1,
    2,
    0.01,
  ]);
});

test('正解率を出すとき、件名で突き合わせて外れた件名も返す', () => {
  const results = [
    { subject: 'A', category: '注文' },
    { subject: 'B', category: '営業' },
    { subject: '正解の無い件名', category: '注文' },
  ];
  const answers = [
    { subject: 'A', expectedCategory: '注文' },
    { subject: 'B', expectedCategory: 'クレーム' },
  ];

  const accuracy = f.calcAccuracy(results, answers);

  assert.deepStrictEqual(plain(accuracy), {
    correct: 1,
    total: 2,
    misses: [{ subject: 'B', expected: 'クレーム', actual: '営業' }],
  });
});

// ---------- 架空メール ----------

test('架空メールを受信箱用の形にするとき、件名は UTF-8 の Base64 になる', () => {
  const base64 = (s) => Buffer.from(s, 'utf8').toString('base64');
  const mail = {
    fromName: '山田',
    fromAddress: 'a@example.jp',
    subject: '注文',
    body: 'こんにちは',
  };

  const raw = f.buildRawMessage(mail, 'me@example.com', base64);

  assert.strictEqual(
    raw,
    'From: =?UTF-8?B?5bGx55Sw?= <a@example.jp>\r\n' +
      'To: me@example.com\r\n' +
      'Subject: =?UTF-8?B?5rOo5paH?=\r\n' +
      'MIME-Version: 1.0\r\n' +
      'Content-Type: text/plain; charset=UTF-8\r\n' +
      'Content-Transfer-Encoding: base64\r\n' +
      '\r\n' +
      '44GT44KT44Gr44Gh44Gv',
  );
});

test('架空メールは20通で、6種類のカテゴリがすべて入っている', () => {
  const used = new Set(mails.map((m) => m.expectedCategory));

  assert.strictEqual(mails.length, 20);
  assert.deepStrictEqual([...used].sort(), [...categories].sort());
});

test('架空メールの差出人は、すべて example.com か example.jp になっている', () => {
  const others = mails.filter((m) => !/@example\.(com|jp)$/.test(m.fromAddress));

  assert.deepStrictEqual(others, []);
});

test('src/SampleData.gs が sample/mails.json と同じ内容になっている', () => {
  const expected = buildSampleDataGs(mails);

  const actual = fs.readFileSync(path.join(ROOT, 'src', 'SampleData.gs'), 'utf8');

  assert.strictEqual(actual, expected);
});

// ---------- 送信しないこと ----------

test('src のコードに、メールを送信する呼び出しが無い', () => {
  const code = fs
    .readdirSync(path.join(ROOT, 'src'))
    .filter((name) => name.endsWith('.gs'))
    .map((name) => fs.readFileSync(path.join(ROOT, 'src', name), 'utf8'))
    .join('\n');

  assert.doesNotMatch(code, /sendEmail|\.send\(|sendMessage|Messages\.send|Drafts\.send/);
});

console.log('\n' + passed + ' 件 ok');
