const form = document.querySelector("#project-form");
const semesterSelect = document.querySelector("#semester");
const message = document.querySelector("#form-message");
const duplicateDialog = document.querySelector("#duplicate-dialog");
const duplicateMessage = document.querySelector("#duplicate-message");
const projectId = new URLSearchParams(window.location.search).get("id");
const exportLink = document.querySelector("#export-link");

async function ensureFaculty() {
  const response = await fetch("/api/session");
  if (!response.ok) throw new Error("Could not check the current session.");
  const session = await response.json();
  if (!session.authenticated) {
    window.location.href = "/signin.html";
    return false;
  }
  exportLink.hidden = false;
  return true;
}

async function loadSemesters() {
  const response = await fetch("/api/semesters");
  if (!response.ok) throw new Error("Could not load semesters.");
  const result = await response.json();
  for (const semester of result.semesters) {
    const option = document.createElement("option");
    option.value = semester;
    option.textContent = semester;
    semesterSelect.append(option);
  }
}

async function loadProject() {
  const response = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}`
  );
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "Could not load the project.");
  }

  form.elements.title.value = result.title;
  form.elements.semester.value = result.semester;
  form.elements.teamMembers.value = result.teamMembers.join("\n");
  form.elements.facultyAdvisor.value = result.facultyAdvisor;
  form.elements.abstract.value = result.abstract;
  form.elements.technologies.value = result.technologies.join(", ");
  form.elements.repoLink.value = result.repoLink;
  form.elements.confidential.checked = result.confidential;
}

async function signOut() {
  await fetch("/api/signout", { method: "POST" });
  window.location.href = "/signin.html";
}

function getFormData() {
  const data = new FormData(form);
  return {
    title: data.get("title"),
    semester: data.get("semester"),
    teamMembers: data.get("teamMembers"),
    facultyAdvisor: data.get("facultyAdvisor"),
    abstract: data.get("abstract"),
    technologies: data.get("technologies"),
    repoLink: data.get("repoLink"),
    confidential: form.elements.confidential.checked,
  };
}

async function saveProject(saveAnyway = false) {
  message.textContent = "";
  const payload = { ...getFormData(), saveAnyway };
  const response = await fetch(
    projectId ? `/api/projects/${encodeURIComponent(projectId)}` : "/api/projects",
    {
      method: projectId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const result = await response.json();

  if (response.status === 401) {
    window.location.href = "/signin.html";
    return;
  }

  if (response.status === 409) {
    duplicateMessage.textContent = result.error;
    duplicateDialog.showModal();
    return;
  }

  if (!response.ok) {
    message.textContent = result.error || "The project could not be saved.";
    return;
  }

  const status = projectId ? "updated=1" : "saved=1";
  window.location.href = `/project.html?id=${encodeURIComponent(
    result.project.id
  )}&${status}`;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  saveProject(false);
});

document.querySelector("#duplicate-cancel").addEventListener("click", () => {
  duplicateDialog.close();
});

document.querySelector("#duplicate-save").addEventListener("click", () => {
  duplicateDialog.close();
  saveProject(true);
});

document.querySelector("#signout-button").addEventListener("click", signOut);

if (projectId) {
  document.querySelector("#form-heading").textContent = "Edit Capstone Project";
  document.querySelector("#save-button").textContent = "Save changes";
  document.title = "Edit Project | SEMO Capstone Tracker";
}

async function initialize() {
  try {
    if (!(await ensureFaculty())) return;
    await loadSemesters();
    if (projectId) await loadProject();
  } catch (error) {
    message.textContent = error.message;
  }
}

initialize();
