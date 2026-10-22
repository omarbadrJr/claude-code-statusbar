# Claude Code Custom Status Line

A custom status line for [Claude Code](https://claude.com/claude-code) that displays real-time session information in your terminal.

## Preview

```
🤖 claude-Fable-5 (high)  📁 my-project  📊 12.3K↓ 4.1K↑  🧠 42% Context  🌿 main +2 ~1 ?3  ⚡ 2 agents  🕒 14:32
```

## Features

| Segment | Description |
|---------|-------------|
| 🤖 **Model** | Current model name with effort level or thinking budget |
| 📁 **Working Directory** | Basename of the current working directory |
| 📊 **Tokens** | Input/output token counts (or total) with compact K/M notation |
| 🧠 **Context Window** | Percentage used with color coding (green <50%, yellow <80%, red ≥80%) |
| 🌿 **Git** | Branch name + staged (+), modified (~), untracked (?) counts |
| ⚡ **Agents** | Running subagent count (from session data or process inspection) |
| 🕒 **Time** | Current time in HH:MM format |

## Installation

### Option 1: Global (recommended)

```bash
# Clone or download index.js to a permanent location
git clone https://github.com/yourusername/claude-code-statusbar.git
cd claude-code-statusbar

# Add to Claude Code settings
cat >> ~/.claude/settings.json << 'EOF'
{
  "statusLine": {
    "command": "node /full/path/to/claude-code-statusbar/index.js"
  }
}
EOF
```

### Option 2: Project-local

Add to your project's `.claude/settings.json`:

```json
{
  "statusLine": {
    "command": "node /full/path/to/claude-code-statusbar/index.js"
  }
}
```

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
- **Git**: Uses `workspace.git_branch` or runs `git branch --show-current`; status via `git status --porcelain`
- **Agents**: Reads `agents[]` array or count fields; falls back to `pgrep -f 'claude'`

## Requirements

- Node.js 18+ (for `execSync` timeout support)
- Git (for branch/status display)
- Claude Code (provides stdin JSON)

## How It Works

1. Claude Code invokes the script for each status line update
2. Script reads JSON from stdin
3. Builds 7 segments with fallback chains for missing data
4. Outputs ANSI-colored line to stdout
5. Claude Code renders it in the status bar area

## Customization

Edit `index.js` directly — it's a single ~200 line file with clear segment boundaries. Each segment is self-contained (lines 64-198).

Common customizations:
- **Colors**: Modify the `c` object (lines 14-27)
- **Segment order**: Rearrange the `segments.push()` calls
- **Add segments**: Follow the existing pattern (read data → format → `segments.push()`)
- **Remove segments**: Delete or comment out the corresponding block

## License

MIT