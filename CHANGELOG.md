# Changelog

## 42.1
- Service slaughter plan (Tadele, Jan 1): where no service reservation is entered, the plan is the daily target, 1,000 goat & sheep and 45 cattle a day, times the days of the period, so variance and attainment show. A service reservation that is entered still counts as the plan. A note under the table says so.

## 42.0
- Every week in the app runs Friday to Thursday (Tadele, Jan 1): the weekly MD briefing and its email, the weekly management briefing, week charts, the MM "This week" period, packing week groups and the Excel Daily and Weekly sheets (company week number in place of the ISO week).
- The weekly email now goes on Fridays for the week Friday to Thursday just ended (it went on Mondays for Monday to Sunday). The email hold still applies.

## 41.3
- Opening the app reads each sheet once: the customer list was read 3 times and the item list twice per open (the switched-off items read them again). Applies with the ready copy off too.
- The ready copy also holds the support tickets, support messages, announcements, notice acknowledgments and actions, so with it on an open reads only Users (sign-in), Settings and Messages from Google (was 18 sheet reads). Support, notice and action changes mark the copy old, also the hourly escalation and a ticket marked as seen.
- Check now times one open both ways (from the sheet and with the ready copy), step by step.
- Includes 41.2.4 (Check now retries a step the network dropped).

## 41.2.4 (app only)
- Check now sends a step again, up to 2 more times, when the network drops it (a weak mobile signal), and keeps the results it already has on screen when a step still fails.

## 41.2.3
- Check now also shows where the time of one open goes on the server: each step (update check, master sheets, team list, sign-in, the Data sheet, the opening data, the notice, the support count, making the answer) and the ten slowest server parts, timed on the real data. Nothing is written. The ready copy stays as it was (off unless switched on).

## 41.2.2
- Check now makes a new ready copy of the sheets as they are at that moment before comparing (it used to reuse a copy made at an earlier check, which can be older than the sheet while the copy is switched off).
- The opening data of each user is built from the sheet and from the copy with the clock held still, so a new minute between the two no longer counts as a difference; a difference names the part that differs.

## 41.2.1
- Check now (Support dashboard, ready copy) runs in three short steps with progress (the sheets cell by cell, each user's opening data a few at a time, the timing of one open), and waits up to 3 minutes per step. In 41.2 it ran as one long request and the app gave up after 30 seconds ("Cannot reach the server").

## 41.2 (installed with the ready copy switched off)
- Server "ready copy": the seven sheets the app opens with (Data, Users and the five master sheets) are kept, exactly as Sheets returns them (dates included), compressed in the script cache in parts under the 100 KB limit, for 6 hours at most. Only opening the app (the team list and "ctx") reads it. Saves, corrections and admin changes still read and write the Google Sheet under the same lock as before, and any request that may have written marks the copy old, so the next open reads the sheet and makes a new copy. The Google Sheet itself is never changed by it.
- Safety: sign-in always reads the Users sheet (a PIN changed in the sheet works at once); an edit typed into one of the seven sheets marks the copy old (onEdit); a row added or removed outside the app is noticed by a row count check; a missing, broken or expired copy, or one too big for the cache, falls back to the sheet.
- Support dashboard (admin): "Speed · ready copy" with Check now (cell-by-cell comparison of the copy with the sheet, the opening data of every active user from both, and timings), Rebuild ready copy, and the on/off switch. Off by default.
- Tests: every request in the tests that changes one of the seven sheets must mark the copy old; the whole suite also runs with the ready copy on (RC_FORCE=1), on every upload.

## 41.0.2
- The goat picture is 70% smaller (560 KB instead of 1.9 MB) and is kept on the phone, so it no longer downloads again on every open. On a slow line the old picture often took longer than the app waited, and the goat never appeared.
- Notifications and the goat greeting ring with Tadele's Ting sound (luna-ting.mp3, trimmed to 3 seconds), at the volume chosen in the notification settings.
- On a weak signal the app opens from the copy saved on the phone after 3 seconds, instead of waiting for the whole page (1.3 MB) to download; the fresh page is saved for next time and new releases still come in by themselves.

## 41.0.1
- The goat now peeks in every time the app opens (it was once per browser session), as soon as no notice, form or panel is in the way. Its picture is fetched at once, so a slow connection has up to 30 seconds.
- The support panel's "Show the goat" button (bottom of the panel) brings it back at any time.
- The goat pops out of the LUNA button itself, fully on screen above it, and the button gives a small pop as it comes out.
- Ask LUNA now researches general questions on the open web from free sources (no account, no key, no cost): a short answer in the panel, and a full answer window with key points, sections, pictures, videos, related topics and LUNA best practices (hygiene, cold chain, HACCP, halal, animal welfare, inspection, safety, maintenance, waste, export, stock, customers, quality). Questions in Amharic search the Amharic encyclopedia.
- Ask LUNA does maths (percentages, averages, powers, roots), unit conversions (kg, lb, quintal, °C/°F, litres, hectares and more) and livestock sums: dressing percentage, carcass or live weight from a dressing %, cattle weight from heart girth and length, average daily gain and feed conversion ratio.
- Ask LUNA gives today's date and time, converts Gregorian and Ethiopian dates both ways, counts days between dates, and shows a month calendar with Ethiopian dates.
- Timers, alarms (also every day) and reminders ring on the phone with the LUNA chime, a vibration and a Stop / Snooze screen while LUNA OPS is open or in the background; missed ones show in the bell. Also a to-do list, day plans from your reminders and list, and step-by-step plans from the best practices that can be added to the list.
- Four more livestock topics: cattle fattening and feeding, sheep and goat management, livestock health and common diseases, buying and grading live animals. Full answers pool two more related articles and offer Search Google, Google Images and Videos buttons.
- Ask LUNA warns and answers nothing for questions that seek other people's confidential data or the company's records, sexual or adult content, or harm to people or animals, and gives caring guidance for self-harm.

## 41.0
- Support & Assistance Center: a LUNA button at the bottom right of every screen opens the help panel with Ask LUNA, Report an issue, My requests, Knowledge base, Suggestions & feedback, Announcements and Contact support.
- Each request is saved with an automatic reference number (TKT-, FBK-, MSG- with year, month and number), the person, role, screen and device. Screenshots are kept in the LUNA Media folder.
- Requests keep their full history (sheet SupMsgs): answers, internal notes, status, priority, category, assignment, escalation and rating.
- Support dashboard for the support team (the super admin, and anyone with "support" in the Forms column of Users): total, open, pending, resolved, overdue and escalated tickets, average resolution and first response time, satisfaction, priority and resolution time, recurring issues, tickets by category and screen, team performance, suggestions.
- Critical issues are escalated at once; open tickets past their time (Critical 4 h, High 24 h, Medium 3 days, Low 7 days) are escalated by the hourly server check.
- In-app alerts with an optional sound; no email is sent by the support center.
- A pop-out greeting: Tadele's male goat (his animation, background removed) peeks in from the bottom right corner with the LUNA chime, a short, clear notification sound, and says hello. Tapping the goat opens support; tapping the LUNA button plays one soft bell note. Sound and greeting can be switched off in the panel.
- Nothing else changes: existing forms, reports, data and permissions stay as they were.

## 40.0
- Important system notice (Tadele's Dec 26 text): shown full screen when the app opens until each person taps I Acknowledge and Understand; each acknowledgment is kept with user, name, date and time (sheet NoticeAck).
- Greeting by the phone's clock (Good Morning, Good Afternoon, Good Evening), on the login screen and with the name on Today.
- Countdown to the cloud hosting end date; from the day after, the status reads LOCAL SERVER ONLY. The page shows whether the app runs on the cloud or a local server.
- System notices page under More; the admin sees who has acknowledged and can edit the text and date, or ask everyone again.
- The app does not stop the hosting or delete any data.

## 39.0
- Weekly production entry: one total per company week, Friday to Thursday, per animal (goat, sheep, cattle, calf), for Own and each service customer, with plan and actual in heads and kg. Opens from the Production form and the briefing card.
- The week report under it: plan against actual, customers ranked by revenue, and the week's financials (service fees and by-products, own net margin, 7 days of processing and fixed cost, weekly net revenue). The weekly email carries the same section.

## 38.0
- One operational day: the plan of a day is the reservation of that same day (own and export carcass pieces, service pieces per customer and species). Plan & bookings and the ante mortem are no part of it. The next plan is the next day's reservation.
- Reservation fulfilment in the MD report: unfulfilled reservations and production above the reservation, per customer and species and per own product.
- Liver (veal, shoat, beef) on actual figures only: kg, rejected kg, acceptance rate, revenue; no standard, expected yield or grade.
- The service slaughter tracker (hot carcass weight per customer and species, Plan & bookings) is removed.
- Planning and production no longer check kg against the ante mortem or the livestock count.

## 37.1
- Own slaughter revenue and net margin: own meat at the transfer price less the livestock purchase cost per kg carcass, per product. Purchase costs are a new group in the price list, editable by the admin.
- Financials in the daily, weekly and monthly MD briefings, the management briefing, the app and the card: service revenue as before, own net margin, admin & overhead and manufacturing costs as before, daily net revenue.
- A product with no purchase cost is named and left out of the net margin. Estimated prices are marked as estimates.

## 37.0
- MD briefing keeps own and service apart: an own top line (reserved against produced, tons) and a service top line (heads and tons), each against its own plan.
- New Own slaughter section per product: reserved and produced kg, attainment, value at the saved prices. The financials section is now Service financials.
- The same split in the in-app MD briefing and the WhatsApp card. Goat carcass counts as goat and sheep.

## 36.8
- Email hold: with "hold" on in the email settings, the app sends no email at all until it is lifted.

## 36.7
- Without reservations, the MD top line gives the confirmed plan in heads per species against the heads slaughtered, and the tons produced.

## 36.6
- No daily email without the day's data: the daily reports and Send to MD wait until Production is entered.
- A day's actual processing and overhead cost can replace the standard daily cost.

## 36.5
- Every email subject ends with the app's name: "Daily briefing · date · LUNA Slaughterhouse App".

## 36.4
- Send to MD: on the daily MD briefing, the admin can send that day's Managing Director email at once, to the MD only.

## 36.3
- The MD card and email list each customer's plan, actual and attainment, then revenue.

## 36.2
- A day's reports set for a time can go to the Managing Director alone, leaving the management briefing unsent.

## 36.1
- The MD briefing, email and card open with a top line in tons: reserved (the plan) against carcass kg produced, and the customer furthest below its reservation.
- The next plan gives the next day's reserved tons as its plan.

## 36.0
- The Managing Director briefing shows service slaughter only against the confirmed plan, with no form coverage, reserved kg, no-plan or weekly by-product notes.
- Daily performance is now Daily net revenue.
- A confirmed plan can be saved as a day total for all service customers.
- Next plan: ante mortem heads with the service share in brackets, and the day's service reservations in tons per customer.
- The MD email lists customers ranked by revenue, with plan and slaughtered heads (shoat and cattle).
- New Card button: the briefing as one picture to save or share on WhatsApp, with customers ranked by revenue (plan, actual and revenue).

## 35.5
- When no slaughtered heads are entered for a service customer, its carcass pieces count as heads, so service fees, by-products and daily performance are not left at zero. The briefing says so.

## 35.4
- The daily reports go out at their time whether or not Production is entered; a day without production reads as none.

## 35.3
- Every reservation line, service included, is entered in pieces and kg. Fixes service reservations being refused with "enter the pieces too" when the form had no pieces box.
- Reservation against production is compared in pieces and in kg, one line for each unit, in the app and the Excel report.

## 35.2
- The briefings end with "Next plan" and the next day's date: the heads approved at ante mortem for that day, per species, own and service. Ante mortem is used only there, not in the report figures. It replaces the Tomorrow line in the app.

## 35.1
- A day's reports can go out at a set time (Settings "dailyAt"): from that time the hourly job sends the Managing Director's own email and the management briefing once Production is entered; with Production still missing at the end time, nothing is sent.

## 35.0
- Email footers hold only the company name on the left and the date on the right.
- Managing Director briefing (email and app), minimal: no dispatch or stock by species; carcass production in kg and the daily volume; Cost and Contribution wording; the own livestock line only when it has a cost; Tomorrow in place of Outlook.
- New Service economics section: service heads against a daily minimum, with fee and by-product revenue per head, what was earned, what the minimum would earn and the gap. The rates are kept in the Settings sheet, not in the code.
- The Managing Director briefing email goes to the Managing Director only; the rest of management keeps the full briefings.
- Reservation: own and export lines are entered in pieces and kg, both together, as production is.

## 34.2
- Admin, Emails and sender: "Copy the whole sender script, key inside" copies the sender script with the app's key already in it, so the key cannot go astray.
- When the sender refuses an email, the app now shows its exact reason (no key yet, wrong key with lengths, or not open to Anyone).
- The sender script ignores spaces around its key.

## 34.1
- Emails from tadele@tadelegroup.org: the sender web app address that a Google Workspace account gives (with /a/macros/<domain>/) is now accepted.
- The daily report that waits for Production is no longer dropped: a date saved in Settings stays plain text, and one Sheets turned into a date is read correctly.
- A test email that is held now says so in the app and the log, instead of "sent".

## 34.0
- Ante mortem is collected as data only and is no part of any report (Tadele): no ante mortem columns, rejections, held animals or "inspected / available" observations in the daily management briefing, the MD briefing (email and app) or the in-app reports; the Ante Mortem form stays as it is.
- The plan is the confirmed plan that Production enters (service slaughter tracker, Plan & bookings, now with an "Own & export (LUNA)" line); the actual is the heads Production slaughtered. Own and service alike.
- Production enters the heads slaughtered against the confirmed plan, with "Add a line" for animals not in the plan; ante mortem no longer limits the entry (its approval shows for information).
- Service performance in the briefings: per species and per customer the confirmed plan against the heads slaughtered, attainment, service fee revenue at the saved fees, by-product sales from Modjo local sales (per company week) and the total.
- No daily report is sent until Production has entered the day; the hourly job sends it once the day is entered (until 23:00).

## 33.1
- Emails can go out only from the admin's own Google Workspace address (Send through: My Google Workspace). The server hands each email to a small sender web app in that account, with a shared key kept in Settings (mailRelay). While the sender is not set up, or does not answer, the email is held and logged ("Email held"), never sent from the account that runs the server.

## 33.0
- Service slaughter tracker (production enters, the admin, production, the briefing readers and the Managing Director read):
  - Plan & bookings: planned, booked and confirmed heads per service customer, species (Goat, BH Sheep, HL Sheep, Cattle) and day.
  - Weigh carcasses: the hot carcass weight of every carcass, typed one by one (Enter adds) or pasted as a list; weights not saved yet stay on the phone. Each carcass shows the running total and the average so far.
  - Report for a day, a company week or a month: per species and per customer the carcasses weighed against confirmed, total, average, lightest and heaviest, with "What this means"; every carcass one tap away; Excel with a summary that counts from the per carcass sheet (COUNTIFS, SUMIFS).
  - A weight outside the range for the species is refused as a typing error; changing or taking out a saved carcass asks for the reason and is in Audit; species are never added together.
- New sheets svc_book and svc_hcw (the latest row counts; nothing is deleted).

## 32.0
- Managing Director briefing email: opens on a navy headline panel, then one card per species (heads slaughtered with the change, plan attainment as a coloured bar, meat produced, dispatched, stock and stock cover), the value of output and contribution as two cards, and "What this means" before the detail. Every earlier section and figure stays.
- The in-app briefing opens on the same navy headline panel.

## 31.0
- Finance and Modjo local sales are now separate departments: separate tabs, reports, Excel files, email sections and access.
- Cost entry works like the Finance Cost Register: pick a cost item, type the amount, and the element, behaviour and group fill in.
- The Finance report follows the Cost Summary sheet: operating cost, variable and fixed shares, capital spending, and cost by element with variable, fixed, share, previous week and year to date.
- The Cost items list matches the register; unused items were removed.

## 30.0
- Finance & sales: weekly cost entry by cost item (Finance Head) and weekly Modjo local sales entry by customer and product (Modjo Local Sales), with customers, products and selling prices kept by Modjo Local Sales and Admin.
- Company weeks run Friday to Thursday. Operating cost = manufacturing + period cost; capital spending is kept apart.
- Weekly report: key figures, a short "What this means" list, 8-week trend and full tables one tap away. Excel export with Summary, sales and cost sheets, live totals that follow filters.
- The weekly Managing Director briefing adds the last full company week of finance and Modjo sales.
- Look: the guilloche pattern is removed; Apple system colours and system fonts throughout.

## 29.0: a calm product-page look, a guilloche security background, short reports (18 Dec 2026)

- Look only, nothing that works changes. The 28.1 dashboard layout is replaced: a light grey page with white tiles and no shadows, large semibold headlines in the device's own font, one accent colour (LUNA blue), translucent top bars and a floating tab bar. Dark mode is true black with dark grey tiles.
- An original guilloche (security-print) pattern, made for LUNA as transparent PNGs, sits faintly behind the page header and the report headers. The old L-mark watermark is off in the LUNA look. The files are cached for offline use.
- Reports are shorter: the Managing Director briefing opens with the key figures per species and "What this means"; the full briefing is one tap away. The daily report and the material report do the same with "Show the full tables". Printing opens everything, and the Excel, share text and emails stay complete.

## 28.1: a dashboard layout in the style of meat industry ERP systems (18 Dec 2026)

- Look only, nothing that works changes. The Today page opens on a light page header with the greeting, the name and a live date line.
- Figures sit in tiles with a tinted square in the logo colours; status pills have a dot; section heads are small blue capitals.
- My tasks show as action tiles, two or three a row on tablets and computers, and the two slaughter day cards sit side by side.
- On a computer screen the bottom bar becomes a left sidebar with the LUNA logo.

## 28.0: the LUNA look and a new material report (18 Dec 2026)

- The app has a new default look, LUNA: white cards with soft shadows, rounded buttons and chips, calmer tables with a light grey header, and the logo's red, amber, green and blue stripe, in the company's navy and blue. Dark mode follows the same palette. The earlier looks stay in the theme menu.
- Material management Overview and Reports have a report header with the logo, key-figure cards with coloured accents, and navy section bars. Reports adds usage against standards with the cost of the target and of the use.
- The material report email follows the LUNA report layout and adds usage against standards, month to date.
- The material Excel has a navy header and the logo colour stripe.

## 27.0.1: the Managing Director briefing in the app matches the emailed one (15 Dec 2026)

- In the app, the Managing Director's briefing shows variance and attainment against plan, drops the rejected columns and the yield panel, and adds carcass production and dispatch by species and type. The private briefing is unchanged.

## 27.0: material management, the Managing Director briefing reworked, service forecast, master data history (15 Dec 2026)
- Material management (new Materials tab): items with categories, units, minimum, reorder and budget or standard levels; receipts with inspection, lot and expiry; issues, returns, write-offs, stock counts and opening balances; purchase requests from asked to received; supplier price lists with effective dates and the earlier prices kept. Every movement records who, department, date and time, item, quantity, unit, type, reference and approval. Nothing is deleted: items and prices are archived, movements are rejected or reversed with a reason. Reports and an Excel workbook reconcile opening to closing stock, with values only where a real price is saved.
- Ashenafi is added as MM Administration Head, with material management only.
- The daily management briefing has a Material management section (quantities only for managers without financials). The material report email stays off until an authorised user sets recipients and a schedule.
- Managing Director briefing: planned, slaughtered, variance and attainment per species, own and service apart; carcass production and dispatch by species and production type; a stock reconciliation from the chiller ledger; service slaughter economics, forecast against actual. Yield and ante mortem rejection are no longer in the Managing Director's copy (the other copies keep them).
- Service forecast (admin and the Managing Director): period, currency, planned heads, fee and charging basis per species, by-product rules. Nothing is assumed; missing inputs are listed. Every save is in the Audit with the reason. Excel gets Service forecast and Assumptions sheets with live formulas.
- Master data: packing materials and the packing standard per animal can be added, changed and switched off in the app. Products, species, offal products and packing keep a history with the old and new value; switching off asks first.
- A subtle watermark of the LUNA mark behind the app.
- Speed: the Settings sheet is read once per request instead of up to 10 times (20 to 14 sheet reads for the app start, measured in the test server).

## 26.0: remarks, liver performance, the daily management briefing, notifications, corrective actions (14 Dec 2026)
- Every data form has an optional Remarks box. Who wrote it and when are saved; an edit keeps the old text in History and the Audit sheet.
- Production has an optional Production Manager Remarks box, shown first to management on Today, in the briefing and in Excel.
- Post Mortem: liver inspection per species (goat, sheep, calf, bull): approved, partly trimmed, rejected, the reasons and observations. Inspected = approved + rejected. Rates come from the counts only, no standard. Livers are checked against the heads slaughtered.
- Reports: a Liver performance screen (rates per species, change against the days before, top reasons, day by day) and flags for an unusual rise in rejections.
- Exceptions and corrective actions: management records a problem, the responsible person, the action and a target date; the responsible person updates it; only management closes it. Every change is in the Audit sheet. Overdue actions are marked.
- The Daily Management Briefing replaces the LUNA daily summary email for managers (no financials). Tadele and Dr. Henok get it with financials. Seven sections: executive overview, species, inspection and food safety, offal, production management observations, critical observations, management attention. Continuous operation, no shifts.
- Notifications: a bell with history, read and unread, a popup with a short sound for the person responsible (pending forms, overdue forms, actions assigned, liver flags for management), sound on or off and volume. The voice reminders stay.
- Excel: sheets in the management order with a section column on Read me, the generation time and a validation status, and new Liver Inspection, Condemnation, Production Manager Remarks, Remarks & Exceptions and Corrective Actions sheets.

## 25.0: traceability from delivery to post mortem (14 Dec 2026)
- Livestock: a new Deliveries received section, one line per truck, species and supplier, with supplier address, origin and truck. Each delivery gets its own lot number (R + date + number, e.g. R261210-01), never reused. Availability stays as before and old days without deliveries stay valid.
- Blocked and logged: a species that does not match its line (own or a service customer), no truck, no supplier for own animals, zero heads, or the same truck and supplier twice. A change to a saved delivery asks for a reason and is kept in History and the Audit sheet. More received than available is flagged.
- The delivery lots show on Ante Mortem, Production, Post Mortem and in the lots list, under the slaughter lot they feed.
- Ante Mortem: optional observations, clinical findings and treatment per line.
- Reports: a Reconciliation screen (received, inspected, approved, held, rejected, slaughtered, remaining approved, post mortem done, outstanding), filtered by species, own or service customer, supplier, lot or truck, and status. Goat & sheep and cattle are always shown apart.
- Excel: new Receiving, Reconciliation and Post Mortem sheets, with a summary per species.

## 24.0: ante mortem is the plan, slaughtered heads, Post Mortem (14 Dec 2026)
- Ante Mortem: a Held box (with the reason). Inspected = approved + held + rejected. A vet releases held animals by correcting the entry, with a reason.
- Production: the plan is the heads approved at ante mortem. Heads slaughtered are entered per lot line (own and export, or each service customer, per species), in one or more batches. Never more than approved; held and rejected animals cannot be slaughtered; nothing before ante mortem.
- New Post Mortem form for Dr. Tekeste and Dr. Gebeyehu: carcasses passed, condemned whole or partly (kg trimmed), the cause of each, organs condemned and a hygiene note. Passed + condemned must equal slaughtered; the slaughtered count is never changed by it.
- A correction of Ante Mortem, Production or Post Mortem asks for a reason; the old entry stays in History and old and new values in the Audit sheet. An approval lowered below what was slaughtered is flagged for review, never reversed.
- Kg per slaughtered head is checked for cattle too, against the usual range per species.
- Alerts, lots and the briefings read slaughtered heads and post mortem. Days saved before 24.0 keep their old reading.

## 23.0: the same briefing for Tadele and Dr. Henok (14 Dec 2026)

- **Private daily and weekly briefing:** Tadele and Dr. Henok (the briefing users) now get the same report as the Managing Director, titled "Daily briefing" and "Weekly briefing" with no Managing Director title. In the app, "Your briefing" and the More rows open it; the old briefing note is replaced.
- **By email:** daily at 18:00 and weekly on Monday at 07:00, when those are switched on in Admin. The monthly stays for the Managing Director only. Nobody gets it twice.
- **Admin:** Emails and sender lists who gets the private briefing and names anyone with no email in the Users sheet. The test email is titled for the person who asks.

## 22.9: Managing Director briefing, shorter (14 Dec 2026)

- **Key findings:** cut to three short lines that are always there (slaughter against plan, service, value of output) and at most two serious issues, red first. One sentence each, no explanations.
- **Slaughter, planned against actual:** own and service are now separate, each against its own plan, for goat & sheep and for cattle (species still never added together). The table has Own and Service rows under each species, with planned, slaughtered, % of plan and rejected.
- **Charts:** per species, own and service bars side by side with a navy mark at the planned number; the value sits above the mark.
- Same in the app, the email and the shared text.

## 22.8: Managing Director briefing by species, item by item (14 Dec 2026)
- **By species, never added together:** animals slaughtered, meat produced, meat dispatched and stock at the end are
  shown for goat & sheep and for cattle apart (cards, tables, charts, emails). Meat is also listed per product
  (mutton, goat meat, veal, special beef, service). Service share and production against reservation per species.
- **What the Managing Director sees:** planned (Livestock Availability of the day before) against slaughtered
  (Ante Mortem) per species; service slaughter in heads per species with a summary and a line per customer
  (planned, slaughtered, rejected, kg); then output, yield, financials, findings and tomorrow's plan.
- **Offal and by-products item by item:** yield against each item's own standard, damage per item, and value per item
  at its own price; only ETB are added. Damaged or condemned offal is named in the findings.
- **Yield and performance:** carcass weight per product (a calf is not a bull), ante mortem rejection per species,
  value per carcass per product; where the change in kg came from, per product.
- **Charts** redrawn in the LUNA report style: navy title bars, value labels, gridlines, past periods tinted.
- **Emails** now come from "LUNA Slaughterhouse App". Plainer words throughout (no "at a glance").
- The daily briefing note gives ante mortem per species.

## 22.7: Managing Director briefings with financials, own sender address (14 Dec 2026)
- **Managing Director briefing** (daily, weekly, monthly) on the Today screen and in More, for anyone with Reports
  access whose role is Managing Director, General Manager or CEO (or listed in Admin). Written like an economist:
  output split into "more or fewer animals" and "heavier or lighter carcasses" per species, own against service mix,
  plan attainment, ante mortem losses in kg, stock cover in days, and how complete the data is. Charts with values:
  output and dispatch, animals per species, carcass weight per head, value of output. Share and Print.
- **Financials:** value of output at the saved prices (own meat at the transfer price, export, service fees per
  animal, offal per item, only ETB added), value per animal and per kg, estimated processing and fixed cost, and the
  contribution (before own livestock cost until Finance gives it). Not valued items are named.
- **Price list** (More > Price list, and Admin): every price with its source and date, flagged when missing, to
  confirm or an estimate. The admin can change them (saved on the server, Settings `prices`).
- **Emails:** sender name and reply-to for every system email; optional Brevo so emails come from an own address
  (for example reports@lunafarmexport.com); the key stays on the server. MD briefings by email (daily 18:00, weekly
  Monday 07:00, monthly on the 1st 07:00), all off until the admin switches them on; "Send me a test" in Admin.

## 22.6.1: simple briefings (11 Dec 2026)
- The daily and weekly briefings are now a few plain sentences: animals passed and rejected, production against
  the reservation, dispatch and stock; offal yield per item and packing; forms not sent. Then Dr. Robel's note in
  its own layout, and a short "To follow up" list. Share gives the same text. (App only; no server change.)

## 22.6: Dr. Robel's note in the plant's own layout (11 Dec 2026)
- The note now reads exactly like the message the plant sends: the date (11/12/26), **Export** with numbered
  customers, lots 1.1 / 1.2 when a customer has more than one, "2 pcs local 12.4 kg" deducted and an automatic
  **Net** (with "(Goat and Mutton)" when species are mixed), then **FC** (Mutton, Veal, Beef lines), then **Challenges**.
- Entry is simpler: Export customers with Lot and Line buttons, one FC block, challenges. The export-kg split, the
  remarks box and the overall totals are gone from the note (older notes that have them still read correctly).

## 22.5: Dr. Robel's note on every server, briefings as a management meeting (11 Dec 2026)
- **Cause found:** the management note needs a server on 22.3 or newer, and the live server is older, so the app
  hid the note from Dr. Robel. Now the note works on the current server: on save it is sent as private messages to
  Tadele and Dr. Henok (not shown in the team chat) and their daily and weekly briefings read it from there. Once the
  server is updated it copies those notes into the MgmtNotes sheet once (Settings `mnmsg`) and works as before.
- **Briefings laid out like a management meeting** (daily and weekly): meeting details and agenda; 1 follow-up on the
  last meeting's actions (done, still open, no new figures) and challenges; 2 KPIs against the period before;
  3 operations (livestock and ante mortem, production per product, Dr. Robel's dispatch note); 4 quality and yield
  (offal and packing, each item on its own); 5 compliance; 6 challenges and issues (Dr. Robel's challenges,
  off-standard figures, data quality); 7 decisions needed; 8 action items with owner and due date; 9 next meeting.
  Share and Print give the same structure as text.

## 22.4: Production corrections and a clearer Excel (11 Dec 2026)
- **Kitchen removed from Production:** Own production is entered for Fresh Corner only. A Kitchen line that already
  holds numbers (older entries or a Kitchen reservation) still shows, so nothing is lost. Reservation is unchanged.
- **Products can be edited in the app** (More > Products, or "Edit products" in the Reservation, Production and Offal
  forms) by Dr. Robel and the Admin: rename, add, switch off. Reservation and Production share one product list, so a
  change shows in both forms, the reports and Excel. Offal products: name, animal, standard per animal, unit and status;
  a new standard applies from now on and saved lines keep the standard they were judged against. Codes never change, so
  history stays readable. Server actions `masterItem` (production team may rename or switch off) and `masterOffal`.
- **Excel standardized:** a new first sheet "Read me" lists every sheet (with links), what it answers and its units,
  and explains the colours. Every report header has the unit in brackets, e.g. "Reserved (kg)", "Rejected (%)",
  "Available (hd)". Sheets are ordered summary, detail, then raw data, with tab colours (red guide, navy summary,
  blue detail, grey data) and a "Read me" link on every sheet. Sheet names and formulas are unchanged.

## 22.3.3: turning seal (11 Dec 2026)
- The company name now turns slowly around the logo (the logo stays still; no movement when the phone asks for reduced motion). Each letter is placed on its own, so it shows on every phone and computer.

## 22.3.2: round seal (11 Dec 2026)
- The small logo now has "LUNA EXPORT SLAUGHTERHOUSE PLC" around it in a circle (sign-in screen and the Today header), light and dark. The logo itself is unchanged.

## 22.3.1: fix (11 Dec 2026)
- Fixed "name is not a function" in the daily briefing when someone had not sent a form.

## 22.3: Dr. Robel's daily management note (11 Dec 2026)
- **Daily management note** (Today and More, for Dr. Robel; Settings `mnoteUsers`, the Admin can also write):
  per customer (Export or Local/FC), pieces and kg per product, "of which export kg" for a split like Luna's,
  local goat / reject rows deducted to a net, **daily challenges** as a list, and remarks. One note per day; saving
  again replaces it (the old one stays in the Log). Sheet `MgmtNotes`.
- Totals: net pieces and kg per species (goat, mutton, beef, veal); overall weight gross, deductions and net, so a
  local animal already inside a customer's weight is not counted twice.
- Shown in the private daily briefing note and in the weekly meeting report (each day, plus the week's totals).

## 22.2: Ante mortem cases and Dr. Gebeyehu's access (11 Dec 2026)
- **Rejected animals:** "Pregnant" is no longer a case. Several cases can be entered at once, each with its own
  number of heads (they must add up to the rejected heads). "Other" is typed freely and can be added more than once.
  Old records keep their reason (also "Pregnant") and still read correctly. The full report lists rejections per case.
- **Dr. Gebeyehu** enters Ante Mortem only. The server applies it once (Settings `v23roles`): his Users row gets
  Forms = am and Admin = no. The server refuses any other form from him.

## 22.1.1: briefings before the server step (11 Dec 2026)
- Tadele and Dr. Henok see the daily and weekly briefings even while the server is still on 22.0: the app builds them
  from the report data they can already open. Data quality and change requests are added once the server is on 22.1,
  and from then on the server checks who may open them.
- The Admin sees a "Server update needed (once)" banner on Today while the server is older than the app.

## 22.1: Online updates, offal per item, private briefings (11 Dec 2026)

### Online updates (no download, no reinstall)
- **Apps (web, Android, Windows).** All three open the live web app. The page is always fetched fresh
  (`cache: "no-store"` in `sw.js`), and the app checks `version.json` every 5 minutes and whenever it comes back to
  the screen. When a new release is out it reloads itself, but never in the middle of a form: it waits until the
  form is closed.
- **Server.** `serverAutoUpdate` runs every hour: it reads `Code.gs` from GitHub, and if the version is newer it puts
  the code into the Apps Script project with the Apps Script API, makes a new version and moves the **same**
  deployment to it, so the server address in every app stays the same. Admin > Online updates shows the last check
  and has **Update the server now**. A download that does not look like the LUNA server is never installed.
- **Migrations run by themselves.** The first request after new server code runs the one-time migrations (what
  "Run setup" did) under a lock, and records `setupv`. Running setup by hand still works and changes nothing extra.
- **One-time steps (once, ever):** paste `Code.gs` and `appsscript.json` (Project Settings > Show "appsscript.json"),
  switch on the Apps Script API at script.google.com/home/usersettings, Run > setup and allow the new permissions,
  then Deploy > Manage deployments > edit > New version. After that, releases arrive online.
- **What can never be online:** a change to the Android shell itself (its Java code, icon, permissions) is a new
  APK; Android always asks for one Install tap, and the in-app updater offers it. A change to the Windows shell
  installs itself silently when the app is closed. Content changes (everything in the app) need neither.

### Offal: every item on its own
- `L.offalTot` now returns **per product only** (`{items, list, n}`). There is no combined offal kg or yield anywhere.
- Dashboard: the combined "Offal yield" tile is replaced by **Offal yield per item**: a bar per product (actual ÷
  its own standard, line at 100%), and each item opens to its trend per day/week/month and its lines.
- Insights: one line per product below 90%, and the products at or above 90% listed by name.
- Full report, Today card, offal form total and save summary: per product, no total row.
- Excel *Offal Yield*: total row removed; "Summary per product"; "Yield per day, each product on its own" (a
  SUMIFS matrix); chart "Yield per product". Lots count offal items recorded instead of adding kg.
- Guard test: the build fails if any code reads a whole `offalTot` result as one quantity.

### Private briefings (Tadele and Dr. Henok only)
- **Daily briefing note:** key numbers against the day before, offal per item, packing per item, forms not sent,
  exceptions, data quality, decisions needed.
- **Weekly briefing meeting report:** the week against the week before, production per product, offal and packing
  per item, compliance per person, exceptions and data quality, a meeting agenda and proposed actions.
- On the Today screen and under More, with Share and Print. The server answers only the people in Settings
  `briefUsers` (default `tadele,henok`); the Admin can change the list in Admin > Online updates.


## 22.0: Correction Release 2 (11 Dec 2026)

Server: paste the new `Code.gs` into Apps Script, **Run > setup** once, then **Deploy > Manage deployments > New version**.
Setup runs the migrations below once each (guarded by Settings keys). Running it again changes nothing.

### A. Customers: admin editing with a review queue (21.6)
- **Who can edit.** Only the Admin edits an existing service customer. Everyone else opens the customer and sends a
  **change request**, which lands in Admin > Change requests to approve or reject. Adding a new customer works as
  before.
- **Fields.** Every field can be edited: name, contact person, phone(s), email, address, region, notes, active.
- **Inline checks.** Name 2 to 50 characters, a valid email, and each phone 9 to 15 digits.
- **Duplicates.** An exact duplicate of a name, a phone (same last 9 digits) or an email is blocked. A near-duplicate
  name needs an override with a reason.
- **Rename.** A rename keeps the customer code, and the old name is kept as an alias, which search still finds.
- **Reasons.** Changing the name or the active status needs a reason.
- **Audit.** Every change is written to the Audit sheet as old → new, with who made it, when and why. The customer
  screen shows it under **View history**.
- **Unsaved changes.** Leaving the screen with unsaved changes asks first, and **Undo** right after a save puts the
  old values back.
- **Merge.** A merge moves all entries to the customer that stays. Lines of the same product are added up, the
  daily_entry rows are rewritten, and the merged customer is switched off with a pointer and an alias.
- **Bulk actions.** "Select several" switches customers off or on in bulk (with a reason) and exports the selected
  ones as a CSV file.
- **No hard delete,** as before.
- **Schema.** `customer_master` gains `region`, `aliases` and `merged_into`, and a new `Requests` sheet is added.
  Old rows stay valid.

### B. Packing materials as separate items (21.7)
- **Three items.** Large tailored stockinet (pcs), goat-size stockinet (pcs) and polysheet (m) are now separate
  items in a new `pack_item_master` sheet. Each one is stored, calculated, summarised and reported on its own, and
  they are never added together.
- **Entry form.** There is one box per item, with a live "used of standard" result, difference, difference % and
  status for each item. A remark is still needed when an item is more than 25% over its standard.
- **Standards.** `pack_master` gains `stockinet_item` and `standard_version`. Version 2 counts the standard per
  animal in the item's own pieces:
  - Special Beef FC: 4 large
  - Beef export: 8 large + 6.8 m polysheet
  - Veal: 2 goat-size
  - Shoat: 1 goat-size
  - Version 1 counted every stockinet in goat-size pieces, so large stockinets were counted twice.
- **Migration** (Settings `packv2`):
  - Every saved Packing Material form is split per item, and the old version is kept in History.
  - A line whose old goat-size count can't be split into large stockinets (an odd number) is left exactly as entered
    and **held for review**. It is listed in Admin > Data quality and not counted until it is entered again.
  - The old `pack_entry` sheet is kept as `pack_entry_v1`, and the new `pack_entry` has one row per day, line and
    item, with formulas.
- **Older apps.** A save from a phone that hasn't updated yet (old format) is still accepted and split per item. If it
  can't be split, it is refused with a clear message.
- **Reports.**
  - New **Quarterly** and **Yearly** periods, and a custom range of up to a year (the server limit is now 366 days).
  - A **Packing item** filter.
  - A per-item packing card: tap an item to see its lines.
  - A **compare-items** chart: each item's use as a % of its own standard per day, week or month, with one fixed
    colour per item.
  - Insights per item.
  - The slaughter-day card shows each item.
  - The "Stockinet" KPI, which used to add two different items, is gone.
- **Excel.**
  - The *Packing Material* sheet has one row per day, line and item, with the item's colour.
  - A new *Packing by Item* summary sheet holds totals per item (SUMIFS by item code), one row per item per day, week
    or month with a trend column, a compare-items chart and a difference % chart.
  - Any total is per item only. The Excel follows the report filters.
- **Guard.** An automatic test fails the build if any code adds packing items together.

### C. Clean look (22.0), presentation only
- **New default look.** Surfaces #FBFBF9 / #0E0F0D, text #111311 / #F2F2EE, secondary text at 70% and 55%.
  Olive and slate are primary, tan is secondary and rust is for alerts.
- **Style.** Hairlines instead of shadows, no gradients and one font. The type scale is 34/28/22/17/17/15/13 in rem,
  with tabular numbers, inset grouped lists, and KPIs as a large number with a small label.
- **Bottom bar.** It is reduced to **Today, Enter, Reports, Training, More**, and **Training** is a permanent tab.
  Enter lists your forms. More holds Team, Carcass stock, Admin, Service customers, Theme, the Style guide and your
  profile. Nothing was removed.
- **Style guide.** There is an in-app **Style guide** (More > Style guide) and `docs/STYLE-GUIDE.md`, both with the
  tokens and a WCAG AA contrast table.
- **Accessibility checks.** Checked at 200% text, in dark mode and in right-to-left layout.
- **Older looks.** LUNA Earth, LUNA Earth dark and Classic are still in More > Theme.
- **Logos** are unchanged, and a test checks their fingerprints.

### D/E. Tests and documents
- The automatic tests grew from 63 to 152 (see `docs/TEST-REPORT.md`). They run on every upload in GitHub Actions.
- New files: this changelog, `docs/STYLE-GUIDE.md` and `docs/TEST-REPORT.md`.

## Earlier versions
- **v21** (11 Dec 2026): offal standard version 2, the 16-customer list, the in-app APK updater, data quality and
  audit, the LUNA Earth theme and dark mode, report filters and drill-down, and the Training Center.
- **v20:** products and species editable in the app, role changes, the My tasks home, Excel by species, voice
  reminders, daily closing, and lots and traceability.
- **v19:** the Offal Yield and Packing Material forms, and the navy, white and electric-blue look.
