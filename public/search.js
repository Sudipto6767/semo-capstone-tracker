const form = document.querySelector("#search-form");
const semesterSelect = document.querySelector("#semester");
const message = document.querySelector("#search-message");
const results = document.querySelector("#search-results");
const addProjectLink = document.querySelector("#add-project-link");
const exportLink = document.querySelector("#export-link");
const signinLink = document.querySelector("#signin-link");
const signoutButton = document.querySelector("#signout-button");
const filterNames = ["keyword", "semester", "facultyAdvisor", "technology"];

function showError(error) {
  message.textContent =
    error.message || "Search is unavailable. Please try again.";
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || "The request could not be completed.");
  }
  return body;
}

async function loadSemesters() {
  const result = await fetchJson("/api/semesters");
  const selectedSemester =
    new URLSearchParams(window.location.search).get("semester") || "";
  for (const semester of result.semesters) {
    const option = document.createElement("option");
    option.value = semester;
    option.textContent = semester;
    semesterSelect.append(option);
  }
  if (
    selectedSemester &&
    !Array.from(semesterSelect.options).some(
      (option) => option.value === selectedSemester
    )
  ) {
    const option = document.createElement("option");
    option.value = selectedSemester;
    option.textContent = selectedSemester;
    semesterSelect.append(option);
  }
  semesterSelect.value = selectedSemester;
}

async function updateNavigation() {
  const session = await fetchJson("/api/session");
  const isFaculty = session.authenticated && session.role === "faculty";
  addProjectLink.hidden = !isFaculty;
  exportLink.hidden = !isFaculty;
  signinLink.hidden = isFaculty;
  signoutButton.hidden = !isFaculty;
}

function readFiltersFromUrl() {
  const query = new URLSearchParams(window.location.search);
  for (const name of filterNames) {
    if (name === "semester") continue;
    form.elements[name].value = query.get(name) || "";
  }
}

function renderProjects(projects) {
  results.replaceChildren();

  if (projects.length === 0) {
    message.textContent = "No projects found.";
    return;
  }

  message.textContent = "";
  for (const project of projects) {
    const card = document.createElement("article");
    card.className = "card search-result";

    const heading = document.createElement("h2");
    const link = document.createElement("a");
    link.href = `/project.html?id=${encodeURIComponent(project.id)}`;
    link.textContent = project.title;
    heading.append(link);

    const semester = document.createElement("p");
    semester.textContent = `Semester: ${project.semester}`;

    const teamMembers = document.createElement("p");
    teamMembers.textContent = `Team members: ${project.teamMembers.join(", ")}`;

    card.append(heading, semester, teamMembers);
    results.append(card);
  }
}

async function searchProjects(event) {
  if (event) event.preventDefault();
  message.textContent = "";

  const query = new URLSearchParams();
  for (const name of filterNames) {
    const value = String(form.elements[name].value || "").trim();
    if (value) query.set(name, value);
  }
  const queryString = query.toString();
  window.history.replaceState(
    null,
    "",
    queryString ? `/?${queryString}` : "/"
  );

  try {
    const result = await fetchJson(
      queryString ? `/api/projects?${queryString}` : "/api/projects"
    );
    renderProjects(result.projects);
  } catch (error) {
    results.replaceChildren();
    showError(error);
  }
}

form.addEventListener("submit", searchProjects);

signoutButton.addEventListener("click", async () => {
  try {
    await fetchJson("/api/signout", { method: "POST" });
    window.location.href = "/signin.html";
  } catch (error) {
    showError(error);
  }
});

readFiltersFromUrl();
Promise.all([loadSemesters(), updateNavigation()])
  .then(() => searchProjects())
  .catch(showError);

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;

  results.replaceChildren();
  message.textContent = "";
  addProjectLink.hidden = true;
  exportLink.hidden = true;
  signoutButton.hidden = true;
  signinLink.hidden = false;
  Promise.all([updateNavigation(), searchProjects()]).catch(showError);
});
