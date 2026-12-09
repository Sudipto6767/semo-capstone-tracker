
# SEMO Capstone Project Tracker Specification

Read these instructions and spec.md before every change.

Faculty record capstone projects; students and faculty search them.

## Stack

- Node.js and Express.js.
- SQLite database.
- HTML, CSS, and vanilla JavaScript frontend.
- src/records.js (RecordRules).
- src/sessionManager.js (SessionManager).
- Jest tests in tests/.

## Architecture rules (do not change)

- Client-server plus layered architecture.
- Web Client -> Services -> Project Repository -> Database.
- Services include Search Service, Record Manager, Record Rules, Session Manager, and Report Exporter.
- Only Project Repository accesses the project database.
- Sessions live on the server.
- Faculty sessions expire after 30 minutes of inactivity.
- Never store student email addresses or student ID numbers.
- Team members are stored as names only.
- Reuse existing findMissingFields, isDuplicate, decideSave, isValidSemester, isSessionExpired, and canManageRecords functions.
- Do not rewrite existing tested business logic unnecessarily.
- Check session expiration before updating the activity timestamp.
- The Session Manager retrieves session objects internally using the session ID.
- Provide GET /api/semesters through the Record Manager.
- Provide GET /api/session through the Session Manager.

## Non-functional requirements

- NFR-1: With 1,000 project records and 50 concurrent users, at least 95% of searches return within 2 seconds.
- NFR-2: No student email addresses or student ID numbers are stored.
- NFR-3: Faculty sessions expire after 30 minutes of inactivity.

## Slice 1: Add a capstone project

UC-2, REQ-7, REQ-8, REQ-9, REQ-12.

UI: Faculty sign-in page, AddProjectForm, DuplicateWarningDialog, and project details page.

### Acceptance criteria

- AC-P1: Given a signed-in faculty user fills title, semester, team member names, advisor, abstract, and technologies, when they save, then the project is stored persistently, confirmation is displayed, and the project is listed.

- AC-P2: Given empty required fields, the form names each missing field, preserves previously entered information, and saves nothing.

- AC-P3: Given the same normalized title and semester as an existing project, a warning offers Cancel or Save anyway. Archived records also count when checking duplicates.

- AC-P4: Given a user without the faculty role or a session idle for 30 minutes, when they try to save, the action is refused and the sign-in page is displayed.

- AC-P5: Given a faculty user chooses Save anyway, the second record is saved, a success message is displayed, and both records appear in a faculty search for that semester.

### Additional rules

- Follow rules R1 through R4 in spec.md.
- Validate semester values on the server.
- Cancel must not save a duplicate record.
- Save anyway skips only the duplicate check.
- Record the creation date and faculty coordinator's name.
- Repository link and Confidential setting are optional.

## Slice 2: Search projects

UC-1, REQ-1 through REQ-6.

UI: Search page with keyword, semester, faculty advisor, and technology filters.

### Acceptance criteria

- AC-S1: Given projects about robotics in two semesters, when a user searches robotics, both visible projects appear with title, semester, and team member names.

- AC-S2: Given a semester filter of Fall 2025, only matching Fall 2025 projects appear.

- AC-S3: Confidential projects are excluded from non-faculty search results but are visible to authorized faculty.

- AC-S4: With 1,000 project records and 50 concurrent users, at least 95% of search responses return within 2 seconds.

- AC-S5: Given a student searches for a confidential project's exact title, no confidential project information is returned and, if there are no other matches, the page displays "No projects found."

### Additional rules

- Search keywords against title, abstract, and technologies.
- Support searching without keywords using filters.
- Support the faculty advisor filter required by REQ-3.
- Preserve keywords and filters when no projects match.
- Provide a project details page containing all fields required by REQ-5.
- Filter confidential and archived records on the server, not just in the browser.
- Direct requests for hidden project details by non-faculty users must return 404 with "Project not available."

## Development and testing conventions

- Preserve all 26 existing Jest tests.
- Name new tests with their acceptance criterion IDs.
- Mark Arrange, Act, and Assert in tests.
- Include negative, boundary, and integration tests.
- Run all tests after implementing each slice.
- Do not weaken tests merely to make them pass.
- Do not introduce unrelated features.
- Do not hardcode real credentials.
- Use fictional student and project information for testing.
- Explain proposed changes before implementing them.
- If the specification does not answer a question, ask me instead of guessing.
