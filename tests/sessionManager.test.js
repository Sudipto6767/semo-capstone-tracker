// Unit tests for SessionManager (src/sessionManager.js)
const { isSessionExpired, canManageRecords } = require("../src/sessionManager");
const { decideSave } = require("../src/records");

const MIN = 60 * 1000;

describe("SessionManager: 30-minute idle timeout (NFR-3)", () => {
  test.each([
    ["10:00 idle", 10 * MIN, false],
    ["29:59 idle (just below)", 30 * MIN - 1000, false],
    ["TC-09: 30:00 idle (at the limit)", 30 * MIN, true],
    ["30:01 idle (just above)", 30 * MIN + 1000, true],
  ])("%s (%i ms) -> expired = %s", (label, idleMs, expected) => {
    // Arrange
    const lastRequestMs = 0;
    // Act
    const result = isSessionExpired(lastRequestMs, lastRequestMs + idleMs);
    // Assert
    expect(result).toBe(expected);
  });

  test("TC-09: saving after exactly 30:00 idle sends the user to sign in and saves nothing", () => {
    // Arrange
    const project = { title: "Anything" }; // never checked, session comes first
    const expired = isSessionExpired(0, 30 * MIN);
    // Act
    const result = decideSave(project, [], expired, false);
    // Assert
    expect(result).toBe("signin");
  });
});

describe("SessionManager: who may manage records (REQ-12), one test per branch", () => {
  const now = 1_000_000_000;

  test("B1: no session at all is denied", () => {
    // Arrange
    const session = null;
    // Act
    const allowed = canManageRecords(session, now);
    // Assert
    expect(allowed).toBe(false);
  });

  test("B2 / TC-07: a signed-in student is denied", () => {
    // Arrange
    const session = { role: "student", lastRequestMs: now - 1 * MIN };
    // Act
    const allowed = canManageRecords(session, now);
    // Assert
    expect(allowed).toBe(false);
  });

  test("B3: a faculty session idle for 30 minutes is denied", () => {
    // Arrange
    const session = { role: "faculty", lastRequestMs: now - 30 * MIN };
    // Act
    const allowed = canManageRecords(session, now);
    // Assert
    expect(allowed).toBe(false);
  });

  test("B4: an active faculty session is allowed", () => {
    // Arrange
    const session = { role: "faculty", lastRequestMs: now - 5 * MIN };
    // Act
    const allowed = canManageRecords(session, now);
    // Assert
    expect(allowed).toBe(true);
  });
});