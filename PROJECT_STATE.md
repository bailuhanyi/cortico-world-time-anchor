# PROJECT_STATE — cortico-world-time-anchor

- **项目目录**：`E:\deep seek\time-world`
- **包名 / World ID**：`cortico-world-time-anchor` / `time-anchor`（Cortico API v6）
- **当前版本**：`0.1.0`（已结项）
- **测试命令**：`node --test "E:\deep seek\time-world\test\*.test.js"`（25/25 通过）

## 👤 用户已拍板决策
1. 目标：解决 Coopanion 桌宠时间概念混乱（跨天、互动间隔、短间隔节奏、历史相对时间差），不与 `cortico-world-time`（农历/节气/报时）重复。
2. 成本约束：**0 次额外唤醒**（不设主动推事件定时器）+ **Prompt Cache 友好**（前缀固定，不每轮变动）。
3. v1 范围：独立目录 `E:\deep seek\time-world`；采用「固定前缀规则 + `piggyback` 尾部锚点（含短间隔秒/分钟节奏 `shortGapAnchor: true`）+ 1 个只读工具 `time_anchor_check` + 可观测前端 `时间锚点观测台`」；v1 暂不做 `pin`。
4. 队列顺序边界：确认宿主 `loop.ts:664` 下 `piggyback` 排在普通即时事件之后即可。
5. 2026-12-06 用户确认结项。

## 🔧 工人 / 实现备注
- 经 Codex 交叉审阅并对照 `E:\Coopanion` 0.2.28 源码：`envPromptVars()` 严格无副作用；`arm()` 通过 `host.pushDeferred(..., { trigger: 'piggyback' })` 投递；`bus.ts` `take()` 先清队列再渲染。
- 已通过 `tools/install-coo.mjs` 以 Junction 方式挂载到 `E:\Coopanion`（已保留 `.bak-*` 备份）。
- 完整交接见 `HANDOFF.md`。

## 待办池
- [x] 核心实现、可观测前端 WebUI、挂载脚本与 25 项单测通过
- [x] 挂载至 `E:\Coopanion` 并交付 `HANDOFF.md`
- [ ] （后续按需）打包发布 npm 或补充 v0.2 功能
