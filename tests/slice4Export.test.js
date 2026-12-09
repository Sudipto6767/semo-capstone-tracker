const fs = require("fs");
const path = require("path");
const request = require("supertest");
const { createApp } = require("../src/app");
const ProjectRepository = require("../src/projectRepository");
const { SessionManager, TIMEOUT_MS } = require("../src/sessionManager");

const tempDatabase = path.join(__dirname, "slice4-export-test.db");

function project(overrides = {}) {
  return {
    title: "Campus Project",
    semester: `Spring ${new Date().getFullYear()}`,
    teamMembers: ["Fictional Student"],
    facultyAdvisor: "Dr. Smith",
    abstract: "A fictional capstone project.",
    technologies: ["JavaScript"],
    repoLink: "",
    confidential: false,
    archived: false,
    addedOn: "2026-01-01",
    addedBy: "Faculty Coordinator",
    ...overrides,
  };
}

describe("Slice 4 CSV export integration", () => {
  let repository;
  let sessions;
  let app;

  beforeEach(() => {
    fs.rmSync(tempDatabase, { force: true });
    repository = new ProjectRepository(tempDatabase);
    sessions = new SessionManager();
    app = createApp(repository, sessions);
  });

  afterEach(() => {
    repository.close();
    fs.rmSync(tempDatabase, { force: true });
  });

  function facultyCookie() {
    const sessionId = sessions.createSession({
      role: "faculty",
      name: "Faculty Coordinator",
    });
    return `semo_session=${sessionId}`;
  }

  test("AC-EX1: faculty download includes inclusive-range projects and required columns", async () => {
    // Arrange
    const year = new Date().getFullYear();
    const startSemester = `Summer ${year - 1}`;
    const endSemester = `Spring ${year}`;
    repository.createProject(
      project({
        id: "a-confidential",
        title: "Sensitive, Robotics",
        semester: startSemester,
        teamMembers: ["Fictional Student One", "Fictional Student Two"],
        confidential: true,
      })
    );
    repository.createProject(
      project({
        id: "b-archived",
        title: "Archived Campus",
        semester: endSemester,
        archived: true,
      })
    );
    repository.createProject(
      project({
        id: "outside-before",
        semester: `Spring ${year - 1}`,
      })
    );
    repository.createProject(
      project({
        id: "outside-after",
        semester: `Summer ${year}`,
      })
    );

    // Act
    const response = await request(app)
      .get("/api/export.csv")
      .set("Cookie", facultyCookie())
      .query({ startSemester, endSemester });

    // Assert
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/csv/);
    expect(response.headers["content-disposition"]).toContain(
      "attachment; filename=capstone-projects.csv"
    );
    expect(response.text).toBe(
      [
        "Title,Semester,Faculty advisor,Number of team members",
        `"Sensitive, Robotics",${startSemester},Dr. Smith,2`,
        `Archived Campus,${endSemester},Dr. Smith,1`,
      ].join("\r\n")
    );
  });

  test("AC-EX4: CSV quotes commas, quotation marks, and embedded line breaks", async () => {
    // Arrange
    const year = new Date().getFullYear();
    repository.createProject(
      project({
        id: "escaped-fields",
        title: 'Build "A", B\nRobotics',
        semester: `Spring ${year}`,
        facultyAdvisor: 'Dr. "Ada", Smith',
        teamMembers: ["One", "Two", "Three"],
      })
    );

    // Act
    const response = await request(app)
      .get("/api/export.csv")
      .set("Cookie", facultyCookie())
      .query({
        startSemester: `Spring ${year}`,
        endSemester: `Spring ${year}`,
      });

    // Assert
    expect(response.status).toBe(200);
    expect(response.text).toContain(
      `"Build ""A"", B\nRobotics",Spring ${year},"Dr. ""Ada"", Smith",3`
    );
  });

  test("AC-EX2: missing, invalid, and reversed semester ranges are rejected", async () => {
    // Arrange
    const year = new Date().getFullYear();
    const cookie = facultyCookie();
    const invalidRanges = [
      { endSemester: `Fall ${year}` },
      {
        startSemester: "Winter 2025",
        endSemester: `Fall ${year}`,
      },
      {
        startSemester: `Fall ${year}`,
        endSemester: `Spring ${year}`,
      },
    ];

    // Act
    const responses = await Promise.all(
      invalidRanges.map((range) =>
        request(app)
          .get("/api/export.csv")
          .set("Cookie", cookie)
          .query(range)
      )
    );

    // Assert
    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body.error).toBe(
        "Select a valid starting and ending semester range."
      );
      expect(response.headers["content-disposition"]).toBeUndefined();
    }
  });

  test("AC-EX3: export denies unsigned, non-faculty, and expired sessions", async () => {
    // Arrange
    const year = new Date().getFullYear();
    const validRange = {
      startSemester: `Spring ${year}`,
      endSemester: `Fall ${year}`,
    };
    const studentSessionId = sessions.createSession({
      role: "student",
      name: "Fictional Student",
    });
    const expiredSessionId = sessions.createSession({
      role: "faculty",
      name: "Expired Coordinator",
    });
    sessions.getSession(expiredSessionId).lastRequestMs =
      Date.now() - TIMEOUT_MS;

    // Act
    const unsignedResponse = await request(app)
      .get("/api/export.csv")
      .query(validRange);
    const studentResponse = await request(app)
      .get("/api/export.csv")
      .set("Cookie", `semo_session=${studentSessionId}`)
      .query(validRange);
    const expiredResponse = await request(app)
      .get("/api/export.csv")
      .set("Cookie", `semo_session=${expiredSessionId}`)
      .query(validRange);

    // Assert
    expect(unsignedResponse.status).toBe(401);
    expect(studentResponse.status).toBe(401);
    expect(expiredResponse.status).toBe(401);
    expect(sessions.getSession(expiredSessionId)).toBeNull();
    for (const response of [
      unsignedResponse,
      studentResponse,
      expiredResponse,
    ]) {
      expect(response.headers["content-disposition"]).toBeUndefined();
    }
  });
});
