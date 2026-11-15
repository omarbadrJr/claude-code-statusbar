# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **custom status line for Claude Code** — a single Node.js script (`index.js`) that reads session JSON from stdin and outputs a formatted ANSI status bar to stdout.

**Status bar layout:**
```
[🤖 model (effort/thinking)]  [📁 working_dir]  [📊 tokens]  [🧠 42% Context]  [🌿 main +1 ~2 ?3]  [⚡ 3 agents]  [💾 345MB]  [🕒 14:04]
```

## Architecture

- **Single entry point**: `index.js` (executable Node.js script)
- **Input**: JSON on stdin containing session data (model, cwd, tokens, context window, git, agents, etc.)
- **Output**: ANSI-colored status line printed to stdout
- **No dependencies** — uses only Node.js built-ins (`child_process`, `process`)

## Key Components (in index.js)

| Section | Lines | Description |
|---------|-------|-------------|
| ANSI helpers | 14-27 | Color/style constants and `paint()` utility |
| Safe accessors | 34-36 | `get(obj, path, fallback)` for nested object access |
| Token formatting | 38-42 | `formatTokens()` — compact K/M notation |
| Safe exec | 44-51 | `safeExec(cmd, cwd, timeout, trim)` — runs shell commands with timeout |
| Parent memory | 53-64 | `getParentMemoryMB()` — reads parent process RSS via `ps -o rss= -p <ppid>` |
| Stdin handler | 67-259 | Main logic: parses input, builds 8 segments, joins with dim separator |

### Status Bar Segments (in order)

1. **Model + Effort/Thinking** — model name with effort level or thinking budget
2. **Working Directory** — basename of cwd
3. **Usage (Tokens)** — input↓ output↑ or total tokens
4. **Context Window** — percentage with color coding (green <50%, yellow <80%, red ≥80%)
5. **Git** — branch name + other branch count + staged (+), modified (~), untracked (?) **file** counts via `git --no-optional-locks status --porcelain --untracked-files=all` and `git branch --list`
6. **Running Agents** — count from session data (`agents[]`, `agent_count`, `subagents.count`, `subagents.active`), or process inspection counting only direct children of parent Claude CLI (real subagents); omits segment if count cannot be determined
7. **Memory Usage** — parent process (Claude CLI) RSS via `ps -o rss= -p <ppid>`; color coding: green <200MB, yellow <500MB, red ≥500MB; displays in MB or GB (≥1000MB); Windows falls back to child process
8. **Current Time** — HH:MM format

## Development

**Run locally:**
```bash
# Example — replace model name as needed
echo '{"model":{"display_name":"claude-opus-5-5"},"cwd":"/path/to/project"}' | node index.js
```

**Install as Claude Code status line:**
Add to `~/.claude/settings.json`:
```json
{
  "statusLine": {
    "command": "node /absolute/path/to/index.js"
  }
}
```

**No build, lint, or test commands exist** — this is a standalone script. Direct edits to `index.js` take effect immediately.

## Data Sources

The script reads these fields from stdin JSON (with fallbacks):

| Segment | Primary Fields | Fallbacks |
|---------|----------------|-----------|
| Model | `model.display_name` | `model.id` → `'claude'` |
| Effort | `effort.level` | `model.effort` |
| Thinking | `model.thinking` | `model.thinking_budget` |
| CWD | `cwd`, `workspace.current_dir` | `process.cwd()` |
| Tokens | `context_window.total_input_tokens`, `context_window.total_output_tokens` | `usage.total_tokens`, `current_usage.total_tokens` |
| Context % | `context_window.used_percentage` | `current_usage.context_window_pct` or calculated |
| Git Branch | `workspace.git_branch` | `git branch --show-current` |
| Git Status | — | `git --no-optional-locks status --porcelain --untracked-files=all` (file-deduplicated) |
| Git Branch Count | — | `git branch --list` |
| Agents | `agents[]`, `agent_count`, `subagents.count`, `subagents.active` | `ps -A -o pid=,ppid=` filtered to children of parent PID, excluding self; omits segment on failure |
| Memory | — | `ps -o rss= -p <ppid>` (parent); `process.memoryUsage.rss()` (fallback) |

## Development Conventions

See also `AGENTS.md` for broader repository guidelines.
See `ISSUES.md` for tracked bugs, enhancements, and their GitHub issue links.

- **Style**: 4-space indent, semicolons, single quotes, `camelCase` — match existing `index.js`
- **Defensive coding**: stdin may be empty/malformed; Git/process lookups may fail — preserve error handling and timeouts
- **Segment order**: Preserve existing 8-segment order and ANSI color behavior unless explicitly updating the status-bar contract
- **Syntax check**: `node --check index.js` after every change
- **Manual testing**: Exercise valid, empty, malformed, and partial JSON input; test in non-Git directories; verify clean exit with one status line

## Security Notes

- Script runs read-only Git (`git branch`, `git status`) and process inspection (`ps axo command`) commands in the working directory
- Do not add shell commands that mutate repositories or expose session data
- Command timeouts (2s default, 1.5s for ps) and error handling must be preserved
- Claude Code integration uses absolute command path in `~/.claude/settings.json`