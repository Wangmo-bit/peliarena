/* DOM helpers shared by pages. No framework, no third-party UI code. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const dialogTriggers = new WeakMap();
const skipRestore = new WeakSet();

function restoreDialogFocus(dialog) {
  const trigger = dialogTriggers.get(dialog);
  dialogTriggers.delete(dialog);
  if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus({ preventScroll: true });
  }
}

export function createIcon(name, className = "icon") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `/web/assets/hand/icons.svg#icon-${name}`);
  svg.append(use);
  return svg;
}

export function openDialog(dialog, trigger = null) {
  if (!(dialog instanceof HTMLDialogElement) || dialog.open) return;
  if (trigger instanceof HTMLElement) dialogTriggers.set(dialog, trigger);
  dialog.showModal();
  const initial = dialog.querySelector("[data-close-dialog]");
  if (initial instanceof HTMLElement) {
    requestAnimationFrame(() => initial.focus({ preventScroll: true }));
  }
}

export function closeDialog(dialog, { restoreFocus = true } = {}) {
  if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return;
  if (!restoreFocus) skipRestore.add(dialog);
  dialog.close();
}

function focusableElements(dialog) {
  return $$(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    dialog
  ).filter((element) => element.getClientRects().length > 0);
}

export function wireDialogs() {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const dialog = $("dialog[open]");
    if (!(dialog instanceof HTMLDialogElement)) return;
    const focusables = focusableElements(dialog);
    if (focusables.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (!dialog.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    }
  });

  for (const dialog of $$("dialog")) {
    dialog.addEventListener("close", () => {
      if (skipRestore.has(dialog)) {
        skipRestore.delete(dialog);
        dialogTriggers.delete(dialog);
        return;
      }
      restoreDialogFocus(dialog);
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
    for (const button of $$("[data-close-dialog]", dialog)) {
      button.addEventListener("click", () => closeDialog(dialog));
    }
  }
}

/* Every same-origin artwork URL gets one fixed, non-identifying revision query.
   The server serves artwork with a one-year immutable cache; after an SVG
   update an old browser could otherwise keep showing the old drawing for the
   same token. The query changes the cache key only — tokens, snapshots and
   server DTOs are untouched. */
export const ARTWORK_REVISION = "feedback-v17";

export function artworkUrl(source) {
  if (typeof source !== "string" || source.trim() === "") return source;
  let url;
  try {
    url = new URL(source, window.location.href);
  } catch {
    return source;
  }
  if (url.origin !== window.location.origin) return source;
  const isArtwork =
    url.pathname.startsWith("/api/art/") ||
    /^\/api\/entries\/[^/]+\/art$/.test(url.pathname);
  if (!isArtwork) return source;
  url.searchParams.set("artrev", ARTWORK_REVISION);
  if (source.startsWith("/")) return `${url.pathname}${url.search}${url.hash}`;
  return url.href;
}

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function durationFromToken(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (value.endsWith("ms")) {
    const ms = Number.parseFloat(value);
    return Number.isFinite(ms) ? ms : fallback;
  }
  if (value.endsWith("s")) {
    const seconds = Number.parseFloat(value);
    return Number.isFinite(seconds) ? seconds * 1000 : fallback;
  }
  return fallback;
}

let toastTimer = 0;
export function showToast(message) {
  const toast = $("#toast");
  if (!(toast instanceof HTMLElement)) return;
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  const life = durationFromToken("--motion-duration-toast", 2800);
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, life);
}

export function setText(selector, text) {
  const node = $(selector);
  if (node) node.textContent = text;
}

export function focusMain() {
  const main = $("#main");
  if (main instanceof HTMLElement) main.focus({ preventScroll: true });
}

export function waitForFonts() {
  if (document.fonts && document.fonts.ready) return document.fonts.ready;
  return Promise.resolve();
}
