const form = document.querySelector("#signin-form");
const message = document.querySelector("#signin-message");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = new FormData(form);
  const response = await fetch("/api/signin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: data.get("username"),
      password: data.get("password"),
    }),
  });

  const result = await response.json();
  if (!response.ok) {
    message.textContent = result.error || "Sign-in failed.";
    return;
  }

  window.location.href = "/add-project.html";
});
