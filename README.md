# SEMO Capstone Project Tracker

## Implemented

- Search projects by keyword (title, abstract, and technologies), semester, faculty advisor, and technology. Filters work without a keyword.
- Non-faculty search and project details exclude confidential and archived projects. Signed-in faculty can view them.
- Faculty can add projects; required fields, duplicates, and semester values are validated. Project details include the saved record information.
- Faculty sessions expire after 30 minutes of inactivity.

**Not implemented:** editing projects, archiving projects, and CSV export.

## Install and run

Requires Node.js 22.5 or later.

From the repository root in a Windows VS Code PowerShell terminal:

```powershell
npm install
Copy-Item .env.example .env
notepad .env
```

In `.env`, replace `replace-with-a-local-demo-password` with a local password. The example username is `demo.faculty`. Save the file, then start the app:

```powershell
npm start
```

Open `http://localhost:3000`. `.env` is read at startup and should not be committed.

## Tests

Run `npm test -- --runInBand`. The current Jest suite has **60 passing tests**, including the Slice 2 search performance test.
