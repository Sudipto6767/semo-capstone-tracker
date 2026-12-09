const form = document.querySelector("#project-form");
const semesterSelect = document.querySelector("#semester");
const message = document.querySelector("#form-message");
const duplicateDialog = document.querySelector("#duplicate-dialog");
const duplicateMessage = document.querySelector("#duplicate-message");

async function ensureFaculty() {
  const response = await fetch("/api/session");
  const session = await response.json();
  if (!session.authenticated) {
    window.location.href = "/signin.html";
  }
}

async function loadSemesters() {
  const response = await fetch("/api/semesters");
  const result = await response.json();
  for (const semester of result.semesters) {
    const option = document.createElement("option");
    option.value = semester;
    option.textContent = semester;
    semesterSelect.append(option);
  }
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
  const response = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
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

  window.location.href =
    `/project.html?id=${encodeURIComponent(result.project.id)}&saved=1`;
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

ensureFaculty().then(loadSemesters);
