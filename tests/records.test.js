// Unit tests for RecordRules (src/records.js)
const {
  findMissingFields,
  parseTeamMembers,
  isDuplicate,
  isValidSemester,
  decideSave,
  buildRecord,
  filterVisible,
} = require("../src/records");

// A complete project form, reused by many tests.
const validProject = {
  title: "Campus Parking Finder",
  semester: "Spring 2026",
  teamMembers: ["Ana Lopez", "Ben Carter"],
  facultyAdvisor: "Dr. Smith",
  abstract: "A mobile-friendly site that shows open parking spots on campus.",
  technologies: ["React", "Node.js"],
  repoLink: "",
  confidential: false,
};

const existing = [
  { id: "p-0001", title: "Bookstore Inventory App", semester: "Fall 2025", archived: false },
];

describe("RecordRules: saving a project (REQ-7, REQ-8, REQ-9)", () => {
  test("TC-01: a complete, new project is saved", () => {
    // Arrange
    const project = { ...validProject };
    // Act
    const result = decideSave(project, existing, false, false);
    // Assert
    expect(result).toBe("saved");
  });

  test("TC-02: title of only spaces and empty advisor are both reported missing", () => {
    // Arrange
    const project = { ...validProject, title: "   ", facultyAdvisor: "" };
    // Act
    const missing = findMissingFields(project);
    const result = decideSave(project, existing, false, false);
    // Assert
    expect(missing).toEqual(["title", "facultyAdvisor"]);
    expect(result).toBe("missing");
  });

  test("TC-03: same title with different case and extra spaces, same semester, is a duplicate", () => {
    // Arrange
    const project = { ...validProject, title: "bookstore  inventory app ", semester: "Fall 2025" };
    // Act
    const result = decideSave(project, existing, false, false);
    // Assert
    expect(isDuplicate(project, existing)).toBe(true);
    expect(result).toBe("duplicate");
  });

  test("TC-04: Save anyway stores a duplicate after the warning", () => {
    // Arrange
    const project = { ...validProject, title: "Bookstore Inventory App", semester: "Fall 2025" };
    // Act
    const result = decideSave(project, existing, false, true);
    // Assert
    expect(result).toBe("saved");
  });

  test("one extra letter in the title is not a duplicate", () => {
    // Arrange
    const project = { ...validProject, title: "Bookstore Inventory Apps", semester: "Fall 2025" };
    // Act
    const result = isDuplicate(project, existing);
    // Assert
    expect(result).toBe(false);
  });
});

describe("RecordRules: semester boundaries (REQ-7, rule R3, current year 2026)", () => {
  test.each([
    ["TC-05", "Fall 2014", false], // just below minimum
    ["(at min)", "Spring 2015", true], // at minimum
    ["TC-06", "Fall 2026", true], // at maximum
    ["(above max)", "Spring 2027", false], // just above maximum
    ["(typed)", "fall 2020", false], // typed text, not from the list
  ])("%s: semester %s is valid = %s", (tc, semester, expected) => {
    // Arrange
    const currentYear = 2026;
    // Act
    const result = isValidSemester(semester, currentYear);
    // Assert
    expect(result).toBe(expected);
  });
});

describe("RecordRules: team members box (rule R1)", () => {
  test.each([
    ["", []], // 0 names: missing
    ["Ana Lopez", ["Ana Lopez"]], // 1 name: the minimum accepted
    ["  Ana Lopez \n\n Ben Carter  ", ["Ana Lopez", "Ben Carter"]],
  ])("parseTeamMembers(%j) returns %j", (text, expected) => {
    // Arrange (input comes from the table)
    // Act
    const names = parseTeamMembers(text);
    // Assert
    expect(names).toEqual(expected);
  });

  test("a team box with only blank lines is reported as missing team members", () => {
    // Arrange
    const project = { ...validProject, teamMembers: " \n \n" };
    // Act
    const missing = findMissingFields(project);
    // Assert
    expect(missing).toEqual(["teamMembers"]);
  });
});

describe("RecordRules: visibility and privacy (REQ-6, NFR-2)", () => {
  test("TC-08: a student does not see Confidential or archived projects", () => {
    // Arrange
    const projects = [
      { id: "p-1", title: "Public App", confidential: false, archived: false },
      { id: "p-2", title: "Sponsor App", confidential: true, archived: false },
      { id: "p-3", title: "Old App", confidential: false, archived: true },
    ];
    // Act
    const visible = filterVisible(projects, false);
    // Assert
    expect(visible.map((p) => p.id)).toEqual(["p-1"]);
  });

  test("faculty see every project, including Confidential and archived", () => {
    // Arrange
    const projects = [
      { id: "p-1", confidential: false, archived: false },
      { id: "p-2", confidential: true, archived: true },
    ];
    // Act
    const visible = filterVisible(projects, true);
    // Assert
    expect(visible).toHaveLength(2);
  });

  test("TC-10: a student email and ID sent with the form are not stored in the record", () => {
    // Arrange
    const form = {
      title: "Campus Parking Finder",
      semester: "Spring 2026",
      teamMembers: "Ana Lopez\nBen Carter",
      facultyAdvisor: "Dr. Smith",
      abstract: "Shows open parking spots.",
      technologies: "React, Node.js",
      studentEmail: "alopez@semo.edu",
      studentId: "S01234567",
    };
    // Act
    const record = buildRecord(form, { id: "p-0042", today: "2026-11-30", addedBy: "Faculty Coordinator" });
    // Assert
    expect(record).not.toHaveProperty("studentEmail");
    expect(record).not.toHaveProperty("studentId");
    expect(JSON.stringify(record)).not.toMatch(/semo\.edu|S01234567/);
    expect(record.teamMembers).toEqual(["Ana Lopez", "Ben Carter"]);
    expect(record.addedOn).toBe("2026-11-30");
  });
});