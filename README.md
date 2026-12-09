# SEMO Capstone Project Tracker

## Implemented

- Search projects by keyword (title, abstract, and technologies), semester, faculty advisor, and technology. Filters work without a keyword.
- Non-faculty search and project details exclude confidential and archived projects. Signed-in faculty can view them.
- Faculty can add, edit, and archive projects; required fields, duplicates, and semester values are validated. Edits and archives record the modification date and faculty user's name.
- Faculty can export an inclusive semester range to CSV with project title, semester, faculty advisor, and team-member count. Confidential and archived projects are included.
- Faculty sessions expire after 30 minutes of inactivity.

## Install and configure faculty login

Requires Node.js 22.5 or later.

From the repository root in a Windows VS Code PowerShell terminal, install dependencies and create the local environment file:

```powershell
npm install
Copy-Item .env.example .env
notepad .env
```

In `.env`, set `DEMO_FACULTY_USERNAME`, replace the placeholder value for `DEMO_FACULTY_PASSWORD` with your local demo password, and optionally set `DEMO_FACULTY_NAME`. The example username is `demo.faculty`. Save the file, then start the app:

```powershell
npm start
```

Open `http://localhost:3000`. Restart the server after changing `.env`; it is loaded at startup and is excluded from Git. Do not commit credentials.

## Tests

Run the full Jest suite and dependency audit with:

```powershell
npm test -- --runInBand
npm audit
```

The current suite has **74 passing tests** across Slices 1–4. The latest AC-S4/NFR-1 measurement was **148.65 ms p95** with 1,000 records and 50 concurrent search clients.
