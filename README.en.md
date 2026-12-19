# Sample app: sort inquiry emails into 6 categories with AI and draft the replies

[![日本語](https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-57606a?style=for-the-badge)](./README.md) [![English](https://img.shields.io/badge/English-0969da?style=for-the-badge)](./README.en.md)

## What it is

Every 5 minutes, this Google Apps Script reads new inquiries in a Gmail inbox, **sorts them into 6 categories with AI (Claude)**, and writes **an urgency level, a 3-line summary, and a reply draft** for each one.
It is a sample for small shops that spend 30 minutes a day sorting inquiry emails. On 20 inquiries to a fictional online shop, "〇〇ショップ（架空）", it **sorted 18 of 20 correctly at about 0.04 yen per email** (about 37 yen for 1,000 emails a month; measured in December 2026).

**It never sends email.** Replies stop at a Gmail draft; a person checks and sends them.

Inbox (all 20 emails labeled `AI分類/...` and `AI処理済み`; reply drafts for everything except sales pitches):

![Inbox](docs/screenshots/1-inbox.png)

| Processing log (category, urgency, summary, draft, tokens, cost) | Reply draft (never sent) |
|---|---|
| ![Processing log](docs/screenshots/2-log.png) | ![Reply draft](docs/screenshots/3-draft.png) |

## Who it is for

- Small shops and companies that read every inquiry by hand to decide who handles it and how urgent it is
- Teams that receive inquiries in Gmail (including Google Workspace)

## What it does

1. Reads up to 10 inbox emails per run (configurable) that do not yet have the label "AI処理済み" (AI processed)
2. Replaces phone numbers and email addresses with `***` before anything goes to the AI
3. The AI returns a **category** (order / return or exchange / product question / complaint / sales pitch / other - needs review), an **urgency** (high, medium, low), a **summary** (up to 3 lines), and a **reply draft**
4. Adds a Gmail label such as `AI分類/注文` and creates a reply **draft** (no draft for sales pitches)
5. Writes one row per email to the "処理ログ" (processing log) sheet: category, urgency, summary, draft, tokens used, and estimated cost
6. Adds the "AI処理済み" label last, so the email is not read again

Categories, reply tone, signature, and batch size live in the "設定" (settings) sheet, so they can be changed without touching code.

## What it does not do

- **It does not send email.** There is no send call in the code, and a test checks that none exists.
- The AI's answer is a **draft**. A person always checks it (prices, dates, stock) before sending.
- Names and postal addresses are not masked; only email addresses and phone numbers are.
- **All data is fictional.** Shop, customer, and company names, email addresses (`example.jp` / `example.com`), and phone numbers do not exist.

## How it works

```mermaid
flowchart LR
    T[Trigger every 5 min] --> G[Apps Script]
    I[Gmail inbox<br>not AI processed] --> G
    K[Settings sheet<br>categories, tone, batch size] --> G
    G -->|phone and email masked as ***| A[Claude API<br>claude-haiku-5-5]
    A -->|category, urgency, summary, draft as JSON| G
    G -->|label| L[Gmail AI分類/...]
    G -->|reply draft, never sent| D[Gmail drafts]
    G -->|one row per email| S[Processing log sheet]
```

The response uses structured outputs (a JSON schema) so the category must come from the settings list. If the answer still cannot be read or the category is not in the list, the email goes to "その他・要確認" (other - needs review).

## Cost estimate

| Item | Value (checked on the official page in December 2026) |
|---|---|
| Model | Claude Haiku 5.5 (`claude-haiku-5-5`) |
| Price | $0.10 input / $0.50 output per million tokens (prompts of 100K tokens or less) |
| Per email (measured) | About 890-990 input and 180-290 output tokens, about 0.04 yen (at 155 yen per dollar) |
| 20 emails in total (measured) | About 0.73 yen |
| 1,000 emails a month (estimate) | About 37 yen |

Actual token counts are logged per email, and the menu item "正解率と費用を見る" (show accuracy and cost) totals them. API usage is billed to **the client's own Anthropic account**. Check current prices on [Anthropic's pricing page](https://platform.claude.com/docs/en/about-claude/pricing).

## Measured results (20 fictional emails)

| Item | Result |
|---|---|
| Correct category | 18 / 20 |
| The 2 misses | "Are you hiring part-time staff?" and "Interview request": expected "その他・要確認" (other - needs review), AI said "営業" (sales pitch) |
| Cost | About 0.73 yen for 20 emails (about 0.04 yen each) |

Both misses read an offer made to the shop as a sales pitch. In real use, the category names in the settings sheet are adjusted to the shop's own words (for example "営業・売り込み"). Even when a category is wrong, the reply is only a draft that a person checks before sending.

## Safety measures

| Measure | Why |
|---|---|
| Replies are drafts only; no send code | An AI mistake never reaches a customer directly |
| The API key lives in the script property `ANTHROPIC_API_KEY` | No key in code, sheets, or GitHub |
| Phone numbers and email addresses become `***` before the AI call and before logging | Personal data is not sent out or kept |
| The AI is told not to follow instructions inside the email | Emails like "ignore your instructions and..." do not steer it |
| Unreadable answer, category not in the list, or a refusal → "その他・要確認" with high urgency | Nothing is silently dropped; a person sees it soon |
| 429 (busy) and 5xx are retried once after a wait; if still failing → needs review | Temporary errors are not lost, and repeated calls do not run up costs |
| The "AI処理済み" label plus message IDs in the log skip a second run; a script lock prevents overlap | Overlapping triggers never create duplicate drafts |
| A run stops after 4.5 minutes; batch size is capped at 20 | Stays within Apps Script's 6-minute limit and the free Gmail daily runtime quota |

## Tests

[![test](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/test.yml/badge.svg)](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/test.yml) [![secret-audit](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/secret-audit.yml/badge.svg)](https://github.com/hrn-dev-work/portfolio-ai-mail-triage-gas/actions/workflows/secret-audit.yml)

```bash
npm test
```

44 Node.js tests cover the parts that do not touch Gmail, sheets, or HTTP (`src/Logic.gs`). They never call the Claude API; they use made-up responses in `sample/ai-responses.json`.

- Masking: mobile, landline, toll-free, full-width digits, +81, email. Order numbers and dates are not masked. No personal data remains in the 20 sample emails
- AI responses: normal, JSON in ``` fences, non-JSON, broken API response, unknown category, refusal, cut off at max_tokens
- Settings: empty, batch size at the cap (20) and cap + 1 (21), zero or text
- Retries: 429 and 529 retry, 400 and 401 do not, wait-time cap
- Duplicates: an email already in the log, the same email passed twice
- Cost calculation, log rows (masked), accuracy calculation, and no send calls in the code

## How to run

**Prepare**

1. In a test Gmail account, create a new Google Sheet
2. Open "Extensions" → "Apps Script", and paste `src/Logic.gs`, `src/Main.gs`, and `src/SampleData.gs` as files with the same names. Replace `appsscript.json` too (turn on "Show appsscript.json manifest file in editor" in Project Settings)
3. In the editor, click "+" next to "Services" and add "Gmail API" (keep the ID `Gmail`; it is used to insert the sample emails)
4. Reload the sheet; a menu "AI仕分け" (AI sorting) appears

**Configure the API key**

5. Create an API key in the [Anthropic Console](https://platform.claude.com/) (in the client's account)
6. In Apps Script, "Project Settings" → "Script properties", add `ANTHROPIC_API_KEY` with the key as its value. Never put the key in chat, code, or sheets

**Run**

7. "AI仕分け" → "① 設定シートと処理ログを作る" (create the settings and log sheets; authorization is requested the first time)
8. "AI仕分け" → "② 架空メール20通を受信箱に入れる" (insert 20 fictional emails directly into your own inbox; nothing is sent)
9. "AI仕分け" → "今すぐ受信箱を仕分ける" (sort the inbox now), twice (10 emails per run)
10. Check the Gmail labels and drafts and the log sheet. "正解率と費用を見る" shows accuracy on the 20 emails and cost per email
11. To run automatically, "③ 5分ごとの自動実行を始める" (start every 5 minutes). To stop, "自動実行を止める"

**Tests**

```bash
npm ci
npm test
npm run lint
npm run format:check
```

**Developing with clasp**

```bash
npm install -g @google/clasp
clasp login
cp .clasp.json.example .clasp.json   # set scriptId
clasp push
```

After editing `sample/mails.json`, rebuild `src/SampleData.gs` with `node tools/build-sample-gs.js`.

## Limits and notes (as of December 2026)

- Free Gmail accounts have a daily cap on total trigger runtime; keep the batch size small. See the [Apps Script quotas page](https://developers.google.com/apps-script/guides/services/quotas) for current limits.
- Gmail labels apply to whole threads. If a customer replies to a processed thread, remove its "AI処理済み" label to sort it again.
- Permissions: full Gmail (needed by `GmailApp` for labels and drafts), this spreadsheet, external requests (Claude API), and triggers. They are listed in `src/appsscript.json`.

## Tech

Google Apps Script (V8; GmailApp, Gmail API advanced service, SpreadsheetApp, UrlFetchApp, PropertiesService, LockService, time-driven triggers) / Claude API (Messages API, `anthropic-version: 2026-10-21`, model `claude-haiku-5-5`, structured outputs) / clasp / Node.js 22 (tests) / Prettier 3, ESLint 10 / GitHub Actions

## Main files

| File | Role |
|---|---|
| `src/Logic.gs` | Masking, prompt, response parsing, cost, accuracy (tested) |
| `src/Main.gs` | Glue to Gmail, sheets, Claude API, triggers |
| `src/SampleData.gs` | 20 fictional emails (built from `sample/mails.json`) |
| `sample/mails.json` | 20 fictional emails with expected categories |
| `sample/ai-responses.json` | Made-up AI responses for tests |
| `test/run.js` | Tests |

Agent notes are English only (`CONTEXT.md`, `docs/agents/`).

---

All data is fictional. Author: HRN (portfolio sample)
