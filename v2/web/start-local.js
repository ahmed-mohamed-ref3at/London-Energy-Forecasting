const { spawn } = require("child_process");

const backend = spawn("npm", ["run", "start:analytics"], {
  cwd: "backend",
  shell: true,
  stdio: "inherit"
});

const frontend = spawn("npm", ["run", "dev", "--", "--host", "0.0.0.0"], {
  cwd: "frontend",
  shell: true,
  stdio: "inherit"
});

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
