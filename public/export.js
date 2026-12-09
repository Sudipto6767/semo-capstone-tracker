const form = document.querySelector("#export-form");
const startSemester = document.querySelector("#start-semester");
const endSemester = document.querySelector("#end-semester");
const message = document.querySelector("#export-message");
const addProjectLink = document.querySelector("#add-project-link");
const signinLink = document.querySelector("#signin-link");
const signoutButton = document.querySelector("#signout-button");

async function ensureFaculty() {
  const response = await fetch("/api/session");
  if (!response.ok) throw new Error("Could not check the current session.");
  const session = await response.json();
  const isFaculty = session.authenticated && session.role === "faculty";
  if (!isFaculty) {
    window.location.href = "/signin.html";
    return false;
  }

  addProjectLink.hidden = false;
  signinLink.hidden = true;
  signoutButton.hidden = false;
  form.hidden = false;
  return true;
}

async function loadSemesters() {
  const response = await fetch("/api/semesters");
  if (!response.ok) throw new Error("Could not load semesters.");
  const result = await response.json();
  for (const semester of result.semesters) {
    for (const select of [startSemester, endSemester]) {
      const option = document.createElement("option");
      option.value = semester;
      option.textContent = semester;
      select.append(option);
    }
  }
}

async function signOut() {
  const response = await fetch("/api/signout", { method: "POST" });
  if (!response.ok) throw new Error("Could not sign out.");
  window.location.href = "/signin.html";
}

async function downloadCsv(event) {
  event.preventDefault();
  message.textContent = "";

  const semesters = Array.from(
    startSemester.options,
    (option) => option.value
  );
  const startIndex = semesters.indexOf(startSemester.value);
  const endIndex = semesters.indexOf(endSemester.value);
  if (!startSemester.value || !endSemester.value) {
    message.textContent = "Select both semesters.";
    return;
  }
  if (startIndex === -1 || endIndex === -1 || startIndex > endIndex) {
    message.textContent =
      "Starting semester must be on or before ending semester.";
    return;
  }

  const query = new URLSearchParams({
    startSemester: startSemester.value,
    endSemester: endSemester.value,
  });
  try {
    const response = await fetch(`/api/export.csv?${query.toString()}`);
    if (response.status === 401) {
      window.location.href = "/signin.html";
      return;
    }
    if (!response.ok) {
      const result = await response.json();
      message.textContent = result.error || "The CSV could not be exported.";
      return;
    }

    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "capstone-projects.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch (error) {
    message.textContent = error.message || "The CSV could not be exported.";
  }
}

form.addEventListener("submit", downloadCsv);
signoutButton.addEventListener("click", () => {
  signOut().catch((error) => {
    message.textContent = error.message;
  });
});

async function initialize() {
  try {
    if (!(await ensureFaculty())) return;
    await loadSemesters();
  } catch (error) {
    message.textContent = error.message;
  }
}

initialize();

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;

  form.hidden = true;
  addProjectLink.hidden = true;
  signoutButton.hidden = true;
  signinLink.hidden = false;
  ensureFaculty().catch((error) => {
    message.textContent = error.message;
  });
});
