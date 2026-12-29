/**
 * Supported output languages for AI-generated Jira tasks and comments.
 */
export type TaskLanguage = "pt-BR" | "en";

/**
 * Team member profile used by AI planning when suggesting assignees.
 */
export interface ProjectTeamMember {
  label: string;
  identifier: string;
  role: string;
}

/**
 * Editable per-project task routing rule mapping a task category
 * to its Jira Parent Key, Phase, Activity, and default Story Points.
 */
export interface ProjectTaskRule {
  id: string;
  name: string;
  parentKey: string;
  phase: string;
  activity: string;
  defaultStoryPoints?: number;
  matchKeywords: string[];
  isDefault?: boolean;
}

/**
 * Per-project Jira mapping and task decomposition rules.
 */
export interface ProjectJiraRules {
  defaultPhase?: string;
  defaultActivity?: string;
  defaultStoryPoints?: number;
  devParentKey?: string;
  testParentKey?: string;
  testPhase?: string;
  testActivity?: string;
  docsParentKey?: string;
  docsPhase?: string;
  docsActivity?: string;
  separateTestAndDocsTasks: boolean;
  customInstructions?: string;
  teamMembers: ProjectTeamMember[];
  taskRules: ProjectTaskRule[];
}

/**
 * Returns clean, project-agnostic default routing rules for a new project.
 */
export function createDefaultTaskRules(
  defaultParentKey: string = "",
): ProjectTaskRule[] {
  return [
    {
      id: "rule-dev",
      name: "Desenvolvimento",
      parentKey: defaultParentKey.trim().toUpperCase(),
      phase: "",
      activity: "",
      defaultStoryPoints: 2,
      matchKeywords: [],
      isDefault: true,
    },
    {
      id: "rule-tests",
      name: "Testes / QA",
      parentKey: "",
      phase: "",
      activity: "",
      defaultStoryPoints: 1,
      matchKeywords: [
        "test",
        "tests",
        "teste",
        "testes",
        "vitest",
        "jest",
        "coverage",
        "cobertura",
        "qa",
        "stryker",
      ],
    },
    {
      id: "rule-docs",
      name: "Documentação Técnica",
      parentKey: "",
      phase: "",
      activity: "",
      defaultStoryPoints: 1,
      matchKeywords: [
        "doc",
        "docs",
        "readme",
        "documentação",
        "documentacao",
        "documentation",
        "manual",
      ],
    },
  ];
}

/**
 * Optional preset containing the standard IMPCT routing rules.
 * Applied only when explicitly chosen by the user for an IMPCT project.
 */
export function createImpctPresetTaskRules(): ProjectTaskRule[] {
  return [
    {
      id: "rule-dev",
      name: "Desenvolvimento",
      parentKey: "IMPCT-297",
      phase: "3",
      activity: "5",
      defaultStoryPoints: 2,
      matchKeywords: [],
      isDefault: true,
    },
    {
      id: "rule-tests",
      name: "Testes / QA",
      parentKey: "IMPCT-120",
      phase: "4",
      activity: "3",
      defaultStoryPoints: 1,
      matchKeywords: [
        "test",
        "tests",
        "teste",
        "testes",
        "vitest",
        "jest",
        "coverage",
        "cobertura",
        "qa",
        "stryker",
      ],
    },
    {
      id: "rule-docs",
      name: "Documentação Técnica",
      parentKey: "IMPCT-306",
      phase: "5",
      activity: "4",
      defaultStoryPoints: 1,
      matchKeywords: [
        "doc",
        "docs",
        "readme",
        "documentação",
        "documentacao",
        "documentation",
        "manual",
      ],
    },
    {
      id: "rule-training",
      name: "Treinamento Semanal",
      parentKey: "IMPCT-122",
      phase: "",
      activity: "",
      defaultStoryPoints: 0.5,
      matchKeywords: ["treinamento", "training"],
    },
  ];
}

/**
 * Creates a clean default Jira rule configuration for new projects.
 */
export function createDefaultProjectJiraRules(
  defaultParentKey: string = "",
): ProjectJiraRules {
  return {
    separateTestAndDocsTasks: true,
    teamMembers: [
      {
        label: "Eu (Padrão)",
        identifier: "me",
        role: "Responsável padrão pelas tarefas planejadas",
      },
    ],
    taskRules: createDefaultTaskRules(defaultParentKey),
  };
}

/**
 * Resolves the effective task rules for a project, upgrading legacy flat fields
 * seamlessly when `taskRules` is empty.
 */
export function resolveEffectiveTaskRules(
  project: Pick<Project, "jiraParentKey" | "jiraRules">,
): ProjectTaskRule[] {
  if (
    Array.isArray(project.jiraRules?.taskRules) &&
    project.jiraRules.taskRules.length > 0
  ) {
    return project.jiraRules.taskRules;
  }
  return createDefaultTaskRules(project.jiraParentKey);
}

/**
 * Domain entity representing a registered project workspace.
 */
export interface Project {
  id: string;
  name: string;
  description: string;
  jiraProjectKey: string;
  jiraParentKey: string;
  jiraIssueType: string;
  taskLanguage: TaskLanguage;
  rootPath: string;
  contextMarkdown: string;
  jiraRules: ProjectJiraRules;
  createdAt: string;
  updatedAt: string;
}

/**
 * Minimal Jira project metadata returned from Jira Cloud discovery API.
 */
export interface JiraProjectSummary {
  id: string;
  key: string;
  name: string;
  projectTypeKey?: string;
}

/**
 * Result returned when AI generates or refines a project context document.
 */
export interface GeneratedContextResult {
  refinedContext: string;
  clarificationQuestions: string[];
  isReady: boolean;
}

/**
 * Payload accepted when creating a new project.
 */
export interface CreateProjectInput {
  name: string;
  description: string;
  jiraProjectKey: string;
  jiraParentKey: string;
  jiraIssueType: string;
  taskLanguage: TaskLanguage;
  rootPath: string;
  contextMarkdown: string;
  jiraRules: ProjectJiraRules;
}

/**
 * Payload accepted when updating an existing project.
 */
export type UpdateProjectInput = Partial<CreateProjectInput>;

/**
 * Validates Jira Project Key format (e.g. "PROJ", "IMPCT").
 */
export function isValidJiraProjectKey(value: string): boolean {
  return /^[A-Z][A-Z0-9_]*$/.test(value.trim().toUpperCase());
}

/**
 * Validates Jira Issue Key format (e.g. "PROJ-123").
 */
export function isValidJiraIssueKey(value: string): boolean {
  const trimmed = value.trim().toUpperCase();
  return trimmed === "" || /^[A-Z][A-Z0-9_]*-\d+$/.test(trimmed);
}
