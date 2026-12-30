import { promises as fs } from "node:fs";
import path from "node:path";

export async function listScripts(directory: string, recursive = true): Promise<string[]> {
  const results: string[] = [];
  async function walk(folder: string) {
    let entries;
    try { entries = await fs.readdir(folder, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory() && recursive) await walk(full);
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".linq")) results.push(full);
    }
  }
  await walk(directory);
  return results.sort((a, b) => a.localeCompare(b));
}

export type SaveReusableScriptOptions = {
  kind?: "Expression" | "Statements" | "Program";
  nugetReferences?: string[];
  namespaces?: string[];
  connectionId?: string;
};

export async function saveReusableScript(directory: string, fileName: string, code: string, note: string, options: SaveReusableScriptOptions = {}): Promise<string> {
  const safeName = fileName.replace(/[^a-zA-Z0-9_. -]/g, "-").replace(/\.linq$/i, "") + ".linq";
  await fs.mkdir(directory, { recursive: true });
  const destination = path.join(directory, safeName);
  const kind = options.kind ?? "Program";
  const nugetReferences = (options.nugetReferences ?? []).map(item => `  <NuGetReference>${escapeXml(item)}</NuGetReference>`).join("\n");
  const namespaces = (options.namespaces ?? []).map(item => `  <Namespace>${escapeXml(item)}</Namespace>`).join("\n");
  const connection = options.connectionId?.trim()
    ? `  <Connection>\n    <ID>${escapeXml(options.connectionId.trim())}</ID>\n  </Connection>`
    : "";
  const headerBody = [
    connection,
    `  <Remarks>${escapeXml(note)}</Remarks>`,
    nugetReferences,
    namespaces
  ].filter(Boolean).join("\n");
  const header = `<Query Kind="${kind}">\n${headerBody}\n</Query>`;
  await fs.writeFile(destination, `${header}\n${code}`, "utf8");
  return destination;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
