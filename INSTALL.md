# Installation Guide

This guide covers every supported way to install `claude-mux` and the one-time setup needed to connect it to Claude Code.

---

## Prerequisites

Before you start, make sure you have:

- **Node.js ≥ 16** — `node --version`
- **jq** — `which jq` (install with `brew install jq` or `apt install jq`)
- **Claude Code** — `npm install -g @anthropic-ai/claude-code`
- At least one **Anthropic API key** from [console.anthropic.com](https://console.anthropic.com/keys)

---

## Option A — Global npm install (recommended)

```bash
npm install -g claude-mux
```

Verify it's available:

```bash
claude-mux --help
```

---

## Option B — From source

Use this if you want the latest unreleased changes or want to contribute.

```bash
# 1. Clone the repository
git clone https://github.com/your-org/claude-mux.git
cd claude-mux

# 2. Install dependencies
npm install

# 3. Compile TypeScript
npm run build

# 4. Install globally
npm install -g .
```

---

## Option C — Without installing (npx)

You can run any command without installing:

```bash
npx claude-mux --help
npx claude-mux list
```

Note: `npx` downloads the package on first run. The `setup` command still works — it writes files to `~/.claude-switch/` and `~/.claude/settings.json` as normal.

---

## Post-install: First-time setup

### Which mode are you using?

| If you… | Use this mode |
|---------|--------------|
| Log in with `/login` inside Claude Code (Max / Pro subscription) | **OAuth mode** |
| Set `ANTHROPIC_API_KEY` or use Console keys | **API-key mode** |

---

### OAuth mode — `/login` users (most common)

#### Step 1 — Log in and capture your first account

```bash
# Open Claude Code in a terminal and run:  /login
# Complete the browser flow, then back in your terminal:
claude-mux capture personal --email you@personal.com
```

#### Step 2 — Log in and capture your second account

```bash
# Inside Claude Code, run:  /logout  then  /login  (with your work account)
# Back in your terminal:
claude-mux capture work --email you@company.com
```

#### Step 3 — Switch and restart

```bash
claude-mux use personal
# Then restart Claude Code (close + reopen, or start a new session)
```

> Credentials are read at Claude Code startup, so a restart is required after each switch.

---

### API-key mode — Console key users

#### Step 1 — Add your accounts

```bash
claude-mux add personal    # will prompt for your API key (input is hidden)
claude-mux add work        # repeat for each account
```

Or supply the key directly (useful in scripts):

```bash
claude-mux add personal sk-ant-api03-...
```

#### Step 2 — Wire up Claude Code (one-time)

```bash
claude-mux setup
```

This copies `api-key-helper.sh` to `~/.claude-switch/` and adds `"apiKeyHelper"` to `~/.claude/settings.json`. Your original settings file is backed up automatically.

#### Step 3 — Switch and go (no restart needed)

```bash
claude-mux use personal
claude "summarise this file"    # uses personal key

claude-mux use work
claude "write unit tests"       # uses work key
```

---

## Verifying the installation

```bash
claude-mux status
```

Expected output when everything is working:

```
────────────────────────────────────────────────────
  claude-mux status
────────────────────────────────────────────────────
  Accounts      2 stored
  Active        personal
  Integration   installed ✔
  Helper path   /Users/you/.claude-switch/api-key-helper.sh
  Config file   /Users/you/.claude-switch/accounts.json
  Settings file /Users/you/.claude/settings.json
────────────────────────────────────────────────────
```

---

## Uninstalling

### Remove Claude Code integration only

```bash
claude-mux unsetup
```

This removes the `apiKeyHelper` entry from Claude Code settings. Your stored accounts are untouched.

### Remove claude-mux completely

```bash
# 1. Remove Claude Code integration
claude-mux unsetup

# 2. Delete stored accounts
rm -rf ~/.claude-switch/

# 3. Uninstall the package
npm uninstall -g claude-mux
```

---

## Upgrading

```bash
npm update -g claude-mux
```

After upgrading, re-run `claude-mux setup` if the major version changed, to ensure the helper script is updated.

---

## Troubleshooting

See the [Troubleshooting section in README.md](README.md#troubleshooting) for common issues.
