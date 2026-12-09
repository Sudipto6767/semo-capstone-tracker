const express = require("express");
const path = require("path");
const crypto = require("crypto");

const RecordManager = require("./recordManager");
const SearchService = require("./searchService");
const { SessionManager, canManageRecords } = require("./sessionManager");

function parseCookies(header) {
  const cookies = {};
  for (const part of String(header || "").split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function createApp(projectRepository, sessionManager = new SessionManager()) {
  const app = express();
  const recordManager = new RecordManager(projectRepository, sessionManager);
  const searchService = new SearchService(projectRepository, sessionManager);
  const cookieName = "semo_session";

  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const sessionId = cookies[cookieName];
    const now = Date.now();
    const session = sessionManager.getSession(sessionId);

    if (session && sessionManager.refreshSession(sessionId, now)) {
      req.sessionId = sessionId;
      req.session = sessionManager.getSession(sessionId);
    } else {
      req.sessionId = null;
      req.session = null;
    }

    next();
  });

  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "index.html"));
  });

  app.post("/api/signin", (req, res) => {
    const username = String(req.body.username ?? "");
    const password = String(req.body.password ?? "");
    const demoUsername = process.env.DEMO_FACULTY_USERNAME;
    const demoPassword = process.env.DEMO_FACULTY_PASSWORD;
    const demoName =
      process.env.DEMO_FACULTY_NAME || "Faculty Coordinator";

    if (!demoUsername || !demoPassword) {
      return res.status(503).json({
        error: "Demonstration faculty account is not configured.",
      });
    }

    const usernameMatch = constantTimeEqual(username, demoUsername);
    const passwordMatch = constantTimeEqual(password, demoPassword);

    if (!usernameMatch || !passwordMatch) {
      return res.status(401).json({ error: "Invalid faculty credentials." });
    }

    const sessionId = sessionManager.createSession({
      role: "faculty",
      name: demoName,
    });

    res.setHeader(
      "Set-Cookie",
      `${cookieName}=${encodeURIComponent(sessionId)}; HttpOnly; SameSite=Strict; Path=/`
    );
    res.json({ role: "faculty", name: demoName });
  });

  app.post("/api/signout", (req, res) => {
    sessionManager.destroySession(req.sessionId);
    res.setHeader(
      "Set-Cookie",
      `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`
    );
    res.json({ signedOut: true });
  });

  app.get("/api/session", (req, res) => {
    const now = Date.now();
    if (!canManageRecords(req.session, now)) {
      return res.json({ authenticated: false, role: null });
    }
    res.json({
      authenticated: true,
      role: req.session.role,
      name: req.session.name,
    });
  });

  app.get("/api/semesters", (req, res) => {
    res.json({ semesters: recordManager.getSemesters() });
  });

  app.get("/api/projects", (req, res) => {
    const filters = {};
    for (const field of [
      "keyword",
      "semester",
      "facultyAdvisor",
      "technology",
    ]) {
      const value = req.query[field];
      if (value !== undefined && typeof value !== "string") {
        return res.status(400).json({
          error: `The ${field} filter must be a single value.`,
        });
      }
      filters[field] = value || "";
    }

    res.json({
      projects: searchService.search(req.sessionId, filters),
    });
  });

  app.post("/api/projects", (req, res) => {
    const result = recordManager.saveProject(
      req.sessionId,
      req.body,
      req.body.saveAnyway === true
    );

    if (result.status === "signin") {
      return res.status(401).json({
        error: "Please sign in with the faculty role.",
      });
    }
    if (result.status === "missing") {
      return res.status(400).json({
        error: `Missing: ${result.missingFields
          .map((field) =>
            ({
              title: "Title",
              semester: "Semester",
              teamMembers: "Team members",
              facultyAdvisor: "Faculty advisor",
              abstract: "Abstract",
              technologies: "Technologies",
            })[field] || field
          )
          .join(", ")}`,
        missingFields: result.missingFields,
      });
    }
    if (result.status === "invalid-semester") {
      return res.status(400).json({ error: "Invalid semester." });
    }
    if (result.status === "duplicate") {
      return res.status(409).json({
        error: `A project with this title already exists for ${req.body.semester}.`,
      });
    }

    res.status(201).json({
      message: "Project added",
      project: result.project,
    });
  });

  app.get("/api/projects/:id", (req, res) => {
    const project = recordManager.getProject(
      req.sessionId,
      req.params.id
    );
    if (!project) {
      return res.status(404).json({ error: "Project not available." });
    }
    res.json(project);
  });

  app.get("/project.html", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "project.html"));
  });

  app.locals.projectRepository = projectRepository;
  app.locals.sessionManager = sessionManager;
  app.locals.recordManager = recordManager;
  app.locals.searchService = searchService;
  return app;
}

module.exports = { createApp };
