import * as vscode from "vscode";
import path from "node:path";
import fs from "node:fs";
import { execFile } from "node:child_process";

export function activate(context: vscode.ExtensionContext) {
  const configure = vscode.commands.registerCommand("linqpadMcp.configure", async () => {
    const selected = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, openLabel: "Select LINQPad Installation" });
    if (selected?.[0]) {
      await vscode.workspace.getConfiguration("linqpadMcp").update("linqPadPath", selected[0].fsPath, vscode.ConfigurationTarget.Global);
      await writeMcpConfig(context);
      vscode.window.showInformationMessage("LINQPad MCP configuration saved.");
    }
  });

  const discover = vscode.commands.registerCommand("linqpadMcp.discover", async () => {
    await writeMcpConfig(context);
    vscode.window.showInformationMessage("LINQPad MCP discovered configuration was written to .vscode/mcp.json.");
  });

  context.subscriptions.push(configure, discover);

  void (async () => {
    const config = vscode.workspace.getConfiguration("linqpadMcp");
    const configuredPath = String(config.get("linqPadPath") ?? "").trim();
    if (!configuredPath) {
      const detectedPath = await discoverLinqPadInstallation();
      if (detectedPath) {
        await config.update("linqPadPath", detectedPath, vscode.ConfigurationTarget.Global);
      }
    }
    await writeMcpConfig(context);
  })();
}

async function discoverLinqPadInstallation(): Promise<string | undefined> {
  const candidateRoots = [
    process.env.LINQPAD_MCP_LINQPAD_PATH,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "LINQPad") : undefined,
    process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, "LINQPad9") : undefined,
    process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, "LINQPad7") : undefined,
    process.env["ProgramFiles(x86)"] ? path.join(process.env["ProgramFiles(x86)"]!, "LINQPad9") : undefined,
    process.env["ProgramFiles(x86)"] ? path.join(process.env["ProgramFiles(x86)"]!, "LINQPad7") : undefined,
    "D:\\应用软件\\工具软件\\LINQPad9",
    "D:\\应用软件\\工具软件\\LINQPad7",
    "C:\\Program Files\\LINQPad9",
    "C:\\Program Files\\LINQPad7"
  ].filter((item): item is string => Boolean(item));

  for (const root of candidateRoots) {
    if (fs.existsSync(path.join(root, "LPRun9.exe")) || fs.existsSync(path.join(root, "LPRun7.exe"))) {
      return root;
    }
  }

  const powerShellScript = "$candidates=@('D:\\应用软件\\工具软件\\LINQPad9','D:\\应用软件\\工具软件\\LINQPad7','C:\\Program Files\\LINQPad9','C:\\Program Files\\LINQPad7','C:\\Program Files (x86)\\LINQPad9','C:\\Program Files (x86)\\LINQPad7'); foreach($p in $candidates){ if(Test-Path (Join-Path $p 'LPRun9.exe')){$p;break}; if(Test-Path (Join-Path $p 'LPRun7.exe')){$p;break} }";
  try {
    const result = await new Promise<string>((resolve, reject) => {
      execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", powerShellScript], { windowsHide: true }, (error, stdout) => {
        if (error) reject(error);
        else resolve(String(stdout).trim());
      });
    });
    if (result) return result;
  } catch {
    // The MCP server can perform its own discovery at startup.
  }
  return undefined;
}

async function writeMcpConfig(context: vscode.ExtensionContext): Promise<void> {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) return;

  const config = vscode.workspace.getConfiguration("linqpadMcp");
  const linqPadPath = String(config.get("linqPadPath") ?? "");
  const productionHosts = config.get<string[]>("productionHosts") ?? [];
  const serverFile = path.join(context.extensionPath, "dist", "linqpad-mcp", "server.js");
  const nodeExecutable = process.execPath;
  const vscodeDir = path.join(workspaceFolder.uri.fsPath, ".vscode");
  fs.mkdirSync(vscodeDir, { recursive: true });

  const mcpConfig = {
    servers: {
      "linqpad-mcp": {
        type: "stdio",
        command: nodeExecutable,
        args: [serverFile],
        env: {
          LINQPAD_MCP_LINQPAD_PATH: linqPadPath,
          LINQPAD_MCP_PRODUCTION_HOSTS: productionHosts.join(",")
        }
      }
    }
  };

  fs.writeFileSync(path.join(vscodeDir, "mcp.json"), JSON.stringify(mcpConfig, null, 2), "utf8");
}

export function deactivate() {}
