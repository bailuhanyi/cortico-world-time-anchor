# Changelog

## 0.1.4 (2026-12-08)
- `时间锚点` 与 `时间节奏` 注入文本新增中文星期（如 `周二`），降低跨周/周末判断错误。
- `time_anchor_check` 新增 `addMinutes` 只读推算参数，支持在 `base`（缺省为当前时刻）基础上精确推算目标时刻与距今剩余/已过时长，避免模型心算失误。
- 新增 GitHub Actions CI（Node 22 / 24）、`CHANGELOG.md` 与 Cortico v6 配置契约自检测试。

## 0.1.3 (2026-12-08)
- 短间隔 `时间节奏` 提示附带当前精确时刻（`YYYY-MM-DD HH:mm:ss`）。
- `ENV_PROMPT.md` 补充倒计时/到点判断必须核实时间差或调用 `time_anchor_check` 的约束。

## 0.1.2 (2026-12-06)
- 修复 `webUi().config` 属性缺少 `worlds.time-anchor.` 路径前缀导致网页配置与观测台不同步的问题，并补齐 `'x-hot': true` 与 `gapThresholdMin` 上界。
- 修复回合跨午夜时 `onTurnEnded()` 提前覆盖 `lastDayKey` 导致下轮漏报跨日锚点的问题。
- 修复 `shortPaceGap()` 在 59.5s–59.999s 区间四舍五入输出 `仅 60 秒（不足 1 分钟）` 的边界问题。

## 0.1.0
- 首次发布至 npm 与 GitHub：支持 `piggyback` 搭车注入、`time_anchor_check` 只读工具与「时间锚点观测台」前端。
