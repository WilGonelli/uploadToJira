import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TaskRulesEditor } from "./TaskRulesEditor.js";
import { createDefaultTaskRules } from "../../models/Project.js";

describe("TaskRulesEditor", () => {
  it("applies IMPCT preset when the user clicks the preset button", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <TaskRulesEditor
        rules={createDefaultTaskRules()}
        jiraProjectKey="IMPCT"
        onChange={handleChange}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /carregar preset impct/i }),
    );

    expect(handleChange).toHaveBeenCalledTimes(1);
    const updatedRules = handleChange.mock.calls[0][0];
    expect(updatedRules).toHaveLength(4);
    expect(updatedRules[0]).toMatchObject({
      parentKey: "IMPCT-297",
      phase: "3",
      activity: "5",
    });
    expect(updatedRules[1]).toMatchObject({
      parentKey: "IMPCT-120",
      phase: "4",
      activity: "3",
    });
    expect(updatedRules[2]).toMatchObject({
      parentKey: "IMPCT-306",
      phase: "5",
      activity: "4",
    });
    expect(updatedRules[3]).toMatchObject({
      parentKey: "IMPCT-122",
      phase: "",
      activity: "",
      defaultStoryPoints: 0.5,
    });
  });

  it("allows adding a custom rule category for any project", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <TaskRulesEditor
        rules={createDefaultTaskRules("CRM-1")}
        jiraProjectKey="CRM"
        onChange={handleChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: /adicionar regra/i }));

    expect(handleChange).toHaveBeenCalledTimes(1);
    const updatedRules = handleChange.mock.calls[0][0];
    expect(updatedRules).toHaveLength(4);
    expect(updatedRules[3].parentKey).toBe("CRM-");
  });
});
