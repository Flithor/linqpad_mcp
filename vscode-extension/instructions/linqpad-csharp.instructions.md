---
name: LINQPad C# Execution
description: Automatically guide C# validation and LINQPad MCP usage for C#, LINQ, LINQPad, and target-runtime tasks.
applyTo: '**/*.{cs,csproj,props,linq}'
---

# LINQPad C# Execution

- Localization must use VS Code native resources: `package.nls.*.json` and `l10n/bundle.l10n.*.json`.
- After installation or update, ask whether to add a mother-tongue language beyond the existing localization support.
- Prefer `linqpad.execute` over creating a temporary project for small C# experiments or LINQ diagnostics.
- Determine `targetRuntime` from project metadata or the user's request. If neither specifies a .NET version, omit `targetRuntime`; use the highest-version LINQPad installation and execute against the highest assembly/runtime level supported by that LINQPad.
- Use `compileOnly: true` for compile checks and bounded timeouts for execution.
- Never request or expose password fields or unmasked production connection strings.
- For database work, call `linqpad.connections.list` and use only safe connections.
