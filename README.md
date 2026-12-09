# SEMO Capstone Project Tracker

## Team Members

- Sudipto Debnath

## Project Abstract

The SEMO Capstone Project Tracker is a web-based application designed to help students and faculty organize and explore capstone projects from previous semesters. The system will allow users to search and manage project information, making it easier for students to discover previous capstone projects and for the department to maintain an organized record of capstone work.

## Run locally

```sh
npm install
npm start
```

The application runs at `http://localhost:3000`. Project data is stored persistently in `data/semo-capstone-tracker.db`.

### Search projects

The homepage searches public projects by keyword, semester, faculty advisor, and
technology. Filters can be used without a keyword. Faculty users who are signed
in can also find confidential and archived projects. Select a result title to
open its details.

### Demonstration faculty account

Create a local `.env` file or set environment variables before starting the server:

```dotenv
DEMO_FACULTY_USERNAME=demo.faculty
DEMO_FACULTY_PASSWORD=replace-with-a-local-demo-password
DEMO_FACULTY_NAME=Faculty Coordinator
```

Do not commit `.env` or real passwords. The variables are read only at server startup.
