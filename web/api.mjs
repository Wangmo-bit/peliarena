/* Small same-origin JSON client. The anonymous device cookie is HttpOnly and
   is sent automatically by the browser; no credential is ever read in JS. */

export class ApiError extends Error {
  constructor(status, code, message = code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = "GET", body, signal } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
    signal
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* Preserve a useful status error even if a proxy returns HTML. */
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof data?.error === "string" ? data.error : "request_failed"
    );
  }
  return data;
}

export async function getMeta() {
  return request("/api/meta");
}

export async function getCurrentSession() {
  const data = await request("/api/session/current");
  return data?.session ?? null;
}

export async function createSession(versionId) {
  const data = await request("/api/session", {
    method: "POST",
    body: { versionId }
  });
  return data?.session ?? null;
}

export async function getSession(sessionId) {
  const data = await request(`/api/sessions/${encodeURIComponent(sessionId)}`);
  return data?.session ?? null;
}

export async function vote(sessionId, matchId, winnerSide) {
  return request(`/api/sessions/${encodeURIComponent(sessionId)}/vote`, {
    method: "POST",
    body: { matchId, winnerSide }
  });
}

export async function getLeaderboard(versionId) {
  const suffix = versionId ? `?version=${encodeURIComponent(versionId)}` : "";
  return request(`/api/leaderboard${suffix}`);
}

export async function getEntry(entryId) {
  return request(`/api/entries/${encodeURIComponent(entryId)}`);
}

export async function createShare(sessionId) {
  return request("/api/shares", {
    method: "POST",
    body: { sessionId }
  });
}

export async function getShare(token) {
  return request(`/api/shares/${encodeURIComponent(token)}`);
}
