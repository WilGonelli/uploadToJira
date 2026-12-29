/**
 * Supported output languages for AI-generated Jira tasks and comments.
 */
export type TaskLanguage = "pt-BR" | "en";

/**
 * Team member profile used by AI planning when assigning tasks.
 */
export interface ProjectTeamMember {
  /** Display label (e.g. "Junior Dev", "Intern") */
  label: string;
  /** Jira identifier, email address, or "me" */
  identifier: string;
  /** Short description of suitable task complexity or specialization */
  role: string;
}

/**
 * Editable per-project task routing rule mapping a task category
 * to its Jira Parent Key, Phase, Activity, and default Story Points.
 */
export interface ProjectTaskRule {
  /** Stable identifier for the rule row */
  id: string;
  /** Human-readable category name (e.g. "Development", "Testing / QA", "Documentation", "Training") */
  name: string;
  /** Target Jira parent/epic issue key for tasks matching this rule (optional) */
  parentKey: string;
  /** Target Jira Phase custom field value (optional) */
  phase: string;
  /** Target Jira Activity custom field value (optional) */
  activity: string;
  /** Optional default Story Points estimate for this category */
  defaultStoryPoints?: number;
  /** Lowercase keywords matched against the task summary to select this rule */
  matchKeywords: string[];
  /** Marks this rule as the fallback for tasks that do not match any keyword rule */
  isDefault?: boolean;
}

/**
 * Per-project Jira mapping and AI task decomposition rules.
 * Replaces any hardcoded project keys or custom field conventions.
 */
export interface ProjectJiraRules {
  /** Default Phase field value for general development tasks */
  defaultPhase?: string;
  /** Default Activity field value for general development tasks */
  defaultActivity?: string;
  /** Default Story Points estimate when unspecified */
  defaultStoryPoints?: number;
  /** Optional parent issue key for development tasks (falls back to jiraParentKey) */
  devParentKey?: string;
  /** Optional parent issue key for dedicated testing/QA tasks */
  testParentKey?: string;
  /** Optional Phase value for testing/QA tasks */
  testPhase?: string;
  /** Optional Activity value for testing/QA tasks */
  testActivity?: string;
  /** Optional parent issue key for dedicated documentation tasks */
  docsParentKey?: string;
  /** Optional Phase value for documentation tasks */
  docsPhase?: string;
  /** Optional Activity value for documentation tasks */
  docsActivity?: string;
  /** Whether AI should separate testing and documentation into dedicated tasks */
  separateTestAndDocsTasks: boolean;
  /** Free-form extra instructions appended to every AI task planning prompt */
  customInstructions?: string;
  /** Optional team roster used for assignee suggestions */
  teamMembers: ProjectTeamMember[];
  /** Fully editable per-category Jira routing rules (Parent, Phase, Activity, SP, keywords) */
  taskRules: ProjectTaskRule[];
}

/**
 * Returns default, clean (project-agnostic) task routing rules for a new project.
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
      matchKeywords: ["test", "tests", "teste", "testes", "vitest", "jest", "coverage", "cobertura", "qa", "stryker"],
    },
    {
      id: "rule-docs",
      name: "Documentação Técnica",
      parentKey: "",
      phase: "",
      activity: "",
      defaultStoryPoints: 1,
      matchKeywords: ["doc", "docs", "readme", "documentação", "documentacao", "documentation", "manual"],
    },
  ];
}

/**
 * Returns default, non-opinionated Jira rules for a new project.
 */
export function createDefaultProjectJiraRules(
  defaultParentKey: string = "",
): ProjectJiraRules {
  return {
    separateTestAndDocsTasks: true,
    teamMembers: [
      {
        label: "Me",
        identifier: "me",
        role: "Default assignee for planned tasks",
      },
    ],
    taskRules: createDefaultTaskRules(defaultParentKey),
  };
}

/**
 * Builds effective per-project task rules from `jiraRules.taskRules`,
 * transparently falling back to legacy flat fields (`devParentKey`, `testParentKey`, `docsParentKey`)
 * when migrating older saved projects.
 */
export function resolveEffectiveTaskRules(
  project: Pick<Project, "jiraParentKey" | "jiraRules">,
): ProjectTaskRule[] {
  const { jiraRules } = project;
  if (Array.isArray(jiraRules.taskRules) && jiraRules.taskRules.length > 0) {
    return jiraRules.taskRules;
  }

  const devParent = (jiraRules.devParentKey || project.jiraParentKey || "")
    .trim()
    .toUpperCase();

  const rules: ProjectTaskRule[] = [
    {
      id: "rule-dev",
      name: "Desenvolvimento",
      parentKey: devParent,
      phase: jiraRules.defaultPhase || "",
      activity: jiraRules.defaultActivity || "",
      defaultStoryPoints: jiraRules.defaultStoryPoints || 2,
      matchKeywords: [],
      isDefault: true,
    },
  ];

  if (
    jiraRules.separateTestAndDocsTasks ||
    jiraRules.testParentKey ||
    jiraRules.testPhase ||
    jiraRules.testActivity
  ) {
    rules.push({
      id: "rule-tests",
      name: "Testes / QA",
      parentKey: (jiraRules.testParentKey || devParent).trim().toUpperCase(),
      phase: jiraRules.testPhase ?? jiraRules.defaultPhase ?? "",
      activity: jiraRules.testActivity ?? jiraRules.defaultActivity ?? "",
      defaultStoryPoints: 1,
      matchKeywords: ["test", "tests", "teste", "testes", "vitest", "jest", "coverage", "cobertura", "qa", "stryker"],
    });
  }

  if (
    jiraRules.separateTestAndDocsTasks ||
    jiraRules.docsParentKey ||
    jiraRules.docsPhase ||
    jiraRules.docsActivity
  ) {
    rules.push({
      id: "rule-docs",
      name: "Documentação Técnica",
      parentKey: (jiraRules.docsParentKey || devParent).trim().toUpperCase(),
      phase: jiraRules.docsPhase ?? jiraRules.defaultPhase ?? "",
      activity: jiraRules.docsActivity ?? jiraRules.defaultActivity ?? "",
      defaultStoryPoints: 1,
      matchKeywords: ["doc", "docs", "readme", "documentação", "documentacao", "documentation", "manual"],
    });
  }

  return rules;
}

/**
 * Domain entity representing a software project workspace with Jira mapping
 * and AI-generated technical context.
 */
export interface Project {
  /** Unique project identifier (UUID) */
  id: string;
  /** Human-readable project name (e.g. "Customer Portal Migrations") */
  name: string;
  /** Initial natural-language description provided by the user */
  description: string;
  /** Jira Project Key (e.g. "PROJ", "IMPCT") */
  jiraProjectKey: string;
  /** Default parent issue or epic key (optional, e.g. "PROJ-100") */
  jiraParentKey: string;
  /** Default Jira issue type name (e.g. "Task", "Story") */
  jiraIssueType: string;
  /** Output language for AI-generated tasks and comments */
  taskLanguage: TaskLanguage;
  /** Relative or absolute root directory inside the workspace */
  rootPath: string;
  /** AI-generated or manually curated technical context markdown */
  contextMarkdown: string;
  /** Per-project Jira metadata and task decomposition rules */
  jiraRules: ProjectJiraRules;
  /** ISO timestamp when the project was registered */
  createdAt: string;
  /** ISO timestamp when the project was last updated */
  updatedAt: string;
}

/**
 * Minimal Jira project summary returned from Jira Cloud discovery API.
 */
export interface JiraProjectSummary {
  /** Jira project numeric ID */
  id: string;
  /** Jira project key (e.g. "PROJ") */
  key: string;
  /** Jira project display name */
  name: string;
  /** Optional project type key (e.g. "software") */
  projectTypeKey?: string;
}

/**
 * Data required to create a new project.
 */
export interface CreateProjectInput {
  name: string;
  description?: string;
  jiraProjectKey: string;
  jiraParentKey?: string;
  jiraIssueType?: string;
  taskLanguage?: TaskLanguage;
  rootPath?: string;
  contextMarkdown?: string;
  jiraRules?: Partial<ProjectJiraRules>;
}

/**
 * Data accepted when updating an existing project.
 */
export type UpdateProjectInput = Partial<CreateProjectInput>;
