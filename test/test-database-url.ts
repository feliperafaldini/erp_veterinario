// Resolução do banco usado pela suíte de testes.
//
// A suíte apaga todas as tabelas entre os casos (cleanupDatabase em
// helpers.ts). Por isso ela nunca pode apontar para o banco de
// desenvolvimento: o nome do banco de teste precisa terminar em `_test`.

export const TEST_DATABASE_SUFFIX = '_test';

// Usa TEST_DATABASE_URL quando definida; senão deriva de DATABASE_URL
// acrescentando `_test` ao nome do banco.
export function resolveTestDatabaseUrl(env: Record<string, string | undefined>): string {
  const explicit = env.TEST_DATABASE_URL?.trim();
  if (explicit) {
    assertTestDatabaseUrl(explicit);
    return explicit;
  }

  const base = env.DATABASE_URL?.trim();
  if (!base) {
    throw new Error(
      'Defina TEST_DATABASE_URL (ou DATABASE_URL, da qual ela é derivada) no .env para rodar os testes.',
    );
  }

  const url = new URL(base);
  const name = databaseNameFromUrl(base);
  url.pathname = `/${name.endsWith(TEST_DATABASE_SUFFIX) ? name : name + TEST_DATABASE_SUFFIX}`;
  const derived = url.toString();
  assertTestDatabaseUrl(derived);
  return derived;
}

export function databaseNameFromUrl(databaseUrl: string): string {
  return decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
}

export function assertTestDatabaseName(name: string): void {
  if (!name.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `Banco "${name}" recusado: a suíte de testes só roda em bancos cujo nome termina em "${TEST_DATABASE_SUFFIX}".`,
    );
  }
}

export function assertTestDatabaseUrl(databaseUrl: string): void {
  assertTestDatabaseName(databaseNameFromUrl(databaseUrl));
}
