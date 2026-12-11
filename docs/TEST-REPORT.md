# Test report: Correction Release 2 (app and server 22.0)

Date: 11 Dec 2026. Every result below was produced in this release's working session. The automatic part runs again
on every upload (GitHub Actions, workflow *Tests*: `node tests/run.js`).

## 1. Automatic tests: 152 passed, 0 failed

| Area | Checks | What they prove |
|---|---|---|
| Shared module and build | 5 | `L` module identical in app and server; every script parses; versions match |
| Calculation self-test | 22 | Excel-style rounding, offal v2, units, lots, audit diff; **packing: one result per item, v1 split, odd count held, totals per item only, audit per item** |
| Server end-to-end | 21 | setup from an empty sheet, save every form, corrections audited, reasons switch, export, data quality (also with packing items), training |
| **D · Customer editing (Part A)** | 19 | rename needs a reason and keeps the code; every field saved; audit + history; non-admin blocked, request → approve applies; exact/phone duplicates blocked; near-duplicate needs force + reason; merge moves and adds up entries, rewrites daily_entry, keeps alias; bulk switch-off |
| **D · Packing per item (Part B)** | 22 | 3 items in master; old-app save stored per item; v2 save; pack_entry one row per line and item with formulas; odd old count refused; whole pieces; unknown item refused; correction audited per item; **per-item totals over daily, weekly, monthly, quarterly, yearly and custom periods match a hand count, with no figure across items** |
| **D · Guard test** | 3 | static scan of app and server: no packing total across items (`packTot(...)` result is never read as one quantity, no `.items.reduce(`); packTot has no top-level quantity; every item line carries exactly one item. Verified to fail when a cross-item total is planted |
| **D · Migration** | 9 | even old counts split (14 goat-size → 7 large); beef export split into large + polysheet; history keeps its standard version; odd count held as entered; pack_master standard halved for large; old JSON in History; old sheet kept as pack_entry_v1; new pack_entry per item; second setup changes nothing |
| **D · UI (Part C)** | 49 | Training is a permanent tab; ≤ 5 tabs; Team/Stock/Admin still reachable; Clean is default; 13 colour tokens match the CSS; surfaces/text/70%/55% as specified; type scale 34/28/22/17/17/15/13; **26 contrast ratios meet AA**; light 55% never used for text; no gradients; logos unchanged (fingerprints) |
| Permissions | 1 | a viewer cannot save |

Full list: run `TEST_LIST=1 node tests/run.js`.

## 2. Migration on a copy of real-shaped data

The v21 test spreadsheet (5 days of packing, 3 of them with an odd Special Beef count: 13, 15, 17) was run through
`setup`:

- 2 forms split per item and 3 lines held for review (Settings `packv2` = `{"docs":2,"quar":3}`).
- Data quality lists exactly those 3 lines.
- The old sheet was kept as `pack_entry_v1`.
- Every new `pack_entry` row holds exactly one item.
- Running setup a second time changed nothing.

## 3. Excel (Part D: one row per item per period)

Exports were made for one day, a week, a month and a quarter. Each one was recalculated in LibreOffice and compared
cell by cell with the values the app wrote: **0 differences in all 4 workbooks** (all 16 sheets, including
*Packing Material* and *Packing by Item*).

- In the weekly file, the *Packing Material* sheet has 28 detail rows and 28 unique day × line × item keys. Each row
  holds one item.
- *Packing by Item* has one row per item (STK-L, STK-G, PSH) and one row per item per day (week file) or per month
  (quarter file).

## 4. Screens (headless Chrome, 390 × 844)

| Check | Screens | Result |
|---|---|---|
| Packing form, held line, per-item totals, save | Packing Material | ✓ no errors |
| Dashboard per-item card, drill-down, compare-items chart, item filter, quarterly, yearly, full report | Reports | ✓ |
| Clean light and dark | Today, Enter, Reports, Training, More, Style guide, Packing, Admin | ✓ no page errors, no overflow |
| **200% text** (every text size doubled, like Android's font size setting) | same 8 screens | ✓ no horizontal overflow (wide tables and the date strip scroll inside their box) |
| **Right-to-left** (`dir=rtl`) | same 8 screens | ✓ no overflow, mirrored chevrons and labels |
| Customer request → approve, inline validation, unsaved-changes guard, undo, history | Customers, Admin | ✓ (Part A run) |

## 5. Known limits

- **Pinch-zoom.** The page still sets `user-scalable=no`, as in earlier versions, so pinch-zoom stays off. The
  phone's font size is the supported way to enlarge text.
- **55% tertiary.** In light mode it is 4.1:1, so it is used only for icons and disabled states, never for text.
- **Real phones.** The 200% and right-to-left checks ran in Chrome, not on a physical phone.
- **Server tests.** The Apps Script part is tested in a mock spreadsheet. The real deployment needs the manual steps
  in the changelog.
