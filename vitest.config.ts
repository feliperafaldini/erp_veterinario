import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { resolveTestDatabaseUrl } from './test/test-database-url';

// A suíte apaga o banco entre os casos, então ela roda num banco próprio
// (TEST_DATABASE_URL, ou DATABASE_URL com `_test` no nome) e nunca no de
// desenvolvimento. As variáveis do processo têm precedência sobre o .env.
const fileEnv = { ...loadEnv('test', __dirname, ''), ...process.env };
const testDatabaseUrl = resolveTestDatabaseUrl(fileEnv);

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    include: ['test/**/*.test.ts', 'src/**/*.spec.ts'],
    fileParallelism: false,
    globalSetup: ['test/global-setup.ts'],
    env: {
      NODE_ENV: 'test',
      // Sobrescreve o DATABASE_URL do .env para o app sob teste e o Prisma.
      DATABASE_URL: testDatabaseUrl,
      // A suíte dispara centenas de chamadas de autenticação em série, do
      // mesmo IP. O rate limiting dos endpoints de /auth é desligado na prática
      // no ambiente de teste; ele é exercitado em auth-throttling.test.ts, que
      // sobrescreve estes valores com um limite baixo.
      AUTH_THROTTLE_LIMIT: '100000',
      AUTH_THROTTLE_TTL_MS: '60000',
    },
  },
});
