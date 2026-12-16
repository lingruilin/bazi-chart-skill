/**
 * cli.test.mjs — end-to-end checks for scripts/bazi.mjs
 * Run: node tests/cli.test.mjs
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, '..', 'scripts', 'bazi.mjs');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ FAIL: ' + msg); }
}

function run(args) {
  const out = execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return JSON.parse(out);
}

console.log('\n[CLI] anchor chart 1978-03-20 03:30 Shanghai (male)');
{
  const r = run(['--date', '1978-03-20', '--time', '03:30', '--city', '上海', '--gender', 'male', '--json']);
  assert(r.yearPillar === '戊午', 'year pillar = 戊午');
  assert(r.monthPillar === '乙卯', 'month pillar = 乙卯');
  assert(r.dayPillar === '辛巳', 'day pillar = 辛巳');
  assert(r.hourPillar === '庚寅', 'hour pillar = 庚寅');
  assert(r.dayMaster.wuXing === '金', 'day master element = 金');
  assert(r.luckPillars && r.luckPillars.length === 8, 'luck pillars = 8');
  assert(r.luckPillars[0].pillar === '丙辰', 'first luck pillar = 丙辰 (forward)');
  assert(r.trueSolar.hourBranch === '寅', 'true solar hour branch = 寅');
}

console.log('\n[CLI] DST auto-detection: New York 1990-06-15 10:00 (female)');
{
  const r = run(['--date', '1990-06-15', '--time', '10:00', '--city', 'New York', '--gender', 'female', '--json']);
  assert(r.location.dst.hours === 1, 'DST detected = +1h');
  assert(r.input.effectiveUtcOffset === -4, 'effective offset = -4');
  assert(r.utc.hour === 14, 'UTC hour = 14');
  assert(r.hourPillar === '癸巳', 'hour pillar = 癸巳 (true solar 09:04 → Si hour)');
  assert(r.daYunDir === 'backward', 'luck direction = backward (yin year + female)');
}

console.log('\n[CLI] manual offset must equal city lookup for the same moment');
{
  const a = run(['--date', '1990-06-15', '--time', '10:00', '--city', 'New York', '--gender', 'female', '--json']);
  const b = run(['--date', '1990-06-15', '--time', '10:00', '--tz', '-4', '--lng', '-74.006', '--lat', '40.7128', '--gender', 'female', '--json']);
  assert(a.dayPillar === b.dayPillar && a.hourPillar === b.hourPillar && a.monthPillar === b.monthPillar,
    'city path and manual --tz path agree on all pillars');
}

console.log('\n[CLI] missing time is flagged, not silently trusted');
{
  const r = run(['--date', '2000-01-01', '--city', 'London', '--gender', 'male', '--json']);
  assert(r.input.timeUnknown === true, 'timeUnknown = true');
  assert(r.notes.some(n => /Birth time not provided/.test(n)), 'warning note is present');
}

console.log('\n[CLI] deterministic output');
{
  const args = ['--date', '1988-11-02', '--time', '06:45', '--city', '台北', '--gender', 'male', '--json'];
  const a = run(args), b = run(args);
  delete a.generatedAt; delete b.generatedAt;
  assert(JSON.stringify(a) === JSON.stringify(b), 'two runs produce identical JSON');
}

console.log('\n=====================================');
console.log(`CLI 结果: ${passed} 通过, ${failed} 失败`);
console.log('=====================================');
process.exit(failed ? 1 : 0);
