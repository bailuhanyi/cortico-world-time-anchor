# cortico-world-time-anchor

Cortico World API v6 时间锚点插件（World ID：`time-anchor`）。零外部依赖，要求 Node.js `>= 22`，无构建步骤。

针对桌面宠物 / 长对话助手常见的时间概念混乱（跨天混淆、长间隔无感、几十秒短间隔就默认对方看完视频或吃完饭），本插件采用 **「0 次额外唤醒 + 保 Prompt Cache + 现实耗时约束」** 设计。

---

## 核心特性

- **0 次额外唤醒（`piggyback` 搭顺风车）**：不设定时器、不主动调用 `pushEvent`，仅通过 `host.pushDeferred(..., { trigger: 'piggyback' })` 随自然事件批次附带时间锚点。
- **Prompt Cache 友好**：`ENV_PROMPT.md` 仅包含固定时区 `{{time_anchor.timezone}}` 与静态解释规则，不把动态时间塞进系统前缀；`envPromptVars()` 严格纯函数无副作用。
- **短间隔节奏 + 跨日/长间隔锚点**：
  - 默认开启 `shortGapAnchor: true`：短间隔（`< gapThresholdMin`）附带秒/分钟节奏提示（如 `时间节奏：距上一轮主会话活跃仅 49 秒（不足 1 分钟）。`），约束模型尊重物理时间流逝。
  - 跨自然日或达到间隔阈值（默认 `120` 分钟）时附带日期与大致间隔。
  - 时钟回拨时输出明确异常与原始差值，保留高水位时间戳，不把负差值截成 0。
- **1 个只读核对工具：`time_anchor_check({ target?, base? })`**
  - 不传参数：返回当前精确时刻、配置时区自然日、作息归属提示与可确认的主会话活跃间隔。
  - 传 `target`（可选 `base`，缺省为现在）：分别返回配置时区的自然日差 `calendarDays` 与精确实际时长 `duration`（拒收缺年份日期，纯日期不伪造精确小时数）。
- **可观测前端面板：`时间锚点观测台`**
  - 提供纯只读状态观测（当前时钟、作息归属、生效配置、上次活跃、距上次活跃时长、`piggyback` 挂起与下一轮模型可见锚点原话预览）。

---

## 安装与配置

### 1. 在 Coopanion 中安装

- **方式一（npm 安装）**：在 Coopanion 扩展管理中安装 `cortico-world-time-anchor`，或在其扩展目录执行：
  ```bash
  npm install cortico-world-time-anchor
  ```
- **方式二（本地 / `.tgz` 离线包）**：通过 Coopanion 扩展管理导入发布包 `.tgz` 或本地目录。

### 2. 启用与配置示例

插件默认 `enabled: false`，请在配置中启用 `time-anchor`：

```json
{
  "worlds": {
    "time-anchor": {
      "enabled": true,
      "gapThresholdMin": 120,
      "sleepBoundaryHour": 4,
      "shortGapAnchor": true
    }
  }
}
```

| 配置项 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `enabled` | `boolean` | `false` | 是否启用本世界 |
| `gapThresholdMin` | `number` | `120` | 长间隔锚点阈值（正分钟数） |
| `sleepBoundaryHour` | `number` | `4` | 作息归属日切换小时（`0–23` 整数，仅作息提示，不改变 `00:00` 自然日） |
| `shortGapAnchor` | `boolean` | `true` | 是否在短间隔轮次附带秒/分钟节奏提示 |

时区自动读取宿主 `ctx.timezone`（实例内固定，切换时区后需重启 World）。

---

## 边界与定位说明

- 不包含农历、节气、节日或定时报时（不与 `cortico-world-time` 重复）。
- 不做“睡了一觉 / 醒来”的臆断；观测对象为主会话活跃，不代表用户本人互动或睡眠状态。
- 状态持久化于 `dataDir/time-anchor-state.json`（原子写入；损坏时自动备份 `.corrupt-*` 并降级为未知历史）。

---

## 开发与测试

```bash
node --test test/*.test.js
```
