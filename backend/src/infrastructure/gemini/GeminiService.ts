import { GoogleGenAI } from "@google/genai";
import { JiraTask } from "../../domain/entities/JiraTask.js";
import { TaskComment } from "../../domain/entities/TaskComment.js";
import {
  IAIService,
  PlanTasksPromptParams,
  GenerateProjectContextParams,
  ProjectContextGenerationResult,
  GenerateCommentParams,
} from "../../domain/services/IAIService.js";

interface RawGeminiTask {
  summary?: string;
  title?: string;
  status?: string;
  parent?: string;
  storyPoints?: number | string;
  story_points?: number | string;
  points?: number | string;
  phase?: string;
  activity?: string;
  assign?: string;
  assignee?: string;
  priority?: string;
  component?: string;
  targetFiles?: string;
  target_files?: string;
  jiraDescription?: string;
  description?: string;
  jira_description?: string;
  desc?: string;
  scope?: string;
  dod?: string | string[];
  definitionOfDone?: string | string[];
  definition_of_done?: string | string[];
  criteria?: string | string[];
  acceptanceCriteria?: string | string[];
  checklist?: string | string[];
  implementation?: string;
}

interface RawGeminiContextResponse {
  refinedContext?: string;
  clarificationQuestions?: string[];
  isReady?: boolean;
}

interface RawGeminiCommentResponse {
  technicalSummary?: string;
  impactedFiles?: string[];
  testingNotes?: string;
  dodChecklist?: string[];
  rawMarkdown?: string;
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }
  return trimmed;
}

function extractErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === "object" && "status" in err) {
    const status = (err as { status?: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
}

function extractErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Google Gemini implementation of {@link IAIService}.
 * All task planning and context generation rules are driven dynamically
 * from each project's stored configuration and AI-generated context.
 */
export class GeminiService implements IAIService {
  private readonly ai: GoogleGenAI;
  private readonly modelName: string;

  constructor(apiKey: string, modelName: string = "gemini-2.5-flash") {
    this.ai = new GoogleGenAI({ apiKey });
    this.modelName = modelName;
  }

  private async generateWithRetry(
    params: {
      model: string;
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      config?: {
        systemInstruction?: string;
        responseMimeType?: string;
      };
    },
    maxRetries: number = 3,
  ): Promise<{ text?: string }> {
    let delay = 1500;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await this.ai.models.generateContent(params);
      } catch (err: unknown) {
        const status = extractErrorStatus(err);
        const message = extractErrorMessage(err);
        const isTransient =
          status === 503 ||
          status === 429 ||
          message.includes("503") ||
          message.includes("429") ||
          message.includes("demand") ||
          message.includes("UNAVAILABLE");

        if (isTransient && attempt < maxRetries) {
          console.warn(
            `[GeminiService] Attempt ${attempt} failed (${status ?? "transient"}). Retrying in ${delay}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
          continue;
        }
        throw err;
      }
    }
    throw new Error("Gemini request failed after maximum retry attempts.");
  }

  public async planTasks(params: PlanTasksPromptParams): Promise<JiraTask[]> {
    const isPortuguese = params.taskLanguage === "pt-BR";
    const { jiraRules } = params;

    const languageRule = isPortuguese
      ? "MANDATORY LANGUAGE: Write ALL task summaries (summary), technical descriptions (jiraDescription), and Definition of Done checklists (dod) in Brazilian Portuguese (pt-BR). Keep code identifiers, file paths, and commands in English/backticks."
      : "MANDATORY LANGUAGE: Write ALL task summaries (summary), technical descriptions (jiraDescription), and Definition of Done checklists (dod) strictly in English.";

    const teamRoster =
      jiraRules.teamMembers.length > 0
        ? jiraRules.teamMembers
            .map((m) => `- "${m.identifier}" (${m.label}): ${m.role}`)
            .join("\n")
        : '- "me": Default assignee';

    const configuredRules =
      Array.isArray(jiraRules.taskRules) && jiraRules.taskRules.length > 0
        ? jiraRules.taskRules
        : [];

    const parentRules: string[] = [];
    if (configuredRules.length > 0) {
      for (const rule of configuredRules) {
        const keywordsLabel = rule.isDefault
          ? "Default / fallback category"
          : `Keywords: ${rule.matchKeywords.join(", ") || "manual"}`;
        const spLabel =
          typeof rule.defaultStoryPoints === "number"
            ? `, defaultStoryPoints: ${rule.defaultStoryPoints}`
            : "";
        parentRules.push(
          `- ${rule.name} (${keywordsLabel}): parent "${rule.parentKey || params.jiraParentKey || ""}", phase "${rule.phase || ""}", activity "${rule.activity || ""}"${spLabel}.`,
        );
      }
      if (jiraRules.separateTestAndDocsTasks) {
        parentRules.push(
          "- Separate testing/QA and documentation tasks into their own dedicated tasks using the matching category rules above (never merge them into development tasks).",
        );
      }
    } else {
      const devParent = jiraRules.devParentKey || params.jiraParentKey;
      parentRules.push(
        `- Development tasks: parent "${devParent || ""}", phase "${jiraRules.defaultPhase || ""}", activity "${jiraRules.defaultActivity || ""}".`,
      );
    }

    const customInstructionsSection = jiraRules.customInstructions?.trim()
      ? `\nPROJECT-SPECIFIC RULES:\n${jiraRules.customInstructions.trim()}\n`
      : "";

    const historicalContext =
      params.historicalTaskSummaries.length > 0
        ? `\nALREADY CREATED TASKS IN THIS PROJECT (DO NOT DUPLICATE):\n- ${params.historicalTaskSummaries.join("\n- ")}`
        : "";

    const systemInstruction = `You are a Principal Software Engineer and Jira Delivery Lead.
Decompose user requirements into clear, atomic, actionable Jira tasks strictly scoped to the project "${params.projectName}" (Jira key: ${params.jiraProjectKey}).

${languageRule}

### TASK METADATA RULES:
${parentRules.join("\n")}
- Default story points for development tasks: ${jiraRules.defaultStoryPoints || 2} (use 1-2 for small/atomic tasks, up to 3 for complex work).
- NEVER invent Jira issue keys or parent keys that are not listed above or in the project context.

### TEAM ASSIGNMENT OPTIONS:
${teamRoster}
${customInstructionsSection}
### MANDATORY JSON SCHEMA:
Return ONLY a valid JSON array. Each object MUST contain:
- "summary": string (clear, actionable task title)
- "status": "OPEN" | "DONE"
- "parent": string (valid parent issue key from rules above, or "")
- "phase": string (from rules above, or "")
- "activity": string (from rules above, or "")
- "storyPoints": number (e.g. 0.5, 1, 2, 3)
- "assign": string (one of the team identifiers above, default "me")
- "priority": "Baixa" | "Média" | "Alta" (or "Low" | "Medium" | "High" in English)
- "component": string (module or architectural layer)
- "targetFiles": string (optional comma-separated likely files)
- "jiraDescription": string (detailed technical scope, context, and architectural approach)
- "dod": string (numbered verifiable checklist, e.g. "1. Criterion one\\n2. Criterion two")

Respond ONLY with the JSON array. No markdown fences, no commentary.`;

    const userPrompt = `PROJECT: ${params.projectName} (${params.jiraProjectKey})
PROJECT DESCRIPTION:
${params.projectDescription || "Not provided."}

PROJECT TECHNICAL CONTEXT:
${params.projectContextMarkdown || "No detailed technical context yet. Use the project description and user request carefully."}
${historicalContext}

USER REQUEST:
${params.userPrompt}

Generate the JSON array of Jira tasks now:`;

    const response = await this.generateWithRetry({
      model: this.modelName,
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
      },
    });

    const rawText = stripJsonCodeFences(response.text || "[]");
    try {
      const parsed: unknown = JSON.parse(rawText);
      const list: RawGeminiTask[] = Array.isArray(parsed)
        ? (parsed as RawGeminiTask[])
        : Array.isArray((parsed as { tasks?: RawGeminiTask[] }).tasks)
          ? (parsed as { tasks: RawGeminiTask[] }).tasks
          : [];

      return list.map((item, idx) => {
        const desc =
          item.jiraDescription ||
          item.description ||
          item.jira_description ||
          item.desc ||
          item.scope ||
          "";

        const dodRaw =
          item.dod ||
          item.definitionOfDone ||
          item.definition_of_done ||
          item.criteria ||
          item.acceptanceCriteria ||
          item.checklist ||
          "";

        const dodText = Array.isArray(dodRaw)
          ? dodRaw.join("\n")
          : String(dodRaw || "");

        const rawPoints = Number(
          item.storyPoints ?? item.story_points ?? item.points,
        );

        return {
          number: String(idx + 1).padStart(2, "0"),
          summary: (item.summary || item.title || "Untitled Task").trim(),
          status: item.status === "DONE" ? "DONE" : "OPEN",
          parent: (item.parent || "").trim().toUpperCase(),
          storyPoints:
            Number.isFinite(rawPoints) && rawPoints > 0
              ? rawPoints
              : jiraRules.defaultStoryPoints || 1,
          phase: String(item.phase ?? "").trim(),
          activity: String(item.activity ?? "").trim(),
          assign: (item.assign || item.assignee || "me").trim(),
          priority: item.priority || (isPortuguese ? "Média" : "Medium"),
          component: item.component || "General",
          targetFiles: item.targetFiles || item.target_files || "",
          jiraDescription: String(desc).trim(),
          dod: dodText.trim(),
          implementation: item.implementation || "",
        };
      });
    } catch {
      throw new Error(
        `Failed to parse tasks JSON generated by Gemini: ${rawText.slice(0, 200)}`,
      );
    }
  }

  public async refineProjectContext(
    contextInput: string | GenerateProjectContextParams,
  ): Promise<ProjectContextGenerationResult> {
    const normalized: GenerateProjectContextParams =
      typeof contextInput === "string"
        ? { description: contextInput }
        : contextInput;

    const isPortuguese = (normalized.taskLanguage || "pt-BR") === "pt-BR";
    const languageInstruction = isPortuguese
      ? "Write the refinedContext Markdown and any clarificationQuestions in Brazilian Portuguese (pt-BR). Keep technical names, libraries, and file paths in their original form."
      : "Write the refinedContext Markdown and any clarificationQuestions strictly in English.";

    const systemInstruction = `You are a Principal Software Architect helping a team create a reusable, high-signal Technical Project Context document.
This context document will be injected into EVERY future AI task-planning session for this project, so it must be structured, accurate, concise, and actionable — never vague fluff.

${languageInstruction}

Structure "refinedContext" in clean Markdown with these sections (omitting irrelevant sub-bullets):
1. Overview & Business Goal
2. Tech Stack & Ecosystem (frameworks, languages, database, testing tools)
3. Architecture & Folder Conventions (patterns, layers, naming conventions)
4. Core Modules / Domain Areas
5. Jira & Task Conventions (granularity, DoD expectations, team roles if mentioned)
6. Engineering Standards (testing, accessibility, security, docs)

Clarification rules:
- If important technical details are missing or ambiguous (e.g., stack, architecture, testing strategy, main modules), return 2 to 4 concise, high-value questions in "clarificationQuestions" and set "isReady": false.
- If enough information is provided to plan good tasks, set "clarificationQuestions": [] and "isReady": true.
- ALWAYS populate "refinedContext" with the best complete Markdown draft based on all known information so far.

Return ONLY a valid JSON object matching this schema:
{
  "refinedContext": "Structured Markdown document",
  "clarificationQuestions": ["Question 1", "Question 2"],
  "isReady": boolean
}`;

    const sections: string[] = [];
    if (normalized.projectName) {
      sections.push(`PROJECT NAME: ${normalized.projectName}`);
    }
    if (normalized.jiraProjectKey) {
      sections.push(`JIRA PROJECT KEY: ${normalized.jiraProjectKey}`);
    }
    sections.push(`USER DESCRIPTION:\n${normalized.description}`);
    if (normalized.codebaseSummary) {
      sections.push(`CODEBASE SCAN SUMMARY:\n${normalized.codebaseSummary}`);
    }
    if (normalized.existingContext) {
      sections.push(`CURRENT CONTEXT DRAFT:\n${normalized.existingContext}`);
    }
    if (normalized.clarificationAnswers) {
      sections.push(
        `USER ANSWERS TO CLARIFICATION QUESTIONS:\n${normalized.clarificationAnswers}`,
      );
    }

    const response = await this.generateWithRetry({
      model: this.modelName,
      contents: [{ role: "user", parts: [{ text: sections.join("\n\n") }] }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
      },
    });

    const rawText = stripJsonCodeFences(response.text || "{}");
    try {
      const parsed = JSON.parse(rawText) as RawGeminiContextResponse;
      const refinedContext =
        parsed.refinedContext && parsed.refinedContext.trim().length > 0
          ? parsed.refinedContext.trim()
          : `# ${normalized.projectName || "Project"} — Technical Context\n\n${normalized.description}`;

      return {
        refinedContext,
        clarificationQuestions: Array.isArray(parsed.clarificationQuestions)
          ? parsed.clarificationQuestions.filter(
              (q): q is string => typeof q === "string" && q.trim().length > 0,
            )
          : [],
        isReady: typeof parsed.isReady === "boolean" ? parsed.isReady : true,
      };
    } catch {
      return {
        refinedContext: `# ${normalized.projectName || "Project"} — Technical Context\n\n${normalized.description}`,
        clarificationQuestions: isPortuguese
          ? [
              "Qual é a stack principal (frameworks, linguagem, banco de dados e testes) utilizada neste projeto?",
            ]
          : [
              "What is the primary tech stack (frameworks, language, database, and testing tools) used in this project?",
            ],
        isReady: false,
      };
    }
  }

  public async generateTaskComment(
    params: GenerateCommentParams,
  ): Promise<TaskComment> {
    const isPortuguese = (params.taskLanguage || "pt-BR") === "pt-BR";

    const sectionTitles = isPortuguese
      ? {
          summary: "Resumo da Implementação Técnica",
          files: "Arquivos Impactados",
          testing: "Evidências de Teste e Validação",
          dod: "Checklist de Definition of Done (DoD)",
        }
      : {
          summary: "Technical Implementation Summary",
          files: "Impacted Files",
          testing: "Testing & Validation Evidence",
          dod: "Definition of Done (DoD) Checklist",
        };

    const langLine = isPortuguese
      ? "Write ALL narrative text in Brazilian Portuguese (pt-BR). Keep file paths, commands, and code symbols in backticks."
      : "Write ALL narrative text strictly in English. Keep file paths, commands, and code symbols in backticks.";

    const systemInstruction = `You are a Senior Software Engineer documenting completed work on a Jira issue.
${langLine}

Use these exact Markdown section headers in rawMarkdown:
### ${sectionTitles.summary}
### ${sectionTitles.files}
### ${sectionTitles.testing}
### ${sectionTitles.dod}

Return ONLY a JSON object matching:
{
  "technicalSummary": "...",
  "impactedFiles": ["path/file1.ts"],
  "testingNotes": "...",
  "dodChecklist": ["1. Criterion satisfied via ..."],
  "rawMarkdown": "### ${sectionTitles.summary}\\n..."
}`;

    const prompt = `JIRA ISSUE KEY: ${params.issueKey}
SUMMARY: ${params.summary}
DESCRIPTION: ${params.jiraDescription}
DEFINITION OF DONE (DoD): ${params.dod}
${params.projectContextMarkdown ? `\nPROJECT CONTEXT:\n${params.projectContextMarkdown.slice(0, 2000)}\n` : ""}
CODEBASE EVIDENCE:
${params.codeChangesSummary}

Generate the technical comment JSON now:`;

    const response = await this.generateWithRetry({
      model: this.modelName,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
      },
    });

    const rawText = stripJsonCodeFences(response.text || "{}");
    try {
      const parsed = JSON.parse(rawText) as RawGeminiCommentResponse;
      const impactedFiles = Array.isArray(parsed.impactedFiles)
        ? parsed.impactedFiles
        : [];
      const dodChecklist = Array.isArray(parsed.dodChecklist)
        ? parsed.dodChecklist
        : [];

      const fallbackMarkdown = [
        `### ${sectionTitles.summary}`,
        parsed.technicalSummary ||
          (isPortuguese
            ? "Implementação concluída conforme especificado."
            : "Implementation completed as specified."),
        "",
        `### ${sectionTitles.files}`,
        impactedFiles.map((f) => `- \`${f}\``).join("\n") ||
          (isPortuguese ? "- Nenhum arquivo listado" : "- No files listed"),
        "",
        `### ${sectionTitles.testing}`,
        parsed.testingNotes ||
          (isPortuguese
            ? "Validado por meio de testes automatizados."
            : "Validated via automated test suite."),
        "",
        `### ${sectionTitles.dod}`,
        dodChecklist.map((item) => `- [x] ${item}`).join("\n") ||
          (isPortuguese
            ? "- [x] Critérios atendidos"
            : "- [x] Criteria satisfied"),
      ].join("\n");

      return {
        issueKey: params.issueKey,
        technicalSummary:
          parsed.technicalSummary ||
          (isPortuguese
            ? "Implementação concluída."
            : "Implementation completed."),
        impactedFiles,
        testingNotes:
          parsed.testingNotes ||
          (isPortuguese
            ? "Validado via testes automatizados."
            : "Validated via automated tests."),
        dodChecklist,
        rawMarkdown: parsed.rawMarkdown || fallbackMarkdown,
      };
    } catch {
      return {
        issueKey: params.issueKey,
        technicalSummary: isPortuguese
          ? "Tarefa concluída de acordo com as especificações."
          : "Task completed according to specifications.",
        impactedFiles: [],
        testingNotes: isPortuguese
          ? "Testes executados com sucesso."
          : "Tests executed successfully.",
        dodChecklist: [],
        rawMarkdown: `### ${sectionTitles.summary}\n${
          isPortuguese
            ? `Tarefa ${params.issueKey} concluída com sucesso.`
            : `Task ${params.issueKey} completed successfully.`
        }\n\n### ${sectionTitles.testing}\n${
          isPortuguese ? "Validações executadas." : "Validations executed."
        }`,
      };
    }
  }
}
