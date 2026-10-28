/* Peliarena P2 app: home, rules, loading, the persistent blind battle and a
   deliberately small result placeholder. P3 owns the full result/share UI;
   unfinished routes stay explicit placeholders rather than fake data. */

import { initI18n, onLangChange, t, getLang } from "./i18n.mjs";
import { createSession, getCurrentSession, getSession } from "./api.mjs";
import { BattleController } from "./game.mjs";
import {
  $,
  $$,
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
  resultSeq: 0
};

const app = $("#app");
const homeView = $("#view-home");
const loadingView = $("#view-loading");
const battleView = $("#view-battle");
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

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateMeta(data) {
  if (!isPlainObject(data)) throw new MetaError("invalid", "meta is not an object");
  if (data.mode !== "demo") throw new MetaError("invalid", "P1 expects demo mode");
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
  if (banner !== null && !isPlainObject(banner)) {
    throw new MetaError("invalid", "banner config is malformed");
  }
  if (!isPlainObject(music) || typeof music.status !== "string") {
    throw new MetaError("invalid", "music config is malformed");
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

function renderMetaDependent() {
  const entries = entryCount();
  const matches = matchCount();
  const ready = state.metaStatus === "ready" && entries !== null;

  for (const node of $$('[data-count="entries"]')) {
    node.textContent = ready ? String(entries) : "—";
  }
  for (const node of $$('[data-count="matches"]')) {
    node.textContent = ready ? String(matches) : "—";
  }

  const footerDemo = $("#footer-demo");
  if (footerDemo) {
    footerDemo.textContent = ready
      ? t("footer.demo", { entries, matches })
      : t("footer.demoFallback");
  }

  const homeMeta = $("#home-meta");
  const homeMetaText = $("#home-meta-text");
  if (homeMeta) homeMeta.hidden = !ready;
  if (homeMetaText) {
    homeMetaText.textContent = ready ? t("home.metaCounts", { entries, matches }) : "";
  }

  const rulesDemo = $("#rules-demo");
  if (rulesDemo) {
    rulesDemo.hidden = !ready;
    rulesDemo.textContent = ready ? t("rules.demo", { entries, matches }) : "";
  }

  for (const chip of $$("[data-demo-chip]")) {
    chip.textContent = t("demo.badge");
  }

  if (loadingDemo) {
    loadingDemo.textContent = ready
      ? t("loading.demo", { entries })
      : t("loading.demoPending");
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
}

function storeMeta(meta) {
  state.meta = meta;
  state.metaStatus = "ready";
  state.metaProblem = null;
  setStartEnabled(true);
  hideMetaNotice();
  renderMetaDependent();
  renderContact();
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
  if (path === "/leaderboard") return { name: "placeholder", key: "leaderboard" };
  if (path === "/prompt") return { name: "placeholder", key: "prompt" };
  if (path.startsWith("/share/")) return { name: "placeholder", key: "share" };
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

function renderResult(session) {
  state.resultSession = session;
  const badge = $("#placeholder-eyebrow");
  const title = $("#placeholder-title");
  const body = $("#placeholder-body");
  if (badge) badge.textContent = t("result.badge");
  if (title) title.textContent = t("result.title");
  if (body) {
    const name = session?.champion?.name;
    body.textContent = name ? t("result.body", { name }) : t("result.unavailable");
  }
}

async function openResult(sessionId) {
  if (!sessionId) {
    renderPlaceholder("result");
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
    renderPlaceholder("result");
  } catch {
    if (sequence !== state.resultSeq) return;
    renderPlaceholder("result");
    showToast(t("result.unavailable"));
  }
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
  if (loadingDemo) loadingDemo.hidden = false;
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
    image.src = `/api/art/${encodeURIComponent(token)}`;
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
  if (previous?.name === "loading" && next.name !== "loading") abortLoading();
  if (previous?.name === "battle" && next.name !== "battle") battle?.stop();
  if (previous?.name === "result" && next.name !== "result") state.resultSession = null;
  state.route = next;
  for (const view of [homeView, loadingView, battleView, placeholderView]) {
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
    if (placeholderView) placeholderView.hidden = false;
    renderPlaceholder("result");
    void openResult(next.sessionId);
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
    }
  });

  const musicToggle = $("#music-toggle");
  if (musicToggle instanceof HTMLButtonElement) {
    musicToggle.addEventListener("click", () => {
      showToast(t("toast.music"));
    });
  }

  window.addEventListener("hashchange", route);

  onLangChange(() => {
    renderMetaDependent();
    renderContact();
    if (state.route?.name === "placeholder") renderPlaceholder(state.placeholderKey);
    if (state.route?.name === "battle") battle?.refreshCopy();
    if (state.route?.name === "result") {
      if (state.resultSession) renderResult(state.resultSession);
      else renderPlaceholder("result");
    }
    if (state.route?.name === "loading" && state.loading) setQuip(state.loading);
    if (state.loadingError) {
      if (loadingQuip) loadingQuip.textContent = t("loading.failedTitle");
      if (loadingErrorText) loadingErrorText.textContent = t("loading.failed");
    }
    updateDocumentTitle();
  });
}

function init() {
  battle = new BattleController({
    t,
    onComplete: (session) => {
      if (state.route?.name === "battle") {
        navigate(`#/result/${session.id}`, { replace: true });
      }
    },
    onError: handleBattleError
  });
  wireDialogs();
  initI18n();
  bindEvents();
  route();
  void loadMeta().catch(() => {
    /* markMetaError has already produced a recoverable notice. */
  });
}

init();
