<p align="center">
  <img src="./assets/icon.jpg" alt="时间怎么又乱了" width="280" />
</p>

# cortico-world-time-anchor（时间锚点）

> 让桌宠分清「今天 / 昨天 / 刚过去 20 秒还是 3 小时」，同时做到 **0 次额外唤醒**、**不破坏 Prompt Cache**。

适用于 **Coopanion（Cortico World API v6）** 的轻量时间锚点插件（World ID：`time-anchor`）。零外部依赖，要求 Node.js `>= 22`。

---

## 解决什么痛点？

- **刚聊 30 秒就以为你看完了长视频 / 出门吃完了饭**：短间隔聊天也会顺手带上「才过去几十秒 / 几分钟」（默认开启 `shortGapAnchor`），让它心里有数，不再几十秒就脑补你干完一件大事。
- **跨天迷糊 / 隔了半天没感觉**：一过半夜 `00:00` 或隔了好几个小时没聊（默认 120 分钟），再开口时会自动补一句今天几号、隔了多久。
- **问“某天距今天几天”老爱瞎猜**：自带只读查表工具 `time_anchor_check`，只报日期不瞎编小时数，算天数和算时长分开算得明明白白。
- **怕定时插件烧钱 / 毁缓存**：没有后台定时器，平时没人理它绝不主动唤醒；动态时间不往系统固定前缀里塞，实测缓存命中率稳稳的。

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
