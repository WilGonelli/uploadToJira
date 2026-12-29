import crypto from "crypto";
import { JiraTask } from "../../domain/entities/JiraTask.js";
import {
  Project,
  ProjectTaskRule,
  resolveEffectiveTaskRules,
} from "../../domain/entities/Project.js";
import { IAIService } from "../../domain/services/IAIService.js";
import { IProjectRepository } from "../../domain/repositories/IProjectRepository.js";
import { IHistoricalTaskRepository } from "../../domain/repositories/IHistoricalTaskRepository.js";

/**
 * Input command for planning Jira tasks scoped to a registered project.
 */
export interface PlanTasksCommand {
  projectId: string;
  userPrompt: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds the matching per-project task rule for a given task summary.
 * Evaluates keyword rules first and falls back to the rule flagged `isDefault`.
 */
export function matchProjectTaskRule(
  summary: string,
  rules: ProjectTaskRule[],
): ProjectTaskRule | undefined {
  const normalizedSummary = summary.trim().toLowerCase();

  for (const rule of rules) {
    if (rule.isDefault) continue;
    const keywords = rule.matchKeywords
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length > 0);

    for (const kw of keywords) {
      // Match whole word or common Portuguese/English suffixes without false hits (e.g. "doc" != "docker")
      const pattern = kw.includes(" ")
        ? new RegExp(escapeRegex(kw), "i")
        : new RegExp(`(?:^|[^a-zà-ÿ0-9])${escapeRegex(kw)}(?:$|[^a-zà-ÿ0-9])`, "i");

      if (pattern.test(normalizedSummary)) {
        return rule;
      }
    }
  }

  return rules.find((r) => r.isDefault) ?? rules[0];
}

/**
 * Normalizes AI-generated Jira task attributes strictly using the selected project's
 * own editable `taskRules` (no hardcoded project keys, parents, or team emails).
 */
export function normalizeJiraTaskAttributes(
  task: JiraTask,
  project: Pick<Project, "jiraParentKey" | "jiraRules" | "taskLanguage">,
): JiraTask {
  const rules = resolveEffectiveTaskRules(project);
  const summary = task.summary.trim() || "Untitled Task";
  const matchedRule = matchProjectTaskRule(summary, rules);

  const fallbackParent = (project.jiraParentKey || "").trim().toUpperCase();
  const ruleParent = (matchedRule?.parentKey || fallbackParent)
    .trim()
    .toUpperCase();

  // When a specific keyword rule matched, enforce its exact Parent, Phase, and Activity
  // (including intentionally empty Phase/Activity, e.g., for Training tasks).
  const isSpecificRule = Boolean(matchedRule && !matchedRule.isDefault);

  const parent = isSpecificRule
    ? ruleParent || (task.parent || "").trim().toUpperCase()
    : (task.parent || "").trim().toUpperCase() || ruleParent;

  const phase = isSpecificRule
    ? (matchedRule?.phase ?? "").trim()
    : (task.phase || "").trim() || (matchedRule?.phase ?? "").trim();

  const activity = isSpecificRule
    ? (matchedRule?.activity ?? "").trim()
    : (task.activity || "").trim() || (matchedRule?.activity ?? "").trim();

  const rawSp =
    typeof task.storyPoints === "number" &&
    Number.isFinite(task.storyPoints) &&
    task.storyPoints > 0
      ? task.storyPoints
      : undefined;

  const storyPoints =
    isSpecificRule &&
    typeof matchedRule?.defaultStoryPoints === "number" &&
    matchedRule.defaultStoryPoints > 0
      ? matchedRule.defaultStoryPoints
      : rawSp ?? matchedRule?.defaultStoryPoints ?? project.jiraRules.defaultStoryPoints ?? 2;

  let description = (task.jiraDescription || "").trim();
  let dod = (task.dod || "").trim();

  if (!description && !isSpecificRule) {
    description =
      project.taskLanguage === "en"
        ? `Implement "${summary}" following the project's technical context and architectural guidelines.`
        : `Implementar "${summary}" seguindo o contexto técnico e as diretrizes arquiteturais do projeto.`;
  } else if (!description && matchedRule?.name) {
    // Allow intentionally blank description only if the category has no phase/activity (e.g. Training)
    const isMinimalTrainingCategory =
      !matchedRule.phase &&
      !matchedRule.activity &&
      matchedRule.matchKeywords.some((k) =>
        ["treinamento", "training"].includes(k.toLowerCase()),
      );
    if (!isMinimalTrainingCategory) {
      description =
        project.taskLanguage === "en"
          ? `Execute "${summary}" under category "${matchedRule.name}" following the project context.`
          : `Executar "${summary}" na categoria "${matchedRule.name}" seguindo o contexto do projeto.`;
    }
  }

  if (!dod && description) {
    dod =
      project.taskLanguage === "en"
        ? "1. Implementation matches the agreed scope.\n2. Code quality checks pass cleanly."
        : "1. Implementação atende ao escopo acordado.\n2. Verificações de qualidade executadas sem falhas.";
  }

  return {
    ...task,
    id: task.id || crypto.randomUUID(),
    summary,
    parent,
    phase,
    activity,
    storyPoints,
    assign: (task.assign || "me").trim(),
    jiraDescription: description,
    dod,
    implementation: task.implementation || "",
  };
}

/**
 * Use case that loads a project's AI-generated context, editable routing rules,
 * and task history, then decomposes a requirement into atomic Jira tasks.
 */
export class PlanTasksUseCase {
  constructor(
    private readonly projectRepo: IProjectRepository,
    private readonly historicalRepo: IHistoricalTaskRepository,
    private readonly aiService: IAIService,
  ) {}

  public async execute(command: PlanTasksCommand): Promise<JiraTask[]> {
    const project = await this.projectRepo.findById(command.projectId);
    if (!project) {
      throw new Error(`Project not found with ID: ${command.projectId}`);
    }

    const history = await this.historicalRepo.findByProjectId(
      command.projectId,
    );
    const historicalSummaries = history.map((h) => h.summary);

    const plannedTasks = await this.aiService.planTasks({
      userPrompt: command.userPrompt,
      projectName: project.name,
      jiraProjectKey: project.jiraProjectKey,
      jiraParentKey: project.jiraParentKey,
      projectDescription: project.description,
      projectContextMarkdown: project.contextMarkdown,
      taskLanguage: project.taskLanguage,
      jiraRules: {
        ...project.jiraRules,
        taskRules: resolveEffectiveTaskRules(project),
      },
      historicalTaskSummaries: historicalSummaries,
    });

    return plannedTasks.map((task, index) => ({
      ...normalizeJiraTaskAttributes(task, project),
      number: String(index + 1).padStart(2, "0"),
    }));
  }
}
