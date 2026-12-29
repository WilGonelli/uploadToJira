import {
  HistoricalTask,
  CreateHistoricalTaskInput,
} from "../entities/HistoricalTask.js";

/**
 * Repository contract for persisting and querying previously uploaded Jira tasks.
 */
export interface IHistoricalTaskRepository {
  findById(id: string): Promise<HistoricalTask | null>;
  findByProjectId(projectId: string): Promise<HistoricalTask[]>;
  create(input: CreateHistoricalTaskInput): Promise<HistoricalTask>;
  createBatch(inputs: CreateHistoricalTaskInput[]): Promise<HistoricalTask[]>;
  isDuplicateSummary(projectId: string, summary: string): Promise<boolean>;
  deleteById(id: string): Promise<boolean>;
}
