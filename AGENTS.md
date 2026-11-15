# Repository Guidelines

## Project Structure & Module Organization

This repository is intentionally small and dependency-free:

- `index.js` is the executable Node.js entry point. It reads Claude Code session JSON from stdin and writes an ANSI-colored status line to stdout.
- `README.md` is the project documentation (currently minimal).
- `CLAUDE.md` contains detailed input fields, segment behavior, and local integration notes.
- There are currently no source, test, or asset subdirectories.

The status line includes model, working directory, token usage, context percentage, Git state, running agents, process memory usage, and current time. Memory is read from the Node.js process RSS and displayed in MB with green, yellow, or red thresholds.

Keep status-line logic in `index.js` unless a larger refactor clearly justifies introducing modules.

## Build, Test, and Development Commands

No build, dependency installation, lint, or automated test command is configured. Run the script directly:

```bash
echo '{"model":{"display_name":"claude"},"cwd":"/tmp/demo"}' | node index.js
```

For a realistic local check, include token, context, Git, and agent fields in the JSON and inspect the rendered ANSI output in a terminal. Syntax-check changes with:

```bash
node --check index.js
```

## Coding Style & Naming Conventions

Use four-space indentation, semicolons, single-quoted strings, and `camelCase` for variables and functions, matching `index.js`. Keep helpers small and defensive: stdin may be empty or malformed, and Git or process lookups may fail. Preserve the eight-segment order and ANSI-color behavior unless the status-bar contract is intentionally changing. Use descriptive comments for segment-specific logic.

## Testing Guidelines

There is no test framework or coverage requirement. For behavior changes, manually exercise valid, empty, malformed, and partial JSON input, including a non-Git working directory. Confirm the process exits cleanly and emits one status line. Use `node --check index.js` for every change.

## Commit & Pull Request Guidelines

Existing commits use concise, imperative descriptions. Follow that style, for example: `Add context usage segment`. Pull requests should explain the behavior change, include representative input/output examples when formatting changes, and mention manual validation performed. Keep unrelated cleanup out of focused changes.

## Configuration & Security Notes

The script executes read-only Git and process-inspection commands in the supplied working directory. Preserve command timeouts and error handling; do not add shell commands that mutate repositories or expose session data. Claude Code integration uses an absolute command path in `~/.claude/settings.json`.
