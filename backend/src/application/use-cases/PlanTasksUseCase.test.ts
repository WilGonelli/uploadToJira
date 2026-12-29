import { describe, it, expect, vi } from "vitest";
import {
  PlanTasksUseCase,
  normalizeJiraTaskAttributes,
  matchProjectTaskRule,
} from "./PlanTasksUseCase.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";
import { IHistoricalTaskRepository } from "../../domain/repositories/IHistoricalTaskRepository.js";
import { IAIService } from "../../domain/services/IAIService.js";
import { JiraTask } from "../../domain/entities/JiraTask.js";
import {
  Project,
  createDefaultProjectJiraRules,
} from "../../domain/entities/Project.js";

describe("PlanTasksUseCase", () => {
  const billProject: Project = {
    id: "proj-bill",
    name: "Billing Platform",
    description: "Microservices billing system built with Node.js and React.",
    jiraProjectKey: "BILL",
    jiraParentKey: "BILL-10",
    jiraIssueType: "Task",
    taskLanguage: "pt-BR",
    rootPath: "workspace/billing",
    contextMarkdown: "## Stack\nReact + TypeScript + Node.js",
    jiraRules: {
      ...createDefaultProjectJiraRules("BILL-10"),
      taskRules: [
        {
          id: "r-dev",
          name: "Desenvolvimento",
          parentKey: "BILL-10",
          phase: "3",
          activity: "5",
          defaultStoryPoints: 2,
          matchKeywords: [],
          isDefault: true,
        },
        {
          id: "r-test",
          name: "Testes / QA",
          parentKey: "BILL-20",
          phase: "4",
          activity: "3",
          defaultStoryPoints: 1,
          matchKeywords: ["test", "testes", "vitest", "qa"],
        },
        {
          id: "r-docs",
          name: "Documentação",
          parentKey: "BILL-30",
          phase: "5",
          activity: "4",
          defaultStoryPoints: 1,
          matchKeywords: ["documentação", "readme", "docs"],
        },
        {
          id: "r-train",
          name: "Treinamento Semanal",
          parentKey: "BILL-99",
          phase: "",
          activity: "",
          defaultStoryPoints: 0.5,
          matchKeywords: ["treinamento", "training"],
        },
      ],
    },
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  };

  it("passes full project context, editable taskRules, and history to AI service", async () => {
    const mockProjectRepo: IProjectRepository = {
      findById: vi.fn().mockResolvedValue(billProject),
      findAll: vi.fn().mockResolvedValue([billProject]),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };

    const mockHistoricalRepo: IHistoricalTaskRepository = {
      findById: vi.fn(),
      findByProjectId: vi.fn().mockResolvedValue([
        {
          id: "hist-1",
          projectId: "proj-bill",
          taskNumber: "01",
          summary: "Initial Auth Setup",
          jiraIssueKey: "BILL-100",
          status: "DONE",
          storyPoints: 1,
          dod: "Auth working",
          uploadedAt: "2026-01-02",
        },
      ]),
      create: vi.fn(),
      createBatch: vi.fn(),
      isDuplicateSummary: vi.fn(),
      deleteById: vi.fn(),
    };

    const mockPlannedTask: JiraTask = {
      number: "01",
      summary: "Implement invoice CSV export",
      status: "OPEN",
      parent: "",
      storyPoints: 2,
      phase: "",
      activity: "",
      assign: "me",
      jiraDescription: "Add CSV export endpoint and button",
      dod: "1. Export works",
      implementation: "",
    };

    const mockAiService: IAIService = {
      planTasks: vi.fn().mockResolvedValue([mockPlannedTask]),
      refineProjectContext: vi.fn(),
      generateTaskComment: vi.fn(),
    };

    const useCase = new PlanTasksUseCase(
      mockProjectRepo,
      mockHistoricalRepo,
      mockAiService,
    );

    const result = await useCase.execute({
      projectId: "proj-bill",
      userPrompt: "Add CSV export for invoices",
    });

    expect(mockAiService.planTasks).toHaveBeenCalledWith(
      expect.objectContaining({
        jiraProjectKey: "BILL",
        jiraRules: expect.objectContaining({
          taskRules: billProject.jiraRules.taskRules,
        }),
        historicalTaskSummaries: ["Initial Auth Setup"],
      }),
    );

    expect(result).toHaveLength(1);
    expect(result[0].id).toBeTruthy();
    expect(result[0].parent).toBe("BILL-10");
    expect(result[0].phase).toBe("3");
    expect(result[0].activity).toBe("5");
  });

  describe("matchProjectTaskRule & normalizeJiraTaskAttributes", () => {
    it("routes test tasks to the project's custom test parent, phase, and activity", () => {
      const task: JiraTask = {
        number: "01",
        summary: "Suite de testes unitários com Vitest para cobrança",
        status: "OPEN",
        parent: "",
        storyPoints: 3,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: "Unit tests",
        dod: "1. Passes",
        implementation: "",
      };

      const normalized = normalizeJiraTaskAttributes(task, billProject);

      expect(normalized.parent).toBe("BILL-20");
      expect(normalized.phase).toBe("4");
      expect(normalized.activity).toBe("3");
      expect(normalized.storyPoints).toBe(1);
    });

    it("routes docs tasks to the project's custom docs rule", () => {
      const task: JiraTask = {
        number: "02",
        summary: "Atualizar documentação técnica do módulo de faturas",
        status: "OPEN",
        parent: "",
        storyPoints: 2,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: "Docs update",
        dod: "1. Updated",
        implementation: "",
      };

      const normalized = normalizeJiraTaskAttributes(task, billProject);

      expect(normalized.parent).toBe("BILL-30");
      expect(normalized.phase).toBe("5");
      expect(normalized.activity).toBe("4");
      expect(normalized.storyPoints).toBe(1);
    });

    it("preserves intentionally empty phase/activity for training rules", () => {
      const task: JiraTask = {
        number: "03",
        summary: "Treinamento semanal - Semana 1",
        status: "OPEN",
        parent: "",
        storyPoints: 2,
        phase: "3",
        activity: "5",
        assign: "me",
        jiraDescription: "",
        dod: "",
        implementation: "",
      };

      const normalized = normalizeJiraTaskAttributes(task, billProject);

      expect(normalized.parent).toBe("BILL-99");
      expect(normalized.phase).toBe("");
      expect(normalized.activity).toBe("");
      expect(normalized.storyPoints).toBe(0.5);
    });

    it("avoids false keyword matches like 'doc' inside 'docker'", () => {
      const matched = matchProjectTaskRule(
        "Configure Docker container build",
        billProject.jiraRules.taskRules,
      );
      expect(matched?.id).toBe("r-dev");
    });

    it("supports custom user-defined categories", () => {
      const customProject: Project = {
        ...billProject,
        jiraProjectKey: "OPS",
        jiraParentKey: "OPS-1",
        jiraRules: {
          separateTestAndDocsTasks: true,
          teamMembers: [],
          taskRules: [
            {
              id: "default",
              name: "Feature",
              parentKey: "OPS-1",
              phase: "A",
              activity: "B",
              defaultStoryPoints: 2,
              matchKeywords: [],
              isDefault: true,
            },
            {
              id: "security",
              name: "Security",
              parentKey: "OPS-77",
              phase: "SEC",
              activity: "AUDIT",
              defaultStoryPoints: 3,
              matchKeywords: ["segurança", "security", "owasp"],
            },
          ],
        },
      };

      const task: JiraTask = {
        number: "01",
        summary: "Revisão de segurança OWASP da API",
        status: "OPEN",
        parent: "",
        storyPoints: 1,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: "Audit endpoints",
        dod: "1. Audited",
        implementation: "",
      };

      const normalized = normalizeJiraTaskAttributes(task, customProject);
      expect(normalized.parent).toBe("OPS-77");
      expect(normalized.phase).toBe("SEC");
      expect(normalized.activity).toBe("AUDIT");
      expect(normalized.storyPoints).toBe(3);
    });
  });
});
