import { Project, resolveEffectiveTaskRules } from "./Project.js";

/**
 * Represents a planned or Jira-loaded task.
 */
export interface JiraTask {
  id?: string;
  number: string;
  summary: string;
  status: "OPEN" | "DONE" | string;
  parent: string;
  storyPoints: number;
  phase: string;
  activity: string;
  assign: string;
  priority?: string;
  component?: string;
  targetFiles?: string;
  jiraDescription: string;
  dod: string;
  implementation: string;
  jiraIssueKey?: string;
  jiraIssueUrl?: string;
}

/**
 * Builds standard weekly training tasks (Weeks 1 to 3) using the active project's
 * training routing rule and configured team members without calling the AI API.
 */
export function buildWeeklyTrainingTasks(
  project: Project,
  existingCount: number = 0,
  idFactory: () => string = () =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `weekly-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
): JiraTask[] {
  const rules = resolveEffectiveTaskRules(project);
  const trainingRule = rules.find((rule) => {
    const nameLower = rule.name.toLowerCase();
    return (
      nameLower.includes("treinamento") ||
      nameLower.includes("training") ||
      rule.matchKeywords.some((keyword) => {
        const normalizedKeyword = keyword.trim().toLowerCase();
        return (
          normalizedKeyword === "treinamento" ||
          normalizedKeyword === "training"
        );
      })
    );
  });

  const assignees = Array.from(
    new Set(
      (project.jiraRules?.teamMembers || [])
        .map((member) => member.identifier.trim())
        .filter((identifier) => identifier.length > 0),
    ),
  ).filter(
    (identifier, index, all) =>
      all.findIndex(
        (candidate) => candidate.toLowerCase() === identifier.toLowerCase(),
      ) === index,
  );

  if (assignees.length === 0) {
    assignees.push("me");
  }

  const isEnglish = project.taskLanguage === "en";
  const tasks: JiraTask[] = [];
  let sequence = existingCount;

  for (const assignee of assignees) {
    for (const week of [1, 2, 3]) {
      sequence += 1;
      const summary = isEnglish
        ? `Weekly training - Week ${week}`
        : `Treinamento semanal - Semana ${week}`;

      tasks.push({
        id: idFactory(),
        number: String(sequence).padStart(2, "0"),
        summary,
        status: "OPEN",
        parent: trainingRule?.parentKey || project.jiraParentKey || "",
        storyPoints:
          typeof trainingRule?.defaultStoryPoints === "number"
            ? trainingRule.defaultStoryPoints
            : 0.5,
        phase: trainingRule?.phase || project.jiraRules?.defaultPhase || "",
        activity:
          trainingRule?.activity || project.jiraRules?.defaultActivity || "",
        assign: assignee,
        jiraDescription: isEnglish
          ? `Prepare and participate in the weekly training for week ${week}.`
          : `Preparar e participar do treinamento semanal da semana ${week}.`,
        dod: isEnglish
          ? "1. Training material prepared\n2. Session completed\n3. Learning points shared"
          : "1. Material de treinamento preparado\n2. Sessão realizada\n3. Aprendizados compartilhados",
        implementation: "",
      });
    }
  }

  return tasks;
}

/**
 * Failure detail for an individual task during batch upload.
 */
export interface TaskUploadFailure {
  task: JiraTask;
  error: string;
}

/**
 * Result returned after batch uploading tasks to Jira.
 */
export interface TaskUploadResult {
  projectKey: string;
  totalTasks: number;
  successfulTasks: JiraTask[];
  failedTasks: TaskUploadFailure[];
  isDryRun: boolean;
}
