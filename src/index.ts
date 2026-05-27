#!/usr/bin/env node
/**
 * claude-mux – Switch between multiple Claude Code accounts with ease.
 *
 * Commands
 *   add [name]          Add an API-key account
 *   capture [name]      Capture current /login session as a named OAuth account
 *   use [name]          Activate an account
 *   list                List all stored accounts
 *   remove [name]       Delete a stored account
 *   current             Show the active account
 *   status              Check Claude Code integration status
 *   setup               Install the apiKeyHelper into Claude Code settings (API-key accounts)
 *   unsetup             Remove the apiKeyHelper from Claude Code settings
 */

import chalk from 'chalk';
import inquirer from 'inquirer';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { execSync } from 'child_process';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

import { AccountStore, CLAUDE_CREDENTIALS_FILE, oauthCredentialsPath } from './storage';
import {
  installApiKeyHelper,
  uninstallApiKeyHelper,
  getInstalledHelperPath,
  paths as claudePaths,
} from './config';

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const store = new AccountStore();

function maskKey(key: string): string {
  if (key.length <= 8) return '****';
  return key.slice(0, 4) + '...' + key.slice(-4);
}

function validateApiKey(key: string): boolean {
  return key.trim().length >= 20;
}

function printDivider(): void {
  console.log(chalk.gray('─'.repeat(52)));
}

function printSuccess(msg: string): void {
  console.log(chalk.green('✔ ') + msg);
}

function printError(msg: string): void {
  console.error(chalk.red('✖ ') + msg);
}

function printWarning(msg: string): void {
  console.warn(chalk.yellow('⚠ ') + msg);
}

function printInfo(msg: string): void {
  console.log(chalk.cyan('ℹ ') + msg);
}

// ─────────────────────────────────────────────
// Commands
// ─────────────────────────────────────────────

// ── add ──────────────────────────────────────

async function cmdAdd(name?: string, apiKey?: string): Promise<void> {
  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Account name (e.g. personal, work):',
      when: !name,
      validate: (v: string) => (v.trim().length > 0 ? true : 'Name cannot be empty.'),
    },
    {
      type: 'password',
      name: 'apiKey',
      message: 'Anthropic API key (from console.anthropic.com):',
      mask: '*',
      when: !apiKey,
      validate: (v: string) =>
        validateApiKey(v) ? true : 'Key looks too short — please double-check.',
    },
  ]);

  const resolvedName = (name ?? (answers.name as string)).trim();
  const resolvedKey = (apiKey ?? (answers.apiKey as string)).trim();

  if (!validateApiKey(resolvedKey)) {
    printError('API key looks invalid (too short).');
    process.exit(1);
  }

  const isUpdate = store.exists(resolvedName);
  store.addApiKeyAccount(resolvedName, resolvedKey);

  printSuccess(
    `Account ${chalk.bold(resolvedName)} ${isUpdate ? 'updated' : 'added'} ` +
      chalk.gray('(API key)')
  );
  if (store.getActiveName() === resolvedName) {
    printInfo(`${chalk.bold(resolvedName)} is now the active account.`);
  }
  if (!getInstalledHelperPath()) {
    console.log('');
    printWarning(
      'Run ' + chalk.bold('claude-mux setup') + ' once to wire API-key accounts into Claude Code.'
    );
  }
}

// ── capture ───────────────────────────────────

async function cmdCapture(name?: string, email?: string): Promise<void> {
  console.log('');
  console.log(chalk.bold('  Capture current /login session'));
  printDivider();
  console.log('  This saves the credentials from your current Claude Code');
  console.log('  /login session so you can switch back to them later.');
  console.log('');
  console.log('  ' + chalk.cyan('Before running this:'));
  console.log('  1. Open Claude Code in a terminal');
  console.log('  2. Run ' + chalk.bold('/login') + ' and complete the browser flow');
  console.log('  3. Come back here and run this command');
  printDivider();
  console.log('');

  // Check credentials exist right now
  let sessionExists = fs.existsSync(CLAUDE_CREDENTIALS_FILE);
  if (!sessionExists && process.platform === 'darwin') {
    const username = os.userInfo().username || process.env.USER || '';
    if (username) {
      try {
        const data = execSync(
          `security find-generic-password -a "${username}" -w -s "Claude Code-credentials"`,
          { stdio: ['pipe', 'pipe', 'ignore'] }
        );
        if (data && data.length > 0) {
          sessionExists = true;
        }
      } catch {
        // failed or missing
      }
    }
  }
  if (!sessionExists) {
    printError(`No active session found in macOS Keychain or at ${CLAUDE_CREDENTIALS_FILE}`);
    printInfo('Run /login inside Claude Code first, then retry.');
    process.exit(1);
  }

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Name for this account (e.g. personal, work):',
      when: !name,
      validate: (v: string) => (v.trim().length > 0 ? true : 'Name cannot be empty.'),
    },
    {
      type: 'input',
      name: 'email',
      message: 'Email address (optional, for display only):',
      when: !email,
    },
  ]);

  const resolvedName = (name ?? (answers.name as string)).trim();
  const resolvedEmail = (email ?? (answers.email as string | undefined))?.trim() || undefined;

  const isUpdate = store.exists(resolvedName) && store.getAccount(resolvedName)?.type === 'oauth';

  store.captureOAuthAccount(resolvedName, resolvedEmail);

  printSuccess(
    `Account ${chalk.bold(resolvedName)} ${isUpdate ? 'updated' : 'captured'} ` +
      chalk.gray('(OAuth / /login)')
  );
  if (resolvedEmail) {
    printInfo(`Email: ${resolvedEmail}`);
  }
  printInfo(`Credentials saved to ${oauthCredentialsPath(resolvedName)}`);
  console.log('');
  printInfo(
    `Switch to this account any time with: ${chalk.bold('claude-mux use ' + resolvedName)}`
  );
}

// ── use ──────────────────────────────────────

async function cmdUse(name?: string): Promise<void> {
  const accounts = store.listAccounts();

  if (accounts.length === 0) {
    printError('No accounts stored.');
    console.log('');
    printInfo('For API-key accounts:   ' + chalk.bold('claude-mux add'));
    printInfo('For /login accounts:    ' + chalk.bold('claude-mux capture'));
    process.exit(1);
  }

  let resolvedName = name;

  if (!resolvedName) {
    const { chosen } = await inquirer.prompt([
      {
        type: 'list',
        name: 'chosen',
        message: 'Select account to activate:',
        choices: accounts.map((a) => ({
          name:
            chalk.bold(a.name) +
            '  ' +
            chalk.gray(a.type === 'oauth' ? `OAuth${a.email ? ' · ' + a.email : ''}` : 'API key') +
            (store.getActiveName() === a.name ? chalk.cyan('  (active)') : ''),
          value: a.name,
        })),
      },
    ]);
    resolvedName = chosen as string;
  }

  if (!store.exists(resolvedName)) {
    printError(`Account "${resolvedName}" not found.`);
    printInfo(`Available: ${accounts.map((a) => a.name).join(', ')}`);
    process.exit(1);
  }

  const account = store.getAccount(resolvedName)!;
  store.setActive(resolvedName);

  if (account.type === 'oauth') {
    // Swap the credentials file
    const dest = store.restoreOAuthCredentials(resolvedName);
    printSuccess(`Switched to ${chalk.bold(resolvedName)} ${chalk.gray('(OAuth)')}`);
    printInfo(`Credentials written to ${dest}`);
    printInfo('Restart Claude Code (or open a new session) for the switch to take effect.');
  } else {
    // API key — apiKeyHelper does the work automatically
    printSuccess(`Switched to ${chalk.bold(resolvedName)} ${chalk.gray('(API key)')}`);
    const helper = getInstalledHelperPath();
    if (!helper) {
      console.log('');
      printWarning('Claude Code integration not set up. Run: ' + chalk.bold('claude-mux setup'));
    }
  }
}

// ── list ─────────────────────────────────────

function cmdList(): void {
  const accounts = store.listAccounts();

  if (accounts.length === 0) {
    printInfo('No accounts stored.');
    printInfo('API-key accounts:  claude-mux add');
    printInfo('/login accounts:   claude-mux capture');
    return;
  }

  const activeName = store.getActiveName();
  printDivider();
  console.log(chalk.bold('  Stored accounts'));
  printDivider();

  for (const a of accounts) {
    const active = a.name === activeName;
    const bullet = active ? chalk.green('▶') : chalk.gray(' ');
    const nameStr = active ? chalk.green(chalk.bold(a.name)) : chalk.white(a.name);
    const typeTag = a.type === 'oauth' ? chalk.blue('[oauth]') : chalk.yellow('[apikey]');
    const detail =
      a.type === 'oauth' ? chalk.gray(a.email ?? '') : chalk.gray(maskKey(a.apiKey ?? ''));
    const dateStr = chalk.gray(new Date(a.updatedAt).toLocaleDateString());
    console.log(`  ${bullet} ${nameStr}  ${typeTag}  ${detail}  ${dateStr}`);
  }

  printDivider();
  console.log(
    `  ${accounts.length} account(s)` +
      (activeName ? `  •  active: ${chalk.green(activeName)}` : '')
  );
  printDivider();
}

// ── remove ───────────────────────────────────

async function cmdRemove(name?: string): Promise<void> {
  const accounts = store.listAccounts();
  if (accounts.length === 0) {
    printError('No accounts stored.');
    process.exit(1);
  }

  let resolvedName = name;
  if (!resolvedName) {
    const { chosen } = await inquirer.prompt([
      {
        type: 'list',
        name: 'chosen',
        message: 'Select account to remove:',
        choices: accounts.map((a) => a.name),
      },
    ]);
    resolvedName = chosen as string;
  }

  if (!store.exists(resolvedName)) {
    printError(`Account "${resolvedName}" not found.`);
    process.exit(1);
  }

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: `Remove account ${chalk.bold(resolvedName)}? This cannot be undone.`,
      default: false,
    },
  ]);

  if (!confirm) {
    printInfo('Aborted.');
    return;
  }

  const wasActive = store.getActiveName() === resolvedName;
  store.deleteAccount(resolvedName);
  printSuccess(`Account ${chalk.bold(resolvedName)} removed.`);

  if (wasActive) {
    const newActive = store.getActiveName();
    if (newActive) {
      printInfo(`Active account changed to ${chalk.bold(newActive)}.`);
    } else {
      printWarning('No active account. Run: claude-mux use');
    }
  }
}

// ── current ──────────────────────────────────

function cmdCurrent(): void {
  const account = store.getActive();
  if (!account) {
    printWarning('No active account. Run: claude-mux use <name>');
    process.exit(1);
  }

  printDivider();
  console.log(chalk.bold('  Active account'));
  printDivider();
  console.log(`  Name   ${chalk.green(chalk.bold(account.name))}`);
  console.log(
    `  Type   ${account.type === 'oauth' ? chalk.blue('OAuth  (/login)') : chalk.yellow('API key')}`
  );
  if (account.type === 'oauth') {
    if (account.email) console.log(`  Email  ${chalk.gray(account.email)}`);
    const saved = oauthCredentialsPath(account.name);
    console.log(
      `  Creds  ${chalk.gray(fs.existsSync(saved) ? '✔ saved' : '✖ missing — re-run capture')}`
    );
  } else {
    console.log(`  Key    ${chalk.gray(maskKey(account.apiKey ?? ''))}`);
  }
  console.log(`  Since  ${chalk.gray(new Date(account.updatedAt).toLocaleString())}`);
  printDivider();
}

// ── status ───────────────────────────────────

function cmdStatus(): void {
  const accounts = store.listAccounts();
  const active = store.getActive();
  const helper = getInstalledHelperPath();
  const apikeyCount = accounts.filter((a) => a.type === 'apikey').length;
  const oauthCount = accounts.filter((a) => a.type === 'oauth').length;

  printDivider();
  console.log(chalk.bold('  claude-mux status'));
  printDivider();

  if (accounts.length === 0) {
    console.log(`  Accounts      ${chalk.red('none')}`);
  } else {
    console.log(
      `  Accounts      ${chalk.green(accounts.length + ' stored')}` +
        chalk.gray(`  (${apikeyCount} api-key, ${oauthCount} oauth)`)
    );
  }

  const activeLine = active
    ? chalk.green(active.name) +
      '  ' +
      chalk.gray(active.type === 'oauth' ? '(OAuth)' : '(API key)')
    : chalk.yellow('none — run: claude-mux use <name>');
  console.log(`  Active        ${activeLine}`);

  // API-key integration
  if (apikeyCount > 0) {
    if (helper) {
      const ok = fs.existsSync(helper);
      console.log(
        `  API-key setup ${ok ? chalk.green('installed ✔') : chalk.red('helper missing — re-run setup')}`
      );
    } else {
      console.log(`  API-key setup ${chalk.yellow('not configured — run: claude-mux setup')}`);
    }
  }

  // OAuth status
  if (oauthCount > 0) {
    const liveCredsExist = fs.existsSync(CLAUDE_CREDENTIALS_FILE);
    console.log(
      `  OAuth creds   ${liveCredsExist ? chalk.green('live session exists ✔') : chalk.gray('no active session')}`
    );
  }

  console.log(`  Config file   ${chalk.gray(store.getConfigPath())}`);
  console.log(`  Settings file ${chalk.gray(claudePaths.claudeSettingsFile)}`);
  printDivider();
}

// ── setup ────────────────────────────────────

async function cmdSetup(): Promise<void> {
  const scriptSrc = path.join(__dirname, '..', 'src', 'api-key-helper.sh');
  const scriptDest = path.join(os.homedir(), '.claude-switch', 'api-key-helper.sh');

  if (!fs.existsSync(scriptDest)) {
    if (fs.existsSync(scriptSrc)) {
      fs.copyFileSync(scriptSrc, scriptDest);
      fs.chmodSync(scriptDest, 0o700);
      printSuccess(`Helper script copied to ${scriptDest}`);
    } else {
      printError(`Could not find api-key-helper.sh at ${scriptSrc}`);
      printInfo('Make sure you ran: npm run build  (or: npm install -g .)');
      process.exit(1);
    }
  } else {
    printInfo(`Helper script already exists at ${scriptDest}`);
  }

  const changed = installApiKeyHelper(scriptDest);
  if (changed) {
    printSuccess(`apiKeyHelper set in ${chalk.bold(claudePaths.claudeSettingsFile)}`);
    printInfo(`Backup saved to ${claudePaths.claudeSettingsBackup}`);
  } else {
    printInfo('apiKeyHelper already configured — nothing changed.');
  }

  console.log('');
  printSuccess('Setup complete! API-key accounts will now work automatically.');
  printInfo(`Switch with: ${chalk.bold('claude-mux use <name>')}`);
}

// ── unsetup ──────────────────────────────────

async function cmdUnsetup(): Promise<void> {
  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: 'Remove claude-mux from Claude Code settings?',
      default: false,
    },
  ]);
  if (!confirm) {
    printInfo('Aborted.');
    return;
  }

  const removed = uninstallApiKeyHelper();
  if (removed) {
    printSuccess('apiKeyHelper removed from Claude Code settings.');
    printInfo(`Backup saved to ${claudePaths.claudeSettingsBackup}`);
  } else {
    printInfo('apiKeyHelper was not set — nothing to remove.');
  }
}

// ─────────────────────────────────────────────
// CLI Definition
// ─────────────────────────────────────────────

yargs(hideBin(process.argv))
  .scriptName('claude-mux')
  .usage('$0 <command> [options]')

  // ── add ──────────────────────────────────
  .command(
    'add [name] [api-key]',
    'Add an API-key account (from console.anthropic.com)',
    (y) =>
      y
        .positional('name', { type: 'string', describe: 'Account name (e.g. personal)' })
        .positional('api-key', { type: 'string', describe: 'Anthropic API key' }),
    async (argv) => {
      await cmdAdd(argv.name, argv['api-key']);
    }
  )

  // ── capture ──────────────────────────────
  .command(
    'capture [name]',
    'Capture your current /login session as a named OAuth account',
    (y) =>
      y
        .positional('name', { type: 'string', describe: 'Account name (e.g. personal)' })
        .option('email', { type: 'string', describe: 'Email address (display only)' }),
    async (argv) => {
      await cmdCapture(argv.name, argv.email);
    }
  )

  // ── use ──────────────────────────────────
  .command(
    'use [name]',
    'Switch to a stored account',
    (y) => y.positional('name', { type: 'string', describe: 'Account name to activate' }),
    async (argv) => {
      await cmdUse(argv.name);
    }
  )

  // ── list ─────────────────────────────────
  .command(
    'list',
    'List all stored accounts',
    () => {},
    () => {
      cmdList();
    }
  )

  // ── remove ───────────────────────────────
  .command(
    ['remove [name]', 'delete [name]', 'rm [name]'],
    'Remove a stored account',
    (y) => y.positional('name', { type: 'string', describe: 'Account name to remove' }),
    async (argv) => {
      await cmdRemove(argv.name);
    }
  )

  // ── current ──────────────────────────────
  .command(
    'current',
    'Show the active account',
    () => {},
    () => {
      cmdCurrent();
    }
  )

  // ── status ───────────────────────────────
  .command(
    'status',
    'Check Claude Code integration status',
    () => {},
    () => {
      cmdStatus();
    }
  )

  // ── setup ────────────────────────────────
  .command(
    'setup',
    'Wire API-key accounts into Claude Code (one-time)',
    () => {},
    async () => {
      await cmdSetup();
    }
  )

  // ── unsetup ──────────────────────────────
  .command(
    'unsetup',
    'Remove claude-mux from Claude Code settings',
    () => {},
    async () => {
      await cmdUnsetup();
    }
  )

  .demandCommand(1, chalk.red('Please specify a command. Run with --help for usage.'))
  .strict()
  .alias('h', 'help')
  .alias('v', 'version')
  .wrap(Math.min(100, process.stdout.columns ?? 80))
  .epilog(
    chalk.gray(
      'Docs: https://github.com/your-org/claude-mux\n' +
        'Report bugs: https://github.com/your-org/claude-mux/issues'
    )
  )
  .parse();
