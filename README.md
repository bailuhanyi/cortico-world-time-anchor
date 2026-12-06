<p align="center">
  <img src="./assets/icon.jpg" alt="时间怎么又乱了" width="280" />
</p>

# cortico-world-time-anchor（时间锚点）

> 让桌宠分清「今天 / 昨天 / 刚过去 20 秒还是 3 小时」，同时做到 **0 次额外唤醒**、**不破坏 Prompt Cache**。

适用于 **Coopanion（Cortico World API v6）** 的轻量时间锚点插件（World ID：`time-anchor`）。零外部依赖，要求 Node.js `>= 22`。

---

## 解决什么痛点？

- **刚聊 30 秒就以为你看完了长视频 / 出门吃完了饭**：默认开启 `shortGapAnchor`，短间隔随自然事件附带「仅过去 X 秒 / X 分钟」节奏提示，约束模型尊重现实物理耗时。
- **跨天迷糊 / 隔了半天没感觉**：跨过 `00:00` 或距上次活跃超过阈值（默认 120 分钟）时，自动附带自然日与大致间隔。
- **问“某天距今天几天”瞎猜**：提供只读工具 `time_anchor_check`，严格区分「自然日差」和「实际经过小时数」（纯日期不伪造小时数）。
- **担心定时插件烧钱 / 毁缓存**：**0 个后台定时器、0 次主动唤醒**；固定规则与动态事件分离，不污染系统前缀，实测整体 Prompt Cache 命中率依然稳定。

---

## 核心功能

- **搭顺风车注入（`piggyback`）**：仅随用户消息或自然事件顺路附带时间事实，没人理它时完全静默。
- **固定前缀 + 1 个只读工具**：`ENV_PROMPT.md` 只放固定时区与解释规则；`time_anchor_check({ target?, base? })` 支持精确查时与日期差计算。
- **可观测前端「时间锚点观测台」**：
  - 大号实时时钟 + 作息归属提示；
  - 实时预览「下一轮模型将看到的原话」；
  - 支持在网页端直接修改 **长间隔阈值**、**作息切换小时（0–23 点）** 与 **短间隔节奏开关**（自动保存至 `config.json`）。

---

## 安装与启用

### 在 Coopanion 中安装
- **npm 安装**：在 Coopanion 扩展管理中搜索/安装 `cortico-world-time-anchor`（或在其扩展目录执行 `npm install cortico-world-time-anchor`）。
- **离线导入**：在扩展管理导入 Release / 压缩包中的 `.tgz` 文件。

### 配置示例（`config.json` -> `worlds`）

```json
{
  "time-anchor": {
    "enabled": true,
    "gapThresholdMin": 120,
    "sleepBoundaryHour": 4,
    "shortGapAnchor": true
  }
}
```

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `false` | 是否启用本插件 |
| `gapThresholdMin` | `120` | 长间隔锚点阈值（分钟） |
| `sleepBoundaryHour` | `4` | 作息切换整点（0–23，仅作息提示，不改变 `00:00` 自然日） |
| `shortGapAnchor` | `true` | 短间隔轮次是否附带秒/分钟节奏提示 |

> 时区自动跟随 Coopanion 宿主配置 / 系统时区，无需手动填写。

---

## 边界说明

- 不包含农历、节气、节日或整点报时。
- 不做“睡了一觉 / 醒来”的臆断；仅反映主会话可观察活跃时间。
- 状态文件 `time-anchor-state.json` 采用原子写入，损坏自动备份降级。
