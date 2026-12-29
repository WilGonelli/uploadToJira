import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { JiraService, formatJiraError } from "./JiraService.js";
import { JiraTask } from "../../domain/entities/JiraTask.js";

describe("JiraService", () => {
  const baseConfig = {
    domain: "https://example.atlassian.net",
    email: "dev@example.com",
    apiToken: "fake-token",
    issueType: "Task",
    isDryRun: false,
  };

  const sampleTask: JiraTask = {
    number: "01",
    summary: "Create export endpoint",
    status: "OPEN",
    parent: "OTHER-99",
    storyPoints: 2,
    phase: "",
    activity: "",
    assign: "me",
    jiraDescription: "Implement CSV export",
    dod: "1. Returns valid CSV",
    implementation: "",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("uses explicit options.projectKey instead of guessing from task.parent", async () => {
    const postSpy = vi
      .fn()
      .mockResolvedValue({ data: { key: "BILL-101" } });
    const getSpy = vi
      .fn()
      .mockResolvedValue({ data: { accountId: "acc-123" } });

    vi.spyOn(axios, "create").mockReturnValue({
      post: postSpy,
      get: getSpy,
    } as never);

    const service = new JiraService(baseConfig);
    const result = await service.createIssue(sampleTask, {
      projectKey: "bill",
      issueType: "Task",
    });

    expect(result.issueKey).toBe("BILL-101");
    expect(postSpy).toHaveBeenCalledWith(
      "/rest/api/3/issue",
      expect.objectContaining({
        fields: expect.objectContaining({
          project: { key: "BILL" },
          parent: { key: "OTHER-99" },
          summary: "Create export endpoint",
          issuetype: { name: "Task" },
        }),
      }),
    );
  });

  it("rejects invalid parent key format before sending request to Jira", async () => {
    const postSpy = vi.fn();
    vi.spyOn(axios, "create").mockReturnValue({
      post: postSpy,
      get: vi.fn(),
    } as never);

    const service = new JiraService(baseConfig);

    await expect(
      service.createIssue(
        { ...sampleTask, parent: "INVALID-ABC" },
        { projectKey: "BILL" },
      ),
    ).rejects.toThrow(/Invalid Jira parent issue key "INVALID-ABC"/);

    expect(postSpy).not.toHaveBeenCalled();
  });

  it("throws descriptive error when no projectKey is provided", async () => {
    vi.spyOn(axios, "create").mockReturnValue({
      post: vi.fn(),
      get: vi.fn(),
    } as never);

    const service = new JiraService(baseConfig);
    await expect(service.createIssue(sampleTask)).rejects.toThrow(
      /Missing Jira project key/,
    );
  });

  it("formats both errorMessages and field-level errors from Jira API", () => {
    const axiosError = {
      isAxiosError: true,
      message: "Request failed with status code 400",
      response: {
        status: 400,
        data: {
          errorMessages: ["Validation failed"],
          errors: {
            project: "Specify a valid project ID or key",
            parent: "Issue does not exist",
          },
        },
      },
    };

    const formatted = formatJiraError(axiosError);
    expect(formatted).toContain("Jira HTTP 400");
    expect(formatted).toContain("Validation failed");
    expect(formatted).toContain("project: Specify a valid project ID or key");
    expect(formatted).toContain("parent: Issue does not exist");
  });

  it("returns dry-run issue keys prefixed with target project key", async () => {
    vi.spyOn(axios, "create").mockReturnValue({
      post: vi.fn(),
      get: vi.fn(),
    } as never);

    const service = new JiraService({ ...baseConfig, isDryRun: true });
    const res = await service.uploadTasks([sampleTask], { projectKey: "CRM" });

    expect(res.isDryRun).toBe(true);
    expect(res.projectKey).toBe("CRM");
    expect(res.successfulTasks[0].jiraIssueKey).toMatch(/^CRM-DRY-\d+$/);
  });
});
