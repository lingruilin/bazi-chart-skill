#!/usr/bin/env node
/**
 * bazi.mjs — BaZi (Four Pillars) chart CLI
 * ------------------------------------------------------------------
 * Deterministic chart calculation from a birth date, clock time and place.
 * No dependencies beyond Node.js >= 18. All maths lives in ./engine/*.js
 * (the same UMD modules the Windrose site uses).
 *
 * Usage:
 *   node scripts/bazi.mjs --date 1990-06-15 --time 10:00 --city "New York" --gender female
 *   node scripts/bazi.mjs --date 1990-06-15 --time 10:00 --tz -4 --lng -74.006 --lat 40.7128 --gender female
 *   node scripts/bazi.mjs --find-city "Shanghai"
 *   node scripts/bazi.mjs --help
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BaZi = require('./engine/bazi.js');
const Cities = require('./engine/cities.js');
const Dst = require('./engine/dst.js');

const VERSION = '1.0.0';

const WX_EN = { '木': 'Wood', '火': 'Fire', '土': 'Earth', '金': 'Metal', '水': 'Water' };
const SS_EN = {
  '比肩': 'The Peer', '劫财': 'The Challenger', '食神': 'The Muse', '伤官': 'The Maverick',
  '正财': 'The Steward', '偏财': 'The Explorer', '正官': 'The Order Keeper', '七杀': 'The Edge',
  '正印': 'The Safe Base', '偏印': 'The Sage'
};
const STR_EN = { strong: 'Strong (身强)', weak: 'Weak (身弱)', balanced: 'Balanced (中和)' };
const DIR_EN = { forward: 'forward (顺排)', backward: 'backward (逆排)' };

const USAGE = `
bazi.mjs ${VERSION} — BaZi (Four Pillars / 四柱) chart calculator

USAGE
  node scripts/bazi.mjs --date YYYY-MM-DD [options]
  node scripts/bazi.mjs --find-city <name>

REQUIRED
  --date YYYY-MM-DD     Birth date on the local calendar at the birthplace
  --time HH:MM          Birth clock time at the birthplace (24h). Defaults to 12:00
                        with a warning when omitted (hour pillar is unreliable).

LOCATION (one of)
  --city "<name>"       Look up one of the bundled cities (Chinese or English name)
  --tz <hours> --lng <deg> --lat <deg>
                        Manual location. --tz is the UTC offset ACTUALLY in effect
                        at birth (already including DST, e.g. New York in July = -4).

OPTIONS
  --gender male|female  Needed for the luck-pillar (大运) direction and start age
  --dst auto|1|0        With --city: DST on/off. Default auto = rule-table detection
                        from the city's zone and the birth date.
  --south recalc|keep   Southern hemisphere month-branch handling. Default recalc
                        (month branch takes its opposite + month stem recalculated).
  --liunian <YYYY>      Also show that calendar year's pillar and its ten god
  --json                Machine-readable JSON output
  --find-city <query>   Search the bundled city table
  --help                This message

EXAMPLES
  node scripts/bazi.mjs --date 1978-03-20 --time 03:30 --city 上海 --gender male
  node scripts/bazi.mjs --date 1990-06-15 --time 10:00 --city "New York" --gender female --json
  node scripts/bazi.mjs --date 1995-08-08 --time 14:20 --tz 8 --lng 121.47 --lat 31.23 --gender male
`;

/* ---------------------------------------------------------------- args */

function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--') { a._.push(...argv.slice(i + 1)); break; }
    if (t.startsWith('--')) {
      const eq = t.indexOf('=');
      const key = eq > 0 ? t.slice(2, eq) : t.slice(2);
      if (eq > 0) { a[key] = t.slice(eq + 1); continue; }
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) a[key] = true;
      else { a[key] = next; i++; }
    } else {
      a._.push(t);
    }
  }
  return a;
}

function fail(msg, code = 2) {
  process.stderr.write('bazi: ' + msg + '\n');
  process.exit(code);
}

function round1(n) { return Math.round(n * 10) / 10; }
function pct(part, total) { return total > 0 ? Math.round(part / total * 100) : 0; }
function pad2(n) { return String(n).padStart(2, '0'); }

/* ---------------------------------------------------------------- city */

function resolveCity(query) {
  const q = String(query).trim().toLowerCase();
  const exact = Cities.CITIES.filter(c =>
    c.nameZh === query || c.nameEn.trim().toLowerCase() === q);
  if (exact.length === 1) return exact[0];
  const matches = Cities.searchCity(query);
  if (matches.length === 0) fail(`no city matches "${query}". Try --find-city, or use --tz/--lng/--lat.`);
  if (matches.length === 1) return matches[0];
  const list = matches.map(c => `  ${c.nameEn} / ${c.nameZh} (${c.countryEn})  tz=${c.tz}`).join('\n');
  fail(`"${query}" is ambiguous — ${matches.length} cities match:\n${list}\nUse a fuller name, or --tz/--lng/--lat.`);
}

function cmdFindCity(query) {
  if (!query || query === true) fail('--find-city needs a query, e.g. --find-city "Shang"');
  const list = Cities.searchCity(String(query));
  if (!list.length) { console.log('No city matches "' + query + '".'); return; }
  for (const c of list) {
    console.log(`${c.nameEn} / ${c.nameZh} — ${c.countryEn} (${c.countryZh})  tz(standard)=${c.tz}  lng=${c.lng}  lat=${c.lat}  dstZone=${c.dstZone}`);
  }
}

/* ---------------------------------------------------------------- chart */

function detectDstHours(city, year, month, day, dstArg) {
  if (dstArg === '1') return { hours: 1, conf: 'forced', note: 'DST forced on (--dst 1)' };
  if (dstArg === '0') return { hours: 0, conf: 'forced', note: 'DST forced off (--dst 0)' };
  try {
    const d = Dst.detectDst({ zone: city.dstZone, year, month, day });
    if (d && typeof d.hours === 'number') {
      return { hours: d.hours, conf: d.conf, zone: d.zone, note: d.note && d.note.en };
    }
    return { hours: 0, conf: (d && d.conf) || 'unknown', zone: d && d.zone, note: 'DST rules varied for this zone/year — assumed 0h; verify manually with --dst 0|1.' };
  } catch (e) {
    return { hours: 0, conf: 'unknown', note: 'DST detection failed (' + e.message + ') — assumed 0h.' };
  }
}

function buildChart(args) {
  if (!args.date || args.date === true) fail('--date YYYY-MM-DD is required. See --help.');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(args.date));
  if (!m) fail('--date must be YYYY-MM-DD, got "' + args.date + '".');
  const year = +m[1], month = +m[2], day = +m[3];
  if (month < 1 || month > 12 || day < 1 || day > 31) fail('invalid --date "' + args.date + '".');

  let hour = 12, minute = 0, timeUnknown = false;
  if (args.time === undefined || args.time === true) {
    timeUnknown = true;
  } else {
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(args.time));
    if (!tm) fail('--time must be HH:MM, got "' + args.time + '".');
    hour = +tm[1]; minute = +tm[2];
    if (hour > 23 || minute > 59) fail('invalid --time "' + args.time + '".');
  }

  const notes = [];
  let city = null, effOffset, longitude, latitude;
  let dstInfo = null;

  if (args.city !== undefined && args.city !== true) {
    city = resolveCity(String(args.city));
    longitude = city.lng; latitude = city.lat;
    if (args.tz !== undefined && args.tz !== true) {
      effOffset = parseFloat(args.tz);
      notes.push('--tz overrides city standard offset; it is taken as the UTC offset actually in effect at birth (DST included).');
    } else {
      dstInfo = detectDstHours(city, year, month, day, args.dst);
      effOffset = city.tz + dstInfo.hours;
      if (dstInfo.note && dstInfo.conf !== 'high') notes.push('DST: ' + dstInfo.note);
    }
  } else {
    if (args.tz === undefined || args.tz === true) fail('Location required: use --city "<name>" or --tz <hours> --lng <deg> --lat <deg>.');
    effOffset = parseFloat(args.tz);
    if (!isFinite(effOffset)) fail('--tz must be a number.');
    if (args.lng === undefined || args.lng === true) fail('--lng is required when using --tz (needed for true solar time).');
    if (args.lat === undefined || args.lat === true) fail('--lat is required when using --tz (needed for southern hemisphere rule).');
    longitude = parseFloat(args.lng); latitude = parseFloat(args.lat);
    if (!isFinite(longitude) || !isFinite(latitude)) fail('--lng/--lat must be numbers.');
  }

  let gender = null;
  if (args.gender !== undefined && args.gender !== true) {
    const g = String(args.gender).toLowerCase();
    if (g === 'male' || g === 'm' || g === '男') gender = 'male';
    else if (g === 'female' || g === 'f' || g === '女') gender = 'female';
    else fail('--gender must be male or female.');
  }

  const southMonthMode = args.south === 'keep' ? 'keep' : 'recalc';

  // The engine expects the STANDARD offset plus a separate DST flag. We already
  // computed the effective offset, so pass it as timezone and dst=false.
  const result = BaZi.calculateBazi({
    year, month, day, hour, minute,
    timezone: effOffset, longitude, latitude,
    dst: false, gender: gender || 'male',
    southMonthMode, unknown: timeUnknown
  });

  if (timeUnknown) notes.push('Birth time not provided — 12:00 used. The hour pillar, late-zi rollover and luck start age are placeholders.');
  if (!gender) notes.push('Gender not provided — the four pillars are valid, but luck pillars (大运) are omitted.');

  const pillarsOut = result.pillars.map(p => ({
    type: p.type,
    gan: p.gan, zhi: p.zhi,
    pillar: p.gan + p.zhi,
    ganPinyin: BaZi.TIAN_GAN_EN[BaZi.TIAN_GAN.indexOf(p.gan)],
    zhiPinyin: BaZi.DI_ZHI_EN[BaZi.DI_ZHI.indexOf(p.zhi)],
    ganWuXing: p.ganWuXing, ganYinYang: p.ganYinYang,
    ganShiShen: p.type === 'day' ? '日主' : p.ganShiShen,
    ganShiShenEn: p.type === 'day' ? 'Day Master' : (SS_EN[p.ganShiShen] || p.ganShiShen),
    zhiWuXing: p.zhiWuXing, zhiYinYang: p.zhiYinYang,
    zhiCangGan: p.zhiCangGan.map(c => ({
      gan: c.gan, wuXing: c.wuXing, shiShen: c.shiShen, shiShenEn: SS_EN[c.shiShen] || c.shiShen
    }))
  }));

  const dayMaster = {
    gan: result.dayGan,
    pinyin: BaZi.TIAN_GAN_EN[BaZi.TIAN_GAN.indexOf(result.dayGan)],
    wuXing: BaZi.GAN_WU_XING[result.dayGan],
    wuXingEn: WX_EN[BaZi.GAN_WU_XING[result.dayGan]],
    yinYang: BaZi.GAN_YIN_YANG[result.dayGan],
    strength: result.strength,
    strengthLabel: STR_EN[result.strength],
    strengthRatio: Math.round(result.strengthRatio * 1000) / 1000,
    favorableElems: result.favorableElems.slice(),
    favorableElemsEn: result.favorableElems.map(e => WX_EN[e])
  };

  const luckPillars = gender
    ? BaZi.generateDaYun(result.monthPillar, result.daYunDir, result.startAge, 8).map(d => {
        const gan = d.gan, zhi = d.zhi;
        const ss = BaZi.getShiShen(result.dayGan, gan);
        return {
          gan, zhi, pillar: d.text,
          ganShiShen: ss, ganShiShenEn: SS_EN[ss] || ss,
          ageStart: d.ageStart, ageEnd: d.ageEnd,
          yearStart: year + Math.floor(d.ageStart), yearEnd: year + Math.floor(d.ageEnd)
        };
      })
    : null;

  let liunian = null;
  if (args.liunian !== undefined && args.liunian !== true) {
    const ly = parseInt(args.liunian, 10);
    if (!isFinite(ly)) fail('--liunian must be a year, e.g. --liunian 2026.');
    const gz = BaZi.yearGanZhiFor(ly);
    const ss = BaZi.getShiShen(result.dayGan, gz[0]);
    liunian = { year: ly, pillar: gz, ganShiShen: ss, ganShiShenEn: SS_EN[ss] || ss };
  }

  const clockMinutes = hour * 60 + minute;
  const trueSolarDeltaMin = result.trueSolarMin - clockMinutes;

  const meta = {
    kind: 'bazi-chart',
    version: VERSION,
    generatedAt: new Date().toISOString(),
    input: {
      date: `${year}-${pad2(month)}-${pad2(day)}`,
      time: timeUnknown ? null : `${pad2(hour)}:${pad2(minute)}`,
      timeUnknown,
      effectiveUtcOffset: effOffset,
      longitude, latitude,
      gender, southMonthMode
    },
    location: city ? {
      nameEn: city.nameEn, nameZh: city.nameZh,
      countryEn: city.countryEn, countryZh: city.countryZh,
      standardTz: city.tz, dstZone: city.dstZone,
      dst: dstInfo
    } : null,
    trueSolar: {
      time: pad2(result.trueSolarTime.hour) + ':' + pad2(result.trueSolarTime.minute),
      deltaMinutes: round1(trueSolarDeltaMin),
      hourBranch: result.hourZhi,
      lateZiRollover: result.isLateZi
    },
    notes
  };

  return { result, meta, pillarsOut, dayMaster, luckPillars, liunian };
}

/* ---------------------------------------------------------------- output */

function formatMarkdown(c) {
  const r = c.result, meta = c.meta;
  const out = [];
  out.push('# BaZi Chart (四柱排盘)');
  out.push('');
  const loc = meta.location;
  const locTxt = loc
    ? `${loc.nameEn} / ${loc.nameZh}, ${loc.countryEn} — ${Math.abs(meta.input.latitude).toFixed(4)}°${meta.input.latitude >= 0 ? 'N' : 'S'}, ${Math.abs(meta.input.longitude).toFixed(4)}°${meta.input.longitude >= 0 ? 'E' : 'W'}`
    : `${Math.abs(meta.input.latitude).toFixed(4)}°${meta.input.latitude >= 0 ? 'N' : 'S'}, ${Math.abs(meta.input.longitude).toFixed(4)}°${meta.input.longitude >= 0 ? 'E' : 'W'}`;
  const off = meta.input.effectiveUtcOffset;
  const offTxt = 'UTC' + (off >= 0 ? '+' : '−') + pad2(Math.floor(Math.abs(off))) + ':' + pad2(Math.round((Math.abs(off) % 1) * 60));
  const dstTxt = loc && loc.dst
    ? ` (standard UTC${loc.standardTz >= 0 ? '+' : '−'}${Math.abs(loc.standardTz)}, DST ${loc.dst.hours > 0 ? '+' + loc.dst.hours + 'h' : 'off'}, conf ${loc.dst.conf})`
    : '';

  out.push('**Birth (clock time):** ' + meta.input.date + (meta.input.time ? ' ' + meta.input.time : ' (time not supplied)'));
  out.push('**Location:** ' + locTxt);
  out.push('**UTC offset in effect:** ' + offTxt + dstTxt);
  out.push('**UTC time:** ' + r.utc.year + '-' + pad2(r.utc.month) + '-' + pad2(r.utc.day) + ' ' + pad2(r.utc.hour) + ':' + pad2(r.utc.minute));
  out.push('**True solar time (真太阳时):** ' + meta.trueSolar.time + ' (clock ' + (meta.trueSolar.deltaMinutes >= 0 ? '+' : '−') + Math.abs(meta.trueSolar.deltaMinutes) + ' min) → hour branch ' + meta.trueSolar.hourBranch);
  out.push('**Late Zi (晚子时) day rollover:** ' + (meta.trueSolar.lateZiRollover ? 'yes — day pillar advanced to next day' : 'no'));
  if (meta.input.southMonthMode === 'keep' && r.south) out.push('**Southern hemisphere month rule:** keep (opposite branch, north-hemisphere stem kept)');
  out.push('');

  out.push('## Four Pillars (四柱)');
  out.push('');
  out.push('| | Year 年 | Month 月 | Day 日 | Hour 时 |');
  out.push('|---|---|---|---|---|');
  const P = c.pillarsOut;
  out.push('| **Pillar** | **' + P[0].pillar + '** | **' + P[1].pillar + '** | **' + P[2].pillar + '** | **' + P[3].pillar + '** |');
  out.push('| Stem 天干 | ' + P.map(p => p.gan + ' ' + p.ganPinyin + ' · ' + p.ganWuXing + ' ' + (p.ganYinYang === '阳' ? 'Yang' : 'Yin')).join(' | ') + ' |');
  out.push('| Stem ten god 十神 | ' + P.map(p => p.ganShiShen + (p.ganShiShenEn !== p.ganShiShen ? ' (' + p.ganShiShenEn + ')' : '')).join(' | ') + ' |');
  out.push('| Branch 地支 | ' + P.map(p => p.zhi + ' ' + p.zhiPinyin + ' · ' + p.zhiWuXing + ' ' + (p.zhiYinYang === '阳' ? 'Yang' : 'Yin')).join(' | ') + ' |');
  out.push('| Hidden stems 藏干 | ' + P.map(p => p.zhiCangGan.map(g => g.gan + ' ' + g.wuXing + ' (' + g.shiShen + ')').join(', ')).join(' | ') + ' |');
  out.push('');

  out.push('## Day Master (日主)');
  out.push('');
  const dm = c.dayMaster;
  out.push(`**${dm.gan} ${dm.pinyin}** — ${dm.wuXingEn} (${dm.wuXing}), ${dm.yinYang}`);
  out.push(`**Strength:** ${dm.strengthLabel} · help/(help+drain) ratio = ${dm.strengthRatio}`);
  out.push(`**Favorable elements (喜用):** ${dm.favorableElems.map((e, i) => e + ' ' + dm.favorableElemsEn[i]).join(', ') || '(none)'}`);
  out.push('');

  out.push('## Five Elements (五行, weighted)');
  out.push('');
  out.push('| Element | Score | Share |');
  out.push('|---|---:|---:|');
  const wxs = r.wuXingScore;
  const totalWx = Object.values(wxs).reduce((a, b) => a + b, 0);
  for (const e of ['木', '火', '土', '金', '水']) {
    out.push(`| ${e} ${WX_EN[e]} | ${wxs[e]} | ${pct(wxs[e], totalWx)}% |`);
  }
  out.push(`| **Total** | **${totalWx}** | 100% |`);
  out.push('');
  out.push('_Weights: each stem 4; branch hidden stems 3 (main) / 2 (middle) / 1 (residual)._');
  out.push('');

  out.push('## Luck Pillars (大运)');
  out.push('');
  if (c.luckPillars) {
    out.push(`**Direction:** ${DIR_EN[r.daYunDir]} · **Start age:** ${r.startAge} (approximate: days to nearest jie ÷ 3)`);
    out.push('');
    out.push('| # | Pillar | Stem ten god | Ages | Approx. years |');
    out.push('|---:|---|---|---|---|');
    c.luckPillars.forEach((d, i) => {
      out.push(`| ${i + 1} | ${d.pillar} | ${d.ganShiShen} (${d.ganShiShenEn}) | ${d.ageStart}–${d.ageEnd} | ${d.yearStart}–${d.yearEnd} |`);
    });
  } else {
    out.push('_Gender not provided — luck pillars are not calculated (direction depends on year stem polarity × gender)._');
  }
  out.push('');

  if (c.liunian) {
    out.push('## Annual Pillar (流年)');
    out.push('');
    out.push(`**${c.liunian.year}:** ${c.liunian.pillar} — stem ten god ${c.liunian.ganShiShen} (${c.liunian.ganShiShenEn})`);
    out.push('');
  }

  out.push('## Solar Term Context');
  out.push('');
  const st = r.solarTerms;
  if (st.monthStartUTC) {
    const ms = st.monthStartUTC;
    out.push('- Month pillar starts at the jie (节): ' + ms.year + '-' + pad2(ms.month) + '-' + pad2(ms.day) + ' ' + pad2(ms.hour) + ':' + pad2(ms.minute) + ' UTC');
  }
  if (typeof st.springUTC === 'number') {
    const lc = require('./engine/solar.js').jdToGregorian(st.springUTC);
    out.push('- 立春 (start of the BaZi year): ' + lc.year + '-' + pad2(lc.month) + '-' + pad2(lc.day) + ' ' + pad2(lc.hour) + ':' + pad2(lc.minute) + ' UTC');
  }
  out.push('');

  if (meta.notes.length) {
    out.push('## Notes');
    out.push('');
    for (const n of meta.notes) out.push('- ' + n);
    out.push('');
  }
  out.push('_Conventions: true solar time determines the hour branch; a late Zi hour (≥23:00 true solar time) advances the day pillar; the year pillar changes at 立春, not lunar new year._');
  return out.join('\n');
}

/* ---------------------------------------------------------------- main */

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || args.h) { console.log(USAGE.trim()); return; }
  if (args.version || args.v) { console.log(VERSION); return; }
  if (args['find-city'] !== undefined) { cmdFindCity(args['find-city']); return; }

  const chart = buildChart(args);
  if (args.json) {
    const out = Object.assign({}, chart.result, chart.meta, {
      pillarsOut: chart.pillarsOut,
      dayMaster: chart.dayMaster,
      luckPillars: chart.luckPillars,
      liunian: chart.liunian
    });
    console.log(JSON.stringify(out, null, 2));
  } else {
    console.log(formatMarkdown(chart));
  }
}

main();
