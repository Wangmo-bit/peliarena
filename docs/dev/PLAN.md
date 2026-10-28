# Peliarena 手绘版 · 实机蓝图 v1.6

状态：Lead自查后按Git提交冻结。用户已批准开发；不是上线批准。只在本仓管理。用户最新允许开发按短任务/鲜上下文拆派；Lead仍负责独立挑刺、对图和终验，优先串行交接，不新增管理负担。

## 1. 来源、目标与明确裁决

- 功能来源：根目录 `REQUIREMENTS.md`；最新人类请求为“实机开发、一个开发＋Lead挑刺、分阶段、一口气完成；满意后再做服务器部署/域名/上线”。
- 视觉来源：`docs/design/review-assets/handdrawn-full-v2/desktop/01…11` 与 `phone/01…06`。参考图就是实机视觉目标；不转回早期v1/v2/v3，不只借蓝黄配色。
- CSS初始刻度来源：`docs/design/exploration-tokens.css` v0.2；生产值迁至唯一 `web/styles/tokens.css`。设计候选文件保持历史不回写。
- 三仓loop仅读了其蓝图冻结、允许区、开发者不自审、同HEAD审合、真实浏览器亲验原则；明确不搬云效/多审agent/ledger生成器/CI云部署等流程。
- 页面与图片有冲突时，以本蓝图及人类文字为准，记录偏差，不把生成图的虚构邮箱/数据当事实。

### 本轮定案（开发不得另选）

| ID | 定案 |
|---|---|
| D1 | 原生HTML/CSS/ES模块JS；Node24内置HTTP＋node:sqlite。零前端框架/零构建器，`npm start`启动。只用本地资源，不依赖外部CDN。 |
| D2 | 手绘骑行社：浅纸面、蓝黑墨线、少量蓝黄；首页左文右插画，按钮视觉40px/触区>=44，PK按钮48px。移动端先保可读和双选手同屏。 |
| D3 | 统一极简手绘场地：淡地面/跑道线/少量环境笔触，不随机复杂背景，也非空白纯色。选手SVG独立img，完整contain，不裁切/拉伸/抠图/重绘。 |
| D4 | 洗牌N幅→N−1场守擂。先随机左右，之后赢家img节点、src、左右槽、尺寸锚点均不变；只更换败方。两按钮确认后锁住，败者揭晓约1500ms→新选手约400ms从同侧入场，自动继续，无手动下一位。reduce保留阅读时间、去掉明显位移。 |
| D5 | 初始数据为8个明确标注的自绘动画演示样本（可复用3个技术样本并自绘/注明示例变体）；不是8个真实模型。数量从目录算，不硬写40/39。正式40幅只能在取得40份真实作品和完整元数据后导入，不能凑改色假模型。 |
| D6 | SQLite持久化匿名设备、轮次、逐场投票、分享快照；浏览器cookie为匿名随机凭证，不做账号。每场确认成功即记赢家+1/败者−1；中途离开不清已确认票。刷新能续本轮，丢响应/重试/双击不得重复记账或回退进度。 |
| D7 | 较早“先投完才看榜”被已批准首页排行榜入口覆盖：榜单可直接访问。PK界面仍不显示模型/累计成绩；只揭晓败者，最终才揭晓擂主。是UI盲选，不宣称能防用户对照公开作品或查开发工具。 |
| D8 | 按提示词版本分榜，排序=胜减败降序→胜场降序→稳定id。升降以Asia/Shanghai当日0点之前的累计排名为基准，新增/无前日数据为NEW；不得虚造升降。本轮胜场与站点累计分开。 |
| D9 | 结果页只三个出口：榜单、分享、首页。擂主不等于总榜第一；本轮胜场只算该作品实际赢场。演示模式用“预览站榜单/演示统计”，不冒充真实全球榜。 |
| D10 | 分享是真功能：生成静态PNG（动画SVG取可渲染静态帧）、可下载；服务端保存不可变的结果/排名时间快照，随机公开分享token。实际QR打开同站`/#/share/<token>`，手机能重建并保存同一快照图片；不上传用户图片、不接社交平台，不依赖原浏览器localStorage。 |
| D11 | 全站提示词面板显示版本和复制，详情不重复复制。v1使用已选图中的透明/自包含动画要求，标为待正式模型集采用；演示图不声称实际由此提示词生成。版本与数据关联不可被界面语言改变。 |
| D12 | 全站中英、音乐开关、联系我们和可配置Banner。音乐默认关，不绕自动播放；页面切换不重建播放器。联系邮箱未提供则明确“待配置”而不造假地址；Banner无内容就隐藏，厂商Logo/广告系统不做。 |
| D13 | 合法CSS：14族覆盖，但不照搬数百token。颜色/阴影/字体族/动效走角色名；间距/字号等走刻度。普通控件40/44、投票48；正文16/辅助14/有效最小12。所有消费CSS禁裸颜色、随意字号/圆角/层级/时长；几何百分比、Grid/Flex、计算布局允许。Canvas分享的颜色/字体也读主题。 |
| D14 | 当前交付是内网实机。新应用由Lead在18766管理运行，18765设计评审保留；不动Hub，不接公网域名，不替换DSH/三仓服务。 |
| D15 | 电脑＋手机不能明知只在Chromium动腿：P2为本批8个自绘demo将CSS d路径插值改为原生SVG animate/SMIL，车轮/身体可继续跨浏览器CSS变换。reduce分支隐藏原生动态腿并显示静态腿，不能只animation:none后SMIL仍在可见。仅改自绘demo，不加工正式模型原作，不改全站提示词/版本。 |
| D16 | demo是当前种子，不是成品能力上限。P3目录同时支持demo/self-drawn-demo与live/model-generated（不可混为一榜）；live可填写真实名称/供应商/Harness/版本/时间/耗时，不强制Demo Sample或我们私有SVG标记。通用SVG验收为透明、自包含、viewBox、安全、原生或CSS动画和reduce契约；本批demo轮腿标记/原生SMIL严测保留为demo专属验证。正式文件原样读取，不加私有属性/改画。默认仍8个demo；没有真实模型集时不生成、不伪填生产目录，只用隔离契约fixture测试live数据流。demo沿用原库，live默认独立库，不能混入演示票。这里只实现数据接入能力，不新增生成系统/后台/上传。 |

## 2. 技术边界与依赖

- Node已实测v24.21.0、node:sqlite可用。数据库默认`.data/peliarena.sqlite`，路径不在静态服务白名单。SQLite事务包住投票唯一性＋轮次前进，重启保留数据。
- 基础运行依赖 `qrcode-generator@2.0.4`（MIT）；前端本地加载它的浏览器文件，服务器仅映射这个已知文件，不开放node_modules目录。
- 可用开发依赖：`jsqr@1.4.0`（Apache-2.0）＋`pngjs@7.0.0`（MIT）验证QR；`@fontsource/ma-shan-zheng@5.3.1`（OFL-1.1）作本地手写字体素材来源，只拷400-normal woff2和合法unicode-range声明/OFL，别把整个包公开。
- v1.5为P3后端格式门修复，额外批准运行依赖 `@xmldom/xmldom@0.9.12`（MIT，包约440KB）解析SVG；不再手造通用XML解析器。外部DTD/ENTITY/内部实体子集仍拒绝，检查不改写原作；不宣称静态门能证明所有像素透明或动画可见，素材发布仍需浏览器验货。
- 除此不再增加依赖。测试用node:test与已安装Playwright CLI；无watch常驻。图片裁切可用本机已有Pillow作开发工具，运行不依赖Python/Pillow。
- 自有品牌素材可从批准PNG提取**标识、标题、独立插画**并优化成WebP/PNG；不能把按钮/表格/整页截图当交互UI。前端真正的文字、按钮、布局、榜单、弹层用DOM/CSS实现。
- 开发只读图源：主仓 `/srv/data/projects/pelican-battle/docs/design/review-assets/handdrawn-full-v2/`。图片不跟worktree复制，在主仓读即可，不改源图。
- 免费音乐已核：Fupi《Wacky Wobblings》，OpenGameArt页面 `https://opengameart.org/content/wacky-wobblings` 的License字段为CC0；直接文件 `https://opengameart.org/sites/default/files/wackywobblings.ogg`（约702KB）。记录来源/作者/CC0/下载日期/hash；不采用Mixkit的禁游戏许可。下载失败先报Lead，不偷偷换有风险音乐。

## 3. 数据/API契约（简化但不假）

目录 `data/catalog.json` 是模型/版本元数据唯一配置源：mode=demo；versions[{id,prompt,createdAt}]；entries[{id,versionId,name,kind,provider,harness,harnessVersion,generatedAt,durationMs,svgFile}]。演示未知字段为null/“未实际生成”，不写假供应商和日期。启动校验id、版本、SVG路径/viewBox、自包含/无脚本和外链；受控目录校验不是“任意上传SVG消毒器”。

建议公开接口名按以下固定实现，响应可细化但不改变不变量：
- GET `/api/meta`：模式、版本、动态数量、配置，不把姓名塞进PK主画面。
- GET `/api/leaderboard?version=<id>`；GET `/api/entries/<id>`：公开榜单与元数据/艺术品。
- GET `/api/session/current`；POST `/api/session`（version）；GET `/api/sessions/<id>`；POST `/api/sessions/<id>/vote`（matchId、winnerSide）。cookie只操作本设备轮次。
- PK响应使用每轮随机的作品token/URL，不以真实模型名或稳定条目id作匿名标签/图片文件名。winnerSide固定；赢家艺术品URL在本轮持续不变，以免重载动画。
- vote响应含已确认的进度、仅败者身份、下一对匿名作品或champion；未确认前客户端不乐观加分。后端每(session,matchId)唯一，重复同票不加分；冲突票409。旧请求重放不得回退当前轮次；丢响应可GET恢复。
- POST `/api/shares`（完成轮次id）→随机token＋不可变快照；GET `/api/shares/<token>`只读，手机匿名可访问，不返回设备凭证。快照包含版本/作品/本轮胜场/本站名次/统计时间，不随之后投票改变。
- `/api/...`不会落到SPA假200。限制JSON体积、参数验证、同源POST与必要的轻量限频；不宣称完成公开防刷系统。
- 前端hash路由：首页、battle、result/<session>、leaderboard、share/<token>，规则/详情/提示词为原生dialog。刷新每一屏都能恢复/读取，不只靠内存。

## 4. 分阶段与允许区（闭合目录域）

以下是本批可新增/修改的全部代码域；已有原型/设计记录一律不动。新增只限具名文件；字体与样本二进制以所列目录下的源清单为边界，报告中列实际文件。

**P1：底座和首页，先送Lead视觉检查，不自行跨进P2。**
- 根 `package.json`、`package-lock.json`、`.gitignore`（仅增加.data/运行输出忽略）。
- `server/http.mjs`、`server/catalog.mjs`（先静态白名单/health/meta，只读基础，不临时宣称投票完成）。
- `web/index.html`、`web/app.mjs`、`web/i18n.mjs`、`web/ui.mjs`。
- `web/styles/tokens.css`、`web/styles/base.css`、`web/styles/components.css`、`web/styles/pages.css`。
- `web/assets/hand/logo.webp`、`title.webp`、`hero.webp`、`loading.webp`、`scene.svg`、`icons.svg`（仅此目录内上述6文件）；`web/assets/fonts/ma-shan-zheng/`（仅源字体400-normal woff2及对应face.css/LICENSE），`web/assets/LICENSES.md`。
- `data/catalog.json`；`data/svg/demo-a.svg`至`demo-h.svg`（8个），可只读复用旧技术SVG而另存为明确demo。
- `scripts/check.mjs`、`scripts/extract-assets.py`；`test/catalog.test.mjs`、`test/css.test.mjs`。

**P2：持久化PK。** 继续P1中具名模块/样式，加 `server/game.mjs`、`server/store.mjs`、`web/game.mjs`、`web/api.mjs`、`test/game.test.mjs`、`test/api.test.mjs`、`test/store.test.mjs`。v1.1额外明确允许仅为D15兼容补充修改 `data/svg/demo-a.svg`至`demo-h.svg` 与 `test/catalog.test.mjs`；保持元数据demo诚实，源图/其他SVG/旧tests仍禁改。

**P3：结果/榜单/详情/提示词/分享/音乐。** 继续前述文件，加 `server/share.mjs`、`web/share.mjs`、`web/audio.mjs`、`web/assets/audio/wacky-wobblings.ogg`、`test/share.test.mjs`、`test/qr.test.mjs`；可更新依赖锁，但只限本节已批准依赖。v1.2为忠于批准渲染稿，允许复用提取脚本从自有稿中增加最多6张独立固定艺术字资源：`web/assets/hand/result-title.webp`、`ranking-title.webp`、`share-title.webp`、`phone-share-title.webp`、`detail-title.webp`、`prompt-title.webp`。只裁标题字形/小装饰，不能包含表格/按钮/数值/整页截图；H1/H2仍有真实可访问文本，英文用既有手写字体，所有动态姓名/战绩/正文/提示词/控件仍DOM。记录源图/坐标/用途，不为此重新生图或增加依赖；若字体已经贴合则无需强凑6张。v1.6仅为分享异步/手机结果收敛额外批准纯浏览器验收脚本 `test/share-browser.js`，任务边界及证据见 `P3-FRONTEND-REPAIR.md`，不新增框架/依赖。v1.3的D16在P3现有catalog/http/app/i18n与catalog/api/store测试内完成；真实模式只验证可配置数据流，生产catalog保持demo且不写伪真实来源。正式SVG不再被data-peli私有标记绑死，demo的原负向校验仍保留。

**P4修复**：仅在上述允许域内修Lead裁决的问题。需要新文件/依赖先报，不自由扩区。

**Lead独占/禁改**：`AGENTS.md`、`docs/dev/*`、`REQUIREMENTS.md`、所有 `docs/design/*`、原根index/README/QA/DESIGN-BRIEF、`shared/`、`v1/`、`v2/`、`v3/`、旧 `tests/`（新测试在单数test/）。其他仓、Hub、DSH、全局配置、任务系统、域名、公网部署均禁区。README最终由Lead同步实际运行说明。

## 5. 验收与判别力（Lead必须独立重跑）

| A | 守定案 | 证据/必须能抓到的错误 |
|---|---|---|
| A1 | D1/D13 | `npm run check`、`npm test`。CSS检查查未定义变量、消费裸色/字号/圆角等；自测喂入违规样例确实失败，不能只在空文件返回绿。旧tests保持原样并仍通过。 |
| A2 | D2/D3 | Lead浏览器对照批准稿：1440×900、390×844，另抽360/430/768/1024和矮屏；首页真素材/小按钮/手绘字形，全部核心页可达、不横溢出。不是只过DOM文本测试。 |
| A3 | D4 | 随机100轮N=3/8/40，N−1票、每个挑战者只一次、14/78出场计数、零和得分；两侧轮流胜出；动画阶段禁双击。浏览器赢家img同一节点/src/矩形，左右两种胜出都测。 |
| A4 | D5/D7 | idle/PK正文、aria、图路径不含模型名/历史分数；败者可读而赢家匿名；最终才有擂主姓名。demo声明与动态N处处一致，不出现假的40条数据/全球量。 |
| A5 | D6 | 真SQLite＋真HTTP；重复/并发同票、冲突票、丢响应恢复、刷新续玩、重启保留、不同匿名设备累计共同可见；进度和分数一次事务一致。不能只Mock接口。 |
| A6 | D8 | 两个提示词版本隔离；冻结时钟跨上海午夜、NEW与升降、稳定并列序；每次统计胜负和为实际票数2倍，不以冠军名次猜分。 |
| A7 | D9/D10 | 完整7场到结果三出口；分享PNG有有效字节/尺寸/模型/成绩、本站名次和时间。实际QR截图解码为分享URL；第二浏览器无原localStorage/cookie可打开同一快照并下载。后续投票不改变快照。 |
| A8 | D11/D12 | 中英不改提示词；HTTP复制在dialog内确实选中正确内容；音乐默认不响、开关真实一致、来源许可存在；无邮箱时明确待配、空Banner不占位。 |
| A9 | D4/D13/D15 | 所有样本轮子/腿实际动；原生SVG路径动画的baseVal/animVal或可见像素确实变化，不能只查CSS animationName；reduce下可见图像保持静态但仍揭晓并自动补位。按钮/关闭触区>=44、键盘焦点/ESC/弹层关闭。网络失败有可恢复状态，不白屏/假成功。 |
| A10 | D14 | 只操作本项目worktree；同HEAD测试/代码审查/运行；只18766内网preview，无Hub/DSH/三仓改动，无云效记录，无公网部署/域名。 |

## 6. 交付方式

- dev每阶段：提交候选commit，报告蓝图版本/基线/HEAD、实际改动、执行命令与真实结果、未完成/偏差，然后等待Lead。不能把后续阶段提前说完成。
- Lead按P0/P1/P2一次列发现；P0/P1修好同一HEAD再验，P2记录不无限扩题。签过阶段才继续；用户允许按提交点换鲜上下文。可分派独立小范围只读审查，最终裁决与实机验收仍Lead本人。交接必须列已做/未做/HEAD并确认旧写者停止；未完成WIP不当作通过。
- 最后在主仓ff-only合入已审候选，更新仓内进度/验收，私有仓保存。运行版本可给用户体验，但标“待用户验收”；用户认可后另起上线阶段。

## v1.1兼容补充依据（其余定案不变）

Lead在2026-10-28核对MDN browser-compat-data原始JSON：`css/properties/d.json` 的Safari为version_added:false、备注“The property parses, but has no effect.”；`svg/elements/animate.json` 的Safari自3.1、Firefox自4、Chrome自2支持。来源：https://github.com/mdn/browser-compat-data/blob/main/css/properties/d.json 与 https://github.com/mdn/browser-compat-data/blob/main/svg/elements/animate.json 。因此不能拿CSS.supports(d,path())当Safari可见插值证明，也不能把Chromium测试当手机Safari已验。此处只补demo可移植动画，不加工未来模型原作；实体Safari仍须如实标未亲验。
