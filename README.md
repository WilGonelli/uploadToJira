# Jira AI Flow - MCP Server & AI Task Orchestrator

A full-stack, local-first platform powered by **Google Gemini AI** and the **Model Context Protocol (MCP)** to create project-scoped AI contexts, decompose features into atomic Jira tasks, prevent duplicate work, upload directly to Jira Cloud, and generate technical implementation comments.

---

## What Changed in v2 (Architecture Overhaul)

1. **Dynamic Jira Project Resolution (Bug Fixed)**
   - Previously, `UploadTasksUseCase` did not load the selected project, `JiraService` tried to guess `project.key` by splitting `task.parent`, and `PlanTasksUseCase` / `GeminiService` / `index.ts` hardcoded `IMPCT-*` keys and team emails.
   - Now every upload explicitly resolves `project.key` from the selected project in SQLite (`UploadTasksUseCase` → `JiraService.uploadTasks(tasks, { projectKey, defaultParentKey, issueType })`), validates issue key formats, and surfaces field-level Jira API errors (`errorMessages` + `errors`).
   - Added `GET /api/jira/projects` so you can discover real project keys directly from Jira Cloud inside the project creation modal.

2. **AI-Powered 2-Step Project Creation & Persistent Context**
   - Step 1: Enter project name, Jira Project Key (or pick from Jira), optional parent/epic key, language (`pt-BR` or `en`), optional workspace path, editable per-category Jira rules, and a **Project Description**.
   - Step 2: Gemini AI automatically generates a structured, reusable **Technical Context (`contextMarkdown`)** with optional clarification questions for iterative refinement.
   - Every future task planning and comment generation run automatically loads that project's saved description, context, rules, and task history.

3. **Editable Per-Project Routing Rules (`taskRules`)**
   - Each project defines its own editable categories (e.g. *Desenvolvimento*, *Testes / QA*, *Documentação Técnica*, *Treinamento Semanal*, or custom categories) with **Parent Key**, **Phase**, **Activity**, **default Story Points**, and **match keywords**.
   - Includes a one-click **"Carregar preset IMPCT"** button to restore `IMPCT-297`, `IMPCT-120`, `IMPCT-306`, and `IMPCT-122` only when needed — never leaking into other projects.
   - Rules can be edited both during project creation/editing (`ProjectModal`) and directly inside **Projetos & Contexto** (`TaskRulesEditor`).

4. **Full Project Lifecycle & Deduplication History**
   - Edit and delete projects directly in the UI (`PUT /api/projects/:id`, `DELETE /api/projects/:id`).
   - Inspect and remove historical task entries used for duplicate prevention (`GET /api/projects/:id/history`, `DELETE /api/history/:id`).
   - SQLite schema migrations automatically upgrade existing databases without losing data.

4. **Strict Validation, Security & Reliability**
   - Zod request validation across all HTTP endpoints (`backend/src/interfaces/http/validation.ts`).
   - Path traversal protection in `CodebaseScanner.readFilesContent`.
   - Real backend health status in the Header (`Jira Live`, `Modo Dry-Run`, `Gemini sem chave`, `API Offline`).
   - Accurate partial/total upload error reporting and automatic state reset when switching active projects.
   - `JiraMcpServer` now routes every MCP tool through the exact same application use cases as the HTTP API.

---

## Quick Start

### 1. Environment Configuration

Copy `backend/.env.example` to `backend/.env` and configure:

```env
PORT=3001
CORS_ORIGIN=http://localhost:5173
DATABASE_PATH=/app/data/jira_ai_orchestrator.sqlite
WORKSPACE_ROOT_PATH=/workspace

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash

JIRA_DOMAIN=https://your-company.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your_jira_api_token

# Optional Jira custom field IDs
JIRA_STORY_POINTS_FIELD_ID=customfield_10002
JIRA_PHASE_FIELD_ID=customfield_15281
JIRA_ACTIVITY_FIELD_ID=customfield_15282
JIRA_DONE_TRANSITION_ID=1071

# Safe simulation mode when testing
DRY_RUN=true
```

### 2. Run with Docker or Podman

```bash
docker compose up --build
# or
podman compose up --build
```

### 3. Run Locally (Development)

```bash
# Terminal 1 - Backend
cd backend && npm install && npm run dev

# Terminal 2 - Frontend
cd frontend && npm install && npm run dev
```

Access:
- **Frontend UI**: [http://localhost:5173](http://localhost:5173)
- **Backend API**: [http://localhost:3001](http://localhost:3001)
- **Health Check**: [http://localhost:3001/api/health](http://localhost:3001/api/health)

---

## Testing & Build

```bash
# Backend
cd backend && npm run build && npm test

# Frontend
cd frontend && npm run build && npm test
```

---

## Architecture Overview

- **Backend (`backend/src/`) — Clean Architecture**
  - `domain/`: Pure entities (`Project`, `ProjectJiraRules`, `JiraTask`, `HistoricalTask`, `TaskComment`) and repository/service interfaces.
  - `application/use-cases/`: `ManageProjectUseCase`, `PlanTasksUseCase`, `UploadTasksUseCase`, `GetMyTasksUseCase`, `GenerateCommentUseCase`, `UploadCommentUseCase`.
  - `infrastructure/`: `SqliteDatabase` (idempotent migrations), `JiraService` (REST API v3 + discovery + field error parsing), `GeminiService` (dynamic per-project prompts), `CodebaseScanner` (multi-language + traversal guard), `JiraMcpServer` (stdio MCP server delegating to use cases).
  - `interfaces/http/`: Express router, controllers, and Zod schemas.

- **Frontend (`frontend/src/`) — Strict MVVM & WCAG 2.1 AA+**
  - `models/`: Pure TypeScript contracts and validators (zero React).
  - `api/`: Typed HTTP client modules (`httpClient`, `systemApi`, `projectApi`, `taskApi`, `commentApi`).
  - `viewmodels/`: `useAppViewModel`, `useProjectModalViewModel`, `useProjectContextViewModel`, `useTaskPlannerViewModel`, `useMyTasksViewModel`.
  - `views/`: Accessible semantic components with CSS Modules (`Header`, `Sidebar`, `ProjectModal`, `TaskPlannerView`, `TaskCard`, `MyTasksView`, `CommentModal`, `ProjectContextView`).

---

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Runtime health and capability flags (`dryRun`, `geminiConfigured`, `jiraConfigured`) |
| `GET` | `/api/jira/projects` | Discover real project keys from Jira Cloud |
| `GET` | `/api/projects` | List all registered projects |
| `POST` | `/api/projects` | Create a new project with AI context and Jira rules |
| `PUT` | `/api/projects/:id` | Update project metadata, rules, or context |
| `DELETE` | `/api/projects/:id` | Delete a project and its task history |
| `POST` | `/api/projects/generate-context` | Generate or refine project context with Gemini AI |
| `GET` | `/api/projects/:id/history` | List uploaded tasks saved for deduplication |
| `DELETE` | `/api/history/:id` | Remove an entry from task history |
| `POST` | `/api/tasks/plan` | Decompose a requirement using the project's saved AI context |
| `POST` | `/api/tasks/upload` | Upload planned tasks to the project's explicit Jira key |
| `GET` | `/api/tasks/my-tasks` | Query active Jira issues with filters |
| `POST` | `/api/comments/generate` | Generate a technical implementation comment |
| `POST` | `/api/comments/upload` | Post a Markdown comment (converted to ADF) to Jira |
