# LINQPad MCP Deployment Agent Guide

## Purpose

This repository contains:

- An MCP server that executes C# through the local LINQPad command-line runner.
- A VS Code extension that generates a workspace MCP configuration and launches the bundled server.
- Linux/Windows-neutral source code with Windows-specific LINQPad discovery and execution behavior.

## Deployment Environment

### Required

- Windows for LINQPad discovery and execution.
- Node.js 22 or later.
- Any supported LINQPad installation with an `LPRun*.exe` command-line runner available. LINQPad 7 or newer is recommended.
- VS Code 1.95 or later for extension deployment.
- Network access only if dependencies must be downloaded during build or packaging.

### Security Requirements

Before deployment:

- Do not enable LINQPad MCP for untrusted workspaces.
- Do not grant arbitrary C# execution access to untrusted users.
- Configure known production hosts through `LINQPAD_MCP_PRODUCTION_HOSTS`.
- Treat the LINQPad connection XML file as sensitive, even though this server does not return password fields.
- Do not add password extraction, credential serialization, or credential upload tools.
- Use the MCP server only for local development or approved test environments.

The current server does not decrypt LINQPad passwords and does not expose password fields or credential-bearing connection strings.

## Option A: Deploy the VS Code Extension from a VSIX

### 1. Build and package

Run from the repository root:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd --prefix vscode-extension install
npm.cmd --prefix vscode-extension run package
```

The standard package script performs:

1. Building the MCP server.
2. Copying `dist` into `vscode-extension/dist/linqpad-mcp`.
3. Building the VS Code extension.
4. Optionally creating `linqpad-mcp-vscode-0.1.0.vsix` locally. VSIX packages are build artifacts and must not be committed to Git.

### 2. Install the VSIX

Use one of these methods:

- In VS Code: `Extensions: Install from VSIX...`, then select the generated VSIX.
- From the command line:

```powershell
code --install-extension .\vscode-extension\linqpad-mcp-vscode-0.1.0.vsix
```

The VSIX must contain:

- `extension/dist/extension.js`
- `extension/dist/linqpad-mcp/server.js`
- `extension/package.json`

### 3. Configure a workspace

Open a workspace in VS Code, then run:

- `LINQPad MCP: Discover Installation`, or
- `LINQPad MCP: Configure` to select the LINQPad installation folder.

The extension writes `.vscode/mcp.json` with this structure:

```json
{
  "servers": {
    "linqpad-mcp": {
      "type": "stdio",
      "command": "<VS Code Node executable>",
      "args": ["<extension path>/dist/linqpad-mcp/server.js"],
      "env": {
        "LINQPAD_MCP_LINQPAD_PATH": "<LINQPad installation directory>",
        "LINQPAD_MCP_PRODUCTION_HOSTS": "host1,host2"
      }
    }
  }
}
```

Do not commit real production host names or sensitive workspace configuration unless approved by the organization.

### 4. Verify in VS Code

After installation:

1. Open the Command Palette.
2. Run `LINQPad MCP: Discover Installation`.
3. Confirm `.vscode/mcp.json` exists.
4. Open VS Code MCP configuration or chat tools and verify `linqpad-mcp` is available.
5. Test `linqpad.discover` first.
6. Test `linqpad.connections.list` against a non-production connection file.

## Option B: Run the MCP Server from Source

### 1. Install and build

```powershell
npm.cmd install
npm.cmd run build
npm.cmd test
```

The main executable is:

```text
D:\working-directory\linqpad_mcp\dist\server.js
```

### 2. Configure environment variables

| Variable | Purpose |
|---|---|
| `LINQPAD_MCP_LINQPAD_PATH` | Optional explicit LINQPad installation directory |
| `LINQPAD_MCP_CONNECTIONS_FILE` | Optional alternate `ConnectionsV2.xml` path |
| `LINQPAD_MCP_SCRIPTS_DIRECTORY` | Optional reusable `.linq` script directory |
| `LINQPAD_MCP_PRODUCTION_HOSTS` | Comma-separated production host names or addresses |

Example:

```powershell
$env:LINQPAD_MCP_LINQPAD_PATH = "C:\Program Files\LINQPad"
$env:LINQPAD_MCP_CONNECTIONS_FILE = "$env:APPDATA\LINQPad\ConnectionsV2.xml"
$env:LINQPAD_MCP_SCRIPTS_DIRECTORY = "$env:USERPROFILE\Documents\LINQPad Queries\MCP Reusable"
$env:LINQPAD_MCP_PRODUCTION_HOSTS = "sql-prod01.example.com,sql-prod02.example.com"
node .\dist\server.js
```

The server uses stdio. Do not start it as a web service.

### 3. Configure an MCP host

Example VS Code MCP configuration:

```json
{
  "servers": {
    "linqpad-mcp": {
      "type": "stdio",
      "command": "node",
      "args": ["D:/working-directory/linqpad_mcp/dist/server.js"],
      "env": {
        "LINQPAD_MCP_LINQPAD_PATH": "C:/Program Files/LINQPad",
        "LINQPAD_MCP_PRODUCTION_HOSTS": "sql-prod01.example.com"
      }
    }
  }
}
```

Use absolute paths when configuring the server outside a VS Code workspace.

## Available MCP Tools

- `linqpad.discover`: Finds LINQPad installations.
- `linqpad.execute`: Compiles and executes caller-provided C# with LINQPad. Pass `targetRuntime` and `runtimeFallback` when runtime compatibility matters.
- `linqpad.scripts.list`: Lists `.linq` scripts.
- `linqpad.scripts.read`: Reads a script from disk.
- `linqpad.scripts.save`: Saves a reusable script.
- `linqpad.connections.list`: Reads connection metadata and removes password data.

Do not assume `linqpad.execute` is a read-only operation. C# scripts can access local files, databases, processes, and networks according to the permissions of the current Windows user.

## Runtime Selection

Before calling `linqpad.execute`, determine the intended runtime from `*.csproj`, `Directory.Build.props`, `global.json`, repository configuration, or the user's explicit request. Pass `targetRuntime` using values such as `net10.0`, `net9.0`, `net8.0`, `net6.0`, or `netframework4.8`.

If no discovered LINQPad matches the target runtime:

1. Ask whether to install the matching LINQPad version.
2. Offer upgrading the code to a runtime supported by the newest discovered LINQPad.
3. Offer downgrading the code to a runtime supported by the oldest discovered LINQPad.

If the user does not answer or autonomous iteration is enabled, use `runtimeFallback: "compatible"`. Continue with the closest available LINQPad, use C# syntax and APIs supported by the target runtime, and report that exact-runtime compatibility was not established. Use `runtimeFallback: "strict"` only when exact runtime compatibility is mandatory.

## Pre-Deployment Verification

Run:

```powershell
npm.cmd test
npm.cmd run build
npm.cmd --prefix vscode-extension run build
```

Also verify:

```powershell
Select-String -Path .\src\*.ts -Pattern 'decryptWindowsPassword|ProtectedData|linqpad\.connections\.connectionString|includePassword|Password='
```

A clean deployment should produce no matches.

## Troubleshooting

### LINQPad is not detected

- Confirm a supported `LPRun*.exe` exists in the selected directory.
- Set `LINQPAD_MCP_LINQPAD_PATH` explicitly.
- Run `linqpad.discover` and inspect the returned installation paths.

### MCP server does not start

- Confirm Node.js is installed and available.
- Confirm `dist/server.js` exists.
- Rebuild with `npm.cmd run build`.
- Reopen the VS Code workspace after changing `.vscode/mcp.json`.

### Connection metadata is denied

- The server rejects connections with production markers such as `prod` or `production`.
- The server rejects unspecified hosts.
- The server rejects hosts configured through `LINQPAD_MCP_PRODUCTION_HOSTS`.

### VSIX packaging fails

- Run the build from the repository root.
- Run `npm.cmd --prefix vscode-extension install`.
- Use `npm.cmd --prefix vscode-extension run package`.
- If the VSIX is created in `vscode-extension/`, verify that it contains `dist/linqpad-mcp/server.js`.

## Agent Rules for Future Deployments

1. Rebuild the source before every release.
2. Package the VSIX only after tests pass.
3. Inspect the VSIX for password extraction or credential upload symbols.
4. Do not add credential-bearing MCP tools without a security review.
5. Do not commit `.vscode/mcp.json` if it contains organization-specific paths or host names.
6. Keep LINQPad execution limited to approved non-production scenarios by default.
