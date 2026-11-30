import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { loadEnv } from 'vite';
import { assertTestDatabaseUrl, resolveTestDatabaseUrl } from './test-database-url';

// Executado uma vez antes da suíte: garante que o banco de teste existe e
// está com todas as migrations aplicadas. O `prisma migrate deploy` cria o
// banco quando ele ainda não existe.
export default function setup(): void {
  const root = path.resolve(__dirname, '..');
  const env = { ...loadEnv('test', root, ''), ...process.env };
  const testDatabaseUrl = resolveTestDatabaseUrl(env);
  assertTestDatabaseUrl(testDatabaseUrl);

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
}
