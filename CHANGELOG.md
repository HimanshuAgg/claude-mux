# Changelog

All notable changes to `claude-mux` will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
This project uses [Semantic Versioning](https://semver.org/).

---

## [0.1.0] — 2026-05-25

### Added

- `claude-mux add [name] [api-key]` — add or update a named account (interactive or non-interactive)
- `claude-mux use [name]` — switch the active account
- `claude-mux list` — list all stored accounts with active indicator
- `claude-mux remove [name]` — delete an account (aliases: `delete`, `rm`)
- `claude-mux current` — show the active account
- `claude-mux status` — show full integration health summary
- `claude-mux setup` — install `apiKeyHelper` into Claude Code's `settings.json`
- `claude-mux unsetup` — remove `apiKeyHelper` from Claude Code settings
- File-based account storage at `~/.claude-switch/accounts.json` (mode 600)
- `api-key-helper.sh` with `jq` primary path and `python3` fallback
- First account added is auto-activated
- Automatic active-account reassignment when the active account is deleted
- Masked key display (first 4 + last 4 chars) in all output commands
- Colour-coded output via chalk (green = success, red = error, yellow = warning)
- Backup of original `~/.claude/settings.json` before any modification
