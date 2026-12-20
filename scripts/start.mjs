import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const file = fileURLToPath(new URL('../outputs/Foxlight.app', import.meta.url));
if (!existsSync(file)) {
  console.error('Сначала выполните npm run build');
  process.exit(1);
}
const child = spawn('open', [file], { stdio: 'inherit' });
child.on('error', () => { console.error('Откройте ' + file); process.exitCode = 1; });
child.on('exit', code => { if (code !== 0) process.exitCode = 1; });
