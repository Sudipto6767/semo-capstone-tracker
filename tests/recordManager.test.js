const fs = require("fs");
const path = require("path");
const RecordManager = require("../src/recordManager");
const ProjectRepository = require("../src/projectRepository");
const { SessionManager } = require("../src/sessionManager");

const tempDatabase = path.join(__dirname, "slice1-test.db");

function completeForm(overrides = {}) {
  return {
    title: "Campus Parking Finder",
    semester: "Spring 2026",
    teamMembers: "Ana Lopez\nBen Carter",
    facultyAdvisor: "Dr. Smith",
    abstract: "A fictional parking map for campus.",
    technologies: "React, Node.js",
    repoLink: "",
    confidential: false,
    ...overrides,
  };
}

describe("Slice 1: Add a Capstone Project", () => {
  let repository;
  let sessions;
  let manager;
  let sessionId;

  beforeEach(() => {
    fs.rmSync(tempDatabase, { force: true });
    repository = new ProjectRepository(tempDatabase);
    sessions = new SessionManager();
    manager = new RecordManager(repository, sessions);
    sessionId = sessions.createSession({
      role: "faculty",
      name: "Faculty Coordinator",
    });
  });

  afterEach(() => {
    repository.close();
    fs.rmSync(tempDatabase, { force: true });
  });

  test("AC-P1: faculty saves a complete project and it persists", () => {
    // Arrange
    const now = Date.now();

    // Act
    const result = manager.saveProject(
      sessionId,
      completeForm(),
      false,
      now
    );
    const reloaded = new ProjectRepository(tempDatabase);
    const stored = reloaded.getProjectById(result.project.id);

    // Assert
    expect(result.status).toBe("saved");
    expect(stored.title).toBe("Campus Parking Finder");
    expect(stored.teamMembers).toEqual(["Ana Lopez", "Ben Carter"]);
    reloaded.close();
  });

  test("AC-P2: missing required fields save nothing and name missing fields", () => {
    // Arrange
    const before = repository.listProjects();

    // Act
    const result = manager.saveProject(
      sessionId,
      completeForm({ title: "   ", facultyAdvisor: "" }),
      false,
      Date.now()
    );

    // Assert
    expect(result.status).toBe("missing");
    expect(result.missingFields).toEqual(["title", "facultyAdvisor"]);
    expect(repository.listProjects()).toEqual(before);
  });

  test("AC-P3: normalized duplicate warns without saving, including archived records", () => {
    // Arrange
    repository.createProject({
      ...completeForm({
        title: "Bookstore Inventory App",
        semester: "Fall 2025",
      }),
      teamMembers: ["Fictional Student"],
      technologies: ["JavaScript"],
      archived: true,
      addedOn: "2026-10-24",
      addedBy: "Faculty Coordinator",
    });

    // Act
    const result = manager.saveProject(
      sessionId,
      completeForm({
        title: " bookstore  inventory app ",
        semester: "Fall 2025",
      }),
      false,
      Date.now()
    );

    // Assert
    expect(result.status).toBe("duplicate");
    expect(repository.listProjects()).toHaveLength(1);
  });

  test("AC-P4: expired faculty session is denied before validation", () => {
    // Arrange
    const session = sessions.getSession(sessionId);
    session.lastRequestMs = 0;
    const now = 30 * 60 * 1000;

    // Act
    const result = manager.saveProject(sessionId, {}, false, now);

    // Assert
    expect(result.status).toBe("signin");
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("AC-P5: Save anyway bypasses only duplicate validation", () => {
    // Arrange
    repository.createProject({
      ...completeForm({
        title: "Bookstore Inventory App",
        semester: "Fall 2025",
      }),
      teamMembers: ["Fictional Student"],
      technologies: ["JavaScript"],
      addedOn: "2026-10-24",
      addedBy: "Faculty Coordinator",
    });

    // Act
    const duplicate = manager.saveProject(
      sessionId,
      completeForm({
        title: "Bookstore  Inventory App",
        semester: "Fall 2025",
      }),
      false,
      Date.now()
    );
    const saved = manager.saveProject(
      sessionId,
      completeForm({
        title: "Bookstore  Inventory App",
        semester: "Fall 2025",
      }),
      true,
      Date.now()
    );

    // Assert
    expect(duplicate.status).toBe("duplicate");
    expect(saved.status).toBe("saved");
    expect(
      repository.listProjectsBySemester("Fall 2025")
    ).toHaveLength(2);
  });

  test("invalid semester is rejected and saves nothing", () => {
    // Arrange
    // Act
    const result = manager.saveProject(
      sessionId,
      completeForm({ semester: "Fall 2014" }),
      false,
      Date.now()
    );

    // Assert
    expect(result.status).toBe("invalid-semester");
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("confidential project details are hidden from a non-faculty session", () => {
    // Arrange
    const saved = repository.createProject({
      ...completeForm(),
      confidential: true,
      teamMembers: ["Fictional Student"],
      technologies: ["JavaScript"],
      addedOn: "2026-10-24",
      addedBy: "Faculty Coordinator",
    });

    // Act
    const hidden = manager.getProject(null, saved.id, Date.now());

    // Assert
    expect(hidden).toBeNull();
  });
});
