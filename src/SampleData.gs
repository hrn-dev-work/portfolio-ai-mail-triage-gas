// このファイルは tools/build-sample-gs.js で sample/mails.json から作っています。直接書き換えないでください。
// 架空の問い合わせメール20通と、正解のカテゴリ。
var SAMPLE_MAILS = [
  {
    "fromName": "山田 花子（架空）",
    "fromAddress": "hanako.yamada@example.jp",
    "subject": "注文した商品はいつ届きますか",
    "body": "〇〇ショップ ご担当者さま\n\n12月10日に注文した「木製ブックスタンド」がまだ届きません。\n注文番号は 20261210-0042 です。\n発送予定日を教えていただけますか。\n\n山田",
    "expectedCategory": "注文"
  },
  {
    "fromName": "佐藤 一郎（架空）",
    "fromAddress": "ichiro.sato@example.jp",
    "subject": "注文内容の変更をお願いします",
    "body": "お世話になっております。\n昨日注文したマグカップの色を、白から紺に変えられますか。\nまだ発送前であればお願いしたいです。\n連絡先：090-0000-1234\n\n佐藤",
    "expectedCategory": "注文"
  },
  {
    "fromName": "鈴木 美咲（架空）",
    "fromAddress": "misaki.suzuki@example.jp",
    "subject": "まとめて注文したいです",
    "body": "こんにちは。\n会社の忘年会の景品として、ハンドタオルを30枚注文したいです。\n請求書払いはできますか。納品は12月25日までに必要です。\n\n鈴木（総務）",
    "expectedCategory": "注文"
  },
  {
    "fromName": "高橋 健（架空）",
    "fromAddress": "ken.takahashi@example.jp",
    "subject": "配送先の住所を間違えました",
    "body": "先ほど注文した者です。配送先の番地を間違えて入力してしまいました。\n正しくは「3-5-12」です。発送前に直していただけると助かります。\n注文番号 20261215-0107\n\n高橋",
    "expectedCategory": "注文"
  },
  {
    "fromName": "田中 優子（架空）",
    "fromAddress": "yuko.tanaka@example.jp",
    "subject": "サイズが合わなかったので交換したい",
    "body": "届いたエプロンがMサイズでは小さかったので、Lサイズに交換できますか。\nタグは付けたままで、一度だけ試着しました。\n交換の送料についても教えてください。\n\n田中",
    "expectedCategory": "返品・交換"
  },
  {
    "fromName": "伊藤 大輔（架空）",
    "fromAddress": "daisuke.ito@example.jp",
    "subject": "返品の手続きについて",
    "body": "イメージと違ったため、未開封のまま返品したいです。\n届いたのは12月12日です。返品の送り先と、返金の時期を教えてください。\n電話でも大丈夫です（03-1234-5678、平日の日中）。\n\n伊藤",
    "expectedCategory": "返品・交換"
  },
  {
    "fromName": "渡辺 さくら（架空）",
    "fromAddress": "sakura.watanabe@example.jp",
    "subject": "届いたお皿が割れていました",
    "body": "今日届いた小皿5枚のうち、2枚が割れていました。\n写真を撮ってあります。割れた分だけ交換していただけますか。\n\n渡辺",
    "expectedCategory": "返品・交換"
  },
  {
    "fromName": "中村 翔（架空）",
    "fromAddress": "sho.nakamura@example.jp",
    "subject": "食洗機に使えますか",
    "body": "商品ページの「陶器のスープボウル」は、食洗機と電子レンジに使えますか。\n説明に書いていなかったので質問しました。\n\n中村",
    "expectedCategory": "商品の質問"
  },
  {
    "fromName": "小林 愛（架空）",
    "fromAddress": "ai.kobayashi@example.jp",
    "subject": "再入荷の予定はありますか",
    "body": "リネンのクッションカバー（グレー）が売り切れになっていました。\n再入荷の予定があれば教えてください。入荷したら連絡をもらえると嬉しいです。\nメールはこちらにお願いします：ai.k.second@example.jp\n\n小林",
    "expectedCategory": "商品の質問"
  },
  {
    "fromName": "加藤 誠（架空）",
    "fromAddress": "makoto.kato@example.jp",
    "subject": "ギフト包装はできますか",
    "body": "母への誕生日プレゼントにしたいのですが、ギフト包装とメッセージカードはお願いできますか。\n有料の場合は金額も知りたいです。\n\n加藤",
    "expectedCategory": "商品の質問"
  },
  {
    "fromName": "吉田 結衣（架空）",
    "fromAddress": "yui.yoshida@example.jp",
    "subject": "木製トレーの手入れ方法",
    "body": "先月購入した木製トレーの表面が少しざらついてきました。\nおすすめのお手入れ方法や、使えるオイルがあれば教えてください。\n\n吉田",
    "expectedCategory": "商品の質問"
  },
  {
    "fromName": "山本 浩二（架空）",
    "fromAddress": "koji.yamamoto@example.jp",
    "subject": "【至急】二重に請求されています",
    "body": "クレジットカードの明細を見たら、同じ注文で2回引き落とされていました。\n注文番号 20261208-0033、金額は 4,950円です。\nすぐに確認してください。返事がなければカード会社に連絡します。\n携帯：080 0000 5678\n\n山本",
    "expectedCategory": "クレーム"
  },
  {
    "fromName": "松本 玲奈（架空）",
    "fromAddress": "rena.matsumoto@example.jp",
    "subject": "問い合わせの返事がありません",
    "body": "1週間前にも問い合わせましたが、まだ返事がありません。\n注文した商品も届いていません。どうなっているのか説明してください。\nとても困っています。\n\n松本",
    "expectedCategory": "クレーム"
  },
  {
    "fromName": "井上 直樹（架空）",
    "fromAddress": "naoki.inoue@example.jp",
    "subject": "配達員の対応について",
    "body": "本日の配達で、不在票も入れずに荷物が玄関前に置かれていました。\n雨で箱が濡れていました。中身は無事でしたが、今後は手渡しにしてほしいです。\n\n井上",
    "expectedCategory": "クレーム"
  },
  {
    "fromName": "株式会社サンプル広告（架空） 営業部",
    "fromAddress": "sales@example.com",
    "subject": "ネットショップの売上を3倍にする広告のご案内",
    "body": "突然のご連絡失礼いたします。\n貴社のネットショップを拝見し、ご連絡いたしました。\n弊社の広告サービスを使えば、売上が3倍になった事例が多数あります。\n15分ほどオンラインでお話しできませんか。\n\n株式会社サンプル広告（架空）\nTEL 0120-000-000",
    "expectedCategory": "営業"
  },
  {
    "fromName": "テスト制作（架空）",
    "fromAddress": "info@example.com",
    "subject": "ホームページ制作のご提案",
    "body": "〇〇ショップ様\n\nホームページのリニューアルをご検討ではありませんか。\n今なら初期費用0円でスマホ対応のサイトをお作りします。\n資料をお送りしてもよろしいでしょうか。\n\nテスト制作（架空）",
    "expectedCategory": "営業"
  },
  {
    "fromName": "雑貨卸（架空）",
    "fromAddress": "wholesale@example.com",
    "subject": "新商品の卸のご案内",
    "body": "いつもお世話になっております。雑貨卸（架空）です。\n来春の新作キッチン雑貨のカタログができました。\n卸価格での取り扱いをご検討いただけないでしょうか。\n\n雑貨卸（架空）",
    "expectedCategory": "営業"
  },
  {
    "fromName": "木村 拓也（架空）",
    "fromAddress": "takuya.kimura@example.jp",
    "subject": "取材のお願い",
    "body": "地域の暮らしを紹介するウェブマガジン（架空）の編集をしている木村です。\nお店の商品づくりについて、30分ほどお話を伺えないでしょうか。\n\n木村",
    "expectedCategory": "その他・要確認"
  },
  {
    "fromName": "林 美穂（架空）",
    "fromAddress": "miho.hayashi@example.jp",
    "subject": "Re: こんにちは",
    "body": "先日はありがとうございました。\nまたよろしくお願いします。\n\n林",
    "expectedCategory": "その他・要確認"
  },
  {
    "fromName": "清水 隼人（架空）",
    "fromAddress": "hayato.shimizu@example.jp",
    "subject": "アルバイトの募集はしていますか",
    "body": "いつもお店のSNSを見ています。\n梱包や発送のアルバイトを募集していたら、応募したいです。\n\n清水",
    "expectedCategory": "その他・要確認"
  }
];
