# LUNA Ops style guide (Clean look)

Correction Release 2 (app version 22.0). The Clean look is the default on every phone. It changes presentation only:
data, forms, calculations and reports work exactly as before. The logos are not changed (the automatic tests check their
fingerprints). The same guide is in the app: **More > Style guide**. Older looks remain under **More > Theme**:
LUNA Earth, LUNA Earth dark and Classic.

## Principles

- Calm surfaces, with accents only where they mean something. **Olive and slate** are primary (buttons, the chosen tab, the chosen chip), **tan** is secondary (banners, eyebrows) and **rust** is for alerts only.
- Hairline separators: 0.5 px on high-density screens, 1 px otherwise. No gradients and no heavy shadows.
- One font family (Inter, falling back to the phone's system font). Numbers use tabular figures, so columns line up.
- Inset grouped lists: rows sit on a card with hairlines between them, and section labels in small capitals above.
- KPIs show a large number with a small label under it.

## Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| Surface | `#FBFBF9` | `#0E0F0D` | page background |
| Card | `#FFFFFF` | `#181917` | cards, sheets, rows |
| Text | `#111311` | `#F2F2EE` | primary text |
| Secondary text | Text at 70% | Text at 70% | sub lines, labels |
| Tertiary | Text at 55% | Text at 55% | light mode: icons (›) and disabled states only; dark mode: any text |
| Primary, olive | `#556B2F` | `#A9BE7A` | buttons, active tab, links |
| Primary, slate | `#2F3B45` | `#2B3239` | chosen chip / sub-tab |
| Secondary, tan | `#8C5E33` | `#D7B27F` | banners, eyebrows |
| Alert, rust | `#A4431F` | `#E58A63` | over use, errors, overdue |
| Status green | `#276C32` | `#7CC48A` | done, on standard |
| Status amber | `#8A5200` | `#F0B256` | pending, below standard |
| Hairline | Text at 12% | Text at 16% | separators, borders |

The packing items always keep their own colours (app, charts and Excel): large tailored stockinet `#556B2F`,
goat-size stockinet `#B07A3B`, polysheet `#3E6A8A`.

## Type scale

Sizes are in rem, so they grow with the phone's font size.

| Size | Style | Weight | Used for |
|---|---|---|---|
| 34 | Large title | 700 | page titles (Reports, Training, More …) |
| 28 | Title 1 | 700 | KPI numbers, greeting name, slaughter-day date |
| 22 | Title 2 | 700 | small KPI lines |
| 17 | Headline | 600 | list row titles, buttons, form titles |
| 17 | Body | 400 | text, inputs |
| 15 | Subhead | 400 | sub lines, notes, chips, table cells |
| 13 | Footnote | 500 | section labels, field labels, tab bar, pills, table headers |

## Navigation

The bottom bar has five tabs: **Today, Enter, Reports, Training, More**. Training is always there. Enter lists the
person's forms with Done / Pending / Overdue. More holds Team, Carcass stock, Admin (for admins), Service customers,
Theme, this Style guide and the profile (PIN, diagnostics, log out). Nothing was removed; Team, Stock and Admin moved
one tap down. "Enter" is hidden for people with no forms, and Reports for people without report access.

## Contrast (WCAG 2.1 AA)

Normal text needs 4.5:1. Icons and disabled controls need 3:1. The automatic tests recompute every ratio below on each
upload, and the build fails if any of them drops under its minimum.

### Light

| Pair | Ratio | Needs | Result |
|---|---|---|---|
| Text on surface | 18.02:1 | 4.5:1 | AA |
| Text on card | 18.67:1 | 4.5:1 | AA |
| Secondary 70% on surface | 6.85:1 | 4.5:1 | AA |
| Secondary 70% on card | 6.96:1 | 4.5:1 | AA |
| Tertiary 55% on surface | 4.08:1 | 3:1 (icons, disabled only) | AA |
| Tertiary 55% on card | 4.12:1 | 3:1 (icons, disabled only) | AA |
| Primary (olive) on surface | 5.74:1 | 4.5:1 | AA |
| Button text on primary | 5.95:1 | 4.5:1 | AA |
| White on slate (chosen chip) | 11.46:1 | 4.5:1 | AA |
| Secondary (tan) on surface | 5.38:1 | 4.5:1 | AA |
| Alert (rust) on surface | 5.96:1 | 4.5:1 | AA |
| Status green on surface | 6.18:1 | 4.5:1 | AA |
| Status amber on surface | 6.17:1 | 4.5:1 | AA |

### Dark

| Pair | Ratio | Needs | Result |
|---|---|---|---|
| Text on surface | 17.12:1 | 4.5:1 | AA |
| Text on card | 15.72:1 | 4.5:1 | AA |
| Secondary 70% on surface | 8.62:1 | 4.5:1 | AA |
| Secondary 70% on card | 8.19:1 | 4.5:1 | AA |
| Tertiary 55% on surface | 5.68:1 | 4.5:1 | AA |
| Tertiary 55% on card | 5.53:1 | 4.5:1 | AA |
| Primary (olive) on surface | 9.46:1 | 4.5:1 | AA |
| Button text on primary | 9.46:1 | 4.5:1 | AA |
| White on slate (chosen chip) | 12.98:1 | 4.5:1 | AA |
| Secondary (tan) on surface | 9.67:1 | 4.5:1 | AA |
| Alert (rust) on surface | 7.46:1 | 4.5:1 | AA |
| Status green on surface | 9.26:1 | 4.5:1 | AA |
| Status amber on surface | 10.26:1 | 4.5:1 | AA |

The one value under 4.5:1 is the light-mode **55% tertiary** (4.1:1). The app therefore uses it only for icons such
as the › chevron and for disabled states, and never for text. Placeholders use the 70% colour.

## Large text and right-to-left

- **200% font size.** Every screen was checked with all text doubled, the way Android's font-size setting scales the
  app's WebView: Today, Enter, Reports, Training, More, Style guide, Packing Material and Admin. Nothing runs off the
  screen. Rows, chips, KPI tiles and input groups wrap. Wide tables and the date strip scroll sideways inside their
  own box.
- **Right-to-left.** With `dir="rtl"` the same screens lay out mirrored, with no overflow: chevrons, back arrows,
  pills and labels flip to the right side. The app's languages today (English and Amharic) are left-to-right, so this
  is a readiness check only.
- **Known limit.** The page still sets `user-scalable=no`, as before, so pinch-zoom is off. The phone's font-size
  setting is the supported way to enlarge text.
