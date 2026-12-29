/**
 * Runtime health and capability metadata reported by the backend API.
 */
export interface SystemHealthStatus {
  status: "ok" | "offline";
  timestamp: string;
  dryRun: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  jiraConfigured: boolean;
  jiraDomain: string;
}
