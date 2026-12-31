# LINQPad MCP VS Code Extension

This extension registers the LINQPad MCP server through VS Code's MCP Server Definition Provider API. It also contributes LINQPad C# execution instructions, a LINQPad C# Agent Skill, and a LINQPad C# custom agent so Chat can discover the workflow instead of seeing only a server entry. Run `LINQPad MCP: Configure` to add a LINQPad installation folder or `LPRun*.exe` path. Run `LINQPad MCP: Discover Installation` to refresh the registered server definition.

The server discovers supported LINQPad installations by locating `LPRun*.exe` through the Windows registry and common installation locations. It no longer writes a deprecated `.vscode/mcp.json` file.
