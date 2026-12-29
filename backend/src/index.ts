import express from "express";
import cors from "cors";
import { loadConfig } from "./config/index.js";
import { SqliteDatabase } from "./infrastructure/database/SqliteDatabase.js";
import { SqliteProjectRepository } from "./infrastructure/database/SqliteProjectRepository.js";
import { SqliteHistoricalTaskRepository } from "./infrastructure/database/SqliteHistoricalTaskRepository.js";
import { JiraService } from "./infrastructure/jira/JiraService.js";
import { GeminiService } from "./infrastructure/gemini/GeminiService.js";
import { CodebaseScanner } from "./infrastructure/scanner/CodebaseScanner.js";
import { JiraMcpServer } from "./infrastructure/mcp/JiraMcpServer.js";
import { PlanTasksUseCase } from "./application/use-cases/PlanTasksUseCase.js";
import { UploadTasksUseCase } from "./application/use-cases/UploadTasksUseCase.js";
import { GetMyTasksUseCase } from "./application/use-cases/GetMyTasksUseCase.js";
import { GenerateCommentUseCase } from "./application/use-cases/GenerateCommentUseCase.js";
import { UploadCommentUseCase } from "./application/use-cases/UploadCommentUseCase.js";
import { ManageProjectUseCase } from "./application/use-cases/ManageProjectUseCase.js";
import { ProjectController } from "./interfaces/http/projectController.js";
import { TaskController } from "./interfaces/http/taskController.js";
import { CommentController } from "./interfaces/http/commentController.js";
import { createApiRouter } from "./interfaces/http/routes.js";

async function bootstrap(): Promise<void> {
  const config = loadConfig();

  // 1. Initialize Database & Repositories (with idempotent migrations)
  const database = new SqliteDatabase(config.databasePath);
  const projectRepo = new SqliteProjectRepository(database.getDatabase());
  const historicalRepo = new SqliteHistoricalTaskRepository(
    database.getDatabase(),
  );

  // 2. Initialize Infrastructure Services
  const jiraService = new JiraService({
    domain: config.jira.domain,
    email: config.jira.email,
    apiToken: config.jira.apiToken,
    defaultProjectKey: config.jira.defaultProjectKey || undefined,
    defaultParentKey: config.jira.defaultParentKey || undefined,
    issueType: config.jira.issueType,
    storyPointsFieldId: config.jira.storyPointsFieldId,
    phaseFieldId: config.jira.phaseFieldId,
    activityFieldId: config.jira.activityFieldId,
    doneTransitionId: config.jira.doneTransitionId,
    isDryRun: config.jira.isDryRun,
  });

  const aiService = new GeminiService(
    config.gemini.apiKey,
    config.gemini.model,
  );
  const codebaseScanner = new CodebaseScanner(config.workspaceRootPath);

  // 3. Initialize Use Cases
  const planTasksUC = new PlanTasksUseCase(
    projectRepo,
    historicalRepo,
    aiService,
  );
  const uploadTasksUC = new UploadTasksUseCase(
    jiraService,
    projectRepo,
    historicalRepo,
  );
  const getMyTasksUC = new GetMyTasksUseCase(jiraService);
  const generateCommentUC = new GenerateCommentUseCase(
    aiService,
    codebaseScanner,
    projectRepo,
  );
  const uploadCommentUC = new UploadCommentUseCase(jiraService);
  const manageProjectUC = new ManageProjectUseCase(
    projectRepo,
    historicalRepo,
    aiService,
    codebaseScanner,
    jiraService,
  );

  // 4. Optional stdio MCP Server mode
  if (process.argv.includes("--mcp-stdio")) {
    const mcpServer = new JiraMcpServer({
      planTasksUC,
      uploadTasksUC,
      getMyTasksUC,
      generateCommentUC,
      uploadCommentUC,
      manageProjectUC,
      codebaseScanner,
    });
    await mcpServer.startStdio();
    console.error("Jira MCP Server running on stdio transport.");
    return;
  }

  // 5. Initialize Controllers and Express Router
  const projectController = new ProjectController(manageProjectUC);
  const taskController = new TaskController(
    planTasksUC,
    uploadTasksUC,
    getMyTasksUC,
  );
  const commentController = new CommentController(
    generateCommentUC,
    uploadCommentUC,
  );

  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: "5mb" }));

  const apiRouter = createApiRouter(
    projectController,
    taskController,
    commentController,
    {
      dryRun: config.jira.isDryRun,
      geminiConfigured: Boolean(config.gemini.apiKey),
      geminiModel: config.gemini.model,
      jiraConfigured: Boolean(
        config.jira.domain && config.jira.email && config.jira.apiToken,
      ),
      jiraDomain: config.jira.domain,
    },
  );
  app.use("/api", apiRouter);

  // Fallback error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error("Internal Server Error:", err);
      const message =
        err instanceof Error ? err.message : "Internal server error";
      res.status(500).json({
        success: false,
        error: message,
      });
    },
  );

  const server = app.listen(config.port, () => {
    console.log(
      `Jira AI Backend listening on http://localhost:${config.port}`,
    );
    console.log(`Database: ${config.databasePath}`);
    console.log(`Gemini model: ${config.gemini.model}`);
    console.log(
      `Jira mode: ${config.jira.isDryRun ? "DRY-RUN" : "LIVE"} (${config.jira.domain || "not configured"})`,
    );
  });

  const handleShutdown = (signal: string) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      try {
        database.close();
      } catch (err) {
        console.error("Error closing database:", err);
      }
      process.exit(0);
    });
  };

  process.on("SIGINT", () => handleShutdown("SIGINT"));
  process.on("SIGTERM", () => handleShutdown("SIGTERM"));
}

bootstrap().catch((error: unknown) => {
  console.error("Fatal startup error:", error);
  process.exit(1);
});
