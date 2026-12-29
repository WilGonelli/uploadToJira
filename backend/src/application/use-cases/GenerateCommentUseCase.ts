import { TaskComment } from "../../domain/entities/TaskComment.js";
import { IAIService } from "../../domain/services/IAIService.js";
import { ICodebaseScanner } from "../../domain/services/ICodebaseScanner.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";

/**
 * Input command for generating a technical implementation comment for a Jira issue.
 */
export interface GenerateCommentCommand {
  projectId?: string;
  issueKey: string;
  summary: string;
  jiraDescription?: string;
  dod?: string;
  rootPath?: string;
  keywords?: string[];
}

/**
 * Use case that inspects relevant codebase files and uses the project's stored
 * technical context to draft a Jira implementation comment.
 */
export class GenerateCommentUseCase {
  constructor(
    private readonly aiService: IAIService,
    private readonly codebaseScanner: ICodebaseScanner,
    private readonly projectRepo?: IProjectRepository,
  ) {}

  public async execute(command: GenerateCommentCommand): Promise<TaskComment> {
    const project =
      command.projectId && this.projectRepo
        ? await this.projectRepo.findById(command.projectId)
        : null;

    const rootPath = command.rootPath?.trim() || project?.rootPath || "";
    const keywords =
      command.keywords && command.keywords.length > 0
        ? command.keywords
        : command.summary.split(/\s+/).filter((w) => w.length > 3);

    const relevantFiles = await this.codebaseScanner.findRelevantFiles(
      rootPath,
      keywords,
    );
    const filesContent = await this.codebaseScanner.readFilesContent(
      rootPath,
      relevantFiles,
    );

    const codeChangesSummary = Object.entries(filesContent)
      .map(
        ([filePath, content]) =>
          `--- File: ${filePath} ---\n${content.slice(0, 1500)}`,
      )
      .join("\n\n");

    return this.aiService.generateTaskComment({
      issueKey: command.issueKey,
      summary: command.summary,
      jiraDescription: command.jiraDescription || "",
      dod: command.dod || "",
      projectContextMarkdown: project?.contextMarkdown,
      taskLanguage: project?.taskLanguage || "pt-BR",
      codeChangesSummary:
        codeChangesSummary ||
        "Code changes inferred from task summary and project context.",
    });
  }
}
