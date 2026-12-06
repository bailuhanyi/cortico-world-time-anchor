export const ID = 'time-anchor';
export const LABEL = '时间锚点';
export const EVENT_TYPE = 'time-anchor.anchor';
export const DEFAULTS = Object.freeze({ enabled: false, gapThresholdMin: 120, sleepBoundaryHour: 4, shortGapAnchor: true });

export function readConfig(cfg = {}) {
  const gapThresholdMin = cfg.gapThresholdMin ?? DEFAULTS.gapThresholdMin;
  const sleepBoundaryHour = cfg.sleepBoundaryHour ?? DEFAULTS.sleepBoundaryHour;
  const shortGapAnchor = cfg.shortGapAnchor ?? DEFAULTS.shortGapAnchor;
  if (!Number.isFinite(gapThresholdMin) || gapThresholdMin <= 0 || gapThresholdMin > Number.MAX_SAFE_INTEGER / 60_000) {
    throw new RangeError('gapThresholdMin 必须是有限的正分钟数。');
  }
  if (!Number.isInteger(sleepBoundaryHour) || sleepBoundaryHour < 0 || sleepBoundaryHour > 23) {
    throw new RangeError('sleepBoundaryHour 必须是 0 至 23 的整数。');
  }
  if (typeof shortGapAnchor !== 'boolean') {
    throw new TypeError('shortGapAnchor 必须是布尔值。');
  }
  return { gapThresholdMin, sleepBoundaryHour, shortGapAnchor };
}

export function validateTimezone(timezone) {
  if (typeof timezone !== 'string' || !timezone.trim()) throw new TypeError('必须提供配置时区。');
  new Intl.DateTimeFormat('en', { timeZone: timezone }).format(0);
  return timezone;
}
