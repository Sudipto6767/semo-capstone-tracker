const details = document.querySelector("#project-details");
const success = document.querySelector("#success-message");
const projectMessage = document.querySelector("#project-message");
const projectId = new URLSearchParams(window.location.search).get("id");
const addProjectLink = document.querySelector("#add-project-link");
const exportLink = document.querySelector("#export-link");
const signinLink = document.querySelector("#signin-link");
const signoutButton = document.querySelector("#signout-button");
const facultyActions = document.querySelector("#faculty-actions");
const editProjectLink = document.querySelector("#edit-project-link");
const archiveProjectButton = document.querySelector("#archive-project-button");
let isFaculty = false;

async function updateNavigation() {
  const response = await fetch("/api/session");
  if (!response.ok) throw new Error("Could not check the current session.");
  const session = await response.json();
  isFaculty = session.authenticated && session.role === "faculty";
  addProjectLink.hidden = !isFaculty;
  exportLink.hidden = !isFaculty;
  signinLink.hidden = isFaculty;
  signoutButton.hidden = !isFaculty;
  facultyActions.hidden = !isFaculty;
  editProjectLink.href = `/add-project.html?id=${encodeURIComponent(projectId)}`;
}

async function loadProject() {
  if (new URLSearchParams(window.location.search).has("saved")) {
    success.textContent = "Project added";
  } else if (new URLSearchParams(window.location.search).has("updated")) {
    success.textContent = "Project updated";
  }

  if (!projectId) {
    details.textContent = "Project not available.";
    return;
  }
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`);
  if (!response.ok) {
    const result = await response.json();
    details.textContent = result.error || "Project not available.";
    return;
  }

  const project = await response.json();
  details.innerHTML = "";

  const fields = [
    ["Title", project.title],
    ["Semester", project.semester],
    ["Team members", project.teamMembers.join(", ")],
    ["Faculty advisor", project.facultyAdvisor],
    ["Abstract", project.abstract],
    ["Technologies", project.technologies.join(", ")],
    ["Repository link", project.repoLink || "Not provided"],
    ["Confidential", project.confidential ? "Yes" : "No"],
    ["Creation date", project.addedOn],
    ["Faculty coordinator", project.addedBy],
    ["Archived", project.archived ? "Yes" : "No"],
    ...(project.modifiedOn ? [["Modified date", project.modifiedOn]] : []),
    ...(project.modifiedBy ? [["Modified by", project.modifiedBy]] : []),
  ];

  for (const [label, value] of fields) {
    const section = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    section.append(strong, document.createTextNode(value));
    details.append(section);
  }

  archiveProjectButton.disabled = project.archived;
  if (project.archived) {
    archiveProjectButton.textContent = "Project archived";
  }
}

signoutButton.addEventListener("click", async () => {
  try {
    const response = await fetch("/api/signout", { method: "POST" });
    if (!response.ok) throw new Error("Could not sign out.");
    window.location.href = "/signin.html";
  } catch (error) {
    projectMessage.textContent = error.message;
  }
});

archiveProjectButton.addEventListener("click", async () => {
  if (!window.confirm("Archive this project? It will remain available to faculty.")) {
    return;
  }

  const response = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/archive`,
    { method: "POST" }
  );
  const result = await response.json();
  if (response.status === 401) {
    window.location.href = "/signin.html";
    return;
  }
  if (!response.ok) {
    projectMessage.textContent = result.error || "The project could not be archived.";
    return;
  }
  projectMessage.textContent = result.message;
  archiveProjectButton.disabled = true;
  archiveProjectButton.textContent = "Project archived";
  const archived = document.createElement("p");
  const label = document.createElement("strong");
  label.textContent = "Archived: ";
  archived.append(label, document.createTextNode("Yes"));
  details.append(archived);
  for (const [labelText, value] of [
    ["Modified date", result.project.modifiedOn],
    ["Modified by", result.project.modifiedBy],
  ]) {
    const section = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${labelText}: `;
    section.append(strong, document.createTextNode(value));
    details.append(section);
  }
});

Promise.all([updateNavigation(), loadProject()]).catch((error) => {
  projectMessage.textContent = error.message;
});

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;

  details.replaceChildren();
  facultyActions.hidden = true;
  addProjectLink.hidden = true;
  exportLink.hidden = true;
  signoutButton.hidden = true;
  signinLink.hidden = false;
  Promise.all([updateNavigation(), loadProject()]).catch((error) => {
    projectMessage.textContent = error.message;
  });
});
