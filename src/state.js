import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dayKey, dayNumber } from './time.js';

export function emptyState(timezone) {
  return { schemaVersion: 1, lastObservedAtMs: null, lastAnchorAtMs: null, lastDayKey: null, timezone };
}

function validateState(state) {
  if (!state || state.schemaVersion !== 1 || typeof state.timezone !== 'string') throw new Error('状态结构或版本无效。');
  for (const key of ['lastObservedAtMs', 'lastAnchorAtMs']) {
    if (state[key] !== null && (!Number.isSafeInteger(state[key]) || !Number.isFinite(new Date(state[key]).getTime()))) throw new Error(`状态字段 ${key} 无效。`);
  }
  new Intl.DateTimeFormat('en', { timeZone: state.timezone }).format(0);
  if (state.lastDayKey !== null) dayNumber(state.lastDayKey);
  if ((state.lastObservedAtMs === null) !== (state.lastDayKey === null) ||
      (state.lastObservedAtMs !== null && dayKey(state.lastObservedAtMs, state.timezone) !== state.lastDayKey) ||
      (state.lastAnchorAtMs !== null && (state.lastObservedAtMs === null || state.lastAnchorAtMs > state.lastObservedAtMs))) {
    throw new Error('状态日期或锚点与活跃时间不一致。');
  }
}

export function openState(dataDir, timezone, warn = () => {}) {
  const path = join(dataDir, 'time-anchor-state.json');
  let state = emptyState(timezone);
  let writable = true;
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      writable = false;
      warn(`状态读取失败，使用内存状态：${error.message}`);
    }
  }
  if (raw !== undefined) {
    try {
      const parsed = JSON.parse(raw);
      validateState(parsed);
      state = {
        schemaVersion: 1, lastObservedAtMs: parsed.lastObservedAtMs, lastAnchorAtMs: parsed.lastAnchorAtMs,
        lastDayKey: parsed.lastObservedAtMs === null ? null : dayKey(parsed.lastObservedAtMs, timezone), timezone,
      };
    } catch (error) {
      const backup = `${path}.corrupt-${Date.now()}-${randomUUID()}`;
      try {
        renameSync(path, backup);
        warn(`状态损坏，原文件已备份至 ${backup}：${error.message}`);
      } catch (backupError) {
        writable = false;
        warn(`状态损坏且备份失败，保留原文件，仅使用内存状态：${backupError.message}`);
      }
    }
  }
  return {
    state,
    save(nextState) {
      if (!writable) return false;
      try {
        mkdirSync(dataDir, { recursive: true });
        const temporary = `${path}.tmp`;
        writeFileSync(temporary, `${JSON.stringify(nextState, null, 2)}\n`, 'utf8');
        renameSync(temporary, path);
        return true;
      } catch (error) {
        warn(`状态保存失败，当前进程继续使用内存状态：${error.message}`);
        return false;
      }
    },
  };
}
