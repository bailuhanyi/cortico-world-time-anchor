const DAY_MS = 86_400_000;

export function partsAt(nowMs, timezone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, calendar: 'gregory', numberingSystem: 'latn',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  return Object.fromEntries(formatter.formatToParts(nowMs)
    .filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
}

export function dayKey(nowMs, timezone) {
  const parts = partsAt(nowMs, timezone);
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

export function localTime(nowMs, timezone) {
  const parts = partsAt(nowMs, timezone);
  return `${dayKey(nowMs, timezone)} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function weekdayZh(nowMs, timezone) {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: timezone, weekday: 'short' }).format(nowMs);
}

function dateMs(year, month, day, hour = 0, minute = 0, second = 0, millisecond = 0) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, millisecond);
  if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day || date.getUTCHours() !== hour ||
      date.getUTCMinutes() !== minute || date.getUTCSeconds() !== second) {
    throw new RangeError('日期或时刻不存在，请检查年月日与时分秒。');
  }
  return date.getTime();
}

export function dayNumber(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new TypeError('日期必须使用 YYYY-MM-DD。');
  return dateMs(...match.slice(1).map(Number)) / DAY_MS;
}

export function routineHint(nowMs, timezone, sleepBoundaryHour) {
  const date = dayKey(nowMs, timezone);
  const night = Number(partsAt(nowMs, timezone).hour) < sleepBoundaryHour;
  const routineDate = night ? new Date((dayNumber(date) - 1) * DAY_MS).toISOString().slice(0, 10) : date;
  return { date: routineDate, night, hint: `日历日期 ${date}，作息归属 ${routineDate}${night ? ' 夜间' : ''}（仅作息提示，不表示睡眠事实）。` };
}

function resolveLocal(wallMs, timezone) {
  const offsets = new Set();
  for (const hours of [-48, -24, 0, 24, 48]) {
    const sample = wallMs + hours * 3_600_000;
    const parts = partsAt(sample, timezone);
    offsets.add(dateMs(Number(parts.year), Number(parts.month), Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second)) - sample);
  }
  const candidates = [...offsets].map((offset) => wallMs - offset).filter((candidate) => {
    const parts = partsAt(candidate, timezone);
    return dateMs(Number(parts.year), Number(parts.month), Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second)) === wallMs;
  });
  if (candidates.length !== 1) {
    throw new RangeError('该本地时刻不存在或因时区切换有歧义，请提供带明确偏移的 ISO 时间。');
  }
  return candidates[0];
}

export function parseInput(input, timezone) {
  if (typeof input !== 'string') throw new TypeError('日期/时刻必须为字符串，请补全为 YYYY-MM-DD 或完整时刻。');
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (dateOnly) {
    dayNumber(input);
    return { input, date: input, instantMs: null, precision: 'date' };
  }
  const local = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/.exec(input);
  const iso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(input);
  if (!local && !iso) {
    throw new TypeError('请补全年份：仅接受 YYYY-MM-DD、YYYY-MM-DD HH:mm[:ss] 或带明确偏移的 ISO 时间（如 2026-12-05T12:33:00+08:00）。');
  }
  const match = local ?? iso;
  const wallMs = dateMs(...match.slice(1, 6).map(Number), Number(match[6] ?? 0), Number((iso?.[7] ?? '').padEnd(3, '0')));
  let instantMs;
  if (local) {
    instantMs = resolveLocal(wallMs, timezone);
  } else {
    const offset = iso[8];
    let offsetMinutes = 0;
    if (offset !== 'Z') {
      const hours = Number(offset.slice(1, 3));
      const minutes = Number(offset.slice(4, 6));
      if (hours > 23 || minutes > 59 || offset === '-00:00') throw new RangeError('ISO 偏移无效或未明确，请提供已知偏移。');
      offsetMinutes = (hours * 60 + minutes) * (offset[0] === '+' ? 1 : -1);
    }
    instantMs = wallMs - offsetMinutes * 60_000;
  }
  return { input, date: dayKey(instantMs, timezone), instantMs, precision: 'time' };
}

export function activityInterval(nowMs, observedAtMs, timezone) {
  if (observedAtMs === null) return { status: 'unknown', milliseconds: null, reference: null, note: '无可确认的上次主会话活跃记录；不能推断用户互动间隔。' };
  const milliseconds = nowMs - observedAtMs;
  return {
    status: milliseconds < 0 ? 'clock-rollback' : 'confirmed', milliseconds,
    reference: { instantMs: observedAtMs, iso: new Date(observedAtMs).toISOString(), local: localTime(observedAtMs, timezone) },
    note: milliseconds < 0 ? '时钟回拨：负差值仅用于诊断，无法确认实际经过时长。' : '距可观察的主会话活跃；不保证是用户本人上次互动。',
  };
}

export function checkTime(args, nowMs, timezone, sleepBoundaryHour, observedAtMs) {
  if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some((key) => key !== 'target' && key !== 'base' && key !== 'addMinutes')) {
    throw new TypeError('参数只能包含 target、base 和 addMinutes。');
  }
  if (args.target !== undefined && args.addMinutes !== undefined) {
    throw new TypeError('target 和 addMinutes 不能同时提供。');
  }
  if (args.base !== undefined && args.target === undefined && args.addMinutes === undefined) {
    throw new TypeError('提供 base 时必须同时提供 target 或 addMinutes。');
  }
  const current = {
    instantMs: nowMs, iso: new Date(nowMs).toISOString(), local: localTime(nowMs, timezone),
    timezone, date: dayKey(nowMs, timezone),
  };
  if (args.addMinutes !== undefined) {
    if (typeof args.addMinutes !== 'number' || !Number.isFinite(args.addMinutes)) {
      throw new TypeError('addMinutes 必须是有限数字。');
    }
    const base = args.base === undefined
      ? { input: 'now', date: current.date, instantMs: nowMs, precision: 'time' }
      : parseInput(args.base, timezone);
    if (base.instantMs === null) {
      throw new TypeError('addMinutes 需要具体时刻作为 base，不能使用纯日期。');
    }
    const targetMs = base.instantMs + Math.round(args.addMinutes * 60_000);
    if (!Number.isFinite(targetMs) || Number.isNaN(new Date(targetMs).getTime())) {
      throw new RangeError('推算时刻超出可表示范围。');
    }
    const remainingMs = targetMs - nowMs;
    return {
      timezone,
      base,
      addMinutes: args.addMinutes,
      result: {
        instantMs: targetMs,
        iso: new Date(targetMs).toISOString(),
        local: localTime(targetMs, timezone),
        date: dayKey(targetMs, timezone),
        weekday: weekdayZh(targetMs, timezone),
      },
      vsNow: {
        milliseconds: remainingMs,
        minutes: remainingMs / 60_000,
        status: remainingMs > 0 ? 'remaining' : remainingMs < 0 ? 'passed' : 'now',
      },
      note: '按配置时区与精确时间戳推算，未依赖模型心算。',
    };
  }
  if (args.target === undefined) {
    return { current, routine: routineHint(nowMs, timezone, sleepBoundaryHour), activity: activityInterval(nowMs, observedAtMs, timezone) };
  }
  const target = parseInput(args.target, timezone);
  const base = args.base === undefined
    ? { input: 'now', date: current.date, instantMs: nowMs, precision: 'time' }
    : parseInput(args.base, timezone);
  const durationMs = target.instantMs !== null && base.instantMs !== null ? target.instantMs - base.instantMs : null;
  return {
    timezone, target, base, direction: 'target - base',
    calendarDays: dayNumber(target.date) - dayNumber(base.date),
    duration: durationMs === null ? null : { milliseconds: durationMs, seconds: durationMs / 1000, hours: durationMs / 3_600_000 },
    note: durationMs === null ? '含纯日期输入，仅计算自然日差，不推造实际时长。' : '自然日差按配置时区的日期计算；实际时长按两个明确时刻计算。',
  };
}

export function approximateGap(milliseconds) {
  if (milliseconds < 60_000) return '不足 1 分钟';
  if (milliseconds < 3_600_000) return `约 ${Math.round(milliseconds / 60_000)} 分钟`;
  return `约 ${Math.round(milliseconds / 3_600_000 * 10) / 10} 小时`;
}

export function shortPaceGap(milliseconds) {
  if (milliseconds < 1000) return '不足 1 秒';
  if (milliseconds < 60_000) return `仅 ${Math.min(59, Math.round(milliseconds / 1000))} 秒（不足 1 分钟）`;
  return approximateGap(milliseconds);
}
