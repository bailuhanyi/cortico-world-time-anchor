# PROJECT_STATE — cortico-world-time-anchor

- **项目目录**：`E:\deep seek\time-world`
- **包名 / World ID**：`cortico-world-time-anchor` / `time-anchor`（Cortico API v6）
- **GitHub 仓库**：`https://github.com/bailuhanyi/cortico-world-time-anchor`（`main` 分支）
- **当前版本**：`0.1.3`（待发布至 npm）
- **测试命令**：`node --test "E:\deep seek\time-world\test\*.test.js"`（28/28 通过）

## 👤 用户已拍板决策
1. 目标：解决 Coopanion 桌宠时间概念混乱（跨天、互动间隔、短间隔节奏、历史相对时间差）。
2. 成本约束：**0 次额外唤醒**（不设主动推事件定时器）+ **Prompt Cache 友好**（前缀固定，不每轮变动）。
3. 提示词边界：移除 `ENV_PROMPT.md` 中的“长距离瞬移”限制；跨世界通道速查卡与积压分诊已放入宿主 `E:\Coopanion\data\home\companion\workspace\CONSTITUTION.md`，不污染 `time-world`。
4. UI 定位：「时间锚点观测台」仅保留纯只读观测（主时钟 Hero、配置胶囊、下一轮模型可见锚点预览、4 张状态卡、`实时观测 (5s)` 开关），不保留日期差演练器与原始 JSON；配置项通过 `webUi().config` 开放给用户编辑。
5. 封面图标：`assets/icon.png`（512×512 PNG，符合 `cortico.icon` 仅支持 `.png/.webp/.svg` 校验）。

## 🔧 工人 / 实现备注
- 已完成 `README.md` 口语化改写、`package.json` 仓库/作者/协议/图标元数据补全。
- 实测 `E:\Coopanion\data\home\companion\data\usage.jsonl`：插件自身 `piggyback` 仅新增 ~19 tokens/次；宿主 `cost.ts` 面板占比按当轮新增比例分摊了 ~200k 历史缓存基数。
- **已修复配置不同步**：`src/world.js` 中 `webUi().config[0].schema.properties` 原先使用裸键名导致写入 `config.json` 根目录；已改为 `worlds.time-anchor.*` 路径前缀并补齐 `'x-hot': true` 与 `gapThresholdMin` 上界。
- **Codex 全面复审与顺手修复**：已通过 Codex 完成只读复审，修复了回合跨午夜时 `onTurnEnded()` 提前覆盖 `lastDayKey` 导致漏报跨日锚点（P1），以及 `shortPaceGap` 在 59.5s–59.999s 四舍五入显示“仅 60 秒（不足 1 分钟）”（P2）的问题；新增 3 项回归测试，共 28/28 通过。
- **待办（非阻塞）**：若世界在隐藏态下启动/`arm()`，宿主 `pushDeferred()` 会静默丢弃；恢复可见后需重启或由宿主提供可见性变更回调。

## 待办池
- [x] `v0.1.0` 首次发布至 npm 与 GitHub
- [x] 移除瞬移限制、升级观测台 UI、接入 `webUi().config`、封面转 PNG 并升至 `v0.1.1`
- [x] 修复「网页端编辑配置与观测台显示不同步」问题并完成 Codex 全面复审
- [x] `v0.1.3`：短间隔提示附带当前精确时刻、`ENV_PROMPT.md` 补充倒计时/到点核对约束
- [ ] 发布 `v0.1.3` 至 npm（`npm publish`）
