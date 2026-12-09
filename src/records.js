// RecordRules (design milestone class, Record Rules component)
// Interface follows spec.md (F3: Add a capstone project, UC-2).
// Pure functions: no DOM, no storage, no network, and inputs are never changed.

const { isSessionExpired } = require("./sessionManager");

const REQUIRED_FIELDS = [
  "title",
  "semester",
  "teamMembers",
  "facultyAdvisor",
  "abstract",
  "technologies",
];

const FIRST_YEAR = 2015;
const TERMS = ["Spring", "Summer", "Fall"]; // calendar order within a year

// Splits the team box into one name per line, trims each name, drops blank lines.
function parseTeamMembers(text) {
  if (Array.isArray(text)) {
    return text
      .map((name) => String(name).trim())
      .filter((name) => name.length > 0);
  }
  return String(text ?? "")
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

function isBlank(value) {
  if (Array.isArray(value)) {
    return value.filter((v) => String(v).trim() !== "").length === 0;
  }
  return String(value ?? "").trim() === "";
}

// R1: a required field is missing if it is empty after trimming.
// Team members need at least 1 non-blank name.
function findMissingFields(project) {
  return REQUIRED_FIELDS.filter((field) => {
    if (field === "teamMembers" && typeof project.teamMembers === "string") {
      return parseTeamMembers(project.teamMembers).length === 0;
    }
    return isBlank(project[field]);
  });
}

// R2: trim, squeeze repeated spaces to one, lower-case.
function normalizeTitle(title) {
  return String(title ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

// R2: duplicate if any existing record (archived or not) has the same
// semester and the same normalized title.
function isDuplicate(project, existingProjects) {
  const title = normalizeTitle(project.title);
  return existingProjects.some(
    (p) => p.semester === project.semester && normalizeTitle(p.title) === title
  );
}

// R3: every semester from "Spring 2015" through "Fall <currentYear>".
function semesterOptions(currentYear) {
  const options = [];
  for (let year = FIRST_YEAR; year <= currentYear; year++) {
    for (const term of TERMS) {
      options.push(`${term} ${year}`);
    }
  }
  return options;
}

// R3: a typed or out-of-range semester is rejected.
function isValidSemester(semester, currentYear) {
  return semesterOptions(currentYear).includes(semester);
}

// Checks in order: session (R4), missing fields (R1), duplicate (R2).
// saveAnyway skips only the duplicate check (F3-AC4).
function decideSave(project, existingProjects, expired, saveAnyway) {
  if (expired) return "signin";
  if (findMissingFields(project).length > 0) return "missing";
  if (!saveAnyway && isDuplicate(project, existingProjects)) return "duplicate";
  return "saved";
}

// REQ-7 and NFR-2: turns the submitted form into a stored record.
// Only the listed fields are copied, so student emails or ID numbers
// can never end up in a record, even if the form somehow sends them.
function buildRecord(form, { id, today, addedBy }) {
  return {
    id,
    title: String(form.title).trim(),
    semester: form.semester,
    teamMembers: parseTeamMembers(form.teamMembers),
    facultyAdvisor: String(form.facultyAdvisor).trim(),
    abstract: String(form.abstract).trim(),
    technologies: String(form.technologies)
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0),
    repoLink: String(form.repoLink ?? "").trim(),
    confidential: form.confidential === true,
    archived: false,
    addedOn: today,
    addedBy,
  };
}

// REQ-6 and REQ-11: non-faculty users never see Confidential or archived records.
function filterVisible(projects, isFaculty) {
  if (isFaculty) return projects.slice();
  return projects.filter((p) => !p.confidential && !p.archived);
}

module.exports = {
  REQUIRED_FIELDS,
  parseTeamMembers,
  findMissingFields,
  normalizeTitle,
  isDuplicate,
  semesterOptions,
  isValidSemester,
  isSessionExpired, // re-exported so spec.md's interface stays in one place
  decideSave,
  buildRecord,
  filterVisible,
};