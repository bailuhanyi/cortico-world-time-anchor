import { fileURLToPath } from 'node:url';
import { ID, LABEL, EVENT_TYPE, readConfig, validateTimezone } from './config.js';
import { emptyState, openState } from './state.js';
import { dayKey, localTime, weekdayZh, approximateGap, shortPaceGap, checkTime, routineHint } from './time.js';

export const TOOL_SPEC = {
  name: 'time_anchor_check',
  description: '只读核对当前精确时间、作息归属、可确认的主会话活跃间隔，计算 target 相对 base（缺省为现在）的自然日差与实际时长，或从 base 推算 addMinutes 分钟后的目标时刻及距今剩余时长。日期必须含年份；纯日期不计算实际时长。',
  parameters: {
    type: 'object',
    properties: {
      target: { type: 'string', description: 'YYYY-MM-DD、带明确偏移的 ISO 时间，或按配置时区解释的 YYYY-MM-DD HH:mm[:ss]。' },
      base: { type: 'string', description: '同 target 格式；仅随 target 或 addMinutes 使用，省略为当前精确时刻。' },
      addMinutes: { type: 'number', description: '在 base（缺省为现在）基础上加减的分钟数（正数向后、负数向前），用于倒计时/到点推算；不可与 target 同用。' },
    },
    additionalProperties: false,
  },
  tags: ['read'],
};

function formatAnchorText({ nowMs, previous, date, timezone, gapThresholdMin, shortGapAnchor, lastDayKey, lastAnchorAtMs }) {
  if (previous !== null && nowMs < previous) {
    return {
      rollbackDetected: true,
      needsAnchor: false,
      emitAnchor: false,
      emitShort: false,
      text: `时间锚点：时钟异常（回拨）。当前 ${localTime(nowMs, timezone)}（${timezone}），上次主会话活跃为 ${localTime(previous, timezone)}；原始差值 ${nowMs - previous} 毫秒，无法确认实际经过时长，不得按 0 解释。`,
    };
  }
  const needsAnchor = previous !== null && (date !== lastDayKey || nowMs - previous >= gapThresholdMin * 60_000);
  const emitAnchor = needsAnchor && nowMs !== lastAnchorAtMs;
  const emitShort = !needsAnchor && previous !== null && shortGapAnchor && (nowMs - previous >= 1000) && nowMs !== lastAnchorAtMs;
  let text = null;
  if (emitAnchor) {
    const weekday = weekdayZh(nowMs, timezone);
    text = `时间锚点：${date}（${weekday}，${timezone}）。本次互动距上次主会话活跃${approximateGap(nowMs - previous)}（上次为 ${localTime(previous, timezone)}）。`;
  } else if (emitShort) {
    const weekday = weekdayZh(nowMs, timezone);
    text = `时间节奏：当前 ${localTime(nowMs, timezone)}（${weekday}），距上一轮主会话活跃${shortPaceGap(nowMs - previous)}。`;
  }
  return { rollbackDetected: false, needsAnchor, emitAnchor, emitShort, text };
}

export class TimeAnchorWorld {
  constructor({ cfg = {}, timezone, dataDir }, { clock = Date.now } = {}) {
    this.id = ID;
    this.cfg = cfg;
    readConfig(cfg);
    this.timezone = validateTimezone(timezone);
    this.dataDir = dataDir;
    this.clock = clock;
    this.state = emptyState(timezone);
    this.host = null;
    this.store = null;
    this.pending = null;
    this.generation = 0;
    this.turnReference = undefined;
  }

  envPromptVars() {
    return { 'time_anchor.timezone': this.timezone };
  }

  buildObserverState() {
    const nowMs = this.clock();
    const { gapThresholdMin, sleepBoundaryHour, shortGapAnchor } = readConfig(this.cfg);
    const today = dayKey(nowMs, this.timezone);
    const weekday = weekdayZh(nowMs, this.timezone);
    const routine = routineHint(nowMs, this.timezone, sleepBoundaryHour);
    const prev = this.state.lastObservedAtMs;
    const preview = formatAnchorText({
      nowMs,
      previous: prev,
      date: today,
      timezone: this.timezone,
      gapThresholdMin,
      shortGapAnchor,
      lastDayKey: this.state.lastDayKey,
      lastAnchorAtMs: this.state.lastAnchorAtMs,
    });
    const rollbackDetected = preview.rollbackDetected;
    const gapMs = prev === null ? null : nowMs - prev;
    const dayCrossed = prev !== null && !rollbackDetected && today !== this.state.lastDayKey;
    const gapReached = prev !== null && !rollbackDetected && gapMs >= gapThresholdMin * 60_000;
    const shortPaceReached = preview.emitShort;
    const nextWillEmit = Boolean(this.host && this.pending && preview.text !== null);
    const nextReason = rollbackDetected ? '时钟回拨' : dayCrossed ? '跨自然日' : gapReached ? `间隔≥${gapThresholdMin}分` : shortPaceReached ? '短间隔秒/分钟节奏' : '';

    return {
      timezone: this.timezone,
      today,
      weekday,
      nowText: localTime(nowMs, this.timezone),
      routineText: routine.hint,
      lastObservedText: prev === null ? '' : localTime(prev, this.timezone),
      lastAnchorText: this.state.lastAnchorAtMs === null ? '' : localTime(this.state.lastAnchorAtMs, this.timezone),
      gapText: gapMs === null ? '' : rollbackDetected ? `异常（回拨 ${gapMs} ms）` : shortPaceGap(gapMs),
      gapThresholdMin,
      sleepBoundaryHour,
      shortGapAnchor,
      armed: Boolean(this.host && this.pending),
      rollbackDetected,
      nextWillEmit,
      nextReason,
      nextPreviewText: nextWillEmit && preview.text ? preview.text : '',
    };
  }

  webUi(language) {
    const english = language === 'en';
    return {
      label: english ? 'Time Anchor' : LABEL,
      badges: [
        { label: english ? 'Timezone' : '时区', value: this.timezone, tone: 'plain' },
        { label: english ? 'Wake-ups' : '主动唤醒', value: '0', tone: 'on' },
      ],
      panels: [{
        id: 'observer',
        title: english ? 'Time Anchor Observer' : '时间锚点观测台',
        getMethods: ['state'],
      }],
      invoke: async (panel, method, args = []) => {
        if (panel !== 'observer') throw new Error(`Unknown panel: ${panel}`);
        if (method === 'state') return this.buildObserverState();
        if (method === 'check') {
          const { sleepBoundaryHour } = readConfig(this.cfg);
          const nowMs = this.clock();
          const input = args[0] && typeof args[0] === 'object' ? args[0] : {};
          return checkTime(input, nowMs, this.timezone, sleepBoundaryHour, this.state.lastObservedAtMs);
        }
        throw new Error(`Unknown method: ${method}`);
      },
      promptDocs: [{
        key: 'worlds.time-anchor.envPrompt',
        title: english ? 'Time interpretation rules' : '时间解释规则',
        description: english ? 'Fixed rules; dynamic anchors arrive with natural events.' : '固定前缀规则；动态锚点随自然事件投递。',
        path: fileURLToPath(new URL('../ENV_PROMPT.md', import.meta.url)),
        role: 'envPrompt',
        vars: [{ name: 'time_anchor.timezone', description: english ? 'Configured timezone, fixed for this instance (for example Asia/Shanghai).' : '当前配置时区，实例内固定，例如 Asia/Shanghai。', multiline: false }],
      }],
      config: [{
        id: ID,
        owner: `world:${ID}`,
        schema: {
          type: 'object',
          title: english ? 'Time Anchor Settings' : '时间锚点设置',
          description: english
            ? 'Changes save to config.json and apply immediately on the next observation.'
            : '修改后自动保存到 config.json，并在下次观测或自然事件时生效。',
          properties: {
            [`worlds.${ID}.gapThresholdMin`]: {
              type: 'number',
              title: english ? 'Long-gap threshold' : '长间隔阈值',
              description: english
                ? 'Emit a full date/gap anchor when inactive for at least this many minutes.'
                : '距上次主会话活跃达到该分钟数时，附带日期与大致间隔锚点。',
              minimum: 1,
              maximum: Math.floor(Number.MAX_SAFE_INTEGER / 60_000),
              'x-suffix': english ? 'min' : '分钟',
              'x-hot': true,
            },
            [`worlds.${ID}.sleepBoundaryHour`]: {
              type: 'integer',
              title: english ? 'Routine day boundary hour' : '作息切换小时（0–23）',
              description: english
                ? 'Hours before this clock hour belong to the previous routine day (hint only; 00:00 calendar date is unchanged).'
                : '该整点前归入上一作息日（仅作息提示，不改变 00:00 自然日）。',
              minimum: 0,
              maximum: 23,
              'x-suffix': english ? ':00' : '点',
              'x-hot': true,
            },
            [`worlds.${ID}.shortGapAnchor`]: {
              type: 'boolean',
              title: english ? 'Short-gap pacing' : '短间隔秒/分钟节奏',
              description: english
                ? 'Append second/minute pacing on rapid turns below the long-gap threshold.'
                : '未跨日且未达长间隔阈值时，是否附带“仅 X 秒/分钟”节奏提示。',
              'x-hot': true,
            },
          },
        },
      }],
    };
  }

  tools() {
    return [{
      ...structuredClone(TOOL_SPEC),
      handler: async (args = {}) => {
        try {
          const { sleepBoundaryHour } = readConfig(this.cfg);
          const nowMs = this.clock();
          const reference = this.state.lastObservedAtMs !== null && nowMs < this.state.lastObservedAtMs
            ? this.state.lastObservedAtMs
            : this.turnReference === undefined ? this.state.lastObservedAtMs : this.turnReference;
          return JSON.stringify(checkTime(args, nowMs, this.timezone, sleepBoundaryHour, reference));
        } catch (error) {
          return { text: error.message, failed: true };
        }
      },
    }];
  }

  async start(host) {
    if (this.host) return;
    if (typeof host?.pushDeferred !== 'function') throw new TypeError('time-anchor 需要 API v6 WorldHost.pushDeferred(spec, { trigger: "piggyback" })。');
    this.store = openState(this.dataDir, this.timezone, (message) => host.log?.warn?.(message));
    this.state = this.store.state;
    this.host = host;
    this.generation++;
    this.arm();
  }

  async stop() {
    this.host = null;
    this.pending = null;
    this.turnReference = undefined;
    this.generation++;
  }

  arm() {
    if (!this.host || this.pending) return;
    const token = { generation: this.generation, consumed: false };
    this.pending = token;
    try {
      this.host.pushDeferred({
        type: EVENT_TYPE,
        origin: 'external',
        render: () => {
          if (token.consumed || token.generation !== this.generation || !this.host) return null;
          token.consumed = true;
          this.pending = null;
          try {
            return this.renderAnchor();
          } finally {
            this.arm();
          }
        },
      }, { trigger: 'piggyback' });
    } catch (error) {
      this.pending = null;
      throw error;
    }
  }

  renderAnchor() {
    const nowMs = this.clock();
    const previous = this.state.lastObservedAtMs;
    if (this.turnReference === undefined) this.turnReference = previous;
    const date = dayKey(nowMs, this.timezone);
    const { gapThresholdMin, shortGapAnchor } = readConfig(this.cfg);
    const result = formatAnchorText({
      nowMs,
      previous,
      date,
      timezone: this.timezone,
      gapThresholdMin,
      shortGapAnchor,
      lastDayKey: this.state.lastDayKey,
      lastAnchorAtMs: this.state.lastAnchorAtMs,
    });
    if (result.rollbackDetected) return result.text;
    this.state = {
      ...this.state, lastObservedAtMs: nowMs, lastDayKey: date,
      lastAnchorAtMs: (result.emitAnchor || result.emitShort) ? nowMs : this.state.lastAnchorAtMs,
    };
    this.store.save(this.state);
    return result.text;
  }

  onTurnEnded() {
    if (!this.host) return;
    const nowMs = this.clock();
    if (this.state.lastObservedAtMs === null || nowMs >= this.state.lastObservedAtMs) {
      this.state = {
        ...this.state,
        lastObservedAtMs: nowMs,
        lastDayKey: this.state.lastDayKey ?? dayKey(nowMs, this.timezone),
      };
      this.store.save(this.state);
    }
    this.turnReference = undefined;
    this.arm();
  }
}
