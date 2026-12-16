# BaZi algorithm reference

Everything the CLI reports comes from `scripts/engine/*.js`. This file records the rules,
formulas, conventions and known limits so answers can be explained and audited.

## 1. Pipeline (`BaZi.calculateBazi(input)`)

```
clock time at birthplace (year, month, day, hour, minute)
  + UTC offset in effect at birth (standard offset + DST hours)  →  UTC
  → true solar time = clock + 4 × (longitude − effectiveOffset × 15) min + equation of time
  → hour branch from true solar time (2-hour periods)
  → late Zi check: true solar time ≥ 23:00 → day pillar advances to the next day
  → day pillar from Julian Day Number
  → year pillar: changes at 立春 (solar longitude 315°), not lunar new year
  → month pillar: 12 "jie" (节) solar terms define the month branch; 五虎遁 gives the stem
  → hour pillar: 五鼠遁 from the (possibly advanced) day stem and the hour branch
  → luck pillars: direction from year-stem polarity × gender; start age from days to jie ÷ 3
```

## 2. Key formulas and anchors

| Rule | Implementation |
|---|---|
| Day pillar | `SIXTY_JIAZI[(JDN + 49) % 60]` where `Solar.gregorianToJDN(y,m,d)` is the 0h-based integer. Equivalent to the common `(JDN+50)%60` with a 1-based JDN — do not "fix" the constant. |
| Anchor 1 | 1949-10-01 → 甲子 |
| Anchor 2 | 1978-03-20 → 辛巳 |
| Anchor 3 | 1900-01-31 → 甲辰 |
| JDN anchors | 1970-01-01 = 2440588, 2000-01-01 = 2451545, 2020-01-01 = 2458850 |
| True solar time | `clock + 4·(lng − effTz·15) + EoT(doy)`; EoT is Spencer (1971), ≈ ±1 min |
| Hour branches | 子 23:00–00:59, 丑 01:00–02:59, … 亥 21:00–22:59 (on true solar time) |
| Late Zi (晚子时) | true solar time ≥ 23:00 → day pillar = next day, hour stem via next day's stem. Early Zi (00:00–00:59) does NOT advance. |
| Year pillar | solar longitude ≥ 315° (立春) → current Gregorian year, else previous year |
| Month pillar | branch from the most recent 节; stem by 五虎遁 from year stem |
| Hour pillar | 五鼠遁 from day stem: 甲己→甲子, 乙庚→丙子, 丙辛→戊子, 丁壬→庚子, 戊癸→壬子 |
| Southern hemisphere | latitude < 0 → month branch takes its 六冲 opposite; `recalc` (default) recomputes month stem, `keep` keeps the northern stem. The month-start jie is also swapped so luck start stays consistent. |
| Solar terms | Meeus apparent solar longitude + bisection; calibrated within ±5 min against almanac values (see `SOLAR_TERM_CALIBRATION` in `solar.js`) |

## 3. Ten gods (十神)

`getShiShen(dayGan, otherGan)` compares five-element relationship and yin/yang parity:

| Relationship to day master | Same polarity | Opposite polarity |
|---|---|---|
| Same element | 比肩 (The Peer) | 劫财 (The Challenger) |
| I generate (我生) | 食神 (The Muse) | 伤官 (The Maverick) |
| I control (我克) | 偏财 (The Explorer) | 正财 (The Steward) |
| Controls me (克我) | 七杀 (The Edge) | 正官 (The Order Keeper) |
| Generates me (生我) | 偏印 (The Sage) | 正印 (The Safe Base) |

Hidden stems (藏干) per branch: 子 癸 · 丑 己癸辛 · 寅 甲丙戊 · 卯 乙 · 辰 戊乙癸 · 巳 丙庚戊 · 午 丁己 · 未 己丁乙 · 申 庚壬戊 · 酉 辛 · 戌 戊辛丁 · 亥 壬甲.

## 4. Five-element weights and strength

- Each stem: **4**.
- Each branch hidden stem: **3** (main/本气), **2** (middle/中气), **1** (residual/余气).
- `wuXingScore` sums these per element.
- Help = ten gods 正印/偏印/比肩/劫财; Drain = 食神/伤官/正财/偏财/正官/七杀.
- `strengthRatio = help / (help + drain)`:
  - `> 0.55` → `strong` (身强)
  - `< 0.45` → `weak` (身弱)
  - otherwise → `balanced` (中和)
- Favorable elements (喜用): weak → elements of 印/比劫 present in the chart; strong → elements of 食伤/财/官杀 present. **Known model behavior:** for `balanced` charts both branches run, so favorable elements usually expand to all five elements present in the chart. This is intentional and shared with the original product — do not silently change it.
- If fewer than 2 favorable elements are found, the engine appends the element the day master generates and the element it controls.

## 5. Luck pillars (大运)

- Direction: yang year stem + male, or yin year stem + female → forward; otherwise backward.
- `startAge = days between birth and the month-start jie ÷ 3` (classical 3-days-per-year rule; approximate to 0.1 yr).
- Eight pillars by default, each advancing the month pillar one step in the luck direction, 10 years each.
- `--liunian YYYY` reports `yearGanZhi(year)` (simple `(year−4)` mapping) and its ten god against the day master.

## 6. DST

- With `--city`, the city's `dstZone` feeds `Dst.detectDst({zone, year, month, day})`, which reads a historical rule table (US, EU, AU states, NZ, MX, BR, IR, RU, EG, CN 1986–1991, etc.) and returns `hours` (0/1) plus a confidence. `hours: null` means "rules varied that year" — the CLI then assumes 0h and adds a note.
- With `--tz/--lng/--lat`, the offset you pass is taken as the offset **in effect at birth**; no DST detection is attempted.
- Coordinate fallback (`Dst.detectDst({lng, lat, ...})`) exists in the engine for places without a zone code.

## 7. Output shape (`--json`)

The JSON is the engine result plus derived fields:

- `input` — date, time, `timeUnknown`, `effectiveUtcOffset`, longitude, latitude, gender, `southMonthMode`
- `location` — matched city + standard tz + `dst` detection (or `null`)
- `utc`, `jdn`, `trueSolarMin`, `trueSolarTime`, `isLateZi`, `hourZhi`
- `trueSolar` — `{time, deltaMinutes, hourBranch, lateZiRollover}`
- `yearPillar`, `monthPillar`, `dayPillar`, `hourPillar`, `dayGan`
- `pillars` (engine) and `pillarsOut` (enriched: pinyin, ten gods + English re-skin, hidden stems)
- `wuXingScore`, `strength`, `strengthRatio`, `favorableElems`, `daYunDir`, `startAge`, `south`, `southMonthMode`
- `dayMaster` — gan, pinyin, element, yin/yang, strength, ratio, favorable elements
- `luckPillars` — 8 entries `{gan, zhi, pillar, ganShiShen, ageStart, ageEnd, yearStart, yearEnd}` or `null`
- `liunian` — `{year, pillar, ganShiShen}` or `null`
- `solarTerms` — `springUTC` (JD), `monthStartJD`, `monthStartUTC`
- `notes` — human-readable caveats (unknown time, missing gender, DST uncertainty)

## 8. Known limits

- **起运 age** is the classical approximation, not an exact jie-to-jie boundary calculation.
- **Equation of time** is an approximation (±1 min). Births within a few minutes of 23:00, 00:00 or a solar-term boundary can shift a pillar between conventions/sources — say so.
- **Lunar calendar** (`lunar.js`) covers 1900–2099 by table, with an astronomical fallback; it is not used for the pillars themselves (pillars are solar-term based) but is available in the engine.
- **City table** has 61 cities. Outside it, supply coordinates; historical timezone borders are not modeled beyond the DST rule table.
- The engine has no timezone database: `--city` uses the city's standard offset stored in `cities.js`, not the IANA zone.
