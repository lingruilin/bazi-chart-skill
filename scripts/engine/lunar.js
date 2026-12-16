/**
 * lunar.js — 公历 → 农历（夏历）转换
 * ------------------------------------------------------------------
 * 两种引擎：
 *   1) 数据表 1900–2099（香港天文台《公历与农历日期对照表》），逐日精确。
 *   2) 天文推算 1000–2999（Meeus 朔 + 太阳黄经定中气），数据表范围外使用，
 *      采用与现行农历一致的「定朔 + 无中气置闰」规则，回溯清代以来沿用至今的历法。
 *
 * 数据表编码（每元素一年）：
 *   低 4 位        = 闰月月份（0 表示无闰月）
 *   bit16(0x10000) = 闰月为大月(30 天) 则置 1，否则小月(29 天)
 *   其余 bit17..   = 自正月起每月是否为大月（置 1 = 30 天，0 = 29 天）
 *
 * 基准锚点：1900-01-31 = 庚子年正月初一。
 * 农历日期以北京时间（UTC+8）为日历基准，本引擎输入「当地公历日期」，
 * 适用于中国及传统农历文化圈的出生时间换算。
 * UMD 导出（天文分支依赖 solar.js 求中气）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./solar.js'));
  } else {
    root.Lunar = factory(root.Solar);
  }
})(typeof self !== 'undefined' ? self : this, function (Solar) {
  'use strict';

  // 农历数据 1900–2099（来源：香港天文台公开对照表）
  var LUNAR_INFO = [
    0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,//1900-1909
    0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,//1910-1919
    0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,//1920-1929
    0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,//1930-1939
    0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,//1940-1949
    0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,//1950-1959
    0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,//1960-1969
    0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,//1970-1979
    0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,//1980-1989
    0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x05ac0,0x0ab60,0x096d5,0x092e0,//1990-1999
    0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,//2000-2009
    0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,//2010-2019
    0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,//2020-2029
    0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,//2030-2039
    0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,//2040-2049
    0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06b20,0x1a6c4,0x0aae0,//2050-2059
    0x0a2e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,//2060-2069
    0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,//2070-2079
    0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,//2080-2089
    0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a2d0,0x0d150,0x0f252 //2090-2099
  ];

  var GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  var ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  var SHENGXIAO = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
  var MONTH_CN = ['正','二','三','四','五','六','七','八','九','十','冬','腊'];
  var DAY10 = ['一','二','三','四','五','六','七','八','九','十'];

  /* ---- 儒略日（整数，与 solar.js gregorianToJDN 同算法，保证双引擎一致） ---- */
  function jdn(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) +
      Math.floor(30.6001 * (m + 1)) + d + B - 1524;
  }

  function lYearDays(y) {
    var sum = 348, i;
    for (i = 0x8000; i > 0x8; i >>= 1) sum += (LUNAR_INFO[y - 1900] & i) ? 1 : 0;
    return sum;
  }
  function leapMonth(y) { return LUNAR_INFO[y - 1900] & 0xf; }
  function leapDays(y) {
    if (leapMonth(y)) return (LUNAR_INFO[y - 1900] & 0x10000) ? 30 : 29;
    return 0;
  }
  function monthDays(y, m) {
    return (LUNAR_INFO[y - 1900] & (0x10000 >> m)) ? 30 : 29;
  }

  /** 农历年 → 干支年（如 2024 → 甲辰） */
  function lunarYearGanZhi(y) {
    return GAN[(y - 4) % 10] + ZHI[(y - 4) % 12];
  }
  /** 农历年 → 生肖 */
  function shengXiaoOf(y) { return SHENGXIAO[(y - 4) % 12]; }

  /** 农历日名（初一…廿九/三十） */
  function dayName(d) {
    if (d === 10) return '初十';
    if (d === 20) return '二十';
    if (d === 30) return '三十';
    if (d < 10) return '初' + DAY10[d - 1];
    if (d < 20) return '十' + DAY10[d - 11];
    return '廿' + DAY10[d - 21];
  }

  /** 农历月名（正月…冬月/腊月，闰月加"闰"） */
  function monthName(m, isLeap) {
    return (isLeap ? '闰' : '') + MONTH_CN[m - 1] + '月';
  }

  /* ============================================================
   * 天文推算引擎（Meeus）
   *  - 朔（日月合朔）：Meeus《Astronomical Algorithms》Ch.49，精度约 ±1 分钟
   *  - 中气：复用 solar.js 的太阳黄经二分法（findSolarTerm）
   *  - 规则：冬至所在月为十一月（冬月）；两冬月间隔 12 个完整朔望月时
   *    置闰于两冬月间第一个无中气之月（闰月不占月号）。此即官方
   *    《时宪历》置闰法，正确处理 2033 闰冬月 / 2034 春节 2-19。
   *  - 时间基准：北京时间（UTC+8），与数据表引擎一致
   * ============================================================ */

  var RAD = Math.PI / 180;

  function norm360(deg) {
    return ((deg % 360) + 360) % 360;
  }

  /** 朔的精确时刻（TT 儒略日；ΔT 对 1000–3000 年 < 数分钟，日界判定可忽略） */
  function newMoonJDE(k) {
    var T = k / 1236.85;
    var jde = 2451550.09766 + 29.530588861 * k
      + 0.00015437 * T * T
      - 0.000000150 * T * T * T
      + 0.00000000073 * T * T * T * T;
    var E = 1 - 0.002516 * T - 0.0000074 * T * T;
    var M  = norm360(2.5534 + 29.10535670 * k - 0.0000014 * T * T - 0.00000011 * T * T * T);
    var Mp = norm360(201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T * T * T - 0.000000058 * T * T * T * T);
    var F  = norm360(160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T * T * T + 0.000000011 * T * T * T * T);
    var Om = norm360(124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T * T * T);
    var d =
      -0.40720 * Math.sin(Mp * RAD)
      + 0.17241 * E * Math.sin(M * RAD)
      + 0.01608 * Math.sin(2 * Mp * RAD)
      + 0.01039 * Math.sin(2 * F * RAD)
      + 0.00739 * E * Math.sin((Mp - M) * RAD)
      - 0.00514 * E * Math.sin((Mp + M) * RAD)
      + 0.00208 * E * E * Math.sin(2 * M * RAD)
      - 0.00111 * Math.sin((Mp - 2 * F) * RAD)
      - 0.00057 * Math.sin((Mp + 2 * F) * RAD)
      + 0.00056 * E * Math.sin((2 * Mp + M) * RAD)
      - 0.00042 * Math.sin(3 * Mp * RAD)
      + 0.00042 * E * Math.sin((M + 2 * F) * RAD)
      + 0.00038 * E * Math.sin((M - 2 * F) * RAD)
      - 0.00024 * E * Math.sin((2 * Mp - M) * RAD)
      - 0.00017 * Math.sin(Om * RAD)
      - 0.00007 * Math.sin((Mp + 2 * M) * RAD)
      + 0.00004 * Math.sin((2 * Mp - 2 * F) * RAD)
      + 0.00004 * Math.sin(3 * M * RAD)
      + 0.00003 * Math.sin((Mp + M - 2 * F) * RAD)
      + 0.00003 * Math.sin((2 * Mp + 2 * F) * RAD)
      - 0.00003 * Math.sin((Mp + M + 2 * F) * RAD)
      + 0.00003 * Math.sin((Mp - M + 2 * F) * RAD)
      - 0.00002 * Math.sin((Mp - M - 2 * F) * RAD)
      - 0.00002 * Math.sin((3 * Mp + M) * RAD)
      + 0.00002 * Math.sin(4 * Mp * RAD);
    jde += d;
    // 附加修正（视差/行星，Meeus 表 49.B，适用于 1600–2200；量级 < 30 秒）
    var A1 = 299.77 + 0.107408 * k - 0.009173 * T * T;
    var A2 = 251.88 + 0.016321 * k;
    var A3 = 251.83 + 26.651886 * k;
    var A4 = 349.42 + 36.412478 * k;
    var A5 = 84.66 + 18.206239 * k;
    var A6 = 141.74 + 53.303771 * k;
    var A7 = 207.14 + 2.453732 * k;
    var A8 = 154.84 + 7.306860 * k;
    var A9 = 34.52 + 27.261239 * k;
    var A10 = 207.19 + 0.121824 * k;
    var A11 = 291.34 + 1.844379 * k;
    var A12 = 161.72 + 24.198154 * k;
    var A13 = 239.56 + 25.513099 * k;
    var A14 = 331.55 + 3.592518 * k;
    jde += 0.000325 * Math.sin(A1 * RAD)
        + 0.000165 * Math.sin(A2 * RAD)
        + 0.000164 * Math.sin(A3 * RAD)
        + 0.000126 * Math.sin(A4 * RAD)
        + 0.000110 * Math.sin(A5 * RAD)
        + 0.000062 * Math.sin(A6 * RAD)
        + 0.000060 * Math.sin(A7 * RAD)
        + 0.000056 * Math.sin(A8 * RAD)
        + 0.000047 * Math.sin(A9 * RAD)
        + 0.000042 * Math.sin(A10 * RAD)
        + 0.000040 * Math.sin(A11 * RAD)
        + 0.000037 * Math.sin(A12 * RAD)
        + 0.000035 * Math.sin(A13 * RAD)
        + 0.000023 * Math.sin(A14 * RAD);
    return jde;
  }

  /** 中气 → 农历月号（雨水=1 正月 … 大寒=12 腊月） */
  var ZHONGQI = [
    { id: 'ys', m: 1 }, { id: 'cf', m: 2 }, { id: 'gy', m: 3 }, { id: 'xm', m: 4 },
    { id: 'xz', m: 5 }, { id: 'ds', m: 6 }, { id: 'cs', m: 7 }, { id: 'qf', m: 8 },
    { id: 'sj', m: 9 }, { id: 'xx', m: 10 }, { id: 'dz', m: 11 }, { id: 'dh', m: 12 }
  ];

  var termCache = {};
  function zhongQiJD(yy, id) {
    var key = yy + '_' + id;
    if (!(key in termCache)) termCache[key] = Solar.findSolarTerm(yy, id).jd;
    return termCache[key];
  }

  /** JD(UTC) → 北京日历日期的 JDN（经 jdToGregorian 同一转换，日粒度准确） */
  function beijingJDN(jdUTC) {
    var g = Solar.jdToGregorian(jdUTC + 8 / 24);
    return jdn(g.year, g.month, g.day);
  }

  /** 落在 [d1, d2) 内（北京日 JDN）的中气，返回 {m} 或 null */
  function zhongQiOf(d1, d2, year) {
    for (var yy = year - 2; yy <= year + 2; yy++) {
      for (var i = 0; i < ZHONGQI.length; i++) {
        var dz = beijingJDN(zhongQiJD(yy, ZHONGQI[i].id));
        if (dz >= d1 && dz < d2) return { m: ZHONGQI[i].m, jdn: dz };
      }
    }
    return null;
  }

  /** 北京日 [d1, d2) 内是否含指定中气（id） */
  function hasZhongQi(d1, d2, year, id) {
    for (var yy = year - 2; yy <= year + 2; yy++) {
      var dz = beijingJDN(zhongQiJD(yy, id));
      if (dz >= d1 && dz < d2) return true;
    }
    return false;
  }

  /** 公历 → 农历（天文推算，1000–2999 年）
   *  现行农历两条规则（与《时宪历》及官方 2033 决议一致）：
   *   1. 「冬至所在月为十一月（冬月）」——以冬月为锚。
   *   2. 「置闰于两冬月间第一个无中气之月」——两冬至月间隔
   *      12 个完整朔望月（span=13）时置闰，闰月不占月号。
   *  正月为月号 1 之月；农历年为该年正月朔日的公历年份。 */
  function solarToLunarAstro(y, m, d) {
    var target = jdn(y, m, d);
    // 1. 朔：找 k 使 朔日(k) ≤ target < 朔日(k+1)
    var k = Math.round((target - 2451550) / 29.530588861);
    var d1 = beijingJDN(newMoonJDE(k));
    while (d1 > target) { k--; d1 = beijingJDN(newMoonJDE(k)); }
    while (beijingJDN(newMoonJDE(k + 1)) <= target) { k++; d1 = beijingJDN(newMoonJDE(k)); }

    // 2. 冬月锚（含冬至之月）
    function isDZMonth(i) {
      return hasZhongQi(beijingJDN(newMoonJDE(i)), beijingJDN(newMoonJDE(i + 1)), y, 'dz');
    }
    var k0 = k, g = 0;              // 目标所在农历年之冬月（其朔日 ≤ target）
    while (g++ < 24 && !isDZMonth(k0)) k0--;
    var k1 = k0 + 1, g1 = 0;        // 下一冬月
    while (g1++ < 24 && !isDZMonth(k1)) k1++;
    var k0b = k0 - 1, g2 = 0;       // 上一冬月（用于冬月/腊月/正月前的年份归属）
    while (g2++ < 24 && !isDZMonth(k0b)) k0b--;

    // 3. 各 span 的闰月（span=13 时，两冬月间第一个无中气之月）
    function leapIn(a, b) {
      if (b - a !== 13) return null;
      for (var j = a + 1; j < b; j++) {
        if (!zhongQiOf(beijingJDN(newMoonJDE(j)), beijingJDN(newMoonJDE(j + 1)), y)) return j;
      }
      return null;
    }
    var leapB = leapIn(k0b, k0);
    var leap0 = leapIn(k0, k1);

    // 4. 月号与农历年：自上一冬月顺数至目标月
    //    （闰月不增号；冬月恒为 11；正月为最近月号 1 之月）
    var num = 11, lastZheng = null, isLeap = false;
    for (var idx = k0b + 1; idx <= k; idx++) {
      if (idx === k0) { num = 11; continue; }   // 冬月重置
      if ((leapB !== null && idx === leapB) || (leap0 !== null && idx === leap0)) {
        if (idx === k) isLeap = true;           // 目标即闰月，号不变
      } else {
        num = (num === 12) ? 1 : num + 1;
        if (num === 1) lastZheng = idx;
      }
    }
    var lunarYear = Solar.jdToGregorian(newMoonJDE(lastZheng) + 8 / 24).year;

    var day = target - d1 + 1; // 朔日 = 初一

    return {
      lunarYear: lunarYear,
      isLeap: isLeap,
      lunarMonth: num,
      lunarDay: day,
      ganZhi: lunarYearGanZhi(lunarYear),
      shengxiao: shengXiaoOf(lunarYear),
      monthCn: monthName(num, isLeap),
      dayCn: dayName(day)
    };
  }

  /**
   * 公历 → 农历
   * @returns {object} { lunarYear, isLeap, lunarMonth, lunarDay,
   *   ganZhi, shengxiao, monthCn, dayCn }
   */
  function solarToLunar(y, m, d) {
    if (y >= 1000 && y <= 2999 && !(y >= 1900 && y <= 2099)) {
      if (!Solar) return null; // 缺 solar.js 依赖时优雅降级
      return solarToLunarAstro(y, m, d);
    }
    if (!(y >= 1900 && y <= 2099)) return null;
    // offset = 距庚子年正月初一（1900-01-31）的天数，0 起
    var offset = jdn(y, m, d) - jdn(1900, 1, 31);
    if (offset < 0) return null;

    // 1. 确定农历年（每年天数 = 12 个常规月 + 闰月）
    var ly = 1900, yDays = 0, i;
    for (i = 1900; i < 2100; i++) {
      yDays = lYearDays(i) + leapDays(i);
      if (offset < yDays) { ly = i; break; }
      offset -= yDays;
    }

    // 2. 逐月推进（有闰月时：正常月 → 闰月 → 下一正常月）
    var leap = leapMonth(ly);
    var month = 1, mDays = 0, isLeap = false, day = 1, guard = 0;
    while (true) {
      if (guard++ > 20) break; // 安全兜底（每年至多 13 个月）
      if (leap > 0 && month === leap) {
        mDays = monthDays(ly, month);
        if (offset < mDays) { day = offset + 1; break; }
        offset -= mDays;
        mDays = leapDays(ly);
        if (offset < mDays) { day = offset + 1; isLeap = true; break; }
        offset -= mDays;
        month += 1;
      } else {
        mDays = monthDays(ly, month);
        if (offset < mDays) { day = offset + 1; break; }
        offset -= mDays;
        month += 1;
        if (month > 12) break;
      }
    }

    return {
      lunarYear: ly,
      isLeap: isLeap,
      lunarMonth: month,
      lunarDay: day,
      ganZhi: lunarYearGanZhi(ly),
      shengxiao: shengXiaoOf(ly),
      monthCn: monthName(month, isLeap),
      dayCn: dayName(day)
    };
  }

  return {
    LUNAR_INFO: LUNAR_INFO,
    solarToLunar: solarToLunar,
    solarToLunarAstro: solarToLunarAstro,
    newMoonJDE: newMoonJDE,
    lunarYearGanZhi: lunarYearGanZhi,
    shengXiaoOf: shengXiaoOf,
    dayName: dayName,
    monthName: monthName,
    jdn: jdn
  };
});
