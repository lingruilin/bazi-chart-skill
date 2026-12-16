# bazi-chart-skill

A [Claude Code](https://claude.com/claude-code) / agent skill that computes a **BaZi (Four Pillars of Destiny, 四柱八字) chart** deterministically from a birth date, clock time and place — and explains how each pillar is derived.

- Pure JavaScript, **zero dependencies**, Node.js ≥ 18.
- Astronomical solar-term engine (Meeus apparent solar longitude), true solar time, late-Zi (晚子时) day rollover, southern-hemisphere month handling, historical DST rules for 36 zones, 61 cities.
- Outputs Markdown for people and JSON for programs.
- Extracted from the calculation engine behind [Windrose (getwindrose.com)](https://getwindrose.com).

> This is a calendar/astronomy tool. It does not predict anything and is not medical, legal or financial advice.

## What it computes

| Output | Notes |
|---|---|
| Four pillars 四柱 | year / month / day / hour, each a stem-branch pair |
| Ten gods 十神 | for every stem and hidden stem, against the day master |
| Hidden stems 藏干 | main / middle / residual with weights |
| Five-element scores 五行 | stems 4, hidden stems 3 / 2 / 1 |
| Day-master strength 身强弱 | strong / balanced / weak from `help / (help + drain)` |
| Favorable elements 喜用 | by strength rule |
| Luck pillars 大运 | 8 decades, direction from year polarity × gender, approximate start age |
| Annual pillar 流年 | optional `--liunian YYYY` |
| Context | UTC time, true solar time, hour branch, late-Zi rollover, month-start jie |

## Install as a Claude Code skill

```bash
# clone straight into your personal skills directory
git clone https://github.com/lingruilin/bazi-chart-skill.git ~/.claude/skills/bazi-chart
```

On Windows (PowerShell):

```powershell
git clone https://github.com/lingruilin/bazi-chart-skill.git "$HOME\.claude\skills\bazi-chart"
```

No clone? Copy this folder to `~/.claude/skills/bazi-chart` — that is all Claude Code needs; `SKILL.md` sits at the folder root.

## Use the CLI directly

```bash
node scripts/bazi.mjs --date 1990-06-15 --time 10:00 --city "New York" --gender female
```

```
# BaZi Chart (四柱排盘)

**Birth (clock time):** 1990-06-15 10:00
**Location:** New York / 纽约, United States — 40.7128°N, 74.0060°W
**UTC offset in effect:** UTC−04:00 (standard UTC−5, DST +1h, conf high)
**UTC time:** 1990-06-15 14:00
**True solar time (真太阳时):** 09:04 (clock −56 min) → hour branch 巳
**Late Zi (晚子时) day rollover:** no

## Four Pillars (四柱)

| | Year 年 | Month 月 | Day 日 | Hour 时 |
|---|---|---|---|---|
| **Pillar** | **庚午** | **壬午** | **辛亥** | **癸巳** |
...
```

More examples:

```bash
# JSON output
node scripts/bazi.mjs --date 1978-03-20 --time 03:30 --city 上海 --gender male --json

# coordinates instead of a city (--tz is the offset in effect at birth, DST included)
node scripts/bazi.mjs --date 1995-08-08 --time 14:20 --tz 8 --lng 121.47 --lat 31.23 --gender male

# search the city table
node scripts/bazi.mjs --find-city "York"

# extra: annual pillar for a given year
node scripts/bazi.mjs --date 1990-06-15 --time 10:00 --city "New York" --gender female --liunian 2026
```

Run `node scripts/bazi.mjs --help` for every option.

### Options at a glance

| Option | Meaning |
|---|---|
| `--date YYYY-MM-DD` | Birth date, local calendar at birthplace (required) |
| `--time HH:MM` | Birth clock time, 24h. Omitted = 12:00 with a warning |
| `--city "<name>"` | Chinese or English name from the bundled table |
| `--tz <hours>` `--lng <deg>` `--lat <deg>` | Manual location; `--tz` is the UTC offset **in effect** at birth |
| `--gender male\|female` | Required for luck pillars |
| `--dst auto\|1\|0` | With `--city`; default auto = historical rule table |
| `--south recalc\|keep` | Southern-hemisphere month branch handling (default `recalc`) |
| `--liunian YYYY` | Add that year's pillar and ten god |
| `--json` | Machine-readable output |
| `--find-city <q>` | Search the city table |

## Conventions (why your result may differ from another site)

1. **True solar time** decides the hour branch: `clock + 4 × (longitude − effectiveOffset × 15) min + equation of time`. A birth at 10:00 in New York is true-solar 09:04 → 巳 hour, not 辰.
2. **Late Zi (晚子时)**: true solar time ≥ 23:00 advances the day pillar to the next day; 00:00–00:59 does not.
3. **Year pillar starts at 立春**, not lunar new year.
4. **Month pillar** uses the 12 "jie" solar terms, 五虎遁 for the stem.
5. **Southern hemisphere** flips the month branch to its 六冲 opposite by default.
6. **Day pillar** uses `(JDN + 49) % 60` on the engine's 0h-based Julian Day Number — verified against 1949-10-01 = 甲子, 1978-03-20 = 辛巳, 1900-01-31 = 甲辰.
7. **Balanced charts** return all five elements present as "favorable" (the engine's documented model behavior, kept for parity with the original product).

Full details, tables and limits: [references/algorithm.md](references/algorithm.md).

## Tests

```bash
node tests/test.js        # engine regression: 81 assertions (JDN anchors, pillars, solar terms, DST zones)
node tests/cli.test.mjs   # CLI end-to-end: 17 assertions (anchors, DST auto, manual offset parity, determinism)
# or: npm test
```

## Project layout

```
SKILL.md                  skill entry point (Claude Code reads this)
scripts/bazi.mjs          CLI
scripts/engine/solar.js   solar terms (Meeus)
scripts/engine/bazi.js    pillar core
scripts/engine/lunar.js   Chinese lunar calendar
scripts/engine/cities.js  61 cities
scripts/engine/dst.js     DST rule table
references/algorithm.md   algorithm, conventions, JSON schema
tests/                    regression suites
```

## License

MIT — see [LICENSE](LICENSE).
