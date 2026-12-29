import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TaskPlannerView } from "./TaskPlannerView.js";
import {
  Project,
  createDefaultProjectJiraRules,
  createImpctPresetTaskRules,
} from "../models/Project.js";

vi.mock("../api/taskApi.js");

describe("TaskPlannerView", () => {
  const impctProject: Project = {
    id: "proj-impct",
    name: "IMAP",
    description: "IBM Power Migration Assistant",
    jiraProjectKey: "IMPCT",
    jiraParentKey: "IMPCT-297",
    jiraIssueType: "Task",
    taskLanguage: "pt-BR",
    rootPath: "",
    contextMarkdown: "# IMAP Context",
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

  it("generates standard weekly tasks with one click and enables Jira upload", async () => {
    const user = userEvent.setup();

    render(<TaskPlannerView selectedProject={impctProject} />);

    const weeklyButton = screen.getByRole("button", {
      name: /gerar tasks semanais padrão/i,
    });
    await user.click(weeklyButton);

    expect(
      screen.getByRole("heading", { name: /cards de tarefas geradas \(6\)/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /enviar para impct \(6\)/i }),
    ).toBeInTheDocument();
  });
});
