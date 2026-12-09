const { semesterOptions } = require("./records");
const { canManageRecords } = require("./sessionManager");

const CSV_HEADERS = [
  "Title",
  "Semester",
  "Faculty advisor",
  "Number of team members",
];

function escapeCsvField(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

class ReportExporter {
  constructor(projectRepository, sessionManager) {
    this.projectRepository = projectRepository;
    this.sessionManager = sessionManager;
  }

  exportCsv(sessionId, startSemester, endSemester, nowMs = Date.now()) {
    const session = this.sessionManager.getSession(sessionId);
    if (!canManageRecords(session, nowMs)) {
      if (session) this.sessionManager.destroySession(sessionId);
      return { status: "signin" };
    }

    this.sessionManager.refreshSession(sessionId, nowMs);
    const semesters = semesterOptions(new Date(nowMs).getFullYear());
    if (
      typeof startSemester !== "string" ||
      typeof endSemester !== "string"
    ) {
      return { status: "invalid-range" };
    }

    const startIndex = semesters.indexOf(startSemester);
    const endIndex = semesters.indexOf(endSemester);
    if (startIndex === -1 || endIndex === -1 || startIndex > endIndex) {
      return { status: "invalid-range" };
    }

    const includedSemesters = new Set(
      semesters.slice(startIndex, endIndex + 1)
    );
    const projects = this.projectRepository
      .listProjects()
      .filter((project) => includedSemesters.has(project.semester));
    const rows = [
      CSV_HEADERS,
      ...projects.map((project) => [
        project.title,
        project.semester,
        project.facultyAdvisor,
        project.teamMembers.length,
      ]),
    ];

    return {
      status: "exported",
      csv: rows
        .map((row) => row.map(escapeCsvField).join(","))
        .join("\r\n"),
    };
  }
}

module.exports = ReportExporter;
