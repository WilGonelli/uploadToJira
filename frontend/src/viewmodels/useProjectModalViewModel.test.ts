import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useProjectModalViewModel } from "./useProjectModalViewModel.js";
import * as projectApi from "../api/projectApi.js";
import * as systemApi from "../api/systemApi.js";

vi.mock("../api/projectApi.js");
vi.mock("../api/systemApi.js");

describe("useProjectModalViewModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads Jira projects and populates project key and name on selection", async () => {
    vi.mocked(systemApi.fetchJiraProjects).mockResolvedValue([
      { id: "1", key: "PAY", name: "Payments Core" },
    ]);

    const { result } = renderHook(() =>
      useProjectModalViewModel({
        isOpen: true,
        onCreateProject: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.actions.loadJiraProjects();
    });

    expect(result.current.state.jiraProjects).toHaveLength(1);

    act(() => {
      result.current.actions.selectDiscoveredJiraProject("pay");
    });

    expect(result.current.state.jiraProjectKey).toBe("PAY");
    expect(result.current.state.name).toBe("Payments Core");
  });

  it("generates AI context from project description and advances to step 2", async () => {
    vi.mocked(projectApi.generateProjectContext).mockResolvedValue({
      refinedContext: "## Overview\nPayments platform context",
      clarificationQuestions: ["Which test runner do you use?"],
      isReady: false,
    });

    const { result } = renderHook(() =>
      useProjectModalViewModel({
        isOpen: true,
        onCreateProject: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    act(() => {
      result.current.actions.setName("Payments");
      result.current.actions.setJiraProjectKey("PAY");
      result.current.actions.setDescription(
        "REST API for checkout and billing built with Node.js",
      );
    });

    await act(async () => {
      await result.current.actions.handleGenerateContext(false);
    });

    expect(projectApi.generateProjectContext).toHaveBeenCalledWith(
      expect.objectContaining({
        projectName: "Payments",
        jiraProjectKey: "PAY",
        description: "REST API for checkout and billing built with Node.js",
      }),
    );
    expect(result.current.state.step).toBe("context");
    expect(result.current.state.contextMarkdown).toContain("Payments platform");
    expect(result.current.state.clarificationQuestions).toHaveLength(1);
  });

  it("keeps modal open and shows error when creation fails", async () => {
    const onClose = vi.fn();
    const onCreateProject = vi
      .fn()
      .mockRejectedValue(new Error("Backend unavailable"));

    const { result } = renderHook(() =>
      useProjectModalViewModel({
        isOpen: true,
        onCreateProject,
        onClose,
      }),
    );

    act(() => {
      result.current.actions.setName("Payments");
      result.current.actions.setJiraProjectKey("PAY");
    });

    let success = true;
    await act(async () => {
      success = await result.current.actions.handleSubmit();
    });

    expect(success).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(result.current.state.errorMessage).toBe("Backend unavailable");
  });

  it("derives jiraParentKey automatically from the default task rule on submit", async () => {
    const onCreateProject = vi.fn().mockResolvedValue({
      id: "proj-1",
      name: "Payments",
    });

    const { result } = renderHook(() =>
      useProjectModalViewModel({
        isOpen: true,
        onCreateProject,
        onClose: vi.fn(),
      }),
    );

    act(() => {
      result.current.actions.setName("Payments");
      result.current.actions.setJiraProjectKey("PAY");
      result.current.actions.updateJiraRules({
        taskRules: [
          {
            id: "r-dev",
            name: "Dev",
            parentKey: "pay-42",
            phase: "3",
            activity: "5",
            defaultStoryPoints: 2,
            matchKeywords: [],
            isDefault: true,
          },
        ],
      });
    });

    await act(async () => {
      await result.current.actions.handleSubmit();
    });

    expect(onCreateProject).toHaveBeenCalledWith(
      expect.objectContaining({
        jiraProjectKey: "PAY",
        jiraParentKey: "PAY-42",
      }),
    );
  });
});
