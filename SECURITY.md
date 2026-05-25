# Security

This document describes how `claude-mux` stores and handles API keys.

---

## Storage model

API keys are stored in a plain JSON file on your local machine:

```
~/.claude-switch/accounts.json
```

### File permissions

| File | Mode | Meaning |
|------|------|---------|
| `~/.claude-switch/` | `700` | Only you can read/enter the directory |
| `accounts.json` | `600` | Only you can read or write the file |
| `api-key-helper.sh` | `700` | Only you can read or execute the script |

`claude-mux` sets these permissions explicitly every time it writes to disk. If you copy the directory to another machine, check that modes are preserved.

---

## What is stored

```json
{
  "version": "1.0",
  "active": "personal",
  "accounts": {
    "personal": {
      "name": "personal",
      "apiKey": "sk-ant-...",
      "createdAt": "2026-05-25T00:00:00.000Z",
      "updatedAt": "2026-05-25T00:00:00.000Z"
    }
  }
}
```

Keys are stored **in plaintext**. This is intentional: Claude Code's `apiKeyHelper` mechanism requires the script to output the raw key to stdout. Encrypting at rest would provide minimal protection because the decryption key would also need to live on disk.

---

## What is NOT stored

- Passwords or passphrases
- OAuth tokens
- Any usage data or conversation content

---

## Display masking

The CLI never prints a full API key. In all output commands (`list`, `current`, `status`) only the first 4 and last 4 characters are shown:

```
sk-a...0abc
```

---

## No network access

`claude-mux` itself makes zero network requests. It only reads and writes local files.

---

## Claude Code integration

`claude-mux setup` adds the following to `~/.claude/settings.json`:

```json
{
  "apiKeyHelper": "/Users/<you>/.claude-switch/api-key-helper.sh"
}
```

Claude Code calls this script before each session and uses its stdout as the API key. The script reads `accounts.json`, extracts the active key, and prints it — nothing else.

A backup of your original `settings.json` is saved as `settings.json.claude-mux-backup` before any modification.

---

## Recommendations

1. **Don't share `~/.claude-switch/`** with anyone or commit it to version control. Add it to your global `.gitignore`:

   ```
   # ~/.gitignore_global
   .claude-switch/
   ```

2. **Rotate keys regularly.** Update a key in `claude-mux` with:

   ```bash
   claude-mux add <name> <new-key>   # overwrites the existing entry
   ```

3. **Use a secrets manager for high-security environments.** For teams or CI, consider storing keys in 1Password, Vault, or AWS Secrets Manager and pointing `apiKeyHelper` at a script that fetches from there instead.

4. **Revoke keys on compromise.** If `accounts.json` is ever exposed, immediately revoke all stored keys in the [Anthropic console](https://console.anthropic.com) and regenerate them.

5. **Verify file permissions after restore.** If you restore from a backup, check:

   ```bash
   ls -la ~/.claude-switch/
   # drwx------  accounts.json  api-key-helper.sh
   ```

---

## Reporting a vulnerability

Please open a private security advisory on GitHub rather than a public issue.
