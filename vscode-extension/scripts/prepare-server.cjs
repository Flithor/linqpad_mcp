const fs = require("node:fs");
const path = require("node:path");

const extensionRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(extensionRoot, "..");

function copyTree(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) fs.copyFileSync(from, to);
  }
}

const destination = path.join(extensionRoot, "dist", "linqpad-mcp");
fs.rmSync(destination, { recursive: true, force: true });
copyTree(path.join(workspaceRoot, "dist"), destination);
fs.writeFileSync(path.join(destination, "package.json"), JSON.stringify({ type: "module" }, null, 2), "utf8");
