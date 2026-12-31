import { homedir } from "node:os";
import path from "node:path";

export type ServerConfig = {
  linqPadPath?: string;
  connectionsFile?: string;
  scriptsDirectory?: string;
  unsafeProductionHosts?: string[];
};

export function loadServerConfig(env = process.env): ServerConfig {
  return {
    linqPadPath: env.LINQPAD_MCP_LINQPAD_PATH?.split(/[;,]/).map(value => value.trim()).filter(Boolean).join(";"),
    connectionsFile: env.LINQPAD_MCP_CONNECTIONS_FILE,
    scriptsDirectory: env.LINQPAD_MCP_SCRIPTS_DIRECTORY,
    unsafeProductionHosts: env.LINQPAD_MCP_PRODUCTION_HOSTS?.split(",").map(v => v.trim()).filter(Boolean)
  };
}

export function defaultConnectionsFile(): string {
  return path.join(homedir(), "AppData", "Roaming", "LINQPad", "ConnectionsV2.xml");
}

export function defaultScriptsDirectory(): string {
  return path.join(homedir(), "Documents", "LINQPad Queries", "MCP Reusable");
}
