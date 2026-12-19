# portfolio-ai-mail-triage-gas

Portfolio sample: Google Apps Script that sorts Gmail inquiries into 6 categories with the Claude API, writes urgency, a 3-line summary and a reply draft, and logs each email to a sheet. Never sends.

Detailed human docs live in `README.md` (ja) and `README.en.md` (en). This file is the domain glossary and implementation traps for agents. Read it plus `docs/agents/` before non-trivial work.

---

## Domain Language

**Inquiry (問い合わせ)**:
One Gmail thread in the inbox without the label `AI処理済み`. The last message of the thread is classified.

**Category (カテゴリ)**:
One of the list in the `設定` sheet. Default: 注文, 返品・交換, 商品の質問, クレーム, 営業, その他・要確認. `その他・要確認` is always present and is the fallback.

**Processing log (処理ログ)**:
One row per classified email: time, message ID, received time, subject (masked), category, urgency, summary (masked), draft (masked), status (`処理済み` or `要確認：...`), input/output tokens, estimated cost in yen.

## System Architecture & Constraints

See [docs/agents/stack.md](docs/agents/stack.md).

## Implementation traps

- Never add any send call (`sendEmail`, `.send(`, `Drafts.send`). A test greps `src/` for them. Replies are `createDraftReply` only.
- Mask email addresses and phone numbers with `maskPersonalInfo` before the API call and before writing the log.
- The API key lives only in the script property `ANTHROPIC_API_KEY`. Never log request options or headers.
- Claude Haiku 5.5: thinking is on by default, so read `content` blocks by `type === 'text'`, never `content[0]`. Thinking counts toward `max_tokens`. Do not send `temperature` (non-default sampling params return 400). No assistant prefill.
- Retry once only on 429 / 5xx / network error; otherwise fall back to `その他・要確認` with urgency `高`.
- Idempotency: the processed label is added last; message IDs already in the log are skipped; `LockService` prevents overlapping runs.
- `src/SampleData.gs` is generated from `sample/mails.json` by `tools/build-sample-gs.js`; a test checks they match.
- All data is fictional. Use `@example.com` / `@example.jp`.
