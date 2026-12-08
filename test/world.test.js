import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { resolve, join } from 'node:path';
import definition from '../src/index.js';
import { TimeAnchorWorld } from '../src/world.js';
import { emptyState, openState } from '../src/state.js';
import { dayKey } from '../src/time.js';

const timezone = 'Asia/Shanghai';
const dataDir = resolve('virtual-time-anchor-data');
const statePath = join(dataDir, 'time-anchor-state.json');
const instant = (value) => Date.parse(value);

function memoryDisk(context, initial = {}) {
  const files = new Map(Object.entries(initial));
  const calls = [];
  const missing = () => Object.assign(new Error('missing'), { code: 'ENOENT' });
  context.mock.method(fs, 'readFileSync', (path) => {
    calls.push(['read', path]);
    if (!files.has(path)) throw missing();
    return files.get(path);
  });
  context.mock.method(fs, 'mkdirSync', (path) => { calls.push(['mkdir', path]); });
  context.mock.method(fs, 'writeFileSync', (path, text) => {
    calls.push(['write', path]);
    files.set(path, text);
  });
  context.mock.method(fs, 'renameSync', (source, target) => {
    calls.push(['rename', source, target]);
    if (!files.has(source)) throw missing();
    files.set(target, files.get(source));
    files.delete(source);
  });
  syncBuiltinESMExports();
  context.after(() => { context.mock.restoreAll(); syncBuiltinESMExports(); });
  return { files, calls };
}

function fixture(context, { now = '2026-12-05T12:00:00+08:00', previous, cfg = {}, raw } = {}) {
  const seeded = previous === undefined ? undefined : {
    ...emptyState(timezone), lastObservedAtMs: instant(previous), lastDayKey: dayKey(instant(previous), timezone),
  };
  const initial = raw !== undefined ? raw : seeded ? JSON.stringify(seeded) : undefined;
  const disk = memoryDisk(context, initial === undefined ? {} : { [statePath]: initial });
  let nowMs = instant(now);
  let queue = [];
  const warnings = [];
  const world = new TimeAnchorWorld({ cfg, timezone, dataDir }, { clock: () => nowMs });
  const host = {
    log: { warn: (message) => warnings.push(message) },
    pushEvent() { assert.fail('must never push an immediate event'); },
    pushDeferred(spec, opts) {
      assert.deepEqual(opts, { trigger: 'piggyback' });
      queue.push(spec);
      assert.equal(queue.length, 1, 'at most one pending deferred');
    },
  };
  return {
    world, host, disk, warnings,
    setNow(value) { nowMs = typeof value === 'number' ? value : instant(value); },
    pending: () => queue.length,
    async deliver() {
      const batch = queue;
      queue = [];
      return Promise.all(batch.map((spec) => spec.render()));
    },
    take() { const batch = queue; queue = []; return batch; },
    tool: (args = {}) => world.tools()[0].handler(args, {}),
  };
}

test('definition, package and describe metadata agree with API v6', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const describe = JSON.parse(fs.readFileSync(new URL('../describe.json', import.meta.url), 'utf8'));
  assert.equal(pkg.name, 'cortico-world-time-anchor');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.match(pkg.cortico.icon, /\.(png|webp|svg)$/);
  assert.equal(pkg.cortico.api, 6);
  assert.equal(pkg.cortico.kind, 'world');
  assert.equal(pkg.main, './src/index.js');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines.node, '>=22');
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.deepEqual(describe, definition.describe);
  assert.deepEqual(definition.defaults(), { enabled: false, gapThresholdMin: 120, sleepBoundaryHour: 4, shortGapAnchor: true });
  const defaults = definition.defaults();
  for (const group of definition.create({ timezone, dataDir, cfg: {} }).webUi('zh').config) {
    assert.equal(group.owner, `world:${definition.id}`);
    for (const [key, prop] of Object.entries(group.schema.properties)) {
      assert.ok(key.startsWith(`worlds.${definition.id}.`), `invalid config path: ${key}`);
      assert.notEqual(defaults[key.slice(`worlds.${definition.id}.`.length)], undefined);
      assert.equal(prop['x-hot'], true);
    }
  }
  defaults.gapThresholdMin = 5;
  assert.equal(definition.defaults().gapThresholdMin, 120);
});

test('create, envPromptVars and WebUI previews perform no IO, clock reads or scheduling', (context) => {
  const disk = memoryDisk(context);
  const forbidden = () => assert.fail('side effect in preview');
  context.mock.method(Date, 'now', forbidden);
  context.mock.method(globalThis, 'setTimeout', forbidden);
  context.mock.method(globalThis, 'setInterval', forbidden);
  context.mock.method(globalThis, 'setImmediate', forbidden);
  const world = definition.create({ timezone, dataDir, cfg: {} });
  const originalState = structuredClone(world.state);
  const vars = world.envPromptVars();
  vars['time_anchor.timezone'] = 'UTC';
  assert.deepEqual(world.envPromptVars(), { 'time_anchor.timezone': timezone });
  const prompt = world.webUi('en').promptDocs[0];
  assert.equal(prompt.role, 'envPrompt');
  assert.deepEqual(prompt.vars.map((variable) => variable.name), ['time_anchor.timezone']);
  assert.equal(world.webUi().label, '时间锚点');
  assert.deepEqual(world.state, originalState);
  assert.deepEqual(disk.calls, []);
});

test('start queues only one piggyback and no timer; first observation and short gaps are silent when shortGapAnchor is false', async (context) => {
  const setup = fixture(context, { cfg: { shortGapAnchor: false } });
  context.mock.method(globalThis, 'setTimeout', () => assert.fail('timer'));
  context.mock.method(globalThis, 'setInterval', () => assert.fail('timer'));
  await setup.world.start(setup.host);
  await setup.world.start(setup.host);
  assert.equal(setup.pending(), 1);
  assert.equal(setup.disk.files.size, 0);
  assert.deepEqual(await setup.deliver(), [null]);
  assert.equal(setup.pending(), 1);
  setup.setNow('2026-12-05T12:30:00+08:00');
  assert.deepEqual(await setup.deliver(), [null]);
  setup.world.onTurnEnded();
  setup.world.onTurnEnded();
  assert.equal(setup.pending(), 1);
  assert.equal(JSON.parse(setup.disk.files.get(statePath)).lastObservedAtMs, instant('2026-12-05T12:30:00+08:00'));
});

test('shortGapAnchor emits second/minute pacing by default for rapid turns', async (context) => {
  const setup = fixture(context, { previous: '2026-12-06T14:59:32+08:00', now: '2026-12-06T15:00:21+08:00' });
  await setup.world.start(setup.host);
  assert.deepEqual(await setup.deliver(), ['时间节奏：当前 2026-12-06 15:00:21（周日），距上一轮主会话活跃仅 49 秒（不足 1 分钟）。']);
  setup.setNow('2026-12-06T15:02:21+08:00');
  assert.deepEqual(await setup.deliver(), ['时间节奏：当前 2026-12-06 15:02:21（周日），距上一轮主会话活跃约 2 分钟。']);
});

test('midnight emits an anchor below the gap threshold, deduplicates and rearms', async (context) => {
  const setup = fixture(context, { previous: '2026-12-05T23:59:00+08:00', now: '2026-12-06T00:01:00+08:00' });
  await setup.world.start(setup.host);
  const [item] = setup.take();
  assert.match(item.render(), /时间锚点：2026-12-06（周日，Asia\/Shanghai）.*约 2 分钟/);
  assert.equal(item.render(), null);
  assert.equal(setup.pending(), 1);
  assert.deepEqual(await setup.deliver(), [null]);
  const state = JSON.parse(setup.disk.files.get(statePath));
  assert.equal(state.lastAnchorAtMs, instant('2026-12-06T00:01:00+08:00'));
  assert.equal(state.lastDayKey, '2026-12-06');
});

test('gap threshold is inclusive and uses the last activity, not the last anchor', async (context) => {
  const setup = fixture(context, { previous: '2026-12-05T10:00:00+08:00', now: '2026-12-05T12:00:00+08:00', cfg: { shortGapAnchor: false } });
  await setup.world.start(setup.host);
  assert.match((await setup.deliver())[0], /约 2 小时.*2026-12-05 10:00:00/);
  setup.world.onTurnEnded();
  setup.setNow('2026-12-05T13:59:59+08:00');
  assert.deepEqual(await setup.deliver(), [null]);
  setup.setNow('2026-12-05T14:00:00+08:00');
  assert.deepEqual(await setup.deliver(), [null]);
  setup.setNow('2026-12-05T16:00:00+08:00');
  assert.match((await setup.deliver())[0], /约 2 小时/);
});

test('render reads delivery-time clock and turn-end activity becomes the next baseline', async (context) => {
  const setup = fixture(context, { previous: '2026-12-05T23:10:00+08:00', now: '2026-12-05T23:20:00+08:00', cfg: { shortGapAnchor: false } });
  await setup.world.start(setup.host);
  setup.setNow('2026-12-06T12:10:00+08:00');
  assert.match((await setup.deliver())[0], /约 13 小时.*2026-12-05 23:10:00/);
  const during = JSON.parse(await setup.tool());
  assert.equal(during.activity.milliseconds, 13 * 3_600_000);
  setup.setNow('2026-12-06T12:20:00+08:00');
  setup.world.onTurnEnded();
  setup.setNow('2026-12-06T14:10:00+08:00');
  assert.deepEqual(await setup.deliver(), [null]);
  assert.equal(JSON.parse(await setup.tool()).activity.milliseconds, 110 * 60_000);
});

test('rollback emits an anomaly, keeps negative differences and retains the reliable high-water mark', async (context) => {
  const setup = fixture(context, { previous: '2026-12-06T12:00:00+08:00', now: '2026-12-06T11:00:00+08:00' });
  await setup.world.start(setup.host);
  assert.match((await setup.deliver())[0], /时钟异常（回拨）.*-3600000 毫秒/);
  setup.world.onTurnEnded();
  const result = JSON.parse(await setup.tool());
  assert.equal(result.activity.status, 'clock-rollback');
  assert.equal(result.activity.milliseconds, -3_600_000);
  assert.equal(setup.world.state.lastObservedAtMs, instant('2026-12-06T12:00:00+08:00'));
  setup.setNow('2026-12-06T12:00:00+08:00');
  assert.deepEqual(await setup.deliver(), [null]);
});

test('tool detects rollback within a turn even when the prior-turn baseline is older', async (context) => {
  const setup = fixture(context, { previous: '2026-12-05T10:00:00+08:00' });
  await setup.world.start(setup.host);
  await setup.deliver();
  setup.setNow('2026-12-05T11:00:00+08:00');
  assert.equal(JSON.parse(await setup.tool()).activity.status, 'clock-rollback');
});

test('tool returns precise results and validation failures without mutating state or queue', async (context) => {
  const setup = fixture(context);
  await setup.world.start(setup.host);
  const before = structuredClone(setup.world.state);
  const calls = setup.disk.calls.length;
  assert.equal(JSON.parse(await setup.tool()).activity.status, 'unknown');
  assert.equal(JSON.parse(await setup.tool({ target: '2027-01-01', base: '2026-12-31' })).calendarDays, 1);
  const invalid = await setup.tool({ target: '12-05 12:33' });
  assert.equal(invalid.failed, true);
  assert.match(invalid.text, /补全年份/);
  assert.deepEqual(setup.world.state, before);
  assert.equal(setup.disk.calls.length, calls);
  assert.equal(setup.pending(), 1);
  assert.deepEqual(setup.world.tools()[0].tags, ['read']);
});

test('corrupt JSON is preserved verbatim in a backup and degrades to unknown history', async (context) => {
  const setup = fixture(context, { raw: '{broken json\n' });
  await setup.world.start(setup.host);
  const backup = [...setup.disk.files.keys()].find((path) => path.includes('.corrupt-'));
  assert.ok(backup);
  assert.equal(setup.disk.files.get(backup), '{broken json\n');
  assert.equal(setup.world.state.lastObservedAtMs, null);
  assert.match(setup.warnings[0], /已备份/);
  assert.deepEqual(await setup.deliver(), [null]);
  assert.equal(JSON.parse(setup.disk.files.get(statePath)).schemaVersion, 1);
});

test('invalid state fields are backed up rather than trusted', (context) => {
  const disk = memoryDisk(context, { [statePath]: JSON.stringify({ ...emptyState(timezone), lastObservedAtMs: 'yesterday' }) });
  const store = openState(dataDir, timezone);
  assert.deepEqual(store.state, emptyState(timezone));
  assert.equal([...disk.files.keys()].filter((path) => path.includes('.corrupt-')).length, 1);
});

test('failed corruption backup preserves the original and disables writes', (context) => {
  const disk = memoryDisk(context, { [statePath]: 'broken' });
  context.mock.method(fs, 'renameSync', () => { throw new Error('permission denied'); });
  syncBuiltinESMExports();
  const warnings = [];
  const store = openState(dataDir, timezone, (message) => warnings.push(message));
  assert.equal(store.save(emptyState(timezone)), false);
  assert.equal(disk.files.get(statePath), 'broken');
  assert.match(warnings[0], /备份失败/);
});

test('read and write failures degrade safely without destroying the last saved state', (context) => {
  const original = JSON.stringify(emptyState(timezone));
  const disk = memoryDisk(context, { [statePath]: original });
  const warnings = [];
  const store = openState(dataDir, timezone, (message) => warnings.push(message));
  context.mock.method(fs, 'writeFileSync', () => { throw new Error('disk full'); });
  syncBuiltinESMExports();
  assert.equal(store.save(emptyState(timezone)), false);
  assert.equal(disk.files.get(statePath), original);
  assert.match(warnings[0], /保存失败/);
  context.mock.method(fs, 'readFileSync', () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); });
  syncBuiltinESMExports();
  const unreadable = openState(dataDir, timezone, (message) => warnings.push(message));
  assert.equal(unreadable.save(emptyState(timezone)), false);
  assert.match(warnings[1], /读取失败/);
});

test('restart restores activity and timezone changes recompute the stored day', async (context) => {
  const setup = fixture(context, { now: '2026-12-06T01:00:00+08:00' });
  await setup.world.start(setup.host);
  await setup.deliver();
  const restored = openState(dataDir, 'UTC');
  assert.equal(restored.state.lastDayKey, '2026-12-05');
  assert.equal(restored.state.timezone, 'UTC');
  const [stale] = setup.take();
  await setup.world.stop();
  assert.equal(stale.render(), null);
  setup.setNow('2026-12-06T05:00:00+08:00');
  await setup.world.start(setup.host);
  assert.match((await setup.deliver())[0], /约 4 小时/);
  assert.equal(stale.render(), null);
  assert.equal(setup.pending(), 1);
});

test('stop invalidates queued callbacks and unsupported hosts fail before state IO', async (context) => {
  const setup = fixture(context);
  await assert.rejects(setup.world.start({}), /WorldHost.pushDeferred/);
  assert.deepEqual(setup.disk.calls, []);
  await setup.world.start(setup.host);
  await setup.world.stop();
  assert.deepEqual(await setup.deliver(), [null]);
  assert.equal(setup.pending(), 0);
  const calls = setup.disk.calls.length;
  setup.world.onTurnEnded();
  assert.equal(setup.disk.calls.length, calls);
});

test('webUi observer panel is strictly read-only and previews next anchor + check calculation', async (context) => {
  const setup = fixture(context, { now: '2026-12-06T10:00:00+08:00' });
  await setup.world.start(setup.host);
  await setup.deliver();
  const callsAfterFirst = setup.disk.calls.length;
  const ui = setup.world.webUi('zh');
  assert.equal(ui.panels[0].id, 'observer');
  assert.equal(ui.config[0].owner, 'world:time-anchor');
  assert.deepEqual(
    Object.keys(ui.config[0].schema.properties),
    ['worlds.time-anchor.gapThresholdMin', 'worlds.time-anchor.sleepBoundaryHour', 'worlds.time-anchor.shortGapAnchor'],
  );
  for (const prop of Object.values(ui.config[0].schema.properties)) {
    assert.equal(prop['x-hot'], true);
  }

  setup.setNow('2026-12-06T12:30:00+08:00');
  const obs = await ui.invoke('observer', 'state', []);
  assert.equal(obs.today, '2026-12-06');
  assert.equal(obs.gapThresholdMin, 120);
  assert.equal(obs.sleepBoundaryHour, 4);
  assert.equal(obs.armed, true);
  assert.equal(obs.nextWillEmit, true);
  assert.match(obs.nextReason, /120/);
  assert.match(obs.nextPreviewText, /时间锚点：2026-12-06.*约 2\.5 小时/);
  assert.equal(setup.disk.calls.length, callsAfterFirst);
  assert.equal(setup.pending(), 1);

  const calc = await ui.invoke('observer', 'check', [{ target: '2026-12-05 12:30' }]);
  assert.equal(calc.calendarDays, -1);
  assert.equal(calc.duration.milliseconds, -86_400_000);
  assert.equal(setup.disk.calls.length, callsAfterFirst);
});

test('turn ending after midnight does not suppress the next-day calendar anchor', async (context) => {
  const setup = fixture(context, { previous: '2026-12-05T23:59:00+08:00', now: '2026-12-05T23:59:50+08:00', cfg: { shortGapAnchor: false } });
  await setup.world.start(setup.host);
  assert.deepEqual(await setup.deliver(), [null]);
  setup.setNow('2026-12-06T00:00:10+08:00');
  setup.world.onTurnEnded();
  setup.setNow('2026-12-06T00:01:00+08:00');
  assert.match((await setup.deliver())[0], /时间锚点：2026-12-06（周日，Asia\/Shanghai）/);
});

test('in-place cfg updates reflect immediately in observer state', async (context) => {
  const cfg = { gapThresholdMin: 120, sleepBoundaryHour: 4, shortGapAnchor: true };
  const setup = fixture(context, { now: '2026-12-06T03:00:00+08:00', cfg });
  await setup.world.start(setup.host);
  const ui = setup.world.webUi('zh');
  assert.match((await ui.invoke('observer', 'state', [])).routineText, /作息归属 2026-12-05/);
  cfg.gapThresholdMin = 45;
  cfg.sleepBoundaryHour = 2;
  cfg.shortGapAnchor = false;
  const obs = await ui.invoke('observer', 'state', []);
  assert.equal(obs.gapThresholdMin, 45);
  assert.equal(obs.sleepBoundaryHour, 2);
  assert.equal(obs.shortGapAnchor, false);
  assert.match(obs.routineText, /作息归属 2026-12-06/);
});
