# Anumati: prior authorization copilot

Anumati checks a prior authorization request against payer rules. It joins each rule to the chart sentence that proves it, or shows the gap.

- Challenge: AI Healthcare Prior Authorization Copilot
- Live app: https://anumati-prior-auth.vercel.app
- Features to try: https://anumati-prior-auth.vercel.app/features
- Prompt used: [master-prompt.md](master-prompt.md)

## Run it
```
npm install
npm test
npm run dev
```
No keys or database are needed.

## Limits
- All patients, payers and payer policies are synthetic.
- Results come from a rule engine. The language model adapter is not built.
- Payer, clearinghouse and fax connections are sandboxes.
- Demo changes stay in the visitor's browser.
- No clinician or lawyer has reviewed the rules.

## How it was built
Built with Claude on 26 December 2026 from the master prompt, in a Claude session on a friend's computer and account. The finalist reports that the organizers allowed this.
