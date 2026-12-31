#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { promises as fs } from "node:fs";
import path from "node:path";

import { discoverLinqPad, executeLinqPad, selectLinqPadInstallation } from "./linqpad.js";
import { defaultConnectionsFile, defaultScriptsDirectory, loadServerConfig } from "./config.js";
import { readConnections } from "./database.js";
import { listScripts, saveReusableScript } from "./scripts.js";

const config = loadServerConfig();
const server = new McpServer({ name: "linqpad-mcp", version: "0.1.0" });

async function getInstallation(configuredPath?: string, targetRuntime?: string, runtimeFallback: "strict" | "compatible" = "compatible") {
  const resolvedConfiguredPath = configuredPath ?? config.linqPadPath;
  const installations = await discoverLinqPad(resolvedConfiguredPath);
  if (!installations.length) throw new Error("LINQPad was not found. Install LINQPad from https://linqpad.net/, then configure its folder or LPRun*.exe path through LINQPAD_MCP_LINQPAD_PATH or the VS Code setting linqpadMcp.linqPadPath.");

  const selected = selectLinqPadInstallation(installations, targetRuntime, resolvedConfiguredPath);
  if (selected) {
    const exactMatch = !targetRuntime || Boolean(selectLinqPadInstallation(installations, targetRuntime));
    return { installation: selected, fallbackUsed: !exactMatch };
  }

  if (runtimeFallback === "strict") {
    throw new Error(`No discovered LINQPad version is compatible with target runtime '${targetRuntime}'. Install the matching LINQPad version, or choose compatible code syntax and a newer/older runtime scenario.`);
  }
  return { installation: installations[0], fallbackUsed: true };
}

server.registerTool("linqpad.discover", {
  title: "Discover LINQPad installations",
  description: "Scan the Windows registry and common locations for LINQPad installations.",
  inputSchema: { configuredPath: z.string().optional().describe("Optional LINQPad installation directory or semicolon-separated directories") }
}, async ({ configuredPath }) => {
  const installations = await discoverLinqPad(configuredPath);
  const response = installations.length
    ? installations
    : {
        installations: [],
        guidance: "LINQPad was not found. Install LINQPad from https://linqpad.net/, then configure its folder or LPRun*.exe path through LINQPAD_MCP_LINQPAD_PATH or the VS Code setting linqpadMcp.linqPadPath."
      };
  return { content: [{ type: "text", text: JSON.stringify(response, null, 2) }] };
});

server.registerTool("linqpad.execute", {
  title: "Execute C# with LINQPad",
  description: "Compile and execute C# code with the detected LINQPad CLI. Output and stderr are returned with exit status.",
  inputSchema: {
    code: z.string().min(1),
    kind: z.enum(["Expression", "Statements", "Program"]).default("Statements"),
    arguments: z.array(z.string()).optional(),
    connectionName: z.string().optional(),
    connectionId: z.string().optional(),
    timeoutMs: z.number().int().min(100).max(900000).default(120000),
    format: z.enum(["text", "html", "htmlfrag", "csv", "csvi"]).default("text"),
    compileOnly: z.boolean().default(false),
    nugetReferences: z.array(z.string()).optional(),
    namespaces: z.array(z.string()).optional(),
    targetRuntime: z.string().optional().describe("Target runtime such as net8.0, net6.0, or netframework4.8"),
    runtimeFallback: z.enum(["strict", "compatible"]).default("compatible"),
    linqPadPath: z.string().optional().describe("Optional explicit LINQPad installation directory or semicolon-separated directories")
  }
}, async (input) => {
  const selection = await getInstallation(input.linqPadPath, input.targetRuntime, input.runtimeFallback);
  const installation = selection.installation;
  const result = await executeLinqPad(installation, input);
  return { content: [{ type: "text", text: JSON.stringify({ targetRuntime: input.targetRuntime ?? null, runtimeFallback: input.runtimeFallback, runtimeFallbackUsed: selection.fallbackUsed, installation: { major: installation.major, lprunPath: installation.lprunPath }, ...result }, null, 2) }] };
});

server.registerTool("linqpad.scripts.list", {
  title: "List LINQPad scripts",
  description: "List .linq scripts in the configured LINQPad script directories.",
  inputSchema: { directory: z.string().optional(), search: z.string().optional() }
}, async ({ directory, search }) => {
  const root = directory ?? config.scriptsDirectory ?? defaultScriptsDirectory();
  let scripts = await listScripts(root);
  if (search) scripts = scripts.filter(file => file.toLowerCase().includes(search.toLowerCase()));
  return { content: [{ type: "text", text: JSON.stringify(scripts, null, 2) }] };
});

server.registerTool("linqpad.scripts.read", {
  title: "Read LINQPad script",
  description: "Read a LINQPad .linq script from disk.",
  inputSchema: { path: z.string().min(1) }
}, async ({ path: scriptPath }) => ({ content: [{ type: "text", text: await fs.readFile(scriptPath, "utf8") }] }));

server.registerTool("linqpad.scripts.save", {
  title: "Save reusable LINQPad script",
  description: "Save a reviewed reusable C# script with a valid LINQPad XML Header in an MCP Reusable folder under My Scripts.",
  inputSchema: {
    fileName: z.string().min(1),
    code: z.string().min(1),
    note: z.string().min(1),
    directory: z.string().optional(),
    kind: z.enum(["Expression", "Statements", "Program"]).default("Program"),
    nugetReferences: z.array(z.string()).optional(),
    namespaces: z.array(z.string()).optional(),
    connectionId: z.string().optional()
  }
}, async ({ fileName, code, note, directory, kind, nugetReferences, namespaces, connectionId }) => {
  const root = directory ?? config.scriptsDirectory ?? defaultScriptsDirectory();
  const savedPath = await saveReusableScript(root, fileName, code, note, { kind, nugetReferences, namespaces, connectionId });
  return { content: [{ type: "text", text: JSON.stringify({ savedPath }, null, 2) }] };
});

server.registerTool("linqpad.connections.list", {
  title: "List LINQPad database connections",
  description: "Read connection metadata and mark likely production connections as unsafe. Password values are never returned.",
  inputSchema: { file: z.string().optional() }
}, async ({ file }) => {
  const connectionsFile = file ?? config.connectionsFile ?? defaultConnectionsFile();
  const connections = await readConnections(connectionsFile, config.unsafeProductionHosts);
  return { content: [{ type: "text", text: JSON.stringify(connections, null, 2) }] };
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(error => { console.error(error); process.exit(1); });
