import { Request, Response } from "express";
import { PlanTasksUseCase } from "../../application/use-cases/PlanTasksUseCase.js";
import { UploadTasksUseCase } from "../../application/use-cases/UploadTasksUseCase.js";
import { GetMyTasksUseCase } from "../../application/use-cases/GetMyTasksUseCase.js";
import {
  planTasksSchema,
  uploadTasksSchema,
  formatZodError,
} from "./validation.js";

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * HTTP controller for task planning, Jira batch upload, and assigned issue lookup.
 */
export class TaskController {
  constructor(
    private readonly planTasksUC: PlanTasksUseCase,
    private readonly uploadTasksUC: UploadTasksUseCase,
    private readonly getMyTasksUC: GetMyTasksUseCase,
  ) {}

  public async planTasks(req: Request, res: Response): Promise<void> {
    const parsed = planTasksSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    try {
      const tasks = await this.planTasksUC.execute(parsed.data);
      res.json({ success: true, data: tasks });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to plan tasks"),
      });
    }
  }

  public async uploadTasks(req: Request, res: Response): Promise<void> {
    const parsed = uploadTasksSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    try {
      const result = await this.uploadTasksUC.execute(parsed.data);
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to upload tasks"),
      });
    }
  }

  public async getMyTasks(req: Request, res: Response): Promise<void> {
    try {
      const statusCategory = req.query.statusCategory as string | undefined;
      const projectKey = req.query.projectKey as string | undefined;
      const maxResults = req.query.maxResults
        ? parseInt(req.query.maxResults as string, 10)
        : undefined;
      const onlyMyTasks = req.query.onlyMyTasks !== "false";
      const onlyCurrentSprint = req.query.onlyCurrentSprint !== "false";
      const tasks = await this.getMyTasksUC.execute(
        statusCategory,
        maxResults,
        projectKey,
        onlyMyTasks,
        onlyCurrentSprint,
      );
      res.json({ success: true, data: tasks });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to fetch assigned tasks"),
      });
    }
  }
}
