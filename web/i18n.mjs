/* Small dependency-free bilingual dictionary. Prompt text is data, not UI copy,
   and is never translated here. */

export const LANGUAGES = ["zh", "en"];
const STORAGE_KEY = "peliarena.lang";

const messages = {
  zh: {
    "meta.title": "Peliarena · 鹈鹕大战",
    "a11y.skip": "跳到主要内容",
    "a11y.brandHome": "Peliarena 首页",
    "a11y.logoAlt": "Peliarena",
    "a11y.language": "语言",
    "a11y.music": "音乐（后续阶段接入）",
    "a11y.pelicanMark": "鹈鹕标志",
    "home.titleAlt": "鹈鹕大战",
    "home.titleEn": "Pelican Battle",
    "home.tagline": "你来选，谁更会画？",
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
    "battle.syncFailed": "当前进度同步失败，请重试。",
    "battle.retry": "重试",
    "battle.noSession": "还没有正在进行的对战，请从首页开始。",
    "result.documentTitle": "结果 · Peliarena",
    "result.badge": "本轮完成",
    "result.title": "本轮完成",
    "result.body": "本轮擂主：{name}。完整结果视觉将在后续阶段接入。",
    "result.unavailable": "暂时无法读取本轮结果。",
    "demo.badge": "演示模式",
    "home.demoMeta": "演示模式 · {entries} 幅自绘示例 / {matches} 场",
    "home.metaCounts": "{entries} 幅自绘示例 / {matches} 场",
    "notice.metaFailed": "无法读取演示数据，请检查本地服务后重试。",
    "notice.metaInvalid": "演示数据格式不正确，已暂停开赛。",
    "notice.retry": "重试",
    "rules.eyebrow": "开骑之前",
    "rules.title": "开骑前，记住三件事",
    "rules.rule1": "选出你觉得画得更好的鹈鹕。",
    "rules.rule2": "赢家原位留下，输家揭晓，新选手自动补位。",
    "rules.rule3a": "一轮 ",
    "rules.rule3b": " 只鹈鹕，共 ",
    "rules.rule3c": " 次选择。",
    "rules.tip": "对战中不显示模型名称。",
    "rules.demo": "演示模式 · {entries} 幅自绘示例，不声称来自真实模型。",
    "rules.confirm": "知道了，开战",
    "rules.close": "关闭规则",
    "dialog.contact.title": "联系我们",
    "dialog.contact.close": "关闭联系信息",
    "dialog.contact.pending": "联系邮箱待配置，暂不展示虚构地址。",
    "dialog.contact.configured": "联系邮箱：{email}",
    "dialog.contact.unavailable": "联系信息暂时无法读取，请稍后重试。",
    "footer.contactEyebrow": "联系",
    "footer.motto": "看作品，不看名气。",
    "footer.demo": "演示模式 · {entries} 幅自绘示例 / {matches} 场",
    "footer.demoFallback": "演示模式 · 自绘示例",
    "footer.contact": "联系我们",
    "footer.loadingJoke": "个别选手坚持认为自己会飞。",
    "footer.backHome": "返回首页",
    "loading.artAlt": "两只鹈鹕正在修理自行车并给轮胎打气。",
    "loading.sub": "准备本轮作品，请稍等。",
    "loading.status": "正在读取演示数据并准备本轮。",
    "loading.demo": "演示模式 · 正在读取 {entries} 幅自绘示例",
    "loading.demoPending": "演示模式 · 正在读取自绘示例",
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
    "placeholder.battle.title": "对战页正在准备中",
    "placeholder.battle.body": "规则与加载已完成；持久化盲选对战将在下一阶段接入。当前不会记录任何成绩。",
    "placeholder.leaderboard.title": "榜单正在准备中",
    "placeholder.leaderboard.body": "演示榜单与作品详情将在后续阶段接入；当前不展示真实或虚构名次。",
    "placeholder.prompt.title": "提示词面板正在准备中",
    "placeholder.prompt.body": "全站统一提示词、版本与复制按钮将在后续阶段接入；界面语言不会改变提示词版本。",
    "placeholder.share.title": "分享功能尚未接入",
    "placeholder.share.body": "分享图片、二维码和只读快照将在结果阶段接入。",
    "placeholder.result.title": "结果页尚未接入",
    "placeholder.result.body": "完成整轮后的揭晓、榜单与分享出口将在对战阶段之后接入。",
    "placeholder.notfound.title": "找不到这个页面",
    "placeholder.notfound.body": "链接可能尚未接入，或地址写错了。",
    "placeholder.demo": "演示模式 · 当前没有真实成绩。",
    "toast.music": "音乐将在后续阶段接入。"
  },
  en: {
    "meta.title": "Peliarena · Pelican Battle",
    "a11y.skip": "Skip to main content",
    "a11y.brandHome": "Peliarena home",
    "a11y.logoAlt": "Peliarena",
    "a11y.language": "Language",
    "a11y.music": "Music (arrives in a later phase)",
    "a11y.pelicanMark": "Pelican mark",
    "home.titleAlt": "Pelican Battle",
    "home.titleEn": "Pelican Battle",
    "home.tagline": "You pick. Who draws it better?",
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
    "battle.syncFailed": "Could not sync the current progress. Please retry.",
    "battle.retry": "Retry",
    "battle.noSession": "There is no battle in progress. Start from the home page.",
    "result.documentTitle": "Result · Peliarena",
    "result.badge": "Round complete",
    "result.title": "Round complete",
    "result.body": "Champion: {name}. The full result presentation arrives in a later phase.",
    "result.unavailable": "This round's result cannot be read right now.",
    "demo.badge": "Demo mode",
    "home.demoMeta": "Demo mode · {entries} self-drawn samples / {matches} matches",
    "home.metaCounts": "{entries} self-drawn samples / {matches} matches",
    "notice.metaFailed": "Could not read the demo data. Check the local server and try again.",
    "notice.metaInvalid": "The demo data is malformed, so starting is paused.",
    "notice.retry": "Retry",
    "rules.eyebrow": "Before the ride",
    "rules.title": "Three things before you ride",
    "rules.rule1": "Pick the pelican you think is drawn better.",
    "rules.rule2": "The winner holds its spot. The loser is revealed and a new challenger rolls in.",
    "rules.rule3a": "One round: ",
    "rules.rule3b": " pelicans, ",
    "rules.rule3c": " picks.",
    "rules.tip": "No model names during a battle.",
    "rules.demo": "Demo mode · {entries} self-drawn samples. They are not claimed as real model outputs.",
    "rules.confirm": "Got it — start riding",
    "rules.close": "Close rules",
    "dialog.contact.title": "Contact us",
    "dialog.contact.close": "Close contact information",
    "dialog.contact.pending": "Contact email is not configured yet; no placeholder address is shown.",
    "dialog.contact.configured": "Contact email: {email}",
    "dialog.contact.unavailable": "Contact information cannot be read right now. Try again later.",
    "footer.contactEyebrow": "Contact",
    "footer.motto": "Judge the drawing, not the name.",
    "footer.demo": "Demo mode · {entries} self-drawn samples / {matches} matches",
    "footer.demoFallback": "Demo mode · self-drawn samples",
    "footer.contact": "Contact",
    "footer.loadingJoke": "Some riders remain convinced they can fly.",
    "footer.backHome": "Back home",
    "loading.artAlt": "Two pelicans repairing a bicycle and pumping up a tyre.",
    "loading.sub": "Preparing this round. One moment.",
    "loading.status": "Reading the demo data and preparing this round.",
    "loading.demo": "Demo mode · reading {entries} self-drawn samples",
    "loading.demoPending": "Demo mode · reading self-drawn samples",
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
    "placeholder.battle.title": "The battle page is being prepared",
    "placeholder.battle.body": "Rules and loading are done. Persistent blind battles arrive in the next phase; no scores are recorded yet.",
    "placeholder.leaderboard.title": "The leaderboard is being prepared",
    "placeholder.leaderboard.body": "The demo leaderboard and artwork details arrive in a later phase. No real or invented rankings are shown.",
    "placeholder.prompt.title": "The prompt panel is being prepared",
    "placeholder.prompt.body": "The shared prompt, versions and copy button arrive in a later phase. Interface language will not change the prompt version.",
    "placeholder.share.title": "Sharing is not available yet",
    "placeholder.share.body": "Share images, QR codes and read-only snapshots arrive with the results phase.",
    "placeholder.result.title": "The result page is not available yet",
    "placeholder.result.body": "The reveal, leaderboard and share exits arrive after the battle phase.",
    "placeholder.notfound.title": "That page was not found",
    "placeholder.notfound.body": "The link may not be available yet, or the address is wrong.",
    "placeholder.demo": "Demo mode · no real results yet.",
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
