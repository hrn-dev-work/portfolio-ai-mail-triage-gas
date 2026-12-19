# Stack

| Layer | Choice |
|-------|--------|
| Runtime | Google Apps Script (V8), container-bound to a spreadsheet |
| Services | GmailApp (labels, `createDraftReply`), Gmail API advanced service (`Users.Messages.insert` for sample mails only), SpreadsheetApp, UrlFetchApp, PropertiesService (`ANTHROPIC_API_KEY`), LockService, ScriptApp time-driven trigger (every 5 min) |
| AI | Claude Messages API, `anthropic-version: 2026-10-21`, model `claude-haiku-5-5`, `output_config.effort: low`, `output_config.format` JSON schema with category enum |
| Deploy | clasp, `rootDir: src` (`.clasp.json` local only) |
| Tests | Node.js, `test/run.js` loads `src/Logic.gs` with `vm`; fixtures in `sample/` (no network) |
| CI | GitHub Actions: `test.yml` (npm ci, lint, format:check, test), `secret-audit.yml` |

## Formatting and lint

Prettier (`.prettierrc.json`, `src/SampleData.gs` ignored because it is generated) and ESLint `@eslint/js` recommended (`eslint.config.js`). Test names follow "〜のとき、〜になる", one behavior per test, expected values hard-coded.

## Commands

```bash
npm test
npm run lint
npm run format:check
node tools/build-sample-gs.js   # after editing sample/mails.json
```
