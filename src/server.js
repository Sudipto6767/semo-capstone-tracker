require("dotenv").config();

const { createApp } = require("./app");
const ProjectRepository = require("./projectRepository");

const PORT = Number(process.env.PORT) || 3000;
const repository = new ProjectRepository();
const app = createApp(repository);

const server = app.listen(PORT, () => {
  console.log(`SEMO Capstone Project Tracker running at http://localhost:${PORT}`);
});

function shutdown() {
  server.close(() => {
    repository.close();
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
