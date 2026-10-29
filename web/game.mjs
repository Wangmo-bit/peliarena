/* P2 battle controller. The winning <img> is never replaced: only the losing
   side's anonymous artwork is replaced after the 1500ms reveal. That keeps the
   winner's DOM node, src and rectangle (and its running SVG animation) stable.
   Votes stay locked until both artwork images have loaded/decoded. */

import { getSession, vote as sendVote } from "./api.mjs";
import { artworkUrl, durationFromToken } from "./ui.mjs";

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
    this.retryButton = document.querySelector("#battle-art-retry");
    this.session = null;
    this.matchId = null;
    this.locked = true;
    this.epoch = 0;
    this.timers = new Set();
    this.retryMode = null;
    this.pendingEntrySide = null;
    this.pendingPreload = null;

    for (const button of this.voteButtons) {
      if (!(button instanceof HTMLButtonElement)) continue;
      button.addEventListener("click", () => {
        void this.castVote(Number(button.dataset.vote));
      });
    }
    if (this.retryButton instanceof HTMLButtonElement) {
      this.retryButton.addEventListener("click", () => {
        void this.retry();
      });
    }
    this.setButtonsDisabled(true);
  }

  async load(sessionId) {
    const epoch = ++this.epoch;
    this.cancelPreload();
    this.locked = true;
    this.pendingEntrySide = null;
    this.hideRetry();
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
      await this.renderSession(session, { epoch });
    } catch (error) {
      if (epoch === this.epoch) this.onError?.(error, "load");
    }
  }

  async renderSession(session, { epoch = this.epoch } = {}) {
    if (!session?.pair) throw new Error("active session has no pair");
    if (epoch !== this.epoch) return false;
    this.cancelPreload();
    this.hideRetry();
    this.session = session;
    this.updateProgress(session);
    for (const side of [0, 1]) {
      const slot = this.slots[side];
      if (slot) slot.classList.remove("is-defeated", "is-entering");
      const reveal = this.reveals[side];
      if (reveal) reveal.hidden = true;
    }
    this.pendingEntrySide = null;
    this.setPair(session.pair);
    const ready = await this.ensurePairReady(session.pair, epoch);
    if (!ready || epoch !== this.epoch) return false;
    this.locked = false;
    this.setButtonsDisabled(false);
    this.setStatus("");
    return true;
  }

  setPair(pair) {
    this.matchId = pair.matchId;
    for (const side of [0, 1]) {
      const token = side === 0 ? pair.left.token : pair.right.token;
      const current = this.images[side];
      if (!current || current.dataset.token !== token) {
        this.replaceImage(side, token);
      }
    }
  }

  replaceImage(side, token) {
    const art = this.arts[side];
    if (!art) return null;
    const image = document.createElement("img");
    image.className = "rider__img";
    image.alt = this.t("battle.anonymousArt");
    image.decoding = "async";
    image.draggable = false;
    image.dataset.token = token;
    image.dataset.ready = "false";
    image.src = artworkUrl(`/api/art/${encodeURIComponent(token)}`);
    art.replaceChildren(image);
    this.images[side] = image;
    return image;
  }

  async waitForImage(image, epoch) {
    if (!image) throw new Error("art image is missing");
    if (image.dataset.ready === "true" && image.complete && image.naturalWidth > 0) return;
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error = null) => {
        if (settled) return;
        settled = true;
        image.removeEventListener("load", onLoad);
        image.removeEventListener("error", onError);
        if (error) reject(error);
        else resolve();
      };
      const success = () => {
        if (epoch !== this.epoch) {
          finish(new Error("stale artwork wait"));
          return;
        }
        if (image.complete && image.naturalWidth > 0) finish();
        else finish(new Error("artwork has no pixels"));
      };
      const fail = () => finish(new Error("artwork failed to load"));
      const onLoad = () => success();
      const onError = () => fail();
      image.addEventListener("load", onLoad);
      image.addEventListener("error", onError);
      if (image.complete) queueMicrotask(success);
    });
    if (typeof image.decode === "function") {
      try {
        await image.decode();
      } catch (error) {
        image.dataset.ready = "false";
        throw error;
      }
    }
    image.dataset.ready = "true";
  }

  async ensurePairReady(pair, epoch) {
    this.locked = true;
    this.setButtonsDisabled(true);
    const jobs = [0, 1].map(async (side) => {
      const token = side === 0 ? pair.left.token : pair.right.token;
      let image = this.images[side];
      if (!image || image.dataset.token !== token) image = this.replaceImage(side, token);
      try {
        await this.waitForImage(image, epoch);
        return true;
      } catch {
        return false;
      }
    });
    const results = await Promise.all(jobs);
    if (epoch !== this.epoch) return false;
    if (results.some((ready) => !ready)) {
      this.showRetry("art");
      this.setStatus(this.t("battle.artFailed"));
      return false;
    }
    this.hideRetry();
    return true;
  }

  async castVote(side) {
    if (side !== 0 && side !== 1) return;
    if (this.locked || !this.session?.pair) return;
    const epoch = this.epoch;
    const session = this.session;
    const matchId = session.pair.matchId;
    this.locked = true;
    this.setButtonsDisabled(true);
    this.hideRetry();
    this.setStatus(this.t("battle.confirming"));
    try {
      const result = await sendVote(session.id, matchId, side);
      if (epoch !== this.epoch) return;
      if (result.duplicate) {
        await this.syncAuthoritative(session.id, epoch);
        return;
      }
      await this.playReveal(result, epoch);
    } catch (error) {
      if (epoch !== this.epoch) return;
      const synced = await this.syncAuthoritative(session.id, epoch);
      if (!synced) this.onError?.(error, "vote");
    }
  }

  /**
   * Any 409/network failure asks the server for the authoritative session.
   * We never copy the rejected winnerSide onto the new pair; the current pair
   * and progress are rendered from the server response instead.
   */
  async syncAuthoritative(sessionId, epoch) {
    try {
      const current = await getSession(sessionId);
      if (epoch !== this.epoch) return true;
      if (!current) throw new Error("session is missing");
      if (current.status === "complete") {
        this.updateProgress(current);
        this.onComplete(current);
        return true;
      }
      await this.renderSession(current, { epoch });
      return true;
    } catch {
      if (epoch !== this.epoch) return true;
      this.locked = true;
      this.setButtonsDisabled(true);
      this.showRetry("sync");
      this.setStatus(this.t("battle.syncFailed"));
      return false;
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

    /* The next challenger token is already known. Warm its real anonymous
       image in parallel with the 1100ms loser reveal, but do not insert it
       into the losing slot until the reveal ends. The winning image is never
       touched: same node, src, rectangle and running SVG animation. */
    const nextPair = nextSession.status === "complete" ? null : nextSession.pair;
    const loserToken = nextPair
      ? loserSide === 0
        ? nextPair.left.token
        : nextPair.right.token
      : null;
    const preload =
      nextPair && loserToken ? this.startPreload(loserSide, loserToken, epoch) : null;

    await this.wait(durationFromToken("--motion-duration-defeat", 1100), epoch);
    if (epoch !== this.epoch) return;

    if (nextSession.status === "complete") {
      this.pendingPreload = null;
      this.onComplete(nextSession);
      return;
    }
    if (!nextPair || !loserToken) {
      this.onError?.(new Error("next pair is missing"), "vote");
      return;
    }

    this.matchId = nextPair.matchId;
    this.pendingEntrySide = loserSide;

    let ready = false;
    if (preload) {
      if (!preload.done) {
        /* A slow image keeps the vote buttons locked and exposes a clear retry
           instead of silently waiting or allowing a blank-image vote. */
        this.showRetry("art");
        this.setStatus(this.t("battle.artLoading"));
      }
      const image = await preload.promise;
      if (epoch !== this.epoch || preload.cancelled) return;
      if (image) ready = this.installPreloaded(loserSide, preload);
    }

    if (!ready) {
      this.replaceImage(loserSide, loserToken);
      this.showRetry("art");
      this.setStatus(this.t("battle.artLoading"));
      try {
        await this.waitForImage(this.images[loserSide], epoch);
        ready = true;
      } catch {
        ready = false;
      }
    }
    if (epoch !== this.epoch || preload?.cancelled) return;
    if (!ready) {
      this.showRetry("art");
      this.setStatus(this.t("battle.artFailed"));
      return;
    }

    this.hideRetry();
    reveal.hidden = true;
    slot.classList.remove("is-defeated");
    slot.classList.add("is-entering");
    this.setStatus(this.t("battle.entering"));
    await this.wait(durationFromToken("--motion-duration-entry", 400), epoch);
    if (epoch !== this.epoch) return;
    slot.classList.remove("is-entering");
    this.pendingEntrySide = null;
    this.pendingPreload = null;
    this.locked = false;
    this.setButtonsDisabled(false);
    this.setStatus("");
  }

  startPreload(side, token, epoch) {
    const record = {
      side,
      token,
      cancelled: false,
      done: false,
      image: null,
      promise: null
    };
    const image = document.createElement("img");
    image.className = "rider__img";
    image.alt = this.t("battle.anonymousArt");
    image.decoding = "async";
    image.draggable = false;
    image.dataset.token = token;
    image.dataset.ready = "false";
    image.src = artworkUrl(`/api/art/${encodeURIComponent(token)}`);
    record.image = image;
    record.promise = this.waitForImage(image, epoch)
      .then(() => image)
      .catch(() => null)
      .finally(() => {
        record.done = true;
      });
    this.pendingPreload = record;
    return record;
  }

  installPreloaded(side, record) {
    const art = this.arts[side];
    if (!art || !record?.image) return false;
    record.image.className = "rider__img";
    record.image.alt = this.t("battle.anonymousArt");
    record.image.dataset.token = record.token;
    record.image.dataset.ready = "true";
    art.replaceChildren(record.image);
    this.images[side] = record.image;
    return true;
  }

  cancelPreload() {
    if (this.pendingPreload) {
      this.pendingPreload.cancelled = true;
      this.pendingPreload = null;
    }
  }

  async retry() {
    if (this.retryMode === "sync") {
      const epoch = this.epoch;
      this.hideRetry();
      this.locked = true;
      this.setButtonsDisabled(true);
      this.setStatus(this.t("battle.preparing"));
      if (this.session) await this.syncAuthoritative(this.session.id, epoch);
      return;
    }
    await this.retryArtwork();
  }

  async retryArtwork() {
    if (!this.session?.pair) return;
    this.cancelPreload();
    const epoch = this.epoch;
    this.hideRetry();
    this.locked = true;
    this.setButtonsDisabled(true);
    this.setStatus(this.t("battle.preparing"));
    const pair = this.session.pair;
    for (const side of [0, 1]) {
      const token = side === 0 ? pair.left.token : pair.right.token;
      const image = this.images[side];
      if (
        !image ||
        image.dataset.ready !== "true" ||
        !image.complete ||
        image.naturalWidth === 0
      ) {
        this.replaceImage(side, token);
      }
    }
    const ready = await this.ensurePairReady(pair, epoch);
    if (!ready || epoch !== this.epoch) return;

    const pending = this.pendingEntrySide;
    for (const side of [0, 1]) {
      this.slots[side]?.classList.remove("is-defeated", "is-entering");
      if (this.reveals[side]) this.reveals[side].hidden = true;
    }
    this.pendingEntrySide = null;
    if (pending !== null) {
      this.slots[pending]?.classList.add("is-entering");
      this.setStatus(this.t("battle.entering"));
      await this.wait(durationFromToken("--motion-duration-entry", 400), epoch);
      if (epoch !== this.epoch) return;
      this.slots[pending]?.classList.remove("is-entering");
    }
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

  showRetry(mode) {
    this.retryMode = mode;
    if (this.retryButton instanceof HTMLButtonElement) this.retryButton.hidden = false;
  }

  hideRetry() {
    this.retryMode = null;
    if (this.retryButton instanceof HTMLButtonElement) this.retryButton.hidden = true;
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
    if (this.retryMode) {
      this.setStatus(
        this.t(this.retryMode === "sync" ? "battle.syncFailed" : "battle.artFailed")
      );
      return;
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
    this.cancelPreload();
    this.locked = true;
    this.pendingEntrySide = null;
    this.hideRetry();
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
