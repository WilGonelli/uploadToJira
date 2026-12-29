import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectModal } from "./ProjectModal.js";
import * as projectApi from "../../api/projectApi.js";
import { createDefaultProjectJiraRules } from "../../models/Project.js";

vi.mock("../../api/projectApi.js");
vi.mock("../../api/systemApi.js");

describe("ProjectModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("guides the user from project description to AI-generated context and saves", async () => {
    const user = userEvent.setup();
    vi.mocked(projectApi.generateProjectContext).mockResolvedValue({
      refinedContext: "# CRM Context\nReact + TypeScript + Node.js",
      clarificationQuestions: [],
      isReady: true,
    });

    const onSubmit = vi.fn().mockResolvedValue({
      id: "proj-99",
      name: "CRM App",
      description: "Internal CRM",
      jiraProjectKey: "CRM",
      jiraParentKey: "",
      jiraIssueType: "Task",
      taskLanguage: "pt-BR",
      rootPath: "",
      contextMarkdown: "# CRM Context\nReact + TypeScript + Node.js",
      jiraRules: createDefaultProjectJiraRules(),
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    });
    const onClose = vi.fn();

    render(
      <ProjectModal isOpen={true} onClose={onClose} onSubmit={onSubmit} />,
    );

    await user.type(screen.getByLabelText(/nome do projeto/i), "CRM App");
    await user.type(screen.getByLabelText(/jira project key/i), "crm");
    await user.type(
      screen.getByLabelText(/descrição do projeto/i),
      "Internal CRM built with React and Node.js",
    );

    await user.click(
      screen.getByRole("button", { name: /gerar contexto com ia/i }),
    );

    const contextEditor = await screen.findByLabelText(
      /contexto técnico ativo/i,
    );
    expect(contextEditor).toHaveValue(
      "# CRM Context\nReact + TypeScript + Node.js",
    );

    await user.click(screen.getByRole("button", { name: /salvar projeto/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "CRM App",
        jiraProjectKey: "CRM",
        description: "Internal CRM built with React and Node.js",
        contextMarkdown: "# CRM Context\nReact + TypeScript + Node.js",
      }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
