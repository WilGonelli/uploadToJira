import { JiraTask, TaskUploadResult } from "../../domain/entities/JiraTask.js";
import { IJiraService } from "../../domain/services/IJiraService.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";
import { IHistoricalTaskRepository } from "../../domain/repositories/IHistoricalTaskRepository.js";

/**
 * Input command for uploading planned tasks to the selected project's Jira board.
 */
export interface UploadTasksCommand {
  projectId: string;
  tasks: JiraTask[];
}

/**
 * Use case that resolves the target project's Jira metadata explicitly
 * before uploading tasks and persisting successfully created issues.
 */
export class UploadTasksUseCase {
  constructor(
    private readonly jiraService: IJiraService,
    private readonly projectRepo: IProjectRepository,
    private readonly historicalRepo: IHistoricalTaskRepository,
  ) {}

  public async execute(command: UploadTasksCommand): Promise<TaskUploadResult> {
    if (!command.tasks || command.tasks.length === 0) {
      throw new Error("No tasks provided for Jira upload");
    }

    const project = await this.projectRepo.findById(command.projectId);
    if (!project) {
      throw new Error(`Project not found with ID: ${command.projectId}`);
    }

    if (!project.jiraProjectKey.trim()) {
      throw new Error(
        `Project "${project.name}" does not have a valid Jira Project Key configured.`,
      );
    }

    const uploadResult = await this.jiraService.uploadTasks(command.tasks, {
      projectKey: project.jiraProjectKey,
      defaultParentKey: project.jiraParentKey || undefined,
      issueType: project.jiraIssueType || "Task",
    });

    // Persist successfully created issues to prevent duplicate task planning later.
    if (uploadResult.successfulTasks.length > 0) {
      await this.historicalRepo.createBatch(
        uploadResult.successfulTasks.map((t) => ({
          projectId: command.projectId,
          taskNumber: t.number,
          summary: t.summary,
          jiraIssueKey: t.jiraIssueKey || "",
          status: t.status,
          storyPoints: t.storyPoints,
          dod: t.dod,
        })),
      );
    }

    return uploadResult;
  }
}
