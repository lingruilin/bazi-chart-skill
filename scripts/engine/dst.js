/**
 * dst.js — 夏令时 (DST) 规则数据表 + 自动判定引擎
 * ------------------------------------------------------------------
 * 根据「出生区域 + 出生日期」自动判断当年是否实行夏令时。
 * 数据来源：IANA tzdata / timeanddate.com / 各国历法资料（开源）。
 *
 * 规则区 (ZONES)：每个规则区含多个 era（年代段），era 类型：
 *   'none'   —— 该年代段无夏令时
 *   'year'   —— 该年代段全年实行（如战时）
 *   'posix'  —— POSIX 风格规则，如 'M3.2.0/2,M11.1.0/2'（3月第2个周日02:00起）
 *   'fixed'  —— 固定起止月-日，如 start:[3,21], end:[9,21]
 *   'dates'  —— 逐日显式起止（[始年,始月,始日,止年,止月,止日]）
 *   'varies' —— 该年代段各年规则不一，无法自动判定（提示用户手动核对）
 *
 * 置信度 (conf)：'high'（精确规则）| 'approx'（近似规则）| 'varies'（多变）
 * 南半球：hemiS:true，夏令时跨年（如澳洲 10月~次年3月），end 在 y+1。
 *
 * 结果语义：
 *   hours === 0    —— 该日期未实行夏令时（或地区从不实行）
 *   hours === 1    —— 实行夏令时 +1 小时
 *   hours === null —— 该年代规则多变，无法自动判定
 * UMD 导出。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Dst = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================
   * 规则数据表
   * ================================================================ */

  var ZONES = {
    /* ---------- 中国及东亚 ---------- */
    cn: {
      name: { zh: '中国(大陆)', en: 'China (mainland)' },
      baseTz: 8,
      note: { zh: '北洋政府1919年试验；民国时期1935-1948多次实行（规则多变）；大陆1986-1991年夏时制。', en: 'Beiyang trial 1919; ROC era 1935-1948 (varied); PRC summer time 1986-1991.' },
      eras: [
        { years: [1919, 1919], rule: 'dates', hours: 1, dates: [[1919, 5, 1, 1919, 9, 30]], conf: 'approx', note: { zh: '北洋政府试行，日期为约', en: 'Beiyang trial, dates approx.' } },
        { years: [1920, 1948], rule: 'varies', note: { zh: '民国时期试验，规则多变', en: 'ROC-era trials, rules varied' } },
        { years: [1949, 1985], rule: 'none', conf: 'high' },
        { years: [1986, 1991], rule: 'dates', hours: 1, conf: 'high',
          dates: [
            [1986, 5, 4, 1986, 9, 14], [1987, 4, 12, 1987, 9, 13], [1988, 4, 10, 1988, 9, 11],
            [1989, 4, 16, 1989, 9, 17], [1990, 4, 15, 1990, 9, 16], [1991, 4, 14, 1991, 9, 15]
          ] },
        { years: [1992, 2099], rule: 'none', conf: 'high' }
      ]
    },
    hk: {
      name: { zh: '香港', en: 'Hong Kong' },
      baseTz: 8,
      note: { zh: '1946-1979 年每年实行夏令时，历年起止日有调整。', en: 'DST observed 1946-1979 with varying boundaries.' },
      eras: [
        { years: [1941, 1945], rule: 'varies', note: { zh: '日占时期，规则多变', en: 'Occupation era, rules varied' } },
        { years: [1946, 1979], rule: 'posix', posix: 'M3.5.0/2,M10.5.0/2', conf: 'approx', note: { zh: '3月最后周日至10月最后周日（历年微调）', en: 'last Sun Mar to last Sun Oct (approx.)' } }
      ]
    },
    tw: {
      name: { zh: '台湾', en: 'Taiwan' },
      baseTz: 8,
      note: { zh: '日据时期及战后曾实行夏令时，规则多变。', en: 'DST was observed in parts of the Japanese and post-war era; rules varied.' },
      eras: [
        { years: [1945, 1961], rule: 'varies', note: { zh: '战后曾实行，规则多变', en: 'Post-war DST, rules varied' } }
      ]
    },
    jp: {
      name: { zh: '日本', en: 'Japan' },
      baseTz: 9,
      note: { zh: '二战期间全年实行；1948-1951 实行“周六夜~周日夜”制度。', en: 'War-time DST 1944-45; Sat-night system 1948-51.' },
      eras: [
        { years: [1944, 1945], rule: 'year', hours: 1, conf: 'high' },
        { years: [1948, 1951], rule: 'varies', note: { zh: '周六午夜至周日午夜制度', en: 'Sat-night to Sun-night system' } }
      ]
    },
    kr: {
      name: { zh: '韩国', en: 'South Korea' },
      baseTz: 9,
      note: { zh: '1948-1960 及 1987-1988 曾实行，各年规则不一。', en: 'DST in 1948-1960 and 1987-1988, rules varied.' },
      eras: [
        { years: [1948, 1960], rule: 'varies', note: { zh: '各年规则不一', en: 'Rules varied' } },
        { years: [1987, 1988], rule: 'varies', note: { zh: '各年规则不一', en: 'Rules varied' } }
      ]
    },

    /* ---------- 东南亚 / 南亚 / 中东 ---------- */
    sg: {
      name: { zh: '新加坡', en: 'Singapore' },
      baseTz: 8,
      note: { zh: '历史上时制复杂（含 +0:20 / +0:30 调整），规则多变。', en: 'Historically complex timekeeping (incl. +0:20/+0:30); rules varied.' },
      eras: [
        { years: [1933, 1981], rule: 'varies', note: { zh: '历史时制复杂，规则多变', en: 'Complex historical offsets' } }
      ]
    },
    my: {
      name: { zh: '马来西亚', en: 'Malaysia' },
      baseTz: 8,
      note: { zh: '历史上时制复杂（含 +0:20 / +0:30 调整），规则多变。', en: 'Historically complex timekeeping; rules varied.' },
      eras: [
        { years: [1933, 1981], rule: 'varies', note: { zh: '历史时制复杂，规则多变', en: 'Complex historical offsets' } }
      ]
    },
    th: {
      name: { zh: '泰国', en: 'Thailand' },
      baseTz: 7,
      note: { zh: '不使用夏令时。', en: 'No DST.' },
      eras: []
    },
    id: {
      name: { zh: '印度尼西亚', en: 'Indonesia' },
      baseTz: 7,
      note: { zh: '1948-1964 及 1981-1982 曾实行，规则多变（1981-82 为半小时制）。', en: 'DST in 1948-1964 & 1981-82; rules varied (half-hour in 1981-82).' },
      eras: [
        { years: [1948, 1964], rule: 'varies', note: { zh: '各年规则不一', en: 'Rules varied' } },
        { years: [1981, 1982], rule: 'varies', note: { zh: '半小时制，无法用小时表', en: 'Half-hour DST, not modeled' } }
      ]
    },
    in: {
      name: { zh: '印度', en: 'India' },
      baseTz: 5.5,
      note: { zh: '仅二战期间实行过夏令时。', en: 'DST only during WWII.' },
      eras: [
        { years: [1941, 1945], rule: 'varies', note: { zh: '二战期间，规则多变', en: 'WWII-era, rules varied' } }
      ]
    },
    ae: {
      name: { zh: '阿联酋', en: 'United Arab Emirates' },
      baseTz: 4,
      note: { zh: '不使用夏令时。', en: 'No DST.' },
      eras: []
    },
    ir: {
      name: { zh: '伊朗', en: 'Iran' },
      baseTz: 3.5,
      note: { zh: '1991-2021 年实行（约3月21日~9月21日），2022 年起废除。', en: 'DST 1991-2021 (~Mar 21 - Sep 21); abolished 2022.' },
      eras: [
        { years: [1977, 1980], rule: 'fixed', start: [3, 21], end: [9, 21], hours: 1, conf: 'approx' },
        { years: [1991, 2005], rule: 'fixed', start: [3, 21], end: [9, 21], hours: 1, conf: 'approx', note: { zh: '起止日约为3月21日/9月21日', en: 'Boundaries approx. Mar 21 / Sep 21' } },
        { years: [2006, 2007], rule: 'varies', note: { zh: '起止日逐年变动', en: 'Boundaries shifted each year' } },
        { years: [2008, 2021], rule: 'fixed', start: [3, 21], end: [9, 22], hours: 1, conf: 'approx' },
        { years: [2022, 2099], rule: 'none', conf: 'high' }
      ]
    },

    /* ---------- 欧洲 / 非洲 ---------- */
    ru: {
      name: { zh: '俄罗斯', en: 'Russia' },
      baseTz: 3,
      note: { zh: '1981-2010 夏令时；2011-2014 永久夏令时；2015 年起废除。', en: 'DST 1981-2010; permanent DST 2011-14; abolished 2015.' },
      eras: [
        { years: [1981, 1984], rule: 'fixed', start: [4, 1], end: [10, 1], hours: 1, conf: 'approx' },
        { years: [1985, 2010], rule: 'posix', posix: 'M3.5.0/2,M10.5.0/3', conf: 'high' },
        { years: [2011, 2014], rule: 'year', hours: 1, conf: 'high', note: { zh: '永久夏令时（不再回拨）', en: 'Permanent DST' } },
        { years: [2015, 2099], rule: 'none', conf: 'high' }
      ]
    },
    tr: {
      name: { zh: '土耳其', en: 'Turkey' },
      baseTz: 3,
      note: { zh: '1985-2015 实行，2016 年起废除。', en: 'DST 1985-2015; abolished 2016.' },
      eras: [
        { years: [1985, 2015], rule: 'posix', posix: 'M3.5.0/2,M10.5.0/3', conf: 'high' },
        { years: [2016, 2099], rule: 'none', conf: 'high' }
      ]
    },
    eg: {
      name: { zh: '埃及', en: 'Egypt' },
      baseTz: 2,
      note: { zh: '1988-2010、2014 实行（时有停复）；2023 年起恢复（4月最后周五~10月最后周四）。', en: 'DST 1988-2010 & 2014; restored from 2023 (last Fri Apr - last Thu Oct).' },
      eras: [
        { years: [1988, 2010], rule: 'posix', posix: 'M4.5.0/0,M10.5.0/0', conf: 'approx', note: { zh: '日期时有调整', en: 'Boundaries varied' } },
        { years: [2014, 2014], rule: 'posix', posix: 'M4.5.0/0,M10.5.0/0', conf: 'approx' },
        { years: [2023, 2099], rule: 'posix', posix: 'M4.5.5/0,M10.5.4/0', conf: 'approx', note: { zh: '4月最后周五起，10月最后周四止', en: 'last Fri Apr - last Thu Oct' } }
      ]
    },
    za: {
      name: { zh: '南非', en: 'South Africa' },
      baseTz: 2,
      note: { zh: '仅二战期间实行过夏令时。', en: 'DST only during WWII.' },
      eras: [
        { years: [1942, 1944], rule: 'varies', note: { zh: '二战期间，规则多变', en: 'WWII-era, rules varied' } }
      ]
    },
    ke: {
      name: { zh: '肯尼亚', en: 'Kenya' },
      baseTz: 3,
      note: { zh: '不使用夏令时。', en: 'No DST.' },
      eras: []
    },
    gb: {
      name: { zh: '英国', en: 'United Kingdom' },
      baseTz: 0,
      note: { zh: '1916 年起实行；1940-47 战时含双夏令时(+2h)；1968-71 全年夏令时。', en: 'DST since 1916; WWII double summer time; year-round 1968-71.' },
      eras: [
        { years: [1916, 1916], rule: 'dates', hours: 1, dates: [[1916, 5, 21, 1916, 10, 1]], conf: 'approx' },
        { years: [1917, 1939], rule: 'varies', note: { zh: '各年规则不一', en: 'Rules varied' } },
        { years: [1940, 1947], rule: 'varies', note: { zh: '二战含双夏令时(+2h)，规则不一', en: 'WWII incl. double summer time (+2h)' } },
        { years: [1968, 1971], rule: 'year', hours: 1, conf: 'high', note: { zh: '1968-10-27 ~ 1971-10-31 全年实行', en: 'Year-round 27 Oct 1968 - 31 Oct 1971' } },
        { years: [1972, 2099], rule: 'posix', posix: 'M3.5.0/1,M10.5.0/2', conf: 'high' }
      ]
    },
    eu: {
      name: { zh: '欧盟', en: 'European Union' },
      baseTz: 1,
      note: { zh: '1981 年起统一（1996 年把结束日从9月改为10月最后周日）。', en: 'Harmonized since 1981; end moved from last Sun Sep to last Sun Oct in 1996.' },
      eras: [
        { years: [1916, 1945], rule: 'varies', note: { zh: '一战/二战期间各国实行，规则不一', en: 'WWI/WWII, per-country' } },
        { years: [1970, 1980], rule: 'varies', note: { zh: '各国陆续恢复，规则不一', en: 'Staggered reintroduction' } },
        { years: [1981, 1995], rule: 'posix', posix: 'M3.5.0/2,M9.5.0/3', conf: 'approx' },
        { years: [1996, 2099], rule: 'posix', posix: 'M3.5.0/2,M10.5.0/3', conf: 'high' }
      ]
    },

    /* ---------- 美洲 ---------- */
    us: {
      name: { zh: '美国', en: 'United States' },
      baseTz: -5,
      note: { zh: '1918 年首次；1942-45 战时全年；1966 年统一法；1974-75 能源期提前；2007 年起改为3月第2个周日~11月第1个周日。', en: 'First in 1918; wartime 1942-45; Uniform Act 1966; energy crisis 1974-75; since 2007 second Sun Mar - first Sun Nov.' },
      eras: [
        { years: [1918, 1919], rule: 'posix', posix: 'M3.5.0/2,M10.5.0/2', conf: 'high' },
        { years: [1920, 1941], rule: 'varies', note: { zh: '州级自定，规则不一', en: 'State-level, varied' } },
        { years: [1942, 1944], rule: 'year', hours: 1, conf: 'high', note: { zh: '战时全年实行（1942-02-09 起）', en: 'Wartime year-round' } },
        { years: [1945, 1945], rule: 'dates', hours: 1, dates: [[1945, 1, 1, 1945, 9, 30]], conf: 'high' },
        { years: [1946, 1966], rule: 'varies', note: { zh: '州级自定，规则不一', en: 'State-level, varied' } },
        { years: [1967, 1973], rule: 'posix', posix: 'M4.5.0/2,M10.5.0/2', conf: 'high' },
        { years: [1974, 1974], rule: 'dates', hours: 1, dates: [[1974, 1, 6, 1974, 10, 27]], conf: 'high' },
        { years: [1975, 1975], rule: 'dates', hours: 1, dates: [[1975, 2, 23, 1975, 10, 26]], conf: 'high' },
        { years: [1976, 1986], rule: 'posix', posix: 'M4.5.0/2,M10.5.0/2', conf: 'high' },
        { years: [1987, 2006], rule: 'posix', posix: 'M4.1.0/2,M10.5.0/2', conf: 'high' },
        { years: [2007, 2099], rule: 'posix', posix: 'M3.2.0/2,M11.1.0/2', conf: 'high' }
      ]
    },
    'us-hi': {
      name: { zh: '美国·夏威夷', en: 'US · Hawaii' },
      baseTz: -10,
      note: { zh: '1967 年州法豁免，从未实行。', en: 'Exempt by state law since 1967; never used DST.' },
      eras: []
    },
    ca: {
      name: { zh: '加拿大', en: 'Canada' },
      baseTz: -5,
      note: { zh: '大体沿用美国规则。', en: 'Largely follows US rules.' },
      eras: [
        { years: [1918, 1918], rule: 'dates', hours: 1, dates: [[1918, 3, 31, 1918, 10, 27]], conf: 'approx' },
        { years: [1919, 1941], rule: 'varies', note: { zh: '省际自定，规则不一', en: 'Provincial, varied' } },
        { years: [1942, 1944], rule: 'year', hours: 1, conf: 'high' },
        { years: [1945, 1945], rule: 'dates', hours: 1, dates: [[1945, 1, 1, 1945, 9, 30]], conf: 'high' },
        { years: [1946, 1966], rule: 'varies', note: { zh: '省际自定，规则不一', en: 'Provincial, varied' } },
        { years: [1967, 2006], rule: 'posix', posix: 'M4.1.0/2,M10.5.0/2', conf: 'high' },
        { years: [2007, 2099], rule: 'posix', posix: 'M3.2.0/2,M11.1.0/2', conf: 'high' }
      ]
    },
    mx: {
      name: { zh: '墨西哥', en: 'Mexico' },
      baseTz: -6,
      note: { zh: '1996-2022 实行；2022 年末废除（边境特区仍沿用美国时间）。', en: 'DST 1996-2022; abolished late 2022 (border zone follows US).' },
      eras: [
        { years: [1996, 2022], rule: 'posix', posix: 'M4.1.0/2,M10.5.0/2', conf: 'high' },
        { years: [2023, 2099], rule: 'none', conf: 'high' }
      ]
    },
    br: {
      name: { zh: '巴西', en: 'Brazil' },
      baseTz: -3,
      hemiS: true,
      note: { zh: '南半球：11月第1个周日~2月第3个周日（2018/19 季后废除）。', en: 'S-hemi: first Sun Nov - third Sun Feb; abolished after 2018/19.' },
      eras: [
        { years: [1996, 2018], rule: 'posix', posix: 'M11.1.0/0,M2.3.0/0', hemiS: true, conf: 'approx' },
        { years: [2019, 2099], rule: 'none', conf: 'high' }
      ]
    },
    ar: {
      name: { zh: '阿根廷', en: 'Argentina' },
      baseTz: -3,
      note: { zh: '2007-2009 短暂实行。', en: 'Brief DST 2007-2009.' },
      eras: [
        { years: [2007, 2009], rule: 'dates', hours: 1,
          dates: [[2007, 12, 30, 2008, 3, 16], [2008, 12, 21, 2009, 3, 15]], conf: 'approx' }
      ]
    },
    cl: {
      name: { zh: '智利', en: 'Chile' },
      baseTz: -3,
      hemiS: true,
      note: { zh: '南半球：2010 年起约为9月第1个周六~4月第1个周日（历年有调整）；1987–2009 规则多变。', en: 'S-hemi: since ~2010 first Sat Sep - first Sun Apr (varies); 1987-2009 rules varied.' },
      eras: [
        { years: [1987, 2009], rule: 'varies', note: { zh: '规则多变', en: 'Rules varied' } },
        { years: [2010, 2099], rule: 'posix', posix: 'M9.1.6/0,M4.1.0/0', hemiS: true, conf: 'approx', note: { zh: '约9月第1个周六~4月第1个周日', en: 'approx. first Sat Sep - first Sun Apr' } }
      ]
    },
    pe: {
      name: { zh: '秘鲁', en: 'Peru' },
      baseTz: -5,
      note: { zh: '1987-1990、1994 曾短暂实行。', en: 'Brief DST 1987-90 & 1994.' },
      eras: [
        { years: [1987, 1990], rule: 'varies', note: { zh: '各年规则不一', en: 'Rules varied' } },
        { years: [1994, 1994], rule: 'varies', note: { zh: '规则不一', en: 'Varied' } }
      ]
    },

    /* ---------- 大洋洲 ---------- */
    'au-nsw': {
      name: { zh: '澳大利亚·新州/维州/南澳/首都', en: 'Australia · NSW/VIC/SA/ACT' },
      baseTz: 10,
      hemiS: true,
      note: { zh: '南半球：1971 年起；2008 年起改为10月第1个周日~4月第1个周日（首都/新州/维州/南澳）。', en: 'S-hemi since 1971; since 2008 first Sun Oct - first Sun Apr.' },
      eras: [
        { years: [1917, 1917], rule: 'dates', hours: 1, dates: [[1917, 1, 1, 1917, 3, 25]], conf: 'approx' },
        { years: [1942, 1943], rule: 'year', hours: 1, conf: 'high', note: { zh: '二战全年实行', en: 'Wartime year-round' } },
        { years: [1944, 1944], rule: 'dates', hours: 1, dates: [[1944, 1, 1, 1945, 3, 25]], conf: 'high' },
        { years: [1967, 1967], rule: 'dates', hours: 1, dates: [[1967, 10, 29, 1968, 3, 3]], conf: 'approx', note: { zh: '1967/68 单一季试验', en: 'One-off 1967/68 season' } },
        { years: [1968, 1970], rule: 'none', conf: 'high' },
        { years: [1971, 1999], rule: 'posix', posix: 'M10.5.0/2,M3.5.0/3', hemiS: true, conf: 'high' },
        { years: [2000, 2000], rule: 'dates', hours: 1, dates: [[2000, 8, 27, 2001, 3, 25]], conf: 'high', note: { zh: '奥运年提前', en: 'Brought forward for Olympics' } },
        { years: [2001, 2007], rule: 'posix', posix: 'M10.5.0/2,M3.5.0/3', hemiS: true, conf: 'high' },
        { years: [2008, 2099], rule: 'posix', posix: 'M10.1.0/2,M4.1.0/3', hemiS: true, conf: 'high' }
      ]
    },
    'au-vic': null, // 复用 au-nsw
    'au-sa': null,  // 复用 au-nsw
    'au-tas': {
      name: { zh: '澳大利亚·塔州', en: 'Australia · Tasmania' },
      baseTz: 10,
      hemiS: true,
      note: { zh: '南半球：自 1971 年起均为10月第1个周日~4月第1个周日。', en: 'S-hemi: first Sun Oct - first Sun Apr since 1971.' },
      eras: [
        { years: [1916, 1917], rule: 'dates', hours: 1, dates: [[1916, 10, 1, 1917, 3, 25]], conf: 'approx' },
        { years: [1942, 1943], rule: 'year', hours: 1, conf: 'high' },
        { years: [1944, 1944], rule: 'dates', hours: 1, dates: [[1944, 1, 1, 1945, 3, 25]], conf: 'high' },
        { years: [1967, 1967], rule: 'dates', hours: 1, dates: [[1967, 10, 1, 1968, 3, 31]], conf: 'approx' },
        { years: [1968, 1970], rule: 'none', conf: 'high' },
        { years: [1971, 2099], rule: 'posix', posix: 'M10.1.0/2,M4.1.0/3', hemiS: true, conf: 'high' }
      ]
    },
    'au-ql': {
      name: { zh: '澳大利亚·昆州', en: 'Australia · Queensland' },
      baseTz: 10,
      hemiS: true,
      note: { zh: '南半球：1992 年公投否决后不再实行。', en: 'S-hemi: no DST since 1992 referendum.' },
      eras: [
        { years: [1917, 1917], rule: 'dates', hours: 1, dates: [[1917, 1, 1, 1917, 3, 25]], conf: 'approx' },
        { years: [1942, 1943], rule: 'year', hours: 1, conf: 'high' },
        { years: [1944, 1944], rule: 'dates', hours: 1, dates: [[1944, 1, 1, 1945, 3, 25]], conf: 'high' },
        { years: [1971, 1972], rule: 'dates', hours: 1, dates: [[1971, 10, 31, 1972, 3, 5]], conf: 'approx' },
        { years: [1989, 1990], rule: 'dates', hours: 1, dates: [[1989, 10, 29, 1990, 3, 4]], conf: 'high' },
        { years: [1990, 1991], rule: 'dates', hours: 1, dates: [[1990, 10, 28, 1991, 3, 3]], conf: 'high' },
        { years: [1991, 1992], rule: 'dates', hours: 1, dates: [[1991, 10, 27, 1992, 3, 1]], conf: 'high' },
        { years: [1992, 2099], rule: 'none', conf: 'high' }
      ]
    },
    'au-wa': {
      name: { zh: '澳大利亚·西澳', en: 'Australia · Western Australia' },
      baseTz: 8,
      hemiS: true,
      note: { zh: '南半球：2006-2009 三年试行后公投否决，不再实行。', en: 'S-hemi: three trial years 2006-09, then rejected by referendum.' },
      eras: [
        { years: [1917, 1917], rule: 'dates', hours: 1, dates: [[1917, 1, 1, 1917, 3, 25]], conf: 'approx' },
        { years: [1942, 1942], rule: 'year', hours: 1, conf: 'high' },
        { years: [1943, 1944], rule: 'dates', hours: 1, dates: [[1943, 10, 3, 1944, 3, 26]], conf: 'approx' },
        { years: [1974, 1975], rule: 'dates', hours: 1, dates: [[1974, 10, 27, 1975, 3, 2]], conf: 'approx' },
        { years: [1983, 1984], rule: 'dates', hours: 1, dates: [[1983, 10, 30, 1984, 3, 4]], conf: 'approx' },
        { years: [1991, 1992], rule: 'dates', hours: 1, dates: [[1991, 11, 17, 1992, 3, 1]], conf: 'approx' },
        { years: [2006, 2007], rule: 'dates', hours: 1, dates: [[2006, 12, 3, 2007, 3, 25]], conf: 'high' },
        { years: [2007, 2008], rule: 'dates', hours: 1, dates: [[2007, 10, 28, 2008, 3, 30]], conf: 'high' },
        { years: [2008, 2009], rule: 'dates', hours: 1, dates: [[2008, 10, 26, 2009, 3, 29]], conf: 'high' },
        { years: [2009, 2099], rule: 'none', conf: 'high' }
      ]
    },
    'au-nt': {
      name: { zh: '澳大利亚·北领地', en: 'Australia · Northern Territory' },
      baseTz: 9.5,
      hemiS: true,
      note: { zh: '从未实行。', en: 'Never used DST.' },
      eras: []
    },
    nz: {
      name: { zh: '新西兰', en: 'New Zealand' },
      baseTz: 12,
      hemiS: true,
      note: { zh: '南半球：1974 年起；2008 年起改为9月最后周日~4月第1个周日。', en: 'S-hemi since 1974; since 2008 last Sun Sep - first Sun Apr.' },
      eras: [
        { years: [1974, 2007], rule: 'posix', posix: 'M10.5.0/2,M3.5.0/3', hemiS: true, conf: 'high' },
        { years: [2008, 2099], rule: 'posix', posix: 'M9.5.0/2,M4.1.0/3', hemiS: true, conf: 'high' }
      ]
    },

    none: {
      name: { zh: '无夏令时', en: 'No DST' },
      baseTz: null,
      note: { zh: '该地区不使用夏令时，或无法归属任何规则区。', en: 'This region does not use DST, or has no assigned rule region.' },
      eras: []
    }
  };

  /* 复用：维州/南澳沿用新州规则 */
  ZONES['au-vic'] = ZONES['au-nsw'];
  ZONES['au-sa'] = ZONES['au-nsw'];

  /* ================================================================
   * 坐标回退（无城市精确匹配时，按经纬度定区）
   * 注意：顺序即优先级，重合区域先匹配的生效。
   * [lngMin, lngMax, latMin, latMax, zoneId]
   * ================================================================ */
  var BOXES = [
    [-162, -154, 18, 23, 'us-hi'],
    [103, 104.5, 1, 1.5, 'sg'],
    [99, 119, 1, 7, 'my'],
    [166, 179, -48, -33, 'nz'],
    [143, 149, -44, -39, 'au-tas'],
    [141, 150, -39, -34, 'au-vic'],
    [141, 154, -37, -28, 'au-nsw'],
    [129, 141, -38, -26, 'au-sa'],
    [138, 154, -29, -10, 'au-ql'],
    [129, 138, -26, -11, 'au-nt'],
    [112, 129, -35, -13, 'au-wa'],
    [119, 122.5, 21.5, 25.5, 'tw'],
    [113.8, 114.4, 22.1, 22.6, 'hk'],
    [129, 146, 30, 46, 'jp'],
    [125, 130, 33, 39, 'kr'],
    [95, 141, -11, 6, 'id'],
    [97, 106, 6, 20, 'th'],
    [67, 90, 7, 36, 'in'],
    [51, 56, 22, 26, 'ae'],
    [44, 64, 25, 40, 'ir'],
    [24, 37, 21, 32, 'eg'],
    [26, 45, 35, 42, 'tr'],
    [27, 180, 41, 82, 'ru'],
    [-9, 2, 49, 61, 'gb'],
    [-10, 30, 35, 71, 'eu'],
    [34, 42, -5, 5, 'ke'],
    [16, 33, -35, -22, 'za'],
    [-125, -66, 24, 50, 'us'],
    [-117, -86, 14, 33, 'mx'],
    [-141, -52, 42, 70, 'ca'],
    [-82, -68, -19, 0, 'pe'],
    [-76, -66, -56, -17, 'cl'],
    [-74, -53, -55, -21, 'ar'],
    [-74, -34, -34, 0, 'br'],
    [73, 135, 18, 54, 'cn']
  ];

  /* ================================================================
   * 工具函数
   * ================================================================ */

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  /** 第 week 周（1-4）的星期 wday；week=5 表示当月最后一个 wday */
  function nthWday(y, m, week, wday) {
    var first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    var offset = (wday - first + 7) % 7;
    if (week === 5) {
      var day = 1 + offset + 28;
      while (day > daysInMonth(y, m)) day -= 7;
      return day;
    }
    return 1 + offset + (week - 1) * 7;
  }

  /** 解析 POSIX 规则段 'M月.周.星期[/时刻]' → [月,周,星期,时刻] */
  function parsePosix(part) {
    var m = /^M(\d+)\.(\d+)\.(\d+)(?:\/(\d+(?:\.\d+)?))?$/.exec(part);
    if (!m) throw new Error('Bad POSIX rule: ' + part);
    return [+m[1], +m[2], +m[3], m[4] !== undefined ? parseFloat(m[4]) : 0];
  }

  /** POSIX 转换时刻（UTC ms）。isEnd=true 表示回拨时刻（当地为夏令时）。 */
  function posixTransition(part, y, baseTz, hours) {
    var p = parsePosix(part);
    var day = nthWday(y, p[0], p[1], p[2]);
    var hInt = Math.floor(p[3]), hMin = Math.round((p[3] - hInt) * 60);
    var offMs = (baseTz + hours) * 3600e3;
    return Date.UTC(y, p[0] - 1, day, hInt, hMin) - offMs;
  }

  /** posix 期段的起止 UTC ms。hemiS 时结束在 y+1。 */
  function posixRange(era, y) {
    var parts = era.posix.split(',');
    var baseTz = ZONES[era._zone].baseTz;
    var hours = era.hours || 1;
    var s = posixTransition(parts[0], y, baseTz, 0);
    var endY = era.hemiS ? y + 1 : y;
    var e = posixTransition(parts[1], endY, baseTz, hours);
    return { s: s, e: e };
  }

  /** fixed 期段（固定月-日）起止 UTC ms。 */
  function fixedRange(era, y) {
    var baseTz = ZONES[era._zone].baseTz;
    var hours = era.hours || 1;
    var start = era.start, end = era.end;
    var endY = y;
    if (end[0] < start[0] || (end[0] === start[0] && end[1] < start[1])) endY = y + 1; // 跨年
    var s = Date.UTC(y, start[0] - 1, start[1], 0, 0) - baseTz * 3600e3;
    var e = Date.UTC(endY, end[0] - 1, end[1], 0, 0) - (baseTz + hours) * 3600e3;
    return { s: s, e: e };
  }

  /** 该年（hemiS 为跨年季）的期段 UTC ms；无则 null。 */
  function rangeUTC(era, y) {
    if (era.rule === 'posix') return posixRange(era, y);
    if (era.rule === 'fixed') return fixedRange(era, y);
    return null;
  }

  /** dates 显式区间是否包含某日期 */
  function datesContains(era, y, m, d) {
    var list = era.dates || [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var t = Date.UTC(y, m - 1, d);
      var s = Date.UTC(it[0], it[1] - 1, it[2]);
      var e = Date.UTC(it[3], it[4] - 1, it[5]);
      if (t >= s && t <= e) return true;
    }
    return false;
  }

  /** 取某年适用的 era（最后匹配者优先；无匹配 → null）。 */
  function eraFor(zone, y) {
    var z = ZONES[zone];
    if (!z) return null;
    var hit = null;
    for (var i = 0; i < z.eras.length; i++) {
      var e = z.eras[i];
      if (e.years[0] <= y && y <= e.years[1]) {
        e._zone = zone;
        hit = e;
      }
    }
    return hit;
  }

  /* ================================================================
   * 核心查询
   * ================================================================ */

  /**
   * 某时刻是否实行夏令时。
   * @param {string} zone 规则区 id
   * @param {number} y 年
   * @param {number} m 月 1-12
   * @param {number} d 日
   * @param {number} [h] 时（仅用于边界细分，默认 12）
   * @returns {number} 0 无 | 1 实行 | null 规则多变无法判定
   */
  function dstHoursAt(zone, y, m, d, h) {
    var era = eraFor(zone, y);
    if (!era) return 0;
    if (era.rule === 'varies') return null;
    if (era.rule === 'none') return 0;
    if (era.rule === 'year') return era.hours || 1;
    var hours = era.hours || 1;
    if (era.rule === 'dates') return datesContains(era, y, m, d) ? hours : 0;
    // posix | fixed：跨 y-1 与 y 两个期段判断（南半球跨年）
    var utc = Date.UTC(y, m - 1, d, h === undefined ? 12 : h, 0);
    var r;
    for (var yy = y - 1; yy <= y; yy++) {
      r = rangeUTC(era, yy);
      if (r && utc >= r.s && utc < r.e) return hours;
    }
    return 0;
  }

  /**
   * 某年（跨年季）的夏令时期段。
   * @param {string} zone
   * @param {number} y
   * @param {number} [m] [d] 用于 dates 区间消歧；缺省取该年首个区间
   */
  function dstPeriod(zone, y, m, d) {
    var era = eraFor(zone, y);
    if (!era) return null;
    if (era.rule === 'year') {
      return { start: { y: y, m: 1, d: 1, h: 0 }, end: { y: y, m: 12, d: 31, h: 23 }, hours: era.hours || 1, conf: era.conf };
    }
    if (era.rule === 'varies') return null;
    var hours = era.hours || 1;
    if (era.rule === 'dates') {
      var list = era.dates || [];
      var pick = null;
      if (m !== undefined) {
        for (var i = 0; i < list.length; i++) {
          var it = list[i];
          var t = Date.UTC(y, m - 1, d);
          var s = Date.UTC(it[0], it[1] - 1, it[2]);
          var e = Date.UTC(it[3], it[4] - 1, it[5]);
          if (t >= s && t <= e) { pick = it; break; }
        }
      }
      if (!pick) {
        for (var j = 0; j < list.length; j++) {
          if (list[j][0] === y) { pick = list[j]; break; }
        }
      }
      if (!pick) return null;
      return {
        start: { y: pick[0], m: pick[1], d: pick[2], h: 0 },
        end: { y: pick[3], m: pick[4], d: pick[5], h: 0 },
        hours: hours, conf: era.conf
      };
    }
    var r = rangeUTC(era, y);
    if (!r) return null;
    var endY = era.hemiS ? y + 1 : y;
    // 显示当地民用日期：UTC 时刻 + baseTz 还原为当地钟表时刻
    var tzMs = (ZONES[era._zone].baseTz || 0) * 3600e3;
    var sd = new Date(r.s + tzMs), ed = new Date(r.e + tzMs);
    return {
      start: { y: y, m: sd.getUTCMonth() + 1, d: sd.getUTCDate(), h: sd.getUTCHours() },
      end: { y: endY, m: ed.getUTCMonth() + 1, d: ed.getUTCDate(), h: ed.getUTCHours() },
      hours: hours, conf: era.conf
    };
  }

  /** 经纬度 → 规则区（无匹配 → null） */
  function matchBox(lng, lat) {
    for (var i = 0; i < BOXES.length; i++) {
      var b = BOXES[i];
      if (lng >= b[0] && lng <= b[1] && lat >= b[2] && lat <= b[3]) return b[4];
    }
    return null;
  }

  /** 所有规则区列表 [{id, zh, en}] */
  function zoneList() {
    var out = [];
    for (var id in ZONES) {
      if (ZONES[id]) out.push({ id: id, zh: ZONES[id].name.zh, en: ZONES[id].name.en });
    }
    out.sort(function (a, b) { return a.zh < b.zh ? -1 : a.zh > b.zh ? 1 : 0; });
    return out;
  }

  /**
   * 自动判定接口。
   * @param {object} input { zone?, lng?, lat?, year, month, day }
   *   - 有 zone：按规则区
   *   - 无 zone 但有 lng/lat：按坐标回退
   * @returns {object}
   */
  function detectDst(input) {
    var y = input.year, m = input.month, d = input.day;
    var zone = input.zone;
    var source = zone ? 'city' : 'box';
    if (!zone && typeof input.lng === 'number' && typeof input.lat === 'number') {
      zone = matchBox(input.lng, input.lat);
    }
    if (!zone) {
      return { zone: null, zoneZh: null, zoneEn: null, baseTz: null, hours: null, conf: 'unknown', period: null, source: 'unknown' };
    }
    var z = ZONES[zone];
    var era = eraFor(zone, y);
    var hours = dstHoursAt(zone, y, m, d);
    var conf;
    if (era && era.rule === 'varies') conf = 'varies';
    else if (era) conf = era.conf || 'approx';
    else conf = z.eras.length ? 'approx' : 'high';
    var period = null;
    if (hours > 0) {
      period = dstPeriod(zone, y, m, d);
      if (period && !period.end) period = null;
    }
    return {
      zone: zone,
      zoneZh: z.name.zh,
      zoneEn: z.name.en,
      baseTz: z.baseTz,
      hemiS: !!z.hemiS,
      hours: hours,
      conf: conf,
      note: (era && era.note) ? era.note : z.note,
      period: period,
      source: source
    };
  }

  /** era 规则的文本描述（参考表用） */
  function describeEra(era, lang) {
    var t = lang === 'zh' ? 'zh' : 'en';
    var rule = '';
    switch (era.rule) {
      case 'none': rule = lang === 'zh' ? '无' : 'None'; break;
      case 'year': rule = lang === 'zh' ? '全年实行' : 'Year-round'; break;
      case 'posix': {
        var p0 = parsePosix(era.posix.split(',')[0]);
        var p1 = parsePosix(era.posix.split(',')[1]);
        var wk0 = p0[1] === 5 ? (lang === 'zh' ? '最后' : 'last') : lang === 'zh' ? '第' + p0[1] + '个' : 'week ' + p0[1];
        var wk1 = p1[1] === 5 ? (lang === 'zh' ? '最后' : 'last') : lang === 'zh' ? '第' + p1[1] + '个' : 'week ' + p1[1];
        var dw = ['日', '一', '二', '三', '四', '五', '六'];
        rule = (lang === 'zh'
          ? p0[0] + '月' + wk0 + '周' + dw[p0[2]] + ' → ' + p1[0] + '月' + wk1 + '周' + dw[p1[2]]
          : 'M' + p0[0] + ' ' + wk0 + ' ' + ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][p0[2]] + ' → M' + p1[0] + ' ' + wk1 + ' ' + ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][p1[2]]);
        if (era.hemiS) rule += (lang === 'zh' ? '（跨年）' : ' (cross-year)');
        break;
      }
      case 'fixed': rule = (lang === 'zh'
        ? era.start[0] + '月' + era.start[1] + '日 → ' + era.end[0] + '月' + era.end[1] + '日'
        : era.start[1] + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][era.start[0]-1] + ' → ' + era.end[1] + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][era.end[0]-1]);
        if (era.hemiS) rule += (lang === 'zh' ? '（跨年）' : ' (cross-year)');
        break;
      case 'dates': rule = (lang === 'zh' ? '逐日表（' + era.dates.length + ' 段）' : 'Explicit dates (' + era.dates.length + ' ranges)'); break;
      case 'varies': rule = (lang === 'zh' ? '规则多变' : 'Rules varied'); break;
    }
    var note = era.note ? (era.note[t] || era.note.zh) : '';
    return { rule: rule, note: note };
  }

  return {
    ZONES: ZONES,
    BOXES: BOXES,
    eraFor: eraFor,
    dstHoursAt: dstHoursAt,
    dstPeriod: dstPeriod,
    matchBox: matchBox,
    detectDst: detectDst,
    zoneList: zoneList,
    describeEra: describeEra
  };
});
