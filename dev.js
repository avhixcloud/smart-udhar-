const { spawn } = require('child_process');
const path = require('path');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(label, cwd, args) {
  const child = spawn(npmCmd, args, {
    cwd: path.join(__dirname, cwd),
    shell: true,
    stdio: ['inherit', 'pipe', 'pipe'],
  });

  const prefix = (chunk) =>
    chunk
      .toString()
      .split(/\r?\n/)
      .filter((line, i, arr) => line.length > 0 || i < arr.length - 1)
      .map((line) => `[${label}] ${line}`)
      .join('\n') + '\n';

  child.stdout.on('data', (chunk) => process.stdout.write(prefix(chunk)));
  child.stderr.on('data', (chunk) => process.stderr.write(prefix(chunk)));
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${label}] exited with code ${code}`);
    }
  });
  return child;
}

const backend = run('backend', 'backend', ['run', 'dev']);
const frontend = run('frontend', 'frontend', ['run', 'dev']);

function shutdown() {
  backend.kill('SIGINT');
  frontend.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
