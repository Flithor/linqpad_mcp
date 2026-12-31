import * as vscode from "vscode";
import path from "node:path";
import fs from "node:fs";

export function activate(context: vscode.ExtensionContext) {
  const output = vscode.window.createOutputChannel("LINQPad MCP");
  output.appendLine(vscode.l10n.t("LINQPad MCP provider extension activated"));
  const didChangeEmitter = new vscode.EventEmitter<void>();

  const serverDefinitionProvider: vscode.McpServerDefinitionProvider = {
    onDidChangeMcpServerDefinitions: didChangeEmitter.event,
    provideMcpServerDefinitions: () => {
      const server = createServerDefinition(context);
      output.appendLine(vscode.l10n.t("Providing MCP server definition: {command} {args}", { command: server.command, args: server.args.join(" ") }));
      return [server];
    },
    resolveMcpServerDefinition: async (server) => {
      const configuredPaths = getConfiguredPaths();
      if (!configuredPaths.length) {
        await promptForLinqPadPath(context);
      }
      if (server instanceof vscode.McpStdioServerDefinition) {
        server.env = createServerEnvironment();
      }
      return server;
    }
  };

  context.subscriptions.push(
    didChangeEmitter,
    output,
    vscode.lm.registerMcpServerDefinitionProvider("linqpadMcpProvider", serverDefinitionProvider),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration("linqpadMcp.linqPadPath") || event.affectsConfiguration("linqpadMcp.productionHosts")) {
        didChangeEmitter.fire();
      }
    })
  );

  const configure = vscode.commands.registerCommand("linqpadMcp.configure", async () => {
    const selected = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, openLabel: vscode.l10n.t("Select LINQPad Installation") });
    if (selected?.[0]) {
      const configuration = vscode.workspace.getConfiguration("linqpadMcp");
      const existing = configuration.get<string[] | string>("linqPadPath") ?? [];
      const paths = Array.isArray(existing) ? existing : existing ? existing.split(/[;,]/).map(value => value.trim()).filter(Boolean) : [];
      if (!paths.includes(selected[0].fsPath)) paths.push(selected[0].fsPath);
      await configuration.update("linqPadPath", paths, vscode.ConfigurationTarget.Global);
      didChangeEmitter.fire();
      vscode.window.showInformationMessage(vscode.l10n.t("LINQPad MCP configuration saved."));
    }
  });

  const discover = vscode.commands.registerCommand("linqpadMcp.discover", async () => {
    didChangeEmitter.fire();
    vscode.window.showInformationMessage(vscode.l10n.t("LINQPad MCP server definitions were refreshed."));
  });

  context.subscriptions.push(configure, discover);

  void (async () => {
    const config = vscode.workspace.getConfiguration("linqpadMcp");
    const configuredPaths = config.get<string[] | string>("linqPadPath") ?? [];
    const configuredPath = (Array.isArray(configuredPaths) ? configuredPaths : configuredPaths ? configuredPaths.split(/[;,]/).map(value => value.trim()).filter(Boolean) : []).join(";");
    if (!configuredPath) {
      const detectedPath = await discoverLinqPadInstallation();
      if (detectedPath) {
        await config.update("linqPadPath", [detectedPath], vscode.ConfigurationTarget.Global);
        didChangeEmitter.fire();
      }
    }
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
  return undefined;
}

async function promptForLinqPadPath(context: vscode.ExtensionContext): Promise<void> {
  const choice = await vscode.window.showQuickPick(
    [
      { label: vscode.l10n.t("Select folder"), description: vscode.l10n.t("Choose the folder containing LPRun*.exe") },
      { label: vscode.l10n.t("Enter path"), description: vscode.l10n.t("Enter a folder or an LPRun*.exe file path") },
      { label: vscode.l10n.t("Download LINQPad"), description: vscode.l10n.t("Open the official LINQPad download page") },
      { label: vscode.l10n.t("Skip"), description: vscode.l10n.t("Continue without configuring LINQPad") }
    ],
    { placeHolder: vscode.l10n.t("LINQPad was not found automatically. Configure a portable or custom installation?") }
  );
  if (!choice || choice.label === vscode.l10n.t("Skip")) return;
  if (choice.label === vscode.l10n.t("Download LINQPad")) {
    await vscode.env.openExternal(vscode.Uri.parse("https://linqpad.net/"));
    return;
  }

  let enteredPath: string | undefined;
  if (choice.label === vscode.l10n.t("Select folder")) {
    const selected = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      openLabel: vscode.l10n.t("Select LINQPad Folder")
    });
    enteredPath = selected?.[0]?.fsPath;
  } else {
    enteredPath = await vscode.window.showInputBox({
      prompt: vscode.l10n.t("Enter the LINQPad installation folder or LPRun*.exe file path"),
      placeHolder: "D:\\Tools\\LINQPadPortable"
    });
  }
  if (!enteredPath?.trim()) return;

  const normalized = enteredPath.trim().replace(/^['"]|['"]$/g, "");
  const resolvedDirectory = await resolveLinqPadDirectory(normalized);
  if (!resolvedDirectory) {
    vscode.window.showWarningMessage(vscode.l10n.t("No supported LPRun*.exe was found at the supplied location. Check the folder or executable path."));
    return;
  }

  const configuration = vscode.workspace.getConfiguration("linqpadMcp");
  const existing = configuration.get<string[] | string>("linqPadPath") ?? [];
  const paths = Array.isArray(existing) ? existing : existing ? existing.split(/[;,]/).map(value => value.trim()).filter(Boolean) : [];
  if (!paths.includes(resolvedDirectory)) paths.push(resolvedDirectory);
  await configuration.update("linqPadPath", paths, vscode.ConfigurationTarget.Global);
  vscode.window.showInformationMessage(vscode.l10n.t("LINQPad configuration saved: {path}", { path: resolvedDirectory }));
}

async function resolveLinqPadDirectory(inputPath: string): Promise<string | undefined> {
  const normalized = path.resolve(inputPath);
  let directory = normalized;
  if (fs.existsSync(normalized) && fs.statSync(normalized).isFile()) {
    if (!/^LPRun.*\.exe$/i.test(path.basename(normalized))) return undefined;
    directory = path.dirname(normalized);
  }
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) return undefined;
  const runner = fs.readdirSync(directory).find(file => /^LPRun.*\.exe$/i.test(file));
  return runner ? directory : undefined;
}

function getConfiguredPaths(): string[] {
  const configured = vscode.workspace.getConfiguration("linqpadMcp").get<string[] | string>("linqPadPath") ?? [];
  return Array.isArray(configured)
    ? configured.map(value => value.trim()).filter(Boolean)
    : configured.split(/[;,]/).map(value => value.trim()).filter(Boolean);
}

function createServerEnvironment(): Record<string, string | number | null> {
  const productionHosts = vscode.workspace.getConfiguration("linqpadMcp").get<string[]>("productionHosts") ?? [];
  return {
    LINQPAD_MCP_LINQPAD_PATH: getConfiguredPaths().join(";"),
    LINQPAD_MCP_PRODUCTION_HOSTS: productionHosts.join(",")
  };
}

function createServerDefinition(context: vscode.ExtensionContext): vscode.McpStdioServerDefinition {
  const serverFile = path.join(context.extensionPath, "dist", "linqpad-mcp", "server.js");
  return new vscode.McpStdioServerDefinition(
    "LINQPad MCP",
    process.execPath,
    [serverFile],
    createServerEnvironment(),
    "0.1.0"
  );
}

export function deactivate() {}
