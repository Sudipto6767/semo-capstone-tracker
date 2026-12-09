const details = document.querySelector("#project-details");
const success = document.querySelector("#success-message");
const projectId = new URLSearchParams(window.location.search).get("id");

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

document.querySelector("#signout-button").addEventListener("click", async () => {
  await fetch("/api/signout", { method: "POST" });
  window.location.href = "/signin.html";
});

loadProject();
