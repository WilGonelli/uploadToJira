import { z } from "zod";

const teamMemberSchema = z.object({
  label: z.string().trim().min(1).max(80),
  identifier: z.string().trim().min(1).max(160),
  role: z.string().trim().max(300).default(""),
});

export const projectTaskRuleSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1, "Rule name is required").max(80),
  parentKey: z
    .string()
    .trim()
    .max(40)
    .default("")
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => v === "" || /^[A-Z][A-Z0-9_]*-\d+$/.test(v),
      "Rule parentKey must be empty or match KEY-123 format.",
    ),
  phase: z.string().trim().max(80).default(""),
  activity: z.string().trim().max(80).default(""),
  defaultStoryPoints: z.number().finite().min(0).max(100).optional(),
  matchKeywords: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  isDefault: z.boolean().optional(),
});

export const projectJiraRulesSchema = z.object({
  defaultPhase: z.string().trim().max(80).optional(),
  defaultActivity: z.string().trim().max(80).optional(),
  defaultStoryPoints: z.number().finite().positive().max(100).optional(),
  devParentKey: z.string().trim().max(40).optional(),
  testParentKey: z.string().trim().max(40).optional(),
  testPhase: z.string().trim().max(80).optional(),
  testActivity: z.string().trim().max(80).optional(),
  docsParentKey: z.string().trim().max(40).optional(),
  docsPhase: z.string().trim().max(80).optional(),
  docsActivity: z.string().trim().max(80).optional(),
  separateTestAndDocsTasks: z.boolean().optional(),
  customInstructions: z.string().trim().max(4000).optional(),
  teamMembers: z.array(teamMemberSchema).max(30).optional(),
  taskRules: z.array(projectTaskRuleSchema).max(20).optional(),
});

export const taskLanguageSchema = z.enum(["pt-BR", "en"]);

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(120),
  description: z.string().trim().max(8000).optional().default(""),
  jiraProjectKey: z
    .string()
    .trim()
    .min(1, "Jira Project Key is required")
    .max(30)
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^[A-Z][A-Z0-9_]*$/.test(v),
      "Jira Project Key must use uppercase letters, digits, or underscores (e.g. PROJ).",
    ),
  jiraParentKey: z
    .string()
    .trim()
    .max(40)
    .optional()
    .default("")
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => v === "" || /^[A-Z][A-Z0-9_]*-\d+$/.test(v),
      "Jira Parent Key must be empty or match KEY-123 format.",
    ),
  jiraIssueType: z.string().trim().min(1).max(60).optional().default("Task"),
  taskLanguage: taskLanguageSchema.optional().default("pt-BR"),
  rootPath: z.string().trim().max(500).optional().default(""),
  contextMarkdown: z.string().max(40000).optional().default(""),
  jiraRules: projectJiraRulesSchema.optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(8000).optional(),
  jiraProjectKey: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^[A-Z][A-Z0-9_]*$/.test(v),
      "Jira Project Key must use uppercase letters, digits, or underscores (e.g. PROJ).",
    )
    .optional(),
  jiraParentKey: z
    .string()
    .trim()
    .max(40)
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => v === "" || /^[A-Z][A-Z0-9_]*-\d+$/.test(v),
      "Jira Parent Key must be empty or match KEY-123 format.",
    )
    .optional(),
  jiraIssueType: z.string().trim().min(1).max(60).optional(),
  taskLanguage: taskLanguageSchema.optional(),
  rootPath: z.string().trim().max(500).optional(),
  contextMarkdown: z.string().max(40000).optional(),
  jiraRules: projectJiraRulesSchema.optional(),
});

export const generateContextSchema = z.object({
  projectName: z.string().trim().max(120).optional(),
  jiraProjectKey: z.string().trim().max(30).optional(),
  description: z.string().trim().max(8000).optional(),
  manualContext: z.string().trim().max(12000).optional(),
  rootPath: z.string().trim().max(500).optional(),
  taskLanguage: taskLanguageSchema.optional().default("pt-BR"),
  existingContext: z.string().max(40000).optional(),
  clarificationAnswers: z.string().trim().max(8000).optional(),
});

export const jiraTaskSchema = z.object({
  id: z.string().optional(),
  number: z.string().default("01"),
  summary: z.string().trim().min(1, "Task summary is required"),
  status: z.string().default("OPEN"),
  parent: z.string().optional().default(""),
  storyPoints: z.number().finite().min(0).max(100).default(1),
  phase: z.string().optional().default(""),
  activity: z.string().optional().default(""),
  assign: z.string().optional().default("me"),
  priority: z.string().optional(),
  component: z.string().optional(),
  targetFiles: z.string().optional(),
  jiraDescription: z.string().optional().default(""),
  dod: z.string().optional().default(""),
  implementation: z.string().optional().default(""),
  jiraIssueKey: z.string().optional(),
  jiraIssueUrl: z.string().optional(),
});

export const planTasksSchema = z.object({
  projectId: z.string().trim().min(1, "projectId is required"),
  userPrompt: z.string().trim().min(1, "userPrompt is required").max(8000),
});

export const uploadTasksSchema = z.object({
  projectId: z.string().trim().min(1, "projectId is required"),
  tasks: z.array(jiraTaskSchema).min(1, "At least one task is required"),
});

export const generateCommentSchema = z.object({
  projectId: z.string().trim().optional(),
  issueKey: z.string().trim().min(1, "issueKey is required"),
  summary: z.string().trim().min(1, "summary is required"),
  jiraDescription: z.string().optional(),
  dod: z.string().optional(),
  rootPath: z.string().optional(),
  keywords: z.array(z.string()).optional(),
});

export const uploadCommentSchema = z.object({
  issueKey: z.string().trim().min(1, "issueKey is required"),
  commentMarkdown: z.string().trim().min(1, "commentMarkdown is required"),
});

/**
 * Formats Zod validation issues into a single readable error string.
 */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) =>
      issue.path.length > 0
        ? `${issue.path.join(".")}: ${issue.message}`
        : issue.message,
    )
    .join("; ");
}
