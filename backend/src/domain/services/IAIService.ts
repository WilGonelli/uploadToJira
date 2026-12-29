import { JiraTask } from "../entities/JiraTask.js";
import { ProjectJiraRules, TaskLanguage } from "../entities/Project.js";
import { TaskComment } from "../entities/TaskComment.js";

/**
 * Parameters passed to the AI service when decomposing requirements into Jira tasks.
 */
export interface PlanTasksPromptParams {
  userPrompt: string;
  projectName: string;
  jiraProjectKey: string;
  jiraParentKey: string;
  projectDescription: string;
  projectContextMarkdown: string;
  taskLanguage: TaskLanguage;
  jiraRules: ProjectJiraRules;
  historicalTaskSummaries: string[];
}

/**
 * Parameters used to generate or refine a project's technical context with AI.
 */
export interface GenerateProjectContextParams {
  projectName?: string;
  jiraProjectKey?: string;
  description: string;
  taskLanguage?: TaskLanguage;
  codebaseSummary?: string;
  existingContext?: string;
  clarificationAnswers?: string;
}

/**
 * Structured output returned by AI project context generation.
 */
export interface ProjectContextGenerationResult {
  refinedContext: string;
  clarificationQuestions: string[];
  isReady: boolean;
}

/**
 * Parameters passed to the AI service when drafting a Jira implementation comment.
 */
export interface GenerateCommentParams {
  issueKey: string;
  summary: string;
  jiraDescription: string;
  dod: string;
  codeChangesSummary: string;
  projectContextMarkdown?: string;
  taskLanguage?: TaskLanguage;
}

/**
 * Abstraction for AI-powered planning, context generation, and comment drafting.
 */
export interface IAIService {
  /**
   * Decomposes a user requirement into atomic Jira tasks scoped to the target project.
   */
  planTasks(params: PlanTasksPromptParams): Promise<JiraTask[]>;

  /**
   * Generates or refines a structured technical context document for a project.
   */
  refineProjectContext(
    contextInput: string | GenerateProjectContextParams,
  ): Promise<ProjectContextGenerationResult>;

  /**
   * Generates a technical implementation report comment for a completed Jira issue.
   */
  generateTaskComment(params: GenerateCommentParams): Promise<TaskComment>;
}
