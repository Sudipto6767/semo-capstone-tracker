const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const request = require("supertest");
const { createApp } = require("../src/app");
const ProjectRepository = require("../src/projectRepository");
const { SessionManager, TIMEOUT_MS } = require("../src/sessionManager");

const tempDatabase = path.join(__dirname, "slice3-api-test.db");
const legacyDatabasePath = path.join(__dirname, "slice3-legacy-test.db");

function project(overrides = {}) {
  return {
    id: "slice3-project",
    title: "Campus Robotics Guide",
    semester: `Fall ${new Date().getFullYear()}`,
    teamMembers: ["Fictional Student"],
    facultyAdvisor: "Dr. Smith",
    abstract: "A fictional guide to robotics projects.",
    technologies: ["Robotics", "JavaScript"],
    repoLink: "",
    confidential: false,
    archived: false,
    addedOn: "2025-01-02",
    addedBy: "Original Coordinator",
    ...overrides,
  };
}

describe("Slice 3 edit and archive API integration", () => {
  let repository;
  let sessions;
  let app;

  beforeEach(() => {
    fs.rmSync(tempDatabase, { force: true });
    fs.rmSync(legacyDatabasePath, { force: true });
    repository = new ProjectRepository(tempDatabase);
    sessions = new SessionManager();
    app = createApp(repository, sessions);
  });

  afterEach(() => {
    repository.close();
    fs.rmSync(tempDatabase, { force: true });
    fs.rmSync(legacyDatabasePath, { force: true });
  });

  function facultyCookie() {
    const sessionId = sessions.createSession({
      role: "faculty",
      name: "Editing Coordinator",
    });
    return `semo_session=${sessionId}`;
  }

  function archiveOrEditCookie(role = "faculty") {
    const sessionId = sessions.createSession({
      role,
      name: "Editing Coordinator",
    });
    return `semo_session=${sessionId}`;
  }

  test("AC-ED1: faculty edits all project fields and records modification metadata", async () => {
    // Arrange
    const original = repository.createProject(project());
    const payload = {
      title: "Updated Robotics Platform",
      semester: `Spring ${new Date().getFullYear()}`,
      teamMembers: "Fictional Student One\nFictional Student Two",
      facultyAdvisor: "Dr. Jones",
      abstract: "Updated fictional project abstract.",
      technologies: "Node.js, SQLite",
      repoLink: "https://example.test/robotics",
      confidential: true,
      addedOn: "2099-12-31",
      addedBy: "Unauthorized Metadata",
      archived: true,
    };

    // Act
    const response = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie())
      .send(payload);

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Project updated");
    expect(response.body.project).toEqual(
      expect.objectContaining({
        ...project(),
        ...payload,
        teamMembers: ["Fictional Student One", "Fictional Student Two"],
        technologies: ["Node.js", "SQLite"],
        addedOn: original.addedOn,
        addedBy: original.addedBy,
        archived: false,
        modifiedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        modifiedBy: "Editing Coordinator",
      })
    );
    expect(response.body.project.addedOn).toBe(original.addedOn);
    expect(response.body.project.addedBy).toBe(original.addedBy);
    expect(response.body.project.archived).toBe(false);
    expect(repository.getProjectById(original.id)).toEqual(response.body.project);
  });

  test("AC-ED2: missing fields and invalid semesters leave the record unchanged", async () => {
    // Arrange
    const original = repository.createProject(project());
    const validPayload = {
      ...original,
      teamMembers: original.teamMembers.join("\n"),
      technologies: original.technologies.join(", "),
    };

    // Act
    const missingResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie())
      .send({ ...validPayload, title: "   " });
    const invalidSemesterResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie())
      .send({ ...validPayload, semester: "Fall 2014" });

    // Assert
    expect(missingResponse.status).toBe(400);
    expect(missingResponse.body.error).toContain("Missing: Title");
    expect(invalidSemesterResponse.status).toBe(400);
    expect(invalidSemesterResponse.body.error).toBe("Invalid semester.");
    expect(repository.getProjectById(original.id)).toEqual(original);
  });

  test("AC-ED3: duplicate edits warn, exclude self, and allow explicit Save anyway", async () => {
    // Arrange
    const original = repository.createProject(project());
    const duplicate = repository.createProject(
      project({
        id: "archived-duplicate",
        title: "Archived Campus Robotics",
        archived: true,
      })
    );
    const edit = {
      ...original,
      teamMembers: original.teamMembers.join("\n"),
      technologies: original.technologies.join(", "),
    };

    // Act
    const selfEdit = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie())
      .send(edit);
    const duplicateResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie())
      .send({ ...edit, title: duplicate.title });
    const saveAnywayResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie())
      .send({ ...edit, title: duplicate.title, saveAnyway: true });

    // Assert
    expect(selfEdit.status).toBe(200);
    expect(duplicateResponse.status).toBe(409);
    expect(duplicateResponse.body.error).toBe(
      `A project with this title already exists for ${duplicate.semester}.`
    );
    expect(saveAnywayResponse.status).toBe(200);
    expect(saveAnywayResponse.body.project.title).toBe(duplicate.title);
  });

  test("AC-ED4: unauthorized and expired sessions cannot edit a project", async () => {
    // Arrange
    const original = repository.createProject(project());
    const nonFacultyCookie = archiveOrEditCookie("student");
    const expiredSessionId = sessions.createSession({
      role: "faculty",
      name: "Expired Coordinator",
    });
    sessions.getSession(expiredSessionId).lastRequestMs =
      Date.now() - TIMEOUT_MS;
    const payload = { title: "Unauthorized edit" };

    // Act
    const unsignedResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .send(payload);
    const nonFacultyResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", nonFacultyCookie)
      .send(payload);
    const expiredResponse = await request(app)
      .put(`/api/projects/${original.id}`)
      .set("Cookie", `semo_session=${expiredSessionId}`)
      .send(payload);

    // Assert
    expect(unsignedResponse.status).toBe(401);
    expect(nonFacultyResponse.status).toBe(401);
    expect(expiredResponse.status).toBe(401);
    expect(repository.getProjectById(original.id)).toEqual(original);
  });

  test("AC-AR1 / AC-AR3: archive persists, records metadata, and remains faculty-visible", async () => {
    // Arrange
    const original = repository.createProject(project());

    // Act
    const response = await request(app)
      .post(`/api/projects/${original.id}/archive`)
      .set("Cookie", facultyCookie());
    const facultySearch = await request(app)
      .get("/api/projects")
      .set("Cookie", facultyCookie());
    const facultyDetails = await request(app)
      .get(`/api/projects/${original.id}`)
      .set("Cookie", facultyCookie());

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Project archived");
    expect(repository.getProjectById(original.id)).toEqual(
      expect.objectContaining({
        archived: true,
        modifiedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        modifiedBy: "Editing Coordinator",
      })
    );
    expect(facultySearch.body.projects.map(({ id }) => id)).toContain(
      original.id
    );
    expect(facultyDetails.status).toBe(200);
    expect(facultyDetails.body.archived).toBe(true);
  });

  test("AC-AR2: unauthorized and expired sessions cannot archive a project", async () => {
    // Arrange
    const original = repository.createProject(project());
    const nonFacultyCookie = archiveOrEditCookie("student");
    const expiredSessionId = sessions.createSession({
      role: "faculty",
      name: "Expired Coordinator",
    });
    sessions.getSession(expiredSessionId).lastRequestMs =
      Date.now() - TIMEOUT_MS;

    // Act
    const unsignedResponse = await request(app).post(
      `/api/projects/${original.id}/archive`
    );
    const nonFacultyResponse = await request(app)
      .post(`/api/projects/${original.id}/archive`)
      .set("Cookie", nonFacultyCookie);
    const expiredResponse = await request(app)
      .post(`/api/projects/${original.id}/archive`)
      .set("Cookie", `semo_session=${expiredSessionId}`);

    // Assert
    expect(unsignedResponse.status).toBe(401);
    expect(nonFacultyResponse.status).toBe(401);
    expect(expiredResponse.status).toBe(401);
    expect(repository.getProjectById(original.id)).toEqual(original);
  });

  test("AC-AR3: archived projects are hidden from non-faculty search and details", async () => {
    // Arrange
    const original = repository.createProject(project());
    repository.archiveProject(original.id, {
      modifiedOn: "2026-01-01",
      modifiedBy: "Editing Coordinator",
    });

    // Act
    const searchResponse = await request(app)
      .get("/api/projects")
      .query({ keyword: "robotics" });
    const detailsResponse = await request(app).get(
      `/api/projects/${original.id}`
    );

    // Assert
    expect(searchResponse.status).toBe(200);
    expect(searchResponse.body.projects).toEqual([]);
    expect(detailsResponse.status).toBe(404);
    expect(detailsResponse.body.error).toBe("Project not available.");
  });

  test("REQ-6 / REQ-11 / REQ-12: sign-out revokes the session and hides restricted projects", async () => {
    // Arrange
    const visibleProject = repository.createProject(
      project({ id: "visible-after-signout" })
    );
    const confidentialProject = repository.createProject(
      project({
        id: "confidential-after-signout",
        confidential: true,
      })
    );
    const archivedProject = repository.createProject(
      project({
        id: "archived-after-signout",
        archived: true,
      })
    );
    const sessionId = sessions.createSession({
      role: "faculty",
      name: "Editing Coordinator",
    });
    const cookie = `semo_session=${sessionId}`;

    // Act
    const facultySearch = await request(app)
      .get("/api/projects")
      .set("Cookie", cookie);
    const signoutResponse = await request(app)
      .post("/api/signout")
      .set("Cookie", cookie);
    const sessionResponse = await request(app)
      .get("/api/session")
      .set("Cookie", cookie);
    const publicSearch = await request(app)
      .get("/api/projects")
      .set("Cookie", cookie);
    const confidentialDetails = await request(app)
      .get(`/api/projects/${confidentialProject.id}`)
      .set("Cookie", cookie);
    const archivedDetails = await request(app)
      .get(`/api/projects/${archivedProject.id}`)
      .set("Cookie", cookie);

    // Assert
    expect(facultySearch.body.projects.map(({ id }) => id)).toEqual([
      "archived-after-signout",
      "confidential-after-signout",
      "visible-after-signout",
    ]);
    expect(signoutResponse.status).toBe(200);
    expect(signoutResponse.body.signedOut).toBe(true);
    expect(sessions.getSession(sessionId)).toBeNull();
    const clearedCookie = [].concat(
      signoutResponse.headers["set-cookie"] || []
    );
    expect(
      clearedCookie.some(
        (value) => value.includes("semo_session=;") && value.includes("Max-Age=0")
      )
    ).toBe(true);
    expect(sessionResponse.body).toEqual({
      authenticated: false,
      role: null,
    });
    expect(publicSearch.headers["cache-control"]).toBe("no-store");
    expect(publicSearch.body.projects.map(({ id }) => id)).toEqual([
      visibleProject.id,
    ]);
    expect(confidentialDetails.status).toBe(404);
    expect(archivedDetails.status).toBe(404);
  });

  test("REQ-12: signed-out project actions remain hidden despite flex styling", async () => {
    // Arrange
    const page = await request(app).get("/project.html");
    const stylesheet = await request(app).get("/styles.css");

    // Act
    const actionsAreInitiallyHidden = page.text.includes(
      'id="faculty-actions" class="project-actions" hidden'
    );
    const hiddenOverridesDisplayFlex = stylesheet.text.includes(
      "#faculty-actions[hidden]"
    );

    // Assert
    expect(page.status).toBe(200);
    expect(stylesheet.status).toBe(200);
    expect(actionsAreInitiallyHidden).toBe(true);
    expect(hiddenOverridesDisplayFlex).toBe(true);
  });

  test("AC-ED1 / AC-AR1: migration preserves project records from the existing schema", () => {
    // Arrange
    const legacyDatabase = new DatabaseSync(legacyDatabasePath);
    legacyDatabase.exec(`
      CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        semester TEXT NOT NULL,
        team_members TEXT NOT NULL,
        faculty_advisor TEXT NOT NULL,
        abstract TEXT NOT NULL,
        technologies TEXT NOT NULL,
        repo_link TEXT NOT NULL DEFAULT '',
        confidential INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        added_on TEXT NOT NULL,
        added_by TEXT NOT NULL
      )
    `);
    legacyDatabase.prepare(`
      INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "legacy-project",
      "Legacy Robotics Project",
      "Fall 2025",
      JSON.stringify(["Fictional Student"]),
      "Dr. Smith",
      "A legacy fictional abstract.",
      JSON.stringify(["Robotics"]),
      "",
      0,
      0,
      "2025-01-01",
      "Original Coordinator"
    );
    legacyDatabase.close();

    // Act
    const migratedRepository = new ProjectRepository(legacyDatabasePath);
    const preserved = migratedRepository.getProjectById("legacy-project");

    // Assert
    expect(preserved).toEqual(
      expect.objectContaining({
        id: "legacy-project",
        title: "Legacy Robotics Project",
        addedOn: "2025-01-01",
        addedBy: "Original Coordinator",
        modifiedOn: null,
        modifiedBy: null,
      })
    );
    migratedRepository.close();
  });
});
