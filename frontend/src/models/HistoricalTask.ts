/**
 * Previously uploaded task recorded in SQLite to prevent duplicate task planning.
 */
export interface HistoricalTask {
  id: string;
  projectId: string;
  taskNumber: string;
  summary: string;
  jiraIssueKey: string;
  status: string;
  storyPoints: number;
  dod: string;
  uploadedAt: string;
}
