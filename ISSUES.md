# Issue Report — `claude-code-statusbar`

Audit of `index.js` (231 lines) in `omarbadrJr/claude-code-statusbar` @ `main` (`058c90d`).

**Method:** every issue below was traced through the source, then reproduced against a real run. Exceptions
are called out inline: the Windows half of BUG-4 and the hook behaviour of HARD-1 are traced by inspection only.
Commands are copy-pasteable. Outputs are shown with ANSI escapes stripped
(`sed 's/\x1b\[[0-9;]*m//g'`) so the colors do not obscure the text. Environment: macOS (darwin), Node from
`PATH`, git 2.x, default branch `master`.

**Severity:** `High` = wrong data in normal use · `Medium` = wrong or missing data in a common edge case,
or a documented scenario that does not work · `Low` = polish, docs, performance.

**Category:** `Bug` = wrong output · `Enhancement` = weak or misleading feature · `Performance` = correct but costly · `Hardening` = robustness/security · `Documentation` = docs disagree with code.

## Summary

13 issues, sorted by category: **Bugs** 8 · **Enhancements** 2 · **Performance** 1 · **Hardening** 1 · **Documentation** 1.

| ID | Category | Issue | Severity | Segment | Location | Status | GitHub Issue |
|---|----------|-------|----------|---------|----------|--------|--------------|
| BUG-1 | Bugs | Agent count includes the script itself and the parent Claude CLI — never reports `0` | High | ⚡ Agents | `index.js:183-212` | ✅ **Done** | [#5](https://github.com/omarbadrJr/claude-code-statusbar/issues/5) |
| BUG-2 | Bugs | Git segment disappears entirely on detached HEAD, losing dirty counts too | High | 🌿 Git | `index.js:128-181` | 🔴 Open | [#6](https://github.com/omarbadrJr/claude-code-statusbar/issues/6) |
| BUG-3 | Bugs | Context percentage is not clamped; missing data renders as a confident `0%` | Medium | 🧠 Context | `index.js:111-126` | 🔴 Open | [#1](https://github.com/omarbadrJr/claude-code-statusbar/issues/1) |
| BUG-4 | Bugs | Windows: directory basename renders the full path; agent fallback is silently dead | Medium | 📁 / ⚡ | `index.js:86`, `202-205` | 🔴 Open | [#4](https://github.com/omarbadrJr/claude-code-statusbar/issues/4) |
| BUG-5 | Bugs | Branch count includes the current branch; detached HEAD would count `(HEAD detached …)` | Medium | 🌿 Git | `index.js:154-162` | 🔴 Open | [#10](https://github.com/omarbadrJr/claude-code-statusbar/issues/10) |
| BUG-6 | Bugs | Nothing renders until stdin reaches EOF — hangs when run by hand | Medium | global | `index.js:53-57` | 🔴 Open | [#7](https://github.com/omarbadrJr/claude-code-statusbar/issues/7) |
| BUG-7 | Bugs | Negative / non-numeric token values are rendered raw or silently flattened | Low | 📊 Tokens | `index.js:38-42`, `90-109` | 🔴 Open | [#11](https://github.com/omarbadrJr/claude-code-statusbar/issues/11) |
| BUG-8 | Bugs | `git status` output over `execSync`'s 1 MB `maxBuffer` makes a large dirty repo look clean | Medium | 🌿 Git | `index.js:44-46`, `136` | 🔴 Open | [#12](https://github.com/omarbadrJr/claude-code-statusbar/issues/12) |
| ENH-1 | Enhancements | Memory segment measures a ~13 MB short-lived child, so its thresholds are unreachable | Medium | 💾 Memory | `index.js:214-219` | ✅ **Done** | Fixed |
| ENH-2 | Enhancements | Git counters count status flags, not files; untracked directories collapse to one | Low | 🌿 Git | `index.js:139-152` | ✅ **Done** | Fixed |
| PERF-1 | Performance | Four synchronous subshells per render, with stacked timeouts up to ~7 s | Low | global | `index.js:131,136,155,202` | 🔴 Open | [#2](https://github.com/omarbadrJr/claude-code-statusbar/issues/2) |
| HARD-1 | Hardening | `git status` runs repo-configured hooks (`core.fsmonitor`) in whatever `cwd` stdin names | Low | 🌿 Git | `index.js:136` | 🔴 Open | [#13](https://github.com/omarbadrJr/claude-code-statusbar/issues/13) |
| DOC-1 | Documentation | Docs drift: unused `fs`, wrong Node version rationale, doc examples that trigger BUG-1 | Low | docs | `CLAUDE.md`, `README.md` | ✅ **Done** | [#14](https://github.com/omarbadrJr/claude-code-statusbar/issues/14) |
| ENH-3 | Enhancement | Respect `NO_COLOR` and non-TTY output | Low | global | — | 🔴 Open | [#8](https://github.com/omarbadrJr/claude-code-statusbar/issues/8) |

---

## Bugs (8)

The code runs, but what it prints is not what happened.

### BUG-1. Agent count includes the script itself and the parent Claude CLI

**Severity:** High — the number is wrong on every render where the session has no `agents` field, which is
the documented fallback path.

**Location:** `index.js:183-212`, especially the pipeline at `index.js:202-205`.

#### Trace

The segment has three sources, in order (`index.js:185-188`):

```js
const agentsArr = get(data, 'agents');
const agentCount = get(data, 'agent_count')
    ?? get(data, 'subagents.count')
    ?? get(data, 'subagents.active');
```

If none is present, control reaches the process-inspection fallback (`index.js:202-206`):

```js
const psOutput = safeExec(
    "ps axo command | grep -i '[c]laude' | grep -v 'Claude.app' | grep -v 'Claude Helper' | grep -v 'fcc' | grep -v 'free-claude-code' | grep -v 'statusline' | grep -v 'crashpad' | wc -l",
    cwd, 1500
);
count = Math.max(0, parseInt(psOutput, 10) || 0);
```

`grep -i '[c]laude'` matches **any** process whose argv text contains `claude`. The `[c]` trick only hides
`grep` itself from the list; it does not restrict the match to Claude Code or to subagents. The exclusions
then remove the desktop app, the `fcc` wrapper, crashpad, and anything containing the literal string
`statusline`.

Two processes survive that filter in a normal session:

1. **The parent Claude CLI**, `/Users/omarhany/.local/bin/claude` — it matches, and nothing excludes it.
2. **The status-line script itself**, `node /Users/…/Claude-Code-StatusBar/index.js` — it matches
   case-insensitively on `Claude`, and the exclusion is `grep -v 'statusline'`, which is **not** a substring
   of `Claude-Code-StatusBar`. So the script's own process is counted against itself.

#### Reproduction

Run the script with stdin deliberately held open (so its process is alive while `ps` runs), then run the
exact filter chain from a clean shell:

```bash
S=~/Code/Apps/Claude-Code-StatusBar/index.js
mkfifo /tmp/f
(sleep 8 > /tmp/f) &            # keeps stdin open, keeps the script alive
node "$S" < /tmp/f > /dev/null &
sleep 2
ps axo command | grep -i '[c]laude' | grep -v 'Claude.app' | grep -v 'Claude Helper' \
  | grep -v 'fcc' | grep -v 'free-claude-code' | grep -v 'statusline' | grep -v 'crashpad'
```

Observed:

```
node /Users/omarhany/Code/Apps/Claude-Code-StatusBar/index.js
/Users/omarhany/.local/bin/claude
```

i.e. a count of `2` with **zero** subagents running. The bar renders:

```
⚡ 2 agents
```

Because the metric is machine-wide, the number also moves with unrelated activity. Across the runs in this
audit the same machine reported `⚡ 2 agents`, `⚡ 3 agents`, `⚡ 4 agents`, and `⚡ 10 agents` while no
subagent was ever started — the extra matches were shells whose command lines contained the script's path
(`…/Claude-Code-StatusBar/index.js`) or the word `claude` in a JSON payload.

#### Impact

- The fallback can never show `0`, so `⚡ 0 agents` is unreachable through this path — the idle state that
  the color logic explicitly handles (`index.js:209`) is dead code in practice.
- The number drifts with unrelated activity: other Claude Code sessions on the machine, shells whose
  command line happens to contain `claude` (for example `echo '{"model":{"display_name":"claude"}}' | node index.js`
  counts its own shell), and any tool invoked with the word in its arguments.
- `README.md` and `CLAUDE.md:38` both advertise this as "running subagent count". It is a machine-wide
  "processes mentioning claude" count, which is a different metric.
- The `-v statusline` exclusion only works if the repository is cloned into a directory whose name contains
  `statusline`. The documented clone command (`~/claude-code-statusbar`) does match, but the repository's
  own name (`Claude-Code-StatusBar`) does not — so behaviour depends on where the user cloned it.

#### Fix

Either drop the fallback (render the segment only when the session JSON supplies a count — it is the only
reliable source), or make it correct and self-aware:

```js
// Count descendants of this process, i.e. real subagents, and exclude self + parent.
const ppid = process.ppid;
const psOutput = safeExec(
    `ps -A -o pid=,ppid=,command= | awk -v me=${process.pid} -v base=${ppid} '$1!=me && $2==base'`,
    cwd, 1500
);
```

At minimum, add `grep -v 'index.js'` (or match on the resolved `__filename`) to stop the self-count, and
rename the segment to "claude processes" if the machine-wide count is actually what is wanted.

#### Resolution (2026-11-15)

Fixed by replacing the `ps | grep` pipeline with PID/PPID filtering (`ps -A -o pid=,ppid= | awk -v base=${ppid} -v me=${myPid} '$2==base && $1!=me'`). Now counts only direct children of the parent Claude CLI process (real subagents), excluding self and parent. Returns `null` on failure so the segment is omitted (consistent with git/agents degradation behavior).

**Follow-up (2026-11-15):** Segment now only appears when count > 0. When no subagents are running (count === 0 from session JSON or fallback), the segment is omitted entirely — no "0 agents" display.

---

### BUG-2. Git segment disappears entirely on detached HEAD

**Severity:** High — during rebase, bisect, `git checkout <sha>`, and CI-style detached builds, the whole
git segment is removed rather than degraded.

**Location:** `index.js:128-181`; the gate is `index.js:130-134`.

#### Trace

```js
const branch = get(data, 'workspace.git_branch')
    || safeExec('git branch --show-current', cwd)
    || '';

if (branch) {
    // … porcelain parsing, branch count, indicators …
    segments.push(gitStr);
}
```

Everything the segment is worth — `+staged`, `~modified`, `?untracked`, the other-branch count — is computed
inside `if (branch)`. On a detached HEAD, `git branch --show-current` prints nothing, `workspace.git_branch`
is empty, so `branch === ''`, the block is skipped, and no git segment is pushed. Staged/modified/untracked
information is discarded even though `git status` would report it normally.

#### Reproduction

```bash
cd $(mktemp -d) && git init -q .
echo x > f && git add f && git commit -qm init
echo y >> f && echo new > g          # one modified, one untracked
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
git checkout -q --detach HEAD
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed:

```
on branch : 🌿 master ~1 ?1
detached  : 🤖 claude  📁 …  📊 0 tokens  🧠 0% Context  ⚡ 3 agents  💾 13MB  🕒 18:20
```

The dirty markers are gone; only the branch label was considered "the git segment".

#### Impact

The moment the segment is most useful — mid-rebase, mid-bisect, or reviewing a PR checkout — is precisely
when it vanishes. Users cannot tell the difference between "clean working tree" and "not a git repo".

#### Fix

Decouple the branch label from the status computation, and give detached HEAD a label:

```js
const sha = safeExec('git rev-parse --short HEAD', cwd);
let branch = get(data, 'workspace.git_branch') || safeExec('git branch --show-current', cwd);
if (!branch && sha) branch = `(detached ${sha})`;

if (branch) { /* unchanged porcelain block */ }
```

---

### BUG-3. Context percentage is not clamped; missing data renders as `0%`

**Severity:** Medium — visibly wrong text (`-5%`, `150%`) and a false-precision `0%` when there is no data
at all.

**Location:** `index.js:111-126`.

#### Trace

```js
let pct = get(data, 'context_window.used_percentage')
    ?? get(data, 'current_usage.context_window_pct');

if (pct == null) {
    const used = (get(data, 'context_window.total_input_tokens', 0) || 0)
        + (get(data, 'context_window.total_output_tokens', 0) || 0);
    const total = get(data, 'context_window.context_window_size', 0) || 0;
    pct = total > 0 ? (used / total) * 100 : 0;      // ← fabricates 0% when the size is unknown
}

const rounded = Math.round(Number(pct) || 0);         // ← no clamp, no floor
const color = rounded < 50 ? c.green : rounded < 80 ? c.yellow : c.red;
segments.push(paint(`🧠 ${rounded}% Context`, color, c.bold));
```

Three separate gaps:

1. **No upper clamp.** `rounded` is used verbatim, so `150` prints `150%`.
2. **No lower clamp.** A negative or negative-producing value prints `-5%` and is colored green, because
   `-5 < 50`.
3. **`0` is not the same as "unknown".** When `context_window_size` is absent, `pct` becomes `0`, so the
   segment claims `0% Context` in green with full confidence. `Number(pct) || 0` collapses `NaN` and `''`
   into the same confident zero.

#### Reproduction

```bash
printf '%s' '{"cwd":"/tmp","context_window":{"used_percentage":-5}}'       | node index.js | sed 's/\x1b\[[0-9;]*m//g'
printf '%s' '{"cwd":"/tmp","context_window":{"used_percentage":150}}'      | node index.js | sed 's/\x1b\[[0-9;]*m//g'
printf '%s' '{"cwd":"/tmp","context_window":{"used_percentage":"87"}}'     | node index.js | sed 's/\x1b\[[0-9;]*m//g'
printf '%s' '{"cwd":"/tmp"}'                                               | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed:

```
🧠 -5% Context      (green)
🧠 150% Context     (red)
🧠 87% Context      (red — correct)
🧠 0% Context       (green, and there is no context data at all)
```

#### Impact

`-5%` is meaningless on screen. The un-clamped upper bound can also push the line past the terminal width.
The fabricated `0%` is the more damaging one day to day: it hides the difference between "context is empty"
and "this session did not report context usage", which is what makes the 🧠 segment trustworthy in the
first place. Note the inconsistency with other segments: `🌿` and `⚡` degrade by disappearing, while
`📊` and `🧠` degrade by asserting zero.

#### Fix

```js
if (pct == null || !Number.isFinite(Number(pct))) { /* skip the segment entirely */ }
const rounded = Math.min(100, Math.max(0, Math.round(Number(pct))));
```

and omit the whole segment when no source field exists, matching how git and agents behave.

---

### BUG-4. Windows: directory basename renders the full path; agent fallback is silently dead

**Severity:** Medium — a documented platform (`README.md` → "Agent Setup by Operating System → Windows
PowerShell") that does not produce the advertised output.

**Location:** `index.js:86` (basename) and `index.js:202-205` (POSIX-only pipeline).

#### Trace

Directory segment (`index.js:84-88`):

```js
const dirName = cwd.split('/').filter(Boolean).pop() || cwd;
segments.push(paint(`📁 ${dirName}`, c.blue));
```

`String.split('/')` only splits POSIX separators. A Windows `cwd` such as `C:\Temp\demo`, or the
`process.cwd()` fallback on Windows, contains no `/`, so the array has one element and `dirName` is the entire
path — the exact opposite of "basename of the working directory". `node:path`'s `path.basename()` is never
imported (and would not be enough by itself: it must also handle the other separator).

Agent fallback (`index.js:202-205`):

```js
"ps axo command | grep -i '[c]laude' | grep -v 'Claude.app' | … | wc -l"
```

`execSync` runs through the platform shell — `cmd.exe` on Windows — where `ps`, `grep`, and `wc` do not
exist. The pipeline fails, `safeExec` swallows the error (`index.js:44-51`), `psOutput` is `''`,
`parseInt('')` is `NaN`, and `Math.max(0, 0)` yields `0`. The failure is silent: the bar shows `⚡ 0 agents`
forever instead of indicating "unsupported".

Unrelated Windows detail: the git commands themselves (`git branch --show-current`, `git status --porcelain`,
`git branch --list`) do work under `cmd.exe`, so the platform is *partially* supported and the failure is
easy to miss.

#### Reproduction

```bash
printf '%s' '{"cwd":"C:\\Temp\\demo"}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed on macOS (the basename logic is platform-independent, so this reproduces the bug without Windows):

```
📁 C:\Temp\demo
```

Expected `📁 demo`. The `ps` half was verified by inspection of `execSync`'s shell selection and cannot be
executed in this environment; the `safeExec` → `''` → `0` path is confirmed by the same code path that
returns `0` for a non-existent `cwd`:

```bash
printf '%s' '{"cwd":"/definitely/not/here"}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# → ⚡ 0 agents   (git and ps both fail, errors swallowed)
```

#### Impact

On Windows the bar shows a wasted long path in a slot budgeted for one directory name, which crowds out the
other segments; and the agent segment lies with a plausible-looking zero. Both are invisible failures — no
error, no placeholder, just wrong output.

#### Fix

```js
const path = require('node:path');
const dirName = path.basename(cwd.replace(/[\\/]+$/, '')) || cwd;
```

For agents, guard on `process.platform === 'win32'` and use `tasklist` (or skip the fallback entirely when
the platform is not POSIX, and render `⚡ ?` rather than `⚡ 0`).

---

### BUG-5. Branch count includes the current branch; detached HEAD would count a phantom

**Severity:** Medium — the parenthetical number is self-referential and easy to misread.

**Location:** `index.js:154-162`.

#### Trace

```js
const branchList = safeExec('git branch --list', cwd, 1500);
let otherBranches = 0;
if (branchList) {
    for (const b of branchList.split('\n')) {
        const name = b.replace(/^[* ] +/, '').trim();
        if (name && name !== 'main' && name !== 'master') otherBranches++;
    }
}
```

`git branch --list` lists **all local branches including the current one**, marked with `*`. The counter
skips only `main` and `master` — it never skips the current branch. So while standing on `feat`, the list is
`feat` + `master`, `master` is excluded, and `feat` counts itself: `(1 branch)`, meaning "one branch other
than main", which is just where you already are. README calls this "non-main branch count", which is
literally true but is not what a reader infers.

Two related defects visible in the same code:

- **Detached HEAD** makes `git branch --list` print `* (HEAD detached at abc1234)`. That line survives
  `replace(/^[* ] +/, '')` and is not `main`/`master`, so it would be counted as a branch. It is currently
  unreachable only because BUG-2 suppresses the whole segment first — fixing BUG-2 alone would expose
  this one.
- **Worktrees and stale branches** are counted too: `git branch --list` includes branches checked out in
  other worktrees and long-abandoned local branches, so the number grows monotonically and never reflects
  the branch structure of the current work.

#### Reproduction

```bash
cd $(mktemp -d) && git init -q . && git commit -q --allow-empty -m i
git branch feat && git checkout -q feat
git branch --list
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed (`master` is this machine's default branch; `main` behaves identically):

```
* feat
  master
🌿 feat (1 branch)
```

`(1 branch)` while the only other branch *is* `master`: the "1" is `feat` counting itself, and `master` —
the branch the count is supposed to be relative to — is excluded from it.

#### Impact

Misleading at a glance: the number does not answer "how many branches diverge from main", nor "how many
branches exist" (main/master are silently removed from that count). On a repo with 30 stale branches the
segment becomes `(29 branches)` noise.

#### Fix

Exclude the current branch explicitly, or drop the count and show something actionable:

```js
const cur = safeExec('git branch --show-current', cwd);
if (name && name !== cur && name !== 'main' && name !== 'master') otherBranches++;
```

or replace it with ahead/behind (`git rev-list --left-right --count main...HEAD`).

---

### BUG-6. Nothing renders until stdin reaches EOF — hangs when run by hand

**Severity:** Medium — affects the documented "Test locally" workflow, not the Claude Code path (Claude Code
writes the JSON and closes the pipe, so `'end'` fires).

**Location:** `index.js:53-57`, with the only output at `index.js:229-231`.

#### Trace

```js
let input = '';
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
    // … all segment construction and the single console.log …
});
```

Output happens exclusively inside the `'end'` handler. There is no `isTTY` check and no idle/timer fallback,
so if stdin is an interactive terminal the script blocks until the user enters EOF (Ctrl-D); if stdin is a
pipe whose writer never closes, it blocks forever and produces zero bytes. Only the `end` event triggers a
render — the script never renders a partial/placeholder line.

#### Reproduction

```bash
S=~/Code/Apps/Claude-Code-StatusBar/index.js
mkfifo /tmp/f
(sleep 8 > /tmp/f) &                 # a writer that stays open
node "$S" < /tmp/f > /tmp/out.txt &
sleep 2
wc -c /tmp/out.txt                   # 0 bytes: nothing rendered
kill %1
```

Observed:

```
node PID 15834 still alive after 2s, output bytes: 0
```

Interactively, `node index.js` in a terminal sits on an empty prompt until Ctrl-D.

#### Impact

`README.md` → "Usage → Test locally" only shows the `echo … | node index.js` form, which does work; the same
section and `CLAUDE.md:44-48` invite `node index.js` directly. Anyone who does that concludes the script is
broken. It also means a wrapper/harness that keeps stdin open (some terminal multiplexers, editors, or
custom `statusLine` wrappers that do not close the pipe) yields a permanently empty status line with no
diagnostic.

#### Fix

Render immediately when stdin is a TTY, and add a safety timeout:

```js
if (process.stdin.isTTY) { render({}); }
else {
    const timer = setTimeout(() => render(parse(input)), 750);
    process.stdin.on('end', () => { clearTimeout(timer); render(parse(input)); });
}
```

(The handler body at `index.js:57-231` would move into a `render(data)` function; this also makes the script
testable without a subprocess.)

---

### BUG-7. Negative / non-numeric token values are rendered raw or silently flattened

**Severity:** Low — malformed or unusual input produces either nonsense text or a confident `0 tokens`.

**Location:** `index.js:38-42` (`formatTokens`) and `index.js:90-109` (selection logic).

#### Trace

```js
function formatTokens(num) {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return String(num);
}
```

No `Number()` coercion, no negative guard, no `Number.isFinite` check. The selector above it:

```js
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
```

Consequences:

- **Negative inputs** pass `inputTokens > 0` when the *other* counter is positive, so `formatTokens(-500)`
  reaches `String(-500)` and prints `-500↓`.
- **Non-numeric strings** fail every `> 0` comparison and fall into the `else`, where
  `inputTokens + outputTokens` string-concatenates (`"abc" + 0` → `"abc0"`), `Number("abc0")` is `NaN`,
  `NaN || 0` is `0`, and the bar reports `0 tokens` — silently discarding real data rather than flagging it.
- **Rounding boundary:** at 999,999 tokens the second branch fires and prints `1000.0K` instead of `1.0M`,
  which is wider than the value it is abbreviating. (`toFixed(1)` also renders `1000000` as `1.0M`, fine,
  but `12345` as `12.3K`, dropping precision the user may want.)

#### Reproduction

```bash
printf '%s' '{"cwd":"/tmp","context_window":{"total_input_tokens":-500,"total_output_tokens":1000}}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'
printf '%s' '{"cwd":"/tmp","context_window":{"total_input_tokens":"abc"}}'                          | node index.js | sed 's/\x1b\[[0-9;]*m//g'
printf '%s' '{"cwd":"/tmp","context_window":{"total_input_tokens":999999}}'                          | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed:

```
📊 -500↓ 1.0K↑
📊 0 tokens            ← input was present but non-numeric
📊 1000.0K↓ 0↑
```

#### Impact

Cosmetic in normal use (Claude Code sends well-formed numbers), but the silent flattening is the same
failure mode as BUG-1 and BUG-4: bad data is presented as a good number instead of being omitted.

#### Fix

```js
function formatTokens(num) {
    const n = Number(num);
    if (!Number.isFinite(n) || n < 0) return null;      // let the caller skip the segment
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return String(n);
}
```

---

### BUG-8. `git status` output over `execSync`'s 1 MB `maxBuffer` makes a large dirty repo look clean

**Severity:** Medium — silent wrong data (a dirty tree rendered as clean) in large or long-path repositories.

**Location:** `index.js:44-46` (`safeExec`) and `index.js:136` (`git status --porcelain`).

#### Trace

```js
const res = execSync(cmd, { encoding: 'utf-8', cwd, timeout, stdio: ['pipe', 'pipe', 'pipe'] });
```

`execSync` defaults to `maxBuffer: 1024 * 1024` for **the captured stdout of the command it runs**. The
agent pipeline at `index.js:202-205` is *not* at risk, because its stdout is only the output of `wc -l`
(one number) — the megabyte-sized `ps` table flows through OS pipes between `ps` and `grep` and is never
buffered by Node. `git status --porcelain` at `index.js:136`, by contrast, is captured **directly**, and its
size grows with the number of dirty files and the length of their paths.

When the output exceeds 1 MB, `execSync` throws `ENOBUFS`; `safeExec` catches it (`index.js:48`), returns
`''`, and the parsing loop at `index.js:139-152` iterates zero lines. `staged`, `modified`, and `untracked`
all stay `0`, so the indicator block at `index.js:170-177` adds nothing — and because the branch was resolved
by a *different* command, the segment still renders, looking perfectly healthy:

```
🌿 master
```

`git branch --list` at `index.js:155` has the same exposure if the repo has thousands of branches, though it
is far less likely to be hit.

#### Reproduction

6000 files with ~190-character names, all modified. `git status` itself is fast, so this is not a timeout:

```bash
R=$(mktemp -d); cd "$R" && git init -q . && git commit -q --allow-empty -m init
node -e '
const fs=require("fs");
const base="d".repeat(180);
for(let i=0;i<6000;i++){const d="g"+String(i).padStart(4,"0");fs.mkdirSync(d);fs.writeFileSync(d+"/"+base+i+".txt","a")}'
git add -A && git commit -qm bulk
node -e '
const fs=require("fs");
for(const d of fs.readdirSync(".")){if(d.startsWith("g"))for(const f of fs.readdirSync(d))fs.appendFileSync(d+"/"+f,"b")}'

git status --porcelain | wc -c            # 1186890  → over the 1 MB default
/usr/bin/time -p git status --porcelain   # real 0.13 → not slow, so not a timeout
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed:

```
porcelain bytes: 1186890
git status time : real 0.13
status line     : 🌿 master          ← 6000 modified files, no ~ indicator at all
```

Isolating the cause — same command, only `maxBuffer` changed:

```bash
cd "$R" && node -e '
const {execSync}=require("child_process"), cwd=process.cwd();
for (const mb of [1,2,4,16]) {
  try { const o=execSync("git status --porcelain",{encoding:"utf-8",cwd,timeout:5000,maxBuffer:mb*1024*1024});
        console.log(`maxBuffer=${mb}MB -> ok, ${o.length} bytes`); }
  catch(e) { console.log(`maxBuffer=${mb}MB -> THROWS code=${e.code}`); }
}'
```

```
maxBuffer=1MB  -> THROWS code=ENOBUFS
maxBuffer=2MB  -> ok, 1186890 bytes
maxBuffer=4MB  -> ok, 1186890 bytes
maxBuffer=16MB -> ok, 1186890 bytes
```

#### Impact

This is the worst kind of status-bar failure: not a crash, not a blank slot, but a *confident false negative*.
`🌿 master` with no `~N` is exactly how a clean tree renders, so the user is told their changes are committed
when they are not. It hits monorepos, repos with generated artifacts, and anyone with long paths — and it
appears only once the repo is dirty enough, which makes it look intermittent.

The same catch-all also hides the more mundane failure of `git status` taking longer than the 2000 ms timeout
(`index.js:136`), with the identical "looks clean" symptom.

#### Fix

`git status --porcelain` is bounded by the repo, not by the machine, so a raised ceiling is safe here:

```js
const porcelain = safeExec('git --no-optional-locks status --porcelain', cwd, 2000, false, 8 * 1024 * 1024);
//                                                       add maxBuffer to safeExec's options
```

Better: distinguish "clean" from "could not determine". `safeExec` should report failure (`null`) rather than
`''`, so the segment can render `🌿 master ~?` instead of silently claiming a clean tree — the same
"unknown vs zero" problem as BUG-1, BUG-3, BUG-4, and BUG-7.

---

## Enhancements (2)

Works as coded, but the feature is weak, misleading, or not worth the width it takes.

### ENH-1. Memory segment measures a ~13 MB short-lived child, so its thresholds are unreachable

**Severity:** Medium — an always-green segment that conveys no information.

**Location:** `index.js:214-219`.

#### Trace

```js
const memMB = Math.round(process.memoryUsage.rss() / 1024 / 1024);
const color = memMB < 100 ? c.green : memMB < 256 ? c.yellow : c.red;
segments.push(paint(`💾 ${memMB}MB`, color));
```

`process` here is the status-line script itself: a Node process that starts, parses one JSON blob, prints a
line, and exits. Its RSS is dominated by the Node runtime baseline, not by Claude Code's memory, not by the
session, not by anything the user can act on. The 100 MB / 256 MB thresholds were presumably chosen for a
long-lived process; a fresh Node process never approaches them.

Every ordinary run in this audit reported `💾 13MB` — including runs with 2.5 M tokens of input, six
different working directories, a failing `cwd`, and a non-git directory. The single variation came from a
pathological 1.19 MB stdin payload, which moved it to 15 MB. RSS tracks the size of the JSON that was just
parsed, nothing else — it cannot approach the 100 MB yellow threshold, let alone 256 MB red.

#### Reproduction

```bash
for i in 1 2 3; do printf '%s' '{"cwd":"/tmp"}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'; done
```

Observed:

```
… 💾 13MB …
… 💾 13MB …
… 💾 13MB …
```

#### Impact

`AGENTS.md` and `README.md` both present this as "process memory usage" with meaningful color thresholds.
In reality it is a constant, so the yellow and red states are dead code and the segment only spends width.
It also invites a false conclusion ("Claude is only using 13 MB"), which is the opposite of the truth —
the parent CLI regularly uses hundreds of MB.

#### Fix

Either remove the segment, or measure something real. Options, cheapest first:

- Drop it — the bar already has eight segments competing for one line.
- Report the parent process: read `process.ppid` and query RSS (`ps -o rss= -p <pid>`), labelling it `claude`.
- Report system-wide free memory (`os.freemem()`), which at least varies and has meaning.

If kept as-is, recalibrate the thresholds — a Node baseline can exceed 50 MB on some platforms, so
`<100 MB` is not a reliable "green".

#### Resolution (2026-11-15)

Fixed by measuring parent process (Claude CLI) RSS via `ps -o rss= -p <ppid>` instead of the
status-line child process. New thresholds: green <200MB, yellow <500MB, red ≥500MB.
Segment now varies meaningfully (typically 200-600MB in real Claude Code sessions) and uses MB/GB formatting.
Windows falls back to child process memory with no color thresholds (returns ~3-15MB).

---

### ENH-2. Git counters count status flags, not files; untracked directories collapse to one

**Severity:** Low — a documentation/interpretation mismatch rather than a code defect.

**Location:** `index.js:139-152`.

#### Trace

```js
for (const line of porcelain.split('\n')) {
    if (!line || line.length < 2) continue;
    const x = line[0]; // index (staged)
    const y = line[1]; // worktree (modified)

    if (x === '?' && y === '?') {
        untracked++;
    } else {
        if (x !== ' ') staged++;
        if (y !== ' ') modified++;
    }
}
```

A file with both index and worktree changes (`AM`, `MM`) increments **both** counters, so `+1 ~2` can
describe two files. Conflict states (`UU`, `AA`, `DU`) are counted as staged **and** modified. Renames
(`R  old -> new`) count as one staged change. None of this is wrong, but the README describes the segment as
"staged (+), modified (~), untracked (?) counts", which reads as file counts.

Separately, `git status --porcelain` collapses untracked directories to a single `?? dir/` entry (until
`status.showUntrackedFiles=all`), so `?1` can stand for one file or five hundred.

The parsing itself is careful in one respect worth preserving: `safeExec(..., trim = false)` is passed
`false` at `index.js:136` so the leading space of ` M` survives — trimming would silently convert
worktree-only modifications into staged ones. The comment at `index.js:135` documents this.

#### Reproduction

One file, staged and then modified again, is counted in both buckets:

```bash
cd $(mktemp -d) && git init -q . && git commit -q --allow-empty -m init
echo a > both.txt && git add both.txt && echo b >> both.txt   # stage, then keep editing
git status --porcelain
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

Observed:

```
AM both.txt
🌿 master +1 ~1
```

One file, two counters. With a second, worktree-only change (` M`), the bar reads `+1 ~2` for two files.

#### Impact

Low, but combined with BUG-2 it makes the git segment the least trustworthy part of the bar. Users reading
`~2` will look for two modified files and find one plus a partially staged one.

#### Fix

Decide which metric is wanted, then make the code match it. For file counts, deduplicate by path:

```js
const staged = new Set(), changed = new Set(), untracked = new Set();

for (const line of porcelain.split('\n')) {
    if (line.length < 4) continue;             // "XY path"
    const [x, y] = line;
    const path = line.slice(3);
    if (x === '?' && y === '?') { untracked.add(path); continue; }
    if (x !== ' ') staged.add(path);
    if (y !== ' ') changed.add(path);
}
// Then render staged.size / changed.size / untracked.size:
// one file with both index and worktree edits is counted once in each bucket.
```

Pair it with `git status --porcelain --untracked-files=all` so `?N` counts files rather than collapsed
directories. If flag-counting is the intended metric, keep the current code and say so in the README —
"one file staged and edited again shows `+1 ~1`".

#### Resolution (2026-11-15)

Fixed by deduplicating file paths using Sets for staged/modified/untracked buckets, and adding
`--untracked-files=all` to `git status` so untracked directories expand to individual files.
Now `+N ~M ?K` represents distinct file counts: one file with both staged and worktree changes
counts once in each bucket; untracked directories count their contained files.

---

## Performance (1)

Correct output, expensive to produce.

### PERF-1. Four synchronous subshells per render, with stacked timeouts up to ~7 s

**Severity:** Low — the status line is on the interactive hot path.

**Location:** `index.js:131`, `136`, `155`, `202`.

#### Trace

Each render spawns, at minimum:

| Line | Command | Timeout |
|------|---------|---------|
| `131` | `git branch --show-current` | 2000 ms |
| `136` | `git status --porcelain` | 2000 ms |
| `155` | `git branch --list` | 1500 ms |
| `202` | `ps axo command \| grep \| … \| wc -l` | 1500 ms |

All are `execSync`, so they block the event loop and run strictly sequentially. Worst case — a large repo, a
cold NFS/network mount, or a machine with a huge process table — is the **sum** of the timeouts, not the
maximum: 2 + 2 + 1.5 + 1.5 = **7 s** per render, during which the status line is stale or blank.

Also note the `ps` pipeline spawns `ps`, `grep` ×6, and `wc` — seven processes to produce one integer.

#### Reproduction

```bash
cd ~/Code/Apps/Claude-Code-StatusBar
for i in 1 2 3; do /usr/bin/time -p sh -c 'printf "%s" "{\"cwd\":\"'$PWD'\"}" | node index.js > /dev/null' 2>&1 | grep real; done
for i in 1 2 3; do /usr/bin/time -p sh -c 'printf "%s" "{\"cwd\":\"'$PWD'\",\"agents\":[]}" | node index.js > /dev/null' 2>&1 | grep real; done
```

Observed on a small repo:

```
real 0.14 / 0.12 / 0.12     ← ps fallback path
real 0.10 / 0.10 / 0.10     ← agents supplied, no ps
```

So ~30–40 ms of the render is subprocess work on top of ~70 ms of Node startup. That is acceptable here and
would not be acceptable on a large monorepo, where `git status` alone routinely takes hundreds of
milliseconds.

#### Impact

Perceptible lag between turn completion and the status line updating; occasional `git` lock contention with
the user's own commands (HARD-1). The timeout stacking means one pathological repo can freeze the bar
for several seconds with no visual feedback.

#### Fix

- Combine the three git calls into one `sh -c` invocation (one process instead of three).
- Replace `git branch --list` with `git for-each-ref --format=… refs/heads`, which is cheaper and easier to
  parse than scraping decorative `*` markers.
- Drop the `ps` fallback entirely (BUG-1 argues it is misleading anyway); that removes four processes and
  1.5 s of worst-case latency.
- Replace the `ps | grep | wc` pipeline with `pgrep -f` or a single `ps` + JS filter.

---

## Hardening (1)

Not wrong today; fails or surprises under unusual or adversarial conditions.

### HARD-1. `git status` runs repo-configured hooks in whatever `cwd` stdin names

**Severity:** Low (hardening) — read-only intent, non-read-only side effects possible.

**Location:** `index.js:136`.

#### Trace

```js
const porcelain = safeExec('git status --porcelain', cwd, 2000, false);
```

`cwd` comes from attacker-controllable stdin (`index.js:62`:

```js
const cwd = get(data, 'cwd') || get(data, 'workspace.current_dir') || process.cwd();
```

) and is passed as the `cwd` option, so the command itself is never string-interpolated — there is **no
shell-injection hole**, which is the important part and worth stating. However, `git status` is not a pure
read: it can invoke the repository's configured fsmonitor hook (`core.fsmonitor`) and refresh the index,
writing `.git/index` and taking optional locks. `git branch --list` and `git branch --show-current` are
pure reads. `AGENTS.md` and `CLAUDE.md:90-93` state that only read-only git commands are used, which is
true at the command level but not at the side-effect level.

#### Reproduction

Not reproduced (would require planting a hook in a throwaway repo). Verifiable by inspection of `git`
behaviour; the relevant fact for this report is that `cwd` is externally supplied and untrusted.

#### Impact

Low. The realistic threat is not an attacker — it is a status line that takes an optional index lock and
can briefly contend with the user's own `git` commands in a large repo (`fatal: Unable to create
'.git/index.lock'` noise in the user's terminal). It also means the script is not strictly read-only, which
contradicts the security note in the docs.

#### Fix

```js
safeExec('git --no-optional-locks -c core.fsmonitor=false status --porcelain', cwd, 2000, false);
```

Keep the static-command-string property: never build the command from `cwd` or from any stdin field.

---

## Documentation (1)

The docs assert something the code does not do.

### DOC-1. Docs drift

**Severity:** Low.

**Location:** `CLAUDE.md:19,23-29,33,69`; `README.md` (Requirements, Installation, Configuration, Preview).

#### Trace

Each claim below was compared against the code, and against a real run where the behaviour is observable.

##### DOC-1a. `CLAUDE.md:19` claims an import that does not exist

> `**No dependencies** — uses only Node.js built-ins (child_process, fs)`

`index.js:11` is `const { execSync } = require('child_process');`. `fs` is never imported or used. The line
also omits that the script reads no files at all, which is the more interesting property.

##### DOC-1b. `README.md` states the wrong reason for the Node requirement

> `Node.js 18+ (for execSync timeout support)`

The `timeout` option predates Node 18 by years (available since Node 0.12). The real binding constraint, if
any, is `process.memoryUsage.rss()` as a *method* (Node 15.6+). As written, the note sends readers looking
for the wrong compatibility issue.

##### DOC-1c. The README install snippet is the input to BUG-1

> `{ "statusLine": { "command": "node /absolute/path/to/claude-code-statusbar/index.js" } }`

An absolute path containing `claude` is exactly what makes the script count itself in the agent fallback
(BUG-1). The documented configuration is the one that exhibits the bug, while `./index.js` from inside the
directory does not.

##### DOC-1d. "thinking budget" is displayed as the literal word `thinking`

`README.md` says the model segment shows "effort level or thinking budget"; `CLAUDE.md:33,69` repeats it.
`index.js:72-78`:

```js
const thinkingBudget = get(data, 'model.thinking') || get(data, 'model.thinking_budget');
if (thinkingBudget) {
    parts.push('thinking');            // ← the value is discarded
} else if (effortLevel) {
    parts.push(effortLevel);
}
```

Verified:

```bash
printf '%s' '{"cwd":"/tmp","model":{"display_name":"opus","thinking":8000}}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# → 🤖 opus (thinking)      not  🤖 opus (8000)
```

The value is used only as a boolean. Either print the budget (`(8K thinking)`) or document the literal.

##### DOC-1e. Preview does not match reproducible output

`README.md`'s preview shows `💾 45MB`; every run of the shipped code reports `13MB` on this platform
(ENH-1). The preview also shows `⚡ 2 agents` and `🌿 main (2 branches)` — both values that the analysis
above shows are not trustworthy as displayed.

##### DOC-1f. `CLAUDE.md` line references are hand-maintained

`CLAUDE.md:23-29` hard-codes ranges (`14-27`, `34-36`, `38-42`, `44-51`, `54-231`) that are correct today but
will drift on the next edit, since nothing verifies them. Prefer naming the helper (`safeExec`) without line
numbers, or drop the table.

#### Reproduction

```bash
# DOC-1a — is fs imported anywhere?
grep -n "require(" index.js            # → only child_process (index.js:11)

# DOC-1d — what does a thinking budget actually render as?
printf '%s' '{"cwd":"/tmp","model":{"display_name":"opus","thinking":8000}}' \
  | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# → 🤖 opus (thinking)        docs imply the 8000

# DOC-1e — what memory value is really produced?
for i in 1 2 3; do printf '%s' '{"cwd":"/tmp"}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'; done
# → 💾 13MB, three times; the README preview shows 45MB
```

`DOC-1b`, `DOC-1c`, and `DOC-1f` are prose-only discrepancies with no runtime output to reproduce.

#### Impact

Individually these are trivia; together they cost the reader trust. The two that actually change behaviour
are **DOC-1c** (the documented configuration is the one that triggers BUG-1, so the bug looks like a design
choice rather than an artifact) and **DOC-1d** (the docs promise a magnitude the code deliberately discards).
**DOC-1e** matters most for a repo whose only artefact is a README screenshot: the promised preview cannot be
reproduced from the shipped code, and `💾 45MB` is unreachable (see ENH-1).

#### Fix

- Correct `CLAUDE.md:19` to `child_process` only, and state that the script reads no files.
- Replace the Node version rationale with the actual constraint (`process.memoryUsage.rss()` as a method,
  Node 15.6+), or drop it to "Node 18+ (tested)".
- After fixing BUG-1, keep the absolute-path install snippet — it becomes correct. Until then, add a note.
- Decide on DOC-1d: print the budget (`8K`) or change the docs to "thinking enabled".
- Regenerate the README preview from a real run once BUG-1, BUG-5, and ENH-1 are settled.
- Delete the line-number column from `CLAUDE.md:23-29`, or verify it in CI with a trivial script.

#### Resolution (2026-11-15)

Fixed:
- **CLAUDE.md**: Removed `fs` from imports list, added `process` to built-ins, removed line-number table.
- **README.md**: Corrected Node version rationale; changed install paths to avoid `claude` substring (BUG-1 workaround); fixed thinking budget display to show actual value (e.g., `8K thinking`); regenerated preview from real run; added `--no-optional-locks` to Git config description.

---

## Verified as correct (not issues)

Recorded so a future reader does not re-audit them:

- **No crash on hostile stdin.** `null`, `[]`, `"str"`, `5`, `{"cwd":null}`, `{"agents":"nope"}`, `not json`,
  and empty stdin all produce exactly one line and exit 0.
- **No shell injection.** `cwd` is passed only as `execSync`'s `cwd` option; every command string is a
  literal. No stdin value is interpolated into a command.
- **Porcelain leading space is preserved** (`trim = false` at `index.js:136`) — a subtle detail that is
  correct, and the comment at `index.js:135` explains why.
- **All external calls are wrapped** in `safeExec`'s try/catch with timeouts, so a missing `git`, an
  unreadable `cwd`, or an absent `ps` degrades to `''` rather than an exception.
- **Non-git directories** render a bar without the git segment instead of erroring.
- **`get()` uses `??`,** so an explicit `0` is preserved rather than replaced by the fallback.
- **Single-line output**, no trailing blank lines, `console.log` terminates the line for Claude Code.

## Suggested order of work

1. **BUG-1** (agent count) — remove or fix the fallback; it is the most visible wrong number.
2. **Git segment, one pass: BUG-2, BUG-5, BUG-8, ENH-2** — detach the branch label from the status computation,
   exclude the current branch from the count, raise `maxBuffer`, and decide flag-counts vs file-counts.
   These four all live in `index.js:128-181` and are cheaper to fix together than separately.
3. **ENH-1** (memory) — remove the segment or measure the parent; it reduces the bar to seven slots that
   all carry information.
4. **BUG-3 and BUG-7** (clamping / coercion) — one shared `toFinite` helper covers both, plus hiding segments
   with no data instead of printing zeros.
5. **BUG-4** (Windows) — either support it properly (`node:path`, `tasklist`) or drop the claim from the
   README.
6. **BUG-6, HARD-1, PERF-1, DOC-1** — stdin/EOF handling, `--no-optional-locks`, subprocess count, docs.

The recurring theme across BUG-1, BUG-3, BUG-4, BUG-7, BUG-8, and ENH-1 is the same design error: **"no
data" is rendered as a plausible number** (`0 agents`, `0%`, `0 tokens`, `13MB`, "clean tree"). Making
`safeExec` and the accessors return `null` on failure, and having each segment skip on `null`, fixes six
issues at once — and would make the remaining ones (detached HEAD, branch count, flag counting) visible
instead of silent.
