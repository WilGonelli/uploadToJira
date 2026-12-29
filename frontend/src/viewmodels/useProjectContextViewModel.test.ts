import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useProjectContextViewModel } from "./useProjectContextViewModel.js";
import * as projectApi from "../api/projectApi.js";
import { createDefaultProjectJiraRules } from "../models/Project.js";

vi.mock("../api/projectApi.js");

describe("useProjectContextViewModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(projectApi.fetchProjects).mockResolvedValue([
      {
        id: "proj-1",
        name: "Test Project",
        description: "Test description",
        jiraProjectKey: "TEST",
        jiraParentKey: "TEST-1",
        jiraIssueType: "Task",
        taskLanguage: "pt-BR",
        rootPath: "/test",
        contextMarkdown: "# Context",
        jiraRules: createDefaultProjectJiraRules(),
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
    ]);
    vi.mocked(projectApi.fetchProjectHistory).mockResolvedValue([]);
  });

  it("initializes with default state and loads projects and history", async () => {
    const { result } = renderHook(() => useProjectContextViewModel());

    expect(result.current.state.isScanning).toBe(false);
    expect(result.current.state.scanStepMessage).toBe("");

    await act(async () => {});

    expect(result.current.state.projects).toHaveLength(1);
    expect(result.current.state.selectedProject?.id).toBe("proj-1");
    expect(projectApi.fetchProjectHistory).toHaveBeenCalledWith("proj-1");
  });

  it("updates isScanning and refinedContextDraft during autoGenerateContext", async () => {
    vi.mocked(projectApi.generateProjectContext).mockResolvedValue({
      refinedContext: "Generated Architecture Context",
      clarificationQuestions: [],
      isReady: true,
    });

    const { result } = renderHook(() => useProjectContextViewModel());
    await act(async () => {});

    let promise: Promise<void>;
    act(() => {
      promise = result.current.actions.autoGenerateContext("/app");
    });

    expect(result.current.state.isScanning).toBe(true);
    expect(result.current.state.scanStepMessage).toContain("Inspecionando");

    await act(async () => {
      await promise;
    });

    expect(result.current.state.isScanning).toBe(false);
    expect(result.current.state.scanStepMessage).toBe("");
    expect(result.current.state.refinedContextDraft).toBe(
      "Generated Architecture Context",
    );
    expect(result.current.state.isContextReady).toBe(true);
  });

  it("deletes a project and selects the next remaining one", async () => {
    vi.mocked(projectApi.deleteProject).mockResolvedValue();

    const { result } = renderHook(() => useProjectContextViewModel());
    await act(async () => {});

    await act(async () => {
      await result.current.actions.deleteProjectById("proj-1");
    });

    expect(projectApi.deleteProject).toHaveBeenCalledWith("proj-1");
    expect(result.current.state.projects).toHaveLength(0);
    expect(result.current.state.selectedProject).toBeNull();
  });
});
