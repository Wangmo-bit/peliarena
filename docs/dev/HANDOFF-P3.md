# P3短上下文交接

## 固定锚点

- 用户新增授权：开发可拆短任务/新上下文；Lead最终审查/对图/实机验收不变。
- 旧dev会话ea789b2a-de0d-489f-9db0-3e405c3368a4已明确停写、clean、无自己的进程。
- P3基线ceb6aa4；WIP提交 **0a3f3511ba6cee0d5651467965bb1eaedfa1efd7**。它不是P3通过签收。
- 工作树 `/srv/data/projects/worktrees/peliarena-handdrawn`；生产种子仍8个demo。主仓批准图 `docs/design/review-assets/handdrawn-full-v2/` 只读。

## 旧dev自报完成（Lead尚未独立签P3）

后端已实现：catalog demo/live与字段来源、live独立库、通用SVG/demo私标分支；entries详情和art；分版本榜/上海零点基准；completed result真实胜次/本站名次；owner+complete创建share、public只读不可变快照；contact/banner/music配置。

前端已有功能：结果3出口、版本榜与详情、提示词dialog与HTTP复制、Canvas PNG/QR/下载、guest share、音乐默认关/真实play才on/路由不重建。

新测试share真HTTP/SQLite/快照/异设备/上海零点/live独立库、QR解码。旧dev报告 `npm run check` PASS、`npm test`31/31；仅分点手测，不是完整矩阵。

## 尚未完成

1. **视觉**：结果/榜单/详情/提示词/分享对批准电脑07–11、手机03–06；结果偏朴素、分享PNG布局/数字/标题字形；允许按PLAN复用固定艺术字，不准把动态数据/按钮/整页截图当UI。冠军/缩略图仍真实原SVG，不用品牌大鸟代替。
2. **live UI**：API能接live，但多个页面demo徽标/文案尚未按mode条件化。默认目录不改伪真实数据。隔离fixture验证真实元数据流，null不造假。
3. **完整P3前端矩阵**：1440/390及360/430/768/1024，中英、直接刷新、返回、guest分享下载、后续票不改snapshot、图片失败、modal ESC/焦点、音乐失败/切页保持、banner/contact配置。
4. 補前端回归/真实PNG内容/真实QR解码，不能仅有合法PNG头。

## 新短任务分工边界

- UI收尾dev优先只写：web/index.html、app/i18n/ui/share/audio.mjs、4个styles、PLAN允许的hand艺术字与extract脚本、test/css.test.mjs及前端/QR必要测试。**暂不修改server或数据模式合同**；需要后端字段先报Lead。
- 后端可由独立coldreview在冻结只读树审server与接口，**不写代码**。已知live徽标/视觉缺项归UI任务，不据此重开全部P3。
- 发现后端缺陷由Lead收编后另发有限修复；最终同HEAD集成验收，不拿WIP或多个HEAD拼PASS。
- 不改Lead台账/旧tests，不新增依赖，不动Hub/DSH/其他仓/云效/公网/域名。只关自己PID和自己的browser session，禁close-all/同名进程扫描清场。
