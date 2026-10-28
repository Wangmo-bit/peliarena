/* DOM helpers shared by pages. No framework, no third-party UI code. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const dialogTriggers = new WeakMap();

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
  dialog.close();
  const trigger = dialogTriggers.get(dialog);
  dialogTriggers.delete(dialog);
  if (restoreFocus && trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus({ preventScroll: true });
  }
}

export function wireDialogs() {
  for (const dialog of $$("dialog")) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
    for (const button of $$("[data-close-dialog]", dialog)) {
      button.addEventListener("click", () => closeDialog(dialog));
    }
  }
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
