#!/usr/bin/env node
/**
 * Claude Code Custom Status Line
 *
 * Layout:
 *   [🤖 model (effort/thinking)]  [📁 working_dir]  [📊 tokens]  [🧠 42% Context]  [🌿 main +1 ~2 ?3]  [⚡ 3 agents]  [🕒 14:04]
 *
 * Reads session JSON from stdin, constructs the status bar, and writes it to stdout.
 */

const { execSync } = require('child_process');

// ── ANSI helpers ────────────────────────────────────────────────────────────
const c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
    white: '\x1b[37m',
    orange: '\x1b[38;5;208m',
};

function paint(text, ...styles) {
    if (!useColor || styles.length === 0) return text;
    return styles.join('') + text + c.reset;
}

// ── Safe accessors ──────────────────────────────────────────────────────────
function get(obj, path, fallback = undefined) {
    return path.split('.').reduce((o, k) => (o != null ? o[k] : undefined), obj) ?? fallback;
}

function formatTokens(num) {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return String(num);
}

function safeExec(cmd, cwd, timeout = 2000, trim = true) {
    try {
        const res = execSync(cmd, { encoding: 'utf-8', cwd, timeout, stdio: ['pipe', 'pipe', 'pipe'] });
        return trim ? res.trim() : res;
    } catch {
        return '';
    }
}

// ── Color detection ───────────────────────────────────────────────────────────
// NO_COLOR with any value (including empty string) disables colors per spec
const useColor = process.env.NO_COLOR === undefined && process.stdout.isTTY;

function getParentMemoryMB() {
    if (process.platform === 'win32') return null;
    try {
        const ppid = process.ppid;
        const rssKb = safeExec(`ps -o rss= -p ${ppid}`, process.cwd(), 500);
        if (!rssKb) return null;
        const mb = Math.round(Number(rssKb) / 1024);
        return Number.isFinite(mb) && mb > 0 ? mb : null;
    } catch {
        return null;
    }
}

// ── Read stdin ──────────────────────────────────────────────────────────────
let input = '';
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
    let data = {};
    try { data = JSON.parse(input || '{}'); } catch { data = {}; }

    const segments = [];
    const cwd = get(data, 'cwd') || get(data, 'workspace.current_dir') || process.cwd();

    // ─── 1. Model + Effort / Thinking ──────────────────────────────────────
    {
        const modelName = get(data, 'model.display_name')
            || get(data, 'model.id')
            || 'claude';

        const parts = [modelName];
        const effortLevel = get(data, 'effort.level') || get(data, 'model.effort');
        const thinkingBudget = get(data, 'model.thinking') || get(data, 'model.thinking_budget');

        if (thinkingBudget) {
            const tb = Number(thinkingBudget);
            parts.push(Number.isFinite(tb) && tb > 0 ? `${formatTokens(tb)} thinking` : 'thinking');
        } else if (effortLevel) {
            parts.push(effortLevel);
        }

        const label = parts.length > 1 ? `${parts[0]} (${parts[1]})` : parts[0];
        segments.push(paint(`🤖 ${label}`, c.cyan, c.bold));
    }

    // ─── 2. Working Directory ──────────────────────────────────────────────
    {
        const dirName = cwd.split('/').filter(Boolean).pop() || cwd;
        segments.push(paint(`📁 ${dirName}`, c.blue));
    }

    // ─── 3. Usage (session tokens) ────────────────────────────────────────
    {
        const inputTokens = get(data, 'context_window.total_input_tokens', 0) || 0;
        const outputTokens = get(data, 'context_window.total_output_tokens', 0) || 0;
        const totalTokens = get(data, 'usage.total_tokens')
            ?? get(data, 'current_usage.total_tokens')
            ?? (inputTokens + outputTokens);
        const total = Number(totalTokens) || 0;

        let tokenStr;
        if (total === 0 && inputTokens === 0 && outputTokens === 0) {
            tokenStr = '0 tokens';
        } else if (inputTokens > 0 || outputTokens > 0) {
            tokenStr = `${formatTokens(inputTokens)}↓ ${formatTokens(outputTokens)}↑`;
        } else {
            tokenStr = `${formatTokens(total)} tokens`;
        }

        segments.push(paint(`📊 ${tokenStr}`, c.yellow));
    }

    // ─── 4. Context Window ────────────────────────────────────────────────
    {
        // Check if any valid context data source exists (per spec)
        const hasContextData = get(data, 'context_window.used_percentage') != null
            || get(data, 'context_window.remaining_percentage') != null
            || (get(data, 'context_window.context_window_size', 0) > 0);

        if (!hasContextData) {
            // Skip segment entirely when no context data available (matches git/agents behavior)
        } else {
            let pct = get(data, 'context_window.used_percentage');
            let source = 'used_percentage';

            // Fallback 1: remaining_percentage (spec field)
            if (pct == null) {
                const remaining = get(data, 'context_window.remaining_percentage');
                if (remaining != null && Number.isFinite(Number(remaining))) {
                    pct = 100 - Number(remaining);
                    source = 'remaining_percentage';
                }
            }

            // Fallback 2: current_usage breakdown (spec-compliant, cache-aware)
            // used_percentage = (input_tokens + cache_creation_input_tokens + cache_read_input_tokens) / context_window_size * 100
            // EXCLUDES output_tokens per spec
            if (pct == null) {
                const cu = get(data, 'context_window.current_usage');
                if (cu && cu != null) {
                    const inputTotal = (cu.input_tokens || 0)
                        + (cu.cache_creation_input_tokens || 0)
                        + (cu.cache_read_input_tokens || 0);
                    const total = get(data, 'context_window.context_window_size', 0) || 0;
                    if (total > 0) {
                        pct = (inputTotal / total) * 100;
                        source = 'current_usage';
                    }
                }
            }

            // Fallback 3: legacy total_input_tokens (less accurate, no cache breakdown)
            if (pct == null) {
                const used = get(data, 'context_window.total_input_tokens', 0) || 0;
                const total = get(data, 'context_window.context_window_size', 0) || 0;
                if (total > 0) {
                    pct = (used / total) * 100;
                    source = 'total_input_tokens';
                }
            }

            // Debug: trace which source was used (enable with DEBUG_CONTEXT=1)
            if (process.env.DEBUG_CONTEXT) {
                console.error(`[context] source=${source} pct=${pct}`);
            }

            // Validate: must be a finite number (reject empty string, null, NaN, etc.)
            const numPct = Number(pct);
            if (pct != null && pct !== '' && Number.isFinite(numPct)) {
                // Clamp to 0-100 range
                const rounded = Math.min(100, Math.max(0, Math.round(numPct)));
                const color = rounded < 50 ? c.green : rounded < 80 ? c.yellow : c.red;

                // Optional: show "X% used (Y% free)" format via CONTEXT_SHOW_FREE=1
                if (process.env.CONTEXT_SHOW_FREE) {
                    const freePct = 100 - rounded;
                    const freeColor = freePct > 50 ? c.green : freePct > 20 ? c.yellow : c.red;
                    segments.push(paint(`🧠 ${rounded}% used (${freePct}% free)`, color, c.bold));
                } else {
                    segments.push(paint(`🧠 ${rounded}% Context`, color, c.bold));
                }
            }
            // Non-finite or invalid → skip segment
        }
    }

    // ─── 5. Git: Branch + Staged/Modified/Untracked (Right after Context) ──
    {
        // Combine three git calls into one: branch --show-current, status --porcelain, for-each-ref
        // Output format: BRANCH_NAME|||PORCELAIN_OUTPUT|||BRANCH_LIST
        const combined = safeExec(
            'git branch --show-current && echo "|||" && git --no-optional-locks -c core.fsmonitor=false status --porcelain --untracked-files=all && echo "|||" && git for-each-ref --format="%(refname:short)" refs/heads',
            cwd, 3000, false
        );

        let branch = get(data, 'workspace.git_branch') || '';
        let porcelain = '';
        let branchList = '';

        if (combined) {
            const parts = combined.split('|||');
            branch = parts[0]?.trim() || branch;
            porcelain = parts[1] || '';
            branchList = parts[2] || '';
        }

        // Fallback to short SHA on detached HEAD (git branch --show-current returns empty)
        let branchDisplay = branch;
        if (!branchDisplay) {
            const shortSha = safeExec('git rev-parse --short HEAD', cwd, 1000);
            if (shortSha) branchDisplay = shortSha;
        }

        // Compute status REGARDLESS of branchDisplay (git status works on detached HEAD)
        let staged = 0, modified = 0, untracked = 0;
        let otherBranches = 0;

        if (branchDisplay) {
            // Don't trim: leading space in git porcelain represents unstaged/worktree status!
            // Use --untracked-files=all to expand untracked directories to individual files
            if (porcelain) {
                const stagedFiles = new Set();
                const modifiedFiles = new Set();
                const untrackedFiles = new Set();

                for (const line of porcelain.split('\n')) {
                    if (line.length < 4) continue;  // "XY path"
                    const x = line[0];  // index (staged)
                    const y = line[1];  // worktree (modified)
                    const path = line.slice(3);

                    if (x === '?' && y === '?') {
                        untrackedFiles.add(path);
                    } else {
                        if (x !== ' ') stagedFiles.add(path);
                        if (y !== ' ') modifiedFiles.add(path);
                    }
                }

                staged = stagedFiles.size;
                modified = modifiedFiles.size;
                untracked = untrackedFiles.size;
            }

            // Count branches excluding main/master (from for-each-ref output)
            if (branchList) {
                for (const name of branchList.split('\n')) {
                    const trimmed = name.trim();
                    if (trimmed && trimmed !== 'main' && trimmed !== 'master') otherBranches++;
                }
            }

            // Branch name (or short SHA) in bold cyan accent
            let gitStr = `🌿 ${paint(branchDisplay, c.cyan, c.bold)}`;
            if (otherBranches > 0) {
                const brLabel = otherBranches === 1 ? '1 branch' : `${otherBranches} branches`;
                gitStr += ' ' + paint(`(${brLabel})`, c.dim);
            }
            const indicators = [];
            if (staged > 0) indicators.push(paint(`+${staged}`, c.green));
            if (modified > 0) indicators.push(paint(`~${modified}`, c.yellow));
            if (untracked > 0) indicators.push(paint(`?${untracked}`, c.red));

            if (indicators.length > 0) {
                gitStr += ' ' + indicators.join(' ');
            }

            segments.push(gitStr);
        }
    }

    // ─── 6. Running Agents ────────────────────────────────────────────────
    {
        const agentsArr = get(data, 'agents');
        const agentCount = get(data, 'agent_count')
            ?? get(data, 'subagents.count')
            ?? get(data, 'subagents.active');
        let count = null;

        if (Array.isArray(agentsArr)) {
            count = agentsArr.length;
        } else if (agentCount != null) {
            count = Number(agentCount) || 0;
        }
        // No ps fallback — segment omitted when no session data provided

        if (count !== null && count > 0) {
            const color = count <= 3 ? c.green : c.orange;
            const label = count === 1 ? '1 agent' : `${count} agents`;
            segments.push(paint(`⚡ ${label}`, color));
        }
        // count === 0 or count === null → omit segment
    }

    // ─── 7. Memory Usage (Parent Process) ──────────────────────────────────
    {
        let memMB = getParentMemoryMB();

        if (memMB == null) {
            // Fallback: child process memory (always ~13MB, no meaningful thresholds)
            memMB = Math.round(process.memoryUsage.rss() / 1024 / 1024);
        }

        const color = memMB < 200 ? c.green : memMB < 500 ? c.yellow : c.red;
        const label = memMB >= 1000 ? `${(memMB / 1024).toFixed(1)}GB` : `${memMB}MB`;
        segments.push(paint(`💾 ${label}`, color));
    }

    // ─── 8. Current Time (HH:MM) ─────────────────────────────────────────
    {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        segments.push(paint(`🕒 ${hh}:${mm}`, c.white));
    }

    // ── Render ────────────────────────────────────────────────────────────
    const sep = useColor ? paint('  ', c.dim) : '  ';
    console.log(segments.join(sep));
});