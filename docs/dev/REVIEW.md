# Lead 审查与亲验记录

不是开发者自评。未执行的门保持“待验”，不以编译/截图存在代PASS。

## 当前绑定

- 初版蓝图0b0961a；当前v1.6及最后跟进见16e3253/cf72a97。全部冻结文档已由Lead合流，未让dev操作main。
- 唯一dev worktree：`/srv/data/projects/worktrees/peliarena-handdrawn`。
- P1通过6458857，P2通过ceb6aa4；最终代码候选c7e18fa7386c790a30ab5701162229e798a06dbe已亲验通过，文档收尾提交另行记录（不自引用自身SHA）。
- 对外部署/域名：未授权，当前只做内网成品验收。

## 最小阶段门

| 阶段 | Lead必须亲自做 | 状态 |
|---|---|---|
| P1 | 看最终diff/依赖；独立check/test；1440/390对批准图检查真实手绘资产、布局、小按钮、规则、加载、语言与焦点 | Lead PASS @6458857；18/18，R001/R002/R003均已关闭，可进P2 |
| P2 | 真实SQLite/HTTP与重启；100轮3/8/40；两侧胜出不换位、节点不重建；中途刷新/丢响应/重复请求与盲选 | Lead PASS @ceb6aa4（01eba29代码＋P3蓝图合流）；26/26，5项已复验关闭 |
| P3 | 分版本榜与升降、详情来源、真PNG/QR、第二浏览器分享、音乐开关与许可、HTTP复制 | Lead PASS @c7e18fa；39/39＋完整分享/迟到回调浏览器脚本＋独立live两版本通过 |
| P4 | 同一最终HEAD完整走查，中英、手机/桌面/reduce/错误状态、变异/负向、旧测试不回归 | Lead PASS（代码/实机）@c7e18fa；交付文档仅说明/记录，不改代码；主分支/服务以本轮Git及健康检查实际输出为准；实体Safari未验 |

验收逐条用PLAN的A1…A10，不再复制一套新口径。

## 视觉硬门（非“配色像就行”）

- 主参考是本轮手绘稿，不是被否决的早期三版。字标、标题字形与骑车插画有真实视觉资产，不用泛用小鸟图标充数。
- 标题/插画可以是品牌素材；操作、说明、榜单和数据须真正DOM、CSS、可选择文字和可用控件，不能整屏截图上叠透明按钮。
- 首页桌面左说明/右演示；手机重排；3个克制入口等高对齐，触区足够，版本不出现在页脚。
- PK是淡手绘场地，不铺复杂随机场景、不装成两张大卡片。所有车轮完整，不为背景改原SVG。
- 赢家位置/尺寸/节点在自动过场中保持；不是靠过场结束后“看起来又回去了”。

## 发现与复验

以下按时间保留过程记录，历史“待验/未签”不覆盖顶部状态表和末尾最终关闭结论；不会以预写PASS替代实际执行。

### 预检发现（还需绑定P1候选复核）

- R-P1-001：当前server/http.mjs对SVG也发统一`style-src 'self'`。Lead在独立localhost临时端口实测`/data/svg/demo-a.svg`：200但浏览器报inline style被CSP阻止，`document.getAnimations()`为空、轮子animationName=none。不是绘画文件没写动画，而是服务策略使动画失效。控制台证据在主仓`.playwright-cli/console-2026-10-28T09-50-45-687Z.log`，curl响应头同样证实。候选若仍如此，属于阻塞P1；修复应仅针对SVG资源放行自身样式并继续禁脚本/外链，不能为此把HTML全局unsafe-inline，也不能用会污染Canvas同源性的sandbox掩盖。
- 测试工具备注：Playwright CLI对直接SVG页的默认body快照会超时；直接run-code测SVG document可得结果，不能把工具快照超时当页面未加载。临时probe服务器已停止，未动dev自己的测试进程。
- R-P1-002：初步1440×900首页截图`output/playwright/p1-preliminary-home.png`表明真实素材方向对，但主体偏小/向内收：字标约160px可见宽度、标语和规则接近24/16px，明显小于批准图的层级；max-width1280容器再内加48px产生双重留边，主文起点约128而不是参考约70–80。先用合法字号档和正确的容器/内容宽度语义调整，非随意裸值补丁；不以“有同款插画”代替对图。此为预检，待候选重拍后判定。

### P1正式复验 @5c4e35c

- Lead独立`npm run check`与`npm test`全绿，17/17；旧tests零改。核对变更范围36文件在P1清单。
- Lead实机1440/390/360/430/768/1024，中英12组合无横向溢出；规则打开/ESC/焦点、真实延迟下Loading、联系待配均可观察；直接SVG轮子peliSpin、11个动画，HTML策略未放松。R-P1-001关闭。
- 首页比初版按批准图恢复了字标/字号和内容起点；真实素材/DOM控件分别在位。R-P1-002关闭。截图`output/playwright/p1-final-home-desktop.png`与phone图已亲看。
- **R-P1-003（P1阻塞，仅两项）**：稳态规则弹层仍明显是普通平滑米色框＋满宽按钮，和批准的手绘纸面/墨线框、适中确认按钮不同。证据`output/playwright/p1-final-rules-settled.png`（已等450ms，opacity=1，非误抓过渡帧）。①共享dialog恢复冷浅纸面与轻墨线/不规则双线纸框，标题可用现有40px display档加重，弱提示不要做成明显SaaS蓝条；不得新增图片或改文字内容。②规则确认按钮取消桌面全宽，改为适中居中尺寸，保留40视觉/44触区。手机继续不溢出。只改现有tokens/components/pages/必要class及相应新测试，不扩P2。
- 此前抓到的半透明rules图是开启过程帧，不作为缺陷；正式判据用450ms稳态图。主流程尚未验收，不发成品链接。
- R-P1-003复验 @6458857：Lead独立check/test 18/18；1440/390稳态截图已亲看，冷浅纸面、40px标题、352px居中按钮、手机302px均符合收敛修订，无横向溢出。P1通过，开始P2。
- 过程安全纠正：dev在收尾将同名Node进程4081631误判为自己的残留并SIGTERM，实际为Lead的18766测试服务（job bash-24c747bf2f034c8b）；无数据损失/未动DSH。后续只停自己启动并记录的确切PID、只关自己的浏览器session，禁扫描同名进程清场/close-all。Lead已恢复完成复验，随后按自身job停止再进入下一阶段。

## P2独立审查 @2762de0（58fd178代码＋Lead合流蓝图）

通过项：Lead重新check/test 25/25；真实HTTP/SQLite下并发同票只1次、冲突409/跨设备404、跨源403、旧票重放不回退、真实进程重启后active1票/complete7票/匿名art URL均保留。直接SQL核真擂主与API姓名一致、实际冠军只赢1场而非硬套7。累计9票→9胜/9败零和。两侧赢家跨整个过场RAF监测maxDelta=0、同节点/src、0 src属性重写/0移除；刷新同局/同token。8份SVG原生腿路径长度/包围盒随原生时间改变，reduce隐藏动态腿/显示静态腿，车轮peliSpin。实体Safari仍未亲验。

### 本轮一次性收敛发现

- **R-P2-001（阻塞，图片准备）**：真实SVG请求仅加网络延迟、不mock内容。初次两图naturalWidth=[0,0]，投票已启用；新挑战者延迟3.2秒，1900ms过场后图=[205,0]仍可投。修复须初场/每次补位load/decode成功后才解锁；失败保持不能投且明确重试当前对阵，不是手动下一位。胜者节点/动画不重建。
- **R-P2-002（阻塞，409同步）**：同cookie由另一次fetch先提交当前票，模拟另一标签页；前端随后旧场反向票409，服务器votes=4而UI仍3、旧pair继续可点。必须对409读取权威session同步（完成则去结果），不把被拒选择套到新场次。通用网络丢响应也要能恢复，不陷在旧场反复冲突。
- **R-P2-003（阻塞，多版本）**：真实HTTP+SQLite的测试目录含v1/v2各4幅：v1投1→v2投1→再次POST v1，错误新建v1局且进度0而非续原1票；API/meta仍报8/7，实际当前默认v1应4/3。按device+version找进行中局，默认meta按默认版本计数；必要的唯一性放DB守。另已实测：同一显示模型名跨版本、独立id/svg仍被catalog的全局name唯一规则拒绝；允许跨版本同名（可保留同版本名称去重），保留原有重复id/svg与同版本重复名负向测试。两版本累计各1本已正确，不改评分口径。
- **R-P2-004（本轮小修）**：leaderboard有真实9票但updatedAt=null。rows的ISO时间字符串与null比较使reduce始终取null；修空初值判断并补用例。
- **R-P2-005（视觉阻塞，忠于04/05/06及phone02）**：当前VS纵排成V/S；桌面两条600px满宽蓝条、字小；底部提示左放、无匿名队列，手机半屏空白，场地线穿过按钮。只修UI：VS横向涂鸦感；投票桌面约350–400px居中、48高、20px合法字号档，手机保双列触区；底部居中提示＋少量手绘匿名队列（不泄未来作品），退出可归顶部/合理一角；场景只衬展示区、不穿按钮，手机按稿恢复合理舞台/操作/队列占比。败北可加少量手绘烟圈/弹簧/星星，但只作用败方/FX，不能摇动赢家。可改既有scene.svg/icons.svg（原允许资产），不增依赖/文件。不改、拉伸、裁剪实际参赛SVG来伪造占位插画融合。

证据：主仓`.qa/p2-browser.js`输出、`.qa/p2-version.mjs`（应红）、`.qa/p2-final-api.mjs`（正项），截图`output/playwright/p2-battle-desktop.png`/phone/defeat。测试状态全部为Lead自有隔离SQLite，非最终发布库。初次Lead API脚本误假定champion有id而失败，已改成SQL核姓名/真实胜场，未误报为产品缺陷。

### P2收敛复验 @ceb6aa4

Lead独立check/test26/26；多版本HTTP脚本由红转绿（v1恢复1票、默认4幅/3场），updatedAt为真实ISO；两侧全程RAF 0偏移/0src重写/同节点，慢补位不可盲投，409已同步server4/UI4；新版桌面/手机PK截图亲看，VS/按钮/队列/场地分层已恢复。首图准备另测：延迟2.2秒时仍在趣味Loading；故意失败留Loading错误态；重试后同session且原1票保留、两图就绪才启用。晚到Loading补充曾有未提交app/i18n，已要求冻结01eba29后复验；本次合流v1.3文档后统一绑定ceb6aa4。没有把测试过程中未提交的界面当成最终签收。

P3预留校对（不在本P2扩做）：提示词恢复通用SVG动画语义，全站同源复制；Canvas不同抽帧像素可变，统计快照不可变，不引入服务端图片上传系统。

## P3集成亲验与最终有限收敛

- 用户允许短上下文开发。P3 WIP0a3f351保存后，fresh UI efdb2da6提交b619090；独立coldreview在3c15c25报两个P1＋四个P2。后端5aa53cd8在独立分支修至c3c8302，复审又找defs/use、important优先级、ISO精度/偏移3个直接项，再收至61f390c。Lead独立探针确认defs/symbol/四important反例拒、微秒/纳秒/数字时区原值可保；原6项已关。没有把格式静态门当万能sanitizer。
- 集成HEAD8b11492：Lead npm ci/check/test独立通过39/39，runtime npm audit 0已知漏洞。两个开发者均停写，非多个HEAD拼验收。
- 真实100:18766 HTTP全流程：135字提示词fallback确实在dialog选0..len，切EN不改题词；音乐默认off，点击后真实Media播放time推进、muted=false；3/7刷新续玩，最后故意换冠军，API/UI都是本轮1胜/本站第2。结果不是照抄示意数字。正常PNG900×1260亲看有真实冠军作品/数据，榜单/详情/提示词/结果/分享桌面与手机截图均亲看。
- 未过项：冷guest字体延迟3秒、art5秒时，按钮仍可下载只有纸框/标题的半图，且首次Canvas用fontFace=unloaded导致黑体；A慢图→切B后旧任务晚到叠画，实际URL/QR/meta属B(E/7胜/第1)，图却叠入A(B样本/1胜/第2)。证据`.qa/share-race.js`输出、`output/playwright/early-share-card.png`与`share-race-final.png`，已直接肉眼确认，不是理论推测。
- 另需兑现手机实际PNG长按预览、图上版本/HH:mm/UTC+8时点，以及普通390×844结果3出口首屏。任务见P3-FRONTEND-REPAIR.md，只3b49ccaf单写两个组件，后端/其它页面不重开。**P3仍未签PASS**。
- 18765图稿预览环境已改为只挂docs/design：原图URL有效，Git/DB/QA/server源码/旧原型路径404；不改稿件、不动Hub/DSH。

### 最终收敛关闭 @c7e18fa

- e726分享发布器已独立复跑：冷字体/慢作品期间无绘制/无PNG、下载禁用；实际font-face ready才画；A晚到不改B的PNG hash/meta/token/QR；语言切换同token；错误后重试0新share；下载与已发布img字节hash一致；手机390×844三个结果出口682–830均可命中且触区44，长名保持32px正常换行。
- 原自定义dev通道两次返回401 Invalid Authorization，均无源码改动；未改全局配置，改用临时原生子代理ZAI短任务。c7e18fa仅app与browser脚本，详情epoch＋创建share当前意图守卫；Lead独立39/39全绿并完整跑新增intentCallbacks：详情B不被A覆、ESC回B、离页不幽灵弹；share离页不回拉、旧finally不解锁新请求按钮，最新点击落自己的token；0 console error。
- Lead隔离live真HTTP/SQLite两版本：默认2幅不是目录总4；无demo徽标；配置banner/mailto正确（未实际发邮件）；尖括号/ampersand/长模型名原文完整；已录provider/Harness版本/2026-01-02 11:04/0.0秒展示，省略项全未记录；榜单版本快速切换不被迟到响应盖，详情旧版本/离页/关闭均失效。fixture只是契约输入，不是实际模型评测数据，不入生产目录。
- 实际100:18766非secure HTTP冷guest：PNG预览是真IMG900×1260，真实下载274009 bytes；可见QR截图用jsQR解码为本URL的正确token；PNG亲看有真实对应SVG、7胜/统计时第1、v1和00:48 UTC+8，不串其它快照。36组（中英×360/390/430/768/1024/1440×首页/榜单/分享）无横向溢出；内容页允许自然滚动。
- 运行依赖audit0已知漏洞，CC0音乐SHA=e33833cfe5276e58deb60aa705846112e1c5ab11d0e2bf4a534082c5e9f476fc与授权源一致，旧tests目录零改。所有已复现阻塞关闭；未体验实体Safari/真实手机长按与听感，不能把Chromium尺寸模拟说成硬件亲验。真实40模型集/邮箱仍待提供；公网部署未开展。
