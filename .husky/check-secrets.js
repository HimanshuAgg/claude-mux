#!/usr/bin/env node
const { execSync } = require('child_process');
const fs = require('fs');

console.log('🔒 Scanning staged files for API keys & secrets...');

try {
  // Get list of staged files
  const stagedFiles = execSync('git diff --cached --name-only --diff-filter=ACM', { encoding: 'utf-8' })
    .split('\n')
    .filter(Boolean);

  const secretsPatterns = [
    {
      name: 'Anthropic API Key',
      regex: /sk-ant-[a-zA-Z0-9-]{30,}/g,
    },
    {
      name: 'OAuth Session Access Token',
      regex: /"accessToken"\s*:\s*"[a-zA-Z0-9_-]{40,}"/g,
    }
  ];

  let foundSecrets = false;

  for (const file of stagedFiles) {
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) continue;

    // Ignore documentation or standard lockfiles
    if (
      file === 'package-lock.json' ||
      file === 'SECURITY.md' ||
      file === 'README.md' ||
      file === 'CHANGELOG.md'
    ) {
      continue;
    }

    const content = fs.readFileSync(file, 'utf-8');

    for (const pattern of secretsPatterns) {
      if (pattern.regex.test(content)) {
        console.error(`\x1b[31m❌ ERROR: Detected potential ${pattern.name} in file: ${file}\x1b[0m`);
        foundSecrets = true;
      }
    }
  }

  if (foundSecrets) {
    console.error(
      '\x1b[31m🛑 Commit aborted to prevent credentials leak. Please remove the secrets and try again.\x1b[0m'
    );
    process.exit(1);
  } else {
    console.log('\x1b[32m✔ No secrets found in staged files.\x1b[0m');
  }
} catch (error) {
  console.error('Warning: Secrets scan failed to run:', error.message);
}
