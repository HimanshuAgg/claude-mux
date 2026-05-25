/**
 * config.ts
 * Manages the Claude Code ~/.claude/settings.json integration.
 * Reads/writes the apiKeyHelper field so Claude Code automatically
 * picks up whichever account is currently active in claude-mux.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const CLAUDE_CONFIG_DIR = path.join(os.homedir(), '.claude');
const CLAUDE_SETTINGS_FILE = path.join(CLAUDE_CONFIG_DIR, 'settings.json');
const CLAUDE_SETTINGS_BACKUP = path.join(CLAUDE_CONFIG_DIR, 'settings.json.claude-mux-backup');

export interface ClaudeSettings {
  apiKeyHelper?: string;
  [key: string]: unknown;
}

/** Read Claude Code's settings.json, returning {} if missing or unreadable */
export function readClaudeSettings(): ClaudeSettings {
  try {
    if (!fs.existsSync(CLAUDE_SETTINGS_FILE)) return {};
    const raw = fs.readFileSync(CLAUDE_SETTINGS_FILE, 'utf-8');
    return JSON.parse(raw) as ClaudeSettings;
  } catch {
    return {};
  }
}

/** Write settings back to disk */
function writeClaudeSettings(settings: ClaudeSettings): void {
  if (!fs.existsSync(CLAUDE_CONFIG_DIR)) {
    fs.mkdirSync(CLAUDE_CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
  fs.writeFileSync(CLAUDE_SETTINGS_FILE, JSON.stringify(settings, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
}

/**
 * Install the apiKeyHelper path into Claude Code's settings.json.
 * Backs up the original file first.
 * Returns true if the file was changed, false if it was already correct.
 */
export function installApiKeyHelper(helperScriptPath: string): boolean {
  const settings = readClaudeSettings();

  // Already set to this exact path — nothing to do
  if (settings.apiKeyHelper === helperScriptPath) return false;

  // Backup original
  if (fs.existsSync(CLAUDE_SETTINGS_FILE)) {
    fs.copyFileSync(CLAUDE_SETTINGS_FILE, CLAUDE_SETTINGS_BACKUP);
  }

  settings.apiKeyHelper = helperScriptPath;
  writeClaudeSettings(settings);
  return true;
}

/**
 * Remove the apiKeyHelper key from Claude Code's settings.json.
 * Returns true if it was present and removed.
 */
export function uninstallApiKeyHelper(): boolean {
  const settings = readClaudeSettings();
  if (!settings.apiKeyHelper) return false;

  // Backup first
  if (fs.existsSync(CLAUDE_SETTINGS_FILE)) {
    fs.copyFileSync(CLAUDE_SETTINGS_FILE, CLAUDE_SETTINGS_BACKUP);
  }

  delete settings.apiKeyHelper;
  writeClaudeSettings(settings);
  return true;
}

/** Return the configured apiKeyHelper path, or null */
export function getInstalledHelperPath(): string | null {
  return readClaudeSettings().apiKeyHelper ?? null;
}

/** Paths exposed for display in CLI messages */
export const paths = {
  claudeSettingsFile: CLAUDE_SETTINGS_FILE,
  claudeSettingsBackup: CLAUDE_SETTINGS_BACKUP,
  claudeConfigDir: CLAUDE_CONFIG_DIR,
};
