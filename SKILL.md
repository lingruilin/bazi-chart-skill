---
name: bazi-chart
description: Calculate a BaZi (Four Pillars of Destiny, 四柱八字) birth chart deterministically from a birth date, clock time and place — four pillars (year/month/day/hour), ten gods (十神), hidden stems (藏干), weighted five-element scores (五行), day-master strength (身强弱), favorable elements (喜用), and luck pillars (大运). Uses an astronomical solar-term engine (Meeus), true solar time, late-Zi (晚子时) day rollover, southern-hemisphere month handling and historical DST rules. Use whenever the user asks for a BaZi chart, 八字排盘, 四柱, Four Pillars, day master (日主), ten gods, luck pillars (大运), or wants to verify or explain how a chart's pillars are derived. Not for Western astrology, sun signs, Zi Wei Dou Shu (紫微斗数), or fortune-telling predictions.
license: MIT
compatibility: Claude Code and any agent that can run Node.js >= 18 and shell commands.
---

# BaZi Chart (四柱排盘)

This skill turns a birth date, clock time and place into a deterministic Four Pillars chart. All maths lives in `scripts/engine/` (UMD modules) and is exposed through one CLI, `scripts/bazi.mjs`. **Never compute pillars, ten gods or luck pillars in your head — always run the CLI and report its output.**

## Quick start

Run from this skill's directory (Claude Code exposes it as `${CLAUDE_SKILL_DIR}`):

```bash
# full chart, human-readable Markdown
node scripts/bazi.mjs --date 1990-06-15 --time 10:00 --city "New York" --gender female

# machine-readable JSON for downstream work
node scripts/bazi.mjs --date 1978-03-20 --time 03:30 --city 上海 --gender male --json

# look up the bundled city table (61 cities, Chinese + English names)
node scripts/bazi.mjs --find-city "Shang"
```

Options: `--city` OR `--tz --lng --lat` (where `--tz` is the UTC offset **actually in effect** at birth), `--gender male|female` (needed for luck pillars), `--dst auto|1|0`, `--south recalc|keep`, `--liunian YYYY`, `--json`, `--help`. Read `scripts/bazi.mjs --help` and `references/algorithm.md` before improvising.

## Workflow

1. **Collect four inputs** — birth date (local calendar at birthplace), clock time (24h), birthplace (city name or coordinates), gender.
   - If a field is missing, say which one and why it matters rather than guessing:
     - **No time** → still run with the default 12:00; the output flags `timeUnknown` and the hour pillar is unreliable. Tell the user.
     - **No gender** → run anyway; the chart is valid but luck pillars are omitted.
     - **No place** → ask for a city or coordinates; true solar time needs longitude.
2. **Resolve the city** — try `--city "<name>"`. If it is not in the table (or ambiguous), either use a nearby listed city or ask for coordinates, then use `--tz --lng --lat`. `--tz` is the offset that applied at birth, e.g. New York in July is `-4`, Sydney in January is `+11`, Shanghai is `+8` (China had DST 1986–1991 — for those years prefer `--city` so the DST table can decide).
3. **Run the CLI** with `--json` (or plain Markdown if you will quote it directly).
4. **Present the chart** — four pillars, day master and strength, five-element scores, favorable elements, luck pillars. Keep the original Chinese characters and add pinyin/English where useful. Cite the true-solar-time adjustment, late-Zi rollover and any `notes` from the output when they affect the reading.
5. **Explain, don't invent** — if the user asks "why is my day pillar X" or "why does my hour pillar differ from another site", explain the convention using `references/algorithm.md` (true solar time, late Zi, 立春 year boundary, southern hemisphere, DST). When the chart conflicts with the user's expectation, the engine is the source of truth; say so and show the intermediate values (UTC time, true solar time, solar-term date).

## Boundaries

- This skill is a **calendar/astronomy calculator**, not a fortune-teller. Do not produce predictions, diagnoses, or claims about health, lifespan, marriage outcomes, or financial decisions. A brief cultural interpretation is fine if asked; mark it as cultural, not factual.
- Privacy: birth data is sensitive. Do not write it to shared files, logs, or third-party services; process it locally and echo back only what the user needs.
- Do not edit `scripts/engine/*` to "fix" a result. Those modules are regression-locked by anchors (see Tests). If the engine looks wrong, show the evidence and the failing test instead.
- Assumptions: day pillar uses `(JDN + 49) % 60` with the engine's JDN convention (verified against 3 anchors); luck-pillar start age is the classical days-to-nearest-jie ÷ 3 approximation; equation of time is Spencer's approximation (~±1 min). If a birth time falls within a few minutes of a solar-term boundary or 23:00/00:00, warn that different conventions can shift a pillar.

## Files

```
SKILL.md                  this file
scripts/bazi.mjs          CLI (arg parsing, city/DST lookup, Markdown + JSON output)
scripts/engine/solar.js   solar-term engine (Meeus apparent solar longitude)
scripts/engine/bazi.js    pillar core: true solar time, day/year/month/hour pillars, ten gods, strength, luck pillars
scripts/engine/lunar.js   Chinese lunar calendar (table 1900–2099 + astronomical fallback)
scripts/engine/cities.js  61 world cities with standard tz, longitude, latitude, DST zone
scripts/engine/dst.js     historical DST rule table + coordinate fallback
references/algorithm.md   rules, formulas, conventions, limits, JSON schema
tests/test.js             engine regression suite (81 assertions, anchors + DST)
tests/cli.test.mjs        CLI end-to-end tests (17 assertions)
```

## Tests

```bash
node tests/test.js        # expect "81 通过, 0 失败"
node tests/cli.test.mjs   # expect "17 通过, 0 失败"
```

Both must stay green before any change to the engine or CLI is considered done.
