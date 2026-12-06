# HANDOFF — cortico-world-time-anchor v0.1.0

- **交付日期**：2026-12-06
- **项目目录**：`E:\deep seek\time-world`
- **包名 / World ID**：`cortico-world-time-anchor` / `time-anchor`（Cortico API v6，零外部依赖，Node >= 22 原生 ESM）
- **当前状态**：已结项（25/25 单元测试通过，已通过 Junction 挂载至 `E:\Coopanion`）

---

## 1. 解决的问题与核心架构

针对 Coopanion 桌宠的时间概念混乱（跨天混淆、长间隔无感、短间隔几十秒就催“视频看完了没”或瞬移），本插件采用 **「0 主动唤醒 + 保 Prompt Cache + 现实耗时约束」** 设计：

1. **固定系统前缀（100% 吃满 Prompt Cache）**
   - [ENV_PROMPT.md](ENV_PROMPT.md)（425 字符）：固定注入配置时区 `{{time_anchor.timezone}}`、自然日 `00:00` 切换规则、历史消息相对日期解释规则、现实耗时与禁止瞬移约束。
   - `envPromptVars()` 严格保持纯函数无副作用（WebUI 预览 / dry-mount 不污染任何时间戳）。
2. **随自然事件搭顺风车（`piggyback`，0 次额外唤醒）**
   - 通过 `host.pushDeferred(..., { trigger: 'piggyback' })` 随用户消息/自然事件批次附带时间事实：
     - **短间隔（默认 `shortGapAnchor: true`）**：`< gapThresholdMin` 时附带秒/分钟节奏（如 `时间节奏：距上一轮主会话活跃仅 49 秒（不足 1 分钟）。`，约 15–25 tokens/轮）。
     - **跨自然日 / 长间隔（≥ 120 分钟）**：附带基准时刻与大致间隔。
     - **时钟回拨**：标记异常并保留高水位时间戳，不把负差值截成 0。
3. **1 个只读工具：`time_anchor_check({ target?, base? })`**
   - 仅 397 字符 schema；支持查询当前精确时间/作息归属/主会话活跃间隔，或计算两个明确日期/时刻之间的**自然日差**与**实际时长**（拒收缺年份日期，纯日期不伪造时分秒精度）。
4. **可观测前端面板：`时间锚点观测台`**
   - [src/webui.js](src/webui.js)：纯只读状态观测卡片（当前时钟、作息归属、上次活跃、距上次活跃时长、`piggyback` 队列与下次触发预测）+ 只读日期差演练器。

---

## 2. 文件清单

| 文件 | 作用 |
|---|---|
| `package.json` / `describe.json` | Cortico API v6 世界元数据与工具声明 |
| `ENV_PROMPT.md` | 固定环境提示词规则 |
| `src/index.js` | `WorldDefinition` 入口（`create()` 纯函数） |
| `src/config.js` | 默认配置：`gapThresholdMin: 120`, `sleepBoundaryHour: 4`, `shortGapAnchor: true` |
| `src/time.js` | 严格日期解析、时区日历差、作息归属、短/长间隔格式化 |
| `src/state.js` | `dataDir/time-anchor-state.json` 持久化与损坏备份降级 |
| `src/world.js` | `TimeAnchorWorld`（`piggyback`、`time_anchor_check`、`webUi` RPC） |
| `src/webui.js` | 前端「时间锚点观测台」 |
| `tools/install-coo.mjs` | 一键备份并挂载到 `E:\Coopanion` 的脚本 |
| `test/time.test.js` / `test/world.test.js` | 25 项全覆盖单元测试 |

---

## 3. 本机挂载情况（`E:\Coopanion`）

* **扩展真身（Junction）**：`E:\Coopanion\data\extensions\vendor\cortico-world-time-anchor` → `E:\deep seek\time-world`
* **模块链接（Junction）**：`E:\Coopanion\data\extensions\node_modules\cortico-world-time-anchor` → 上述 vendor 目录
* **已修改配置（已自动备份）**：
  * `E:\Coopanion\data\extensions\package.json`（备份：`package.json.bak-2026-12-06T06-55-24`）
  * `E:\Coopanion\data\home\companion\config.json`（备份：`config.json.bak-2026-12-06T06-55-24`，已启用 `worlds['time-anchor']`）

---

## 4. 验证与常用命令

```powershell
# 运行全部单元测试（预期 25/25 通过）
node --test "E:\deep seek\time-world\test\*.test.js"

# 如需重新挂载到其他 Coopanion 目录（需先退出 Coopanion）
node "E:\deep seek\time-world\tools\install-coo.mjs" --coo "E:\Coopanion"
```
