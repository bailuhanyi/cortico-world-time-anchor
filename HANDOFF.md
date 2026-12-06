# HANDOFF — cortico-world-time-anchor（v0.1.1 交接）

- **交接日期**：2026-12-06
- **项目目录**：`E:\deep seek\time-world`
- **宿主目录**：`E:\Coopanion`（通过 Junction 挂载）
- **GitHub 仓库**：`https://github.com/bailuhanyi/cortico-world-time-anchor`
- **npm 包名**：`cortico-world-time-anchor`（线上已有 `0.1.0`；本地已升至 `0.1.1`，待本轮修复后统一发版）
- **测试命令**：`node --test "E:\deep seek\time-world\test\*.test.js"`（当前 25/25 通过）

---

## 1. 当前已完成状态

1. **核心机制与约束**
   - `ENV_PROMPT.md`：固定时区 `{{time_anchor.timezone}}`、自然日 `00:00` 切换、历史相对日期规则、`time_anchor_check` 只读工具说明、现实活动耗时约束（已移除“长距离瞬移”限制）。
   - `piggyback` 搭车注入（0 定时器、0 主动唤醒）：支持跨日/长间隔锚点、`shortGapAnchor` 短间隔秒/分钟节奏、时钟回拨诊断。
   - 宿主 `E:\Coopanion\data\home\companion\workspace\CONSTITUTION.md` 已单独写入跨通道速查与积压分诊，`time-world` 保持纯净。
2. **UI 与发布元数据**
   - `src/webui.js`：纯只读「时间锚点观测台」（主时钟 Hero、3 个配置胶囊、下一轮模型可见锚点预览、4 张状态卡、`实时观测 (5s)` 开关；已移除演练器与原始 JSON）。
   - `src/world.js`：`buildObserverState()` 共享 `formatAnchorText()` 输出 `nextPreviewText`、`gapThresholdMin`、`sleepBoundaryHour`；`webUi()` 声明了 `config` 表单（`gapThresholdMin`、`sleepBoundaryHour`、`shortGapAnchor`）。
   - `assets/icon.png`：512×512 PNG 封面图标（`package.json` 的 `cortico.icon` 指向 `assets/icon.png`）。
   - `README.md` / `package.json` / `LICENSE`：已完成口语化简介与 GitHub 仓库元数据配置。

---

## 2. 当前未决问题（下个窗口优先处理）

### 「网页端修改配置与观测台显示不同步」
- **现象**：用户反馈修改配置后，观测台上的 3 个胶囊仍然显示默认值（`长间隔 ≥120分`、`作息切换 04:00`、`短间隔节奏：开`），且 `E:\Coopanion\data\home\companion\config.json` 中 `worlds['time-anchor']` 仍为 `120 / 4`。
- **排查方向**：
  1. 检查 `E:\Coopanion\resources\app\build\cortico\src\core\config-schema.ts`、`core.ts` 与前端设置提交逻辑：
     - `webUi().config` 字段是否需要显式声明 `'x-hot': true` 或由宿主触发 `reload` / 写入 `config.json`？
     - 宿主保存 `worlds['time-anchor']` 时，是原地修改传入 `create({ cfg })` 的同一个 `cfg` 对象，还是替换了新对象导致 `this.cfg` 仍指向旧引用？
     - 若宿主需要重新实例化或通过特定回调接收新配置，检查 `WorldDefinition` / `World` 是否有配置变更钩子。
  2. 修复后确认：在 Coopanion 改 `sleepBoundaryHour`（如改为 `2`）或 `shortGapAnchor`（改为 `false`）后，不仅 `config.json` 落盘，观测台胶囊与 `renderAnchor()` 也同步生效。

---

## 3. 文件清单

| 文件 | 作用 |
|---|---|
| `package.json` / `describe.json` | Cortico API v6 元数据、工具/事件声明、`assets/icon.png` 图标 |
| `ENV_PROMPT.md` | 固定环境提示词规则 |
| `assets/icon.png` | 512×512 PNG 封面图标 |
| `src/index.js` | `WorldDefinition` 入口 |
| `src/config.js` | 默认配置与参数校验 |
| `src/time.js` | 时区日历差、作息归属、短/长间隔格式化 |
| `src/state.js` | `dataDir/time-anchor-state.json` 持久化与损坏备份降级 |
| `src/world.js` | `TimeAnchorWorld`（`piggyback`、`time_anchor_check`、`webUi`、`config`） |
| `src/webui.js` | 「时间锚点观测台」前端 |
| `test/time.test.js` / `test/world.test.js` | 25 项单元测试 |
| `tools/install-coo.mjs` | 本机 Junction 挂载脚本 |
