---
name: linqpad-csharp
description: Use LINQPad MCP to validate C#, run LINQ diagnostics, execute short C# experiments, inspect LINQPad connections, and reuse scripts. Use when the user asks to run C#, test LINQ, execute LINQPad scripts, or validate code against a .NET runtime.
---

# LINQPad C# Execution

Use `linqpad.execute` for fast C# validation instead of creating temporary projects for small experiments.

- Localization must use VS Code native resources: `package.nls.*.json` and `l10n/bundle.l10n.*.json`.
- After installation or update, ask whether to add a mother-tongue language beyond the existing localization support.

1. Determine the target runtime from `*.csproj`, `Directory.Build.props`, `global.json`, the repository target framework, or the user's request. Pass values such as `net8.0`, `net6.0`, or `netframework4.8` to `targetRuntime`. If no .NET version is specified by the project or user, omit `targetRuntime`; the server will select the highest-version LINQPad installation and execute against the highest assembly/runtime level supported by that LINQPad.
2. Use `kind: "Expression"` for bare expressions and `kind: "Statements"` for statements ending with semicolons. Use `compileOnly: true` for compile-only checks.
3. Use a bounded timeout, preferably 120 seconds or less.
4. If no compatible runner is found, ask before changing runtime or using a fallback. In unattended iteration, use `runtimeFallback: "compatible"` and keep syntax within the supported language level.
5. For database work, call `linqpad.connections.list` first and use only connections marked `safe: true`.
6. Never request or return an unmasked production connection string or password.
7. In a LINQPad Program or Statements script, obtain a contextual connection string only through `this.Database.GetConnectionString()` and pass it only to the current local database operation.
8. Search reusable scripts with `linqpad.scripts.list` before creating duplicate work.
9. Save only reviewed reusable scripts with `linqpad.scripts.save` and specify `kind`, `nugetReferences`, and `namespaces` explicitly.
