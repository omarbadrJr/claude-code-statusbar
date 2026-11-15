# Enhancements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement enhancements from ISSUES.md to improve status bar accuracy and usefulness.

**Architecture:** Two independent enhancements — ENH-1 (memory segment) and ENH-2 (git segment file counting). Both modify `index.js` segment logic with defensive fallbacks.

**Tech Stack:** Node.js built-ins only (`child_process`, `process`)

**Spec:** `ISSUES.md` (ENH-1 lines 685-740, ENH-2 lines 750-832)

## Global Constraints

- **No dependencies** — only Node.js built-ins (`child_process`, `process`)
- **Preserve segment order** — 8 segments remain in same order unless explicitly changed
- **Defensive coding** — stdin may be empty/malformed; process/git lookups may fail; preserve timeouts and error handling
- **Syntax check** — `node --check index.js` after every change
- **Manual testing** — exercise valid, empty, malformed, partial JSON; test in non-Git directories

---

## ENH-1: Memory Segment — Parent Process RSS (✅ COMPLETED)

**Resolution:** Fixed by measuring parent process (Claude CLI) RSS via `ps -o rss= -p <ppid>` instead of the status-line child process. New thresholds: green <200MB, yellow <500MB, red ≥500MB. Segment now varies meaningfully (typically 200-600MB in real Claude Code sessions) and uses MB/GB formatting. Windows falls back to child process memory.

### Tasks (completed):
- [x] Task 1: Add `getParentMemoryMB()` helper
- [x] Task 2: Update memory segment thresholds and formatting
- [x] Task 3: Update documentation (README.md, CLAUDE.md)
- [x] Task 4: Mark ENH-1 resolved in ISSUES.md

---

## ENH-2: Git Segment — Count Files, Not Flags

**Goal:** Change Git segment counters from flag-counting to file-counting (deduplicate by path), and expand untracked to count files inside directories.

**Severity:** Low — documentation/interpretation mismatch

**Location:** `index.js:139-152`

### Current Problems:
1. One file with staged + worktree changes (`AM`) → `+1 ~1` (counts as 2 files)
2. Conflict states (`UU`, `AA`, `DU`) double-count
3. Untracked directories collapse: `?? dir/` → `?1` (could be 500 files)

### Review Focus
1. **Empty repo** — no git segment at all (degraded gracefully)
2. **Rename detection** — `R  old -> new` should count as 1 staged file
3. **Submodules** — may appear in porcelain, handle gracefully
4. **Performance** — Set operations on large repos (thousands of files)
5. **Windows paths** — path separator in `line.slice(3)` works for POSIX porcelain output

---

### Task 5: Refactor Git segment to count files (deduplicate by path)

**Files:**
- Modify: `index.js:139-152` (git porcelain parsing loop)

**Interfaces:**
- Consumes: `porcelain` string from `safeExec('git status --porcelain --untracked-files=all', cwd, 2000, false)`
- Produces: `stagedCount`, `modifiedCount`, `untrackedCount` as numbers

- [ ] **Step 1: Write the failing test**

```bash
# Reproduce current double-count bug
cd $(mktemp -d) && git init -q . && git commit -q --allow-empty -m init
echo a > both.txt && git add both.txt && echo b >> both.txt
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# Current: 🌿 master +1 ~1  (one file, two counters - BUG)
# Expected after fix: 🌿 master +1 ~1  (but now means 1 staged file, 1 modified file - deduped)
```

- [ ] **Step 2: Verify current behavior shows the bug**

Run test above — confirms `AM both.txt` → `+1 ~1` (one file counted in both buckets)

- [ ] **Step 3: Implement file-deduplicating parsing**

Replace the parsing loop at `index.js:139-152`:

```js
// Add --untracked-files=all to count files inside untracked directories
const porcelain = safeExec('git --no-optional-locks status --porcelain --untracked-files=all', cwd, 2000, false);
let staged = 0, modified = 0, untracked = 0;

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
```

- [ ] **Step 4: Run test to verify fix**

```bash
# Test 1: One file staged then modified (AM)
cd $(mktemp -d) && git init -q . && git commit -q --allow-empty -m init
echo a > both.txt && git add both.txt && echo b >> both.txt
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# Expected: 🌿 master +1 ~1  (1 file in staged set, 1 file in modified set)

# Test 2: Two files - one staged only, one modified only
cd $(mktemp -d) && git init -q . && git commit -q --allow-empty -m init
echo a > staged.txt && git add staged.txt
echo b > modified.txt && git add modified.txt && echo c >> modified.txt
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# Expected: 🌿 master +1 ~1  (different files in each set)

# Test 3: Untracked directory with multiple files
cd $(mktemp -d) && git init -q . && git commit -q --allow-empty -m init
mkdir -p untracked_dir && echo a > untracked_dir/a.txt && echo b > untracked_dir/b.txt
printf '{"cwd":"%s"}' "$PWD" | node index.js | sed 's/\x1b\[[0-9;]*m//g'
# Expected: 🌿 master ?2  (counts files, not directory)
```

- [ ] **Step 5: Commit**

```bash
git add index.js
git commit -m "feat: git segment counts files (deduplicated), expands untracked dirs"
```

---

### Task 6: Update documentation for ENH-2

**Files:**
- Modify: `README.md` (Features table Git description)
- Modify: `CLAUDE.md` (Segment 5 description, Data Sources table)

- [ ] **Step 1: Update README.md Features table**

Change Git row from:
```
| 🌿 **Git** | Branch name, non-main branch count, and staged (+), modified (~), untracked (?) counts |
```
To:
```
| 🌿 **Git** | Branch name, non-main branch count, and staged (+), modified (~), untracked (?) file counts (deduplicated); untracked expands directories |
```

- [ ] **Step 2: Update CLAUDE.md**

- Segment 5: "Git — branch name + other branch count + staged (+), modified (~), untracked (?) **file** counts via `git status --porcelain --untracked-files=all`"
- Data Sources: Git Status → Primary: `git status --porcelain --untracked-files=all` (file-deduplicated)

- [ ] **Step 3: Verify**

```bash
node --check index.js
printf '{"cwd":"/tmp"}' | node index.js | sed 's/\x1b\[[0-9;]*m//g'
```

- [ ] **Step 4: Commit**

```bash
git add README.md CLAUDE.md
git commit -m "docs: update git segment documentation for file-counting behavior"
```

---

### Task 7: Mark ENH-2 as resolved in ISSUES.md

**Files:**
- Modify: `ISSUES.md`

- [ ] **Step 1: Add resolution note to ENH-2 section**

Append to ENH-2 in ISSUES.md:

```
#### Resolution (2026-11-15)

Fixed by deduplicating file paths using Sets for staged/modified/untracked buckets, and adding
`--untracked-files=all` to `git status` so untracked directories expand to individual files.
Now `+N ~M ?K` represents distinct file counts: one file with both staged and worktree changes
counts once in each bucket; untracked directories count their contained files.
```

- [ ] **Step 2: Verify no regressions**

```bash
# Test all scenarios
echo '{"model":{"display_name":"claude"},"cwd":"/tmp"}' | node index.js
echo '{"model":{"display_name":"claude-opus-5-5","effort":"high"},"cwd":"/tmp","context_window":{"total_input_tokens":12300,"total_output_tokens":4100,"used_percentage":42},"workspace":{"git_branch":"main"},"agents":[{}]}' | node index.js
echo '' | node index.js
echo 'not json' | node index.js
# Test in git repo with various states
```

- [ ] **Step 3: Commit**

```bash
git add ISSUES.md
git commit -m "chore: mark ENH-2 resolved in issue tracker"
```