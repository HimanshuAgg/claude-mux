import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync, execFileSync } from 'child_process';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export type AccountType = 'apikey' | 'oauth';

export interface Account {
  name: string;
  type: AccountType;
  /** Present only for type=apikey accounts */
  apiKey?: string;
  /** Email shown by /login — stored for display purposes only */
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountsConfig {
  version: string;
  active: string | null;
  accounts: { [name: string]: Account };
}

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

export const CONFIG_DIR = path.join(os.homedir(), '.claude-switch');
export const CONFIG_FILE = path.join(CONFIG_DIR, 'accounts.json');

/** Where Claude Code stores OAuth session credentials */
export const CLAUDE_CREDENTIALS_FILE = path.join(os.homedir(), '.claude', '.credentials.json');

/** Per-account OAuth credentials directory: ~/.claude-switch/<name>/credentials.json */
export function oauthCredentialsPath(name: string): string {
  return path.join(CONFIG_DIR, 'oauth', `${name}.json`);
}

const CONFIG_VERSION = '1.1';

const DEFAULT_CONFIG: AccountsConfig = {
  version: CONFIG_VERSION,
  active: null,
  accounts: {},
};

// ─────────────────────────────────────────────
// AccountStore
// ─────────────────────────────────────────────

export class AccountStore {
  private configPath: string;
  private config: AccountsConfig;

  constructor(configPath: string = CONFIG_FILE) {
    this.configPath = configPath;
    this.config = this.load();
  }

  // ── Private helpers ────────────────────────

  private load(): AccountsConfig {
    try {
      this.ensureConfigDir();
      if (!fs.existsSync(this.configPath)) {
        this.write(DEFAULT_CONFIG);
        return { ...DEFAULT_CONFIG, accounts: {} };
      }
      const raw = fs.readFileSync(this.configPath, 'utf-8');
      const parsed = JSON.parse(raw) as AccountsConfig;
      // Migrate v1.0 records (apiKey present but no type field)
      const accounts: { [name: string]: Account } = {};
      for (const [k, v] of Object.entries(parsed.accounts ?? {})) {
        accounts[k] = {
          ...v,
          type: v.type ?? (v.apiKey ? 'apikey' : 'oauth'),
        };
      }
      return {
        version: CONFIG_VERSION,
        active: parsed.active ?? null,
        accounts,
      };
    } catch {
      return { ...DEFAULT_CONFIG, accounts: {} };
    }
  }

  private write(config: AccountsConfig): void {
    this.ensureConfigDir();
    const json = JSON.stringify(config, null, 2);
    fs.writeFileSync(this.configPath, json, { mode: 0o600, encoding: 'utf-8' });
    fs.chmodSync(this.configPath, 0o600);
  }

  private save(): void {
    this.write(this.config);
  }

  private ensureConfigDir(): void {
    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    }
  }

  // ── API-key accounts ───────────────────────

  /** Add or overwrite an API-key account */
  addApiKeyAccount(name: string, apiKey: string): Account {
    const now = new Date().toISOString();
    const existing = this.config.accounts[name];
    const account: Account = {
      name,
      type: 'apikey',
      apiKey,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.config.accounts[name] = account;
    if (this.config.active === null) this.config.active = name;
    this.save();
    return account;
  }

  // ── OAuth accounts ─────────────────────────

  /**
   * Capture current ~/.claude/.credentials.json or macOS Keychain credentials into
   * ~/.claude-switch/oauth/<name>.json and register the account.
   */
  captureOAuthAccount(name: string, email?: string): Account {
    const dest = oauthCredentialsPath(name);
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true, mode: 0o700 });
    }

    let credentialsCaptured = false;

    // Try macOS Keychain first
    if (process.platform === 'darwin') {
      const username = os.userInfo().username || process.env.USER || '';
      if (username) {
        try {
          const data = execSync(
            `security find-generic-password -a "${username}" -w -s "Claude Code-credentials"`,
            { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] }
          ).trim();
          if (data) {
            fs.writeFileSync(dest, data, { mode: 0o600, encoding: 'utf-8' });
            credentialsCaptured = true;
          }
        } catch {
          // Keychain entry not found or failed, will fall back to file check
        }
      }
    }

    // Fallback to file-based credentials
    if (!credentialsCaptured) {
      const src = CLAUDE_CREDENTIALS_FILE;
      if (!fs.existsSync(src)) {
        throw new Error(
          `No active session found in macOS Keychain or at ${src}.\n` +
            `  → Run /login inside Claude Code first, then re-run: claude-mux capture ${name}`
        );
      }
      fs.copyFileSync(src, dest);
      fs.chmodSync(dest, 0o600);
    }

    const now = new Date().toISOString();
    const existing = this.config.accounts[name];
    const account: Account = {
      name,
      type: 'oauth',
      email,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.config.accounts[name] = account;
    if (this.config.active === null) this.config.active = name;
    this.save();
    return account;
  }

  /**
   * Restore a saved OAuth credentials file to ~/.claude/.credentials.json and macOS Keychain.
   * Returns the path that was restored.
   */
  restoreOAuthCredentials(name: string): string {
    const account = this.config.accounts[name];
    if (!account) throw new Error(`Account "${name}" not found.`);
    if (account.type !== 'oauth') {
      throw new Error(`"${name}" is an API-key account, not an OAuth account.`);
    }

    const src = oauthCredentialsPath(name);
    if (!fs.existsSync(src)) {
      throw new Error(
        `Saved credentials for "${name}" are missing at ${src}.\n` +
          `  → Re-capture with: claude-mux capture ${name}`
      );
    }

    const data = fs.readFileSync(src, 'utf-8').trim();

    // On macOS, also restore to the macOS Keychain
    if (process.platform === 'darwin') {
      const username = os.userInfo().username || process.env.USER || '';
      if (username) {
        try {
          execFileSync('security', [
            'add-generic-password',
            '-a',
            username,
            '-s',
            'Claude Code-credentials',
            '-w',
            data,
            '-U',
          ]);
        } catch {
          // Keychain update failed, but we will still write to file
        }
      }
    }

    // Also write to standard credentials file
    const destDir = path.dirname(CLAUDE_CREDENTIALS_FILE);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(CLAUDE_CREDENTIALS_FILE, data, { mode: 0o600, encoding: 'utf-8' });
    return CLAUDE_CREDENTIALS_FILE;
  }

  // ── Shared ─────────────────────────────────

  getAccount(name: string): Account | null {
    return this.config.accounts[name] ?? null;
  }

  listAccounts(): Account[] {
    return Object.values(this.config.accounts).sort((a, b) => a.name.localeCompare(b.name));
  }

  setActive(name: string): void {
    if (!this.config.accounts[name]) throw new Error(`Account "${name}" not found.`);
    this.config.active = name;
    this.save();
  }

  getActive(): Account | null {
    if (!this.config.active) return null;
    return this.config.accounts[this.config.active] ?? null;
  }

  getActiveName(): string | null {
    return this.config.active;
  }

  deleteAccount(name: string): void {
    if (!this.config.accounts[name]) throw new Error(`Account "${name}" not found.`);

    // Also remove saved OAuth credentials if present
    const credsPath = oauthCredentialsPath(name);
    if (fs.existsSync(credsPath)) fs.unlinkSync(credsPath);

    delete this.config.accounts[name];
    if (this.config.active === name) {
      const remaining = Object.keys(this.config.accounts);
      this.config.active = remaining.length > 0 ? remaining[0] : null;
    }
    this.save();
  }

  exists(name: string): boolean {
    return name in this.config.accounts;
  }

  count(): number {
    return Object.keys(this.config.accounts).length;
  }

  getConfigPath(): string {
    return this.configPath;
  }

  getConfigDir(): string {
    return path.dirname(this.configPath);
  }
}
