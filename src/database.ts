import { promises as fs } from "node:fs";
import { XMLParser } from "fast-xml-parser";

export type LinqPadConnection = {
  id: string;
  name: string;
  server?: string;
  database?: string;
  userName?: string;
  provider?: string;
  port?: string;
  safe: boolean;
  reason: string;
};

function text(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  return typeof value === "object" ? undefined : String(value).trim() || undefined;
}

function productionRisk(connection: LinqPadConnection, extraHosts: string[] = []): { safe: boolean; reason: string } {
  const haystack = `${connection.name} ${connection.server ?? ""} ${connection.database ?? ""}`.toLowerCase();
  if (/(^|[^a-z])(prod|production)([^a-z]|$)/i.test(haystack)) return { safe: false, reason: "Name or server indicates production." };
  if (extraHosts.some(host => haystack.includes(host.toLowerCase()))) return { safe: false, reason: "Host is explicitly configured as production." };
  const server = (connection.server ?? "").toLowerCase();
  if (!server) return { safe: false, reason: "Server is unspecified; access is denied by default." };
  if (/\\|\b(?:0\.0\.0\.0|::1)\b/.test(server)) return { safe: false, reason: "Host type requires explicit review." };
  return { safe: true, reason: "No production marker detected; review before use." };
}

export async function readConnections(filePath: string, extraHosts: string[] = []): Promise<LinqPadConnection[]> {
  const xml = await fs.readFile(filePath, "utf8");
  const parsed = new XMLParser({ ignoreAttributes: false }).parse(xml);
  const list = parsed?.Connections?.Connection;
  const items = Array.isArray(list) ? list : list ? [list] : [];
  return items.map((item: Record<string, unknown>) => {
    const driverData = (item.DriverData ?? {}) as Record<string, unknown>;
    const connection: LinqPadConnection = {
      id: text(item.ID) ?? "",
      name: text(item.DisplayName) ?? text(item.Name) ?? text(item.Database) ?? text(item.ID) ?? "Unnamed",
      server: text(item.Server),
      database: text(item.Database),
      userName: text(item.UserName),
      provider: text(item.Provider) ?? text(item.EFProvider) ?? text(item.Driver),
      port: text(driverData.Port),
      safe: false,
      reason: ""
    };
    const risk = productionRisk(connection, extraHosts);
    connection.safe = risk.safe;
    connection.reason = risk.reason;
    return connection;
  });
}
