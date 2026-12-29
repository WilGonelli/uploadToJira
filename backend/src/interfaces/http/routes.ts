import { Router } from "express";
import { ProjectController } from "./projectController.js";
import { TaskController } from "./taskController.js";
import { CommentController } from "./commentController.js";

/**
 * Runtime metadata surfaced safely via `/api/health` (no secrets).
 */
export interface SystemHealthMetadata {
  dryRun: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  jiraConfigured: boolean;
  jiraDomain: string;
}

/**
 * Creates the Express API router exposing project, Jira discovery,
 * task orchestration, history, and comment endpoints.
 */
export function createApiRouter(
  projectController: ProjectController,
  taskController: TaskController,
  commentController: CommentController,
  healthMetadata: SystemHealthMetadata,
): Router {
  const router = Router();

  // Health & runtime capability status
  router.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      ...healthMetadata,
    });
  });

  // Jira Cloud discovery endpoint
  router.get("/jira/projects", (req, res) =>
    projectController.listJiraProjects(req, res),
  );

  // Project context AI generation & refinement (registered before :id param routes)
  router.post("/projects/generate-context", (req, res) =>
    projectController.generateContext(req, res),
  );
  router.post("/projects/refine-context", (req, res) =>
    projectController.generateContext(req, res),
  );

  // Project CRUD endpoints
  router.get("/projects", (req, res) =>
    projectController.getAllProjects(req, res),
  );
  router.get("/projects/:id", (req, res) =>
    projectController.getProjectById(req, res),
  );
  router.post("/projects", (req, res) =>
    projectController.createProject(req, res),
  );
  router.put("/projects/:id", (req, res) =>
    projectController.updateProject(req, res),
  );
  router.delete("/projects/:id", (req, res) =>
    projectController.deleteProject(req, res),
  );

  // Historical task deduplication log endpoints
  router.get("/projects/:id/history", (req, res) =>
    projectController.getProjectHistory(req, res),
  );
  router.delete("/history/:id", (req, res) =>
    projectController.deleteHistoryItem(req, res),
  );

  // Tasks endpoints
  router.post("/tasks/plan", (req, res) => taskController.planTasks(req, res));
  router.post("/tasks/upload", (req, res) =>
    taskController.uploadTasks(req, res),
  );
  router.get("/tasks/my-tasks", (req, res) =>
    taskController.getMyTasks(req, res),
  );

  // Comments endpoints
  router.post("/comments/generate", (req, res) =>
    commentController.generateComment(req, res),
  );
  router.post("/comments/upload", (req, res) =>
    commentController.uploadComment(req, res),
  );

  return router;
}
