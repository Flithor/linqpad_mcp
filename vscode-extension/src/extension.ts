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
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs", "LINQPad") : undefined,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "LINQPad") : undefined,
    process.env.PROGRAMFILES,
    process.env["ProgramFiles(x86)"],
    "D:\\应用软件\\工具软件",
    "C:\\Program Files",
    "C:\\Program Files (x86)"
  ].filter((item): item is string => Boolean(item));

  for (const root of candidateRoots) {
    if (!fs.existsSync(root)) continue;
    const directories = fs.statSync(root).isDirectory()
      ? [root, ...fs.readdirSync(root, { withFileTypes: true })
          .filter(entry => entry.isDirectory() && /^LINQPad/i.test(entry.name))
          .map(entry => path.join(root, entry.name))]
      : [root];
    for (const directory of directories) {
      if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) continue;
      const runner = fs.readdirSync(directory).find(file => /^LPRun.*\.exe$/i.test(file));
      if (runner) return directory;
    }
  }

  const powerShellScript = "$roots=@($env:LINQPAD_MCP_LINQPAD_PATH,$env:LOCALAPPDATA+'\\Programs\\LINQPad',$env:LOCALAPPDATA+'\\LINQPad',$env:PROGRAMFILES,[Environment]::GetFolderPath('ProgramFilesX86'),'D:\\应用软件\\工具软件','C:\\Program Files','C:\\Program Files (x86)') | Where-Object { $_ } | Select-Object -Unique; foreach($root in $roots){ if(Test-Path $root){ $dirs=@($root); $dirs += Get-ChildItem -Path $root -Directory -Filter 'LINQPad*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName; foreach($dir in $dirs){ $runner=Get-ChildItem -Path $dir -File -Filter 'LPRun*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; if($runner){ $dir; break } } } }";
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
