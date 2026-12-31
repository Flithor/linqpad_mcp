import { describe, expect, it } from "vitest";
import path from "node:path";
import { promises as fs } from "node:fs";
import os from "node:os";
import { readConnections } from "../src/database.js";
import { discoverLinqPad, selectLinqPadInstallation } from "../src/linqpad.js";
import { saveReusableScript } from "../src/scripts.js";

describe("LINQPad discovery", () => {
  it("finds an arbitrary LPRun executable in a configured directory", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "linqpad-install-"));
    try {
      await fs.writeFile(path.join(directory, "LPRun10-x64.exe"), "", "utf8");
      const installations = await discoverLinqPad(directory);
      expect(installations).toEqual(expect.arrayContaining([
        expect.objectContaining({ major: 10, executableName: "LPRun10-x64.exe", installPath: directory })
      ]));
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  it("accepts a direct LPRun executable path", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "linqpad-executable-"));
    const executable = path.join(directory, "LPRun11.exe");
    try {
      await fs.writeFile(executable, "", "utf8");
      const installations = await discoverLinqPad(executable);
      expect(installations).toEqual(expect.arrayContaining([
        expect.objectContaining({ major: 11, executableName: "LPRun11.exe", installPath: directory })
      ]));
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  it("does not fall back to global discovery when a configured path is missing", async () => {
    const missingDirectory = path.join(os.tmpdir(), `linqpad-missing-${Date.now()}`);
    const installations = await discoverLinqPad(missingDirectory);
    expect(installations).toEqual([]);
  });

});

describe("LINQPad runtime selection", () => {
  const installations = [
    { major: 9, version: "9.x", installPath: "C:\\LINQPad9", lprunPath: "C:\\LINQPad9\\LPRun9.exe", executableName: "LPRun9.exe" },
    { major: 7, version: "7.x", installPath: "C:\\LINQPad7", lprunPath: "C:\\LINQPad7\\LPRun7.exe", executableName: "LPRun7.exe" },
    { major: 5, version: "5.x", installPath: "C:\\LINQPad5", lprunPath: "C:\\LINQPad5\\LPRun5.exe", executableName: "LPRun5.exe" }
  ];

  it("selects a framework-era runner for netframework targets", () => {
    expect(selectLinqPadInstallation(installations, "netframework4.8")?.major).toBe(5);
  });

  it("selects a sufficiently new runner for modern .NET targets", () => {
    expect(selectLinqPadInstallation(installations, "net8.0")?.major).toBe(9);
  });

  it("reports no match when no runner is sufficiently new", () => {
    expect(selectLinqPadInstallation([installations[1]], "net10.0")).toBeUndefined();
  });
});

describe("reusable script connection header", () => {
  it("writes the default connection ID without credentials", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "linqpad-script-"));
    try {
      const savedPath = await saveReusableScript(directory, "Connection Probe", "void Main() {}", "Uses a default connection.", {
        connectionId: "52f93e64-1180-4425-8efd-7decc3323313"
      });
      const content = await fs.readFile(savedPath, "utf8");
      expect(content).toContain("<Connection>");
      expect(content).toContain("<ID>52f93e64-1180-4425-8efd-7decc3323313</ID>");
      expect(content).not.toContain("<Password>");
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});

describe("database production guard", () => {
  it("reads connection metadata without preserving password fields", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "linqpad-connections-"));
    const file = path.join(directory, "ConnectionsV2.xml");
    try {
      await fs.writeFile(file, `<Connections><Connection><ID>dev-1</ID><DisplayName>Development</DisplayName><Server>127.0.0.1</Server><Database>app</Database><UserName>appuser</UserName><Password>encrypted-secret</Password><Provider>MySql</Provider></Connection></Connections>`, "utf8");
      const connections = await readConnections(file);
      expect(connections).toHaveLength(1);
      expect(Object.keys(connections[0]).some(key => /password|credential|secret/i.test(key))).toBe(false);
      expect(JSON.stringify(connections)).not.toContain("encrypted-secret");
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
