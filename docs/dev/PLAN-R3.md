# Peliarena 第三轮执行蓝图 v1.16

状态：用户已确认F-035–F-040方案，2026-10-30明确选中分享图方案2（骑行票券）并授权Lead调配agent。此蓝图只冻结第三轮；未被明确覆盖的既有PLAN v1.8规则继续有效。禁止公网、Hub/DSH或无许可重启DSH。

## 1. 人类意图与视觉原则

- 领域：鹈鹕骑行、盲选、守擂、骑行票券、手绘俱乐部。保持既有纸蓝底、深海军蓝墨线、皇家蓝操作色、阳光黄色笔触及原有留白与token；按钮、数值和正文的**可读性第一**。手绘的重心是标题、票券印章和轻量图标，而不是让动态数据变成装饰。
- 分享图3个设计候选中用户选**方案2：骑行票券**（`.qa/r3-share-concepts/02-ticket.png`, SHA-256 `0970bd2c9b8d489714d7bbdedad3cfd80ddbf1f30e6b1916ce4629cfd178a4af`）。它是示意：用票券外轮廓、微手绘虚线、标题、居中的真实选手、黄底模型名与独立胜场标签形成清楚层级；适度减少装饰。截图中生成的鹈鹕/模型名/1胜仅为视觉示例，**禁止整图截图、伪造结果或重绘实际参赛SVG**。实际页面/导出PNG必须按历史快照逐次动态组合真实原SVG、展示名与本轮真实胜场。为忠实票券手写标题，可独立加载中英透明标题素材（仅静态文字/皇冠，不含作品或数据），标题图片失效走可见art错误与重试。票券只画一次完整原版Peliarena字标（文字在前、鹈鹕头及黄线在后），不以反序头像+系统字冒充品牌；使用A从现有`logo.webp`限定抠透明背景后新建`logo-transparent-v19.webp`，保持原笔画/比例，不改原文件，转换来源及SHA入LICENSES，C使用该一张资源绘制并对缺失提供可见art错误重试。
- 首页、分享页英文标题需与中文一样有活力、保持正确拼写与阅读性；同类英文榜单/结果标题也做一致性处理，规则/提示词/详情标题不强行使用难辨字体。仅标题允许独立艺术字图；页面、按钮、模型名、数值、交互与动态内容仍为DOM/Canvas。提供屏幕阅读器文本与素材失败时有可读文本回退；不能只把整张页面截成图片。中英不同语言版比例和位置保持接近。
- User-generated visual inputs：主标题 `.qa/r3-generated/home-en.png`（源SHA `6c88b7c27eaf14a0edcdee068bfd9e1b0b8cffdc634e1a8c485ea452dc2acd82`）；分享 `.qa/r3-generated/share-en-v2.png`（`8d3eb05873e5d4e3989b72beb8ad6f805a1e1270f9ad3b2b2d34d0ea3d63254d`）；榜单 `.qa/r3-generated/board-en.png`（`d95ac8c2a90a8d601ba758afc36e0efa4df78082c575b0a2b00d23200b424fec`）；结果 `.qa/r3-generated/result-en.png`（`345c24609ca661d9ab41b8d32618693791548dafbc37aae47e93d71144d9b6cd`，图中文字为“Champion revealed!”）；第四条图标母版 `.qa/r3-generated/rule4-icons.png`（`bd6ca72bd3ff868119ad018b442673efd646241c246071abd98e65007923294b`）。素材由Codex图像工具依用户参考图生成；可对透明边距和文件尺寸进行有限生产处理，保留原始源文件、禁止裁断笔画。细节/许可和转换方式须记入`web/assets/LICENSES.md`，不臆称第三方授权。

## 2. 冻结的功能行为

1. **英文提示词**：当前版本的中文canonical原文仍是`/api/meta`与catalog里原封不动的原始数据。英文界面展示并复制等义英文译文；中文版展示并复制中文原文。标明英文为译文，不能暗示两种字符串逐字相同或自绘demo是模型生成。当前v1译文：`Create a self-contained SVG animation of a pelican riding a bicycle. Use a transparent background and do not draw any additional scenery. Show the entire pelican and bicycle, and include rotating wheels and a pedaling motion. Implement the animation within the SVG using native SVG or CSS animation, and respect prefers-reduced-motion. Do not reference external images or resources.` 译文只在canonical全文精确匹配时使用，不可单凭版本id对未知新prompt套错翻译；未知prompt的英文界面明确标记“无译文，显示原文”，复制所显示的原文。实际真实评测所有作品仍须以同一确认的原文为输入，旧版本/作品/票据不能重写。
2. **弹窗**：用户要求外层视觉消失。四个弹窗只留一层真实边缘及纸面，不能有内缩线外的白色包边/第二个视觉轮廓；不是只断言`border:0`。轮廓/背景/阴影可调整，但须真实浏览器截图+像素/几何验证；规则、提示词、详情、联系全部覆盖。ESC、焦点、关闭及触控≥44不退化。
3. **第四规则插画**：用图像母版两幅独立透明图分别替换当前4与细线灯泡；1/2/3不动；4清楚不是9，色彩/轮廓/纹理与前三项同族。可访问正文为真实文本，装饰图alt为空。
4. **顶部**：品牌左侧；右侧固定逻辑顺序“当前页面返回/退出（若有）→ 语言切换 → 音乐”；share/battle应用一致组序与基线，不画不规则边框/装饰竖线；常用项真实语义、焦点、≥44px触区，音乐仍只有play成功后ON。手机窄屏合理换行或简化装饰，不能重叠/遮蔽文字或横溢。
5. **分享**：PNG为900×1260，图内仅实用数据**作品、模型名、本轮胜场**（可有品牌和标题）；不画名次、日期/时间、版本、重复logo或重复标语。用户明确同意取代上一轮图片内必须显示时间的规定。页面DOM仍可见相同快照的**统计时名次与一次完整统计日期+时间+UTC+8**，分享二维码照常存在，可下载；只要当前token的有效快照已取到，图像渲染中及素材/字体/编码失败时也应保留这一快照的名次与时间，错误提示另行明确显示且预览/下载保持禁用。取快照中、读取失败、非法时间、切token或离页时不能泄露旧快照或伪造时间。分享预览图的中英alt还须包含同一快照的展示模型名及本轮胜场（含零胜、旧演示名经现有映射），让读取屏幕的用户也能获取图上重点信息；加载/失败时不得泄露旧图摘要；旧服务器快照JSON/token/字段/原始SVG与既有下载文件都不改。历史分享重新打开将按新设计渲染，但底层内容和真实数据不变。中文、英文及长模型名/零胜不伪造；快照真实rank遵守现有server合法值（≥1）。
6. **不退化**：可见作品不裁剪拉伸/重绘；PK赢家原img/src/槽位/矩形不变、1100+400ms、慢图/失败锁票可重试；已有数据/session/share/身份与缓存`artrev=feedback-v17`不改。电脑900×720、1024×768、1280×720、1340×672、1366×768、1440×900的首页含页脚/PK/结果/分享一屏；手机可正常滚动、不牺牲字体、触区、图和二维码。长榜单允许滚动。

## 3. 分工与文件域

### 固定图字和可访问文本合同（v1.10）

| 图片 | 图中文字（逐字） | DOM/i18n/alt唯一真相源 |
|---|---|---|
| `title-en-v19.webp` | `Pelican Battle` | `home.titleEn` |
| `ranking-title-en-v19.webp` | `Pelican leaderboard` | `leaderboard.title` 英文 |
| `result-title-en-v19.webp` | `Champion revealed!` | `result.title` 英文 |
| `share-title-en-v19.webp` | `Show this one to your friends!` | `share.title` 与 `share.titleDesktop` 英文 |
| `card-title-en-v19.webp` | `MY CHAMPION` | `share.cardTitle` 英文 |
| `card-title-zh-v19.webp` | `我的擂主` | `share.cardTitle` 中文 |

A必须在真实缩放尺寸人工校读图字；B将英文`leaderboard.title`改为`Pelican leaderboard`、`result.title`改为`Champion revealed!`、`share.title`及`share.titleDesktop`均改为`Show this one to your friends!`，与图片逐字匹配。英文桌面及手机分享标题复用同一张英文标题图，均有可读文字回退；中文桌面/手机原标题不变。自动化断言各key和视觉图的alt一致，真实H1/H2可访问名称只暴露一份而非重复。图像请求失败必须隐藏浏览器破图图标并显示同文案、正常标题尺度、手机不截断的真实DOM文字，正常和失败时H1/H2可访问名称均恰一次。采用本地`web/title-fallback.mjs`处理error及脚本监听前已complete且naturalWidth为0的竞态；加入`scripts/check.mjs`的JS语法门，不加依赖或inline脚本。`share.cardTitleLine1/2`仅旧兼容key不再决定新图卡标题。给新增静态资产使用新文件名防缓存；原有`artrev=feedback-v17`对`/api/art`及entry原作保持不变。

- A（视觉UI）仅`web/index.html`, `web/styles/{components,pages,tokens}.css`, `web/assets/hand/`下**新**`title-en-v19.webp`, `share-title-en-v19.webp`, `ranking-title-en-v19.webp`, `result-title-en-v19.webp`, `feedback-4-v19.webp`, `feedback-bulb-v19.webp`，另增`card-title-zh-v19.webp`与`card-title-en-v19.webp`两个独立透明票券标题（源文件`.qa/r3-generated/card-title-zh.png` SHA-256 `75210c37847f8a286518afede4c3c4edae3cf9cd595c4735e0469d7f073c423a`、`card-title-en.png` SHA-256 `63e69dddbcc33c1f5d961061a6c5a982abd866ccea390fa9d4f6fbb892e7b60f`），另可新增从既有logo透明抠底的`logo-transparent-v19.webp`，及`web/assets/LICENSES.md`, `test/css.test.mjs`，新增`web/title-fallback.mjs`及`scripts/check.mjs`中JS清单，和`test/r2-layout-browser.js`或新建`test/r3-visual-browser.js`用于可执行真实浏览器/轮廓验证。不要动app/i18n/share或data/server。现有PNG/字标/插画保留，新增静态文件名防缓存。
- B（行为文案）仅`web/app.mjs`, `web/i18n.mjs`, `test/feedback-browser.js`。负责本节1的安全翻译+复制/未知回退、英文标题copy与图字一致、页面share meta同时提供`rank`及完整时间、图卡可复用`share.cardTitle`=`我的擂主`/`MY CHAMPION`及现有`share.roundWins`等key；保留异步防串图、原始JSON、QR和故障分支，不碰HTML/CSS/share.mjs。
- C（分享Canvas）仅`web/share.mjs`, `test/share-browser.js`，依所选票券视觉实现动态绘制；与B约定沿用`share.cardTitle`和`share.roundWins` keys，不自己改i18n。保留二维码真实可解、Blob下载一致、慢图/字体失败可重试、并发/离页无幽灵与旧快照安全负例，测试应按用户新批准的图片字段契约替换，不能单纯删断言。不能依赖A/B未合入的工作树，可用测试stub；合流后再真实验收。
- **旧断言合同迁移归属**：B替换`test/feedback-browser.js`中要求英文显示/复制中文canonical的断言：中文显示复制原文、英文显示复制忠实译文、未知原文展示复制原文并标无译文；将禁止分享页面出现rank的旧断言反转为快照rank及完整日期/时间/UTC+8各一次，并撤销该文件要求图卡draws必须含rank/date/time的旧断言（该负向契约由C独立精确检查，保留真实胜场和原图验证）。C替换`test/share-browser.js`中禁止页面rank、要求PNG画rank/日期时间的旧断言：页面应显示真实rank+一次完整时间，PNG不得画rank/日期时间/版本；B/C各覆盖快照已取到而PNG慢/素材或字体失败时仍有正确rank+时间、切语言与重试不串快照；取快照失败/切token不可留旧值。保留全部竞态、重试、原图像素和旧快照负例，不得仅删除以获绿灯。A更新锁死`outline-offset:-6px`的静态旧断言，并归属实际视觉轮廓浏览器测试。
- **弹窗图像失败/边缘合同**：两个票券标题图片加载失败时，C须转换成`ShareRenderError('art',...)`，使用现有`share.artFailed`可见提示和真实重试按钮；不允许静默空标题或假成功。A测试四弹窗左右边及顶部中点真实像素，验证从遮罩到唯一边线再到纸面无额外外侧纸色带；断言纸面轮廓位置与边线重合，并结合截图人工复核。CSS computed只是补充，不可独立判通过。桌面六视口测试 `scrollWidth≤innerWidth`, `scrollHeight≤innerHeight` 与页脚/操作底边可见，同时核字号与触区不可缩小，手机可滚动。
- **其他源数据边界**：未知canonical prompt若非中文，中文界面也原样展示/复制并标注为原文，不伪造中文译文；statsAt须是含完整日期、时分秒和明确Z或±HH:MM时区的有效RFC3339时间（兼容有效历史Z/offset与小数秒）；null、空值、`0`、`2026`、无时区、溢出日期等不是有效时间戳，走专用快照无效提示/重新获取重试，不得构造1970/2000等替代时间。英文提供已知原文的忠实译文，所有真实模型统一输入只认记录的canonical源。
- 各自worktree分支实现、提交且自测，Lead在新整合worktree合入；不得碰18766、用户SQLite、DSH，所有browser test用隔离DB/port0。

## 4. 验收硬门

- `npm run check`, `npm test`全部通过；被修改的行为、Canvas、语言测试同时跑真实浏览器；无skip/only/删掉旧安全负例。独立verifier与冷审以同一确切候选HEAD执行；Lead亲看英文标题4页和手机、四弹窗实际边缘、规则4/灯泡、PK和分享票券，不采信仅computed CSS属性。
- 英文当前提示词完整英文且clipboard==显示值；中文显示复制原文；未知版本未知内容不能假装翻译；`/api/meta`中文canonical、原catalog和历史原数据字节不变。
- 分享PNG像素/Canvas文本检查：实际作品object-fit contain、动态名字/胜场正确，含0胜/长英文名；不含排名或日期/UTC+8/版本；页面准确显示该快照名次和完整时间各一次；PNG真实900×1260及下载一致、QR解码同token；慢字体/图、失败重试、旧分享JSON/token/图片源、离页/竞态保障不退化。
- 四个弹窗的最终像素轮廓只有一圈，无遮挡、44px触区、焦点及ESC；第四行绘画风格与前三项并排一致。
- 电脑六个指定视口中英home/footer、PK、result、share一屏且不得通过截断/缩文字伪通过；手机360×780、390×600/844、430×932正常滚动、无横溢、文本与QR/按钮可达。优先用户真实视觉，不只截图尺寸或程序高度。
- 用户SQLite开发前在线0600备份、测试全用临时DB；发布前后只读比对旧记录并允许自然增长，不回滚覆盖。私有仓先验证isPrivate和fast-forward，成功后才更新原18766预览并只读health/真实URL冒烟；不得动18765设计服务或DSH。实体iOS/Safari未测时明确告知。
