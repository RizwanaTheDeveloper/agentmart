import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const settings = { ...parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8')), ...process.env };
if (!settings.DATABASE_URL?.trim()) throw Error('Set DATABASE_URL in backend/.env before opening the backup tables.');
const database = new URL(settings.DATABASE_URL);
database.searchParams.set('schema', 'public');
const validate = process.argv.includes('--validate');
const all = process.argv.includes('--all');
const args = validate ? ['validate'] : ['studio', '--port', '5555', ...process.argv.slice(2).filter(arg => arg !== '--all')];
const child = spawn(process.execPath, [
  fileURLToPath(new URL('../node_modules/prisma/build/index.js', import.meta.url)),
  ...args, '--schema', all ? 'prisma/all-tables.schema.prisma' : 'prisma/backup.schema.prisma',
], {
  cwd: root,
  env: { ...settings, BACKUP_DATABASE_URL: database.href },
  stdio: 'inherit',
  windowsHide: true,
});
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
