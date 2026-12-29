import { Request, Response } from "express";
import { ManageProjectUseCase } from "../../application/use-cases/ManageProjectUseCase.js";
import {
  createProjectSchema,
  updateProjectSchema,
  generateContextSchema,
  formatZodError,
} from "./validation.js";

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * HTTP controller for project lifecycle, AI context generation,
 * Jira project discovery, and historical task management.
 */
export class ProjectController {
  constructor(private readonly manageProjectUC: ManageProjectUseCase) {}

  public async getAllProjects(_req: Request, res: Response): Promise<void> {
    try {
      const projects = await this.manageProjectUC.listProjects();
      res.json({ success: true, data: projects });
    } catch (err: unknown) {
      res
        .status(500)
        .json({ success: false, error: toErrorMessage(err, "Database error") });
    }
  }

  public async getProjectById(req: Request, res: Response): Promise<void> {
    try {
      const project = await this.manageProjectUC.getProjectById(req.params.id);
      if (!project) {
        res.status(404).json({ success: false, error: "Project not found" });
        return;
      }
      res.json({ success: true, data: project });
    } catch (err: unknown) {
      res
        .status(500)
        .json({ success: false, error: toErrorMessage(err, "Database error") });
    }
  }

  public async createProject(req: Request, res: Response): Promise<void> {
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    try {
      const project = await this.manageProjectUC.createProject(parsed.data);
      res.status(201).json({ success: true, data: project });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to create project"),
      });
    }
  }

  public async updateProject(req: Request, res: Response): Promise<void> {
    const parsed = updateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    try {
      const project = await this.manageProjectUC.updateProject(
        req.params.id,
        parsed.data,
      );
      if (!project) {
        res.status(404).json({ success: false, error: "Project not found" });
        return;
      }
      res.json({ success: true, data: project });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to update project"),
      });
    }
  }

  public async deleteProject(req: Request, res: Response): Promise<void> {
    try {
      const deleted = await this.manageProjectUC.deleteProject(req.params.id);
      if (!deleted) {
        res.status(404).json({ success: false, error: "Project not found" });
        return;
      }
      res.json({ success: true, data: { deleted: true } });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to delete project"),
      });
    }
  }

  public async generateContext(req: Request, res: Response): Promise<void> {
    const parsed = generateContextSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    const { manualContext, description, rootPath, ...rest } = parsed.data;
    const effectiveDescription = description || manualContext;

    if (!effectiveDescription && !rootPath) {
      res.status(400).json({
        success: false,
        error:
          "Provide 'description' (or 'manualContext') or 'rootPath' to generate project context.",
      });
      return;
    }

    try {
      const result = await this.manageProjectUC.generateContext({
        ...rest,
        description: effectiveDescription,
        rootPath,
      });
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      console.error("[ProjectController] generateContext error:", err);
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to generate project context"),
      });
    }
  }

  public async listJiraProjects(_req: Request, res: Response): Promise<void> {
    try {
      const jiraProjects = await this.manageProjectUC.listJiraProjects();
      res.json({ success: true, data: jiraProjects });
    } catch (err: unknown) {
      res.status(502).json({
        success: false,
        error: toErrorMessage(err, "Failed to list Jira projects"),
      });
    }
  }

  public async getProjectHistory(req: Request, res: Response): Promise<void> {
    try {
      const history = await this.manageProjectUC.listHistoricalTasks(
        req.params.id,
      );
      res.json({ success: true, data: history });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to fetch project history"),
      });
    }
  }

  public async deleteHistoryItem(req: Request, res: Response): Promise<void> {
    try {
      const deleted = await this.manageProjectUC.deleteHistoricalTask(
        req.params.id,
      );
      if (!deleted) {
        res
          .status(404)
          .json({ success: false, error: "Historical task not found" });
        return;
      }
      res.json({ success: true, data: { deleted: true } });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to delete historical task"),
      });
    }
  }
}
