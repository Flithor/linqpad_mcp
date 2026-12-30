# LINQPad C# Execution Skill

Use LINQPad MCP for fast C# validation, data transformation, LINQ diagnostics, and reusable script discovery.

## Execution rules

1. Prefer `linqpad.execute` over creating temporary projects for small C# experiments.
2. Use `kind: "Expression"` for bare expressions and `kind: "Statements"` for complete statements that end with semicolons.
3. Use `compileOnly: true` when compilation is the only required result.
4. Set a bounded timeout. Prefer 120 seconds or less unless the operation is demonstrably long-running.
5. Do not write untrusted scripts to disk outside the LINQPad temporary or reusable-script directories.
6. For database work, call `linqpad.connections.list` first and only use connections marked `safe: true`.
7. Never request or return an unmasked production connection string. Production access is denied by the server.
8. In LINQPad Program or Statements scripts, obtain the active contextual connection string via `this.Database.GetConnectionString()`. Pass it only to the current local database operation; never call `Dump()`, `Console.WriteLine`, or serialize it to output.

## Script reuse

- Search existing scripts with `linqpad.scripts.list` and read candidates with `linqpad.scripts.read`.
- Save only reviewed, reusable scripts with `linqpad.scripts.save`.
- Always pass `kind`, `nugetReferences`, and `namespaces` explicitly. Never encode package or namespace requirements only in `// nuget:` or `// namespace:` comments.
- Saved `.linq` files must contain a LINQPad XML Header with `<Remarks>`, `<NuGetReference>`, and `<Namespace>` elements where applicable.
- To give a saved or executable `.linq` file a default connection, put only its connection GUID in `<Connection><ID>...</ID></Connection>` in the XML Header. Do not write connection names, passwords, encrypted passwords, or connection strings into the file.
- LINQPad does not interpret MCP-specific comments. Comments such as `// nuget:` are ordinary C# comments and do not add package references.
- Use a descriptive filename and a concise English or Chinese note that explains purpose and prerequisites.

## DBCode interoperability

Use LINQPad MCP for discovering and extracting a non-production LINQPad connection context. Pass only the resulting non-secret connection metadata to DBCode MCP unless the user explicitly requests the secret value and the target connection is safe.
