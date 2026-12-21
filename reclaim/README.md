# Reclaim

*They have agents. Now you do too.*

Draft · StressLess — The Christmas Collection

The header theme control offers System, Light and Dark. System follows the device. The choice is separate for each app and stays in this browser. If browser storage is blocked, it applies for this tab only.

Reclaim helps consumers write a specific request, control what they share and compare promised refunds with permanent credits. It keeps a case open when the amounts or evidence do not match. The safety question routes uncertainty to official bank help. Language checks supplement the explicit choice and cannot identify every emergency.

## Run locally

Use Node.js 22 or newer with npm. No package installation, API keys, model or cloud account needed. Run these commands from the repository root.

```sh
npm test
npm start
```

Open [the local app](http://127.0.0.1:4182/) in a current browser. The server binds only to this computer. Leave the terminal open. Stop with Ctrl+C. Optional installation depends on browser support. The responsive layout supports desktop and small touch screens. A mobile viewport is useful for evaluation on this computer. A separate phone cannot reach a loopback server.

## Try it

1. Choose Try the demo. The entire Northline Market exchange is simulated. Review the duplicate $128 charge and choose Approve & simulate.
2. Counter the $80 store credit. A $128 promise changes the history without counting as a deposit. Check the simulated statement and record the $80 permanent credit. Exactly $48 is still due. Reload and resume.
3. Record the last $48. Use Verify & close only after reviewing the evidence. No external account changed.
4. Separately, start a case with a fictional business and “I was charged twice for one scarf.” For this recognized purchase choose No on the card safety question. Select the desired outcome and consent. Compare the draft before and after approval. Stop before sending anything. Open Card emergency for the issuer handoff.

### A broken promise

In a separate fictional duplicate charge case request $128, allow a supervisor draft and record a $128 promise due yesterday. Enter an evidence label for the reply. Record $80 permanently posted against a different label. Resolution Watch calls for a check. Only after verifying the missing $48 against another record, report the failed outcome. Inspect the follow-up and optional escalation. Credit reversals can reopen a closed case. Cancellations need a confirmation and a separate billing cycle check. Warranty remedies require delivery verification.

Choose Advocacy Passport to preview selected fields before saving JSON for Reclaim or a text handoff for another channel. The activity summary lists dated steps. Notes and evidence have separate controls. Each selection change requires renewed approval. Case notes can include personal information. Read the entire preview. Use evidence nicknames and keep receipts, real identifiers and attachments in your own files. Downloads are unencrypted and separate from browser storage. Import passport opens an untrusted summary. Only a business, complaint and goal can be reused in a new intake. Confirm the current amount, evidence, permissions and dates afresh. Demo imports stay in preview.

## How it works and where it stops

The state transitions in `public/cases.mjs` enforce approval boundaries and apply an append-only local case journal. `public/ledger.mjs` uses integer cents and reference deduplication. An approval applies to reviewed wording. Only a user’s verified permanent credits count toward settlement. A cancellation or bank case also requires outcome confirmation. Use a distinct non-sensitive evidence nickname per source record.

The supported communication paths are user-reviewed copy and opening an email composer. Email delivery, merchant responses, escalations, promises and actual account outcomes require user action and confirmation. Automated negotiation is confined to the fictional demo. No autonomous calls, inbox access, live bank connection, chargeback filing or account locking. A lost or stolen card or suspected unauthorized activity should go straight to the issuer through its official emergency channel. No legal advice or determination of entitlement. See the [FTC lost card guide](https://consumer.ftc.gov/articles/lost-or-stolen-credit-atm-and-debit-cards), [FTC warranty guide](https://consumer.ftc.gov/articles/warranties) and issuer links in the app. Reminders are checked in the app.

## Take the next check with you

On an open personal case, choose **Calendar follow-up** under Resolution Watch. Review the date and download an all-day calendar event. The event reads “Review a follow-up”. The file uses a random event ID. It excludes the business, case number, financial amounts and story. No date is sent to an external service by the app. Import the file once into a calendar of your choice. Choose any alert there. Calendar providers can sync imported events.

This is a separate copy. Reschedule or delete it in your calendar if the case changes. The in-app reminder and the downloaded file are independent. The download stays disabled for closed cases and the controlled demo. No automatic account monitoring is involved.

## Install on a compatible device

Use **Install app** below the footer. The app has a standalone web manifest, a local offline cache and home screen icons. The button appears when the browser offers an installation prompt. Otherwise follow the platform instructions in the app. Open the installed copy while connected and check that it reopens offline. A browser and an installed copy may store separate records. Storage can be cleared by the browser.

Local previews are reachable on the host computer only. For testing on a separate phone, use a dedicated, trusted HTTPS origin on that phone for each app. A private deployment would need to serve this Node app at the origin root through a reverse proxy to the loopback port, preserving security headers and rewriting the upstream Host to the allowlisted local host and port. Never expose a repository or private folder as a web root. No public host, native binary, store listing or physical device test is included.

## Storage and recovery

The same-origin service worker caches the application files on first connected use. Keep the browser profile, hostname and port unchanged. Open once, allow setup to finish and reload to confirm offline operation. The app stores records in this browser’s local storage without encryption or automatic sync. Anyone who can use this profile can see them. Avoid shared devices. External links need connectivity. No analytics, advertising or remote AI calls.

Never enter account identifiers, passwords, PINs, card details or codes. Input filters are limited. Use only redacted PNG or JPEG images for in-memory review. Only the evidence label is saved. Delete a case or erase all cases under Privacy & storage. Copies already made in other apps remain there.

A storage warning means you should keep this tab open and preserve your work before reloading. An older copy in another tab can be stale. Close all app windows and restart the server after editing files. If the previous shell persists, reload online after reopening. Do not clear site data unless you intend to remove saved records.

## Evaluation

The included Node suite had 43 passing tests on Node 24.18.1 on macOS. Run `npm test` to check the copy in front of you. Desktop and touch-sized browser simulations exercised the main workflow and offline reopen in Chromium, WebKit and Firefox. Physical phones and external service outcomes remain untested. This draft is for evaluation using synthetic data.

## Buildathon disclosure and credits

New work for the December 2026 event. Codex CLI through Fireworks Nexus Auto with open and closed models enabled produced the refund reconciliation module and retry-safe reference handling. Resolution Watch runs on local records. A separate attempted model generation for this feature hit its output limit and supplied no code. The Nexus-configured Codex CLI recorded GPT-6.1 Sol for regression tests and synthetic card emergency examples using Codex sign-in. A later Nexus Auto turn served by DeepSeek V4.1 Flash 1214 contributed the generic calendar event generator. Additional Codex assistance outside Nexus contributed to implementation, integration, testing and documentation. The application runs on standard browser APIs and a Node.js loopback server.

See [notices](NOTICE.md) and [evaluation terms](LICENSE).

Created by LLM - The Human  
A 43iNINETEEN™ Production
