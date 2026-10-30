/* Peliarena P2 app: home, rules, loading, the persistent blind battle and a
   deliberately small result placeholder. P3 owns the full result/share UI;
   unfinished routes stay explicit placeholders rather than fake data. */

import { initI18n, onLangChange, t, getLang, translatePrompt } from "./i18n.mjs";
import {
  createSession,
  createShare,
  getCurrentSession,
  getEntry,
  getLeaderboard,
  getSession,
  getShare
} from "./api.mjs";
import { BattleController } from "./game.mjs";
import {
  blobToDataUrl,
  createShareCard,
  displayChampionName,
  formatStatsAt,
  ShareRenderError
} from "./share.mjs";
import { applyAudioConfig, initAudio, refreshAudioCopy } from "./audio.mjs";
import {
  $,
  $$,
  artworkUrl,
  openDialog,
  closeDialog,
  wireDialogs,
  showToast,
  waitForFonts,
  durationFromToken,
  focusMain
} from "./ui.mjs";

class MetaError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "MetaError";
    this.kind = kind;
  }
}

class ArtworkLoadError extends Error {
  constructor(message) {
    super(message);
    this.name = "ArtworkLoadError";
    this.artwork = true;
  }
}

const state = {
  meta: null,
  metaStatus: "idle",
  metaProblem: null,
  metaRequest: null,
  route: null,
  routeInitialized: false,
  placeholderKey: "battle",
  resultSession: null,
  loading: null,
  loadingError: null,
  loadingSeq: 0,
  battleSeq: 0,
  resultSeq: 0,
  entrySeq: 0,
  leaderboardSeq: 0,
  shareSeq: 0,
  shareRenderSeq: 0,
  shareCreateSeq: 0,
  leaderboardData: null,
  entryData: null,
  shareToken: null,
  shareSnapshot: null,
  shareOutput: null,
  shareFailure: null
};

const app = $("#app");
const homeView = $("#view-home");
const loadingView = $("#view-loading");
const battleView = $("#view-battle");
const resultView = $("#view-result");
const leaderboardView = $("#view-leaderboard");
const shareView = $("#view-share");
const placeholderView = $("#view-placeholder");
let battle = null;
const rulesDialog = $("#rules-dialog");
const contactDialog = $("#contact-dialog");
const startButton = $("#start-button");
const metaNotice = $("#meta-notice");
const metaNoticeText = $("#meta-notice-text");
const loadingQuip = $("#loading-quip");
const loadingSub = $("#loading-sub");
const loadingDemo = $("#loading-demo");
const loadingDots = $("#loading-dots");
const loadingError = $("#loading-error");
const loadingErrorText = $("#loading-error-text");
const promptDialog = $("#prompt-dialog");
const entryDialog = $("#entry-dialog");
const promptText = $("#prompt-text");
const shareCard = $("#share-card");
const sharePreview = $("#share-preview");
const sharePending = $("#share-pending");
const shareError = $("#share-error");
const shareErrorText = $("#share-error-text");
const shareErrorRetry = $("#share-error-retry");
const shareQr = $("#share-qr");
const shareQrBox = $("#share-qr-box");
const shareMeta = $("#share-meta");
const shareSaveHint = $("#share-save-hint");
const shareDownload = $('[data-action="download-share"]');
const banner = $("#banner");

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateMeta(data) {
  if (!isPlainObject(data)) throw new MetaError("invalid", "meta is not an object");
  if (data.mode !== "demo" && data.mode !== "live") {
    throw new MetaError("invalid", "meta mode must be demo or live");
  }
  if (!Array.isArray(data.versions) || data.versions.length === 0) {
    throw new MetaError("invalid", "meta has no versions");
  }
  for (const version of data.versions) {
    if (
      !isPlainObject(version) ||
      typeof version.id !== "string" ||
      version.id.trim() === "" ||
      typeof version.prompt !== "string" ||
      version.prompt.trim() === ""
    ) {
      throw new MetaError("invalid", "meta version is malformed");
    }
  }
  if (!isPlainObject(data.counts)) throw new MetaError("invalid", "meta counts missing");
  const entries = data.counts.entries;
  const matches = data.counts.matchesPerRound;
  if (!Number.isInteger(entries) || entries < 2) {
    throw new MetaError("invalid", "meta entry count is not usable");
  }
  if (!Number.isInteger(matches) || matches !== entries - 1) {
    throw new MetaError("invalid", "meta match count is inconsistent");
  }
  if (!isPlainObject(data.config)) throw new MetaError("invalid", "meta config missing");
  const { contactEmail, banner, music } = data.config;
  if (
    contactEmail !== null &&
    (typeof contactEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))
  ) {
    throw new MetaError("invalid", "configured contact email is malformed");
  }
  if (banner !== null) {
    if (!isPlainObject(banner) || typeof banner.text !== "string" || !banner.text.trim()) {
      throw new MetaError("invalid", "banner config is malformed");
    }
    if (
      banner.href !== null &&
      banner.href !== undefined &&
      (typeof banner.href !== "string" || !/^(?:\/|#)/.test(banner.href))
    ) {
      throw new MetaError("invalid", "banner link must be local");
    }
  }
  if (!isPlainObject(music) || typeof music.status !== "string") {
    throw new MetaError("invalid", "music config is malformed");
  }
  if (music.src !== null && music.src !== undefined) {
    if (typeof music.src !== "string" || !music.src.startsWith("/")) {
      throw new MetaError("invalid", "music source must be local");
    }
  }
  return data;
}

async function fetchMeta() {
  const response = await fetch("/api/meta", {
    cache: "no-store",
    headers: { accept: "application/json" }
  });
  if (!response.ok) throw new MetaError("failed", `meta request failed: ${response.status}`);
  let data;
  try {
    data = await response.json();
  } catch {
    throw new MetaError("invalid", "meta response is not JSON");
  }
  return validateMeta(data);
}

function setStartEnabled(enabled) {
  if (startButton instanceof HTMLButtonElement) startButton.disabled = !enabled;
}

function entryCount() {
  return state.meta ? state.meta.counts.entries : null;
}

function matchCount() {
  return state.meta ? state.meta.counts.matchesPerRound : null;
}

function metaIsLive() {
  return state.meta?.mode === "live";
}

/* versions[0] is the one current prompt/leaderboard/start source for the whole
   site. Historical versions stay in the catalogue and API for old sessions and
   shares, but the UI never grows a history selector again. */
function currentVersion() {
  return state.meta?.versions?.[0] ?? null;
}

/* The UI branch removes these legacy controls. Hide them here as well so this
   build also behaves without the old version pickers if it runs on stale DOM. */
function hideLegacyVersionPanels() {
  for (const select of $$("#leaderboard-version")) {
    const panel = select.closest(".leaderboard__filter") ?? select;
    if (panel instanceof HTMLElement) panel.remove();
  }
  for (const select of $$("#prompt-version")) {
    const panel = select.closest(".prompt__meta") ?? select;
    if (panel instanceof HTMLElement) panel.remove();
  }
  const promptCurrent = $("#prompt-current");
  if (promptCurrent instanceof HTMLElement) promptCurrent.remove();
  const resultVersion = $("#result-version");
  if (resultVersion instanceof HTMLElement) resultVersion.remove();
}

function renderMetaDependent() {
  const entries = entryCount();
  const matches = matchCount();
  const ready = state.metaStatus === "ready" && entries !== null;
  const live = ready && metaIsLive();

  for (const node of $$('[data-count="entries"]')) {
    node.textContent = ready ? String(entries) : "—";
  }
  for (const node of $$('[data-count="matches"]')) {
    node.textContent = ready ? String(matches) : "—";
  }

  const footerDemo = $("#footer-demo");
  if (footerDemo) {
    footerDemo.textContent = ready
      ? t(live ? "footer.live" : "footer.demo", { entries, matches })
      : t("footer.demoFallback");
  }

  const homeMeta = $("#home-meta");
  const homeMetaText = $("#home-meta-text");
  if (homeMeta) homeMeta.hidden = !ready;
  if (homeMetaText) {
    homeMetaText.textContent = ready
      ? t(live ? "home.metaCountsLive" : "home.metaCounts", { entries, matches })
      : "";
  }

  // No badges, labels or notes keep saying "demo". The data identity stays in
  // the catalogue/API and old share snapshots; the public page shows counts.
  for (const chip of $$("[data-demo-chip]")) {
    chip.textContent = "";
    chip.hidden = true;
  }

  const rulesNote = $("#rules-demo");
  if (rulesNote) {
    rulesNote.textContent = "";
    rulesNote.hidden = true;
  }

  if (loadingDemo) {
    loadingDemo.textContent = ready
      ? t(live ? "loading.live" : "loading.demo", { entries })
      : t("loading.demoPending");
    loadingDemo.hidden = !ready;
  }

  const loadingStatus = $("#loading-status");
  if (loadingStatus) {
    loadingStatus.textContent = t(live ? "loading.statusLive" : "loading.status");
  }

  const resultNote = $("#result-note-text");
  if (resultNote) {
    const note = live ? t("result.noteLive") : "";
    resultNote.textContent = note;
    resultNote.hidden = !note;
  }

  const leaderboardNote = $("#leaderboard-note-text");
  if (leaderboardNote) {
    const note = live ? t("leaderboard.demoLive") : "";
    leaderboardNote.textContent = note;
    leaderboardNote.hidden = !note;
  }

  if (state.metaProblem) {
    if (metaNoticeText) {
      metaNoticeText.textContent = t(
        state.metaProblem === "invalid" ? "notice.metaInvalid" : "notice.metaFailed"
      );
    }
    if (metaNotice) metaNotice.hidden = false;
  }
}

function renderContact() {
  const status = $("#contact-status");
  const wrap = $("#contact-email-wrap");
  const link = $("#contact-email");
  if (!(status instanceof HTMLElement) || !(wrap instanceof HTMLElement) || !(link instanceof HTMLElement)) {
    return;
  }
  const ready = state.metaStatus === "ready";
  const email = ready ? state.meta.config.contactEmail : null;
  if (ready && email) {
    status.hidden = true;
    status.textContent = "";
    wrap.hidden = false;
    link.href = `mailto:${email}`;
    link.textContent = email;
    return;
  }
  wrap.hidden = true;
  link.removeAttribute("href");
  link.textContent = "";
  status.hidden = false;
  status.textContent = ready
    ? t("dialog.contact.pending")
    : t("dialog.contact.unavailable");
}

function hideMetaNotice() {
  if (metaNotice) metaNotice.hidden = true;
}

function markMetaError(error) {
  state.meta = null;
  state.metaStatus = "error";
  state.metaProblem = error instanceof MetaError && error.kind === "invalid" ? "invalid" : "failed";
  state.metaRequest = null;
  setStartEnabled(false);
  renderMetaDependent();
  renderContact();
  renderBanner();
  syncMusicConfig();
}

function storeMeta(meta) {
  state.meta = meta;
  state.metaStatus = "ready";
  state.metaProblem = null;
  setStartEnabled(true);
  hideMetaNotice();
  renderMetaDependent();
  renderContact();
  renderBanner();
  syncMusicConfig();
  hideLegacyVersionPanels();
}

async function loadMeta({ force = false } = {}) {
  if (state.metaStatus === "ready" && !force) return state.meta;
  if (state.metaRequest && !force) return state.metaRequest;

  state.metaStatus = "loading";
  state.metaProblem = null;
  setStartEnabled(false);
  renderContact();

  const request = (async () => {
    const meta = await fetchMeta();
    storeMeta(meta);
    return meta;
  })();
  state.metaRequest = request;

  try {
    return await request;
  } catch (error) {
    if (error && error.name === "AbortError") throw error;
    markMetaError(error);
    throw error;
  } finally {
    if (state.metaRequest === request) state.metaRequest = null;
  }
}

function updateDocumentTitle() {
  const route = state.route;
  if (!route || route.name === "home" || route.name === "loading") {
    document.title = t("meta.title");
    return;
  }
  if (route.name === "battle") {
    document.title = t("battle.documentTitle");
    return;
  }
  if (route.name === "result") {
    document.title = t("result.documentTitle");
    return;
  }
  if (route.name === "leaderboard") {
    document.title = t("leaderboard.documentTitle");
    return;
  }
  if (route.name === "share") {
    document.title = t("share.documentTitle");
    return;
  }
  if (route.name === "prompt") {
    document.title = t("prompt.documentTitle");
    return;
  }
  document.title = `${t(`placeholder.${route.key}.title`)} · Peliarena`;
}

function navigate(hash, { replace = false } = {}) {
  if (replace) {
    if (location.hash !== hash) history.replaceState(null, "", hash);
    route();
    return;
  }
  if (location.hash === hash) {
    route();
    return;
  }
  location.hash = hash;
}

function parseSessionRoute(path, prefix) {
  if (path === prefix) return { name: prefix.slice(1), sessionId: null };
  if (!path.startsWith(`${prefix}/`)) return null;
  const sessionId = path.slice(prefix.length + 1);
  if (!/^[A-Za-z0-9_-]{8,160}$/.test(sessionId)) return null;
  return { name: prefix.slice(1), sessionId };
}

function parseRoute() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const path = raw.length > 1 ? raw.replace(/\/+$/, "") : raw;
  if (path === "/" || path === "") return { name: "home" };
  if (path === "/loading") return { name: "loading" };
  const battleRoute = parseSessionRoute(path, "/battle");
  if (battleRoute) return battleRoute;
  const resultRoute = parseSessionRoute(path, "/result");
  if (resultRoute) return resultRoute;
  if (path === "/leaderboard") return { name: "leaderboard" };
  if (path === "/prompt") return { name: "prompt" };
  const shareRoute = parseSessionRoute(path, "/share");
  if (shareRoute) return { name: "share", shareToken: shareRoute.sessionId };
  return { name: "placeholder", key: "notfound" };
}

function renderPlaceholder(key) {
  const allowed = new Set(["battle", "leaderboard", "prompt", "share", "result", "notfound"]);
  const safeKey = allowed.has(key) ? key : "notfound";
  state.placeholderKey = safeKey;
  const badge = $("#placeholder-eyebrow");
  const title = $("#placeholder-title");
  const body = $("#placeholder-body");
  if (badge) {
    badge.textContent = t(
      safeKey === "notfound" ? "placeholder.notFoundBadge" : "placeholder.badge"
    );
  }
  if (title) title.textContent = t(`placeholder.${safeKey}.title`);
  if (body) body.textContent = t(`placeholder.${safeKey}.body`);
}

function formatDate(iso, { dateOnly = false } = {}) {
  if (typeof iso !== "string" || !iso) return t("entry.notRecorded");
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return t("entry.notRecorded");
  return new Intl.DateTimeFormat(getLang() === "en" ? "en-GB" : "zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit" })
  }).format(date);
}

function formatDuration(value) {
  if (value === null || value === undefined) return t("entry.notRecorded");
  if (!Number.isFinite(value)) return t("entry.notRecorded");
  return t("entry.durationValue", { seconds: (value / 1000).toFixed(1) });
}

function versionLabel(id) {
  return t("version.short", { version: id });
}

function renderBanner() {
  if (!(banner instanceof HTMLElement)) return;
  const config = state.meta?.config?.banner;
  banner.replaceChildren();
  if (!config?.text) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  if (config.href) {
    const link = document.createElement("a");
    link.href = config.href;
    link.textContent = config.text;
    link.className = "banner__link";
    banner.append(link);
  } else {
    const text = document.createElement("span");
    text.textContent = config.text;
    banner.append(text);
  }
}

function syncMusicConfig() {
  applyAudioConfig(state.meta?.config?.music ?? null);
}

const PROMPT_NOTE_ID = "prompt-translation-note";

function hasHanText(value) {
  return /[\u3400-\u9fff]/.test(value);
}

/* The prompt dialog markup has no note slot by design, so create one once and
   reuse it across language switches, closes and reopens. It is not focusable,
   which keeps dialog focus on the existing close/copy controls. */
function promptNoteNode() {
  let note = document.getElementById(PROMPT_NOTE_ID);
  if (!(note instanceof HTMLElement) && promptText instanceof HTMLTextAreaElement) {
    note = document.createElement("p");
    note.id = PROMPT_NOTE_ID;
    note.className = "prompt__meta prompt__translation-note";
    note.hidden = true;
    note.style.display = "none";
    promptText.after(note);
  }
  return note instanceof HTMLElement ? note : null;
}

function renderPrompt() {
  hideLegacyVersionPanels();
  if (!(promptText instanceof HTMLTextAreaElement)) return;
  const version = currentVersion();
  const prompt = translatePrompt(version?.prompt ?? "", getLang());
  promptText.value = prompt.text;
  const liveNote = state.meta?.mode === "live" ? t("prompt.liveNote") : "";
  const translationNote =
    getLang() === "en"
      ? t(prompt.hasTranslation ? "prompt.translationNote" : "prompt.untranslatedNote")
      : "";
  /* An unknown non-Chinese canonical prompt is shown in Chinese UI as raw
     original text, never presented as a Chinese translation. */
  const originalNote =
    getLang() === "zh" && !prompt.hasTranslation && !hasHanText(prompt.text)
      ? t("prompt.originalNote")
      : "";
  const noteText = [translationNote, originalNote, liveNote].filter(Boolean).join(" ");
  const note = promptNoteNode();
  if (note) {
    note.textContent = noteText;
    note.hidden = !noteText;
    /* .prompt__meta sets display:flex in a later stylesheet than [hidden];
       keep the empty note genuinely out of the Chinese dialog layout. */
    note.style.display = noteText ? "" : "none";
  }
  if (note && (translationNote || originalNote)) {
    promptText.setAttribute("aria-describedby", note.id);
  } else {
    promptText.removeAttribute("aria-describedby");
  }
}

async function openPromptDialog(trigger = null) {
  if (state.metaStatus !== "ready") {
    try {
      await loadMeta();
    } catch {
      showToast(t("notice.metaFailed"));
      return;
    }
  }
  renderPrompt();
  openDialog(promptDialog, trigger);
}

async function copyPrompt() {
  if (!(promptText instanceof HTMLTextAreaElement)) return;
  promptText.focus();
  promptText.select();
  promptText.setSelectionRange(0, promptText.value.length);
  let copied = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(promptText.value);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) {
    /* The async clipboard attempt may have lost the selection; reselect the
       exact text that is on screen before the in-page fallback. */
    promptText.focus();
    promptText.select();
    promptText.setSelectionRange(0, promptText.value.length);
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
  }
  showToast(copied ? t("prompt.copied") : t("prompt.copyFailed"));
}

function movementText(movement) {
  if (movement === "new") return { text: t("leaderboard.new"), kind: "new" };
  if (typeof movement !== "number" || movement === 0) {
    return { text: "—", kind: "same" };
  }
  return movement > 0
    ? { text: t("leaderboard.up", { count: movement }), kind: "up" }
    : { text: t("leaderboard.down", { count: Math.abs(movement) }), kind: "down" };
}

function renderLeaderboard() {
  const rows = $("#leaderboard-rows");
  if (!(rows instanceof HTMLElement)) return;
  const data = state.leaderboardData;
  hideLegacyVersionPanels();
  if (!data) {
    rows.replaceChildren();
    return;
  }
  rows.replaceChildren();
  for (const entry of data.entries) {
    const tr = document.createElement("tr");
    tr.dataset.entryId = entry.entryId;

    const rankCell = document.createElement("td");
    rankCell.className = "leaderboard__rank";
    const rank = document.createElement("span");
    rank.className = "rank-badge";
    rank.textContent = String(entry.rank);
    rankCell.append(rank);

    const artCell = document.createElement("td");
    const image = document.createElement("img");
    image.className = "leaderboard__art";
    image.src = artworkUrl(entry.artUrl);
    image.alt = t("leaderboard.artAlt", { name: entry.name });
    image.loading = "lazy";
    artCell.append(image);

    const nameCell = document.createElement("td");
    const name = document.createElement("span");
    name.className = "leaderboard__name";
    name.textContent = entry.name;
    const sub = document.createElement("span");
    sub.className = "leaderboard__sub";
    const facts = [entry.provider, entry.harness, entry.harnessVersion].filter(Boolean).join(" · ");
    if (entry.kind === "self-drawn-demo" || !facts) {
      sub.hidden = true;
      sub.textContent = "";
    } else {
      sub.textContent = facts;
    }
    nameCell.append(name, sub);

    const winsCell = document.createElement("td");
    winsCell.className = "leaderboard__number leaderboard__wins";
    winsCell.textContent = String(entry.wins);
    const lossesCell = document.createElement("td");
    lossesCell.className = "leaderboard__number leaderboard__losses";
    lossesCell.textContent = String(entry.losses);

    const movementCell = document.createElement("td");
    const change = movementText(entry.movement);
    const changeNode = document.createElement("span");
    changeNode.className = `movement movement--${change.kind}`;
    changeNode.textContent = change.text;
    movementCell.append(changeNode);

    const mobileStats = document.createElement("span");
    mobileStats.className = "leaderboard__mobile-stats";
    const mobileWins = document.createElement("span");
    mobileWins.className = "leaderboard__mobile-wins";
    mobileWins.append(`${t("leaderboard.wins")} `);
    const mobileWinsValue = document.createElement("strong");
    mobileWinsValue.className = "leaderboard__wins";
    mobileWinsValue.textContent = String(entry.wins);
    mobileWins.append(mobileWinsValue);
    const mobileLosses = document.createElement("span");
    mobileLosses.className = "leaderboard__mobile-losses";
    mobileLosses.append(`${t("leaderboard.losses")} `);
    const mobileLossesValue = document.createElement("strong");
    mobileLossesValue.className = "leaderboard__losses";
    mobileLossesValue.textContent = String(entry.losses);
    mobileLosses.append(mobileLossesValue);
    mobileStats.append(mobileWins, mobileLosses);
    nameCell.append(mobileStats);

    const detailCell = document.createElement("td");
    const detail = document.createElement("button");
    detail.className = "leaderboard__detail";
    detail.type = "button";
    detail.dataset.action = "open-entry";
    detail.dataset.entryId = entry.entryId;
    detail.setAttribute("aria-label", t("leaderboard.openDetail", { name: entry.name }));
    detail.textContent = "›";
    detailCell.append(detail);

    tr.append(rankCell, artCell, nameCell, winsCell, lossesCell, movementCell, detailCell);
    rows.append(tr);
  }
  const meta = $("#leaderboard-meta");
  if (meta) {
    meta.hidden = false;
    meta.textContent = t("leaderboard.statsAt", { statsAt: formatDate(data.statsAt) });
  }
}

async function loadLeaderboard(versionId) {
  const sequence = ++state.leaderboardSeq;
  const meta = $("#leaderboard-meta");
  if (meta) {
    meta.hidden = false;
    meta.textContent = t("leaderboard.loading");
  }
  try {
    const data = await getLeaderboard(versionId);
    if (sequence !== state.leaderboardSeq) return;
    state.leaderboardData = data;
    renderLeaderboard();
  } catch {
    if (sequence !== state.leaderboardSeq) return;
    state.leaderboardData = null;
    if (meta) meta.textContent = t("leaderboard.unavailable");
    showToast(t("leaderboard.unavailable"));
  }
}

async function openLeaderboard() {
  if (state.metaStatus !== "ready") {
    try {
      await loadMeta();
    } catch {
      showToast(t("notice.metaFailed"));
      return;
    }
  }
  const version = currentVersion();
  if (!version) {
    showToast(t("leaderboard.unavailable"));
    return;
  }
  await loadLeaderboard(version.id);
}

function renderEntryDetail(data) {
  if (!(entryDialog instanceof HTMLDialogElement)) return;
  const entry = data?.entry;
  if (!entry) return;
  const art = $("#entry-art");
  if (art instanceof HTMLImageElement) {
    art.src = artworkUrl(entry.artUrl);
    art.alt = t("leaderboard.artAlt", { name: entry.name });
  }
  const set = (id, value) => {
    const node = $(id);
    if (node) node.textContent = value;
  };
  set("#entry-name", entry.name);
  set("#entry-provider", entry.provider || t("entry.notRecorded"));
  set(
    "#entry-harness",
    [entry.harness, entry.harnessVersion].filter(Boolean).join(" · ") || t("entry.notRecorded")
  );
  set("#entry-generated", formatDate(entry.generatedAt));
  set("#entry-duration", formatDuration(entry.durationMs));
  set("#entry-version", versionLabel(entry.versionId));
  set("#entry-wins", data.stats ? String(data.stats.wins) : "—");
  set("#entry-losses", data.stats ? String(data.stats.losses) : "—");
  const note = $("#entry-note");
  if (note) {
    const text = data.entry.kind === "self-drawn-demo" ? "" : t("entry.liveNote");
    note.textContent = text;
    note.hidden = !text;
  }
}

/* A detail request is only allowed to render while it is still the newest
   intent (no newer click, no version switch, no dialog close) and the user is
   still on the leaderboard; otherwise the late response is dropped whole. */
function entryIntentCurrent(sequence) {
  return sequence === state.entrySeq && state.route?.name === "leaderboard";
}

async function openEntry(entryId, trigger = null) {
  const sequence = ++state.entrySeq;
  try {
    const data = await getEntry(entryId);
    if (!entryIntentCurrent(sequence)) return;
    state.entryData = data;
    renderEntryDetail(data);
    openDialog(entryDialog, trigger);
  } catch {
    if (!entryIntentCurrent(sequence)) return;
    showToast(t("leaderboard.unavailable"));
  }
}

function resetResultView() {
  const name = $("#result-name");
  const art = $("#result-art");
  if (name) name.textContent = "";
  if (art instanceof HTMLImageElement) {
    art.removeAttribute("src");
    art.alt = "";
    art.hidden = false;
  }
  const artError = $("#result-art-error");
  if (artError instanceof HTMLElement) artError.hidden = true;
  for (const id of ["#result-sub", "#result-wins", "#result-rank"]) {
    const node = $(id);
    if (node) node.textContent = id === "#result-wins" || id === "#result-rank" ? "—" : "";
  }
  hideLegacyVersionPanels();
}

function renderResult(session) {
  state.resultSession = session;
  const result = session?.result;
  const champion = result?.champion ?? session?.champion;
  const name = $("#result-name");
  const art = $("#result-art");
  const sub = $("#result-sub");
  if (!champion) {
    if (name) name.textContent = t("result.unavailable");
    if (art instanceof HTMLImageElement) art.removeAttribute("src");
    return;
  }
  if (name) name.textContent = champion.name;
  if (art instanceof HTMLImageElement) {
    art.hidden = false;
    art.src = artworkUrl(champion.artUrl);
    art.alt = t("result.artAlt", { name: champion.name });
  }
  const artError = $("#result-art-error");
  if (artError instanceof HTMLElement) artError.hidden = true;
  if (sub) {
    sub.textContent = t("result.picked", {
      votes: session.progress.votes,
      total: session.progress.total
    });
  }
  const set = (id, value) => {
    const node = $(id);
    if (node) node.textContent = value;
  };
  set("#result-wins", result ? String(result.roundWins) : "—");
  set("#result-rank", result?.siteRank ? String(result.siteRank) : "—");
  const live =
    state.metaStatus === "ready"
      ? metaIsLive()
      : champion.kind === "model-generated";
  const resultNote = $("#result-note-text");
  if (resultNote) {
    const note = live ? t("result.noteLive") : "";
    resultNote.textContent = note;
    resultNote.hidden = !note;
  }
  const share = document.querySelector('[data-action="share-result"]');
  if (share instanceof HTMLButtonElement) share.disabled = false;
}

async function retryResultArt() {
  const sessionId = state.route?.sessionId;
  if (sessionId) await openResult(sessionId);
}

async function openResult(sessionId) {
  resetResultView();
  if (!sessionId) {
    const name = $("#result-name");
    if (name) name.textContent = t("result.unavailable");
    return;
  }
  const sequence = ++state.resultSeq;
  try {
    const session = await getSession(sessionId);
    if (sequence !== state.resultSeq) return;
    if (session?.status === "active") {
      navigate(`#/battle/${session.id}`, { replace: true });
      return;
    }
    if (session?.status === "complete") {
      renderResult(session);
      return;
    }
    const name = $("#result-name");
    if (name) name.textContent = t("result.unavailable");
  } catch {
    if (sequence !== state.resultSeq) return;
    showToast(t("result.unavailable"));
    const name = $("#result-name");
    if (name) name.textContent = t("result.unavailable");
  }
}

async function shareCurrentResult(button) {
  const session = state.resultSession;
  if (!session || session.status !== "complete") {
    showToast(t("result.unavailable"));
    return;
  }
  /* The POST may outlive the click: only the newest intent, still on this
     result page for this session, may navigate/toast/touch the button. The
     server-side snapshot of an abandoned request stays; it is not rolled back. */
  const sequence = ++state.shareCreateSeq;
  const sessionId = session.id;
  const createIntentCurrent = () =>
    sequence === state.shareCreateSeq &&
    state.route?.name === "result" &&
    state.resultSession?.id === sessionId;
  if (button instanceof HTMLButtonElement) button.disabled = true;
  try {
    const data = await createShare(sessionId);
    if (!createIntentCurrent()) return;
    if (!data?.token) throw new Error("share token missing");
    navigate(`#/share/${encodeURIComponent(data.token)}`);
  } catch {
    if (!createIntentCurrent()) return;
    showToast(t("share.createFailed"));
  } finally {
    if (createIntentCurrent() && button instanceof HTMLButtonElement) {
      button.disabled = false;
    }
  }
}

function shareIsCurrent({ token, seq, renderSeq }) {
  return (
    state.route?.name === "share" &&
    state.shareToken === token &&
    state.shareSeq === seq &&
    state.shareRenderSeq === renderSeq
  );
}

function setShareDownloadState(ready, labelKey = "share.download") {
  if (shareDownload instanceof HTMLButtonElement) {
    shareDownload.disabled = !ready;
    shareDownload.setAttribute("aria-busy", String(!ready));
  }
  const label = shareDownload instanceof HTMLElement ? shareDownload.querySelector("span") : null;
  if (label) label.textContent = t(labelKey);
}

function releaseShareOutput() {
  if (state.shareOutput?.url) URL.revokeObjectURL(state.shareOutput.url);
  state.shareOutput = null;
  if (sharePreview instanceof HTMLImageElement) {
    sharePreview.hidden = true;
    sharePreview.removeAttribute("src");
    /* Loading and failure keep the generic alt; only a published PNG names the
       model and wins. */
    sharePreview.alt = t("share.previewA11y", {}, getLang());
    delete sharePreview.dataset.token;
    delete sharePreview.dataset.lang;
  }
  if (shareQr instanceof HTMLCanvasElement) {
    const context = shareQr.getContext("2d");
    context?.clearRect(0, 0, shareQr.width, shareQr.height);
  }
}

function setShareBusy(metaKey) {
  if (shareCard) shareCard.setAttribute("aria-busy", "true");
  if (sharePending) sharePending.hidden = false;
  if (shareError) shareError.hidden = true;
  if (shareQrBox) shareQrBox.hidden = true;
  if (shareSaveHint) shareSaveHint.hidden = true;
  setShareDownloadState(false, "share.preparing");
  if (shareMeta) {
    shareMeta.textContent = shareSnapshotMeta(state.shareSnapshot, getLang()) ?? t(metaKey);
  }
}

function shareFailureKey(kind) {
  if (kind === "font") return "share.fontFailed";
  if (kind === "art") return "share.artFailed";
  if (kind === "fetch") return "share.unavailable";
  if (kind === "snapshot") return "share.snapshotFailed";
  return "share.prepareFailed";
}

function setShareFailure({ kind, token }) {
  state.shareFailure = { kind, token };
  releaseShareOutput();
  if (shareCard) shareCard.setAttribute("aria-busy", "false");
  if (sharePending) sharePending.hidden = true;
  if (shareError) shareError.hidden = false;
  if (shareErrorText) shareErrorText.textContent = t(shareFailureKey(kind));
  if (shareErrorRetry) shareErrorRetry.hidden = !token;
  if (shareQrBox) shareQrBox.hidden = true;
  if (shareSaveHint) shareSaveHint.hidden = true;
  setShareDownloadState(false, "share.download");
  const snapshotMeta =
    state.shareSnapshot && state.shareToken === token
      ? shareSnapshotMeta(state.shareSnapshot, getLang())
      : null;
  if (shareMeta) {
    shareMeta.textContent = snapshotMeta ?? t(shareFailureKey(kind));
  }
}

const RFC3339_TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/;

function daysInMonth(year, month) {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/* RFC3339 date-time with a complete date, T time (seconds required) and an
   explicit Z or ±HH:MM offset. This intentionally rejects Date.parse-friendly
   values such as "0" or "2026", and checks the real calendar/time rather than
   trusting the parser. Historical ".sssZ" and legal numeric offsets stay valid. */
function shareStatsAtValid(value) {
  if (typeof value !== "string") return false;
  const match = RFC3339_TIMESTAMP.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const zone = match[8];
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (zone !== "Z") {
    const [offsetHour, offsetMinute] = zone.slice(1).split(":").map(Number);
    if (offsetHour > 23 || offsetMinute > 59) return false;
  }
  return true;
}

/* A card is only rendered when both facts the page promises are meaningful.
   In particular, never let formatStatsAt turn null into the 1970 epoch. */
function shareSnapshotUsable(snapshot) {
  return (
    shareStatsAtValid(snapshot?.statsAt) &&
    Number.isInteger(snapshot?.siteRank) &&
    snapshot.siteRank >= 1
  );
}

/* The page keeps the same snapshot's rank and one full UTC+8 statistics time.
   The share API only creates snapshots with siteRank >= 1; invalid snapshots
   are rejected before rendering instead of showing a fabricated date or rank. */
function sharePageMeta(snapshot, lang) {
  if (!shareStatsAtValid(snapshot?.statsAt)) {
    throw new ShareRenderError("snapshot", "statsAt is missing or invalid");
  }
  const rank =
    Number.isInteger(snapshot?.siteRank) && snapshot.siteRank >= 1
      ? String(snapshot.siteRank)
      : t("share.rankNotRecorded", {}, lang);
  return t(
    "share.meta",
    { rank, statsAt: formatStatsAt(snapshot.statsAt, lang) },
    lang
  );
}

/* While a valid snapshot is already loaded, its rank/time stays readable even
   if the PNG render is still working or fails. A bad/missing rank or statsAt
   returns null so the caller keeps its loading/error copy instead of showing a
   stale snapshot or an invented timestamp. */
function shareSnapshotMeta(snapshot, lang) {
  if (!shareSnapshotUsable(snapshot)) return null;
  try {
    return sharePageMeta(snapshot, lang);
  } catch {
    return null;
  }
}

/* The PNG preview is the only share card a screen reader can inspect, so name
   the same display model name and round wins the card draws. Unknown/invalid
   snapshot fields fall back to the generic preview label rather than inventing
   a name or number. */
function sharePreviewAlt(snapshot, lang) {
  const name = displayChampionName(snapshot?.champion?.name, { mode: snapshot?.mode });
  const wins = snapshot?.roundWins;
  if (
    typeof name !== "string" ||
    name.trim() === "" ||
    !Number.isInteger(wins) ||
    wins < 0
  ) {
    return t("share.previewA11y", {}, lang);
  }
  return t("share.previewSummary", { name, wins: String(wins) }, lang);
}

function publishShare(result, anchor) {
  const pageMeta = sharePageMeta(anchor.snapshot, anchor.lang);
  if (state.shareOutput?.url) URL.revokeObjectURL(state.shareOutput.url);
  const url = URL.createObjectURL(result.blob);
  state.shareOutput = {
    url,
    blob: result.blob,
    token: anchor.token,
    lang: anchor.lang,
    filename: `peliarena-${anchor.token}.png`
  };
  if (sharePreview instanceof HTMLImageElement) {
    sharePreview.src = anchor.previewUrl;
    sharePreview.alt = sharePreviewAlt(anchor.snapshot, anchor.lang);
    sharePreview.dataset.token = anchor.token;
    sharePreview.dataset.lang = anchor.lang;
    sharePreview.hidden = false;
  }
  if (shareQr instanceof HTMLCanvasElement && result.qrCanvas instanceof HTMLCanvasElement) {
    shareQr.width = result.qrCanvas.width;
    shareQr.height = result.qrCanvas.height;
    const context = shareQr.getContext("2d");
    context?.drawImage(result.qrCanvas, 0, 0);
  }
  if (shareQrBox) shareQrBox.hidden = false;
  if (shareSaveHint) shareSaveHint.hidden = false;
  if (shareError) shareError.hidden = true;
  if (sharePending) sharePending.hidden = true;
  if (shareCard) shareCard.setAttribute("aria-busy", "false");
  setShareDownloadState(true, "share.download");
  if (shareMeta) shareMeta.textContent = pageMeta;
}

function startShareRender({ token, snapshot, seq, lang = getLang() }) {
  const renderSeq = ++state.shareRenderSeq;
  releaseShareOutput();
  setShareBusy("share.preparing");
  createShareCard({ snapshot, token, lang, t })
    .then(async (result) => {
      const previewUrl = await blobToDataUrl(result.blob);
      if (!shareIsCurrent({ token, seq, renderSeq })) return;
      publishShare(result, { token, snapshot, lang, previewUrl });
    })
    .catch((error) => {
      if (!shareIsCurrent({ token, seq, renderSeq })) return;
      setShareFailure({
        kind: error instanceof ShareRenderError ? error.kind : "render",
        token
      });
    });
}

async function openShare(token) {
  const seq = ++state.shareSeq;
  ++state.shareRenderSeq;
  state.shareToken = token;
  state.shareSnapshot = null;
  state.shareFailure = null;
  releaseShareOutput();
  setShareBusy("share.loading");
  if (!token) {
    setShareFailure({ kind: "fetch", token: null });
    return;
  }
  try {
    const data = await getShare(token);
    if (
      state.route?.name !== "share" ||
      state.shareToken !== token ||
      state.shareSeq !== seq ||
      !data?.share ||
      typeof data.share !== "object"
    ) {
      if (state.route?.name === "share" && state.shareToken === token && state.shareSeq === seq) {
        setShareFailure({ kind: "fetch", token });
      }
      return;
    }
    if (!shareSnapshotUsable(data.share)) {
      /* Keep the snapshot empty so retry refetches instead of rendering a
         1970 date or an incomplete card. */
      setShareFailure({ kind: "snapshot", token });
      return;
    }
    state.shareSnapshot = data.share;
    startShareRender({ token, snapshot: data.share, seq, lang: getLang() });
  } catch {
    if (state.route?.name !== "share" || state.shareToken !== token || state.shareSeq !== seq) {
      return;
    }
    setShareFailure({ kind: "fetch", token });
  }
}

function retryShare() {
  if (state.route?.name !== "share") return;
  if (state.shareSnapshot) {
    startShareRender({
      token: state.shareToken,
      snapshot: state.shareSnapshot,
      seq: state.shareSeq,
      lang: getLang()
    });
    return;
  }
  if (state.shareToken) void openShare(state.shareToken);
}

function downloadShare(event) {
  event?.preventDefault();
  const output = state.shareOutput;
  if (!output || output.token !== state.shareToken || state.route?.name !== "share") return;
  const anchor = document.createElement("a");
  anchor.href = output.url;
  anchor.download = output.filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  showToast(t("share.downloaded"));
}

function closeShare() {
  state.shareSeq += 1;
  state.shareRenderSeq += 1;
  state.shareToken = null;
  state.shareSnapshot = null;
  state.shareFailure = null;
  releaseShareOutput();
  if (shareCard) shareCard.setAttribute("aria-busy", "false");
  if (sharePending) sharePending.hidden = true;
  if (shareError) shareError.hidden = true;
  if (shareQrBox) shareQrBox.hidden = true;
  if (shareSaveHint) shareSaveHint.hidden = true;
  setShareDownloadState(false, "share.download");
  if (shareMeta) shareMeta.textContent = "";
}

function handleBattleError(error, phase = "load") {
  showToast(error?.status === 404 ? t("battle.noSession") : t("battle.error"));
  if (phase === "load" && state.route?.name === "battle") {
    navigate("#/", { replace: true });
  }
}

async function openBattle(sessionId) {
  if (!battle) return;
  if (sessionId) {
    await battle.load(sessionId);
    return;
  }
  const sequence = ++state.battleSeq;
  try {
    const current = await getCurrentSession();
    if (sequence !== state.battleSeq) return;
    if (!current) {
      showToast(t("battle.noSession"));
      navigate("#/", { replace: true });
      return;
    }
    navigate(`#/battle/${current.id}`, { replace: true });
  } catch {
    if (sequence !== state.battleSeq) return;
    showToast(t("battle.noSession"));
    navigate("#/", { replace: true });
  }
}

function stopLoading(run, { abort = false } = {}) {
  if (!run) return;
  run.active = false;
  if (run.timer) {
    window.clearInterval(run.timer);
    run.timer = 0;
  }
  if (abort) run.controller.abort();
  if (state.loading === run) state.loading = null;
}

function abortLoading() {
  const run = state.loading;
  if (run) stopLoading(run, { abort: true });
  state.loadingError = null;
}

function setQuip(run) {
  const quips = t("loading.quips");
  if (!Array.isArray(quips) || quips.length === 0 || !loadingQuip) return;
  let index = Math.floor(Math.random() * quips.length);
  if (quips.length > 1 && quips[index] === run.quip) index = (index + 1) % quips.length;
  run.quip = quips[index];
  loadingQuip.textContent = run.quip;
}

function resetLoadingUI() {
  if (loadingError) loadingError.hidden = true;
  if (loadingErrorText) loadingErrorText.textContent = "";
  if (loadingDots) loadingDots.hidden = false;
  if (loadingSub) loadingSub.hidden = false;
  if (loadingQuip) loadingQuip.hidden = false;
  if (loadingDemo) {
    const entries = entryCount();
    loadingDemo.hidden = entries === null;
    loadingDemo.textContent =
      entries === null
        ? ""
        : t(metaIsLive() ? "loading.live" : "loading.demo", { entries });
  }
}

function showLoadingError(error) {
  state.loadingError = error;
  if (loadingQuip) loadingQuip.textContent = t("loading.failedTitle");
  if (loadingSub) loadingSub.hidden = true;
  if (loadingDots) loadingDots.hidden = true;
  if (loadingErrorText) {
    loadingErrorText.textContent = t(error?.artwork ? "loading.artFailed" : "loading.failed");
  }
  if (loadingError) loadingError.hidden = false;
}

function preloadArtwork(token) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    let settled = false;
    const finish = async (failure) => {
      if (settled) return;
      settled = true;
      if (failure) {
        reject(new ArtworkLoadError("artwork failed to load"));
        return;
      }
      if (!image.complete || image.naturalWidth === 0) {
        reject(new ArtworkLoadError("artwork has no pixels"));
        return;
      }
      try {
        if (typeof image.decode === "function") await image.decode();
      } catch {
        reject(new ArtworkLoadError("artwork failed to decode"));
        return;
      }
      resolve();
    };
    image.addEventListener("load", () => void finish());
    image.addEventListener("error", () => void finish(new Error("artwork request failed")));
    image.src = artworkUrl(`/api/art/${encodeURIComponent(token)}`);
    if (image.complete) queueMicrotask(() => void finish());
  });
}

async function preloadFirstPair(session) {
  const pair = session?.pair;
  if (!pair?.left?.token || !pair?.right?.token) {
    throw new ArtworkLoadError("session has no first pair");
  }
  await Promise.all([preloadArtwork(pair.left.token), preloadArtwork(pair.right.token)]);
}

async function prepareRound(run) {
  try {
    const meta = await loadMeta();
    if (!run.active) return;
    if (!meta || meta.counts.matchesPerRound !== meta.counts.entries - 1) {
      throw new MetaError("invalid", "round counts are inconsistent");
    }
    await waitForFonts();
    if (!run.active || state.route?.name !== "loading") return;
    const version = meta.versions[0];
    if (!version) throw new MetaError("invalid", "no prompt version is available");
    const session = await createSession(version.id);
    if (!run.active || state.route?.name !== "loading") return;
    if (!session) throw new Error("session was not created");
    // Keep the playful loading screen up until the first pair can be drawn;
    // never open an empty PK just to wait for its two images.
    await preloadFirstPair(session);
    if (!run.active || state.route?.name !== "loading") return;
    stopLoading(run);
    navigate(`#/battle/${session.id}`, { replace: true });
  } catch (error) {
    if (!run.active || (error && error.name === "AbortError")) return;
    stopLoading(run);
    showLoadingError(error);
  }
}

function startLoading() {
  if (state.loading) abortLoading();
  resetLoadingUI();
  state.loadingError = null;
  const run = {
    id: ++state.loadingSeq,
    active: true,
    timer: 0,
    quip: "",
    controller: new AbortController()
  };
  state.loading = run;
  setQuip(run);
  const interval = durationFromToken("--motion-duration-quip", 2400);
  run.timer = window.setInterval(() => {
    if (run.active) setQuip(run);
  }, interval);
  void prepareRound(run);
}

function route() {
  const next = parseRoute();
  const previous = state.route;
  state.route = next;
  if (previous?.name === "prompt" && next.name !== "prompt") {
    closeDialog(promptDialog, { restoreFocus: false });
  }
  if (entryDialog?.open) closeDialog(entryDialog, { restoreFocus: false });
  state.entrySeq += 1;
  if (previous?.name === "loading" && next.name !== "loading") abortLoading();
  if (previous?.name === "battle" && next.name !== "battle") battle?.stop();
  if (previous?.name === "result" && next.name !== "result") {
    state.resultSession = null;
    state.shareCreateSeq += 1;
  }
  if (previous?.name === "share" && next.name !== "share") closeShare();
  for (const view of [homeView, loadingView, battleView, resultView, leaderboardView, shareView, placeholderView]) {
    if (view) view.hidden = true;
  }
  if (app) app.dataset.view = next.name;
  if (next.name === "home") {
    if (homeView) homeView.hidden = false;
  } else if (next.name === "loading") {
    if (loadingView) loadingView.hidden = false;
    startLoading();
  } else if (next.name === "battle") {
    if (battleView) battleView.hidden = false;
    void openBattle(next.sessionId);
  } else if (next.name === "result") {
    if (resultView) resultView.hidden = false;
    void openResult(next.sessionId);
  } else if (next.name === "leaderboard") {
    if (leaderboardView) leaderboardView.hidden = false;
    void openLeaderboard();
  } else if (next.name === "share") {
    if (shareView) shareView.hidden = false;
    void openShare(next.shareToken);
  } else if (next.name === "prompt") {
    if (homeView) homeView.hidden = false;
    void openPromptDialog();
  } else {
    if (placeholderView) placeholderView.hidden = false;
    renderPlaceholder(next.key);
  }
  updateDocumentTitle();
  window.scrollTo(0, 0);
  if (state.routeInitialized) focusMain();
  state.routeInitialized = true;
}

function openRules(trigger) {
  if (state.metaStatus !== "ready") {
    showToast(t("notice.metaFailed"));
    return;
  }
  renderMetaDependent();
  openDialog(rulesDialog, trigger);
}

function confirmRules() {
  closeDialog(rulesDialog, { restoreFocus: false });
  navigate("#/loading");
}

function openContact(trigger) {
  renderContact();
  openDialog(contactDialog, trigger);
}

function startFromBoard() {
  navigate("#/");
  openRules(startButton);
}

async function retryMeta(button) {
  if (button instanceof HTMLButtonElement) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  try {
    await loadMeta({ force: true });
  } catch {
    /* The notice already explains the failure and keeps the retry available. */
  } finally {
    if (button instanceof HTMLButtonElement) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}

function bindEvents() {
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (action === "open-rules") {
      event.preventDefault();
      openRules(target);
    } else if (action === "confirm-rules") {
      event.preventDefault();
      confirmRules();
    } else if (action === "open-contact") {
      event.preventDefault();
      openContact(target);
    } else if (action === "retry-meta") {
      event.preventDefault();
      void retryMeta(target);
    } else if (action === "retry-loading") {
      event.preventDefault();
      startLoading();
    } else if (action === "exit-battle") {
      event.preventDefault();
      navigate("#/");
    } else if (action === "retry-result-art") {
      event.preventDefault();
      void retryResultArt();
    } else if (action === "share-result") {
      event.preventDefault();
      void shareCurrentResult(target);
    } else if (action === "download-share") {
      downloadShare(event);
    } else if (action === "retry-share") {
      event.preventDefault();
      retryShare();
    } else if (action === "start-from-board") {
      event.preventDefault();
      startFromBoard();
    } else if (action === "open-entry") {
      event.preventDefault();
      void openEntry(target.dataset.entryId, target);
    } else if (action === "copy-prompt") {
      event.preventDefault();
      void copyPrompt();
    }
  });

  if (promptDialog instanceof HTMLDialogElement) {
    promptDialog.addEventListener("close", () => {
      if (state.route?.name === "prompt") navigate("#/", { replace: true });
    });
  }

  if (entryDialog instanceof HTMLDialogElement) {
    entryDialog.addEventListener("close", () => {
      state.entrySeq += 1;
    });
  }

  window.addEventListener("hashchange", route);

  onLangChange(() => {
    renderMetaDependent();
    renderContact();
    renderBanner();
    refreshAudioCopy(t);
    if (state.route?.name === "placeholder") renderPlaceholder(state.placeholderKey);
    if (state.route?.name === "battle") battle?.refreshCopy();
    if (state.route?.name === "result" && state.resultSession) renderResult(state.resultSession);
    if (state.route?.name === "leaderboard" && state.leaderboardData) renderLeaderboard();
    if (state.route?.name === "prompt" && promptDialog?.open) renderPrompt();
    if (entryDialog?.open && state.entryData) renderEntryDetail(state.entryData);
    if (state.route?.name === "share") {
      if (state.shareSnapshot) {
        startShareRender({
          token: state.shareToken,
          snapshot: state.shareSnapshot,
          seq: state.shareSeq,
          lang: getLang()
        });
      } else if (state.shareFailure) {
        /* A fetch failure has no snapshot to re-render; refresh its message. */
        setShareFailure({ ...state.shareFailure });
      } else if (shareMeta) {
        shareMeta.textContent = t("share.loading");
      }
    }
    if (state.route?.name === "loading" && state.loading) setQuip(state.loading);
    if (state.loadingError) {
      if (loadingQuip) loadingQuip.textContent = t("loading.failedTitle");
      if (loadingErrorText) {
        loadingErrorText.textContent = t(
          state.loadingError?.artwork ? "loading.artFailed" : "loading.failed"
        );
      }
    }
    updateDocumentTitle();
  });
}

function init() {
  initAudio({
    translate: t,
    onError: (message) => showToast(message)
  });
  battle = new BattleController({
    t,
    onComplete: (session) => {
      if (state.route?.name === "battle") {
        navigate(`#/result/${session.id}`, { replace: true });
      }
    },
    onError: handleBattleError
  });
  const resultArt = $("#result-art");
  if (resultArt instanceof HTMLImageElement) {
    resultArt.addEventListener("error", () => {
      if (!resultArt.getAttribute("src")) return;
      resultArt.hidden = true;
      const artError = $("#result-art-error");
      if (artError instanceof HTMLElement) artError.hidden = false;
      showToast(t("result.artFailed"));
    });
  }
  wireDialogs();
  initI18n();
  refreshAudioCopy(t);
  hideLegacyVersionPanels();
  bindEvents();
  route();
  void loadMeta().catch(() => {
    /* markMetaError has already produced a recoverable notice. */
  });
}

init();
