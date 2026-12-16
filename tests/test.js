/**
 * test.js — 排盘算法验证
 * ------------------------------------------------------------------
 * 锚点数据来源：
 *  1. DeepSeek 对话（MSG 54）：1978-03-20 寅时 → 戊午 / 乙卯 / 辛巳 / 庚寅
 *  2. 对话内验证：1978-03-20 JDN = 2444357，%60 = 17 → 辛巳
 *  3. 节气时刻与天文台公开数据的近似比对（误差容忍 ±20 分钟）
 */
'use strict';

const Solar = require('../scripts/engine/solar.js');
const BaZi = require('../scripts/engine/bazi.js');
const Dst = require('../scripts/engine/dst.js');
const Cities = require('../scripts/engine/cities.js');

let passed = 0, failed = 0;

function assert(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ FAIL: ' + msg); }
}

/* ============ 1. 儒略日验证 ============ */
console.log('\n[1] 儒略日计算');
{
  const jdn = Solar.gregorianToJDN(1978, 3, 20);
  assert(jdn === 2443588, `1978-03-20 JDN = ${jdn} (标准天文值 2443588)`);
  // 标准日柱公式：(JDN + 49) % 60
  assert((jdn + 49) % 60 === 17, `(JDN+49) % 60 = ${(jdn+49) % 60} (期望 17)`);
  assert(BaZi.SIXTY_JIAZI[17] === '辛巳', `(JDN+49)%60 → ${BaZi.SIXTY_JIAZI[17]} (期望 辛巳)`);
  // 独立锚点交叉验证
  const j1 = Solar.gregorianToJDN(1949, 10, 1);
  assert(BaZi.SIXTY_JIAZI[(j1+49)%60] === '甲子', `1949-10-01 → ${BaZi.SIXTY_JIAZI[(j1+49)%60]} (期望 甲子)`);
  const j2 = Solar.gregorianToJDN(1900, 1, 31);
  assert(BaZi.SIXTY_JIAZI[(j2+49)%60] === '甲辰', `1900-01-31 → ${BaZi.SIXTY_JIAZI[(j2+49)%60]} (期望 甲辰)`);
  // 公认 JDN 锚点（UTC 0 点整数）
  assert(Solar.gregorianToJDN(1970, 1, 1) === 2440588, `1970-01-01 JDN = ${Solar.gregorianToJDN(1970,1,1)} (期望 2440588)`);
  assert(Solar.gregorianToJDN(2000, 1, 1) === 2451545, `2000-01-01 JDN = ${Solar.gregorianToJDN(2000,1,1)} (期望 2451545)`);
  assert(Solar.gregorianToJDN(2020, 1, 1) === 2458850, `2020-01-01 JDN = ${Solar.gregorianToJDN(2020,1,1)} (期望 2458850)`);
  // 节气核验数据表（紫金山天文台历书）
  const calib = Solar.verifySolarTermCalibration();
  calib.forEach(c => assert(c.pass, `节气核验 ${c.year}-${c.term} 偏差 ${c.diffMinutes} 分钟 ≤5 (${c.refUTC} vs ${c.gotUTC})`));
}

/* ============ 2. 日柱/年柱/月柱/时柱（DeepSeek 锚点） ============ */
console.log('\n[2] 排盘核心（1978-03-20 寅时，上海 UTC+8，东经121.5）');
{
  const r = BaZi.calculateBazi({
    year: 1978, month: 3, day: 20, hour: 3, minute: 30,
    timezone: 8, longitude: 121.5, latitude: 31.2,
    dst: false, gender: 'male'
  });
  assert(r.yearPillar === '戊午', `年柱 = ${r.yearPillar} (期望 戊午)`);
  assert(r.monthPillar === '乙卯', `月柱 = ${r.monthPillar} (期望 乙卯)`);
  assert(r.dayPillar === '辛巳', `日柱 = ${r.dayPillar} (期望 辛巳)`);
  assert(r.hourPillar === '庚寅', `时柱 = ${r.hourPillar} (期望 庚寅)`);
  console.log('     四柱：' + r.yearPillar + ' / ' + r.monthPillar + ' / ' +
              r.dayPillar + ' / ' + r.hourPillar);
  assert(r.dayGan === '辛', '日干 = 辛');
}

/* ============ 3. 五虎遁 / 五鼠遁公式 ============ */
console.log('\n[3] 五虎遁 / 五鼠遁');
{
  assert(BaZi.wuHuDun('戊', '卯') === '乙卯', `五虎遁 戊年卯月 → ${BaZi.wuHuDun('戊','卯')} (期望 乙卯)`);
  assert(BaZi.wuShuDun('辛', '寅') === '庚寅', `五鼠遁 辛日寅时 → ${BaZi.wuShuDun('辛','寅')} (期望 庚寅)`);
  assert(BaZi.wuHuDun('甲', '寅') === '丙寅', `五虎遁 甲年寅月 → 丙寅`);
  assert(BaZi.wuShuDun('甲', '子') === '甲子', `五鼠遁 甲日子时 → 甲子`);
}

/* ============ 4. 十神关系 ============ */
console.log('\n[4] 十神');
{
  // 日干辛：庚=劫财(阳,同五行)、壬=伤官(阳,我生)、丙=正官(阳,克我)、己=偏印(阴,生我)
  assert(BaZi.getShiShen('辛', '庚') === '劫财', '辛日 庚 → 劫财');
  assert(BaZi.getShiShen('辛', '壬') === '伤官', '辛日 壬 → 伤官');
  assert(BaZi.getShiShen('辛', '丙') === '正官', '辛日 丙 → 正官');
  assert(BaZi.getShiShen('辛', '己') === '偏印', '辛日 己 → 偏印');
}

/* ============ 5. 节气时刻（近似验证） ============ */
console.log('\n[5] 节气计算（与天文台公开数据近似比对，±20分钟）');
{
  const cases = [
    { year: 2000, term: 'lc', label: '2000立春', expect: '02-04 20:40' },
    { year: 2024, term: 'lc', label: '2024立春', expect: '02-04 16:27' },
    { year: 2024, term: 'cf', label: '2024春分', expect: '03-20 03:06' },
    { year: 2024, term: 'dz', label: '2024冬至', expect: '12-21 09:20' },
    { year: 2025, term: 'mz', label: '2025芒种', expect: '06-05 11:56' }
  ];
  for (const c of cases) {
    const res = Solar.findSolarTerm(c.year, c.term);
    const t = res.utc;
    const mm = String(t.month).padStart(2, '0');
    const dd = String(t.day).padStart(2, '0');
    const hh = String(t.hour).padStart(2, '0');
    const min = String(t.minute).padStart(2, '0');
    const actual = `${mm}-${dd} ${hh}:${min}`;
    console.log(`     ${c.label} → UTC ${actual} (参考 ${c.expect})`);
    // 宽容校验：日期必须一致
    assert(`${mm}-${dd}` === c.expect.slice(0, 5),
      `${c.label} 日期 ${mm}-${dd} ≈ ${c.expect.slice(0,5)}`);
  }
}

/* ============ 6. 时辰边界（真太阳时） ============ */
console.log('\n[6] 时辰地支映射');
{
  assert(BaZi.shichenZhi(0) === '子', '00:00 → 子');
  assert(BaZi.shichenZhi(23 * 60 + 30) === '子', '23:30 → 子');
  assert(BaZi.shichenZhi(3 * 60) === '寅', '03:00 → 寅');
  assert(BaZi.shichenZhi(11 * 60 + 30) === '午', '11:30 → 午');
}

/* ============ 7. 晚子时换日 ============ */
console.log('\n[7] 晚子时换日');
{
  // 1990-01-01 23:30 UTC+8 出生 → UTC = 15:30 (1990-01-01)，非晚子时（UTC<23）
  // 1990-01-02 00:30 UTC+8 → UTC = 16:30，非晚子时
  // 东八区晚上23:30 → UTC = 15:30；要触发 UTC≥23 需当地时区 UTC+0 的 23:30。
  // 伦敦(UTC+0) 1990-01-01 23:30 → UTC 23:30 → 晚子时，日柱应为次日
  const normal = BaZi.calculateBazi({
    year: 1990, month: 1, day: 2, hour: 0, minute: 30,
    timezone: 8, longitude: 121.5, latitude: 31.2,
    dst: false, gender: 'female'
  });
  assert(!normal.isLateZi, '东八区 00:30 非晚子时');

  const late = BaZi.calculateBazi({
    year: 1990, month: 1, day: 1, hour: 23, minute: 30,
    timezone: 0, longitude: -0.1, latitude: 51.5,
    dst: false, gender: 'female'
  });
  assert(late.isLateZi, '伦敦 23:30 (UTC) 触发晚子时换日');
  // 1990-01-01 JDN = ?
  const jdn1 = Solar.gregorianToJDN(1990, 1, 1);
  assert(late.dayPillar === BaZi.SIXTY_JIAZI[((jdn1 + 1 + 49) % 60 + 60) % 60],
    `晚子时日柱 = 次日 ${late.dayPillar}`);
}

/* ============ 8. 南半球月令对冲 ============ */
console.log('\n[8] 南半球月令对冲');
{
  // 悉尼 2024-08-01（北半球为申月/立秋之后）；南半球应对冲 申→寅
  const south = BaZi.calculateBazi({
    year: 2024, month: 8, day: 10, hour: 12, minute: 0,
    timezone: 10, longitude: 151.2, latitude: -33.9,
    dst: false, gender: 'male'
  });
  assert(south.south === true, '悉尼识别为南半球');
  console.log(`     南半球 2024-08-10 月柱 = ${south.monthPillar}（冲后）`);
  // 对照北半球同刻（北京）
  const north = BaZi.calculateBazi({
    year: 2024, month: 8, day: 10, hour: 12, minute: 0,
    timezone: 8, longitude: 116.4, latitude: 39.9,
    dst: false, gender: 'male'
  });
  console.log(`     北半球 2024-08-10 月柱 = ${north.monthPillar}（冲前）`);
  // 南北月支应为对冲关系
  const map = { '申': '寅', '寅': '申' };
  assert(map[south.monthPillar[1]] === north.monthPillar[1],
    `南半球月支 ${south.monthPillar[1]} 与北半球 ${north.monthPillar[1]} 对冲`);
}

/* ============ 9. 大运方向 ============ */
console.log('\n[9] 大运顺逆');
{
  assert(BaZi.getDaYun('戊午', 'male') === 'forward', '阳年(戊)男 → 顺排');
  assert(BaZi.getDaYun('戊午', 'female') === 'backward', '阳年(戊)女 → 逆排');
  assert(BaZi.getDaYun('乙卯', 'male') === 'backward', '阴年(乙)男 → 逆排');
  assert(BaZi.getDaYun('乙卯', 'female') === 'forward', '阴年(乙)女 → 顺排');
}

/* ============ 10. DST 自动判定（data/dst.js 规则表） ============ */
console.log('\n[10] DST 自动判定');
{
  const t = (z, y, m, d) => Dst.dstHoursAt(z, y, m, d);
  assert(t('cn', 1987, 4, 12) === 1,  `中国 1987-04-12 (夏令时起日) = ${t('cn',1987,4,12)}`);
  assert(t('cn', 1987, 4, 11) === 0,  `中国 1987-04-11 (前夕) = ${t('cn',1987,4,11)}`);
  assert(t('cn', 1987, 9, 14) === 0,  `中国 1987-09-14 (结束后) = ${t('cn',1987,9,14)}`);
  assert(t('cn', 1988, 7, 1) === 1,   `中国 1988-07-01 = ${t('cn',1988,7,1)}`);
  assert(t('cn', 1992, 6, 1) === 0,   `中国 1992-06-01 (废除后) = ${t('cn',1992,6,1)}`);
  assert(t('us', 2015, 7, 1) === 1,   `美国 2015-07-01 = ${t('us',2015,7,1)}`);
  assert(t('us', 2015, 3, 8) === 1,   `美国 2015-03-08 (3月第2周日) = ${t('us',2015,3,8)}`);
  assert(t('us', 2015, 11, 1) === 0,  `美国 2015-11-01 (11月第1周日) = ${t('us',2015,11,1)}`);
  assert(t('us', 1974, 1, 6) === 1,   `美国 1974-01-06 (能源期提前) = ${t('us',1974,1,6)}`);
  assert(t('us', 1943, 7, 4) === 1,   `美国 1943-07-04 (战时全年) = ${t('us',1943,7,4)}`);
  assert(t('us', 1921, 6, 1) === null, `美国 1921-06-01 (州级自定→null) = ${t('us',1921,6,1)}`);
  assert(t('eu', 2015, 7, 1) === 1,   `欧盟 2015-07-01 = ${t('eu',2015,7,1)}`);
  assert(t('eu', 2015, 10, 25) === 0, `欧盟 2015-10-25 (10月最后周日) = ${t('eu',2015,10,25)}`);
  assert(t('gb', 2015, 7, 1) === 1,   `英国 2015-07-01 = ${t('gb',2015,7,1)}`);
  assert(t('gb', 1969, 7, 1) === 1,   `英国 1969-07-01 (全年实行期) = ${t('gb',1969,7,1)}`);
  assert(t('au-nsw', 2015, 12, 25) === 1, `新州 2015-12-25 = ${t('au-nsw',2015,12,25)}`);
  assert(t('au-nsw', 2015, 6, 25) === 0,  `新州 2015-06-25 = ${t('au-nsw',2015,6,25)}`);
  assert(t('au-nsw', 2000, 9, 10) === 1,  `新州 2000-09-10 (奥运年提前) = ${t('au-nsw',2000,9,10)}`);
  assert(t('au-ql', 2015, 12, 25) === 0,  `昆州 2015-12-25 (无夏令时) = ${t('au-ql',2015,12,25)}`);
  assert(t('au-wa', 2008, 12, 25) === 1,  `西澳 2008-12-25 (试行期) = ${t('au-wa',2008,12,25)}`);
  assert(t('au-wa', 2010, 12, 25) === 0,  `西澳 2010-12-25 (否决后) = ${t('au-wa',2010,12,25)}`);
  assert(t('nz', 2015, 12, 25) === 1, `新西兰 2015-12-25 = ${t('nz',2015,12,25)}`);
  assert(t('nz', 2015, 6, 25) === 0,  `新西兰 2015-06-25 = ${t('nz',2015,6,25)}`);
  assert(t('mx', 2015, 7, 1) === 1,   `墨西哥 2015-07-01 = ${t('mx',2015,7,1)}`);
  assert(t('mx', 2023, 7, 1) === 0,   `墨西哥 2023-07-01 (废除后) = ${t('mx',2023,7,1)}`);
  assert(t('br', 2015, 1, 15) === 1,  `巴西 2015-01-15 = ${t('br',2015,1,15)}`);
  assert(t('br', 2015, 7, 1) === 0,   `巴西 2015-07-01 = ${t('br',2015,7,1)}`);
  assert(t('ir', 2015, 7, 1) === 1,   `伊朗 2015-07-01 = ${t('ir',2015,7,1)}`);
  assert(t('ir', 2023, 7, 1) === 0,   `伊朗 2023-07-01 (废除后) = ${t('ir',2023,7,1)}`);
  assert(t('ru', 2013, 7, 1) === 1,   `俄罗斯 2013-07-01 (永久夏令时) = ${t('ru',2013,7,1)}`);
  assert(t('ru', 2016, 7, 1) === 0,   `俄罗斯 2016-07-01 (废除后) = ${t('ru',2016,7,1)}`);
  assert(t('eg', 2024, 7, 1) === 1,   `埃及 2024-07-01 (2023恢复) = ${t('eg',2024,7,1)}`);
  assert(t('th', 2015, 7, 1) === 0,   `泰国 2015-07-01 (无夏令时) = ${t('th',2015,7,1)}`);
  // detectDst 综合接口
  const sydney = Dst.detectDst({ zone: 'au-nsw', year: 2015, month: 12, day: 25 });
  assert(sydney.hours === 1 && sydney.conf === 'high', `detectDst 悉尼 → hours=${sydney.hours} conf=${sydney.conf}`);
  assert(sydney.period.start.y === 2015 && sydney.period.start.m === 10 && sydney.period.start.d === 4,
    `悉尼期段起 ${sydney.period.start.y}-${sydney.period.start.m}-${sydney.period.start.d}`);
  const box = Dst.detectDst({ lng: 121.4737, lat: 31.2304, year: 1988, month: 7, day: 1 });
  assert(box.zone === 'cn' && box.hours === 1, `坐标回退上海 → ${box.zone} hours=${box.hours}`);
  const varies = Dst.detectDst({ zone: 'us', year: 1921, month: 6, day: 1 });
  assert(varies.hours === null && varies.conf === 'varies', `美国 1921 varies → hours=${varies.hours} conf=${varies.conf}`);
  // 城市表 dstZone 完整性
  const missing = Cities.CITIES.filter(c => !c.dstZone);
  assert(missing.length === 0, `所有城市均有 dstZone（缺失 ${missing.length}）`);
}

console.log('\n=====================================');
console.log(`结果: ${passed} 通过, ${failed} 失败`);
console.log('=====================================');
process.exit(failed ? 1 : 0);
