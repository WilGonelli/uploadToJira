import axios, { AxiosError, AxiosInstance } from "axios";
import {
  JiraTask,
  JiraUploadOptions,
  TaskUploadFailure,
  TaskUploadResult,
} from "../../domain/entities/JiraTask.js";
import { JiraProjectSummary } from "../../domain/entities/Project.js";
import { CommentUploadResult } from "../../domain/entities/TaskComment.js";
import { IJiraService } from "../../domain/services/IJiraService.js";
import { AdfBuilder } from "./AdfBuilder.js";

/**
 * Configuration required to instantiate {@link JiraService}.
 */
export interface JiraServiceConfig {
  domain: string;
  email: string;
  apiToken: string;
  defaultProjectKey?: string;
  defaultParentKey?: string;
  issueType: string;
  storyPointsFieldId?: string;
  phaseFieldId?: string;
  activityFieldId?: string;
  doneTransitionId?: string;
  isDryRun: boolean;
}

interface JiraApiErrorBody {
  errorMessages?: string[];
  errors?: Record<string, string>;
}

interface JiraAdfNode {
  text?: string;
  content?: JiraAdfNode[];
}

interface JiraIssueFields {
  summary?: string;
  status?: { name?: string };
  parent?: { key?: string };
  description?: JiraAdfNode | string | null;
  assignee?: { displayName?: string; emailAddress?: string };
  [key: string]: unknown;
}

interface JiraIssueResponseItem {
  key: string;
  fields: JiraIssueFields;
}

interface JiraProjectResponseItem {
  id: string;
  key: string;
  name: string;
  projectTypeKey?: string;
}

interface JiraUserSearchItem {
  accountId: string;
  emailAddress?: string;
  displayName?: string;
}

interface JiraTransitionItem {
  id: string;
  name?: string;
  to?: { statusCategory?: { name?: string } };
}

const VALID_ISSUE_KEY_REGEX = /^[A-Z][A-Z0-9_]*-\d+$/;
const VALID_PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9_]*$/;

/**
 * Extracts a descriptive error message from a Jira REST API v3 error response,
 * including both top-level `errorMessages` and field-level `errors`.
 */
export function formatJiraError(err: unknown): string {
  if (!axios.isAxiosError<JiraApiErrorBody>(err)) {
    return err instanceof Error ? err.message : String(err);
  }

  const status = err.response?.status;
  const data = err.response?.data;
  const parts: string[] = [];

  if (Array.isArray(data?.errorMessages) && data.errorMessages.length > 0) {
    parts.push(...data.errorMessages);
  }

  if (data?.errors && typeof data.errors === "object") {
    for (const [field, msg] of Object.entries(data.errors)) {
      parts.push(`${field}: ${msg}`);
    }
  }

  if (parts.length > 0) {
    return status
      ? `Jira HTTP ${status} — ${parts.join(" | ")}`
      : parts.join(" | ");
  }

  return status ? `Jira HTTP ${status} — ${err.message}` : err.message;
}

/**
 * Jira Cloud REST API v3 client implementation.
 */
export class JiraService implements IJiraService {
  private readonly config: JiraServiceConfig;
  private readonly client: AxiosInstance;
  private currentUserId?: string;
  private readonly userAccountCache = new Map<string, string | undefined>();
  private dryRunSequence = 100;

  constructor(config: JiraServiceConfig) {
    this.config = config;
    const authHeader = `Basic ${Buffer.from(
      `${config.email}:${config.apiToken}`,
    ).toString("base64")}`;

    this.client = axios.create({
      baseURL: config.domain.replace(/\/+$/, ""),
      headers: {
        Authorization: authHeader,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      timeout: 25000,
    });
  }

  private async getCurrentUserId(): Promise<string | undefined> {
    if (this.currentUserId) return this.currentUserId;
    try {
      const response = await this.client.get<{ accountId?: string }>(
        "/rest/api/3/myself",
      );
      this.currentUserId = response.data.accountId;
      return this.currentUserId;
    } catch {
      return undefined;
    }
  }

  private async resolveAssigneeAccountId(
    assign: string | undefined,
  ): Promise<string | undefined> {
    const normalized = (assign || "").trim();
    if (!normalized || normalized.toLowerCase() === "me") {
      return this.getCurrentUserId();
    }

    const cacheKey = normalized.toLowerCase();
    if (this.userAccountCache.has(cacheKey)) {
      return this.userAccountCache.get(cacheKey);
    }

    try {
      const response = await this.client.get<JiraUserSearchItem[]>(
        "/rest/api/3/user/search",
        { params: { query: normalized, maxResults: 5 } },
      );
      const users = Array.isArray(response.data) ? response.data : [];
      const exactMatch = users.find(
        (u) =>
          u.emailAddress?.toLowerCase() === cacheKey ||
          u.displayName?.toLowerCase() === cacheKey,
      );
      const accountId = exactMatch?.accountId ?? users[0]?.accountId;
      this.userAccountCache.set(cacheKey, accountId);
      return accountId;
    } catch {
      this.userAccountCache.set(cacheKey, undefined);
      return undefined;
    }
  }

  private extractAdfText(node: JiraAdfNode | string | null | undefined): string {
    if (!node) return "";
    if (typeof node === "string") return node;
    if (node.text) return node.text;
    if (Array.isArray(node.content)) {
      return node.content
        .map((child) => this.extractAdfText(child))
        .filter(Boolean)
        .join(" ");
    }
    return "";
  }

  private extractFieldValue(val: unknown): string {
    if (val === null || val === undefined) return "";
    if (typeof val === "string") return val;
    if (typeof val === "object") {
      const obj = val as Record<string, unknown>;
      if (obj.value !== undefined) return String(obj.value);
      if (obj.name !== undefined) return String(obj.name);
    }
    return String(val);
  }

  private getMockProjects(): JiraProjectSummary[] {
    const key = this.config.defaultProjectKey || "DEMO";
    return [
      { id: "10001", key, name: `Demo Project (${key})`, projectTypeKey: "software" },
      { id: "10002", key: "PLAT", name: "Platform Engineering", projectTypeKey: "software" },
    ];
  }

  private getMockAssignedTasks(projectKey: string): JiraTask[] {
    const pk = (projectKey || this.config.defaultProjectKey || "DEMO")
      .trim()
      .toUpperCase();
    return [
      {
        id: `mock-${pk}-101`,
        number: "01",
        summary: `[SIMULAÇÃO] Implementar componentes acessíveis e interface responsiva (${pk})`,
        status: "In Progress",
        parent: this.config.defaultParentKey || "",
        storyPoints: 2,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: `Desenvolvimento de componentes acessíveis para o projeto ${pk}, seguindo WCAG 2.1 AA.`,
        dod: "1. Componentes semânticos implementados\n2. Suporte a teclado\n3. Testes unitários adicionados",
        implementation: "",
        jiraIssueKey: `${pk}-101`,
        jiraIssueUrl: `${this.config.domain}/browse/${pk}-101`,
      },
      {
        id: `mock-${pk}-102`,
        number: "02",
        summary: `[SIMULAÇÃO] Criar suíte de testes unitários automatizados (${pk})`,
        status: "To Do",
        parent: this.config.defaultParentKey || "",
        storyPoints: 1,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: `Cobertura de testes automatizados com Vitest e Testing Library para o projeto ${pk}.`,
        dod: "1. Testes de renderização acessível\n2. Execução via vitest sem falhas",
        implementation: "",
        jiraIssueKey: `${pk}-102`,
        jiraIssueUrl: `${this.config.domain}/browse/${pk}-102`,
      },
    ];
  }

  /**
   * Lists accessible Jira Cloud projects to prevent manual project key typos.
   */
  public async listProjects(): Promise<JiraProjectSummary[]> {
    const isConfigured =
      Boolean(this.config.domain) &&
      Boolean(this.config.email) &&
      Boolean(this.config.apiToken);

    if (!isConfigured) {
      if (this.config.isDryRun) {
        return this.getMockProjects();
      }
      throw new Error(
        "Jira credentials are not configured in backend/.env (JIRA_DOMAIN, JIRA_EMAIL, JIRA_API_TOKEN).",
      );
    }

    try {
      const response = await this.client.get<{
        values?: JiraProjectResponseItem[];
      }>("/rest/api/3/project/search", {
        params: { maxResults: 100, orderBy: "name" },
      });

      const values = response.data.values || [];
      return values.map((p) => ({
        id: String(p.id),
        key: String(p.key).toUpperCase(),
        name: String(p.name),
        projectTypeKey: p.projectTypeKey,
      }));
    } catch (err: unknown) {
      if (this.config.isDryRun) {
        return this.getMockProjects();
      }
      throw new Error(`Failed to list Jira projects: ${formatJiraError(err)}`);
    }
  }

  public async fetchMyAssignedTasks(
    statusCategory: string = "In Progress, To Do",
    maxResults: number = 25,
    projectKey?: string,
    onlyMyTasks: boolean = true,
    onlyCurrentSprint: boolean = true,
  ): Promise<JiraTask[]> {
    const effectiveProjectKey =
      projectKey?.trim().toUpperCase() || this.config.defaultProjectKey || "";

    if (this.config.isDryRun) {
      try {
        const liveTasks = await this.queryJiraTasks(
          statusCategory,
          maxResults,
          effectiveProjectKey || undefined,
          onlyMyTasks,
          onlyCurrentSprint,
        );
        if (liveTasks.length > 0) return liveTasks;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(
          `[JiraService] Dry-run fallback: unable to query Jira (${msg}). Returning mock tasks.`,
        );
        return this.getMockAssignedTasks(effectiveProjectKey);
      }
      return this.getMockAssignedTasks(effectiveProjectKey);
    }

    return this.queryJiraTasks(
      statusCategory,
      maxResults,
      effectiveProjectKey || undefined,
      onlyMyTasks,
      onlyCurrentSprint,
    );
  }

  private async queryJiraTasks(
    statusCategory: string = "In Progress, To Do",
    maxResults: number = 25,
    projectKey?: string,
    onlyMyTasks: boolean = true,
    onlyCurrentSprint: boolean = true,
  ): Promise<JiraTask[]> {
    const clauses: string[] = [];

    if (onlyCurrentSprint) {
      clauses.push("sprint in openSprints()");
    }

    if (onlyMyTasks) {
      if (this.config.email) {
        clauses.push(
          `(assignee = currentUser() OR assignee = "${this.config.email}")`,
        );
      } else {
        clauses.push("assignee = currentUser()");
      }
    }

    const cleanProjectKey = projectKey?.trim();
    if (cleanProjectKey) {
      clauses.push(`project = "${cleanProjectKey}"`);
    }

    if (
      statusCategory &&
      statusCategory.trim() &&
      statusCategory.trim().toLowerCase() !== "all"
    ) {
      const categories = statusCategory
        .split(",")
        .map((s) => `"${s.trim()}"`)
        .filter((s) => s.length > 2)
        .join(",");
      if (categories) {
        clauses.push(`statusCategory in (${categories})`);
      }
    }

    const jql =
      clauses.length > 0
        ? `${clauses.join(" AND ")} ORDER BY updated DESC`
        : "ORDER BY updated DESC";

    const searchFields = [
      "summary",
      "status",
      "parent",
      "description",
      "assignee",
    ];
    if (this.config.storyPointsFieldId) {
      searchFields.push(this.config.storyPointsFieldId);
    } else {
      searchFields.push("customfield_10002", "customfield_10028");
    }
    if (this.config.phaseFieldId) searchFields.push(this.config.phaseFieldId);
    if (this.config.activityFieldId) {
      searchFields.push(this.config.activityFieldId);
    }

    try {
      const response = await this.client.post<{
        issues?: JiraIssueResponseItem[];
      }>("/rest/api/3/search/jql", {
        jql,
        maxResults,
        fields: searchFields,
      });

      const issues = response.data.issues || [];
      return issues.map((issue, index) => {
        const descText = this.extractAdfText(issue.fields.description);
        let jiraDescription = descText;
        let dod = "";

        const dodMatch = descText.search(/Definition of Done\s*\(DoD\)\s*:?/i);
        if (dodMatch !== -1) {
          jiraDescription = descText
            .slice(0, dodMatch)
            .replace(/Descrição da Task\s*:?/i, "")
            .trim();
          dod = descText
            .slice(dodMatch)
            .replace(/Definition of Done\s*\(DoD\)\s*:?/i, "")
            .trim();
        } else {
          jiraDescription = descText
            .replace(/Descrição da Task\s*:?/i, "")
            .trim();
        }

        const rawSp = this.config.storyPointsFieldId
          ? issue.fields[this.config.storyPointsFieldId]
          : (issue.fields.customfield_10002 ?? issue.fields.customfield_10028);
        const storyPoints =
          typeof rawSp === "number" ? rawSp : parseFloat(String(rawSp)) || 1;

        const phaseVal = this.config.phaseFieldId
          ? this.extractFieldValue(issue.fields[this.config.phaseFieldId])
          : "";
        const activityVal = this.config.activityFieldId
          ? this.extractFieldValue(issue.fields[this.config.activityFieldId])
          : "";

        return {
          id: issue.key,
          number: String(index + 1).padStart(2, "0"),
          summary: issue.fields.summary || "Untitled Task",
          status: issue.fields.status?.name || "Open",
          parent: issue.fields.parent?.key || this.config.defaultParentKey || "",
          storyPoints,
          phase: phaseVal,
          activity: activityVal,
          assign:
            issue.fields.assignee?.displayName ||
            issue.fields.assignee?.emailAddress ||
            "me",
          jiraDescription,
          dod,
          implementation: "",
          jiraIssueKey: issue.key,
          jiraIssueUrl: `${this.config.domain}/browse/${issue.key}`,
        };
      });
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const axiosErr = err as AxiosError<JiraApiErrorBody>;
        if (axiosErr.response?.status === 401) {
          throw new Error(
            "Falha de autenticação no Jira Cloud (HTTP 401 Unauthorized): Verifique JIRA_EMAIL e JIRA_API_TOKEN no backend/.env.",
          );
        }
        if (axiosErr.response?.status === 403) {
          throw new Error(
            "Acesso negado no Jira (HTTP 403 Forbidden): O usuário não possui permissão para visualizar tarefas neste projeto.",
          );
        }
        if (axiosErr.response?.status === 400) {
          throw new Error(
            `Erro no filtro do Jira (HTTP 400): ${formatJiraError(err)}`,
          );
        }
      }
      throw new Error(
        `Falha ao comunicar com o Jira (${formatJiraError(err)}). Verifique JIRA_DOMAIN (${this.config.domain}).`,
      );
    }
  }

  /**
   * Resolves the target Jira project key explicitly from upload options.
   * Never attempts to guess the project key by splitting the parent issue key.
   */
  private resolveTargetProjectKey(options?: JiraUploadOptions): string {
    const explicitKey = (options?.projectKey || "").trim().toUpperCase();
    const fallbackKey = (this.config.defaultProjectKey || "")
      .trim()
      .toUpperCase();
    const resolved = explicitKey || fallbackKey;

    if (!resolved) {
      throw new Error(
        "Missing Jira project key. Please configure the project's Jira Project Key before uploading tasks.",
      );
    }

    if (!VALID_PROJECT_KEY_REGEX.test(resolved)) {
      throw new Error(
        `Invalid Jira project key "${resolved}". Expected uppercase alphanumeric key (e.g. "PROJ" or "IMPCT").`,
      );
    }

    return resolved;
  }

  public async createIssue(
    task: JiraTask,
    options?: JiraUploadOptions,
  ): Promise<{ issueKey: string; issueUrl: string }> {
    const resolvedProjectKey = this.resolveTargetProjectKey(options);

    if (this.config.isDryRun) {
      this.dryRunSequence += 1;
      const mockKey = `${resolvedProjectKey}-DRY-${this.dryRunSequence}`;
      return {
        issueKey: mockKey,
        issueUrl: `${this.config.domain}/browse/${mockKey}`,
      };
    }

    const adfDescription = AdfBuilder.buildIssueDescription(
      task.jiraDescription,
      task.dod,
      task.implementation,
    );

    const issueTypeName =
      options?.issueType?.trim() || this.config.issueType || "Task";

    const fields: Record<string, unknown> = {
      project: { key: resolvedProjectKey },
      summary: task.summary.trim(),
      issuetype: { name: issueTypeName },
      description: adfDescription,
    };

    const candidateParent = (
      task.parent ||
      options?.defaultParentKey ||
      this.config.defaultParentKey ||
      ""
    )
      .trim()
      .toUpperCase();

    if (candidateParent) {
      if (!VALID_ISSUE_KEY_REGEX.test(candidateParent)) {
        throw new Error(
          `Invalid Jira parent issue key "${candidateParent}". Expected format like "${resolvedProjectKey}-123".`,
        );
      }
      fields.parent = { key: candidateParent };
    }

    if (
      this.config.storyPointsFieldId &&
      typeof task.storyPoints === "number" &&
      task.storyPoints > 0
    ) {
      fields[this.config.storyPointsFieldId] = task.storyPoints;
    }

    if (this.config.phaseFieldId && task.phase && task.phase.trim()) {
      fields[this.config.phaseFieldId] = { value: task.phase.trim() };
    }

    if (this.config.activityFieldId && task.activity && task.activity.trim()) {
      fields[this.config.activityFieldId] = { value: task.activity.trim() };
    }

    const assigneeAccountId = await this.resolveAssigneeAccountId(task.assign);
    if (assigneeAccountId) {
      fields.assignee = { accountId: assigneeAccountId };
    }

    try {
      const response = await this.client.post<{ key: string }>(
        "/rest/api/3/issue",
        { fields },
      );
      const issueKey = response.data.key;
      const issueUrl = `${this.config.domain}/browse/${issueKey}`;

      const normalizedStatus = (task.status || "").trim().toUpperCase();
      if (normalizedStatus === "DONE" || normalizedStatus === "CONCLUÍDO") {
        await this.transitionToDone(issueKey);
      }

      return { issueKey, issueUrl };
    } catch (err: unknown) {
      throw new Error(
        `Failed creating issue in project "${resolvedProjectKey}": ${formatJiraError(err)}`,
      );
    }
  }

  public async uploadTasks(
    tasks: JiraTask[],
    options?: JiraUploadOptions,
  ): Promise<TaskUploadResult> {
    const targetProjectKey = this.resolveTargetProjectKey(options);
    const successfulTasks: JiraTask[] = [];
    const failedTasks: TaskUploadFailure[] = [];

    for (const task of tasks) {
      try {
        const result = await this.createIssue(task, {
          ...options,
          projectKey: targetProjectKey,
        });
        successfulTasks.push({
          ...task,
          jiraIssueKey: result.issueKey,
          jiraIssueUrl: result.issueUrl,
        });
      } catch (err: unknown) {
        failedTasks.push({
          task,
          error: formatJiraError(err),
        });
      }
    }

    return {
      projectKey: targetProjectKey,
      totalTasks: tasks.length,
      successfulTasks,
      failedTasks,
      isDryRun: this.config.isDryRun,
    };
  }

  public async addComment(
    issueKey: string,
    commentMarkdown: string,
  ): Promise<CommentUploadResult> {
    if (this.config.isDryRun) {
      return {
        commentId: `dry-run-${Date.now()}`,
        issueKey,
        created: new Date().toISOString(),
        author: "Dry Run User",
      };
    }

    const adfBody = AdfBuilder.buildCommentDocument(commentMarkdown);
    try {
      const response = await this.client.post<{
        id: string;
        created: string;
        author?: { displayName?: string };
      }>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, {
        body: adfBody,
      });

      return {
        commentId: response.data.id,
        issueKey,
        created: response.data.created,
        author: response.data.author?.displayName || "System",
      };
    } catch (err: unknown) {
      throw new Error(
        `Failed to post comment on ${issueKey}: ${formatJiraError(err)}`,
      );
    }
  }

  public async transitionToDone(issueKey: string): Promise<boolean> {
    if (this.config.isDryRun) return true;

    try {
      const transitionsRes = await this.client.get<{
        transitions?: JiraTransitionItem[];
      }>(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`);
      const transitions = transitionsRes.data.transitions || [];

      let transitionId = this.config.doneTransitionId;
      if (!transitionId) {
        const doneTransition = transitions.find(
          (t) =>
            t.to?.statusCategory?.name?.toUpperCase() === "DONE" ||
            t.name?.toUpperCase().includes("DONE") ||
            t.name?.toUpperCase().includes("CONCLU"),
        );
        transitionId = doneTransition?.id;
      }

      if (!transitionId) return false;

      await this.client.post(
        `/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`,
        {
          transition: { id: transitionId },
        },
      );
      return true;
    } catch {
      return false;
    }
  }
}
