/* P2 battle controller. The winning <img> is never replaced: only the losing
   side's anonymous artwork is replaced after the 1500ms reveal. That keeps the
   winner's DOM node, src and rectangle (and its running SVG animation) stable. */

import { getSession, vote as sendVote } from "./api.mjs";
import { durationFromToken } from "./ui.mjs";

export class BattleController {
  constructor({ t, onComplete, onError }) {
    this.t = t;
    this.onComplete = onComplete;
    this.onError = onError;
    this.view = document.querySelector("#view-battle");
    this.slots = [0, 1].map((side) => this.view?.querySelector(`[data-side="${side}"]`) ?? null);
    this.arts = this.slots.map((slot) => slot?.querySelector("[data-art]") ?? null);
    this.reveals = this.slots.map((slot) => slot?.querySelector("[data-reveal]") ?? null);
    this.images = [null, null];
    this.voteButtons = [0, 1].map(
      (side) => this.view?.querySelector(`[data-vote="${side}"]`) ?? null
    );
    this.progress = document.querySelector("#battle-progress");
    this.votes = document.querySelector("#battle-votes");
    this.total = document.querySelector("#battle-total");
    this.status = document.querySelector("#battle-status");
    this.session = null;
    this.matchId = null;
    this.locked = true;
    this.epoch = 0;
    this.timers = new Set();

    for (const button of this.voteButtons) {
      if (!(button instanceof HTMLButtonElement)) continue;
      button.addEventListener("click", () => {
        void this.castVote(Number(button.dataset.vote));
      });
    }
    this.setButtonsDisabled(true);
  }

  async load(sessionId) {
    const epoch = ++this.epoch;
    this.locked = true;
    this.setButtonsDisabled(true);
    this.setStatus(this.t("battle.preparing"));
    try {
      const session = await getSession(sessionId);
      if (epoch !== this.epoch) return;
      if (!session) throw new Error("session is missing");
      if (session.status === "complete") {
        this.updateProgress(session);
        this.onComplete(session);
        return;
      }
      this.renderSession(session, { initial: true });
    } catch (error) {
      if (epoch === this.epoch) this.onError?.(error, "load");
    }
  }

  renderSession(session, { initial = false } = {}) {
    if (!session?.pair) throw new Error("active session has no pair");
    this.session = session;
    this.updateProgress(session);
    for (const side of [0, 1]) {
      const slot = this.slots[side];
      if (slot) slot.classList.remove("is-defeated", "is-entering");
      const reveal = this.reveals[side];
      if (reveal) reveal.hidden = true;
    }
    this.setPair(session.pair, { initial });
    this.locked = false;
    this.setButtonsDisabled(false);
    this.setStatus("");
  }

  setPair(pair, { initial = false } = {}) {
    this.matchId = pair.matchId;
    for (const side of [0, 1]) {
      const token = side === 0 ? pair.left.token : pair.right.token;
      const current = this.images[side];
      if (!current || current.dataset.token !== token) {
        this.replaceImage(side, token);
      }
    }
    if (initial) this.updateProgress(this.session);
  }

  replaceImage(side, token) {
    const art = this.arts[side];
    if (!art) return;
    const image = document.createElement("img");
    image.className = "rider__img";
    image.alt = this.t("battle.anonymousArt");
    image.decoding = "async";
    image.draggable = false;
    image.dataset.token = token;
    image.src = `/api/art/${encodeURIComponent(token)}`;
    art.replaceChildren(image);
    this.images[side] = image;
  }

  async castVote(side) {
    if (side !== 0 && side !== 1) return;
    if (this.locked || !this.session?.pair) return;
    const epoch = this.epoch;
    const session = this.session;
    const matchId = session.pair.matchId;
    this.locked = true;
    this.setButtonsDisabled(true);
    this.setStatus(this.t("battle.confirming"));
    try {
      const result = await sendVote(session.id, matchId, side);
      if (epoch !== this.epoch) return;
      if (result.duplicate) {
        await this.recoverAfterDuplicate(session.id, epoch);
        return;
      }
      await this.playReveal(result, epoch);
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.locked = false;
      this.setButtonsDisabled(false);
      this.setStatus(this.t("battle.error"));
      this.onError?.(error, "vote");
    }
  }

  async recoverAfterDuplicate(sessionId, epoch) {
    try {
      const current = await getSession(sessionId);
      if (epoch !== this.epoch) return;
      if (!current) throw new Error("session is missing");
      if (current.status === "complete") {
        this.updateProgress(current);
        this.onComplete(current);
        return;
      }
      this.renderSession(current);
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.locked = false;
      this.setButtonsDisabled(false);
      this.setStatus(this.t("battle.error"));
      this.onError?.(error, "vote");
    }
  }

  async playReveal(result, epoch) {
    const nextSession = result.session;
    const loserSide = result.loser?.side === 0 ? 0 : 1;
    const reveal = this.reveals[loserSide];
    const slot = this.slots[loserSide];
    if (!reveal || !slot) {
      this.locked = false;
      this.setButtonsDisabled(false);
      return;
    }

    this.session = nextSession;
    this.updateProgress(nextSession);
    const name = reveal.querySelector("[data-reveal-name]");
    if (name) name.textContent = result.loser?.name ?? "";
    reveal.hidden = false;
    slot.classList.add("is-defeated");
    this.setStatus(this.t("battle.revealStatus"));

    await this.wait(durationFromToken("--motion-duration-defeat", 1500), epoch);
    if (epoch !== this.epoch) return;

    if (nextSession.status === "complete") {
      this.onComplete(nextSession);
      return;
    }

    const pair = nextSession.pair;
    if (!pair) {
      this.onError?.(new Error("next pair is missing"), "vote");
      return;
    }
    const loserToken = loserSide === 0 ? pair.left.token : pair.right.token;
    this.replaceImage(loserSide, loserToken);
    this.matchId = pair.matchId;
    reveal.hidden = true;
    slot.classList.remove("is-defeated");
    slot.classList.add("is-entering");
    this.setStatus(this.t("battle.entering"));

    await this.wait(durationFromToken("--motion-duration-entry", 400), epoch);
    if (epoch !== this.epoch) return;
    slot.classList.remove("is-entering");
    this.locked = false;
    this.setButtonsDisabled(false);
    this.setStatus("");
  }

  updateProgress(session) {
    if (!session?.progress) return;
    const { votes, total } = session.progress;
    if (this.progress instanceof HTMLProgressElement) {
      this.progress.max = total;
      this.progress.value = votes;
      this.progress.setAttribute("aria-valuetext", this.t("battle.progressA11y", { votes, total }));
    }
    if (this.votes) this.votes.textContent = String(votes);
    if (this.total) this.total.textContent = String(total);
  }

  setButtonsDisabled(disabled) {
    for (const button of this.voteButtons) {
      if (button instanceof HTMLButtonElement) button.disabled = disabled;
    }
  }

  setStatus(text) {
    if (this.status) this.status.textContent = text;
  }

  wait(milliseconds, epoch) {
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.timers.delete(timer);
        if (epoch === this.epoch) resolve();
      }, milliseconds);
      this.timers.add(timer);
    });
  }

  refreshCopy() {
    if (!this.session) return;
    this.updateProgress(this.session);
    for (const image of this.images) {
      if (image) image.alt = this.t("battle.anonymousArt");
    }
    if (this.locked && this.images.some((image) => image)) {
      const reveal = this.reveals.find((item) => item && !item.hidden);
      if (reveal?.querySelector("[data-reveal-name]")) {
        this.setStatus(this.t("battle.revealStatus"));
      }
    }
  }

  stop() {
    this.epoch += 1;
    this.locked = true;
    this.setButtonsDisabled(true);
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    this.session = null;
    this.matchId = null;
    this.images = [null, null];
    for (const art of this.arts) art?.replaceChildren();
    for (const side of [0, 1]) {
      this.slots[side]?.classList.remove("is-defeated", "is-entering");
      if (this.reveals[side]) this.reveals[side].hidden = true;
    }
    this.setStatus("");
    if (this.progress instanceof HTMLProgressElement) {
      this.progress.value = 0;
      this.progress.max = 1;
    }
  }
}
