import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

interface TableColumnInfo {
  name: string;
}

/**
 * Manages the SQLite database connection and idempotent schema migrations.
 */
export class SqliteDatabase {
  private readonly db: Database.Database;

  constructor(dbPath: string) {
    const resolvedPath = path.resolve(dbPath);
    const dir = path.dirname(resolvedPath);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(resolvedPath);
    this.configurePragmas();
    this.runMigrations();
  }

  private configurePragmas(): void {
    // Enable Write-Ahead Logging for concurrency and enforce foreign key cascades.
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
  }

  private getExistingColumns(tableName: string): Set<string> {
    const rows = this.db
      .prepare(`PRAGMA table_info(${tableName})`)
      .all() as TableColumnInfo[];
    return new Set(rows.map((row) => row.name));
  }

  private ensureProjectColumns(): void {
    const columns = this.getExistingColumns("projects");

    if (!columns.has("description")) {
      this.db.exec(
        "ALTER TABLE projects ADD COLUMN description TEXT NOT NULL DEFAULT ''",
      );
    }
    if (!columns.has("jira_issue_type")) {
      this.db.exec(
        "ALTER TABLE projects ADD COLUMN jira_issue_type TEXT NOT NULL DEFAULT 'Task'",
      );
    }
    if (!columns.has("task_language")) {
      this.db.exec(
        "ALTER TABLE projects ADD COLUMN task_language TEXT NOT NULL DEFAULT 'pt-BR'",
      );
    }
    if (!columns.has("jira_rules_json")) {
      this.db.exec(
        "ALTER TABLE projects ADD COLUMN jira_rules_json TEXT NOT NULL DEFAULT '{}'",
      );
    }
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        jira_project_key TEXT NOT NULL,
        jira_parent_key TEXT NOT NULL DEFAULT '',
        jira_issue_type TEXT NOT NULL DEFAULT 'Task',
        task_language TEXT NOT NULL DEFAULT 'pt-BR',
        root_path TEXT NOT NULL DEFAULT '',
        context_markdown TEXT NOT NULL DEFAULT '',
        jira_rules_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS historical_tasks (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        task_number TEXT NOT NULL,
        summary TEXT NOT NULL,
        jira_issue_key TEXT NOT NULL,
        status TEXT NOT NULL,
        story_points REAL NOT NULL DEFAULT 1,
        dod TEXT NOT NULL DEFAULT '',
        uploaded_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_historical_tasks_project
      ON historical_tasks(project_id);

      CREATE INDEX IF NOT EXISTS idx_historical_tasks_summary
      ON historical_tasks(project_id, summary);
    `);

    // Upgrade pre-existing SQLite databases cleanly without dropping user data.
    this.ensureProjectColumns();
  }

  /**
   * Returns the underlying better-sqlite3 database instance.
   */
  public getDatabase(): Database.Database {
    return this.db;
  }

  /**
   * Closes the database connection cleanly.
   */
  public close(): void {
    this.db.close();
  }
}
