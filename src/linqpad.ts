import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

export type LinqPadInstallation = {
  major: number;
  version: string;
  installPath: string;
  lprunPath: string;
  executableName: string;
};

async function exists(filePath: string): Promise<boolean> {
  try { await fs.access(filePath); return true; } catch { return false; }
}

function parseMajor(value: string): number {
  const match = value.match(/(\d+)\.(\d+)/);
  return match ? Number(match[1]) : 0;
}

function candidateName(major: number, arm64 = false, x64 = false): string[] {
  const names = arm64 ? [`LPRun${major}-arm64.exe`, `LPRun${major}.exe`] : x64 ? [`LPRun${major}-x64.exe`, `LPRun${major}.exe`] : [`LPRun${major}.exe`, `lprun${major}.exe`];
  return names;
}

async function findAnyLprun(directory: string, hintMajor = 0): Promise<{ major: number; version: string; lprunPath: string; executableName: string } | undefined> {
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch { return undefined; }
  const runners = entries
    .filter(entry => entry.isFile() && /^lprun.*\.exe$/i.test(entry.name))
    .sort((a, b) => b.name.localeCompare(a.name));
  for (const entry of runners) {
    const match = entry.name.match(/^LPRun(\d+)?(?:-(arm64|x64))?\.exe$/i);
    if (!match) continue;
    const major = match[1] ? Number(match[1]) : hintMajor;
    if (!major && !hintMajor) continue;
    return {
      major: major || hintMajor,
      version: major ? `${major}.x` : "unknown",
      lprunPath: path.join(directory, entry.name),
      executableName: entry.name
    };
  }
  return undefined;
}

export async function discoverLinqPad(configuredPath?: string): Promise<LinqPadInstallation[]> {
  const found = new Map<string, LinqPadInstallation>();

  const add = async (installPath: string, hintMajor?: number) => {
    if (!installPath) return;
    const normalized = path.resolve(installPath.trim().replace(/"/g, ""));
    if (!(await exists(normalized))) return;
    const folderMajor = normalized.match(/LINQPad(\d+)/i)?.[1] ? Number(normalized.match(/LINQPad(\d+)/i)![1]) : 0;
    const major = hintMajor ?? folderMajor;

    if (major) {
      for (const executableName of candidateName(major)) {
        const lprunPath = path.join(normalized, executableName);
        if (await exists(lprunPath)) {
          found.set(normalized.toLowerCase(), { major, version: `${major}.x`, installPath: normalized, lprunPath, executableName });
          return;
        }
      }
    }

    const runner = await findAnyLprun(normalized, major || folderMajor);
    if (runner) {
      found.set(normalized.toLowerCase(), { ...runner, installPath: normalized });
    }
  };

  const explicitPath = configuredPath?.trim();
  if (explicitPath) {
    for (const configuredDirectory of explicitPath!.split(/[;,]/).map(value => value.trim()).filter(Boolean)) {
      const normalizedInput = path.resolve(configuredDirectory.trim().replace(/"/g, ""));
      let directory = normalizedInput;
      try {
        if ((await fs.stat(normalizedInput)).isFile() && /^LPRun.*\.exe$/i.test(path.basename(normalizedInput))) {
          directory = path.dirname(normalizedInput);
        }
      } catch {
        // An explicit path that does not exist is not replaced by a global scan.
      }
      await add(directory);
    }
    return [...found.values()].sort((a, b) => b.major - a.major);
  }

  const registryRoots = [
    "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"
  ];
  for (const root of registryRoots) {
    await new Promise<void>((resolve) => {
      execFile("reg.exe", ["query", root, "/s", "/f", "LINQPad"], { windowsHide: true, maxBuffer: 1024 * 1024 }, async (_error, stdout) => {
        const lines = stdout.split(/\r?\n/);
        let installPath = "";
        let displayName = "";
        for (const line of lines) {
          if (/DisplayName/i.test(line)) displayName = line.split(/\s{2,}/).pop() ?? "";
          if (/InstallLocation/i.test(line)) installPath = line.replace(/^.*REG_SZ\s*/, "").trim();
          if (installPath && displayName) {
            const majorMatch = displayName.match(/LINQPad\s*(\d+)/i);
            await add(installPath, majorMatch ? Number(majorMatch[1]) : parseMajor(displayName));
            installPath = "";
            displayName = "";
          }
        }
        resolve();
      });
    });
  }

  const commonRoots = [
    path.join(homedir(), "AppData", "Local", "Programs", "LINQPad"),
    path.join(homedir(), "AppData", "Local", "Programs"),
    "D:\\应用软件\\工具软件",
    "C:\\Program Files",
    "C:\\Program Files (x86)"
  ];
  for (const root of commonRoots) {
    await add(root);
    let entries: import("node:fs").Dirent[] = [];
    try { entries = await fs.readdir(root, { withFileTypes: true }); } catch { entries = []; }
    for (const entry of entries) {
      if (entry.isDirectory() && /^LINQPad/i.test(entry.name)) await add(path.join(root, entry.name));
    }
  }

  return [...found.values()].sort((a, b) => b.major - a.major);
}

export type RuntimeFallback = "strict" | "compatible";

export type ExecuteOptions = {
  code: string;
  kind?: "Expression" | "Statements" | "Program";
  arguments?: string[];
  connectionName?: string;
  connectionId?: string;
  timeoutMs?: number;
  format?: "text" | "html" | "htmlfrag" | "csv" | "csvi";
  compileOnly?: boolean;
  nugetReferences?: string[];
  namespaces?: string[];
  targetRuntime?: string;
  runtimeFallback?: RuntimeFallback;
  linqPadPath?: string;
};

export function selectLinqPadInstallation(
  installations: LinqPadInstallation[],
  targetRuntime?: string,
  preferredPath?: string
): LinqPadInstallation | undefined {
  if (preferredPath?.trim()) {
    const preferredDirectories = preferredPath.split(/[;,]/).map(value => value.trim()).filter(Boolean).map(value => {
      const normalized = path.resolve(value.replace(/"/g, ""));
      return /^LPRun.*\.exe$/i.test(path.basename(normalized)) ? path.dirname(normalized) : normalized;
    });
    for (const directory of preferredDirectories) {
      const normalized = path.resolve(directory.replace(/"/g, "")).toLowerCase();
      const preferred = installations.find(item => item.installPath.toLowerCase() === normalized);
      if (preferred && !targetRuntime?.trim()) return preferred;
    }
  }

  if (!targetRuntime?.trim()) {
    if (preferredPath?.trim()) {
      const preferredDirectories = preferredPath.split(/[;,]/).map(value => value.trim()).filter(Boolean).map(value => {
        const normalized = path.resolve(value.replace(/"/g, ""));
        return /^LPRun.*\.exe$/i.test(path.basename(normalized)) ? path.dirname(normalized) : normalized;
      });
      for (const directory of preferredDirectories) {
        const normalized = path.resolve(directory.replace(/"/g, "")).toLowerCase();
        const preferred = installations.find(item => item.installPath.toLowerCase() === normalized);
        if (preferred) return preferred;
      }
    }
    return installations[0];
  }
  const runtime = targetRuntime.trim().toLowerCase();

  if (runtime.includes("netframework") || /^\.net\s*framework|^net4/.test(runtime)) {
    const frameworkMatch = [...installations].sort((a, b) => b.major - a.major).find(item => item.major <= 6);
    if (frameworkMatch) return frameworkMatch;
  }

  const netMatch = runtime.match(/(?:net|\.net)([0-9]+)(?:\.([0-9]+))?/i);
  if (netMatch) {
    const major = Number(netMatch[1]);
    if (major >= 6) {
      const minimumLinqPadMajor = major === 6 || major === 7 ? 7 : major;
      return [...installations]
        .filter(item => item.major >= minimumLinqPadMajor)
        .sort((a, b) => b.major - a.major)[0];
    }
  }

  return undefined;
}

export async function executeLinqPad(installation: LinqPadInstallation, options: ExecuteOptions): Promise<{ exitCode: number; stdout: string; stderr: string; durationMs: number }> {
  const workDir = await fs.mkdtemp(path.join(tmpdir(), "linqpad-mcp-"));
  const scriptPath = path.join(workDir, "script.linq");
  const kind = options.kind ?? "Statements";
  const code = options.code;
  const nugetReferences = (options.nugetReferences ?? []).map(item => `  <NuGetReference>${escapeXml(item)}</NuGetReference>`).join("\n");
  const namespaces = (options.namespaces ?? []).map(item => `  <Namespace>${escapeXml(item)}</Namespace>`).join("\n");
  const connection = options.connectionId?.trim()
    ? `  <Connection>\n    <ID>${escapeXml(options.connectionId.trim())}</ID>\n  </Connection>`
    : "";
  const headerBody = [connection, nugetReferences, namespaces].filter(Boolean).join("\n");
  const header = headerBody ? `<Query Kind="${kind}">\n${headerBody}\n</Query>` : `<Query Kind="${kind}" />`;
  await fs.writeFile(scriptPath, `${header}\n${code}`, "utf8");

  const args: string[] = [`-format=${options.format ?? "text"}`];
  if (options.compileOnly) args.push("-compileonly");
  if (options.connectionName) args.push(`-cxname=${options.connectionName}`);
  args.push(scriptPath);
  if (options.arguments) args.push(...options.arguments);

  const legacyArgs: string[] = [scriptPath, `-format=${options.format ?? "text"}`];
  if (options.compileOnly) legacyArgs.push("-compileonly");
  if (options.connectionName) legacyArgs.push(`-cxname=${options.connectionName}`);
  if (options.arguments) legacyArgs.push(...options.arguments);

  const start = Date.now();
  try {
    let result = await runProcess(installation.lprunPath, args, options.timeoutMs ?? 120000);
    const looksLikeSwitchMismatch = /unrecognized|unknown option|invalid option|not a valid option|argument/i.test(`${result.stdout}\n${result.stderr}`);
    if (result.exitCode !== 0 && installation.major < 7 && looksLikeSwitchMismatch) {
      result = await runProcess(installation.lprunPath, legacyArgs, options.timeoutMs ?? 120000);
    }
    return { ...result, durationMs: Date.now() - start };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function runProcess(executable: string, args: string[], timeoutMs: number): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(executable, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error && (error as NodeJS.ErrnoException).code === "ETIMEDOUT") {
        reject(new Error(`LINQPad execution timed out after ${timeoutMs} ms`));
        return;
      }
      resolve({ exitCode: typeof error?.code === "number" ? error.code : error ? 1 : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}
