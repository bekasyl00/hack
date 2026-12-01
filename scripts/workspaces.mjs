import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const mode = process.argv[2];
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const workspaces = [
  ['@everyday/contracts', 'packages/contracts/package.json'],
  ['@everyday/api', 'apps/api/package.json'],
  ['@everyday/web', 'apps/web/package.json']
].filter(([, file]) => existsSync(file));
const webHasScript = (script) => {
  const file = 'apps/web/package.json';
  if (!existsSync(file)) return false;
  return Boolean(JSON.parse(readFileSync(file, 'utf8')).scripts?.[script]);
};

function run(workspace, script) {
  return new Promise((resolve) => {
    const child = spawn(npm, ['run', script, '--workspace', workspace], { stdio: 'inherit' });
    child.on('error', (err) => { console.error(err); resolve(1); });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

if (mode === 'dev') {
  const contractBuild = await run('@everyday/contracts', 'build');
  if (contractBuild !== 0) process.exit(contractBuild);
  const targets = [['@everyday/api', 'dev']];
  if (webHasScript('dev')) targets.push(['@everyday/web', 'dev']);
  const children = targets.map(([workspace]) => spawn(npm, ['run', 'dev', '--workspace', workspace], { stdio: 'inherit' }));
  const stop = () => children.forEach((child) => child.kill('SIGTERM'));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  for (const child of children) child.on('exit', (code) => { if (code && code !== 0) process.exitCode = code; stop(); });
} else {
  const selected = mode === 'test' ? workspaces.filter(([name]) => name === '@everyday/api') : workspaces;
  if (mode === 'typecheck' || mode === 'test') {
    const contractBuild = await run('@everyday/contracts', 'build');
    if (contractBuild !== 0) process.exit(contractBuild);
  }
  for (const [workspace] of selected) {
    if (workspace === '@everyday/web' && !webHasScript(mode)) continue;
    const code = await run(workspace, mode);
    if (code !== 0) process.exit(code);
  }
}
