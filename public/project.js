const details = document.querySelector("#project-details");
const success = document.querySelector("#success-message");
const projectId = new URLSearchParams(window.location.search).get("id");
const addProjectLink = document.querySelector("#add-project-link");
const signinLink = document.querySelector("#signin-link");
const signoutButton = document.querySelector("#signout-button");

async function updateNavigation() {
  const response = await fetch("/api/session");
  if (!response.ok) throw new Error("Could not check the current session.");
  const session = await response.json();
  const isFaculty = session.authenticated && session.role === "faculty";
  addProjectLink.hidden = !isFaculty;
  signinLink.hidden = isFaculty;
  signoutButton.hidden = !isFaculty;
}

async function loadProject() {
  if (new URLSearchParams(window.location.search).has("saved")) {
    success.textContent = "Project added";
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
  ];

  for (const [label, value] of fields) {
    const section = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    section.append(strong, document.createTextNode(value));
    details.append(section);
  }
}

signoutButton.addEventListener("click", async () => {
  await fetch("/api/signout", { method: "POST" });
  window.location.href = "/signin.html";
});

updateNavigation();
loadProject();
