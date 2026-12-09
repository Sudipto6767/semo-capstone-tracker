const fs = require("fs");
const path = require("path");
const request = require("supertest");
const { createApp } = require("../src/app");
const ProjectRepository = require("../src/projectRepository");
const { SessionManager } = require("../src/sessionManager");

const tempDatabase = path.join(__dirname, "slice1-api-test.db");

function completeForm(overrides = {}) {
  return {
    title: "Campus Parking Finder",
    semester: "Spring 2026",
    teamMembers: "Ana Lopez\nBen Carter",
    facultyAdvisor: "Dr. Smith",
    abstract: "A fictional parking map for campus.",
    technologies: "React, Node.js",
    repoLink: "https://example.com/campus-parking",
    confidential: false,
    ...overrides,
  };
}

describe("Slice 1 API integration (UC-2)", () => {
  let repository;
  let sessions;
  let app;
  let originalEnvironment;

  beforeAll(() => {
    originalEnvironment = {
      DEMO_FACULTY_USERNAME: process.env.DEMO_FACULTY_USERNAME,
      DEMO_FACULTY_PASSWORD: process.env.DEMO_FACULTY_PASSWORD,
      DEMO_FACULTY_NAME: process.env.DEMO_FACULTY_NAME,
    };
    process.env.DEMO_FACULTY_USERNAME = "test.faculty";
    process.env.DEMO_FACULTY_PASSWORD = "fictional-test-password";
    process.env.DEMO_FACULTY_NAME = "Faculty Coordinator";
  });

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

  afterAll(() => {
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  async function signIn() {
    const agent = request.agent(app);
    const response = await agent
      .post("/api/signin")
      .send({
        username: "test.faculty",
        password: "fictional-test-password",
      });
    expect(response.status).toBe(200);
    return agent;
  }

  test("AC-P1: successful faculty creation persists the project", async () => {
    // Arrange
    const agent = await signIn();

    // Act
    const response = await agent
      .post("/api/projects")
      .send(completeForm());

    repository.close();
    repository = new ProjectRepository(tempDatabase);
    const reloaded = repository.listProjects();

    // Assert
    expect(response.status).toBe(201);
    expect(response.body.message).toBe("Project added");
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].title).toBe("Campus Parking Finder");
    expect(reloaded[0].addedBy).toBe("Faculty Coordinator");
  });

  test("AC-P2 / R1: missing title and advisor save nothing and are named", async () => {
    // Arrange
    const agent = await signIn();

    // Act
    const response = await agent
      .post("/api/projects")
      .send(completeForm({ title: "   ", facultyAdvisor: "" }));

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Missing: Title, Faculty advisor");
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("AC-P2: AddProjectForm delegates required-field validation to the server", async () => {
    // Arrange
    // Act
    const response = await request(app).get("/add-project.html");

    // Assert
    expect(response.status).toBe(200);
    expect(response.text).not.toMatch(/\srequired(?:\s|>)/);
    expect(response.text.match(/aria-required="true"/g)).toHaveLength(6);
  });

  test("AC-P3 / R2: duplicate warning does not insert a record", async () => {
    // Arrange
    repository.createProject({
      ...completeForm({
        title: "Bookstore Inventory App",
        semester: "Fall 2025",
      }),
      teamMembers: ["Fictional Student"],
      technologies: ["JavaScript"],
      archived: false,
      addedOn: "2026-10-24",
      addedBy: "Faculty Coordinator",
    });
    const agent = await signIn();

    // Act
    const response = await agent
      .post("/api/projects")
      .send(completeForm({
        title: " bookstore  inventory app ",
        semester: "Fall 2025",
      }));

    // Assert
    expect(response.status).toBe(409);
    expect(response.body.error).toBe(
      "A project with this title already exists for Fall 2025."
    );
    expect(repository.listProjects()).toHaveLength(1);
  });

  test("AC-P3: Cancel behavior leaves an existing duplicate unchanged", async () => {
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
    const agent = await signIn();

    // Act
    await agent
      .post("/api/projects")
      .send(completeForm({
        title: "Bookstore Inventory App",
        semester: "Fall 2025",
      }));

    // Assert
    expect(repository.listProjects()).toHaveLength(1);
  });

  test("AC-P5 / R2: Save anyway creates a second record", async () => {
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
    const agent = await signIn();

    // Act
    const warning = await agent
      .post("/api/projects")
      .send(completeForm({
        title: "Bookstore  Inventory App",
        semester: "Fall 2025",
      }));
    const saved = await agent
      .post("/api/projects")
      .send({
        ...completeForm({
          title: "Bookstore  Inventory App",
          semester: "Fall 2025",
        }),
        saveAnyway: true,
      });

    // Assert
    expect(warning.status).toBe(409);
    expect(saved.status).toBe(201);
    expect(saved.body.message).toBe("Project added");
    expect(repository.listProjectsBySemester("Fall 2025")).toHaveLength(2);
  });

  test("AC-P4 / REQ-12: unauthenticated project creation is refused", async () => {
    // Arrange
    // Act
    const response = await request(app)
      .post("/api/projects")
      .send(completeForm());

    // Assert
    expect(response.status).toBe(401);
    expect(response.body.error).toBe("Please sign in with the faculty role.");
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("REQ-12: signed-in student project creation is refused", async () => {
    // Arrange
    const studentSessionId = sessions.createSession({
      role: "student",
      name: "Fictional Student",
    });

    // Act
    const response = await request(app)
      .post("/api/projects")
      .set("Cookie", `semo_session=${studentSessionId}`)
      .send(completeForm());

    // Assert
    expect(response.status).toBe(401);
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("AC-P4 / R4: expired faculty session is refused", async () => {
    // Arrange
    const agent = await signIn();
    const sessionId = [...sessions.sessions.keys()][0];
    sessions.sessions.get(sessionId).lastRequestMs =
      Date.now() - (30 * 60 * 1000);

    // Act
    const response = await agent
      .post("/api/projects")
      .send(completeForm());

    // Assert
    expect(response.status).toBe(401);
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("R4: faculty session expires at exactly 30 minutes", async () => {
    // Arrange
    const agent = await signIn();
    const sessionId = [...sessions.sessions.keys()][0];
    const now = Date.now();
    sessions.sessions.get(sessionId).lastRequestMs =
      now - (30 * 60 * 1000);

    // Act
    const response = await agent
      .post("/api/projects")
      .send(completeForm());

    // Assert
    expect(response.status).toBe(401);
    expect(sessions.getSession(sessionId)).toBeNull();
  });

  test("R3: invalid semester submitted directly to the API is rejected", async () => {
    // Arrange
    const agent = await signIn();

    // Act
    const response = await agent
      .post("/api/projects")
      .send(completeForm({ semester: "Fall 2014" }));

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Invalid semester.");
    expect(repository.listProjects()).toHaveLength(0);
  });

  test("NFR-2: student email and ID fields are excluded from storage", async () => {
    // Arrange
    const agent = await signIn();

    // Act
    const response = await agent
      .post("/api/projects")
      .send({
        ...completeForm(),
        studentEmail: "fictional.student@semo.edu",
        studentId: "S01234567",
      });

    const stored = repository.listProjects()[0];
    // Assert
    expect(response.status).toBe(201);
    expect(stored).not.toHaveProperty("studentEmail");
    expect(stored).not.toHaveProperty("studentId");
    expect(JSON.stringify(stored)).not.toMatch(
      /fictional\.student@semo\.edu|S01234567/
    );
  });

  test("AC-S3 foundation: unauthorized users cannot access confidential details", async () => {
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
    const response = await request(app)
      .get(`/api/projects/${saved.id}`);

    // Assert
    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Project not available.");
  });
});
