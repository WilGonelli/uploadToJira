import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTaskPlannerViewModel } from "./useTaskPlannerViewModel.js";
import * as taskApi from "../api/taskApi.js";
import { JiraTask } from "../models/JiraTask.js";
import {
  Project,
  createImpctPresetTaskRules,
  createDefaultProjectJiraRules,
} from "../models/Project.js";

vi.mock("../api/taskApi.js");

describe("useTaskPlannerViewModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes with default empty state", () => {
    const { result } = renderHook(() => useTaskPlannerViewModel());

    expect(result.current.state.userPrompt).toBe("");
    expect(result.current.state.plannedTasks).toEqual([]);
    expect(result.current.state.isLoading).toBe(false);
    expect(result.current.state.isUploading).toBe(false);
    expect(result.current.state.error).toBeNull();
  });

  it("handles adding, updating, and removing task cards manually", () => {
    const { result } = renderHook(() => useTaskPlannerViewModel());

    act(() => {
      result.current.actions.handleAddTaskCard();
    });

    expect(result.current.state.plannedTasks).toHaveLength(1);
    expect(result.current.state.plannedTasks[0].id).toBeTruthy();

    act(() => {
      result.current.actions.handleUpdateTaskCard(0, {
        summary: "Custom Updated Title",
        storyPoints: 3,
      });
    });

    expect(result.current.state.plannedTasks[0].summary).toBe(
      "Custom Updated Title",
    );
    expect(result.current.state.plannedTasks[0].storyPoints).toBe(3);

    act(() => {
      result.current.actions.handleRemoveTaskCard(0);
    });

    expect(result.current.state.plannedTasks).toHaveLength(0);
  });

  it("clears planned tasks when the active project changes", async () => {
    const mockTasks: JiraTask[] = [
      {
        id: "t-1",
        number: "01",
        summary: "Planned Task",
        status: "OPEN",
        parent: "PAY-1",
        storyPoints: 2,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: "Desc",
        dod: "DoD",
        implementation: "",
      },
    ];
    vi.mocked(taskApi.planTasks).mockResolvedValue(mockTasks);

    const { result, rerender } = renderHook(
      ({ projectId }) => useTaskPlannerViewModel(projectId),
      { initialProps: { projectId: "proj-a" } },
    );

    act(() => {
      result.current.actions.setUserPrompt("Build export");
    });

    await act(async () => {
      await result.current.actions.handlePlanTasks("proj-a");
    });

    expect(result.current.state.plannedTasks).toHaveLength(1);

    rerender({ projectId: "proj-b" });

    expect(result.current.state.plannedTasks).toHaveLength(0);
    expect(result.current.state.uploadResult).toBeNull();
  });

  it("merges Jira keys on partial upload without losing failed tasks", async () => {
    const tasks: JiraTask[] = [
      {
        id: "t-1",
        number: "01",
        summary: "Task OK",
        status: "OPEN",
        parent: "",
        storyPoints: 1,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: "Desc",
        dod: "1. Done",
        implementation: "",
      },
      {
        id: "t-2",
        number: "02",
        summary: "Task Fail",
        status: "OPEN",
        parent: "BAD-999",
        storyPoints: 1,
        phase: "",
        activity: "",
        assign: "me",
        jiraDescription: "Desc",
        dod: "1. Done",
        implementation: "",
      },
    ];

    vi.mocked(taskApi.planTasks).mockResolvedValue(tasks);
    vi.mocked(taskApi.uploadTasks).mockResolvedValue({
      projectKey: "BILL",
      totalTasks: 2,
      successfulTasks: [
        { ...tasks[0], jiraIssueKey: "BILL-101", jiraIssueUrl: "https://x/BILL-101" },
      ],
      failedTasks: [{ task: tasks[1], error: "parent: Issue does not exist" }],
      isDryRun: false,
    });

    const { result } = renderHook(() => useTaskPlannerViewModel("proj-1"));
    act(() => {
      result.current.actions.setUserPrompt("Billing feature");
    });

    await act(async () => {
      await result.current.actions.handlePlanTasks("proj-1");
    });

    await act(async () => {
      await result.current.actions.handleUploadToJira("proj-1");
    });

    expect(result.current.state.plannedTasks[0].jiraIssueKey).toBe("BILL-101");
    expect(result.current.state.plannedTasks[1].jiraIssueKey).toBeUndefined();
    expect(result.current.state.uploadResult?.failedTasks).toHaveLength(1);
  });

  it("generates standard weekly training tasks for IMPCT using its training rule without duplicates", () => {
    const impctProject: Project = {
      id: "proj-impct",
      name: "IMAP",
      description: "Migration assistant",
      jiraProjectKey: "IMPCT",
      jiraParentKey: "IMPCT-297",
      jiraIssueType: "Task",
      taskLanguage: "pt-BR",
      rootPath: "",
      contextMarkdown: "",
      jiraRules: {
        ...createDefaultProjectJiraRules("IMPCT-297"),
        teamMembers: [
          {
            label: "Eu",
            identifier: "me",
            role: "Responsável",
          },
          {
            label: "Estagiário",
            identifier: "intern@example.com",
            role: "Estagiário",
          },
        ],
        taskRules: createImpctPresetTaskRules(),
      },
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    };

    const { result } = renderHook(() => useTaskPlannerViewModel("proj-impct"));

    act(() => {
      result.current.actions.handleGenerateWeeklyTasks(impctProject);
    });

    // 3 weeks for each configured member
    expect(result.current.state.plannedTasks).toHaveLength(6);
    expect(
      result.current.state.plannedTasks.every(
        (t) =>
          t.parent === "IMPCT-122" &&
          t.phase === "" &&
          t.activity === "" &&
          t.storyPoints === 0.5,
      ),
    ).toBe(true);

    // Clicking again does not duplicate existing weekly tasks
    act(() => {
      result.current.actions.handleGenerateWeeklyTasks(impctProject);
    });

    expect(result.current.state.plannedTasks).toHaveLength(6);
    expect(result.current.state.error).toContain("já estão na lista");
  });

  it("uses project defaults and English summaries for a generic English project", () => {
    const project: Project = {
      id: "proj-generic",
      name: "Billing",
      description: "Billing module",
      jiraProjectKey: "BILL",
      jiraParentKey: "BILL-10",
      jiraIssueType: "Task",
      taskLanguage: "en",
      rootPath: "",
      contextMarkdown: "",
      jiraRules: {
        ...createDefaultProjectJiraRules("BILL-10"),
        teamMembers: [],
      },
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    };

    const { result } = renderHook(() => useTaskPlannerViewModel("proj-generic"));

    act(() => {
      result.current.actions.handleGenerateWeeklyTasks(project);
    });

    expect(result.current.state.plannedTasks).toHaveLength(3);
    expect(result.current.state.plannedTasks[0]).toMatchObject({
      summary: "Weekly training - Week 1",
      parent: "BILL-10",
      assign: "me",
    });
    expect(result.current.state.plannedTasks[0].dod).toContain("Training material");
  });
});
