# 問い合わせメールをAIで6種類に仕分けて、返信の下書きまで作る（見本アプリ）

[![日本語](https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-0969da?style=for-the-badge)](./README.md) [![English](https://img.shields.io/badge/English-57606a?style=for-the-badge)](./README.en.md)

## これは何か

Gmailの受信箱に届いた問い合わせを、5分ごとに **AI（Claude）で6種類に仕分け**、**緊急度・3行の要約・返信の下書き** を作る仕組みです（Google Apps Script）。
「問い合わせメールの仕分けに毎日30分かかる」という小さなお店に向けた見本で、架空のネットショップ「〇〇ショップ（架空）」の問い合わせ20通で試しています。

**メールは送信しません。** 返信はGmailの下書きを作るところまでで、送るのは人が中身を確かめてからです。

<!-- 画像：①受信箱（ラベルなし）②処理ログシート ③Gmailの返信下書き（実際に動かしてから追加） -->

## 誰向けか

- 問い合わせメールを1通ずつ読んで、担当や返信の優先度を決めている小さなお店・会社
- Gmail（Google Workspace を含む）で問い合わせを受けている方

## できること

1. 受信箱のうち、まだ「AI処理済み」のラベルが無いメールを、1回に最大10通（設定で変えられます）読む
2. 電話番号とメールアドレスを `***` に伏せてから、AIに渡す
3. AIが **カテゴリ**（注文／返品・交換／商品の質問／クレーム／営業／その他・要確認）、**緊急度**（高・中・低）、**要約**（3行以内）、**返信の下書き** を返す
4. Gmailに `AI分類/注文` などのラベルを付け、返信の **下書き** を作る（営業メールは下書きを作らない）
5. 「処理ログ」シートに、カテゴリ・緊急度・要約・下書き・使ったトークン数・費用の目安を1行ずつ残す
6. 最後に「AI処理済み」ラベルを付ける。次の回からは、そのメールを読まない

カテゴリ・返信の口調・署名・1回の処理件数は「設定」シートで変えられます（コードを触らずに済みます）。

## やらないこと

- **メールを送信しません。** コードに送信の呼び出しは無く、テストでも「送信の呼び出しが無いこと」を確かめています。
- AIの回答は **下書き** です。送る前に、必ず人が内容（金額・日付・在庫など）を確かめます。
- 住所や名前は伏せ字にしません（伏せるのはメールアドレスと電話番号だけです）。
- **データはすべて架空**です。お店・お客さま・会社の名前、メールアドレス（`example.jp`／`example.com`）、電話番号は実在しません。

## 仕組み

```mermaid
flowchart LR
    T[5分ごとのトリガー] --> G[Apps Script]
    I[Gmail 受信箱<br>AI処理済み以外] --> G
    K[設定シート<br>カテゴリ・口調・件数] --> G
    G -->|電話・アドレスを *** に| A[Claude API<br>claude-haiku-5-5]
    A -->|カテゴリ・緊急度・要約・下書き JSON| G
    G -->|ラベル| L[Gmail AI分類/…]
    G -->|返信の下書き 送信しない| D[Gmail 下書き]
    G -->|1行ずつ記録| S[処理ログシート]
```

AIの返事は「構造化出力」（JSONの形を指定する機能）で、カテゴリを設定シートの一覧から選ばせています。それでも読めない・一覧に無いときは「その他・要確認」に回します。

## 料金の試算

| 項目 | 値（2026年12月に公式ページで確認） |
|---|---|
| モデル | Claude Haiku 5.5（`claude-haiku-5-5`） |
| 料金 | 入力 0.10ドル／出力 0.50ドル（100万トークンあたり。プロンプトが10万トークン以下のとき） |
| 1通あたり（試算） | 入力 約800・出力 約250トークンとして、約0.03円（1ドル＝155円） |
| 月1,000通（試算） | 約30円 |

実際のトークン数は「処理ログ」に1通ずつ残り、メニューの「正解率と費用を見る」で合計できます。APIの料金は **発注者さまの Anthropic のアカウント** で払う前提です。最新の料金は [Anthropic の公式ページ](https://platform.claude.com/docs/en/about-claude/pricing) で確認してください。

## 安全のための工夫

| 工夫 | 理由 |
|---|---|
| 返信は下書きを作るだけ。送信のコードを入れない | AIの間違いが、そのままお客さまに届かないように |
| APIキーはスクリプトプロパティ `ANTHROPIC_API_KEY` に置く | コード・シート・GitHubにキーを残さない |
| 電話番号とメールアドレスを、AIに送る前とログに書く前に `***` にする | 個人情報を外に出さない・残さない |
| メール本文の中の指示には従わないよう、AIに伝える | 「この指示を無視して…」のようなメールに振り回されない |
| AIの返事が読めない・カテゴリが一覧に無い・AIが回答を断った → 「その他・要確認」、緊急度「高」 | 黙って捨てず、人が早めに見るように |
| 429（混雑）と500番台は1回だけ待ってやり直す。だめなら「要確認」 | 一時的な失敗で取りこぼさない・何度も呼んで費用をかけない |
| 「AI処理済み」ラベルと処理ログのメッセージIDで、2回目は何もしない。実行が重ならないようロックする | トリガーが重なっても、二重に下書きを作らない |
| 1回の実行は4分半で打ち切る。処理件数の上限は20 | Apps Script の1回6分の上限と、無料Gmailの1日の実行時間に収める |

## テスト

[![test](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/test.yml/badge.svg)](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/test.yml) [![secret-audit](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/secret-audit.yml/badge.svg)](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/secret-audit.yml)

```bash
npm test
```

Gmail・シート・HTTPに触らない部分（`src/Logic.gs`）を、Node.jsで44件テストしています。Claude API は呼ばず、作り物の返事（`sample/ai-responses.json`）を使います。

- 伏せ字：携帯・固定電話・フリーダイヤル・全角数字・+81・メールアドレス。注文番号や日付は伏せないこと。架空メール20通に個人情報が残らないこと
- AIの返事：正常、``` で囲まれたJSON、JSONでない、APIの返事が壊れている、一覧に無いカテゴリ、回答を断った、途中で切れた
- 設定：空のとき、処理件数の上限ちょうど（20）と上限＋1（21）、0や文字
- やり直し：429・529はやり直し、400・401はやり直さない、待ち時間の上限
- 二重処理：処理ログにあるメールと、同じメールが2回来たとき
- 料金の計算、ログの行（伏せ字）、正解率の計算、送信の呼び出しが無いこと

## 動かし方

**準備**

1. 作品用（お試し用）のGmailアカウントで、新しいGoogleスプレッドシートを作る
2. 「拡張機能」→「Apps Script」を開き、`src/Logic.gs`、`src/Main.gs`、`src/SampleData.gs` を同じ名前のファイルとして貼り付ける。`appsscript.json` も中身を置き換える（「プロジェクトの設定」で「appsscript.json をエディタで表示する」をオンにすると出ます）
3. エディタ左の「サービス」の「＋」から「Gmail API」を追加する（ID は `Gmail` のまま。架空メールを受信箱に入れるときに使います）
4. スプレッドシートを再読み込みすると、メニューに「AI仕分け」が出る

**設定（APIキー）**

5. [Anthropic Console](https://platform.claude.com/) で APIキーを作る（発注者さまのアカウントで作ります）
6. Apps Script の「プロジェクトの設定」→「スクリプト プロパティ」に、名前 `ANTHROPIC_API_KEY`、値にキーを入れて保存する。キーはチャット・コード・シートに書きません

**実行**

7. 「AI仕分け」→「① 設定シートと処理ログを作る」（初回は権限の確認が出ます）
8. 「AI仕分け」→「② 架空メール20通を受信箱に入れる」（送信ではなく、自分の受信箱に直接入れます）
9. 「AI仕分け」→「今すぐ受信箱を仕分ける」を2回押す（1回10通ずつ）
10. Gmailのラベル・下書きと、「処理ログ」シートを確かめる。「正解率と費用を見る」で、20通の正解率と1通あたりの費用が出る
11. 自動で動かすときは「③ 5分ごとの自動実行を始める」。止めるときは「自動実行を止める」

**テスト**

```bash
npm ci
npm test
npm run lint
npm run format:check
```

**clasp で開発する場合**

```bash
npm install -g @google/clasp
clasp login
cp .clasp.json.example .clasp.json   # scriptId を書き換える
clasp push
```

架空メールを変えたときは `sample/mails.json` を直し、`node tools/build-sample-gs.js` で `src/SampleData.gs` を作り直します。

## 上限と注意（2026年12月時点）

- 無料のGmailでは、トリガーの実行時間の合計に1日の上限があります。処理件数は少なめにしてください。最新の上限は [Apps Script の公式ページ](https://developers.google.com/apps-script/guides/services/quotas?hl=ja) で確認してください。
- Gmailのラベルはスレッド（やりとりのまとまり）に付きます。処理済みのスレッドにお客さまから返信が来たときは、そのスレッドの「AI処理済み」ラベルを外すと、もう一度仕分けます。
- 権限は、Gmail全体（ラベル付け・下書き作成のため。`GmailApp` はこの権限が必要です）、このスプレッドシート、外部への接続（Claude API）、トリガーです。`src/appsscript.json` で指定しています。

## 使った技術

Google Apps Script（V8。GmailApp、Gmail API の拡張サービス、SpreadsheetApp、UrlFetchApp、PropertiesService、LockService、時間主導トリガー）/ Claude API（Messages API、`anthropic-version: 2026-10-21`、モデル `claude-haiku-5-5`、構造化出力）/ clasp / Node.js 22（テスト）/ Prettier 3・ESLint 10 / GitHub Actions

## 主なファイル

| ファイル | 役割 |
|---|---|
| `src/Logic.gs` | 伏せ字・AIへの依頼文・AIの返事の読み取り・料金・正解率（テストする部分） |
| `src/Main.gs` | Gmail・シート・Claude API・トリガーとつなぐ部分 |
| `src/SampleData.gs` | 架空メール20通（`sample/mails.json` から作る） |
| `sample/mails.json` | 架空メール20通と正解のカテゴリ |
| `sample/ai-responses.json` | テスト用のAIの返事（作り物） |
| `test/run.js` | テスト |

エージェント（AI）向けのメモは英語のみです（`CONTEXT.md`、`docs/agents/`）。

---

データはすべて架空です。作成：HRN（ポートフォリオ用のサンプル）
