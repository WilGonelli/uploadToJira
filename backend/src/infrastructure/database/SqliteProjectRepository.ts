import crypto from "crypto";
import Database from "better-sqlite3";
import {
  Project,
  ProjectJiraRules,
  TaskLanguage,
  CreateProjectInput,
  UpdateProjectInput,
  createDefaultProjectJiraRules,
  resolveEffectiveTaskRules,
} from "../../domain/entities/Project.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  jira_project_key: string;
  jira_parent_key: string;
  jira_issue_type: string;
  task_language: string;
  root_path: string;
  context_markdown: string;
  jira_rules_json: string;
  created_at: string;
  updated_at: string;
}

function parseRules(
  raw: string | undefined,
  jiraParentKey: string = "",
): ProjectJiraRules {
  const defaults = createDefaultProjectJiraRules(jiraParentKey);
  if (!raw) return defaults;

  try {
    const parsed = JSON.parse(raw) as Partial<ProjectJiraRules>;
    const merged: ProjectJiraRules = {
      ...defaults,
      ...parsed,
      separateTestAndDocsTasks:
        typeof parsed.separateTestAndDocsTasks === "boolean"
          ? parsed.separateTestAndDocsTasks
          : defaults.separateTestAndDocsTasks,
      teamMembers: Array.isArray(parsed.teamMembers)
        ? parsed.teamMembers
        : defaults.teamMembers,
      taskRules: Array.isArray(parsed.taskRules) ? parsed.taskRules : [],
    };
    merged.taskRules = resolveEffectiveTaskRules({
      jiraParentKey,
      jiraRules: merged,
    });
    return merged;
  } catch {
    return defaults;
  }
}

function normalizeLanguage(lang: string | undefined): TaskLanguage {
  return lang === "en" ? "en" : "pt-BR";
}

function normalizeProjectKey(key: string): string {
  return key.trim().toUpperCase();
}

function normalizeOptionalKey(key: string | undefined): string {
  return (key || "").trim().toUpperCase();
}

/**
 * SQLite implementation of the project repository.
 */
export class SqliteProjectRepository implements IProjectRepository {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  private mapRowToEntity(row: ProjectRow): Project {
    return {
      id: row.id,
      name: row.name,
      description: row.description || "",
      jiraProjectKey: normalizeProjectKey(row.jira_project_key),
      jiraParentKey: normalizeOptionalKey(row.jira_parent_key),
      jiraIssueType: row.jira_issue_type || "Task",
      taskLanguage: normalizeLanguage(row.task_language),
      rootPath: row.root_path || "",
      contextMarkdown: row.context_markdown || "",
      jiraRules: parseRules(
        row.jira_rules_json,
        normalizeOptionalKey(row.jira_parent_key),
      ),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public async findById(id: string): Promise<Project | null> {
    const stmt = this.db.prepare("SELECT * FROM projects WHERE id = ?");
    const row = stmt.get(id) as ProjectRow | undefined;
    return row ? this.mapRowToEntity(row) : null;
  }

  public async findAll(): Promise<Project[]> {
    const stmt = this.db.prepare(
      "SELECT * FROM projects ORDER BY updated_at DESC",
    );
    const rows = stmt.all() as ProjectRow[];
    return rows.map((row) => this.mapRowToEntity(row));
  }

  public async create(input: CreateProjectInput): Promise<Project> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const defaults = createDefaultProjectJiraRules(input.jiraParentKey || "");
    const mergedRules: ProjectJiraRules = {
      ...defaults,
      ...(input.jiraRules || {}),
      teamMembers: Array.isArray(input.jiraRules?.teamMembers)
        ? input.jiraRules.teamMembers
        : defaults.teamMembers,
      taskRules: Array.isArray(input.jiraRules?.taskRules)
        ? input.jiraRules.taskRules
        : defaults.taskRules,
    };

    const project: Project = {
      id,
      name: input.name.trim(),
      description: (input.description || "").trim(),
      jiraProjectKey: normalizeProjectKey(input.jiraProjectKey),
      jiraParentKey: normalizeOptionalKey(input.jiraParentKey),
      jiraIssueType: (input.jiraIssueType || "Task").trim() || "Task",
      taskLanguage: normalizeLanguage(input.taskLanguage),
      rootPath: (input.rootPath || "").trim(),
      contextMarkdown: input.contextMarkdown || "",
      jiraRules: mergedRules,
      createdAt: now,
      updatedAt: now,
    };

    const stmt = this.db.prepare(`
      INSERT INTO projects (
        id,
        name,
        description,
        jira_project_key,
        jira_parent_key,
        jira_issue_type,
        task_language,
        root_path,
        context_markdown,
        jira_rules_json,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      project.id,
      project.name,
      project.description,
      project.jiraProjectKey,
      project.jiraParentKey,
      project.jiraIssueType,
      project.taskLanguage,
      project.rootPath,
      project.contextMarkdown,
      JSON.stringify(project.jiraRules),
      project.createdAt,
      project.updatedAt,
    );

    return project;
  }

  public async update(
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const mergedRules: ProjectJiraRules = input.jiraRules
      ? {
          ...existing.jiraRules,
          ...input.jiraRules,
          teamMembers: Array.isArray(input.jiraRules.teamMembers)
            ? input.jiraRules.teamMembers
            : existing.jiraRules.teamMembers,
          taskRules: Array.isArray(input.jiraRules.taskRules)
            ? input.jiraRules.taskRules
            : existing.jiraRules.taskRules,
        }
      : existing.jiraRules;

    const updated: Project = {
      id,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      description:
        input.description !== undefined
          ? input.description.trim()
          : existing.description,
      jiraProjectKey:
        input.jiraProjectKey !== undefined
          ? normalizeProjectKey(input.jiraProjectKey)
          : existing.jiraProjectKey,
      jiraParentKey:
        input.jiraParentKey !== undefined
          ? normalizeOptionalKey(input.jiraParentKey)
          : existing.jiraParentKey,
      jiraIssueType:
        input.jiraIssueType !== undefined
          ? input.jiraIssueType.trim() || "Task"
          : existing.jiraIssueType,
      taskLanguage:
        input.taskLanguage !== undefined
          ? normalizeLanguage(input.taskLanguage)
          : existing.taskLanguage,
      rootPath:
        input.rootPath !== undefined ? input.rootPath.trim() : existing.rootPath,
      contextMarkdown:
        input.contextMarkdown !== undefined
          ? input.contextMarkdown
          : existing.contextMarkdown,
      jiraRules: mergedRules,
      createdAt: existing.createdAt,
      updatedAt: now,
    };

    const stmt = this.db.prepare(`
      UPDATE projects SET
        name = ?,
        description = ?,
        jira_project_key = ?,
        jira_parent_key = ?,
        jira_issue_type = ?,
        task_language = ?,
        root_path = ?,
        context_markdown = ?,
        jira_rules_json = ?,
        updated_at = ?
      WHERE id = ?
    `);

    stmt.run(
      updated.name,
      updated.description,
      updated.jiraProjectKey,
      updated.jiraParentKey,
      updated.jiraIssueType,
      updated.taskLanguage,
      updated.rootPath,
      updated.contextMarkdown,
      JSON.stringify(updated.jiraRules),
      updated.updatedAt,
      id,
    );

    return updated;
  }

  public async delete(id: string): Promise<boolean> {
    const stmt = this.db.prepare("DELETE FROM projects WHERE id = ?");
    const result = stmt.run(id);
    return result.changes > 0;
  }
}
