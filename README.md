# LINQPad MCP for VS Code | LINQPad MCP VS Code 扩展

[中文](#中文) | [English](#english)

## 中文

### 项目简介

LINQPad MCP 是一个面向 VS Code 的本地 MCP Server 与 VS Code 扩展，用于发现、读取和执行 LINQPad 资源。它可以把 LINQPad 的脚本、数据库连接元数据和 C# 运行能力接入支持 MCP 的 VS Code Agent 工作流。

### 数据库连接前置条件

**使用数据库操作前，应先在 LINQPad 客户端中创建并保存所需的数据库连接。** 本 MCP 不提供数据库连接的直接配置入口，也不会在 VS Code 中新增、修改或保存数据库连接。

`linqpad.execute` 使用脚本指定或 LINQPad 当前上下文中的连接执行数据库操作；在执行前，请先确认目标连接已在 LINQPad 中配置，并且不是生产数据库。

执行数据库或普通 C# 验证前，应明确目标运行时，例如 `net8.0`、`net6.0` 或 `netframework4.8`，并传入 `targetRuntime`。若没有兼容的 LINQPad，Agent 应询问用户选择：安装匹配版本、升级代码以匹配较新运行时，或降级代码以匹配较旧运行时。若用户跳过回答或处于连续自主迭代模式，应使用 `runtimeFallback: "compatible"`，继续采用已安装环境中兼容的方案，并将 C# 语法限制在目标运行时支持的语言版本内。

### 初衷

Agent 在测试代码时，经常会尝试创建临时编译项目和临时代码来验证逻辑，但 MSBuild 效率较慢，而且还需要额外抓取命令行输出。相比之下，LINQPad 非常适合快速、灵活地验证小型 C# 代码逻辑。

由于每次都要告诉 Agent 调用 LINQPad 进行验证比较麻烦，因此用 GitHub Copilot 搓了这个 MCP Server，让 Agent 能直接发现并调用本机 LINQPad，在小型代码验证场景中减少临时项目创建、构建等待和输出解析的成本。

最初的主要目标包括：

- 通过本地命令行运行 LINQPad C# 脚本。
- 管理可复用的 `.linq` 脚本。
- 读取数据库连接元数据，而不读取、解密或返回密码。
- 为生产环境数据库连接提供启发式拒绝机制。
- 在 VS Code 中自动生成 `.vscode/mcp.json` 配置。

### 功能

- `linqpad.discover`：发现本机任意受支持版本的 LINQPad 安装位置；推荐 LINQPad 7 或更高版本。
- `linqpad.execute`：通过 LINQPad CLI 编译并执行 C#；支持传入 `targetRuntime` 和 `runtimeFallback`，明确目标 .NET 或 .NET Framework 运行时。
- `linqpad.scripts.list`：列出 LINQPad 脚本。
- `linqpad.scripts.read`：读取 `.linq` 脚本。
- `linqpad.scripts.save`：保存可复用脚本及可选连接 ID。
- `linqpad.connections.list`：读取脱敏后的数据库连接元数据。

本项目不会解密 LINQPad 密码，不会构造包含明文密码的连接字符串，也不会上传数据库凭据。

### 建设方式

这个项目由 **GitHub Copilot** 辅助搓出来的，从需求梳理、代码实现到安全收紧和 VSIX 打包，全程主要在约 **10 分钟**内完成。

它是一个实验性项目，部署前必须让 Agent 按下面的提示逐步审查和修复。

### 交给 Agent 的提示词

```text
请在部署前逐步审查这个仓库，不要跳过安全核验：

1. 检查所有源码、依赖和打包脚本，确认没有密码解密、数据库密码读取、明文凭据返回、凭据上传或隐藏外发逻辑。
2. 对照当前使用的 VS Code 与 MCP API，逐项检查 VS Code 版本兼容性、extension activation、commands、workspace configuration、stdio MCP 配置和 VSIX 打包方式。
3. 如果发现兼容性问题、过时 API、打包问题或安全风险，先修复，再重新构建、测试并打包。
4. 检查本机是否已安装 LINQPad。若没有，请下载并安装合适的 LINQPad 版本，推荐 LINQPad 7 或更高版本；若已安装，定位任意受支持的 `LPRun*.exe`。
   同时确认数据库连接已在 LINQPad 客户端中配置并保存。本 MCP 不提供数据库连接配置入口。
5. 运行构建、测试、VSIX 打包和包内容核验；确认 dist、.vscode/mcp.json 和 VSIX 中只包含预期内容。
6. 部署到当前本机的 VS Code，安装或更新扩展，并通过 LINQPad MCP: Discover Installation 完成配置。
7. 部署后逐项验证 MCP 工具：linqpad.discover、linqpad.scripts.list、linqpad.connections.list；不要测试生产数据库。
8. 最后给出审查结论、修改内容、部署结果和仍存在的风险；未完成的步骤不要静默跳过。
```

### 快速部署

在仓库根目录执行：

```powershell
npm.cmd install
npm.cmd run build
npm.cmd test
npm.cmd --prefix vscode-extension install
npm.cmd --prefix vscode-extension run package
code --install-extension .\vscode-extension\linqpad-mcp-vscode-0.1.0.vsix
```

部署后在 VS Code 中运行：

- `LINQPad MCP: Discover Installation`
- `LINQPad MCP: Configure`

详细部署说明见 [Agent.md](Agent.md)。

## English

### Overview

LINQPad MCP is a local MCP server and VS Code extension for discovering, reading, and executing LINQPad resources. It connects LINQPad scripts, database connection metadata, and C# execution capabilities to MCP-enabled VS Code agent workflows.

### Database Connection Prerequisite

**Before running database operations, configure and save the required database connection in the LINQPad client.** This MCP does not provide a direct database connection configuration interface and does not create, modify, or save database connections from VS Code.

`linqpad.execute` uses the connection selected by the script or by LINQPad's current context. Before database execution, verify that the target connection is already configured in LINQPad and is not a production database.

Before database or ordinary C# validation, declare the target runtime explicitly, such as `net8.0`, `net6.0`, or `netframework4.8`, through `targetRuntime`. If no compatible LINQPad is available, the Agent should ask whether to install the matching LINQPad version, upgrade the code to a newer runtime, or downgrade the code to an older runtime. If the user skips the question or uses unattended/continuous iteration, use `runtimeFallback: "compatible"` and keep C# syntax within the target runtime's supported language level.

### Motivation

When agents test code, they often create temporary compilation projects and temporary source files. MSBuild can be slow for this purpose, and the agent also has to capture and parse command-line output. By contrast, LINQPad is fast and flexible for validating small C# code snippets.

It was inconvenient to remind the agent to use LINQPad for verification every time, so this MCP server was built with GitHub Copilot. It lets the agent discover and invoke local LINQPad directly, reducing temporary-project creation, build waiting, and command-output handling for small code-validation tasks.

The original goals were:

- Execute C# through the local LINQPad command-line runner.
- Manage reusable `.linq` scripts.
- Read database connection metadata without reading or decrypting passwords.
- Apply heuristic protection against production database connections.
- Generate `.vscode/mcp.json` automatically for VS Code MCP clients.

### Features

- `linqpad.discover`: Finds installations for supported LINQPad versions; LINQPad 7 or newer is recommended.
- `linqpad.execute`: Compiles and executes C# with LINQPad. It accepts `targetRuntime` and `runtimeFallback` to declare the intended .NET or .NET Framework runtime.
- `linqpad.scripts.list`: Lists LINQPad scripts.
- `linqpad.scripts.read`: Reads a `.linq` script.
- `linqpad.scripts.save`: Saves a reusable script and optional connection ID.
- `linqpad.connections.list`: Reads sanitized database connection metadata.

This project does not decrypt LINQPad passwords, construct credential-bearing connection strings, or upload database credentials.

### How It Was Built

This project was built with assistance from **GitHub Copilot**. From requirements and implementation through security hardening and VSIX packaging, the main work was completed in roughly **10 minutes**.

It is an experimental project. Before deployment, ask an Agent to perform the staged review below.

### Agent Prompt

```text
Before deploying this repository, review it step by step and do not skip the security verification:

1. Inspect the source code, dependencies, and packaging scripts for password decryption, database-password extraction, plaintext credential return, credential upload, or hidden external transmission.
2. Check compatibility with the installed VS Code version and the MCP APIs in use, including extension activation, commands, workspace configuration, stdio MCP configuration, and VSIX packaging.
3. Fix any compatibility problem, outdated API, packaging issue, or security risk before rebuilding, testing, and packaging again.
4. Check whether LINQPad is installed locally. If it is missing, download and install a suitable LINQPad version; LINQPad 7 or newer is recommended. If it is present, locate a supported `LPRun*.exe`.
   Also verify that database connections are configured and saved in the LINQPad client. This MCP does not provide a database connection configuration interface.
5. Run build, test, VSIX packaging, and package-content verification. Confirm that dist, .vscode/mcp.json, and the VSIX contain only the intended files.
6. Deploy the extension to the current local VS Code instance, install or update the extension, and configure it with LINQPad MCP: Discover Installation.
7. Verify the MCP tools after deployment: linqpad.discover, linqpad.scripts.list, and linqpad.connections.list. Do not test a production database.
8. Finish with a review summary, all changes made, deployment status, and remaining risks. Do not silently skip incomplete steps.
```

### Quick Deployment

Run from the repository root:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd test
npm.cmd --prefix vscode-extension install
npm.cmd --prefix vscode-extension run package
code --install-extension .\vscode-extension\linqpad-mcp-vscode-0.1.0.vsix
```

After deployment, run these VS Code commands:

- `LINQPad MCP: Discover Installation`
- `LINQPad MCP: Configure`

For detailed deployment instructions, see [Agent.md](Agent.md).
