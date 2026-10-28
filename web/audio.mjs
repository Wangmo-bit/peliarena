/* One audio element for the whole SPA. Route changes never recreate it. The
   track starts only after an explicit, successful play() call; a failed play
   leaves the toggle off instead of pretending it is on. */

let audio = null;
let button = null;
let enabled = false;
let onFailure = null;
let currentSrc = null;
let t = (key) => key;

function render() {
  if (!(button instanceof HTMLButtonElement)) return;
  button.setAttribute("aria-pressed", String(enabled));
  button.classList.toggle("is-on", enabled);
  button.setAttribute("aria-label", t(enabled ? "music.pause" : "music.play"));
}

export function initAudio({ translate, onError } = {}) {
  t = typeof translate === "function" ? translate : t;
  onFailure = typeof onError === "function" ? onError : null;
  button = document.querySelector("#music-toggle");
  if (!(button instanceof HTMLButtonElement)) return;
  button.addEventListener("click", () => {
    void toggle();
  });
  render();
}

export function applyAudioConfig(music) {
  if (!(button instanceof HTMLButtonElement)) return;
  const src = typeof music?.src === "string" && music.src.startsWith("/") ? music.src : null;
  const ready = Boolean(src) && music?.status === "ready";
  if (!ready) {
    button.setAttribute("aria-disabled", "true");
    return;
  }
  button.removeAttribute("aria-disabled");
  if (src !== currentSrc) {
    if (enabled) {
      audio?.pause();
      enabled = false;
    }
    currentSrc = src;
    audio = new Audio(src);
    audio.loop = true;
    audio.preload = "none";
    audio.volume = 0.55;
  }
  render();
}

async function toggle() {
  if (!(button instanceof HTMLButtonElement) || button.getAttribute("aria-disabled") === "true") {
    return;
  }
  if (enabled) {
    audio?.pause();
    enabled = false;
    render();
    return;
  }
  try {
    await audio.play();
    enabled = true;
    render();
  } catch {
    enabled = false;
    render();
    onFailure?.(t("music.error"));
  }
}

export function refreshAudioCopy(translate) {
  t = typeof translate === "function" ? translate : t;
  render();
}

export function musicEnabled() {
  return enabled;
}
