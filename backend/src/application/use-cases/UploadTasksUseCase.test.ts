import { describe, it, expect, vi } from "vitest";
import { UploadTasksUseCase } from "./UploadTasksUseCase.js";
import { IJiraService } from "../../domain/services/IJiraService.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";
import { IHistoricalTaskRepository } from "../../domain/repositories/IHistoricalTaskRepository.js";
import { JiraTask } from "../../domain/entities/JiraTask.js";
import {
  Project,
  createDefaultProjectJiraRules,
} from "../../domain/entities/Project.js";

describe("UploadTasksUseCase", () => {
  const mockProject: Project = {
    id: "proj-1",
    name: "Payments API",
    description: "Core payment service",
    jiraProjectKey: "PAY",
    jiraParentKey: "PAY-42",
    jiraIssueType: "Story",
    taskLanguage: "en",
    rootPath: "",
    contextMarkdown: "Node + Express",
    jiraRules: createDefaultProjectJiraRules(),
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  };

  const mockTasks: JiraTask[] = [
    {
      id: "task-1",
      number: "01",
      summary: "Task 1",
      status: "OPEN",
      parent: "PAY-42",
      storyPoints: 2,
      phase: "",
      activity: "",
      assign: "me",
      jiraDescription: "Desc",
      dod: "DoD",
      implementation: "",
      jiraIssueKey: "PAY-101",
      jiraIssueUrl: "https://example.atlassian.net/browse/PAY-101",
    },
  ];

  it("loads target project and passes explicit jiraProjectKey to JiraService", async () => {
    const mockJiraService: IJiraService = {
      listProjects: vi.fn(),
      fetchMyAssignedTasks: vi.fn(),
      createIssue: vi.fn(),
      uploadTasks: vi.fn().mockResolvedValue({
        projectKey: "PAY",
        totalTasks: 1,
        successfulTasks: mockTasks,
        failedTasks: [],
        isDryRun: false,
      }),
      addComment: vi.fn(),
      transitionToDone: vi.fn(),
    };

    const mockProjectRepo: IProjectRepository = {
      findById: vi.fn().mockResolvedValue(mockProject),
      findAll: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };

    const mockHistoricalRepo: IHistoricalTaskRepository = {
      findById: vi.fn(),
      findByProjectId: vi.fn(),
      create: vi.fn(),
      createBatch: vi.fn().mockResolvedValue([]),
      isDuplicateSummary: vi.fn(),
      deleteById: vi.fn(),
    };

    const useCase = new UploadTasksUseCase(
      mockJiraService,
      mockProjectRepo,
      mockHistoricalRepo,
    );
    const result = await useCase.execute({
      projectId: "proj-1",
      tasks: mockTasks,
    });

    expect(mockProjectRepo.findById).toHaveBeenCalledWith("proj-1");
    expect(mockJiraService.uploadTasks).toHaveBeenCalledWith(mockTasks, {
      projectKey: "PAY",
      defaultParentKey: "PAY-42",
      issueType: "Story",
    });
    expect(mockHistoricalRepo.createBatch).toHaveBeenCalledWith([
      {
        projectId: "proj-1",
        taskNumber: "01",
        summary: "Task 1",
        jiraIssueKey: "PAY-101",
        status: "OPEN",
        storyPoints: 2,
        dod: "DoD",
      },
    ]);
    expect(result.projectKey).toBe("PAY");
    expect(result.successfulTasks).toHaveLength(1);
  });

  it("throws when target project is not found", async () => {
    const mockProjectRepo: IProjectRepository = {
      findById: vi.fn().mockResolvedValue(null),
      findAll: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    const useCase = new UploadTasksUseCase(
      {} as IJiraService,
      mockProjectRepo,
      {} as IHistoricalTaskRepository,
    );

    await expect(
      useCase.execute({ projectId: "missing", tasks: mockTasks }),
    ).rejects.toThrow("Project not found with ID: missing");
  });

  it("throws when no tasks are provided", async () => {
    const useCase = new UploadTasksUseCase(
      {} as IJiraService,
      {} as IProjectRepository,
      {} as IHistoricalTaskRepository,
    );

    await expect(
      useCase.execute({ projectId: "proj-1", tasks: [] }),
    ).rejects.toThrow("No tasks provided for Jira upload");
  });
});
