// SessionManager (design milestone class, Session Manager component)
// Covers NFR-3 (30-minute idle timeout) and REQ-12 (only signed-in faculty
// may add, edit, archive, or export records).
// Pure functions: the current time is passed in, so tests don't depend on the clock.

const TIMEOUT_MS = 30 * 60 * 1000; // 1,800,000 ms = 30 minutes
const crypto = require("crypto");

// R4: expired when 30 minutes or more have passed since the last request.
// Exactly 30:00 counts as expired.
function isSessionExpired(lastRequestMs, nowMs) {
  return nowMs - lastRequestMs >= TIMEOUT_MS;
}

// REQ-12: may this session add, edit, archive, or export project records?
function canManageRecords(session, nowMs) {
  if (!session) {
    return false; // B1: not signed in at all
  }
  if (session.role !== "faculty") {
    return false; // B2: signed in, but not with the faculty role
  }
  if (isSessionExpired(session.lastRequestMs, nowMs)) {
    return false; // B3: faculty, but idle for 30 minutes or more
  }
  return true; // B4: active faculty session
}

class SessionManager {
  constructor() {
    this.sessions = new Map();
  }

  createSession({ role, name }) {
    const sessionId = crypto.randomUUID();
    this.sessions.set(sessionId, {
      role,
      name,
      lastRequestMs: Date.now(),
    });
    return sessionId;
  }

  getSession(sessionId) {
    if (!sessionId) return null;
    return this.sessions.get(sessionId) || null;
  }

  refreshSession(sessionId, nowMs = Date.now()) {
    const session = this.getSession(sessionId);
    if (!session) return null;

    if (isSessionExpired(session.lastRequestMs, nowMs)) {
      this.sessions.delete(sessionId);
      return null;
    }

    session.lastRequestMs = nowMs;
    return session;
  }

  destroySession(sessionId) {
    if (sessionId) this.sessions.delete(sessionId);
  }
}

module.exports = {
  TIMEOUT_MS,
  isSessionExpired,
  canManageRecords,
  SessionManager,
};