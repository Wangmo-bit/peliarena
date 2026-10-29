# Peliarena 手绘版 · 实机蓝图 v1.8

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
| D4 | 洗牌N幅→N−1场守擂。先随机左右，之后赢家img节点、src、左右槽、尺寸锚点均不变；只更换败方。两按钮确认后锁住；用户确认败者揭晓／退场＋新选手入场总计约1500ms，冻结建议1100ms＋400ms，可提前预取新选手，加载慢时保持不可盲投并可重试；自动继续，无手动下一位。reduce保留阅读时间、去掉明显位移。 |
| D5 | 当前8幅是自绘动画示例，不是真实模型；用户授权内网体验时隐藏页面演示标签并使用模型名占位，以贴近最终网站。目录仍为demo/self-drawn、来源字段未知为null，计分仍来自实际试玩，不改live身份或伪造生成事实。数量从当前目录算，不硬写40/39。正式40幅只能在取得同一题词实际生成的真实作品及元数据后导入，不能凑改色假模型。 |
| D6 | SQLite持久化匿名设备、轮次、逐场投票、分享快照；浏览器cookie为匿名随机凭证，不做账号。每场确认成功即记赢家+1/败者−1；中途离开不清已确认票。刷新能续本轮，丢响应/重试/双击不得重复记账或回退进度。 |
| D7 | 较早“先投完才看榜”被已批准首页排行榜入口覆盖：榜单可直接访问。PK界面仍不显示模型/累计成绩；只揭晓败者，最终才揭晓擂主。是UI盲选，不宣称能防用户对照公开作品或查开发工具。 |
| D8 | 按提示词版本分榜，排序=胜减败降序→胜场降序→稳定id。升降以Asia/Shanghai当日0点之前的累计排名为基准，新增/无前日数据为NEW；不得虚造升降。本轮胜场与站点累计分开。 |
| D9 | 结果页只三个出口：榜单、分享、首页。擂主不等于总榜第一；本轮胜场只算该作品实际赢场。内网体验UI按用户要求去掉重复的演示提示，但后台demo数据身份不变，不将占位数据对外当真实全球榜。 |
| D10 | 分享是真功能：生成静态PNG（动画SVG取可渲染静态帧）、可下载；服务端保存不可变的结果/排名时间快照，随机公开分享token。实际QR打开同站`/#/share/<token>`，手机能重建并保存同一快照图片；不上传用户图片、不接社交平台，不依赖原浏览器localStorage。 |
| D11 | 用户确认全站只面向用户展示当前统一提示词；提示词面板直接呈现/复制当前版本，不暴露历史提示词切换；榜单亦只展示当前统一题词的排名，不给历史切换。正式作品须实际按这一提示词生成；现有自绘占位作品不伪称是AI输出。历史版本与投票/分享后台关联保留，不能因语言或UI精简改变。 |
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
| A4 | D5/D7 | idle/PK正文、aria、图路径不含模型名/历史分数；败者可读而赢家匿名；最终才有擂主姓名。内部mode/kind与数据隔离仍诚实，动态N处处一致；用户授权内网页面去掉演示提示，不出现假的40条数据/全球量。 |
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

## v1.7：2026-10-29用户确认的反馈修订

**来源与优先级**：`docs/dev/PROGRESS.md` 的 F-001～F-020、用户本轮确认“是PK之前；没有必要让大家知道历史提示词，我们展示的就都是统一的提示词，也是统一的提示词画的。执行吧”。本节是本轮唯一实施细则，对上述历史定案中相矛盾的展示要求覆盖；其余玩法/数据安全/分享不可变继续有效。用户已批准，无需再就同样事项提问；不动Hub/DSH/云效/公网。

### U1. 统一视觉与真实体验

- 维持原已批准的浅冷纸面、蓝黑手绘与蓝黄点缀、标题/鹈鹕插画；不是换一套普通网站。主标题可以手写，进度、`VS`、名次/胜负、模型名和必要正文用清晰易辨字形。删除无信息价值的重复小标题；必须保留的信息不能无理由隐藏。
- 用户要求生图重做首页及规则弹窗的 `1/2/3` 和三枚“文档、选择手、奖杯”。Lead已生成透明独立素材原稿 `/srv/data/projects/pelican-battle/.qa/feedback-icon-sheet.png`（1312×1199、sha256 `60c9afe5eb9e1367c9015b210d8cc305b3221d8fad54baa3a09fd0d26587ca3a`）。允许裁成6个独立透明WebP放 `web/assets/hand/feedback-{1,2,3,prompt,hand,trophy}.webp`；可用同一精致手/奖杯改善PK按钮、结果/详情，移动/桌面均足够清楚。只用作装饰性图像（空alt或aria-hidden），数字/文本/按钮仍有真实语义，不能用整屏截图或画死数据；记录生成素材来源，控制体积，不新增运行依赖。
- 内网体验版全站可见文案、可访问标签和新生成分享图里不再放“演示中/演示模式/自绘样本/非真实排名”等冗余提示；保持功能和错误提示。8个自绘例图可用固定的真实感模型名称占位（例如GPT、Claude、Gemini、DeepSeek、Qwen、Kimi、GLM、Grok的明确型号名），但后台`mode=demo`、kind=`self-drawn-demo`、独立演示库、SVG ID及用户已有票/会话一律不变；不伪造provider/Harness/时间或声称实际为这些模型产物，未知值依旧未知。在仓内说明全部是模拟，正式对外前须真实统一提示词的模型数据。
- 固定8个内网占位名与已有ID一一对应：`demo-a`→`GPT-4.1`、`demo-b`→`Claude 3.7 Sonnet`、`demo-c`→`Gemini 2.5 Pro`、`demo-d`→`DeepSeek V3`、`demo-e`→`Qwen3`、`demo-f`→`Kimi K2`、`demo-g`→`GLM-4.5`、`demo-h`→`Grok 3`。这些是用户授权的内网模拟显示名，与这些公司/模型没有真实生成关系；供应商/时间仍不捏造。
- 已有分享快照的数据库JSON、token、作品及成绩/时间不得迁移篡改；为兼容新的占位名，仅对旧demo `Demo Sample A–H` 按上表做一对一显示别名，JSON与统计仍原样，真实模型和其他名称绝不映射。新、旧分享链接仍能打开、PNG和QR一致；若无法在不破坏旧快照前提下处理，先报告Lead，绝不悄悄改库。
- 首页副标题采用“你来选，哪个 AI 更会画？”；规则主标题采用“PK前，记住三件事”，去掉重复引导；按钮缩短但视觉40/触区44。

### U2. 局部布局与设备

- 电脑首页/结果页减少顶部空白与无用间隔，常见1280×720、1366×768和1440×900力争首屏展示标题、主要信息、完整插画和操作（首页含页脚）；不要靠截断图画、隐藏入口或把用户嫌小的字继续缩小。390×844/430×932手机独立重排，尽量一屏且可读/触区44；极矮屏、文字放大或长名字允许纵向滚动。榜单长列表正常纵向滚，不做40人全塞一屏。
- PK：进度与VS清楚；大一点且精美的手标；退出置顶栏附近，手机不挤占语言／音乐。只删 `data/svg/demo-c.svg` 用户指出的 `FIG. 03`/`r = 66`/`VECTOR PROTOTYPE` 等自绘工程注释文字，其他SVG画面/动作不破坏；真实模型原作绝不改画/裁剪/删字。现有 `/api/art/<token>` 与 `/api/entries/<id>/art` 返回一年immutable缓存：升级后旧浏览器可能继续显示旧示例工程字。前端对同源作品显示／预载的URL统一附带不含身份的固定 `?artrev=feedback-v17`（已有query须安全合并），PK、榜单、详情、结果、分享PNG全覆盖；同一轮中赢家src仍原样稳定。后端DTO、已存分享JSON和token不得改写，验证真实旧缓存升级后新视图使用新版图。
- 结果页：上下说明与“本轮擂主”、名字、统计数字/图标放大且协调；去掉提示词版本与时间的可见整行；真实胜场/名次仍以服务器数据呈现，三出口仍可用。
- 榜单：加大“看作品，不看名气”；标题下副标题用真实统计时间与简洁榜单提醒；去掉右上版本下拉及统计区（时间迁到标题下）；列宽不再过度留白，胜/败/变化清晰；详情入口和底部「开始PK／回到首页」统一风格。详情弹窗必要小字及胜负字体/图标清楚，不重复演示提示。提示词弹窗去掉重复眉题及版本行，保留唯一当前题词/复制。
- 音乐开关：此前CSS位移为 `24−18−6=0px`，ON时滑块未移动。参考Carbon官方Toggle实现的有方向thumb位移与短过渡 https://github.com/carbon-design-system/carbon/blob/main/packages/styles/scss/components/toggle/_toggle.scss ，以及WAI-ARIA二态按钮／开关稳定标签和键盘交互 https://www.w3.org/WAI/ARIA/apg/patterns/button/ 、 https://www.w3.org/WAI/ARIA/apg/patterns/switch/ 。实现明确OFF左／ON右、颜色/几何自然、短过渡和reduce；维持 `aria-pressed` 可见/可达状态与真实play/pause一致，默认关，失败不假开。

### U3. 当前题词、时序与不丢数据

- 网站的首页入口、当前局、结果、榜单及提示词都只使用目录`versions[0]`所代表的当前统一题词；当前版作品均属于该版。用户不需要历史题词下拉；删除其可见入口不删除历史版本、原有票/分享，旧会话/分享可恢复。语言切换不改变真实题词，不改现有v1提示词字符串、不伪造生成记录。
- 败者揭晓/退出1100ms＋入场400ms；可在揭晓时并行准备新图，缩短正常等待，但慢图/失败仍锁票并提供重试，不把票自动投给下一场。赢家 img 节点/src/像素锚点及动画保持，左右各验；最后一票无新选手。原有匿名、事务、重试/重复票、断网和reduce均保留。

### U4. 允许区与验收

- 可修改：`web/index.html`、`web/app.mjs`、`web/i18n.mjs`、`web/game.mjs`、`web/audio.mjs`、`web/share.mjs`、`web/ui.mjs`，`web/styles/{tokens,base,components,pages}.css`，上述6图标与 `web/assets/LICENSES.md`，`data/catalog.json`（仅显示名）与 `data/svg/demo-c.svg`（只删指定自绘文字），`server/catalog.mjs`（允许demo占位名，其他身份/安全约束保留），`test/`中相关既有和新增测试。其它server/store/share、依赖、原画、旧 `tests/`、设计图源、生产数据库、Lead台账禁改。Lead分拆互不重叠写域，完成后合流同一HEAD；不能为绿灯删除旧测试/安全负例。
- Lead独立执行`npm run check`、`npm test`，先前39项及事务、分享/QR/匿名/版本隔离/原样SVG等不丢；改变的旧断言只按授权新契约更新。真实浏览器中英桌面1280×720/1366×768/1440×900、手机360/390/430宽、长名/窄屏/reduce，重点验首屏、按钮触区、滚动和截图对照；不能仅凭DOM或开发者自评。
- 验证当前统一提示词（多版本fixture中列表、复制、发起局一律用首个当前版，UI无历史选择）、真实投票/续玩/历史分榜和旧分享JSON不变；正常非末场揭晓至解锁约1.5秒、慢图不盲投、两侧赢家同节点/src/锚点、不同设备分享与扫码下载。音乐ON/OFF几何真实位移≠0、状态与播放一致、键盘和reduce；生图6资产各自可读。独立临时SQLite，**不删除/重置用户已有内网票、session或share**，不扫描同名进程、只关自己PID/session。
- 用户正式体验前，由Lead以同一最终提交完成复验/合入私有仓并更新18766；只在内网，公网和域名以后另行批准。实体iOS/Safari未亲测则如实说明。

## v1.8：2026-10-29 第二轮用户确认修订

以 PROGRESS F-021–F-034 及用户明确同意为准；本节覆盖此前冲突的视觉/分享呈现，不改变真实投票与快照合同。用户要求先排查后实施，已完成只读复现；可读性第一、艺术性第二。不动DSH/Hub/公网，不碰用户库或加工真实SVG。

### V1 品牌、开关、弹窗、字体
- favicon只用用户框选的鹈鹕头及黄色短线（不含Peliarena文字），从现有logo制作独立透明资产，小尺寸完整清晰；页脚使用完整头部标记，修复右对齐裁切。检查各设备及静态缓存更新。
- 音乐toggle重新校准轨道/滑块：垂直与左右间距对称、视觉填满自然；实测ON/OFF移动真实有效，真实play成功才ON、稳定aria名、键盘和reduce保持。
- 规则弹窗加入第四条准确说明“PK过程中不展示模型名称，败者揭晓时展示”；标题改四件事，兼顾中英文和手机滚动，编号/图标延续原手绘风格。盲选与败者揭晓逻辑不改。
- 四个弹窗统一去掉paper元素外侧 `border` 而保留内缩 `outline`；仅改对应旧视觉断言为新契约，不要破坏焦点环、关闭/ESC、滚动或触区；联系弹窗去重复眉题保留主标题。
- 优先可读：中文副标题AI一眼可辨；英文标题/副标题、页脚、弹窗、分享卡模型名与统计等同类问题一并检查，采用清晰字形保留手绘基调。中英切换时尽量稳定首页整体区域和对齐，不截断/缩字；手机允许必要换行。

### V2 电脑一屏、手机正常滚动、分享
- 电脑1280×720、1340×672、1366×768、1440×900必须验证首页（含页脚）/PK/结果/分享完整内容与动作各自一屏，长榜单按实际内容自然滚。优先压缩多余间距、根据视口等比缩放预览；不能隐藏内容、裁剪原作、牺牲可读字体/48px投票触区，实在冲突须先报Lead，不得伪称通过。PK两幅作品完整、原图不裁切、不改变赢家img/src/锚点；分享卡预览完整、二维码清晰可扫且操作可见。
- 用户明确：一屏要求**仅电脑网页**；手机所有页面可合理纵向滚动，不牺牲字体、触区、原作、二维码或交互。
- 分享页返回首页只放头部，删除原页尾重复入口；360/390/430宽手机头部品牌、语言、音乐和返回互不重叠、不截字，交互触区至少44px，可自然换行。用户明确同意“分享页和分享图各保留一处完整统计时间”：页面DOM自身（不计嵌入的卡片预览图）恰一处，下载PNG图内恰一处；每处均是同一个真实statsAt的完整日期、时间、UTC+8。因为PNG同时作为页面预览，两种载体并列时可同时被看到，这正是用户明确同意的‘各一处’，不可把页面DOM那一处删掉；去掉所有提示词版本展示及各载体内部重复的时间。PNG仍900×1260、预览保持5:7，卡片保留胜场/名次。历史和新快照JSON/token/artUrl/成绩/时间绝不修改；旧token可访问，二维码和PNG内容一致，迟到防串图/错误重试/下载守卫保留。

### V3 范围、分工与验收
- 前端允许 `web/index.html`, `web/styles/{tokens,base,components,pages}.css`, 仅新增 `web/assets/hand/favicon.png`、`web/assets/hand/brand-mark.png`、`web/assets/hand/feedback-4.png` 及更新 `web/assets/LICENSES.md`（素材来源、hash如实记录），`test/css.test.mjs`；可选测试 `test/r2-layout-browser.js`。不新增字体或依赖。行为文案允许 `web/{app,i18n,share,ui,game,audio}.mjs`及`test/share-browser.js`、`test/feedback-browser.js`。Lead独立合流，具体写域不交叉。禁止改`server/`, `data/`, `package*`, `tests/`, 用户DB及历史SVG。
- 43项+不删安全负例：`npm run check && npm test`、分享浏览器PNG/QR/异步测试、旧快照字节级和未完session续玩、真实旧缓存、手机中英、所有弹窗；以隔离SQLite运行完整实机浏览器。验收正常过场1100+400ms、慢图锁票、两侧赢家不动；页面DOM和PNG分别恰一次完整同一statsAt（预览图为独立载体，不算DOM的第二次），两者无version展示，旧JSON字节相同。
- 全页面桌面/手机中英目视截图和真实CSS视口尺寸；PK/分享在常见桌面高度一屏，手机允许自然滚动；确认icon/favicon完整、所有弹窗单框、数字4/匿名语义、开关位置/状态、英文及AI字体可读性、头部返回、长名；可访问触区、焦点及小屏无遮挡。用户设备实际CSS视口尚未知，不以截图原始像素猜测；实体Safari未验证需如实说。
- 原内网SQLite先SQLite在线备份并前后校验原votes/shares/session，允许用户继续投票不覆盖；合并/推送私有库后仅替换自己18766进程并在真实URL只读验收；不得重启DSH或改外部服务。
