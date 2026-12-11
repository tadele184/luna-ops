# LUNA Ops

The daily operations app of LUNA Slaughterhouse: livestock, ante mortem, reservation, production, dispatch and stock,
offal yield and packing materials, reports and Excel, team messages and a training center.

- **Web app:** `index.html` (served by GitHub Pages at https://tadele184.github.io/luna-ops/). The Android app is a thin
  WebView around it (built by `.github/workflows/android.yml`).
- **Windows app:** `windows/` (Electron), loading the same web app.
- **Server:** `Code.gs` (Google Apps Script on a Google Sheet). From 22.1 it **updates itself online** every hour
  from this repository and keeps the same web-app address (see [Online updates](CHANGELOG.md#221-online-updates-offal-per-item-private-briefings-11-dec-2026)).
- **Online updates:** the web, Android and Windows apps all open the live web app; `version.json` tells open apps
  that a new release is out and they reload by themselves. Nobody downloads or reinstalls anything for a release.
- **Tests:** `node tests/run.js`, which also runs on every upload.
- **What changed:** [CHANGELOG.md](CHANGELOG.md) · **Look and contrast:** [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md) ·
  **Test results:** [docs/TEST-REPORT.md](docs/TEST-REPORT.md)

---

*The original description of the first version (a Telegram Mini App) follows, kept for history.*

# Slaughterhouse Operations Mini App

A Telegram Mini App for the daily operations of a meat processing plant. It covers livestock intake, ante-mortem
inspection, hygiene, production planning, production, dispatch, condemnation and stock, with full batch
traceability. Each team member records only their own data from their phone. The plant receives a clear,
consistent report several times a day.

This repository holds the **front end**: a single, self-contained web page served through GitHub Pages and opened
inside Telegram. A companion Telegram bot (kept privately) validates the entries, stores them and produces the
reports.

---

## Screenshots

**The app: Operations, Report, Stock and Team tabs**

![Operations, Report, Stock and Team tabs](app-tabs.png)

**Data entry: available livestock, correcting a saved line, inspection & hygiene by production date, stock**

![Data entry screens](data-entry.png)

**Report card and table by species, posted to the team group**

<p>
  <img src="report-card.png" alt="Daily report card" width="49%">
  <img src="species-table.png" alt="Daily table by species" width="49%">
</p>

<sub>Screenshots use sample data. Names, customers and suppliers are placeholders.</sub>

---

## Why it exists

Daily figures in a slaughterhouse are usually typed as free text into chat groups, by several people, in
different formats. Totals are hard to check, stock is estimated rather than calculated, and tracing a carcass back
to its supplier takes hours.

This app replaces that with:

- **Locked, role-based forms.** Each person sees only the entries they are responsible for.
- **Validation at the source.** Numbers are checked before they are saved, for example carcass weight per head,
  stock available for dispatch, or a physical count against the book.
- **Calculated stock.** Stock is calculated, not typed: production minus dispatch, condemnation and weight loss,
  first in, first out.
- **Automatic batch numbers.** Every carcass batch links back to the livestock it came from and forward to where
  it went.
- **One report.** The same figures appear in the app, in the group and in Excel.

---

## Features

| Area | What it does |
|---|---|
| **Available livestock** | One line per truck or supplier: owner, species, heads, supplier, plate number and origin. The day's totals are built from these lines. |
| **Ante-mortem** | Heads that passed inspection, own and per service customer. |
| **Inspection & hygiene** | Recorded per **production date**: ante-mortem and post-mortem results, staff, slaughter hall, lairage and delivery truck. Includes processing, chilling, cold rooms and machinery. Linked automatically to that day's batches. |
| **Production order (plan)** | Estimated pieces and kg per channel and customer. Kg is estimated from the recent average carcass weight. |
| **Production (actual)** | Actual pieces and hot carcass weight, compared live with the plan. |
| **Dispatch** | Pieces and kg per channel and customer, with packing, delivery, truck and temperature details. |
| **Condemnation & damage** | Stage, product from the approved item list, species, quantity and reason. |
| **Stock** | Pick an approved item, record a physical count or a movement, in the item's unit (pcs, kg or both). A count that differs from the book needs an explanation. |
| **Report tab** | Today's status, key figures, a table by species (own and service apart) and alerts. |
| **Stock tab** | Carcass stock by owner and species with age flags, and item stock. |
| **Team tab** | Every team member with photo, role and today's status. |
| **Edit anywhere** | Every entry can be corrected while it is being entered and after it is saved. Each change is logged. |

### Reporting

- **In the group, every 30 minutes** during working hours: a report card, a table by species and the Excel report.
  An update is posted only when a figure changed, and it replaces the previous one. The final report goes out at
  17:00.
- **Privately, on request:** the report card, the Excel report, or both.
- **Reminders by private message:** in the morning, late morning and before the final report, listing only what
  is still missing for each person.

### Excel report (four sheets)

1. **Operations:** livestock, ante-mortem, plan vs actual, dispatch and the daily entry status.
2. **Traceability:** one row per batch, from the livestock lines through hygiene, production and condemnation to
   dispatch and expiry.
3. **Shelf Life:** carcass in stock with age, expiry date, days left and status.
4. **Stock Balance:** carcass by owner and species, and the approved items.

---

## How it works

```mermaid
flowchart LR
    U[Team member<br/>Telegram] -->|taps 'Open'| A[Mini App<br/>GitHub Pages]
    B[Bot<br/>validation, storage, reports] -->|opens the app with the user's<br/>context in the URL fragment| A
    A -->|Telegram.WebApp.sendData| B
    B -->|private confirmations<br/>and reminders| U
    B -->|report card, table, Excel<br/>every 30 min and at 17:00| G[Team group]
```

1. The bot gives each user an **Open** button. The button address carries that user's context (role, allowed
   entries, today's saved figures) in the **URL fragment** (`#...`), compressed.
2. The page reads the fragment in the browser. **The fragment is never sent to the web host**, so GitHub Pages
   only serves the static page and never sees any operational data.
3. When the user saves, the app sends the entry back through Telegram (`sendData`). The bot checks who sent it,
   validates every field and stores it.
4. The bot answers privately and builds the reports.

There is no server for the app, no database on the web host and no build step.

---

## Roles

| Role | Entries |
|---|---|
| Livestock officer | Available livestock |
| Veterinarian | Ante-mortem, inspection & hygiene (with processing & chilling), condemnation & damage |
| Production & stock officer | Production order, production, dispatch, stock |
| Managers and viewers | Report, stock and team tabs, Excel, traceability |
| Administrator | Everything |

Each Telegram username is locked to its account on first use, so a changed or reused username cannot post on
someone else's behalf.

---

## Traceability model

| Identifier | Format | Example |
|---|---|---|
| Livestock lot (one line / truck) | `LV-yymmdd-NN` | `LV-261021-03` |
| Carcass batch | `yymmdd-OWNER-SPECIES` | `261021-OWN-GOT` |

- Livestock lots are linked to batches **first in, first out** by heads, per owner and species.
- Hygiene and processing are recorded **per production date**, so every batch of that date carries them.
- Expiry = production date + chilled shelf life (configurable).
- Lot numbers are never reused, including after a correction or removal.

---

## Repository contents

| File | Purpose |
|---|---|
| `index.html` | The complete Mini App: markup, styles, scripts and embedded images in one file. |
| `README.md` | This document. |
| `` | Images used in this document. |

---

## Deployment

1. **Publish the page:** in this repository open **Settings → Pages**, choose **Deploy from a branch**, branch
   `main`, folder `/ (root)`, and save. The app is then served at
   `https://<user>.github.io/<repository>/`.
2. **Connect the bot:** set that address as the Mini App URL in the bot's configuration (`MINIAPP_URL`) and
   restart the bot.
3. **Update the app:** upload a new `index.html` and commit. The bot adds a version number to the address, so
   Telegram loads the new page instead of a cached copy.

### Compatibility

The page is written for old and new web engines alike: no external frameworks and no modern-only CSS or
JavaScript features, plus a built-in decompressor for clients without `DecompressionStream`. It runs in Telegram
on iOS, Android, Windows and macOS, including older macOS versions.

---

## Privacy and security

- No operational data is stored on, or sent to, the web host.
- All entries are validated again by the bot. The page is a form, not the authority.
- Permissions are enforced by the bot per Telegram account, not by the page.
- The Excel reports are protected against editing.

---

## Version 21 (December 2026), phase 6: Training Center

- Tap your photo > Training Center (new users also see a Start banner on Today): short lessons for the forms each person uses, plus getting started, reports and admin, each with a check question.
- Finished lessons are kept on the server (Settings key `training`); Admin > Training shows who is trained.

## Version 21 (December 2026), phase 5: interactive dashboards

- Reports: filter by **species** (Goat & Sheep, Cattle), **segment** (Own, Export, Service) and **service customer**, or **pick any period** (up to 3 months).
- **What stands out**: plain-language findings for the period (produced vs reserved, rejections, dispatch, offal yield with the lowest and highest product, stockinet over-use, busiest day), compared with the period before.
- **Drill-down**: tap a day in the chart to open that day; tap a number card to open the full report.
- The **Excel follows the filter**: the file name and every sheet's heading say which filter was used.

## Version 21 (December 2026), phase 4: LUNA Earth theme

- New default colours: slate, olive, leather tan and rust, with a **dark theme** (tap your photo > Theme: LUNA Earth, Dark, Follow the phone, or Classic for the version 20 colours). The choice is per phone. Logos are unchanged.
- Text colours meet WCAG AA contrast (4.5:1) in light and dark. Charts follow the theme.

## Version 21 (December 2026), phase 3: accuracy

- **Exact rounding**: one rule everywhere, half away from zero like Excel's ROUND (1.005 → 1.01), so the app, the server and the Excel report agree to the cent.
- **Audit trail**: every correction is written field by field (old → new) to the new `Audit` sheet; Admin shows the last 40. The Log notes how many fields changed.
- **Reasons for warnings** (switch in Admin > Data quality, off until switched on): a save that raises warnings asks why before it is kept. Entries sent later from a phone's outbox are kept and marked.
- **Data quality** (Admin): re-checks the last 14 days: missing forms, offal yields out of range, stock below zero, saved forms vs `offal_entry`, duplicate `daily_entry` rows; gives a score.
- **Diagnostics** (tap your photo > Diagnostics): versions, standards, outbox, connection and a self-test of the calculations; share it with the admin.
- **Automatic tests**: `node tests/run.js` (GitHub runs it on every upload, workflow "Tests"). It checks the shared module is identical in both files, the known answers, and setup/save/correct/export on a mock spreadsheet.

## Version 21 (December 2026), phase 2: the app updates itself

- The Android app checks for a new build when it opens (and every 6 hours). It downloads the APK, checks its SHA-256 against `apk.json` and that it is signed with the same LUNA key, then Android asks for one Install tap (Android always asks this for apps outside the Play Store). Data stays.
- The build publishes `apk.json` (build number, name, size, SHA-256) next to `LUNA-Ops.apk`. The APK is now rebuilt only when the app shell changes (`.github/workflows/android.yml` or the icon); web changes reach phones without a reinstall, as before.
- Admin > Android app updates: pause updates (kill switch), require the latest version (older apps show an Update screen until updated), and see which version each person last opened.
- Phones on an app from before version 21 see a one-time "Install the new Luna app once" banner.

## Version 21 (December 2026), phase 1

- **Offal standard v2** from the plant's "Standard vs Actual" sheet: 22 parts for Special Beef FC, Shoat and Veal, each with a standard per animal and a unit (kg, litre or pieces). Standards are versioned: every saved line keeps the standard and version it was judged against (`offal_entry` columns `unit`, `standard_version`), so past days do not change. Setup applies v2 once (Settings key `offalstd`) and logs each old → new value.
- Excel Offal Yield sheet shows the standard used, and lists litre/piece products in a separate table outside the kg totals.
- **Service customers** replaced by the agreed list of 16 (Settings key `v21cust`): matching names renamed with the same code, new ones added, all others switched off (never deleted). Customers now hold contact person, phone, email, address and notes; Admin can filter Active / Switched off / All.
- Dr. Robel's profile photo.
- After updating Code.gs: paste it, run `setup`, then Deploy > New version.

## Version 20 (December 2026), phase 1

- **Add products and species from the app.** Production and Reservation have "+ Add product" (name, kg or pieces, cattle or goat & sheep); Livestock Availability has "+ Add species". The new item appears in every form, report and Excel export, for Own, Export and Service. Codes are made automatically and never change, so history stays linked. Duplicate names are refused.
- **Service customers.** "+ New customer" next to the customer names in every form. Admin > Products, species & customers: search, rename, phone number, switch off. Codes (CUS-NNN) never change.
- **Roles (set once when you run setup).** Getamesay: Livestock Availability. Dr. Robel (Production Head): Reservation, Production, Offal Yield, Packing Material. Sinidu: Livestock Dispatch. Dr. Gebeyehu and Dr. Tekeste: Ante Mortem. Only the Forms cell of these people changes (and Sinidu's role title); anyone missing is added with a new PIN (see the Users tab). Every other user stays as they were. The changes are written to the Log tab.
- item_master has a new column `species_group` (CAT or SHG) for items added in the app.

- **Home: My tasks today** (phase 2): each person sees their forms as Done, Pending or Overdue and opens one in a tap. The full report has a search box.
- **Excel** (phase 3): new **By Species** sheet (Cattle and Goat & Sheep never added together, SUMIFS on a new species_group column of daily_entry) and **Outstanding & Compliance** (every form and day: responsible person, Done or Missing, who saved it and when, compliance % per form). item_master and customer_master now include species_group, phone and active.

- **Voice reminders** (phase 4): setup adds an hourly server trigger (remindTick). In working hours (Admin > Voice reminders: from, to, every 2 hours by default, Sunday optional) each person whose form for the day is still missing gets "Dear <name>, please update the required data for <forms>. Thank you." in their Luna inbox; the Android app shows it and speaks it aloud (Text-to-Speech; install the new APK). It stops by itself once the data is in. Every reminder, failure and escalation (to managers after N reminders) is in the Reminders tab. Needs Calls and notifications (Firebase) switched on.
- **Admin**: Team compliance (status today, last update, reminders, 7-day compliance %) and Daily closing (checks every form for the day, then moves the cut-off to it).

- **Lots and traceability** (phase 5): one lot per slaughter day and species (e.g. L261211-CAT), built from the forms with nothing extra to enter. The slaughter-day view shows each lot's chain (available → passed → reserved → produced → offal → dispatched) and what is still open; Excel has a Lots & Traceability sheet with produced − dispatched − losses per lot. The audit trail stays in the Log and History tabs (every save, correction and erase, with who and when).

Update: paste the new Code.gs in Apps Script, Run > setup, then Deploy > Manage deployments > Edit > New version.

## Version 19 (December 2026)

- **Offal Yield** form and report: pieces, actual kg and damage kg per offal product (veal trim meat, veal liver, veal
  heart, goat liver, goat heart). Standard kg = pieces × standard kg per piece; the app shows the difference, the yield
  and a status (Excellent ≥ 100%, Good ≥ 90%, Fair ≥ 75%, Poor below). Standards live in the `offal_master` sheet.
- **Packing Material** form and report: stockinet (goat-size pieces) and polysheet (metres) used per animal type and
  destination, against the standard of the packing statement. Standards live in the `pack_master` sheet.
- Pieces and animals are filled in from the day's production; each saved line keeps the standard it was judged against.
- Excel report: new **Offal Yield** and **Packing Material** sheets with formulas (SUMIFS summaries, yield and status
  formulas, conditional formatting) and native charts.
- New look: LUNA navy, white and electric blue, with the logo red kept for the brand stripe, alerts and damage.
- To give someone the new forms, add `offal` and/or `pack` to their Forms cell in the Users sheet.

## Status

In daily use. Planned next steps are cloud hosting for the bot, so it no longer depends on one computer, and
multi-language labels.

---

**Developed by Tadele B.** · For support, inquiries or further information: tadelebek@gmail.com
