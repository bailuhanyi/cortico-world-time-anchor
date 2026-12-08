import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, validateTimezone } from '../src/config.js';
import { dayKey, parseInput, checkTime, routineHint, activityInterval, shortPaceGap, weekdayZh } from '../src/time.js';

const timezone = 'Asia/Shanghai';
const instant = (value) => Date.parse(value);
const check = (args) => checkTime(args, instant('2026-12-06T01:00:00+08:00'), timezone, 4, null);

test('calendar dates switch at local midnight, including year boundaries', () => {
  assert.equal(dayKey(instant('2026-12-05T15:59:59Z'), timezone), '2026-12-05');
  assert.equal(dayKey(instant('2026-12-05T16:00:00Z'), timezone), '2026-12-06');
  assert.equal(dayKey(instant('2026-12-31T16:00:00Z'), timezone), '2027-01-01');
});

test('routine boundary does not change the calendar date', () => {
  const early = check({});
  assert.equal(early.current.date, '2026-12-06');
  assert.equal(early.routine.date, '2026-12-05');
  assert.equal(early.routine.night, true);
  assert.match(early.routine.hint, /日历日期 2026-12-06/);
  assert.equal(routineHint(instant('2026-12-06T04:00:00+08:00'), timezone, 4).night, false);
  assert.equal(routineHint(instant('2027-01-01T01:00:00+08:00'), timezone, 4).date, '2026-12-31');
  assert.equal(routineHint(instant('2026-12-06T00:00:00+08:00'), timezone, 0).date, '2026-12-06');
});

test('date-only differences preserve date precision, leap days and signed direction', () => {
  const result = check({ target: '2027-01-01', base: '2026-12-31' });
  assert.equal(result.calendarDays, 1);
  assert.equal(result.duration, null);
  assert.equal(check({ target: '2024-03-01', base: '2024-02-28' }).calendarDays, 2);
  assert.equal(check({ target: '2026-12-05', base: '2026-12-06' }).calendarDays, -1);
  assert.equal(check({ target: '2026-12-06' }).duration, null);
  assert.equal(check({ target: '2026-12-06 23:00', base: '2026-12-06' }).duration, null);
  assert.equal(parseInput('0001-01-01', timezone).date, '0001-01-01');
});

test('local times and explicit offsets distinguish calendar days from elapsed time', () => {
  const result = check({ target: '2026-12-06 00:10', base: '2026-12-05 23:50:00' });
  assert.equal(result.calendarDays, 1);
  assert.equal(result.duration.milliseconds, 20 * 60_000);
  const equivalent = check({ target: '2026-12-05T16:10:00Z', base: '2026-12-06T00:10:00+08:00' });
  assert.equal(equivalent.calendarDays, 0);
  assert.equal(equivalent.duration.milliseconds, 0);
  assert.equal(check({ target: '2026-12-06T00:59:59.125+08:00' }).duration.milliseconds, -875);
});

test('incomplete years, invalid dates, ambiguous formats and invalid arguments are rejected', () => {
  for (const value of ['12-05 12:33', '12-05', 'tomorrow', '2026/12/05', '2026-12-05T12:33:00', '2026-1-01', '']) {
    assert.throws(() => parseInput(value, timezone), /补全年份/);
  }
  for (const value of ['2026-02-29', '2026-04-31', '0000-01-01', '2026-12-06 24:00', '2026-12-06 12:60', '2026-12-06T12:00:60Z']) {
    assert.throws(() => parseInput(value, timezone), /不存在/);
  }
  for (const value of ['2026-12-06T12:00+24:00', '2026-12-06T12:00+08:60', '2026-12-06T12:00-00:00']) {
    assert.throws(() => parseInput(value, timezone), /偏移/);
  }
  for (const args of [{ base: '2026-12-06' }, { target: null }, { extra: 1 }, [], null]) assert.throws(() => check(args));
});

test('DST changes affect duration and ambiguous or missing local times require offsets', () => {
  const zone = 'America/New_York';
  const result = checkTime({ target: '2026-03-09 00:00', base: '2026-03-08 00:00' }, 0, zone, 4, null);
  assert.equal(result.calendarDays, 1);
  assert.equal(result.duration.hours, 23);
  assert.throws(() => parseInput('2026-03-08 02:30', zone), /不存在或.*歧义/);
  assert.throws(() => parseInput('2026-11-01 01:30', zone), /歧义/);
  const overlap = checkTime({ target: '2026-11-01T01:30:00-05:00', base: '2026-11-01T01:30:00-04:00' }, 0, zone, 4, null);
  assert.equal(overlap.calendarDays, 0);
  assert.equal(overlap.duration.hours, 1);
  assert.equal(parseInput('2026-12-06 12:00', 'Asia/Kathmandu').instantMs, instant('2026-12-06T06:15:00Z'));
});

test('unknown activity and clock rollback never manufacture a zero interval', () => {
  assert.equal(check({}).activity.status, 'unknown');
  const result = activityInterval(1000, 2000, timezone);
  assert.equal(result.status, 'clock-rollback');
  assert.equal(result.milliseconds, -1000);
  assert.equal(activityInterval(0, 0, timezone).status, 'confirmed');
});

test('configuration rejects invalid thresholds, boundaries and timezones', () => {
  assert.deepEqual(readConfig(), { gapThresholdMin: 120, sleepBoundaryHour: 4, shortGapAnchor: true });
  for (const gapThresholdMin of [0, -1, Infinity, NaN, '120']) assert.throws(() => readConfig({ gapThresholdMin }));
  for (const sleepBoundaryHour of [-1, 24, 1.5, '4']) assert.throws(() => readConfig({ sleepBoundaryHour }));
  assert.throws(() => readConfig({ shortGapAnchor: 'true' }));
  assert.throws(() => validateTimezone('Invalid/Zone'));
  assert.throws(() => validateTimezone(''));
});

test('shortPaceGap caps sub-minute seconds at 59 instead of 60', () => {
  assert.equal(shortPaceGap(59_499), '仅 59 秒（不足 1 分钟）');
  assert.equal(shortPaceGap(59_500), '仅 59 秒（不足 1 分钟）');
  assert.equal(shortPaceGap(59_999), '仅 59 秒（不足 1 分钟）');
  assert.equal(shortPaceGap(60_000), '约 1 分钟');
});

test('weekdayZh and addMinutes compute exact target timestamps and remaining time', () => {
  assert.equal(weekdayZh(instant('2026-12-08T09:27:18+08:00'), timezone), '周二');
  const nowMs = instant('2026-12-08T09:27:18+08:00');
  const res = checkTime({ base: '2026-12-08 09:15:51', addMinutes: 20 }, nowMs, timezone, 4, null);
  assert.equal(res.result.local, '2026-12-08 09:35:51');
  assert.equal(res.result.weekday, '周二');
  assert.equal(res.vsNow.status, 'remaining');
  assert.equal(res.vsNow.milliseconds, 513_000);

  const past = checkTime({ addMinutes: -30 }, nowMs, timezone, 4, null);
  assert.equal(past.result.local, '2026-12-08 08:57:18');
  assert.equal(past.vsNow.status, 'passed');
  assert.equal(past.vsNow.minutes, -30);

  assert.throws(() => checkTime({ target: '2026-12-08', addMinutes: 10 }, nowMs, timezone, 4, null));
  assert.throws(() => checkTime({ base: '2026-12-08', addMinutes: 10 }, nowMs, timezone, 4, null));
  assert.throws(() => checkTime({ addMinutes: NaN }, nowMs, timezone, 4, null));
});
