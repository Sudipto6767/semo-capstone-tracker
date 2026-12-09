const crypto = require("crypto");
const {
  buildRecord,
  decideSave,
  findMissingFields,
  isValidSemester,
  semesterOptions,
  parseTeamMembers,
} = require("./records");
const { canManageRecords } = require("./sessionManager");

class RecordManager {
  constructor(projectRepository, sessionManager) {
    this.projectRepository = projectRepository;
    this.sessionManager = sessionManager;
  }

  getSemesters(now = new Date()) {
    return semesterOptions(now.getFullYear());
  }

  getSession(sessionId, nowMs = Date.now()) {
    const session = this.sessionManager.refreshSession(sessionId, nowMs);
    return session;
  }

  saveProject(sessionId, form, saveAnyway, nowMs = Date.now()) {
    const session = this.sessionManager.getSession(sessionId);
    if (!canManageRecords(session, nowMs)) {
      if (session) this.sessionManager.destroySession(sessionId);
      return { status: "signin" };
    }

    const project = this.normalizeForm(form);

    const missingFields = findMissingFields(project);
    if (missingFields.length > 0) {
      this.sessionManager.refreshSession(sessionId, nowMs);
      return {
        status: "missing",
        missingFields,
      };
    }

    if (!isValidSemester(project.semester, new Date(nowMs).getFullYear())) {
      this.sessionManager.refreshSession(sessionId, nowMs);
      return { status: "invalid-semester" };
    }

    const existingProjects = this.projectRepository.listProjects();
    const decision = decideSave(
      project,
      existingProjects,
      false,
      saveAnyway === true
    );

    if (decision === "duplicate") {
      this.sessionManager.refreshSession(sessionId, nowMs);
      return { status: "duplicate" };
    }

    const today = new Date(nowMs).toISOString().slice(0, 10);
    const record = buildRecord(project, {
      id: crypto.randomUUID(),
      today,
      addedBy: session.name,
    });

    const saved = this.projectRepository.createProject(record);
    this.sessionManager.refreshSession(sessionId, nowMs);

    return { status: "saved", project: saved };
  }

  normalizeForm(form) {
    return {
      ...form,
      title: String(form.title ?? ""),
      semester: String(form.semester ?? ""),
      teamMembers:
        typeof form.teamMembers === "string"
          ? parseTeamMembers(form.teamMembers)
          : Array.isArray(form.teamMembers)
            ? form.teamMembers
            : [],
      facultyAdvisor: String(form.facultyAdvisor ?? ""),
      abstract: String(form.abstract ?? ""),
      technologies:
        typeof form.technologies === "string"
          ? form.technologies
              .split(",")
              .map((technology) => technology.trim())
              .filter((technology) => technology.length > 0)
          : Array.isArray(form.technologies)
            ? form.technologies
            : [],
      repoLink: String(form.repoLink ?? ""),
      confidential: form.confidential === true,
    };
  }

  getProject(sessionId, id, nowMs = Date.now()) {
    const session = this.sessionManager.getSession(sessionId);
    const isFaculty =
      canManageRecords(session, nowMs) &&
      session.role === "faculty";

    const project = this.projectRepository.getProjectById(id);
    if (
      !project ||
      (!isFaculty && (project.archived || project.confidential))
    ) {
      return null;
    }

    if (session) this.sessionManager.refreshSession(sessionId, nowMs);
    return project;
  }
}

module.exports = RecordManager;
