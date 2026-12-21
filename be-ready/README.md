# Be Ready

*Don't just be on time. Be ready.*

Draft · StressLess — The Christmas Collection

The header theme control offers System, Light and Dark. System follows the device. The choice is separate for each app and stays in this browser. If browser storage is blocked, it applies for this tab only.

Be Ready turns a confirmed commitment into a local preparation schedule, departure checklist and offline Arrival Card. A delay calculator shows when the check-in deadline becomes unreachable at the current travel estimate.

## Run locally

Use Node.js 22 or newer with npm. No package installation, API keys or cloud account needed. The optional English text reader is included locally. Run these commands from the repository root.

```sh
npm test
npm start
```

Open [the local app](http://127.0.0.1:4183/) in a current browser. The server binds only to this computer. Leave the terminal open. Stop with Ctrl+C. Optional installation depends on browser support. The responsive layout supports desktop and small touch screens. A mobile viewport is useful for evaluation on this computer. A separate phone cannot reach a loopback server.

## Try it

Choose **New plan**. Under **Set my routine**, enter your usual morning and final preparation time, spare time, drive, coffee stop including any detour, parking, walking and early arrival. Leave the coffee stop at zero to skip it. Choose **Use this routine for new plans** to make it the default, including for the fictional example. **Routines** lets you save several versions. A change never overwrites the times of a confirmed commitment.

- **Upload a screenshot** opens the image picker. You can also paste an image into the input or drop one on the form. Crop to a single English commitment. Recognition runs in a dedicated browser worker and appends editable text. Try one part at a time for a long message. Check times, room numbers and restrictions against the original. Clear unrelated details before selecting **Review details**. Only save when everything is correct. Screenshot review stays on through edits and Undo. To switch to plain text, clear the field and select **New plan**.
- **Paste a commitment** accepts your own plans or a message. Try “Finish the commercial on December 27, 2027 at 9:30 PM MT.” For longer text use separate lines labeled Commitment, When, Where, Bring or Prepare. For a fresh start, choose **Plan it myself**.
- **No travel needed** skips the stop and journey, keeps setup time and early readiness, and hides directions. An address is optional. Existing trip details remain available if you change your mind. The calendar file omits location in this mode. Use the readiness check for tasks and materials.
- On **Review details**, correct any missing information and check the timeline. Saving happens only after confirmation.

### Interview with travel

Use the Everyday preset for the times below.

1. Choose Try this example. Review the fictional interview, Denver zone, location and invitation. Correct any fields and explicitly confirm. In a standard week the 9:30 AM appointment has a 9:15 check-in, 7:25 wake time and 8:25 departure.
2. Before confirmation you can inspect optional packing reminders and turn them off. Once confirmed, select Preview departure check. Mark the requested photo ID and compare the requested résumé copies with optional essentials. For a second example change What to bring to “Two forms of ID (one photo, one secondary), portfolio”. When a résumé isn’t listed, the interview suggests a digital copy. A doctor’s appointment suggests an insurance card only if applicable.
3. Try a 16-minute delay. The one-minute shortfall is visible and the draft stays local. “Leaving now” recalculates while the page is visible. It rounds departure up to the next whole minute. Check the message before copying. An edited draft keeps your words when the estimate changes. Export the calendar file to inspect the reminders. Import it only in a test calendar.
4. After offline setup, reload without network, select the saved plan and open its Arrival Card. Read the room, parking, entrance and check-in directions. Inspect map buttons without sending a destination. Edit a time to recalculate the plan.

### A slower morning

On the fictional example choose Update travel. Try Morning · 40 min. Verify 7:15 wake and 8:15 departure before you confirm. Reopen Update travel and choose Updated · 55 min. Confirm 7:00 wake and 8:00 departure. Check-in remains 9:15. Both forecasts are simulations. The solver checks the latest feasible departure within the supplied time windows. It does not fetch road data.

For your own plan, enter an estimate for the intended departure and its source. Stored estimates are flagged for review after 15 minutes. Estimate unavailable keeps your last schedule. Faster journeys also require approval. Calendar files already imported and alarms on other devices do not change.

Remove the parking, room and contact fields and confirm again. Rehearse arrival collects the missing questions in an editable draft. Open the Arrival Card to see those gaps again. Can I finish in time? uses the minutes you enter for essential and optional tasks to compare departure and desk arrival. These values are a temporary rehearsal. Keep essential tasks and contact the host safely if late.

## How it works and where it stops

The parser handles labeled plain text and one timed, nonrecurring iCalendar event. Check every imported field against the preserved original. Files with a repeated start, title, location or description require manual entry. A check-in can use a different time zone from the appointment. Use one explicit deadline, such as “Check in by 9:15 AM MT”, or a clear lead, such as “Please arrive 15 minutes early.”

Keep the time and its zone on the same line. A zone on a separate line, such as “ET for check-in”, requires manual confirmation. Clear desk directions can accompany a check-in instruction. Calendar-level descriptions, additional comments and alternative descriptions require manual review, even for routine notes. Calendar and event metadata are checked separately from nested time-zone and alarm components. An extra time can trigger manual review even at the beginning of the title or after an address. For example, “0800 Interview” and “1240 Market Street — be on-site by 0800” can conflict with a later calendar start. An instruction such as “be on-site by exactly 10” or “be onsite between 10 and 11” requires confirmation. Be Ready also flags unexplained numbers in a timed invitation, even without a nearby time word. It recognizes common street, suite, floor, phone and packing numbers. Unusual formats and harmless numbers can still trigger a manual check. The app keeps the original so you can verify which deadline applies. A number or timing instruction in a title can conflict with the start even when the same heading also mentions reception. For safety, re-enter the date, time and time zone as well as check-in minutes when prompted. Numbered titles, such as “Round 2”, and unfamiliar address or phone formats may trigger unnecessary review. Explicit revisions to the start can clear all three start fields until you re-enter them. Unrecognized second arrival statements, separate arrival dates and competing calendar notes can require manual review. Each labeled start field must be complete and unique. Repeated dates, overlapping time zones and conflicting calendar metadata require manual correction. If the parser detects conflicting deadlines, a question, a condition, an unclear time zone or an unsupported lead, it opens the invitation for manual review. It may retain the appointment title and explicit start details. The timeline stays hidden until you enter the confirmed check-in minutes. An extra clock in the title, location or message may also trigger manual review. Enter desk directions separately from the timing. An edited start keeps the confirmed lead in minutes, so check the resulting wall time. Ask the host which deadline applies. Enter 0 for a deadline at the start. Check-in after the start is unsupported.

Recognized restrictions such as “Cell phones must remain at home” also withhold inferred destinations, check-in offsets, directions and tasks. Optional packing suggestions stay off for these plans. For pasted, calendar and screenshot commitments, extras start off. Turn them on in review only after checking what is allowed. Blank manual plans and the fictional example start with suggestions enabled. Instructions to leave or keep items elsewhere trigger a manual check even for long lists. This cautious filter can also flag ordinary wording. List only confirmed items and tasks in the packing and preparation fields. Keep limits in Special prep notes. These rules can miss unfamiliar language or flag harmless phrases. Recheck older saved plans after an update, since existing confirmations are preserved.

Screenshot reading supports PNG and JPEG images up to 10 MB with sides of 120–8,192 pixels and at most 16 megapixels. WebAssembly, web workers and image bitmap decoding are needed for this one feature. Reading runs locally after the app finishes caching. Very small text, columns, decorative fonts, non-English text, timestamps in mail headers and line wraps may cause errors. Check the recognized text before planning. If recognition fails, paste or type the details. The scheduler works independently. The app has no inbox access or automatic traffic estimates.

`public/clock.mjs` resolves 2020–2100 IANA wall times by round trip and rejects gaps and ambiguous times. `public/planner.mjs` subtracts elapsed minutes, detects overlaps and prepares calendar reminders.

The departure check opens above the Arrival Card or another active form, so the underlying work remains available. It runs approximately every five seconds in a visible, awake tab. It also checks on reopening through five minutes after appointment start. Closing a live check acknowledges that plan revision. A preview never cancels an upcoming reminder. Suggestions are optional. Browser notifications require permission and an awake page. Native alarms, background launches and guaranteed reminder delivery are unsupported. Calendar software controls imported alarms. Replace older imports manually after edits. Map handoffs share the destination with the chosen provider only when opened. [Map URL format](https://developers.google.com/maps/documentation/urls/get-started) · [iCalendar](https://www.rfc-editor.org/rfc/rfc5545)

## Carry an Arrival Card

Open **Arrival Card → Keep a text copy**, read the full preview, then select **Save text copy**. You can keep an address, directions, room, appointment time and check-in deadline outside the app, even when your connection drops. This plain-text file is visible to anyone with file access. It can sync through your download folder. Contact, notes, documents, preparation and the original invitation are separate fields and stay out of this download. Check any free text for sensitive details.

A saved copy cannot follow a reschedule. Replace or delete it when the plan changes. Check the complete invitation before leaving. Invitations flagged for restrictions keep the full in-app card and original wording. Short exports are disabled for those invitations.

## Install on a compatible device

Use **Install app** below the footer. The app has a standalone web manifest, a local offline cache and home screen icons. The button appears when the browser offers an installation prompt. Otherwise follow the platform instructions in the app. Open the installed copy while connected and check that it reopens offline. A browser and an installed copy may store separate records. Storage can be cleared by the browser.

Local previews are reachable on the host computer only. For testing on a separate phone, use a dedicated, trusted HTTPS origin on that phone for each app. A private deployment would need to serve this Node app at the origin root through a reverse proxy to the loopback port, preserving security headers and rewriting the upstream Host to the allowlisted local host and port. Never expose a repository or private folder as a web root. No public host, native binary, store listing or physical device test is included.

## Storage and recovery

The same-origin service worker caches the application files on first connected use. Keep the browser profile, hostname and port unchanged. Open once, allow setup to finish and reload to confirm offline operation. The app stores records in this browser’s local storage without encryption or automatic sync. Anyone who can use this profile can see them. Avoid shared devices. External links need connectivity. No analytics, advertising or remote AI calls.

Messages may contain private information. The app does not save image files or send them to a server. A confirmed screenshot plan normally stores the reviewed fields only. The full recognized text is optional unless the app flags restrictions that must stay available for reference. Pasted text and calendar content stay with their saved plan. All saved details are visible to others using that browser profile. Prefer fictional inputs for evaluation. Delete a plan or use Privacy & storage to erase plans and routines. Remove exported files or calendar imports separately.

A storage warning means you should keep this tab open and preserve your work before reloading. An older copy in another tab can be stale. If saving fails, an unrelated update in another tab can be combined with pending edits. Retry before closing. If two changes affect the same record, use Unsaved changes for recovery to copy all pending records and any open form details before reloading. Recovery text may contain personal details. Keep it private. Only the saved version of the conflicting plan drives its reminders. The conflicted page becomes read-only. Calendar export, rescheduling and travel updates pause until you preserve your edits and reload. If another tab changes data while you edit a routine or draft a message, copy the affected text from the recovery notice before reloading. An open appointment edit stays in the form. A deletion removes the corresponding recovery record. For routines, changing the name removes the old entry. A full erase clears temporary drafts too. Copy any other unsubmitted text before leaving a view. Avoid simultaneous editing. There is no cross-device sync, guaranteed crash recovery or database transaction across browser tabs. Close all app windows and restart the server after editing files. If the previous shell persists, reload online after reopening. Do not clear site data unless you intend to remove saved records.

## Evaluation

The included Node suite had 168 passing tests on Node 24.18.1 on macOS. Run `npm test` to check the copy in front of you. Desktop and touch-sized browser simulations exercised the main workflow and offline reopen in Chromium, WebKit and Firefox. Physical phones and external service outcomes remain untested. This draft is for evaluation using synthetic data.

## Buildathon disclosure and credits

New work for the December 2026 event. Codex CLI through Fireworks Nexus Auto with open and closed models enabled produced the time-zone resolver and departure reminder logic. DeepSeek V4.1 Flash 1214 supplied the time-window solver. The Nexus-configured Codex CLI recorded GPT-6.1 Sol for regression tests using Codex sign-in. Nexus Auto served GPT-6.2 Sol for the start-field parser and time-context checks. Both model families appeared in Analytics. A later Nexus Auto turn served by DeepSeek V4.1 Flash 1214 contributed the portable card formatter. A further Nexus Auto turn contributed image sizing and text normalization. Additional Codex assistance outside Nexus contributed to implementation, integration, testing and documentation. The application runs on browser APIs, local Tesseract WebAssembly for optional screenshot reading and a Node.js loopback server.

See [notices](NOTICE.md) and [evaluation terms](LICENSE).

Created by LLM - The Human  
A 43iNINETEEN™ Production
