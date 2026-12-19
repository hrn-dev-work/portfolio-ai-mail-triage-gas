/* global parseSettings, buildRequestBody, classifyHttpStatus, calcRetryWaitMs, parseAiResult, shouldCreateDraft, filterUnprocessed, hasTimeLeft, estimateCostYen, buildLogRow, calcAccuracy, buildRawMessage, maskPersonalInfo, FALLBACK_CATEGORY, DEFAULT_SETTINGS, SAMPLE_MAILS, Gmail -- Logic.gs と SampleData.gs で定義（GASではファイルをまたいで共有される）。Gmail は Gmail API の拡張サービス */

/**
 * Gmail・スプレッドシート・Claude API とつなぐ部分。
 * 判定や文面づくりは Logic.gs に置き、ここでは「読む → 呼ぶ → 書く」だけにする。
 * メールは送信しない。返信は Gmail の下書きを作るところまで。
 */

var API_URL = 'https://api.anthropic.com/v1/messages';
var API_VERSION = '2026-10-21';
var API_KEY_PROPERTY = 'ANTHROPIC_API_KEY';
var PROCESSED_LABEL = 'AI処理済み';
var LABEL_PREFIX = 'AI分類/';
var SEARCH_QUERY = 'label:inbox -label:' + PROCESSED_LABEL;
var TIME_LIMIT_MS = 4.5 * 60 * 1000; // GASの上限6分より手前で止める
var SHEET = { settings: '設定', log: '処理ログ' };
var LOG_HEADER = [
  '処理日時',
  'メッセージID',
  '受信日時',
  '件名',
  'カテゴリ',
  '緊急度',
  '要約',
  '返信の下書き',
  '状態',
  '入力トークン',
  '出力トークン',
  '費用（円）',
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('AI仕分け')
    .addItem('今すぐ受信箱を仕分ける', 'processInbox')
    .addItem('正解率と費用を見る', 'showAccuracy')
    .addSeparator()
    .addItem('① 設定シートと処理ログを作る', 'setupSheets')
    .addItem('② 架空メール20通を受信箱に入れる', 'importSampleMails')
    .addItem('③ 5分ごとの自動実行を始める', 'setupTrigger')
    .addItem('自動実行を止める', 'stopTrigger')
    .addToUi();
}

// ---------- 本体 ----------

/** 受信箱の未処理メールを、設定の件数まで仕分ける。トリガーからも呼ばれる */
function processInbox() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // 前の実行が終わっていなければ何もしない
  try {
    var startedMs = Date.now();
    var ss = SpreadsheetApp.getActive();
    var settings = readSettings_(ss);
    var logSheet = getOrCreateSheet_(ss, SHEET.log, LOG_HEADER);
    var apiKey = PropertiesService.getScriptProperties().getProperty(API_KEY_PROPERTY);
    if (!apiKey) {
      throw new Error(
        'スクリプトプロパティ ' +
          API_KEY_PROPERTY +
          ' がありません（README の「設定」を見てください）',
      );
    }

    var processedLabel = getOrCreateLabel_(PROCESSED_LABEL);
    var threads = GmailApp.search(SEARCH_QUERY, 0, settings.batchSize);
    var loggedIds = readLoggedIds_(logSheet);

    threads.forEach(function (thread) {
      if (!hasTimeLeft(startedMs, Date.now(), TIME_LIMIT_MS)) return;
      var messages = thread.getMessages();
      var message = messages[messages.length - 1];

      // 処理ログに載っていれば、ラベルだけ付け直して飛ばす（2回目は何もしない）
      if (!filterUnprocessed([message.getId()], loggedIds).length) {
        thread.addLabel(processedLabel);
        return;
      }

      var mail = {
        id: message.getId(),
        date: message.getDate(),
        subject: message.getSubject(),
        body: message.getPlainBody(),
      };
      var result = classifyMail_(settings, mail, apiKey);

      thread.addLabel(getOrCreateLabel_(LABEL_PREFIX + result.category));
      if (shouldCreateDraft(result, settings)) {
        message.createDraftReply(result.draft);
      }
      logSheet.appendRow(
        buildLogRow(new Date(), mail, result, estimateCostYen(result.usage, settings)),
      );
      // 最後に「処理済み」を付ける。途中で止まったメールは、次の実行でもう一度扱われる
      thread.addLabel(processedLabel);
      loggedIds.push(mail.id);
    });
  } finally {
    lock.releaseLock();
  }
}

/** Claude API を1回呼ぶ。429・500番台は1回だけ待ってやり直し、だめなら「要確認」にする */
function classifyMail_(settings, mail, apiKey) {
  var options = {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': apiKey, 'anthropic-version': API_VERSION },
    payload: JSON.stringify(buildRequestBody(settings, mail)),
    muteHttpExceptions: true,
  };

  for (var attempt = 1; attempt <= 2; attempt++) {
    var response;
    try {
      response = UrlFetchApp.fetch(API_URL, options);
    } catch {
      // 通信そのものの失敗。エラー文にキーが入らないよう、内容は書かない
      if (attempt === 1) {
        Utilities.sleep(calcRetryWaitMs(null));
        continue;
      }
      return failed_('通信に失敗しました');
    }

    var code = response.getResponseCode();
    var kind = classifyHttpStatus(code);
    if (kind === 'ok') {
      return parseAiResult(response.getContentText(), settings.categories);
    }
    if (kind === 'retry' && attempt === 1) {
      var headers = response.getHeaders();
      Utilities.sleep(calcRetryWaitMs(headers['retry-after'] || headers['Retry-After']));
      continue;
    }
    console.warn('Claude API エラー ' + code + '：' + maskPersonalInfo(response.getContentText()));
    return failed_('APIエラー（HTTP ' + code + '）');
  }
  return failed_('APIエラー（やり直しても失敗）');
}

function failed_(reason) {
  return {
    category: FALLBACK_CATEGORY,
    urgency: '高',
    summary: '',
    draft: '',
    status: '要確認：' + reason,
    usage: { inputTokens: 0, outputTokens: 0 },
  };
}

// ---------- トリガー ----------

/** 5分ごとに processInbox を動かす。2回押しても1つだけになるよう、先に古いものを消す */
function setupTrigger() {
  stopTrigger();
  ScriptApp.newTrigger('processInbox').timeBased().everyMinutes(5).create();
  notify_('5分ごとの自動実行を始めました。止めるときは「自動実行を止める」を押してください。');
}

function stopTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'processInbox') ScriptApp.deleteTrigger(trigger);
  });
}

// ---------- 準備 ----------

/** 「設定」シート（既定値入り）と「処理ログ」シートを作る。すでにあれば触らない */
function setupSheets() {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName(SHEET.settings)) {
    var sheet = ss.insertSheet(SHEET.settings);
    var d = DEFAULT_SETTINGS;
    var rows = [
      ['項目', '値', '説明'],
      ['ショップ名', d.shopName, 'AIへの説明と返信に使います'],
      [
        'カテゴリ',
        d.categories.join('、'),
        '「、」で区切る。「その他・要確認」は必ず最後に入ります',
      ],
      ['返信の口調', d.tone, ''],
      ['署名', d.signature, '返信の下書きの最後に入ります'],
      ['1回の処理件数', d.batchSize, '1〜20。無料のGmailは1日の実行時間に上限があるため、少なめに'],
      [
        '下書きを作らないカテゴリ',
        d.noDraftCategories.join('、'),
        '営業メールなど、返信しないもの',
      ],
      ['モデル', d.model, 'Anthropic の公式ドキュメントで確認したモデルID'],
      ['入力の料金（ドル/100万トークン）', d.inputUsdPerMTok, '費用の目安を出すため'],
      ['出力の料金（ドル/100万トークン）', d.outputUsdPerMTok, '費用の目安を出すため'],
      ['為替（円/ドル）', d.yenPerUsd, '費用の目安を出すため'],
    ];
    sheet.getRange(1, 1, rows.length, 3).setValues(rows);
    sheet.getRange(1, 1, 1, 3).setFontWeight('bold');
    sheet.setColumnWidth(1, 230);
    sheet.setColumnWidth(2, 420);
    sheet.setColumnWidth(3, 420);
  }
  getOrCreateSheet_(ss, SHEET.log, LOG_HEADER);
  notify_('「設定」と「処理ログ」のシートを用意しました。');
}

/**
 * 架空メール20通を、自分の受信箱に直接入れる（Gmail API の messages.insert）。
 * 送信ではないので、外に出ていくメールはない。2回押すと同じメールがもう20通入る。
 */
function importSampleMails() {
  var me = Session.getEffectiveUser().getEmail();
  var base64 = function (text) {
    return Utilities.base64Encode(text, Utilities.Charset.UTF_8);
  };
  SAMPLE_MAILS.forEach(function (mail) {
    var raw = buildRawMessage(mail, me, base64);
    Gmail.Users.Messages.insert(
      {
        raw: Utilities.base64EncodeWebSafe(raw, Utilities.Charset.UTF_8),
        labelIds: ['INBOX', 'UNREAD'],
      },
      'me',
    );
  });
  notify_('架空メール' + SAMPLE_MAILS.length + '通を受信箱に入れました。');
}

/** 処理ログと架空メールの正解を突き合わせて、正解率と費用を出す */
function showAccuracy() {
  var ss = SpreadsheetApp.getActive();
  var rows = getOrCreateSheet_(ss, SHEET.log, LOG_HEADER).getDataRange().getValues().slice(1);
  var results = rows.map(function (row) {
    return { subject: row[3], category: row[4] };
  });
  var accuracy = calcAccuracy(results, SAMPLE_MAILS);
  var totalYen = rows.reduce(function (sum, row) {
    return sum + (Number(row[11]) || 0);
  }, 0);
  var perMailYen = rows.length ? totalYen / rows.length : 0;

  var lines = [
    '正解：' + accuracy.correct + ' / ' + accuracy.total,
    '費用：合計 約' + totalYen.toFixed(2) + '円（' + rows.length + '通）',
    '1通あたり 約' +
      perMailYen.toFixed(2) +
      '円、月1,000通で 約' +
      Math.round(perMailYen * 1000) +
      '円',
  ];
  accuracy.misses.forEach(function (m) {
    lines.push('・' + m.subject + '：正解 ' + m.expected + ' → AI ' + m.actual);
  });
  notify_(lines.join('\n'));
}

// ---------- 小さな部品 ----------

function readSettings_(ss) {
  var sheet = ss.getSheetByName(SHEET.settings);
  return parseSettings(sheet ? sheet.getDataRange().getValues().slice(1) : []);
}

function readLoggedIds_(logSheet) {
  var lastRow = logSheet.getLastRow();
  if (lastRow < 2) return [];
  return logSheet
    .getRange(2, 2, lastRow - 1, 1)
    .getValues()
    .map(function (row) {
      return String(row[0]);
    });
}

function getOrCreateSheet_(ss, name, header) {
  var sheet = ss.getSheetByName(name);
  if (sheet) return sheet;
  sheet = ss.insertSheet(name);
  sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  // 要約や下書きで行が縦に伸びないよう、折り返さずに切り詰める（中身はセルを選ぶと見える）
  sheet
    .getRange(1, 1, sheet.getMaxRows(), header.length)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  return sheet;
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

/** メニューから動かしたときは画面に出し、トリガーから動いたときはログに書く */
function notify_(text) {
  try {
    SpreadsheetApp.getUi().alert(text);
  } catch {
    console.log(text);
  }
}
