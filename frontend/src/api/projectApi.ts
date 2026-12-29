import {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  GeneratedContextResult,
  TaskLanguage,
} from "../models/Project.js";
import { HistoricalTask } from "../models/HistoricalTask.js";
import { requestJson } from "./httpClient.js";

/**
 * Payload sent to generate or refine a project's technical context using AI.
 */
export interface GenerateProjectContextPayload {
  projectName?: string;
  jiraProjectKey?: string;
  description?: string;
  manualContext?: string;
  rootPath?: string;
  taskLanguage?: TaskLanguage;
  existingContext?: string;
  clarificationAnswers?: string;
}

export async function fetchProjects(): Promise<Project[]> {
  return requestJson<Project[]>(
    "/api/projects",
    undefined,
    "Failed to fetch projects",
  );
}

export async function createProject(
  input: CreateProjectInput,
): Promise<Project> {
  return requestJson<Project>(
    "/api/projects",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    "Failed to create project",
  );
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput,
): Promise<Project> {
  return requestJson<Project>(
    `/api/projects/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(input),
    },
    "Failed to update project",
  );
}

export async function deleteProject(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(
    `/api/projects/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    "Failed to delete project",
  );
}

export async function generateProjectContext(
  params: GenerateProjectContextPayload,
): Promise<GeneratedContextResult> {
  return requestJson<GeneratedContextResult>(
    "/api/projects/generate-context",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    "Failed to generate project context",
  );
}

export async function fetchProjectHistory(
  projectId: string,
): Promise<HistoricalTask[]> {
  return requestJson<HistoricalTask[]>(
    `/api/projects/${encodeURIComponent(projectId)}/history`,
    undefined,
    "Failed to fetch project task history",
  );
}

export async function deleteHistoricalTask(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(
    `/api/history/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    "Failed to delete historical task",
  );
}
