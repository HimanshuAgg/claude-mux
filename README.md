# claude-mux

> Switch between multiple Claude Code accounts (personal, work, etc.) with a single command.

```
$ claude-mux use work
✔ Switched to work.  (OAuth)

$ claude-mux use personal
✔ Switched to personal.  (OAuth)
```

---

## Two authentication modes

Claude Code supports two completely different ways to authenticate. `claude-mux` handles **both**:

| Mode | You use… | claude-mux command |
|------|----------|-------------------|
| **OAuth** (Claude Max / Pro subscription) | `/login` inside Claude Code | `claude-mux capture` |
| **API key** (Anthropic Console / pay-per-token) | `ANTHROPIC_API_KEY` | `claude-mux add` |

**If you use `/login`, you want the OAuth mode.** This is the most common setup for Claude Max and Pro subscribers. No API key is needed.

---

## How it works

### OAuth mode (`/login` users)

When you run `/login`, Claude Code stores your session at `~/.claude/.credentials.json`. `claude-mux capture` copies that file to a named slot. `claude-mux use` swaps it back.

```
After /login (personal)      After /login (work)
─────────────────────────    ─────────────────────────
claude-mux capture personal  claude-mux capture work
  → saves to               →   saves to
    ~/.claude-switch/            ~/.claude-switch/
    oauth/personal.json          oauth/work.json

claude-mux use personal
  → copies personal.json → ~/.claude/.credentials.json
  → restart Claude Code → it picks up the personal session
```

### API-key mode

Claude Code supports an `apiKeyHelper` setting: a shell script whose stdout becomes the active API key. `claude-mux setup` wires that up once; `claude-mux use <name>` then flips which key the helper returns — no restart needed.

---

## Requirements

| Dependency | Version | Notes |
|-----------|---------|-------|
| Node.js | ≥ 16 | |
| `jq` | any | API-key mode only · `brew install jq` / `apt install jq` |
| Claude Code | any | `npm install -g @anthropic-ai/claude-code` |

---

## Quick start — OAuth mode (you use `/login`)

```bash
# 1. Install
npm install -g claude-mux

# 2. Log in as your personal account inside Claude Code
#    Open Claude Code and run:  /login
#    Complete the browser flow, then back in your terminal:
claude-mux capture personal --email you@personal.com

# 3. Log in as your work account
#    Open Claude Code and run:  /logout  then  /login  (with work account)
#    Complete the browser flow, then:
claude-mux capture work --email you@company.com

# 4. Switch any time — then restart Claude Code
claude-mux use personal
claude-mux use work
```

> **Important:** After `claude-mux use`, you must restart Claude Code (close and reopen)
> or start a new `claude` session for it to pick up the switched credentials.

---

## Quick start — API-key mode

```bash
# 1. Install
npm install -g claude-mux

# 2. Add accounts (keys from console.anthropic.com)
claude-mux add personal    # prompts for API key
claude-mux add work        # prompts for API key

# 3. Wire up Claude Code (one-time)
claude-mux setup

# 4. Switch any time — no restart needed
claude-mux use personal
claude-mux use work
```

---

## Installation

### Option A — Global npm install (recommended)

```bash
npm install -g claude-mux
```

### Option B — From source

```bash
git clone https://github.com/your-org/claude-mux.git
cd claude-mux
npm install
npm run build
npm install -g .
```

### Option C — Without installing (npx)

```bash
npx claude-mux --help
```

---

## Command reference

### `claude-mux capture [name] [--email <address>]`

**OAuth mode only.** Save the currently logged-in `/login` session as a named account.

```bash
# Step 1: In Claude Code, run /login and complete browser auth
# Step 2: Back in terminal:
claude-mux capture personal --email you@personal.com
claude-mux capture work     --email you@company.com
```

The `--email` flag is optional — it's just a display label to help you tell accounts apart.

---

### `claude-mux add [name] [api-key]`

**API-key mode only.** Add or update an account using an Anthropic API key (from `console.anthropic.com`).

```bash
claude-mux add                          # fully interactive
claude-mux add personal                 # prompts for key only
claude-mux add personal sk-ant-...      # non-interactive
```

---

### `claude-mux use [name]`

Switch the active account. Works for both OAuth and API-key accounts.

```bash
claude-mux use work
claude-mux use                          # interactive picker
```

- **OAuth accounts**: writes saved credentials to `~/.claude/.credentials.json`. Restart Claude Code after switching.
- **API-key accounts**: updates the active pointer; `apiKeyHelper` picks it up automatically for the next Claude Code session.

---

### `claude-mux list`

Show all stored accounts. The active one is marked with `▶`.

```
────────────────────────────────────────────────────
  Stored accounts
────────────────────────────────────────────────────
  ▶ personal  [oauth]   you@personal.com    5/25/2026
    work      [oauth]   you@company.com     5/25/2026
    ci        [apikey]  sk-a...xyz          5/25/2026
────────────────────────────────────────────────────
  3 account(s)  •  active: personal
────────────────────────────────────────────────────
```

---

### `claude-mux remove [name]`

Delete an account (aliases: `delete`, `rm`). Also removes saved OAuth credentials for that account.

```bash
claude-mux remove work
claude-mux rm work        # alias
```

---

### `claude-mux current`

Display the currently active account.

---

### `claude-mux status`

Show a full health summary — account types, active account, integration status, and file paths.

---

### `claude-mux setup`

**API-key mode only.** Wire `apiKeyHelper` into Claude Code's settings. Run once after first `add`.

---

### `claude-mux unsetup`

Remove the `apiKeyHelper` entry from Claude Code settings.

---

## File layout

```
~/.claude-switch/
├── accounts.json            # Account registry (mode 600)
├── api-key-helper.sh        # Used by apiKeyHelper (mode 700)
└── oauth/
    ├── personal.json        # Saved credentials for 'personal' (mode 600)
    └── work.json            # Saved credentials for 'work'    (mode 600)

~/.claude/
├── .credentials.json        # Active session (written by /login or claude-mux use)
└── settings.json            # apiKeyHelper set here by claude-mux setup
```

---

## Troubleshooting

### After `claude-mux use`, Claude Code still shows the old account

For **OAuth accounts**, you must restart Claude Code after switching. The credentials file is read once at startup.

### `capture` says "No active session found"

You need to run `/login` inside Claude Code **before** running `claude-mux capture`. The workflow is always: login first, capture second.

### Switching between an OAuth account and an API-key account

These are different auth types. When you `use` an OAuth account, Claude Code reads `~/.claude/.credentials.json`. When you `use` an API-key account, Claude Code calls the `apiKeyHelper` script. Make sure you've run `claude-mux setup` if you have any API-key accounts.

### OAuth credentials expired / need re-login

```bash
# In Claude Code: /login  (with your target account)
# Then:
claude-mux capture <name>    # overwrites the saved slot with fresh credentials
```

### `jq: command not found` (API-key mode only)

```bash
brew install jq        # macOS
sudo apt install jq    # Ubuntu/Debian
```

The helper script falls back to `python3` automatically, but `jq` is more reliable.

### Checking which account Claude Code is actually using

Inside Claude Code, run `/status`. The `Auth token` field will show:
- `CLAUDE_CODE_OAUTH_TOKEN` → logged in via OAuth (your subscription)
- `ANTHROPIC_API_KEY` → using an API key

---

## Security

See [SECURITY.md](SECURITY.md) for the full security model. In brief:

- Saved OAuth credentials are stored with mode **600** (owner read/write only).
- API keys are stored with mode **600**.
- Keys and tokens are never printed in full in CLI output.
- No network calls are made by `claude-mux` itself.

---

## Contributing

Pull requests welcome. Please open an issue first for significant changes.

```bash
git clone https://github.com/your-org/claude-mux.git
cd claude-mux
npm install
npm run dev -- --help    # run via ts-node
npm run build            # compile to dist/
```

---

## License

MIT
