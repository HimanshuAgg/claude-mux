#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# claude-mux  –  api-key-helper.sh
#
# Called by Claude Code via the `apiKeyHelper` setting.
# Must print ONLY the API key to stdout (no trailing newline is fine).
# Any error must be silent (Claude Code will fall back to no key).
#
# Requirements: jq  (brew install jq  /  apt install jq)
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

CONFIG_FILE="${HOME}/.claude-switch/accounts.json"

# ── Sanity checks ─────────────────────────────────────────────────────────────

if ! command -v jq &>/dev/null; then
  # jq missing — try a pure-bash JSON extract as fallback
  # This is deliberately minimal; install jq for reliability.
  if [[ ! -f "$CONFIG_FILE" ]]; then
    exit 1
  fi
  # Extract active account name with basic grep/sed (no jq)
  ACTIVE=$(grep -o '"active"[[:space:]]*:[[:space:]]*"[^"]*"' "$CONFIG_FILE" \
    | sed 's/.*: *"\(.*\)"/\1/' | head -1)
  if [[ -z "$ACTIVE" || "$ACTIVE" == "null" ]]; then
    exit 1
  fi
  # Extract the apiKey for that account
  # Look for the account block and grab its apiKey value
  # This is fragile — really, just install jq
  python3 -c "
import json, sys
with open('$CONFIG_FILE') as f:
    d = json.load(f)
active = d.get('active')
if not active:
    sys.exit(1)
key = d.get('accounts', {}).get(active, {}).get('apiKey', '')
if not key:
    sys.exit(1)
print(key, end='')
" 2>/dev/null
  exit $?
fi

# ── jq path ───────────────────────────────────────────────────────────────────

if [[ ! -f "$CONFIG_FILE" ]]; then
  exit 1
fi

ACTIVE=$(jq -r '.active // empty' "$CONFIG_FILE" 2>/dev/null)

if [[ -z "$ACTIVE" ]]; then
  exit 1
fi

API_KEY=$(jq -r --arg name "$ACTIVE" '.accounts[$name].apiKey // empty' \
  "$CONFIG_FILE" 2>/dev/null)

if [[ -z "$API_KEY" ]]; then
  exit 1
fi

printf '%s' "$API_KEY"
