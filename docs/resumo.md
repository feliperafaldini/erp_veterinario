# Resumo do projeto

Visão rápida de como o sistema funciona: backend, frontend e testes. Para o detalhe, ver `visao-tecnica.md`, `architecture.md`, `domain-model.md` e `business-rules.md`.

Retrato do código em 2026-11-22.

---

## Backend

**Monólito modular.** Uma única aplicação NestJS, dividida em módulos por domínio. Sobe como um serviço só, mas cada módulo cuida do seu pedaço (controller, service, DTOs).

- **Módulos de domínio** (`src/`): `auth`, `users`, `veterinarians`, `specialties`, `tutors`, `animals`, `animal-tutor`, `species`, `breeds`, `appointments`, `consultations`, `diagnosis`, `vaccines`, `animal-vaccination`, `allergies`, `animal-allergy`, `medications`, `animal-medication`, `animal-weight-record`.
- **Infraestrutura**: `prisma` (acesso ao banco), `health` (`GET /api/health`), `common` (filtro global de erros, proveniência de dados), `test` (rotas que só existem nos testes).
- **Banco**: PostgreSQL 16 via Prisma, 32 modelos em `prisma/schema.prisma`, migrations em `prisma/migrations/`. O seed (`prisma/seed.ts`) cria papéis, permissões e catálogos.

### Multi-tenancy

- Cada clínica é um **tenant**. Todas usam o mesmo banco; o isolamento é **lógico**, por `tenant_id`.
- Quem garante o isolamento é o backend: o `tenant_id` vem da sessão validada a cada requisição e é propagado pelo `TenantGuard`. O cliente nunca escolhe o tenant livremente.
- Consulta a dado de domínio sem filtro de tenant é tratada como **bug de segurança**.
- **RLS** (isolamento feito pelo próprio Postgres) foi avaliado em 2026-10-19 e adiado, com critérios de reavaliação antes de produção (`rls-evaluation.md`).
- Um mesmo usuário pode estar em várias clínicas, com papéis diferentes em cada uma (`UserTenant` + `UserTenantRole`).

### O que é global e o que é da clínica

- **Global**: Animal (dados básicos, `internalCode` e microchip únicos), Veterinarian (identificado pelo CRMV), TutorIdentity (nome e CPF/CNPJ), Species, Breed, Specialty.
- **Compartilhado entre as clínicas que atendem o animal**: peso, alergias, medicações e vacinas. Cada clínica acrescenta histórico sem apagar o das outras. Quem registrou o dado só aparece para a clínica que registrou.
- **Privado da clínica**: prontuário, consultas, diagnósticos, agendamentos e o cadastro operacional do tutor (telefone, endereço, contato de emergência).

### Autenticação

1. `POST /auth/login`: e-mail e senha. Devolve as clínicas do usuário e um `selectionToken` temporário. Ainda não cria sessão.
2. `POST /auth/select-tenant`: com o `selectionToken`, escolhe a clínica. Cria a `Session` no banco e emite os tokens.
3. `POST /auth/refresh`: renova o access token pelo refresh token, que vai em cookie HttpOnly.
4. `POST /auth/logout`: revoga a sessão.

- Senha em **argon2id**.
- **Access token JWT** curto (15 min), contendo só `sub`, `tenantId` e `sid` (id da sessão).
- **Refresh token** aleatório, guardado no banco como hash SHA-256. Como a sessão fica no banco, dá para revogar uma sessão específica.
- Rotas de `/auth` com **limite de requisições** (`@nestjs/throttler`).

### Autorização (RBAC)

- Papéis globais: **ADMIN**, **VETERINARIAN** e **RECEPTIONIST**. São atribuídos por vínculo com a clínica, e um usuário pode ter mais de um.
- Permissões no formato `RECURSO_AÇÃO` (ex.: `ANIMAL_CREATE`, `DIAGNOSIS_READ`). Não ficam no JWT: o backend consulta a cada requisição.
- Cadeia de guards nas rotas: `JwtAuthGuard` → `TenantGuard` → `PermissionsGuard` (com `@RequirePermissions`).
- O administrador da plataforma (`User.isPlatformAdmin`) não vê dados clínicos automaticamente: precisa de vínculo com a clínica.

### Proteções gerais (`src/app/configure-app.ts`)

Aplicadas pela função `configureApp`, que o `main.ts` e os testes usam. Assim os testes recebem exatamente as mesmas respostas que um cliente real. CORS e a porta ficam só no `main.ts`.


- Prefixo global `/api`.
- `helmet` para cabeçalhos de segurança.
- `ValidationPipe` com `whitelist` e `forbidNonWhitelisted`: campo que não está no DTO é rejeitado.
- CORS desligado por padrão; só abre para as origens listadas em `CORS_ORIGINS`.
- Filtro global de exceções para padronizar as respostas de erro.

---

## Frontend

**Protótipo de demonstração** em React 18, TypeScript, Vite e Tailwind, em `frontend/`. Fala com a API pelo caminho `/api`, que o Vite repassa para `localhost:3000`.

### Telas (`frontend/src/pages/`)

- **Entrada**: `Login` e `SelectTenant`, que espelham o login em dois passos do backend.
- **Início**: `HomeCarousel` (página inicial padrão, em `/inicio-carrossel`) e `Home` (em `/inicio`). Nas duas, os blocos mostrados dependem das permissões do usuário.
- **Por papel**: `Dashboard` (veterinário e admin) e `Reception` (recepção e admin).
- **Cadastros**: `Tutores` / `TutoresForm`, `Animais` / `AnimaisForm` e `AnimalDetail`, o prontuário com consultas, diagnósticos, peso, vacinas, alergias e medicações.
- **Agenda**: `Agendamentos`, com filtro por período e paginação, mais os componentes de `components/agenda/` (quadro, card, detalhe e modal de consulta).
- **Admin** (`pages/admin/`): `AdminDashboard` e `AdminTeam` usam dados reais da API. `AdminStock` e `AdminCosts` são **prévias visuais com números fictícios**: o backend ainda não tem estoque nem financeiro.

### Como funciona por dentro

- **`lib/api.ts`**: cliente HTTP único. Põe o `Authorization: Bearer`, manda cookies (`credentials: 'include'`) e, ao receber 401, tenta `/auth/refresh` uma vez antes de deslogar.
- **`context/AuthContext.tsx`**: guarda usuário, papéis e permissões. O **access token fica só na memória**, não vai para `localStorage`. Ao recarregar a página, a sessão volta pelo cookie de refresh.
- **`components/ProtectedRoute.tsx`**: bloqueia rotas por papel. É **só conveniência de interface**: a segurança de verdade está nos guards do backend.
- **`context/ToastContext.tsx`**: avisos de sucesso e erro.
- **`components/ui/`**: componentes próprios (Button, Card, Input, Modal, Select etc.).
- **`scripts/demo-data.mjs`** e **`scripts/demo-agenda-mes.mjs`**: populam uma clínica de demonstração pela API.

### Como é servido

- `npm run dev`: servidor de desenvolvimento em `localhost:5173`, com recarga automática.
- `npm run build` + `npm run preview`: serve a pasta `dist` em `localhost:4173`. É o que vai para o link público do grupo, via Tailscale Funnel.

---

## Testes

**Testes de integração da API**, com Vitest e Supertest, em `test/`: 28 arquivos e 554 casos (`it`/`test`). Cada teste sobe a aplicação NestJS de verdade e faz requisições HTTP contra um PostgreSQL real, num **banco próprio de testes** (`erp_veterinario_test`).

### O que cobrem

- **Segurança e identidade**: `auth`, `jwt`, `session`, `select-tenant-hardening`, `auth-throttling`, `security`.
- **Isolamento e permissões**: `tenant-isolation` (uma clínica não lê dados de outra), `rbac`, `clinical-rbac`, `inactive-clinic-link` (com o vínculo entre clínica e animal desativado, a clínica não registra dados clínicos novos, mas continua lendo o histórico), `users`.
- **Domínio**: um arquivo por módulo, como `animal`, `tutor`, `animal-tutor`, `veterinarian`, `appointment`, `consultation`, `diagnosis`, peso, vacinas, alergias, medicações e catálogos.

### Como funcionam

- **`test/helpers.ts`**: `createTestApp` monta a aplicação com o mesmo `configureApp` da produção, `seedRolesAndPermissions` recria papéis e permissões, `registerUser` cria usuário e clínica e já devolve os tokens, e `cleanupDatabase` apaga as tabelas.
- **`src/test/`**: rotas protegidas de mentira, usadas para testar os guards isoladamente.
- **Banco de testes**: `TEST_DATABASE_URL` no `.env`. Se não estiver definida, vale o `DATABASE_URL` com `_test` no fim do nome do banco. Fica no mesmo container PostgreSQL do desenvolvimento. `test/global-setup.ts` cria e migra esse banco antes da suíte (`prisma migrate deploy`).
- **Trava contra apagar o banco errado**: a suíte só roda em banco cujo nome termina em `_test`. Isso é conferido duas vezes: ao carregar o `vitest.config.ts` (`test/test-database-url.ts`) e dentro do `cleanupDatabase`, que pergunta ao próprio Postgres em qual banco está conectado antes de apagar qualquer coisa.
- **`vitest.config.ts`**: arquivos rodam um de cada vez (`fileParallelism: false`), porque todos usam o mesmo banco de testes. O limite de requisições de `/auth` fica praticamente desligado, exceto em `auth-throttling.test.ts`.
- Comando: `npm test`. A suíte completa leva cerca de 11 a 12 minutos.

---

## Pontos de atenção

- **Stack declarada × instalada.** O `AGENTS.md` cita **shadcn/ui** e **Playwright**, e a tabela de stack do README cita shadcn/ui, mas nenhum dos dois está instalado. Os componentes de `components/ui/` são próprios, e não há teste end-to-end nem teste de frontend.
- **`test/` fica fora do typecheck.** O `tsconfig.json` só cobre `src/`, e o Vitest não confere tipos, então erros de tipo nos testes passam despercebidos. Já existe um erro antigo em `test/helpers.ts:346` (o cabeçalho `set-cookie` tipado como `string`), que não afeta a execução.
- **Ideia registrada, não implementada**: transcrição da consulta por IA (`ai-transcription.md`).
