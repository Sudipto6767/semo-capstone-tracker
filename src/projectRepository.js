const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const { normalizeTitle } = require("./records");

class ProjectRepository {
  constructor(databasePath) {
    this.databasePath =
      databasePath ||
      path.join(__dirname, "..", "data", "semo-capstone-tracker.db");

    fs.mkdirSync(path.dirname(this.databasePath), { recursive: true });
    this.database = new DatabaseSync(this.databasePath);
    this.initialize();
  }

  initialize() {
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS projects (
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
        added_by TEXT NOT NULL,
        modified_on TEXT,
        modified_by TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_projects_semester
        ON projects(semester);
      CREATE INDEX IF NOT EXISTS idx_projects_title
        ON projects(title);
      CREATE INDEX IF NOT EXISTS idx_projects_archived
        ON projects(archived);
    `);

    const columns = this.database
      .prepare("PRAGMA table_info(projects)")
      .all();
    const columnNames = new Set(columns.map((column) => column.name));
    if (!columnNames.has("modified_on")) {
      this.database.exec("ALTER TABLE projects ADD COLUMN modified_on TEXT");
    }
    if (!columnNames.has("modified_by")) {
      this.database.exec("ALTER TABLE projects ADD COLUMN modified_by TEXT");
    }
  }

  createProject(project) {
    const record = {
      id: project.id || crypto.randomUUID(),
      title: String(project.title ?? "").trim(),
      semester: String(project.semester ?? "").trim(),
      teamMembers: Array.isArray(project.teamMembers)
        ? project.teamMembers
        : [],
      facultyAdvisor: String(project.facultyAdvisor ?? "").trim(),
      abstract: String(project.abstract ?? "").trim(),
      technologies: Array.isArray(project.technologies)
        ? project.technologies
        : [],
      repoLink: String(project.repoLink ?? "").trim(),
      confidential: project.confidential === true,
      archived: project.archived === true,
      addedOn: String(project.addedOn ?? ""),
      addedBy: String(project.addedBy ?? "").trim(),
      modifiedOn: project.modifiedOn ?? null,
      modifiedBy: project.modifiedBy ?? null,
    };

    this.database.prepare(`
      INSERT INTO projects (
        id, title, semester, team_members, faculty_advisor, abstract,
        technologies, repo_link, confidential, archived, added_on, added_by,
        modified_on, modified_by
      ) VALUES (
        :id, :title, :semester, :teamMembers, :facultyAdvisor, :abstract,
        :technologies, :repoLink, :confidential, :archived, :addedOn, :addedBy,
        :modifiedOn, :modifiedBy
      )
    `).run({
      id: record.id,
      title: record.title,
      semester: record.semester,
      teamMembers: JSON.stringify(record.teamMembers),
      facultyAdvisor: record.facultyAdvisor,
      abstract: record.abstract,
      technologies: JSON.stringify(record.technologies),
      repoLink: record.repoLink,
      confidential: record.confidential ? 1 : 0,
      archived: record.archived ? 1 : 0,
      addedOn: record.addedOn,
      addedBy: record.addedBy,
      modifiedOn: record.modifiedOn,
      modifiedBy: record.modifiedBy,
    });

    return record;
  }

  getProjectById(id) {
    const row = this.database
      .prepare("SELECT * FROM projects WHERE id = :id")
      .get({ id });
    return row ? this.mapRow(row) : null;
  }

  listProjects() {
    const rows = this.database
      .prepare("SELECT * FROM projects ORDER BY added_on DESC, id ASC")
      .all();
    return rows.map((row) => this.mapRow(row));
  }

  listProjectsBySemester(semester) {
    const rows = this.database
      .prepare(`
        SELECT * FROM projects
        WHERE semester = :semester
        ORDER BY added_on DESC, id ASC
      `)
      .all({ semester });
    return rows.map((row) => this.mapRow(row));
  }

  searchProjects(filters, includeRestricted) {
    const conditions = [];
    const parameters = {};

    if (!includeRestricted) {
      conditions.push("archived = 0", "confidential = 0");
    }

    const addSubstringFilter = (column, parameter, value) => {
      if (!value) return;
      const escapedValue = value.replace(/[\\%_]/g, (character) => `\\${character}`);
      parameters[parameter] = `%${escapedValue}%`;
      conditions.push(`${column} LIKE :${parameter} ESCAPE '\\'`);
    };

    if (filters.keyword) {
      const escapedKeyword = filters.keyword.replace(
        /[\\%_]/g,
        (character) => `\\${character}`
      );
      parameters.keyword = `%${escapedKeyword}%`;
      conditions.push(`(
        title LIKE :keyword ESCAPE '\\'
        OR abstract LIKE :keyword ESCAPE '\\'
        OR technologies LIKE :keyword ESCAPE '\\'
      )`);
    }

    addSubstringFilter("semester", "semester", filters.semester);
    addSubstringFilter(
      "faculty_advisor",
      "facultyAdvisor",
      filters.facultyAdvisor
    );
    addSubstringFilter("technologies", "technology", filters.technology);

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = this.database
      .prepare(`
        SELECT * FROM projects
        ${whereClause}
        ORDER BY added_on DESC, id ASC
      `)
      .all(parameters);

    return rows.map((row) => this.mapRow(row));
  }

  findDuplicate(project) {
    return this.listProjectsBySemester(project.semester).some(
      (existing) =>
        normalizeTitle(existing.title) === normalizeTitle(project.title)
    );
  }

  updateProject(id, project, modification = {}) {
    const existing = this.getProjectById(id);
    if (!existing) return null;

    const updated = {
      ...existing,
      ...project,
      id,
      title: String(project.title ?? existing.title).trim(),
      semester: String(project.semester ?? existing.semester).trim(),
      teamMembers: Array.isArray(project.teamMembers)
        ? project.teamMembers
        : existing.teamMembers,
      facultyAdvisor: String(
        project.facultyAdvisor ?? existing.facultyAdvisor
      ).trim(),
      abstract: String(project.abstract ?? existing.abstract).trim(),
      technologies: Array.isArray(project.technologies)
        ? project.technologies
        : existing.technologies,
      repoLink: String(project.repoLink ?? existing.repoLink).trim(),
      confidential:
        project.confidential === undefined
          ? existing.confidential
          : project.confidential === true,
      archived: modification.archived === true ? true : existing.archived,
      addedOn: existing.addedOn,
      addedBy: existing.addedBy,
      modifiedOn: modification.modifiedOn ?? existing.modifiedOn ?? null,
      modifiedBy: modification.modifiedBy ?? existing.modifiedBy ?? null,
    };

    const result = this.database.prepare(`
      UPDATE projects SET
        title = :title,
        semester = :semester,
        team_members = :teamMembers,
        faculty_advisor = :facultyAdvisor,
        abstract = :abstract,
        technologies = :technologies,
        repo_link = :repoLink,
        confidential = :confidential,
        archived = :archived,
        added_on = :addedOn,
        added_by = :addedBy,
        modified_on = :modifiedOn,
        modified_by = :modifiedBy
      WHERE id = :id
    `).run({
      id,
      title: updated.title,
      semester: updated.semester,
      teamMembers: JSON.stringify(updated.teamMembers),
      facultyAdvisor: updated.facultyAdvisor,
      abstract: updated.abstract,
      technologies: JSON.stringify(updated.technologies),
      repoLink: updated.repoLink,
      confidential: updated.confidential ? 1 : 0,
      archived: updated.archived ? 1 : 0,
      addedOn: updated.addedOn,
      addedBy: updated.addedBy,
      modifiedOn: updated.modifiedOn,
      modifiedBy: updated.modifiedBy,
    });

    return result.changes === 1 ? updated : null;
  }

  archiveProject(id, modification) {
    return this.updateProject(id, {}, {
      ...modification,
      archived: true,
    });
  }

  mapRow(row) {
    return {
      id: row.id,
      title: row.title,
      semester: row.semester,
      teamMembers: this.parseJsonArray(row.team_members),
      facultyAdvisor: row.faculty_advisor,
      abstract: row.abstract,
      technologies: this.parseJsonArray(row.technologies),
      repoLink: row.repo_link,
      confidential: row.confidential === 1,
      archived: row.archived === 1,
      addedOn: row.added_on,
      addedBy: row.added_by,
      modifiedOn: row.modified_on ?? null,
      modifiedBy: row.modified_by ?? null,
    };
  }

  parseJsonArray(value) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  close() {
    this.database.close();
  }
}

module.exports = ProjectRepository;
