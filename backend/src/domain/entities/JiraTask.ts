/**
 * Represents a planned or parsed Jira task.
 */
export interface JiraTask {
  /** Stable client-side identifier (UUID) for UI state and reconciliation */
  id?: string;
  /** Sequential task number (e.g. "01", "02") */
  number: string;
  /** Task summary / title */
  summary: string;
  /** Task status (e.g. "OPEN", "DONE", "In Progress") */
  status: "OPEN" | "DONE" | string;
  /** Optional parent issue or epic key (e.g. "PROJ-123") */
  parent: string;
  /** Story points assigned (e.g. 0.5, 1, 2, 3) */
  storyPoints: number;
  /** Optional Phase custom field value */
  phase: string;
  /** Optional Activity custom field value */
  activity: string;
  /** Assignee identifier (email, accountId, or "me") */
  assign: string;
  /** Optional priority level */
  priority?: string;
  /** Optional architectural component category */
  component?: string;
  /** Optional list or comma-separated target files */
  targetFiles?: string;
  /** Detailed Jira issue description */
  jiraDescription: string;
  /** Definition of Done checklist */
  dod: string;
  /** Technical implementation summary */
  implementation: string;
  /** Assigned Jira issue key after creation (e.g. "PROJ-124") */
  jiraIssueKey?: string;
  /** Direct URL to the created Jira issue */
  jiraIssueUrl?: string;
}

/**
 * Per-project options passed explicitly to JiraService when uploading tasks.
 */
export interface JiraUploadOptions {
  /** Target Jira project key (always taken from the selected Project entity) */
  projectKey: string;
  /** Optional default parent issue key when a task omits one */
  defaultParentKey?: string;
  /** Jira issue type name (e.g. "Task", "Story") */
  issueType?: string;
}

/**
 * Failure detail for an individual task during batch upload.
 */
export interface TaskUploadFailure {
  task: JiraTask;
  error: string;
}

/**
 * Result returned after batch uploading tasks to Jira.
 */
export interface TaskUploadResult {
  projectKey: string;
  totalTasks: number;
  successfulTasks: JiraTask[];
  failedTasks: TaskUploadFailure[];
  isDryRun: boolean;
}
