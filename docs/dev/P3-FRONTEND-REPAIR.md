# P3最后两个前端组件收敛

基线：集成候选 `8b1149211b21d7f8a025280003ef0f79e47f63e8`，39/39独立机械门绿。已有页面/艺术字/live条件化/后端无需重做。本任务不是新增功能，是兑现已承诺的真实PNG、同一快照、手机保存与参考版式。

## Lead实测证据

- 正常全流程在真实100:18766 HTTP下：135字提示词完整复制、切语言题词不变；音乐点击后实际播放；PK 3/7刷新续，最终冠军真实只赢1场/本站第2名（非硬写7/第1）；正常PNG900×1260与QR可生成。
- 但冷guest给字体延迟3秒/冠军图延迟5秒：下载始终可点，保存的`early-share-card.png`只有纸框/标题/装饰、没有作品/名字/战绩；首次Canvas fillText时字体状态unloaded，标题退化普通黑体。
- 同一guest延迟快照A的作品，再切快照B：当前URL和二维码/页脚属于B（E/7胜/第1），晚到A绘制回共享canvas；`share-race-final.png`出现双重作品/叠字，最终画的是A（B样本/1胜/第2）。服务端JSON本身不可变且正确，是前端跨任务污染。
- share预览只有canvas却承诺长按图片；为手机通用保存，提供实际PNG img，不把实体Safari未验说已验。
- PNG只印日期，不含时刻/版本；不可混榜的分享应带promptVersion与服务器statsAt的HH:mm、明确UTC+8，并用“统计时名次”而非误读成实时。
- 默认390×844结果页约998高，3出口需滚动；参考03在首屏可操作。删重复7/7行、合并版本/统计信息、减少多余字区/letterbox/间距，可保完整原作与字号，不重设计。

## 本次仅写域

web/app.mjs（share生命周期/必要result元信息）、web/share.mjs、web/index.html、web/i18n.mjs、web/styles/pages.css/components.css，必要test/qr.test.mjs/test/css.test.mjs；额外批准一个纯开发验收脚本 `test/share-browser.js`（Playwright CLI run-code函数，非新框架/依赖）。其他文件、server/data/package/艺术资产/既有game逻辑/旧tests/Lead脚本与台账禁写。

## 两个组件必须闭合

### A 分享准备/发布/保存

- 每次snapshot或locale渲染使用独立离屏canvas和捕获的snapshot/token/lang；await资源/字体后只在仍当前的序列发布PNG img、二维码、meta与download URL。旧任务不得写共享可见canvas/覆盖新图；离开页面不出幽灵toast/异常。
- 显式加载Canvas实际使用的手写/正文font-face后再绘制；不是仅等当前`document.fonts.ready`，不能冷手机首次导出黑体。
- 完整PNG ready前下载禁用/真实准备态；图片/字体失败是明确错误与重试当前快照，不能把占位缺作品当成功图。重试不新建share、不改statsAt/名次。
- 实际PNG img预览支持长按；canvas可留内部生成器。下载使用当前完成的缓存输出，保用户点击手势；对象URL按视图生命周期释放，不点击后破坏预览/二次保存。
- PNG小字标版本及完整统计时点（至少HH:mm和UTC+8），原snapshot事实不改；牌面整体既定手绘风格不重画。真实SVG只取原帧，不能品牌大鸟代替。

### B 手机结果版式

- 普通短模型名在390×844时3出口首屏可操作、触区保44/原视觉40；1440×900保持现有布局。可去重复总次数、合版本和统计时间、压空白/艺术图letterbox，图片仍完整contain，字号不少于现有合法档。长名称自然滚动可接受，不能硬裁/缩成微字。

## e72627f后收敛跟进：仅两个迟到回调

分享生成/字体/快照切换/PNG与手机结果已由Lead独立复跑通过，不能重做。隔离live合约UI又实测两个小遗漏：①详情A延迟1.3秒后点B，先正确显示B，迟到A却覆盖；详情pending时回首页后A又在首页弹出。②结果页POST创建share延迟1.3秒，用户已回首页，迟到响应却强制跳回share。只给web/app.mjs及test/share-browser.js补当前意图/序列/路由/关闭失效守卫与实际回归；旧回调不能改新页面、旧错误不能幽灵toast、旧finally不能解锁新请求的按钮。保现UI/数据/后端/艺术字不变，不新增依赖/文件/通用状态框架。

## 证据与停止点

- 基于真实HTTP/SQLite生成两轮Demo快照（1胜与7胜）重跑延迟/切换/提前点击/失败重试/guest PNG、QR与普通版式；新脚本拒对live正式数据自动投票。
- 原39测试不删松；npm run check/npm test，真实浏览器图片不是只PNG头/源码字符串断言。可以参考主仓`.qa/share-race.js`（只读）和output/playwright对应证据，测试token不要硬编码到正式脚本。
- 完成commit/实际门/已验未验短报告后停；只自己的临时db/server/PID/session，不删除现有integration `.data`（有Lead验收快照），不扫同名进程/close-all。当前Lead将停自己的18766；不动Hub/DSH/其他仓/云效/域名/公网/main/push。
