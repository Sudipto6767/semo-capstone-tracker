const { canManageRecords } = require("./sessionManager");

const SEARCH_FIELDS = ["keyword", "semester", "facultyAdvisor", "technology"];

class SearchService {
  constructor(projectRepository, sessionManager) {
    this.projectRepository = projectRepository;
    this.sessionManager = sessionManager;
  }

  search(sessionId, filters, nowMs = Date.now()) {
    const session = this.sessionManager.getSession(sessionId);
    const isFaculty = canManageRecords(session, nowMs);
    const normalizedFilters = {};
    for (const field of SEARCH_FIELDS) {
      const value = filters[field] ?? "";
      if (typeof value !== "string") {
        throw new TypeError(`The ${field} filter must be a string.`);
      }
      normalizedFilters[field] = value.trim();
    }

    return this.projectRepository
      .searchProjects(normalizedFilters, isFaculty)
      .map(({ id, title, semester, teamMembers }) => ({
        id,
        title,
        semester,
        teamMembers,
      }));
  }
}

module.exports = SearchService;
