/**
 * bazi.js — 四柱排盘核心算法 (BaZi / Four Pillars Engine)
 * ------------------------------------------------------------------
 * 依据 DeepSeek 规格 + 经典子平术实现：
 *  1. 当地出生时间 → UTC（统一天文基准）
 *  2. 儒略日 → 日柱（以真太阳时自然日为基底，六十甲子序 = JDN % 60）
 *  3. 真太阳时（钟表 + 地理时差 + 均时差，可跨日）→ 时辰地支
 *  4. 立春 → 年柱
 *  5. 节气(十二"节") → 月柱地支，五虎遁 → 月柱天干
 *  6. 五鼠遁 → 时柱天干
 *  7. 晚子时（真太阳时 ≥ 23:00）换日处理（早子时 0:00–1:00 不进位）
 *  8. 大运起运（阳男阴女顺、阴男阳女逆）+ 流年
 *
 * 理论传承：《渊海子平》《三命通会》《滴天髓》《子平真诠》
 * 天文算法：Jean Meeus（节气）、VSOP87 概念（真太阳时）
 *
 * UMD 导出，浏览器 + Node 通用。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const Solar = require('./solar.js');
    module.exports = factory(Solar);
  } else {
    root.BaZi = factory(root.Solar);
  }
})(typeof self !== 'undefined' ? self : this, function (Solar) {
  'use strict';

  /* ---------------------------------------------------------------
   * 基础表：天干 / 地支 / 六十甲子 / 五行 / 阴阳 / 藏干 / 十神
   * ------------------------------------------------------------- */

  const TIAN_GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const TIAN_GAN_EN = ['Jia', 'Yi', 'Bing', 'Ding', 'Wu', 'Ji', 'Geng', 'Xin', 'Ren', 'Gui'];
  const DI_ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const DI_ZHI_EN = ['Zi', 'Chou', 'Yin', 'Mao', 'Chen', 'Si', 'Wu', 'Wei', 'Shen', 'You', 'Xu', 'Hai'];

  const SIXTY_JIAZI = (function () {
    const list = [];
    for (let i = 0; i < 60; i++) {
      list.push(TIAN_GAN[i % 10] + DI_ZHI[i % 12]);
    }
    return list;
  })();

  /** 天干五行 */
  const GAN_WU_XING = {
    '甲': '木', '乙': '木',
    '丙': '火', '丁': '火',
    '戊': '土', '己': '土',
    '庚': '金', '辛': '金',
    '壬': '水', '癸': '水'
  };

  /** 天干阴阳 */
  const GAN_YIN_YANG = {
    '甲': '阳', '乙': '阴', '丙': '阳', '丁': '阴', '戊': '阳',
    '己': '阴', '庚': '阳', '辛': '阴', '壬': '阳', '癸': '阴'
  };

  /** 地支五行（本气） */
  const ZHI_WU_XING = {
    '子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火',
    '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水'
  };

  /** 地支藏干（按余气→中气→本气排列，本气在末尾） */
  const ZHI_CANG_GAN = {
    '子': ['癸'],
    '丑': ['己', '癸', '辛'],
    '寅': ['甲', '丙', '戊'],
    '卯': ['乙'],
    '辰': ['戊', '乙', '癸'],
    '巳': ['丙', '庚', '戊'],
    '午': ['丁', '己'],
    '未': ['己', '丁', '乙'],
    '申': ['庚', '壬', '戊'],
    '酉': ['辛'],
    '戌': ['戊', '辛', '丁'],
    '亥': ['壬', '甲']
  };

  /** 地支阴阳 */
  const ZHI_YIN_YANG = {
    '子': '阳', '丑': '阴', '寅': '阳', '卯': '阴', '辰': '阳', '巳': '阴',
    '午': '阳', '未': '阴', '申': '阳', '酉': '阴', '戌': '阳', '亥': '阴'
  };

  /** 五行相生：木→火→土→金→水→木 */
  const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };
  /** 五行相克：木→土→水→火→金→木 */
  const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };

  /**
   * 十神关系（以日干与五行、阴阳推出）：
   * 与我五行相同：比肩/劫财（阴阳同/异）
   * 生我者：正印/偏印（阴阳异/同）
   * 我生者：食神/伤官（阴阳同/异）
   * 我克者：正财/偏财（阴阳异/同）
   * 克我者：正官/七杀（阴阳异/同）
   */
  function getShiShen(dayGan, otherGan) {
    if (dayGan === otherGan) return '比肩';
    const my = GAN_WU_XING[dayGan], ot = GAN_WU_XING[otherGan];
    const sameYin = GAN_YIN_YANG[dayGan] === GAN_YIN_YANG[otherGan];
    if (my === ot) return sameYin ? '比肩' : '劫财';               // 同五行
    // 生我（印）：SHENG[ot]===my，即 ot 的五行生我。异性=正印，同性=偏印
    if (SHENG[ot] === my) return sameYin ? '偏印' : '正印';
    // 我生（食伤）：SHENG[my]===ot，即我的五行生 ot。同性=食神，异性=伤官
    if (SHENG[my] === ot) return sameYin ? '食神' : '伤官';
    // 我克（财）：KE[my]===ot，即我的五行克 ot。异性=正财，同性=偏财
    if (KE[my] === ot)    return sameYin ? '偏财' : '正财';
    // 克我（官杀）：KE[ot]===my，即 ot 的五行克我。异性=正官，同性=七杀
    if (KE[ot] === my)    return sameYin ? '七杀' : '正官';
    return '比肩';
  }

  /** 五虎遁（年上起月）：由年干与月支求月干。
   *  口诀：甲己之年丙作首，乙庚之岁戊为头，丙辛岁首寻庚起，
   *        丁壬壬位顺行流，若言戊癸何方发，甲寅之上好追求。 */
  function wuHuDun(yearGan, monthZhi) {
    const first = { '甲': '丙', '己': '丙', '乙': '戊', '庚': '戊',
                    '丙': '庚', '辛': '庚', '丁': '壬', '壬': '壬',
                    '戊': '甲', '癸': '甲' }[yearGan];
    const yinIndex = DI_ZHI.indexOf('寅');
    const zhiIndex = DI_ZHI.indexOf(monthZhi);
    const offset = (zhiIndex - yinIndex + 12) % 12;
    const ganIndex = TIAN_GAN.indexOf(first);
    return TIAN_GAN[(ganIndex + offset) % 10] + monthZhi;
  }

  /** 五鼠遁（日上起时）：由日干与时支求时干。
   *  口诀：甲己还加甲，乙庚丙作初，丙辛从戊起，丁壬庚子居，
   *        戊癸何方发？壬子是真途。 */
  function wuShuDun(dayGan, hourZhi) {
    const first = { '甲': '甲', '己': '甲', '乙': '丙', '庚': '丙',
                    '丙': '戊', '辛': '戊', '丁': '庚', '壬': '庚',
                    '戊': '壬', '癸': '壬' }[dayGan];
    const ziIndex = DI_ZHI.indexOf('子');
    const zhiIndex = DI_ZHI.indexOf(hourZhi);
    const offset = (zhiIndex - ziIndex + 12) % 12;
    const ganIndex = TIAN_GAN.indexOf(first);
    return TIAN_GAN[(ganIndex + offset) % 10] + hourZhi;
  }

  /** 年干支：以公元年直接推（注意：此处的"年"是干支纪年，立春分界由调用方处理） */
  function yearGanZhi(year) {
    const gan = TIAN_GAN[((year - 4) % 10 + 10) % 10];
    const zhi = DI_ZHI[((year - 4) % 12 + 12) % 12];
    return gan + zhi;
  }

  /* ---------------------------------------------------------------
   * 时间标准化 → UTC
   * ------------------------------------------------------------- */

  /**
   * 当地时间 → UTC 日期时刻。
   * @param {number} year 公历年
   * @param {number} month 1-12
   * @param {number} day 1-31
   * @param {number} hour 0-23
   * @param {number} minute 0-59
   * @param {number} tzOffset 当地时区 UTC 偏移（东八区=8，西五区=-5）
   * @param {boolean} dst 是否已应用夏令时（当地钟表时间）
   */
  function toUTC(year, month, day, hour, minute, tzOffset, dst) {
    let h = hour - (dst ? 1 : 0) - tzOffset;
    const d = new Date(Date.UTC(year, month - 1, day, h, minute, 0));
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      second: 0
    };
  }

  /* ---------------------------------------------------------------
   * 真太阳时（定"时辰"）
   * ------------------------------------------------------------- */

  /** 均时差 Equation of Time，Spencer (1971) 近似，精度约 ±1 分钟 */
  function equationOfTime(dayOfYear) {
    const B = (360 / 365) * (dayOfYear - 81); // 度
    return 9.87 * Math.sin(2 * B * Math.PI / 180)
         - 7.53 * Math.cos(B * Math.PI / 180)
         - 1.5  * Math.sin(B * Math.PI / 180); // 分钟
  }

  /** 一年中的第几天（1-365/366） */
  function dayOfYear(year, month, day) {
    return Math.floor((Solar.gregorianToJDN(year, month, day) -
                       Solar.gregorianToJDN(year, 1, 1)) + 1);
  }

  /** 真太阳时（分钟，从 0 点计）。
   *  当地钟表时 + 地理时差 + 均时差。
   *  tzOffset：当地标准时区偏移（不含夏令时）；dst：夏令时是否生效。
   *  地理时差相对钟表实际采用的时区偏移（tzOffset+dst）的中央经线计算：
   *  夏令时把钟表拨快 1 小时，钟表相对太阳的位置也整体前移 1 小时，
   *  故需在偏移里计入 dst（否则真太阳时会偏 +60 分钟，晚子时判定翻转）。 */
  function trueSolarMinutes(hour, minute, longitude, tzOffset, dayOfYear, dst) {
    const standardMinutes = hour * 60 + minute;
    const effOffset = tzOffset + (dst ? 1 : 0);             // 实际钟表时区偏移
    const geoCorrection = 4 * (longitude - effOffset * 15); // 地理时差（分钟）
    const eot = equationOfTime(dayOfYear);
    return standardMinutes + geoCorrection + eot;
  }

  /** 时辰地支：由当地真太阳时分钟数决定（每 2 小时一个时辰）。
   *  子时 23:00–00:59，丑时 01:00–02:59，…… */
  function shichenZhi(tsMin) {
    // 归一化到 [0,1440)
    let m = ((tsMin % 1440) + 1440) % 1440;
    if (m >= 1380 || m < 60) return '子';   // 23:00–23:59 或 00:00–00:59
    const zhiIndex = Math.floor((m - 60) / 120) + 1; // 01:00 起每 2h 进一位
    return DI_ZHI[zhiIndex];
  }

  /* ---------------------------------------------------------------
   * 大运起运
   * ------------------------------------------------------------- */

  /** 大运顺逆：阳年男 / 阴年女 → 顺排；阴年男 / 阳年女 → 逆排。
   *  以出生日期到最近的下一个(顺)/上一个(逆)"节"的天数计，每 3 天为 1 岁。 */
  function getDaYun(yearGan, gender) {
    const yangYear = ['甲', '丙', '戊', '庚', '壬'].indexOf(yearGan[0]) >= 0;
    const forward = (yangYear && gender === 'male') || (!yangYear && gender === 'female');
    return forward ? 'forward' : 'backward';
  }

  /* ---------------------------------------------------------------
   * 主入口：排盘
   * ------------------------------------------------------------- */

  /**
   * 计算四柱。
   * @param {object} input
   *   year, month, day, hour, minute: 当地出生时间
   *   timezone: 时区偏移（东八区=8，西五区=-5）
   *   longitude: 出生地经度（东经正，西经负）
   *   latitude: 出生地纬度（北纬正）——用于南半球月令对冲
   *   dst: 是否启用夏令时（当地钟表已拨快1小时）
   *   gender: 'male' | 'female'（大运顺逆）
   */
  function calculateBazi(input) {
    const { year, month, day, hour, minute, timezone, longitude, latitude, dst, gender } = input;

    // ---- 1. 转 UTC ----
    const utc = toUTC(year, month, day, hour, minute, timezone, !!dst);

    // ---- 2. 真太阳时 → 时辰地支 & 晚子时判定 ----
    // 用户规格（2026-08）：当地钟表时间先换算为当地真太阳时（地理时差 + 均时差），
    // 再按真太阳时判定——早子时（真太阳时 0:00–1:00）日期不进位；
    // 晚子时（真太阳时 23:00–23:59）日期进位次日。
    // 日柱以真太阳时对应的自然日为基底（真太阳时可跨日：如墨尔本夏令时
    // 钟表 00:30 → 真太阳时前一日 23:11，属前一夜晚子时 → 进位后恰为当日）。
    const doy = dayOfYear(year, month, day);
    const tsMin = trueSolarMinutes(hour, minute, longitude, timezone, doy, dst);
    const dayShift = Math.floor(tsMin / 1440); // 真太阳时相对钟表的跨日偏移（0 或 ±1）
    const mNorm = tsMin - dayShift * 1440;     // 真太阳时归一到 [0,1440)
    const isLateZi = mNorm >= 1380;            // 真太阳时 ≥ 23:00 → 晚子时，日柱进位次日
    const hourZhi = shichenZhi(mNorm);

    // ---- 3. 儒略日 → 日柱（真太阳时自然日为基底 + 晚子时换日） ----
    let jdn = Solar.gregorianToJDN(year, month, day) + dayShift;
    if (isLateZi) jdn += 1;
    // 日柱映射基准：标准天文公式 (JDN + 49) % 60。
    // 已用三锚点独立验证：1949-10-01(甲子)、1978-03-20(辛巳)、1900-01-31(甲辰)。
    // 注：JDN 为"0 点基准整数"（2000-01-01 = 2451545），+49 是常数映射；勿改回 50。
    const dayPillar = SIXTY_JIAZI[((jdn + 49) % 60 + 60) % 60];

    // ---- 4. 立春 → 年柱 ----
    const spring = Solar.findSolarTerm(utc.year, 'lc').jd;
    const utcJD = Solar.gregorianToJD(utc.year, utc.month, utc.day, utc.hour, utc.minute, 0);
    const yearPillar = utcJD >= spring ? yearGanZhi(utc.year) : yearGanZhi(utc.year - 1);

    // ---- 5. 节气 → 月柱地支 + 五虎遁 → 月柱 ----
    // 南半球月令对冲（southMonthMode 二选一）：
    //   'recalc'（默认）月支取冲 + 月干重算（五虎遁用对冲后月支）；
    //   'keep'          月支取冲 + 月干不变（沿用北半球月柱的天干）。
    // 两种模式都把起运基准"节"切到对冲后月支对应的节，保证月柱上下游一致。
    const monthInfo = Solar.getMonthZhiBySolarTerm(utc.year, utc.month, utc.day, utc.hour, utc.minute);
    const northZhi = monthInfo.zhi;
    let monthZhi = northZhi;
    let startJD = monthInfo.startJD;      // 月柱起始"节"（monthStart 显示 / 起运基准）
    let birthJDForLuck = utcJD;           // 起运用出生 JD（对冲时换为等效时刻）
    const south = (typeof latitude === 'number') && latitude < 0;
    const southMonthMode = input.southMonthMode === 'keep' ? 'keep' : 'recalc';
    let monthPillar;
    if (south) {
      monthZhi = CHONG[northZhi];
      const sJD = findZhiTermStartJD(utc.year, monthZhi, utcJD);
      if (sJD) {
        startJD = sJD;
        // 对冲只换"节"的标签，不改变出生在月支内的相位（距月支起点的天数）。
        // 等效出生时刻 = 对冲节 + 相位，使起运年龄与月柱自洽。
        birthJDForLuck = sJD + (utcJD - monthInfo.startJD);
      }
      monthPillar = southMonthMode === 'keep'
        ? wuHuDun(yearPillar[0], northZhi)[0] + monthZhi   // 北半球月干 + 对冲月支
        : wuHuDun(yearPillar[0], monthZhi);                // 对冲月支重算月干
    } else {
      monthPillar = wuHuDun(yearPillar[0], monthZhi);
    }

    // ---- 6. 五鼠遁 → 时柱 ----
    // dayPillar 在晚子时时已进位次日，故 dayPillar[0] 即应使用的日干（次日日干）
    const hourPillar = wuShuDun(dayPillar[0], hourZhi);

    // ---- 7. 大运 ----
    const daYunDir = getDaYun(yearPillar, gender);
    const startAge = estimateQiYunAge(birthJDForLuck, startJD, daYunDir);

    // ---- 8. 十神 / 藏干 / 五行统计 ----
    const pillars = [
      { type: 'year',  gan: yearPillar[0],  zhi: yearPillar[1]  },
      { type: 'month', gan: monthPillar[0], zhi: monthPillar[1] },
      { type: 'day',   gan: dayPillar[0],   zhi: dayPillar[1]   },
      { type: 'hour',  gan: hourPillar[0],  zhi: hourPillar[1]  }
    ];
    const dayGanMain = dayPillar[0];
    pillars.forEach(p => {
      p.ganWuXing = GAN_WU_XING[p.gan];
      p.ganYinYang = GAN_YIN_YANG[p.gan];
      p.ganShiShen = getShiShen(dayGanMain, p.gan);
      p.zhiWuXing = ZHI_WU_XING[p.zhi];
      p.zhiYinYang = ZHI_YIN_YANG[p.zhi];
      p.zhiCangGan = ZHI_CANG_GAN[p.zhi].map(g => ({
        gan: g,
        wuXing: GAN_WU_XING[g],
        shiShen: getShiShen(dayGanMain, g)
      }));
    });

    // 五行统计（天干 + 地支藏干，地支本气计 3 分、中气 2 分、余气 1 分，天干计 4 分）
    const wuXingScore = { '木': 0, '火': 0, '土': 0, '金': 0, '水': 0 };
    const ganWeight = 4, zhiWeights = [1, 2, 3]; // 余/中/本
    pillars.forEach(p => {
      wuXingScore[p.ganWuXing] += ganWeight;
      p.zhiCangGan.forEach((c, i) => {
        wuXingScore[c.wuXing] += zhiWeights[i];
      });
    });

    // 身强弱：以日干为中心，印星/比劫（生扶）vs 食伤/财/官杀（耗泄克）。
    // helpScore 为生扶日干的十神力量，drainScore 为耗泄克的力量。
    const HELP_SHISHEN = ['正印', '偏印', '比肩', '劫财'];
    const DRAIN_SHISHEN = ['食神', '伤官', '正财', '偏财', '正官', '七杀'];
    let helpScore = 0, drainScore = 0;
    pillars.forEach(p => {
      if (HELP_SHISHEN.indexOf(p.ganShiShen) >= 0) helpScore += ganWeight;
      else if (DRAIN_SHISHEN.indexOf(p.ganShiShen) >= 0) drainScore += ganWeight;
      p.zhiCangGan.forEach((c, i) => {
        if (HELP_SHISHEN.indexOf(c.shiShen) >= 0) helpScore += zhiWeights[i];
        else if (DRAIN_SHISHEN.indexOf(c.shiShen) >= 0) drainScore += zhiWeights[i];
      });
    });
    const total = helpScore + drainScore;
    const strengthRatio = total > 0 ? helpScore / total : 0.5;
    // >0.55 身强，<0.45 身弱，中间为中和
    const strength = strengthRatio > 0.55 ? 'strong' : (strengthRatio < 0.45 ? 'weak' : 'balanced');

    // 喜用神（简化）：身弱喜生扶（印、比劫），身强喜耗泄（食伤、财、官杀）
    const favorableElems = [];
    const unfavorableElems = [];
    const helpGan = ['正印', '偏印', '比肩', '劫财'];
    const drainGan = ['食神', '伤官', '正财', '偏财', '正官', '七杀'];
    if (strength === 'weak' || strength === 'balanced') {
      // 收集印比劫的五行
      pillars.forEach(p => {
        if (helpGan.indexOf(p.ganShiShen) >= 0 && favorableElems.indexOf(p.ganWuXing) < 0) favorableElems.push(p.ganWuXing);
        p.zhiCangGan.forEach(c => {
          if (helpGan.indexOf(c.shiShen) >= 0 && favorableElems.indexOf(c.wuXing) < 0) favorableElems.push(c.wuXing);
        });
      });
    }
    if (strength === 'strong' || strength === 'balanced') {
      pillars.forEach(p => {
        if (drainGan.indexOf(p.ganShiShen) >= 0 && unfavorableElems.indexOf(p.ganWuXing) < 0) unfavorableElems.push(p.ganWuXing);
        p.zhiCangGan.forEach(c => {
          if (drainGan.indexOf(c.shiShen) >= 0 && unfavorableElems.indexOf(c.wuXing) < 0) unfavorableElems.push(c.wuXing);
        });
      });
    }
    if (strength === 'weak' || strength === 'balanced') {
      unfavorableElems.forEach(e => { if (favorableElems.indexOf(e) < 0) favorableElems.push(e); });
    } else {
      unfavorableElems.forEach(e => { if (favorableElems.indexOf(e) < 0) favorableElems.push(e); });
    }
    // 若收集不足，补齐相生五行
    const ALL_WX = ['木', '火', '土', '金', '水'];
    if (favorableElems.length < 2) {
      const dayWx = GAN_WU_XING[dayGanMain];
      const sheng = SHENG[dayWx];           // 日干所生 → 食伤方向
      const ke = KE[dayWx];                  // 日干所克 → 财方向
      if (favorableElems.indexOf(sheng) < 0) favorableElems.push(sheng);
      if (favorableElems.indexOf(ke) < 0) favorableElems.push(ke);
    }

    return {
      input: { ...input, utc },
      utc,
      jdn,
      isLateZi,
      trueSolarMin: tsMin,
      trueSolarTime: { hour: Math.floor(mNorm / 60), minute: Math.round(mNorm % 60) },
      hourZhi,
      dayPillar, yearPillar, monthPillar, hourPillar,
      pillars,
      dayGan: dayGanMain,
      wuXingScore,
      strength,
      strengthRatio,
      favorableElems,
      daYunDir,
      startAge,
      south,
      southMonthMode,
      solarTerms: {
        springUTC: spring,
        monthStartJD: startJD,
        monthStartUTC: startJD ? Solar.jdToGregorian(startJD) : null
      }
    };
  }

  /** 地支六冲表（用于南半球月令对冲） */
  const CHONG = {
    '子': '午', '午': '子', '丑': '未', '未': '丑',
    '寅': '申', '申': '寅', '卯': '酉', '酉': '卯',
    '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳'
  };

  /** 由月支找出生时刻（UTC JD）之前最近的该月支起始"节"（对冲后起运基准）。
   *  例：北半球子月（大雪）对冲为午月 → 返回最近的芒种时刻。 */
  function findZhiTermStartJD(utcYear, monthZhi, utcJD) {
    const mt = Solar.MONTH_TERMS.find(m => m.zhi === monthZhi);
    if (!mt) return null;
    let best = null;
    for (let yy = utcYear - 1; yy <= utcYear + 1; yy++) {
      const res = Solar.findSolarTerm(yy, mt.termId);
      if (res.jd <= utcJD + 1e-9 && (!best || res.jd > best)) best = res.jd;
    }
    return best;
  }

  /**
   * 起运年龄估算：出生到最近的"节"的天数 ÷ 3 = 岁数。
   * 需要 startJD（月柱起始"节"的时刻）与出生 UTC JD。
   * 顺排取下一个节（实际为当前月柱起始节之后的下一个节），逆排取上一个节。
   * 这里做近似：顺排用当前"节"到下一个"节"的时间比例估算——
   * 精确做法需要额外查找边界节气，此处给出以月柱起始节为基准的近似值。
   */
  function estimateQiYunAge(birthJD, monthStartJD, dir) {
    if (monthStartJD == null) return 0;
    // 近似：出生后（顺排）或出生前（逆排）到最近"节"的天数 / 3
    const days = Math.abs(birthJD - monthStartJD);
    return Math.max(0, Math.round(days / 3 * 10) / 10);
  }

  /** 生成大运序列：从起运岁数起，每十年一大运。
   *  天干地支逐位移（顺/逆）。 */
  function generateDaYun(birthPillar, dir, startAge, count) {
    count = count || 8;
    const list = [];
    const step = dir === 'forward' ? 1 : -1;
    const baseGan = TIAN_GAN.indexOf(birthPillar[0]);
    const baseZhi = DI_ZHI.indexOf(birthPillar[1]);
    for (let i = 0; i < count; i++) {
      const gan = TIAN_GAN[((baseGan + step * (i + 1)) % 10 + 10) % 10];
      const zhi = DI_ZHI[((baseZhi + step * (i + 1)) % 12 + 12) % 12];
      list.push({
        gan, zhi, text: gan + zhi,
        ageStart: startAge + i * 10,
        ageEnd: startAge + i * 10 + 9
      });
    }
    return list;
  }

  /** 流年：从出生年起，公历年份对应的干支。 */
  function yearGanZhiFor(year) {
    return yearGanZhi(year);
  }

  return {
    TIAN_GAN, TIAN_GAN_EN, DI_ZHI, DI_ZHI_EN, SIXTY_JIAZI,
    GAN_WU_XING, GAN_YIN_YANG, ZHI_WU_XING, ZHI_CANG_GAN, ZHI_YIN_YANG,
    SHENG, KE,
    getShiShen, wuHuDun, wuShuDun, yearGanZhi, toUTC,
    equationOfTime, trueSolarMinutes, shichenZhi,
    getDaYun, calculateBazi, generateDaYun, yearGanZhiFor,
    findZhiTermStartJD
  };
});
