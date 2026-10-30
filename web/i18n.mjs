/* Small dependency-free bilingual dictionary. The prompt itself is data from
   /api/meta and stays untouched. The one English translation below is keyed by
   the exact canonical Chinese prompt; any other prompt is shown untranslated. */

export const LANGUAGES = ["zh", "en"];
const STORAGE_KEY = "peliarena.lang";

/* Canonical Chinese prompt -> faithful English rendering. The key must match
   the full original string byte for byte: a version id or prefix match is not
   enough to reuse a translation on an unknown, changed prompt. */
export const PROMPT_TRANSLATIONS = Object.freeze({
  "请生成一个自包含的 SVG 动画：一只鹈鹕正在骑自行车。背景透明，不绘制额外场景。鹈鹕与自行车完整可见，并包含车轮转动和踩踏动作。动画需在 SVG 内实现，可用原生 SVG 或 CSS 动画，并尊重 prefers-reduced-motion；不得引用外部图片或资源。":
    "Create a self-contained SVG animation of a pelican riding a bicycle. Use a transparent background and do not draw any additional scenery. Show the entire pelican and bicycle, and include rotating wheels and a pedaling motion. Implement the animation within the SVG using native SVG or CSS animation, and respect prefers-reduced-motion. Do not reference external images or resources."
});

const messages = {
  zh: {
    "meta.title": "Peliarena · 鹈鹕大战",
    "a11y.skip": "跳到主要内容",
    "a11y.brandHome": "Peliarena 首页",
    "a11y.logoAlt": "Peliarena",
    "a11y.language": "语言",
    "a11y.music": "音乐",
    "a11y.pelicanMark": "鹈鹕标志",
    "home.titleAlt": "鹈鹕大战",
    "home.titleEn": "Pelican Battle",
    "home.tagline": "你来选，哪个 AI 更会画？",
    "home.rulesLabel": "玩法要点",
    "home.rule1a": "同一提示词，",
    "home.rule1b": " 只鹈鹕",
    "home.rule2a": "匿名选择，",
    "home.rule2b": "赢家原位守擂",
    "home.rule3a": "全部选完，",
    "home.rule3b": "揭晓你的擂主",
    "home.start": "开始 PK",
    "home.leaderboard": "排行榜",
    "home.prompt": "提示词",
    "home.heroAlt": "一只戴蓝色帽子的鹈鹕骑着蓝色自行车，旁边有太阳和 GO 路牌。",
    "battle.documentTitle": "对战 · Peliarena",
    "battle.screenTitle": "对战",
    "battle.selected": "已选",
    "battle.times": "次",
    "battle.progressA11y": "已选 {votes} / {total} 次",
    "battle.instruction": "选出你觉得画得更好的鹈鹕",
    "battle.select": "选这只",
    "battle.selectLeft": "选左边的鹈鹕",
    "battle.selectRight": "选右边的鹈鹕",
    "battle.anonymousArt": "匿名鹈鹕作品",
    "battle.preparing": "正在准备本轮…",
    "battle.confirming": "正在确认这一票…",
    "battle.revealStatus": "败者揭晓，稍后自动补位。",
    "battle.entering": "新选手入场中……",
    "battle.keep": "赢家原位留下，新选手自动补位。",
    "battle.revealKicker": "下车！",
    "battle.loserLabel": "本场败者：",
    "battle.revealJoke": "这届改游泳。",
    "battle.exit": "退出",
    "battle.error": "这一票没有确认成功，请再试一次。",
    "battle.artFailed": "作品图片还没准备好，请重试当前对阵。",
    "battle.artLoading": "新选手图片加载中，请稍候或重试。",
    "battle.syncFailed": "当前进度同步失败，请重试。",
    "battle.retry": "重试",
    "battle.noSession": "还没有正在进行的对战，请从首页开始。",
    "result.documentTitle": "结果 · Peliarena",
    "result.badge": "本轮完成",
    "result.title": "你的最终擂主，揭晓！",
    "result.body": "本轮擂主：{name}。",
    "result.unavailable": "暂时无法读取本轮结果。",
    "result.picked": "{votes} 次选择，最后留下它。",
    "result.champion": "本轮擂主",
    "result.roundWins": "本轮赢下",
    "result.winsUnit": "场",
    "result.siteRank": "统计时名次",
    "result.rankUnit": "名",
    "result.rankPrefix": "第",
    "result.version": "提示词版本 {version}",
    "result.facts": "提示词 {version} · 统计于 {date}（UTC+8）",
    "result.roundMeta": "本轮 {votes} / {total} 次选择",
    "result.statsAt": "统计时间：{date}",
    "result.leaderboard": "查看排行榜",
    "result.share": "分享我的选择",
    "result.home": "回到首页",
    "result.note": "",
    "result.noteLive": "名次为统计时快照。",
    "result.artAlt": "本轮擂主作品：{name}",
    "result.artFailed": "擂主作品图暂时无法载入，请重试。",
    "result.retryArt": "重试图片",
    "demo.badge": "",
    "version.short": "{version}",
    "version.option": "提示词 v{version}",
    "leaderboard.documentTitle": "榜单 · Peliarena",
    "leaderboard.eyebrow": "看作品，不看名气",
    "leaderboard.title": "鹈鹕榜单",
    "leaderboard.sub": "每一票都算数。",
    "leaderboard.version": "提示词版本",
    "leaderboard.rank": "排名",
    "leaderboard.work": "作品",
    "leaderboard.name": "模型名称",
    "leaderboard.wins": "胜",
    "leaderboard.losses": "败",
    "leaderboard.movement": "名次变化",
    "leaderboard.details": "详情",
    "leaderboard.start": "开始 PK",
    "leaderboard.home": "回到首页",
    "leaderboard.demo": "",
    "leaderboard.demoLive": "升降按上海当日 0 点前统计。",
    "leaderboard.demoKind": "",
    "leaderboard.loading": "正在读取榜单…",
    "leaderboard.unavailable": "榜单暂时无法读取，请稍后重试。",
    "leaderboard.statsAt": "排名随投票更新 · 统计时间 {statsAt}（UTC+8）",
    "leaderboard.new": "NEW",
    "leaderboard.up": "↑ {count}",
    "leaderboard.down": "↓ {count}",
    "leaderboard.openDetail": "查看 {name} 的作品详情",
    "leaderboard.artAlt": "作品缩略图：{name}",
    "share.documentTitle": "分享 · Peliarena",
    "share.eyebrow": "把选择带走",
    "share.title": "把你的选择，带走吧。",
    "share.sub": "保存图片，发到你喜欢的地方。",
    "share.titleDesktop": "这只，必须让朋友看看。",
    "share.previewA11y": "分享卡片预览",
    "share.previewSummary": "分享卡片预览：模型 {name}，本轮胜场 {wins}。",
    "share.lead": "这张卡片会保存本轮擂主、真实赢场和统计时的本站名次。",
    "share.download": "下载分享图",
    "share.saveHint": "也可以长按图片保存，发到喜欢的地方。",
    "share.qrA11y": "分享二维码",
    "share.qrTitle": "扫码打开同一张卡片",
    "share.qrHint": "二维码指向当前站的分享快照。",
    "share.home": "回到首页",
    "share.meta": "统计时名次：第 {rank} 名 · 统计时间：{statsAt}（UTC+8）",
    "share.rankNotRecorded": "—",
    "share.loading": "正在读取分享快照…",
    "share.preparing": "正在准备分享图…",
    "share.unavailable": "这份分享暂时无法读取。",
    "share.createFailed": "分享生成失败，请重试。",
    "share.downloaded": "分享图已生成，请查看下载。",
    "share.downloadFailed": "分享图生成失败，请重试。",
    "share.prepareFailed": "分享图没有准备完成，请重试当前快照。",
    "share.snapshotFailed": "分享快照数据无效，请重试。",
    "share.fontFailed": "手写字体没有加载完成，请重试当前快照。",
    "share.artFailed": "分享图素材加载失败，请重试。",
    "share.retryPrepare": "重试生成",
    "share.cardTitle": "我的擂主",
    "share.cardTitleLine1": "我的",
    "share.cardTitleLine2": "擂主",
    "share.cardTagline": "骑出想象，抽出惊喜！",
    "share.roundWins": "本轮胜场",
    "share.siteRank": "统计时名次",
    "share.statsAt": "统计时间 · UTC+8",
    "share.scan": "扫码保存到手机",
    "share.scanHint": "同一张快照，不依赖原浏览器的 cookie。",
    "share.demoNote": "",
    "share.liveNote": "名次为统计时快照。",
    "share.artUnavailable": "作品图暂时无法载入",
    "prompt.documentTitle": "提示词 · Peliarena",
    "prompt.eyebrow": "同一道题",
    "prompt.title": "同一道题，公平开骑。",
    "prompt.version": "提示词版本",
    "prompt.current": "当前版本",
    "prompt.textA11y": "提示词内容",
    "prompt.tip": "全站使用同一份提示词。",
    "prompt.demoNote": "",
    "prompt.liveNote": "作品按目录记录的版本与元数据展示。",
    "prompt.translationNote": "",
    "prompt.untranslatedNote": "",
    "prompt.originalNote": "当前显示原始提示词。",
    "prompt.copy": "复制提示词",
    "prompt.copied": "提示词已复制。",
    "prompt.copyFailed": "复制失败，请手动选择提示词。",
    "prompt.close": "关闭提示词",
    "entry.close": "关闭作品详情",
    "entry.eyebrow": "作品详情",
    "entry.dialogTitle": "鹈鹕详情",
    "entry.name": "模型名称",
    "entry.provider": "供应商",
    "entry.harness": "Harness",
    "entry.generatedAt": "生成时间",
    "entry.duration": "生成耗时",
    "entry.version": "提示词版本",
    "entry.wins": "胜",
    "entry.losses": "败",
    "entry.back": "返回榜单",
    "entry.notRecorded": "未记录",
    "entry.durationValue": "{seconds} 秒",
    "entry.demoNote": "",
    "entry.liveNote": "仅展示目录中记录的元数据；未记录字段保持未记录。",
    "music.label": "背景音乐",
    "music.play": "播放音乐",
    "music.pause": "暂停音乐",
    "music.error": "音乐播放失败，仍保持关闭。",
    "home.demoMeta": "{entries} 幅作品 / {matches} 场",
    "home.metaCounts": "{entries} 幅作品 / {matches} 场",
    "home.metaCountsLive": "{entries} 幅作品 / {matches} 场",
    "notice.metaFailed": "无法读取作品数据，请检查本地服务后重试。",
    "notice.metaInvalid": "作品数据格式不正确，已暂停开赛。",
    "notice.retry": "重试",
    "rules.eyebrow": "PK前",
    "rules.title": "PK前，记住四件事",
    "rules.rule1": "选出你觉得画得更好的鹈鹕。",
    "rules.rule2": "赢家原位留下，输家揭晓，新选手自动补位。",
    "rules.rule3a": "一轮 ",
    "rules.rule3b": " 只鹈鹕，共 ",
    "rules.rule3c": " 次选择。",
    "rules.rule4": "PK 过程中不显示模型名称，败者揭晓时展示。",
    "rules.tip": "对战中不显示模型名称。",
    "rules.demo": "本轮 {entries} 幅作品，共 {matches} 场。",
    "rules.live": "作品按目录记录展示，对战中不显示模型名称。",
    "rules.confirm": "开战",
    "rules.close": "关闭规则",
    "dialog.contact.title": "联系我们",
    "dialog.contact.close": "关闭联系信息",
    "dialog.contact.pending": "联系邮箱待配置，暂不展示虚构地址。",
    "dialog.contact.configured": "联系邮箱：{email}",
    "dialog.contact.unavailable": "联系信息暂时无法读取，请稍后重试。",
    "footer.contactEyebrow": "联系",
    "footer.motto": "看作品，不看名气。",
    "footer.demo": "{entries} 幅作品 / {matches} 场",
    "footer.demoFallback": "作品准备中",
    "footer.live": "作品 · 目录记录",
    "footer.contact": "联系我们",
    "footer.loadingJoke": "个别选手坚持认为自己会飞。",
    "footer.backHome": "返回首页",
    "loading.artAlt": "两只鹈鹕正在修理自行车并给轮胎打气。",
    "loading.sub": "准备本轮作品，请稍等。",
    "loading.status": "正在读取作品并准备本轮。",
    "loading.demo": "正在读取 {entries} 幅作品",
    "loading.demoPending": "正在读取作品",
    "loading.live": "正在读取 {entries} 幅作品",
    "loading.livePending": "正在读取作品",
    "loading.statusLive": "正在读取作品数据并准备本轮。",
    "loading.failed": "准备失败，请检查本地服务后重试。",
    "loading.artFailed": "作品图片加载失败，请重试当前对局。",
    "loading.failedTitle": "车轮卡住了。",
    "loading.retry": "重试",
    "loading.quips": [
      "鹈鹕准备中…",
      "自行车修理中…",
      "正在给轮胎打气…",
      "车轮转起来…",
      "车铃擦一擦…",
      "头盔系紧…",
      "列入出场名单…",
      "翅膀热身中…",
      "调整车座高度…",
      "数一数轮辐…",
      "把鱼收好…",
      "给裁判让路…",
      "观众找座位…",
      "最后检查车链…"
    ],
    "placeholder.badge": "开发中",
    "placeholder.notFoundBadge": "404",
    "placeholder.back": "回首页",
    "placeholder.battle.title": "对战暂时无法显示",
    "placeholder.battle.body": "对战加载失败，请回到首页重新开始。",
    "placeholder.leaderboard.title": "榜单暂时无法显示",
    "placeholder.leaderboard.body": "榜单与作品详情暂时无法显示，请稍后重试。",
    "placeholder.prompt.title": "提示词暂时无法显示",
    "placeholder.prompt.body": "提示词与复制功能暂时无法显示，请稍后重试。",
    "placeholder.share.title": "分享暂时无法显示",
    "placeholder.share.body": "分享图片、二维码与只读快照暂时无法显示，请稍后重试。",
    "placeholder.result.title": "结果暂时无法显示",
    "placeholder.result.body": "本轮结果暂时无法显示，请稍后重试。",
    "placeholder.notfound.title": "找不到这个页面",
    "placeholder.notfound.body": "链接可能尚未接入，或地址写错了。",
    "placeholder.demo": "",
    "toast.music": "音乐将在后续阶段接入。"
  },
  en: {
    "meta.title": "Peliarena · Pelican Battle",
    "a11y.skip": "Skip to main content",
    "a11y.brandHome": "Peliarena home",
    "a11y.logoAlt": "Peliarena",
    "a11y.language": "Language",
    "a11y.music": "Music",
    "a11y.pelicanMark": "Pelican mark",
    "home.titleAlt": "Pelican Battle",
    "home.titleEn": "Pelican Battle",
    "home.tagline": "You pick. Which AI draws it better?",
    "home.rulesLabel": "How it works",
    "home.rule1a": "One prompt, ",
    "home.rule1b": " pelicans",
    "home.rule2a": "Blind picks, ",
    "home.rule2b": "the winner holds its spot",
    "home.rule3a": "Pick through the deck, ",
    "home.rule3b": "crown your champion",
    "home.start": "Start PK",
    "home.leaderboard": "Leaderboard",
    "home.prompt": "Prompt",
    "home.heroAlt": "A pelican in a blue cap riding a blue bicycle, with a sun and a GO sign.",
    "battle.documentTitle": "Battle · Peliarena",
    "battle.screenTitle": "Battle",
    "battle.selected": "Picked",
    "battle.times": "times",
    "battle.progressA11y": "{votes} of {total} picks",
    "battle.instruction": "Pick the pelican you think is drawn better",
    "battle.select": "Pick this one",
    "battle.selectLeft": "Pick the left pelican",
    "battle.selectRight": "Pick the right pelican",
    "battle.anonymousArt": "Anonymous pelican artwork",
    "battle.preparing": "Preparing this round…",
    "battle.confirming": "Confirming this pick…",
    "battle.revealStatus": "Loser revealed. The next challenger is on the way.",
    "battle.entering": "A new challenger is entering…",
    "battle.keep": "The winner holds its spot. A new challenger rolls in.",
    "battle.revealKicker": "Off the bike!",
    "battle.loserLabel": "Loser this match: ",
    "battle.revealJoke": "Taking up swimming this season.",
    "battle.exit": "Exit",
    "battle.error": "That pick was not confirmed. Please try again.",
    "battle.artFailed": "The artwork is not ready yet. Retry this matchup.",
    "battle.artLoading": "The next challenger image is loading. Wait or retry.",
    "battle.syncFailed": "Could not sync the current progress. Please retry.",
    "battle.retry": "Retry",
    "battle.noSession": "There is no battle in progress. Start from the home page.",
    "result.documentTitle": "Result · Peliarena",
    "result.badge": "Round complete",
    "result.title": "Champion revealed!",
    "result.body": "Champion: {name}.",
    "result.unavailable": "This round's result cannot be read right now.",
    "result.picked": "{votes} picks later, this is the one still standing.",
    "result.champion": "Round champion",
    "result.roundWins": "Wins this round",
    "result.winsUnit": "wins",
    "result.siteRank": "Rank at stats",
    "result.rankUnit": "",
    "result.rankPrefix": "",
    "result.version": "Prompt {version}",
    "result.facts": "Prompt {version} · statistics at {date} (UTC+8)",
    "result.roundMeta": "{votes} of {total} picks this round",
    "result.statsAt": "Statistics at {date}",
    "result.leaderboard": "View leaderboard",
    "result.share": "Share my pick",
    "result.home": "Back home",
    "result.note": "",
    "result.noteLive": "Rank frozen at the statistics snapshot.",
    "result.artAlt": "Champion artwork: {name}",
    "result.artFailed": "The champion artwork could not load. Please retry.",
    "result.retryArt": "Retry artwork",
    "demo.badge": "",
    "version.short": "{version}",
    "version.option": "Prompt v{version}",
    "leaderboard.documentTitle": "Leaderboard · Peliarena",
    "leaderboard.eyebrow": "Judge the work, not the name",
    "leaderboard.title": "Pelican leaderboard",
    "leaderboard.sub": "Every pick counts.",
    "leaderboard.version": "Prompt version",
    "leaderboard.rank": "Rank",
    "leaderboard.work": "Artwork",
    "leaderboard.name": "Model name",
    "leaderboard.wins": "Wins",
    "leaderboard.losses": "Losses",
    "leaderboard.movement": "Change",
    "leaderboard.details": "Details",
    "leaderboard.start": "Start PK",
    "leaderboard.home": "Back home",
    "leaderboard.demo": "",
    "leaderboard.demoLive": "Change is measured from the start of today in Shanghai.",
    "leaderboard.demoKind": "",
    "leaderboard.loading": "Reading the leaderboard…",
    "leaderboard.unavailable": "The leaderboard cannot be read right now. Please retry.",
    "leaderboard.statsAt": "Ranking updates as votes come in · stats at {statsAt} (UTC+8)",
    "leaderboard.new": "NEW",
    "leaderboard.up": "↑ {count}",
    "leaderboard.down": "↓ {count}",
    "leaderboard.openDetail": "Open details for {name}",
    "leaderboard.artAlt": "Artwork thumbnail: {name}",
    "share.documentTitle": "Share · Peliarena",
    "share.eyebrow": "Take the pick with you",
    "share.title": "Show this one to your friends!",
    "share.sub": "Save the image and post it wherever you like.",
    "share.titleDesktop": "Show this one to your friends!",
    "share.previewA11y": "Share card preview",
    "share.previewSummary": "Share card preview: model {name}, round wins: {wins}.",
    "share.lead": "This card freezes the champion, the actual round wins and the site rank at statistics time.",
    "share.download": "Download share image",
    "share.saveHint": "You can also long-press the image to save it.",
    "share.qrA11y": "Share QR code",
    "share.qrTitle": "Scan to open the same card",
    "share.qrHint": "The QR code points to this site's immutable share snapshot.",
    "share.home": "Back home",
    "share.meta": "Rank at stats: {rank} · Statistics time: {statsAt} (UTC+8)",
    "share.rankNotRecorded": "—",
    "share.loading": "Reading the share snapshot…",
    "share.preparing": "Preparing the share image…",
    "share.unavailable": "This share cannot be read right now.",
    "share.createFailed": "Could not create the share. Please retry.",
    "share.downloaded": "Share image created. Check your downloads.",
    "share.downloadFailed": "Could not create the share image. Please retry.",
    "share.prepareFailed": "The share image could not be prepared. Please retry this snapshot.",
    "share.snapshotFailed": "The share snapshot is invalid. Please retry.",
    "share.fontFailed": "The hand-drawn font has not loaded. Please retry this snapshot.",
    "share.artFailed": "A share image asset could not be loaded. Please retry.",
    "share.retryPrepare": "Retry image",
    "share.cardTitle": "MY CHAMPION",
    "share.cardTitleLine1": "MY",
    "share.cardTitleLine2": "CHAMPION",
    "share.cardTagline": "RIDE / DRAW / PLAY!",
    "share.roundWins": "ROUND WINS",
    "share.siteRank": "RANK AT STATS",
    "share.statsAt": "STATS AT · UTC+8",
    "share.scan": "Scan to save",
    "share.scanHint": "Same snapshot, without the original browser cookie.",
    "share.demoNote": "",
    "share.liveNote": "Rank frozen at the statistics snapshot.",
    "share.artUnavailable": "Artwork unavailable",
    "prompt.documentTitle": "Prompt · Peliarena",
    "prompt.eyebrow": "One prompt",
    "prompt.title": "One prompt, a fair ride.",
    "prompt.version": "Prompt version",
    "prompt.current": "Current version",
    "prompt.textA11y": "Prompt text",
    "prompt.tip": "The whole site uses the same prompt.",
    "prompt.demoNote": "",
    "prompt.liveNote": "Works show the versions and metadata recorded in the catalogue.",
    "prompt.translationNote": "English translation for readability. The original prompt is the canonical source.",
    "prompt.untranslatedNote": "No English translation is available for this prompt version. The original text is shown and copied unchanged.",
    "prompt.originalNote": "Showing the original prompt.",
    "prompt.copy": "Copy prompt",
    "prompt.copied": "Prompt copied.",
    "prompt.copyFailed": "Copy failed. Please select the prompt manually.",
    "prompt.close": "Close prompt",
    "entry.close": "Close artwork details",
    "entry.eyebrow": "Artwork details",
    "entry.dialogTitle": "Pelican details",
    "entry.name": "Model name",
    "entry.provider": "Provider",
    "entry.harness": "Harness",
    "entry.generatedAt": "Generated at",
    "entry.duration": "Generation time",
    "entry.version": "Prompt version",
    "entry.wins": "wins",
    "entry.losses": "losses",
    "entry.back": "Back to leaderboard",
    "entry.notRecorded": "Not recorded",
    "entry.durationValue": "{seconds}s",
    "entry.demoNote": "",
    "entry.liveNote": "Only metadata recorded in the catalogue is shown; unknown fields stay unknown.",
    "music.label": "Background music",
    "music.play": "Play music",
    "music.pause": "Pause music",
    "music.error": "Music could not start, so it stays off.",
    "home.demoMeta": "{entries} works / {matches} matches",
    "home.metaCounts": "{entries} works / {matches} matches",
    "home.metaCountsLive": "{entries} works / {matches} matches",
    "notice.metaFailed": "Could not read the artwork data. Check the local server and try again.",
    "notice.metaInvalid": "The artwork data is malformed, so starting is paused.",
    "notice.retry": "Retry",
    "rules.eyebrow": "Before PK",
    "rules.title": "Before PK, remember four things",
    "rules.rule1": "Pick the pelican you think is drawn better.",
    "rules.rule2": "The winner holds its spot. The loser is revealed and a new challenger rolls in.",
    "rules.rule3a": "One round: ",
    "rules.rule3b": " pelicans, ",
    "rules.rule3c": " picks.",
    "rules.rule4": "Model names stay hidden during the PK and are shown when the loser is revealed.",
    "rules.tip": "No model names during a battle.",
    "rules.demo": "This round: {entries} works, {matches} matches.",
    "rules.live": "Works follow the catalogue record; model names stay hidden during a battle.",
    "rules.confirm": "Start",
    "rules.close": "Close rules",
    "dialog.contact.title": "Contact us",
    "dialog.contact.close": "Close contact information",
    "dialog.contact.pending": "Contact email is not configured yet; no placeholder address is shown.",
    "dialog.contact.configured": "Contact email: {email}",
    "dialog.contact.unavailable": "Contact information cannot be read right now. Try again later.",
    "footer.contactEyebrow": "Contact",
    "footer.motto": "Judge the drawing, not the name.",
    "footer.demo": "{entries} works / {matches} matches",
    "footer.demoFallback": "Preparing works",
    "footer.live": "Artwork · catalogue record",
    "footer.contact": "Contact",
    "footer.loadingJoke": "Some riders remain convinced they can fly.",
    "footer.backHome": "Back home",
    "loading.artAlt": "Two pelicans repairing a bicycle and pumping up a tyre.",
    "loading.sub": "Preparing this round. One moment.",
    "loading.status": "Reading the works and preparing this round.",
    "loading.demo": "Reading {entries} works",
    "loading.demoPending": "Reading works",
    "loading.live": "Reading {entries} works",
    "loading.livePending": "Reading works",
    "loading.statusLive": "Reading artwork data and preparing this round.",
    "loading.failed": "Preparation failed. Check the local server and try again.",
    "loading.artFailed": "The artwork failed to load. Retry the current matchup.",
    "loading.failedTitle": "The wheels got stuck.",
    "loading.retry": "Retry",
    "loading.quips": [
      "Getting the pelicans ready…",
      "Tuning the bicycles…",
      "Pumping up the tyres…",
      "Spinning up the wheels…",
      "Polishing the bells…",
      "Strapping on helmets…",
      "Writing the start list…",
      "Warming up the wings…",
      "Adjusting the saddles…",
      "Counting the spokes…",
      "Putting the fish away…",
      "Making way for the referee…",
      "Finding seats for the crowd…",
      "One last chain check…"
    ],
    "placeholder.badge": "In development",
    "placeholder.notFoundBadge": "404",
    "placeholder.back": "Back home",
    "placeholder.battle.title": "The battle cannot be shown right now",
    "placeholder.battle.body": "The battle failed to load. Go home and start again.",
    "placeholder.leaderboard.title": "The leaderboard cannot be shown right now",
    "placeholder.leaderboard.body": "The leaderboard and artwork details cannot be shown right now. Please retry.",
    "placeholder.prompt.title": "The prompt cannot be shown right now",
    "placeholder.prompt.body": "The prompt and copy control cannot be shown right now. Please retry.",
    "placeholder.share.title": "This share cannot be shown right now",
    "placeholder.share.body": "The share image, QR code and read-only snapshot cannot be shown right now. Please retry.",
    "placeholder.result.title": "This result cannot be shown right now",
    "placeholder.result.body": "This round's result cannot be shown right now. Please retry.",
    "placeholder.notfound.title": "That page was not found",
    "placeholder.notfound.body": "The link may not be available yet, or the address is wrong.",
    "placeholder.demo": "",
    "toast.music": "Music arrives in a later phase."
  }
};

let current = "zh";
const listeners = new Set();

function normalise(lang) {
  return LANGUAGES.includes(lang) ? lang : "zh";
}

export function getLang() {
  return current;
}

export function format(template, values = {}) {
  return String(template).replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
  );
}

export function t(key, values = {}, lang = current) {
  const table = messages[normalise(lang)] ?? messages.zh;
  const value = table[key] ?? messages.zh[key];
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return key;
  return format(value, values);
}

/* Resolve what the prompt panel shows in one language. Chinese always gets the
   canonical data untouched. English only gets a translation when the whole
   canonical string is an exact key; otherwise the original is shown and the UI
   explicitly says no translation exists. */
export function translatePrompt(prompt, lang = current) {
  const canonical = typeof prompt === "string" ? prompt : "";
  const hasTranslation = Object.prototype.hasOwnProperty.call(PROMPT_TRANSLATIONS, canonical);
  if (normalise(lang) === "en" && hasTranslation) {
    return { text: PROMPT_TRANSLATIONS[canonical], translated: true, hasTranslation };
  }
  return { text: canonical, translated: false, hasTranslation };
}

function readStoredLang() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* Private mode / storage disabled: language still works for this visit. */
  }
}

export function applyI18n(root = document) {
  const lang = current;
  for (const node of root.querySelectorAll("[data-i18n]")) {
    const key = node.getAttribute("data-i18n");
    const value = t(key, {}, lang);
    if (typeof value === "string") node.textContent = value;
  }
  for (const node of root.querySelectorAll("[data-i18n-aria]")) {
    const value = t(node.getAttribute("data-i18n-aria"), {}, lang);
    if (typeof value === "string") node.setAttribute("aria-label", value);
  }
  for (const node of root.querySelectorAll("[data-i18n-alt]")) {
    const value = t(node.getAttribute("data-i18n-alt"), {}, lang);
    if (typeof value === "string") node.setAttribute("alt", value);
  }
  for (const node of root.querySelectorAll("[data-i18n-title]")) {
    const value = t(node.getAttribute("data-i18n-title"), {}, lang);
    if (typeof value === "string") node.setAttribute("title", value);
  }
}

export function setLang(lang, { persist = true } = {}) {
  current = normalise(lang);
  document.documentElement.lang = current === "en" ? "en" : "zh-CN";
  document.title = t("meta.title");
  for (const button of document.querySelectorAll("[data-lang]")) {
    const active = button.getAttribute("data-lang") === current;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  applyI18n(document);
  if (persist) writeStoredLang(current);
  for (const listener of listeners) listener(current);
}

export function initI18n() {
  setLang(readStoredLang() ?? "zh", { persist: false });
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.addEventListener("click", () => {
      if (getLang() !== button.getAttribute("data-lang")) {
        setLang(button.getAttribute("data-lang"));
      }
    });
  }
}

export function onLangChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
