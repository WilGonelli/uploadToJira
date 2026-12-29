import { SystemHealthStatus } from "../models/SystemStatus.js";
import { JiraProjectSummary } from "../models/Project.js";
import { API_BASE_URL, requestJson } from "./httpClient.js";

/**
 * Fetches backend health and safe runtime capability flags.
 */
export async function fetchHealthStatus(): Promise<SystemHealthStatus> {
  const response = await fetch(`${API_BASE_URL}/api/health`);
  if (!response.ok) {
    throw new Error(`Health check failed (HTTP ${response.status})`);
  }
  return (await response.json()) as SystemHealthStatus;
}

/**
 * Fetches accessible Jira Cloud projects from the backend discovery endpoint.
 */
export async function fetchJiraProjects(): Promise<JiraProjectSummary[]> {
  return requestJson<JiraProjectSummary[]>(
    "/api/jira/projects",
    undefined,
    "Failed to fetch Jira projects",
  );
}
