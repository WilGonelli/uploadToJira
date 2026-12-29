import {
  Project,
  JiraProjectSummary,
  CreateProjectInput,
  UpdateProjectInput,
  TaskLanguage,
} from "../../domain/entities/Project.js";
import { HistoricalTask } from "../../domain/entities/HistoricalTask.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";
import { IHistoricalTaskRepository } from "../../domain/repositories/IHistoricalTaskRepository.js";
import {
  IAIService,
  ProjectContextGenerationResult,
} from "../../domain/services/IAIService.js";
import { ICodebaseScanner } from "../../domain/services/ICodebaseScanner.js";
import { IJiraService } from "../../domain/services/IJiraService.js";

/**
 * Input used to generate or iteratively refine a project's technical context with AI.
 */
export interface GenerateContextInput {
  projectName?: string;
  jiraProjectKey?: string;
  description?: string;
  rootPath?: string;
  taskLanguage?: TaskLanguage;
  existingContext?: string;
  clarificationAnswers?: string;
}

/**
 * Use case encapsulating project CRUD, AI context generation,
 * Jira project discovery, and historical task management.
 */
export class ManageProjectUseCase {
  constructor(
    private readonly projectRepo: IProjectRepository,
    private readonly historicalRepo: IHistoricalTaskRepository,
    private readonly aiService: IAIService,
    private readonly codebaseScanner: ICodebaseScanner,
    private readonly jiraService: IJiraService,
  ) {}

  public async listProjects(): Promise<Project[]> {
    return this.projectRepo.findAll();
  }

  public async getProjectById(id: string): Promise<Project | null> {
    return this.projectRepo.findById(id);
  }

  public async createProject(input: CreateProjectInput): Promise<Project> {
    return this.projectRepo.create(input);
  }

  public async updateProject(
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project | null> {
    return this.projectRepo.update(id, input);
  }

  public async deleteProject(id: string): Promise<boolean> {
    return this.projectRepo.delete(id);
  }

  public async listJiraProjects(): Promise<JiraProjectSummary[]> {
    return this.jiraService.listProjects();
  }

  public async listHistoricalTasks(
    projectId: string,
  ): Promise<HistoricalTask[]> {
    return this.historicalRepo.findByProjectId(projectId);
  }

  public async deleteHistoricalTask(id: string): Promise<boolean> {
    return this.historicalRepo.deleteById(id);
  }

  /**
   * Generates a structured technical context from a user description,
   * optionally enriched with a local codebase scan and clarification answers.
   */
  public async generateContext(
    input: GenerateContextInput,
  ): Promise<ProjectContextGenerationResult> {
    let codebaseSummary: string | undefined;

    if (input.rootPath && input.rootPath.trim()) {
      const scan = await this.codebaseScanner.scanDirectory(
        input.rootPath.trim(),
      );
      const sampleFiles = scan.files.slice(0, 40).join("\n- ");
      codebaseSummary = [
        `Root: ${scan.rootPath}`,
        `Project Type: ${scan.projectType}`,
        `Total Files: ${scan.files.length}`,
        `Dependencies: ${JSON.stringify(scan.dependencies, null, 2)}`,
        `Sample Files:\n- ${sampleFiles || "(none detected)"}`,
      ].join("\n");
    }

    const description =
      input.description?.trim() ||
      (codebaseSummary
        ? "Generate technical project context from the scanned codebase."
        : "");

    if (!description && !codebaseSummary) {
      throw new Error(
        "Provide a project description or a valid workspace rootPath to generate context.",
      );
    }

    return this.aiService.refineProjectContext({
      projectName: input.projectName?.trim(),
      jiraProjectKey: input.jiraProjectKey?.trim().toUpperCase(),
      description,
      taskLanguage: input.taskLanguage || "pt-BR",
      codebaseSummary,
      existingContext: input.existingContext?.trim() || undefined,
      clarificationAnswers: input.clarificationAnswers?.trim() || undefined,
    });
  }
}
