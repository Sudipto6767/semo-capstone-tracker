const express = require("express");
const path = require("path");

function createApp(projectRepository) {
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "index.html"));
  });

  app.locals.projectRepository = projectRepository;
  return app;
}

module.exports = { createApp };
