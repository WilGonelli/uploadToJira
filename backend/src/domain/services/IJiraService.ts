import {
  JiraTask,
  JiraUploadOptions,
  TaskUploadResult,
} from "../entities/JiraTask.js";
import { JiraProjectSummary } from "../entities/Project.js";
import { CommentUploadResult } from "../entities/TaskComment.js";

/**
 * Abstraction for interacting with Jira Cloud REST API v3.
 */
export interface IJiraService {
  /**
   * Lists available Jira projects accessible by the configured credentials.
   */
  listProjects(): Promise<JiraProjectSummary[]>;

  /**
   * Fetches active Jira tasks matching the provided filters.
   */
  fetchMyAssignedTasks(
    statusCategory?: string,
    maxResults?: number,
    projectKey?: string,
    onlyMyTasks?: boolean,
    onlyCurrentSprint?: boolean,
  ): Promise<JiraTask[]>;

  /**
   * Creates a single Jira issue inside the explicitly provided project context.
   */
  createIssue(
    task: JiraTask,
    options?: JiraUploadOptions,
  ): Promise<{ issueKey: string; issueUrl: string }>;

  /**
   * Uploads a batch of tasks to Jira Cloud under the specified project key.
   */
  uploadTasks(
    tasks: JiraTask[],
    options?: JiraUploadOptions,
  ): Promise<TaskUploadResult>;

  /**
   * Posts a Markdown-formatted implementation comment converted to ADF on a Jira issue.
   */
  addComment(
    issueKey: string,
    commentMarkdown: string,
  ): Promise<CommentUploadResult>;

  /**
   * Attempts to transition a Jira issue to its Done status.
   */
  transitionToDone(issueKey: string): Promise<boolean>;
}
