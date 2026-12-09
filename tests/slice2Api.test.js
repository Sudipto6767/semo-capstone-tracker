const fs = require("fs");
const path = require("path");
const request = require("supertest");
const { createApp } = require("../src/app");
const ProjectRepository = require("../src/projectRepository");
const { SessionManager, TIMEOUT_MS } = require("../src/sessionManager");

const tempDatabase = path.join(__dirname, "slice2-api-test.db");

function project(overrides = {}) {
  return {
    title: "Campus Robotics Guide",
    semester: "Fall 2025",
    teamMembers: ["Fictional Student"],
    facultyAdvisor: "Dr. Smith",
    abstract: "A fictional guide to robotics projects.",
    technologies: ["Robotics", "JavaScript"],
    repoLink: "",
    confidential: false,
    archived: false,
    addedOn: "2026-01-01",
    addedBy: "Faculty Coordinator",
    ...overrides,
  };
}

describe("Slice 2 API integration (UC-1)", () => {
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

  test("AC-S1 / REQ-1: keywords match title, abstract, and technologies across semesters", async () => {
    // Arrange
    repository.createProject(
      project({
        id: "keyword-abstract",
        title: "Campus Automation",
        semester: "Fall 2024",
        abstract: "A fictional robotics project.",
        technologies: ["SQLite"],
      })
    );
    repository.createProject(
      project({
        id: "keyword-title",
        title: "ROBOTICS Club Inventory",
        semester: "Spring 2025",
        abstract: "A fictional inventory project.",
        technologies: ["JavaScript"],
      })
    );
    repository.createProject(
      project({
        id: "keyword-technology",
        title: "Campus Automation Tools",
        semester: "Spring 2025",
        abstract: "A fictional software project.",
        technologies: ["Robotics", "JavaScript"],
      })
    );
    repository.createProject(
      project({
        id: "unrelated",
        title: "Campus Garden",
        abstract: "A fictional garden project.",
        technologies: ["Botany"],
      })
    );

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({ keyword: "robotics" });

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.projects.map(({ id }) => id)).toEqual([
      "keyword-abstract",
      "keyword-technology",
      "keyword-title",
    ]);
    expect(response.body.projects[0]).toEqual({
      id: "keyword-abstract",
      title: "Campus Automation",
      semester: "Fall 2024",
      teamMembers: ["Fictional Student"],
    });
    for (const result of response.body.projects) {
      expect(result.title).toEqual(expect.any(String));
      expect(result.semester).toEqual(expect.any(String));
      expect(result.teamMembers).toEqual(["Fictional Student"]);
    }
  });

  test("AC-S2 / REQ-2: semester filter returns only matching projects", async () => {
    // Arrange
    repository.createProject(
      project({
        id: "matching",
        semester: "Fall 2025",
        facultyAdvisor: "Dr. Smith",
        technologies: ["React Native"],
      })
    );
    repository.createProject(
      project({
        id: "other-fall-project",
        semester: "Fall 2025",
        title: "Another Fall Project",
        facultyAdvisor: "Dr. Jones",
        technologies: ["Python"],
      })
    );
    repository.createProject(
      project({
        id: "wrong-semester",
        semester: "Spring 2025",
        facultyAdvisor: "Dr. Smith",
        technologies: ["React Native"],
      })
    );

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({ semester: "Fall 2025" });

    // Assert
    expect(response.body.projects.map(({ id }) => id)).toEqual([
      "matching",
      "other-fall-project",
    ]);
  });

  test("REQ-3: faculty advisor filter matches without a keyword", async () => {
    // Arrange
    repository.createProject(
      project({ id: "smith-project", facultyAdvisor: "Dr. Smith" })
    );
    repository.createProject(
      project({ id: "jones-project", facultyAdvisor: "Dr. Jones" })
    );

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({ facultyAdvisor: "smith" });

    // Assert
    expect(response.body.projects.map(({ id }) => id)).toEqual([
      "smith-project",
    ]);
  });

  test("AC-S2 workshop technology filter matches without a keyword", async () => {
    // Arrange
    repository.createProject(
      project({ id: "react-project", technologies: ["React Native"] })
    );
    repository.createProject(
      project({ id: "python-project", technologies: ["Python"] })
    );

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({ technology: "react" });

    // Assert
    expect(response.body.projects.map(({ id }) => id)).toEqual([
      "react-project",
    ]);
  });

  test("AC-S2: semester, advisor, and technology filters combine without a keyword", async () => {
    // Arrange
    repository.createProject(
      project({
        id: "matching",
        semester: "Fall 2025",
        facultyAdvisor: "Dr. Smith",
        technologies: ["React Native"],
      })
    );
    repository.createProject(
      project({
        id: "wrong-semester",
        semester: "Spring 2025",
        facultyAdvisor: "Dr. Smith",
        technologies: ["React Native"],
      })
    );
    repository.createProject(
      project({
        id: "wrong-advisor",
        semester: "Fall 2025",
        facultyAdvisor: "Dr. Jones",
        technologies: ["React Native"],
      })
    );
    repository.createProject(
      project({
        id: "wrong-technology",
        semester: "Fall 2025",
        facultyAdvisor: "Dr. Smith",
        technologies: ["Python"],
      })
    );

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({
        semester: "Fall 2025",
        facultyAdvisor: "smith",
        technology: "react",
      });

    // Assert
    expect(response.body.projects.map(({ id }) => id)).toEqual(["matching"]);
  });

  test("AC-S3 / REQ-6 / REQ-11: public search hides confidential and archived projects", async () => {
    // Arrange
    repository.createProject(project({ id: "public" }));
    repository.createProject(
      project({
        id: "confidential",
        title: "Confidential Robotics Project",
        confidential: true,
      })
    );
    repository.createProject(
      project({
        id: "archived",
        title: "Archived Robotics Project",
        archived: true,
      })
    );

    // Act
    const publicResponse = await request(app)
      .get("/api/projects")
      .query({ keyword: "robotics" });
    const facultyResponse = await request(app)
      .get("/api/projects")
      .set("Cookie", facultyCookie())
      .query({ keyword: "robotics" });

    // Assert
    expect(publicResponse.body.projects.map(({ id }) => id)).toEqual([
      "public",
    ]);
    expect(facultyResponse.body.projects.map(({ id }) => id)).toEqual([
      "archived",
      "confidential",
      "public",
    ]);
  });

  test("AC-S5 / REQ-6: searching a confidential title returns no confidential information", async () => {
    // Arrange
    repository.createProject(
      project({
        id: "private-project",
        title: "Exact Confidential Robotics Title",
        confidential: true,
      })
    );

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({ keyword: "Exact Confidential Robotics Title" });

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.projects).toEqual([]);
    expect(JSON.stringify(response.body)).not.toContain(
      "Exact Confidential Robotics Title"
    );
  });

  test("AC-S5 / REQ-4: unmatched keyword returns no projects", async () => {
    // Arrange
    repository.createProject(project({ id: "available-project" }));

    // Act
    const response = await request(app)
      .get("/api/projects")
      .query({ keyword: "no matching capstone term" });

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.projects).toEqual([]);
  });

  test("AC-S3 / REQ-5 / REQ-6: hidden details return 404 to non-faculty; faculty can open archived and confidential details", async () => {
    // Arrange
    const confidential = repository.createProject(
      project({ id: "private", confidential: true })
    );
    const archived = repository.createProject(
      project({ id: "old", archived: true })
    );
    const publicProject = repository.createProject(
      project({ id: "public-details" })
    );
    const cookie = facultyCookie();

    // Act
    const hiddenConfidential = await request(app).get(
      `/api/projects/${confidential.id}`
    );
    const hiddenArchived = await request(app).get(
      `/api/projects/${archived.id}`
    );
    const publicDetails = await request(app).get(
      `/api/projects/${publicProject.id}`
    );
    const facultyConfidential = await request(app)
      .get(`/api/projects/${confidential.id}`)
      .set("Cookie", cookie);
    const facultyArchived = await request(app)
      .get(`/api/projects/${archived.id}`)
      .set("Cookie", cookie);

    // Assert
    expect(hiddenConfidential.status).toBe(404);
    expect(hiddenConfidential.body.error).toBe("Project not available.");
    expect(hiddenArchived.status).toBe(404);
    expect(hiddenArchived.body.error).toBe("Project not available.");
    expect(publicDetails.status).toBe(200);
    expect(publicDetails.body).toEqual(
      expect.objectContaining({
        title: "Campus Robotics Guide",
        semester: "Fall 2025",
        teamMembers: ["Fictional Student"],
        facultyAdvisor: "Dr. Smith",
        abstract: "A fictional guide to robotics projects.",
        technologies: ["Robotics", "JavaScript"],
        repoLink: "",
        confidential: false,
        archived: false,
        addedOn: "2026-01-01",
        addedBy: "Faculty Coordinator",
      })
    );
    expect(facultyConfidential.status).toBe(200);
    expect(facultyConfidential.body.confidential).toBe(true);
    expect(facultyArchived.status).toBe(200);
    expect(facultyArchived.body.archived).toBe(true);
    expect(facultyArchived.body).toEqual(
      expect.objectContaining({
        title: "Campus Robotics Guide",
        semester: "Fall 2025",
        teamMembers: ["Fictional Student"],
        facultyAdvisor: "Dr. Smith",
        abstract: "A fictional guide to robotics projects.",
        technologies: ["Robotics", "JavaScript"],
        repoLink: "",
        confidential: false,
        archived: true,
        addedOn: "2026-01-01",
        addedBy: "Faculty Coordinator",
      })
    );
  });

  test("AC-S5: no-result searches preserve submitted filters in the homepage URL", async () => {
    // Arrange
    const query = new URLSearchParams({
      keyword: "nothing matches",
      semester: "Fall 2025",
      facultyAdvisor: "Dr. Smith",
      technology: "Robotics",
    });

    // Act
    const response = await request(app).get(`/?${query.toString()}`);
    const script = await request(app).get("/search.js");

    // Assert
    expect(response.status).toBe(200);
    expect(response.text).toContain('name="keyword"');
    expect(response.text).toContain('name="semester"');
    expect(response.text).toContain('name="facultyAdvisor"');
    expect(response.text).toContain('name="technology"');
    expect(script.text).toContain('message.textContent = "No projects found."');
    expect(script.text).toContain("readFiltersFromUrl()");
  });

  test("AC-S3: legitimate faculty searches refresh activity; expired sessions are removed first", async () => {
    // Arrange
    const sessionId = sessions.createSession({
      role: "faculty",
      name: "Faculty Coordinator",
    });
    const session = sessions.getSession(sessionId);
    session.lastRequestMs = Date.now() - 5000;
    const previousActivity = session.lastRequestMs;

    // Act
    const activeResponse = await request(app)
      .get("/api/projects")
      .set("Cookie", `semo_session=${sessionId}`);
    const activeTimestamp = session.lastRequestMs;
    session.lastRequestMs = Date.now() - TIMEOUT_MS;
    const expiredResponse = await request(app)
      .get("/api/projects")
      .set("Cookie", `semo_session=${sessionId}`);

    // Assert
    expect(activeResponse.status).toBe(200);
    expect(activeTimestamp).toBeGreaterThan(previousActivity);
    expect(expiredResponse.status).toBe(200);
    expect(sessions.getSession(sessionId)).toBeNull();
  });

  test(
    "AC-S4 / NFR-1: p95 search latency stays below 2 seconds with 1,000 projects and 50 concurrent users",
    async () => {
      // Arrange
      for (let index = 0; index < 1000; index++) {
        repository.createProject(
          project({
            id: `project-${String(index).padStart(4, "0")}`,
            title:
              index % 100 === 0
                ? `Robotics Project ${index}`
                : `Campus Project ${index}`,
            abstract: "A fictional capstone project for testing.",
            technologies:
              index % 100 === 0 ? ["Robotics", "SQLite"] : ["JavaScript"],
          })
        );
      }

      // Act
      const durations = await Promise.all(
        Array.from({ length: 50 }, async () => {
          const startedAt = process.hrtime.bigint();
          const response = await request(app)
            .get("/api/projects")
            .query({ keyword: "robotics" });
          const durationMs =
            Number(process.hrtime.bigint() - startedAt) / 1_000_000;
          expect(response.status).toBe(200);
          return durationMs;
        })
      );
      durations.sort((left, right) => left - right);
      const p95Duration = durations[Math.ceil(durations.length * 0.95) - 1];

      // Assert
      expect(p95Duration).toBeLessThan(2000);
      console.info(
        `AC-S4 / NFR-1 measured p95 search latency: ${p95Duration.toFixed(2)} ms`
      );
    },
    30000
  );
});
