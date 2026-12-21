# CartWise

*You make the memories. We'll do the shopping.*

Draft · StressLess — The Christmas Collection

The header theme control offers System, Light and Dark. System follows the device. The choice is separate for each app and stays in this browser. If browser storage is blocked, it applies for this tab only.

CartWise helps a family compare distinct gifts with a shared spending limit. It can decline every option when a mandatory feature is missing. A separate device check compares the cost of owning a phone with the advertised device price.

## Run locally

Use Node.js 22 or newer with npm. No package installation, API keys, model or cloud account needed. Run these commands from the repository root.

```sh
npm test
npm start
```

Open [the local app](http://127.0.0.1:4181/) in a current browser. The server binds only to this computer. Leave the terminal open. Stop with Ctrl+C. Optional installation depends on browser support. The responsive layout supports desktop and small touch screens. A mobile viewport is useful for evaluation on this computer. A separate phone cannot reach a loopback server.

The gift planner displays a decorated miniature tree for Christmas and holiday occasions. The artwork ships with the app and stays available offline. Move the pointer over the tree or use Tab to find **Pause tree lights**. Use the same control to resume. The pause setting lasts while this page is open. With reduced motion enabled, the tree stays still. Set the occasion to Birthday for the standard year-round layout.

## Try it

1. Start with the four editable Christmas profiles. The sample total is $79.96 against $90. Compare Mia’s options and open the evidence. A rebuildable kit uses the same bricks for all three designs.
2. Enter 60 under Shared budget and press Enter or leave the field. Typing previews a proposal. Escape cancels, and an invalid entry restores the prior budget. The new total is $59.96. The group still has four distinct gifts. Compare alternatives, hold a selection if desired, then choose Save to list. Reopen the page and inspect Shopping list.
3. Choose **Find a product** in the body of either page. Select Mia, type “phone”, choose **Compare phones & watches for Mia**, review the filters and select **Check devices**. The sample requires a handset, real calls, cellular service and parental controls for an eight-year-old. The $59 Genesis 4 costs an estimated $378.96 over four quarterly payments plus the handset. Enter a $360 year-one limit and check devices. Opt into annual prepayment and rerun for $343.99, due up front. Set 911 calling to Must and inspect the exclusions. No remaining phone meets every verified requirement in this snapshot.
4. Edit the occasion for a different season. Changing the plan does not authorize a purchase. Review any stale saved options before you update them.

### People and reminders

Choose **People** and save a nickname, current age, strict price ceiling, preferences and an optional month and day. Try a fictional nine-year-old interested in riding toys with a limit of $85. Use **Find a gift** and open the review score, then reserve money for gear in **Adjust filters**. Adding an item requires an explicit second step. The shared plan changes only when you save the item. Riding toys use the personal-item list. The planner’s automatic group recommendations remain limited to building sets. **Add person** can reuse a saved profile with the age and price ceiling adjusted for the planner’s inclusive limits. Check the transferred interests and set any requirements again. Saved people, planner copies and shopping items are independent.

Birthdays advance age once per year using the local calendar. Without a date, update age manually. Feb 29 birthdays are observed on Feb 28 in shorter years. In-app prompts appear at 14 and 7 days before the birthday, or on the next visit within each window. Dismissing the first prompt keeps the second. The app can request generic device notifications only if you enable them and the platform grants permission. Checks require a visible page. There is no background push or account sync.

For a closed app, export **Phone calendar** and import the file on the phone. Confirm that the calendar permits alarms. The file has separate 9 AM events and display alarms for remaining reminder days through the next five birthdays. It omits the nickname unless you include it. Dates can reveal a birthday. Calendar providers may sync or share imported dates. An edit or deletion in CartWise cannot update exported files or imported events. Remove old copies before importing again.

### Reading a score

Open **Combined review score** to see each source, its 5-point score and rating count. The displayed value is the arithmetic mean of the site scores rounded to hundredths. Each source has equal weight. Known copies of entire feeds count once. Some individual reviews appear across sites and some retailer pages combine colors or finishes. Never add these counts as unique buyers. A single listing is labeled separately. Missing scores stay unavailable. The scores are historical snapshots and have no power to override fit, price or safety checks.

The US ride listings in `public/rides.mjs` and ratings in `public/ratings.mjs` are dated Dec 20, 2026. The finder suggests filters from the words entered. Verify the editable constraints. No claim of live pricing, delivery, recall clearance, seller validation or review authenticity. Confirm the exact variant, rider size and ability, protective gear, assembly and local conditions before purchase.

### A fifth guest

Set the budget to $80, hold Mia’s Turtle and save. Return to the plan and add Leo, age 7, with a $20 cap and an interest in hamsters. The proposal keeps three picks and swaps Avery’s set. Leo gets a gift and the proposed total drops from $79.96 to $77.95. Cancel to keep four saved items or accept the reviewed change for five.

On the original $90 sample, open Cart stress test and enter $20 of estimated extras. Inspect the $9.96 overrun and the lower-cost combination. Rejecting the change leaves the list alone. Extras are a temporary estimate. Device ownership costs use their own year-one limit. Before you buy separates available facts and links from unverified questions. Check live safety and delivery information with the appropriate authorities and seller.

## How it works and where it stops

The eligibility rules in `public/logic.mjs` feed `public/budget.mjs`. Its dynamic program tracks used gift IDs and keeps only states that can still improve coverage, then eligible saved picks, then preference score, then total cost. It supports eight people and up to 16 distinct offers. Tests compare against independent exhaustive enumeration for 80 seeded catalogs.

The curated US snapshot in `public/catalog.mjs` covers nine construction sets and five phones or watches. Each record links to its source. Vendor specifications, conditional prices, limited external review samples and unknowns are separate. Listings were checked December 20, 2026. Recheck prices, discounts, minimum age, service, fees, returns, emergency calling, small parts and recalls with the seller or relevant authority. No guarantee of stock or delivery. No live toy or device feed, generalized review fraud detection, authenticated cart, order submission or paid API. The optional gender field does not affect ranking. A gift can satisfy all hard rules without matching an interest. Inspect the reasons and skip it if appropriate.

## Images and live book prices

Use **Find a product** for local product names, set numbers and interests. An optional recipient lets you check gift constraints or start a device comparison with their age. Search words route you to a category. A watch search starts with a watch filter. Mixed phone and watch queries leave both types available. Confirm actual needs using the editable filters. The search text and recipient selection stay temporary. Editing a person or holding a gift brings you back to the planner. Changing the age in device filters starts a separate search. Applying filters stores the checks in this browser. Device service has a separate yearly limit. No automatic gift replacement. Choose **Look up books** inside the finder for the optional store lookup.

The nine offline gift illustrations use product references and are labeled AI concepts. No click or external request is needed to see the gifts. Their appearance can differ from the actual product. Select **Compare & choose**, then **LEGO photos** to open the manufacturer’s listing for that exact set in this tab. Return with Back. Devices use generic icons. A seller’s images and descriptions may change.

**Look up books** shows how another gift might fit the remaining budget. Only **Search Apple Books** contacts the [Apple Search API](https://performance-partners.apple.com/search-api) through the local server. Apple receives one of six fixed topics and the connection’s network address. Names, preferences, price limit and gift records stay local. CartWise requests up to 16 US digital editions, filters by price locally and shows up to five matches in store order with the lookup time. These are suggestions only. The displayed balance assumes no taxes. Confirm age suitability, gifting, availability, device support and price at the store. Opening a link contacts its destination. No store artwork or descriptions are saved.

Repeat searches are spaced four seconds apart. If a search fails, adjust the topic or try again when online. Closing the dialog clears the results and leaves the plan intact. The gift planner works offline after initial setup.

## Shopping beyond the catalog

Select **Shopping list → Add my own item**. Give an item from any store a unique name and enter its total price, including any fees. Mark it bought, edit the amount or remove it later. The app reserves each item once against the shared budget, including completed purchases. Only you can update the status. Up to 60 personal items fit on the list.

With the four original gifts saved at $79.96 and a $90 limit, add a $20.01 scarf. The saved list shows $9.97 over. The planner recalculates proposals. It keeps saved purchases visible for review. Change the scarf to $4.99 and check for $5.05 left. The cart check also includes these items. Additional estimated expenses entered inside that check are temporary. Devices use a separate budget. Only catalog gifts get recipient matching and evidence checks. Avoid adding the same purchase twice under different names.

## Install on a compatible device

Use **Install app** below the footer. The app has a standalone web manifest, a local offline cache and home screen icons. The button appears when the browser offers an installation prompt. Otherwise follow the platform instructions in the app. Open the installed copy while connected and check that it reopens offline. A browser and an installed copy may store separate records. Storage can be cleared by the browser.

Local previews are reachable on the host computer only. For testing on a separate phone, use a dedicated, trusted HTTPS origin on that phone for each app. A private deployment would need to serve this Node app at the origin root through a reverse proxy to the loopback port, preserving security headers and rewriting the upstream Host to the allowlisted local host and port. Never expose a repository or private folder as a web root. No public host, native binary, store listing or physical device test is included.

## Storage and recovery

The same-origin service worker caches the application files on first connected use. Keep the browser profile, hostname and port unchanged. Open once, allow setup to finish and reload to confirm offline operation. The app stores records in this browser’s local storage without encryption or automatic sync. Anyone who can use this profile can see them. Avoid shared devices. External links need connectivity. No analytics, advertising or remote AI calls.

Keep profiles anonymous. Local data → Delete local data removes the saved plan and shopping list.

A storage warning means you should keep this tab open and preserve your work before reloading. An older copy in another tab can be stale. Close all app windows and restart the server after editing files. If the previous shell persists, reload online after reopening. Do not clear site data unless you intend to remove saved records.

## Evaluation

The included Node suite had 72 passing tests on Node 24.18.1 on macOS. Run `npm test` to check the copy in front of you. Desktop and touch-sized browser simulations exercised the main workflow and offline reopen in Chromium, WebKit and Firefox. Physical phones and external service outcomes remain untested. This draft is for evaluation using synthetic data.

## Buildathon disclosure and credits

New work for the December 2026 event. Codex CLI through Fireworks Nexus Auto with open and closed models enabled produced the duplicate-free allocation algorithm and household budget constraints. Later Auto turns contributed the book price validator and local search matching. DeepSeek V4.1 Flash 1214 supplied a first draft of the cart audit. The Nexus-configured Codex CLI recorded GPT-6.1 Sol for regression tests using Codex sign-in. Nexus session records identify GPT-6.2 Sol for allocation and DeepSeek for the book validator. Nexus Auto returned GLM-5.3 for the product finder. Both model families appeared in Analytics. A later Nexus Auto turn served by GPT-6.2 Sol contributed the personal item validator and spending calculations. Additional Codex assistance outside Nexus contributed to implementation, integration, testing and documentation. The application runs on standard browser APIs and a Node.js loopback server.

See [notices](NOTICE.md) and [evaluation terms](LICENSE).

Created by LLM - The Human  
A 43iNINETEEN™ Production
