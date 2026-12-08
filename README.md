# Claude Code Custom Status Line

A custom status line for [Claude Code](https://claude.com/claude-code) that displays real-time session information in your terminal.

## Preview

```
🤖 claude-opus-5-5 (high)  📁 Claude-Code-StatusBar  📊 12.3K↓ 4.1K↑  🧠 42% Context  🌿 main (2 branches) ~2  ⚡ 2 agents  💾 230MB  🕒 21:27
```

> Preview generated from a real run. Memory shows child process RSS (~3MB) since test runs outside Claude CLI; under real usage it shows parent process (typically 200–600MB). Git status `~2` indicates two modified files. Thinking budget renders as e.g. `8K thinking`.

## Features

| Segment | Description |
|---------|-------------|
| 🤖 **Model** | Current model name with effort level or thinking status (enabled/budget) |
| 📁 **Working Directory** | Basename of the current working directory |
| 📊 **Tokens** | Input/output token counts (or total) with compact K/M notation |
| 🧠 **Context Window** | Percentage used with color coding (green <50%, yellow <80%, red ≥80%) |
| 🌿 **Git** | Branch name (or short SHA on detached HEAD), non-main branch count, and staged (+), modified (~), untracked (?) file counts (deduplicated); untracked expands directories; works on detached HEAD |
| ⚡ **Agents** | Running subagent count (from session data or process inspection); segment only appears when subagents are active |
| 💾 **Memory** | Parent process (Claude CLI) RSS with color coding (green <200MB, yellow <500MB, red ≥500MB); falls back to child process on Windows |
| 🕒 **Time** | Current time in HH:MM , 24H format |

## Installation

### Global installation (recommended)

Clone or copy the repository to a permanent location, then add the status-line object below to `~/.claude/settings.json` (or the Windows equivalent described below). Merge it with existing JSON instead of appending a second top-level object.

```json
{
  "statusLine": {
    "type": "command",
    "command": "node /absolute/path/to/claude-statusbar/index.js",
    "refreshInterval": 5
  }
}
```

### Option 2: Project-local

Add to your project's `.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node /full/path/to/claude-statusbar/index.js",
    "refreshInterval": 5
  }
}
```

## Agent Setup by Operating System

Use an absolute path to `index.js` in Claude Code settings. Configure `~/.claude/settings.json` for all projects, or `.claude/settings.json` for one project.

### macOS and Linux

Clone the repository, then run the script from the configured status-line command. Set the command in `~/.claude/settings.json` and ensure Node.js and Git are available on `PATH` in the shell that launches Claude Code.

```bash
git clone https://github.com/omarbadrJr/claude-code-statusbar.git ~/claude-statusbar
printf '%s\n' '{"model":{"display_name":"claude"},"cwd":"/tmp/demo"}' | node /absolute/path/to/claude-statusbar/index.js
```

The same command works on Linux and macOS; replace `/tmp/demo` and the script path as needed.

### Windows PowerShell

Run the script with a Windows path, for example `node C:/Users/you/claude-statusbar/index.js`. Set the command in `%USERPROFILE%\.claude\settings.json`, preferably with forward slashes. Install Git for Windows and Node.js, then restart Claude Code after changing settings.

```powershell
git clone https://github.com/omarbadrJr/claude-code-statusbar.git "$HOME\claude-statusbar"
'{"model":{"display_name":"claude"},"cwd":"C:\\Temp\\demo"}' | node C:/Users/you/claude-statusbar/index.js
```

### Agent verification checklist

1. Run `node --check index.js`.
2. Test minimal, full, empty, and malformed JSON input.
3. Test from both a Git repository and a non-Git directory.
4. Confirm that one ANSI-colored status line is emitted and the process exits cleanly.

## Usage

The status line runs automatically once configured. It reads session JSON from stdin (provided by Claude Code) and outputs an ANSI-colored status bar to stdout.

### Test locally

```bash
# Minimal test
echo '{"model":{"display_name":"claude"},"cwd":"/tmp/demo"}' | node index.js

# Full test with all fields
echo '{
  "model": {"display_name": "claude-opus-5-5", "effort": "high"},
  "cwd": "/home/user/my-project",
  "context_window": {"total_input_tokens": 12300, "total_output_tokens": 4100, "context_window_size": 200000, "used_percentage": 42},
  "workspace": {"git_branch": "main", "current_dir": "/home/user/my-project"},
  "agents": [{"id": "1"}, {"id": "2"}]
}' | node index.js
```

## Configuration

No configuration file needed. The script adapts to available data:

- **Model/Effort/Thinking**: Reads from session JSON with sensible fallbacks
- **Tokens**: Uses `context_window` fields, falls back to `usage` or `current_usage`
- **Context %**: Calculated from tokens if `used_percentage` not provided
- **Git**: Uses `workspace.git_branch` or runs `git branch --show-current`; status via `git --no-optional-locks status --porcelain --untracked-files=all` (file-deduplicated); branch count via `git branch --list`
- **Agents**: Reads `agents[]`, `agent_count`, `subagents.count`, or `subagents.active`; otherwise counts filtered Claude processes using `ps`
- **Memory**: Reads parent process (Claude CLI) RSS via `ps -o rss= -p <ppid>` on macOS/Linux; falls back to child process RSS on Windows. Color thresholds: green <200MB, yellow <500MB, red ≥500MB. Displays in MB or GB.
- **Time**: Uses the local system clock and formats it as `HH:MM`
- **Colors**: Respects `NO_COLOR` environment variable and non-TTY output (pipes, files) — emits plain text without ANSI codes
- **Context Window**: Falls back: `used_percentage` → `remaining_percentage` → `current_usage` (cache-aware) → `total_input_tokens`. Excludes `output_tokens` per spec.
- **Debug/Display**:
  - `DEBUG_CONTEXT=1` — logs source field to stderr
  - `CONTEXT_SHOW_FREE=1` — shows "X% used (Y% free)" format
- **Fresher updates**: Add `"refreshInterval": 5` to statusLine settings (re-runs every 5s)

## Requirements

- Node.js 18+ (tested; `process.memoryUsage.rss()` requires Node 15.6+)
- Git (for branch/status display)
- Claude Code (provides stdin JSON)

## How It Works

1. Claude Code invokes the script for each status line update
2. Script reads JSON from stdin
3. Builds up to 8 segments with fallback chains for missing data
4. Outputs ANSI-colored line to stdout
5. Claude Code renders it in the status bar area

## Customization

Edit `index.js` directly — it is a single script with clear, self-contained segment boundaries.

Common customizations:
- **Colors**: Modify the `c` object (lines 14-27)
- **Segment order**: Rearrange the `segments.push()` calls
- **Add segments**: Follow the existing pattern (read data → format → `segments.push()`)
- **Remove segments**: Delete or comment out the corresponding block

## License

MIT
