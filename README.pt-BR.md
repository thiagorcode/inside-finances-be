<h1 align="center">💰 Inside Finances API</h1>

<h3 align="center">API REST para gestão de finanças pessoais — receitas, despesas, categorias e saldo mensal — construída com NestJS, TypeScript, TypeORM e MySQL, containerizada com Docker e com deploy automatizado via CI/CD.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white" alt="NestJS 11" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/MySQL-4479A1?logo=mysql&logoColor=white" alt="MySQL" />
  <img src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/CI/CD-GitHub_Actions-2088FF?logo=githubactions&logoColor=white" alt="GitHub Actions CI/CD" />
  <img src="https://img.shields.io/github/last-commit/thiagorcode/inside-finances-be" alt="Last commit" />
</p>

<p align="center">
  🇺🇸 <a href="./README.md"><strong>Read this README in English</strong></a>
</p>

## 📖 Sobre o projeto

O **Inside Finances** é um backend para **controle de finanças pessoais**: cada usuário registra suas **receitas e despesas** organizadas por **categoria**, e a API fornece **totalizadores e resumos mensais** com filtros por período, categoria, tipo e status de pagamento.

Este projeto nasceu de um caso de uso real: ele substitui uma planilha que eu usava há anos para controlar meus gastos pessoais — a pasta [`script/`](./script/) contém um script em Node.js que lê essa planilha (`.xlsx`) e importa todo o histórico para a API, com checagens de consistência antes da importação.

Foi construído como estudo de um backend em **nível de produção**: autenticação com **JWT**, validação de requisições com **DTOs**, modelagem relacional com **TypeORM**, documentação com **Swagger/OpenAPI**, imagens **multi-stage no Docker** e deploy automatizado com **GitHub Actions**.

O código também está no meio de uma **evolução de arquitetura**: o módulo de transações está sendo migrado para **DDD** (entidades de domínio, factory e **eventos de domínio publicados com `@nestjs/cqrs`**), enquanto autenticação, usuários, categorias e resumo seguem nos módulos clássicos NestJS + TypeORM. As **tabelas de resumo mensal são mantidas consistentes por triggers MySQL** (vide [`server/sql/`](./server/sql/)).

## ✨ Funcionalidades

- 🔐 **Autenticação** — login por nome de usuário + senha (estratégia local do Passport) emitindo **token de acesso JWT** (validade de 1 dia). Um guard JWT global protege todas as rotas, exceto `POST /api/auth/login` e `POST /api/users` (envie `Authorization: Bearer <token>`). Por enquanto o login usa **usuários fake em memória** (sem banco): `demo` / `fake-dev-pass` (ativo) e `inactive` (inativo), com senhas em hash **scrypt**
- 👥 **Usuários** — cadastro, listagem, atualização e exclusão lógica (`isActive = false`); senha armazenada com hash SHA-256 e mascarada nas consultas
- 💸 **Transações** — CRUD sobre **entidades de domínio (DDD)**, com descrição, valor, data, categoria e status de pagamento
- 🧩 **Parcelamentos** — transações parceladas geram as próximas parcelas com **datas de vencimento mensais progressivas**, via **eventos de domínio (CQRS/@nestjs/cqrs)**
- 🏷 **Categorias** — categorias de receita/despesa com ícones, populadas via **migrations do TypeORM**
- 📊 **Totalizadores** — receitas, despesas e saldo disponível por usuário com filtros por categoria, período e tipo (somente pagas)
- 📈 **Resumo mensal** — por usuário, lido de uma tabela pré-agregada (`summary_transactions_month`) atualizada por **triggers SQL**
- 📃 **Documentação da API** — interativa com **Swagger / OpenAPI**
- 🚦 **Rate limiting** — proteção contra brute force na API (express-rate-limit)
- 🐳 **Docker** — imagens multi-stage (desenvolvimento, produção e local com hot-reload) + orquestração com `docker-compose`
- 🚀 **CI/CD** — pipeline no GitHub Actions: build em `develop`/PRs e deploy via rsync (SSH) em push na `prod`

## 🛠 Stack e palavras-chave

**Backend / API:** Node.js 20, TypeScript 5.x, NestJS 11, API REST, DDD (entidades de domínio, factory, eventos de domínio com `@nestjs/cqrs`), TypeORM (repositories, migrations, entities, relações), MySQL (+ triggers SQL)
**Segurança:** Passport (local + JWT), guard JWT global, hash de senha scrypt (auth), rate limiting
**Validação e documentação:** class-validator, class-transformer, DTOs, Swagger, OpenAPI
**Infra e ferramentas:** Docker (build multi-stage), docker-compose, GitHub Actions (CI/CD, deploy rsync), Jest (testes unitários e e2e), ESLint, Prettier

## 📂 Estrutura do projeto

```
.
├── docker-compose.yml              # Orquestração da API + MySQL
├── script/                         # Script Node.js: importa o histórico da planilha Excel (.xlsx) para a API
└── server
    ├── sql/                        # Triggers MySQL que mantêm as tabelas de resumo atualizadas
    ├── test/                       # Testes e2e (Jest)
    └── src
        ├── app/                    # Módulo raiz (TypeORM, CQRS + módulos de feature)
        ├── domain/                 # Núcleo do DDD: entidades de domínio, eventos e building blocks
        │   ├── common/             # Entity, AggregateRoot, DomainEvent, UniqueEntityID
        │   ├── entities/           # Entidade de domínio Transaction (getters + evento de parcelamento)
        │   └── events/             # Eventos de domínio (ex.: InstallmentsGenerated)
        ├── enums/                  # Enums compartilhados (tipo da transação: + / -)
        ├── migrations/             # Migrations TypeORM: tabelas, seed de categorias, resumos, parcelas
        ├── shared/                 # SharedModule + ApiConfigService (validação de env, fail-fast)
        └── modules/
            ├── auth/               # Login, estratégias local + JWT, guards
            ├── users/              # CRUD de usuários (senha com hash e mascarada)
            ├── summary/            # Resumo mensal por usuário (tabela pré-agregada)
            ├── transactions/       # CRUD, filtros e totalizadores + factory e handler de eventos (CQRS, em migração)
            └── transactionsCategory/ # CRUD de categorias de receita/despesa
```

## 🔌 Endpoints da API

Base: **`/api`** — a documentação completa e interativa é servida pelo Swagger em **`/doc`** com a aplicação rodando.

| Método | Rota | Descrição |
| ------ | ---- | --------- |
| `POST` | `/api/auth/login` | Pública. Autentica (campos `login` + `password`) e retorna um token de acesso JWT (validade de 1 dia) |
| `GET` | `/api/users` | Lista usuários |
| `POST` | `/api/users` | Pública. Cria um usuário (e-mail e username únicos) |
| `GET` `PATCH` `DELETE` | `/api/users/:id` | Busca, atualiza ou remove logicamente um usuário (`isActive = false`) |
| `GET` | `/api/transactions/user/:userId` | Lista as transações do usuário. Filtros via query: `categoryId`, `date=YYYY-MM`, `type` (`+` ou `-`), `isPaid` |
| `GET` | `/api/transactions/user/:userId/last` | 10 transações pagas mais recentes |
| `GET` | `/api/transactions/user/:userId/totalizer` | Totalizadores filtrando por `categoryId`, `date` e `type` (somente pagas) |
| `GET` `PATCH` `DELETE` | `/api/transactions/:id` | Busca, atualiza ou remove uma transação |
| `POST` | `/api/transactions` | Cria uma transação e retorna o objeto criado |
| `GET` | `/api/category` | Lista categorias (ordenadas) |
| `POST` | `/api/category` | Cria uma categoria |
| `PATCH` `DELETE` | `/api/category/:id` | Atualiza ou remove uma categoria |
| `GET` | `/api/summary/month/:userId` | Resumo mensal por usuário (receita, despesa, total), do mais recente |
| `PATCH` | `/api/summary/:id` | Placeholder — atualização ainda será implementada |

> ⚠️ **Migração de arquitetura em andamento:** o módulo de **transações** está sendo migrado para **DDD/CQRS** e, durante a transição, opera sobre um repositório em memória — criação, listagem (com todos os filtros e totalizadores), `update` e `delete` funcionam integralmente em memória, com as parcelas geradas via eventos de domínio. Reconectar a persistência via repositório DDD (TypeORM) é o próximo passo do Roadmap.

## 🚀 Como rodar

### 1. Clone o repositório

```bash
git clone https://github.com/thiagorcode/inside-finances-be.git
cd inside-finances-be
```

### 2. Rodando com Docker (recomendado)

A imagem `local` lê `server/.env.docker` (ela exige um `JWT_KEY` **não vazio** para assinar os tokens — a app falha rápido sem ele), então crie-o primeiro:

```bash
cp server/.env.docker.example server/.env.docker
```

Valores sugeridos (casam com o `docker-compose.yml`):

```env
DB_HOST=mysql
DB_USERNAME=finances
DB_PASSWORD=finances
DB_DATABASE=finances
DB_PORT=3306
PORT=8080
ENVIRONMENT=local
ENABLE_ORM_LOGS=false
JWT_KEY=my-secret-key
```

Depois suba toda a stack:

```bash
docker-compose up -d --build
```

- API: [http://localhost:3333/api](http://localhost:3333/api)
- Documentação Swagger: [http://localhost:3333/doc](http://localhost:3333/doc)
- MySQL disponível em `localhost:3099` (usuário `finances`, senha `finances`, banco `finances`)

### 3. Ou rode localmente

Pré-requisitos: Node.js 20 (NestJS 11 exige ≥ 20), Yarn e uma instância do MySQL.

```bash
cd server
cp .env.example .env # preencha DB_*, PORT, ENVIRONMENT=local, ENABLE_ORM_LOGS e JWT_KEY
yarn
yarn typeorm migration:run -d ormconfig.ts # opcional: cria as tabelas e popula as categorias padrão
yarn start:dev
```

### Scripts úteis (`server/`)

```bash
yarn start:dev # modo watch
yarn lint     # ESLint (com --fix)
yarn format   # Prettier
yarn test     # testes unitários (Jest)
yarn test:e2e # testes e2e (Jest)
```

## 🗺 Roadmap

- 🔌 **Reconectar a persistência** ao novo modelo de domínio: repositório DDD para transações (TypeORM) e mapeamento domínio↔entidade (o serviço in-memory continua com a mesma API)
- 🔀 **Unificar os enums de tipo**: `TypeEnum` (`+`/`-`) e `TypeTransactionEnum` (`RECIPE`/`EXPENSE`) + migration de dados
- 🔐 Obter o id do usuário pelo **JWT** em vez de parâmetro de rota (`:userId`) e trocar os usuários fake do auth pela tabela de usuários
- 🔑 Migrar o hash de senha da tabela de usuários de SHA-256 para **scrypt** (já usado pelo auth) + fluxo de recuperação/troca de senha (scaffolding já comentado no código)
- 🧪 Restaurar a suíte de testes (transações, resumo, e2e) e rodá-la na pipeline de CI
- 📄 Paginação na listagem de transações

## 👨‍💻 Autor

**Thiago Rodrigues** — desenvolvedor backend

[![GitHub](https://img.shields.io/badge/@thiagorcode-181717?logo=github&logoColor=white)](https://github.com/thiagorcode) [![E-mail](https://img.shields.io/badge/Email-ti.thiago.rodrigues@outlook.com-EA4335?logo=maildotru&logoColor=white)](mailto:ti.thiago.rodrigues@outlook.com)
