const SearchService = require("../src/searchService");
const { SessionManager, TIMEOUT_MS } = require("../src/sessionManager");

describe("SearchService", () => {
  test("AC-S1: returns only search-card fields and forwards trimmed filters", () => {
    // Arrange
    const repository = {
      searchProjects: jest.fn(() => [
        {
          id: "p-robotics",
          title: "Robotics Project",
          semester: "Fall 2025",
          teamMembers: ["Fictional Student"],
          abstract: "Not part of a search card.",
        },
      ]),
    };
    const sessions = new SessionManager();
    const sessionId = sessions.createSession({
      role: "faculty",
      name: "Faculty Coordinator",
    });
    const service = new SearchService(repository, sessions);

    // Act
    const projects = service.search(
      sessionId,
      {
        keyword: " robotics ",
        semester: " Fall 2025 ",
        facultyAdvisor: " Dr. Smith ",
        technology: " React ",
      },
      Date.now()
    );

    // Assert
    expect(repository.searchProjects).toHaveBeenCalledWith(
      {
        keyword: "robotics",
        semester: "Fall 2025",
        facultyAdvisor: "Dr. Smith",
        technology: "React",
      },
      true
    );
    expect(projects).toEqual([
      {
        id: "p-robotics",
        title: "Robotics Project",
        semester: "Fall 2025",
        teamMembers: ["Fictional Student"],
      },
    ]);
  });

  test("AC-S3: only an active faculty session includes restricted projects", () => {
    // Arrange
    const repository = { searchProjects: jest.fn(() => []) };
    const sessions = new SessionManager();
    const studentSessionId = sessions.createSession({
      role: "student",
      name: "Fictional Student",
    });
    const expiredFacultySessionId = sessions.createSession({
      role: "faculty",
      name: "Faculty Coordinator",
    });
    const expiredFacultySession = sessions.getSession(expiredFacultySessionId);
    expiredFacultySession.lastRequestMs = 0;
    const service = new SearchService(repository, sessions);

    // Act
    service.search(studentSessionId, {}, Date.now());
    service.search(expiredFacultySessionId, {}, TIMEOUT_MS);
    service.search(null, {}, Date.now());

    // Assert
    expect(repository.searchProjects).toHaveBeenNthCalledWith(
      1,
      { keyword: "", semester: "", facultyAdvisor: "", technology: "" },
      false
    );
    expect(repository.searchProjects).toHaveBeenNthCalledWith(
      2,
      { keyword: "", semester: "", facultyAdvisor: "", technology: "" },
      false
    );
    expect(repository.searchProjects).toHaveBeenNthCalledWith(
      3,
      { keyword: "", semester: "", facultyAdvisor: "", technology: "" },
      false
    );
  });
});
