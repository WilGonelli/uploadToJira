import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { ICodebaseScanner } from "../../domain/services/ICodebaseScanner.js";
import { JiraTask } from "../../domain/entities/JiraTask.js";
import { PlanTasksUseCase } from "../../application/use-cases/PlanTasksUseCase.js";
import { UploadTasksUseCase } from "../../application/use-cases/UploadTasksUseCase.js";
import { GetMyTasksUseCase } from "../../application/use-cases/GetMyTasksUseCase.js";
import { GenerateCommentUseCase } from "../../application/use-cases/GenerateCommentUseCase.js";
import { UploadCommentUseCase } from "../../application/use-cases/UploadCommentUseCase.js";
import { ManageProjectUseCase } from "../../application/use-cases/ManageProjectUseCase.js";

/**
 * Use-case dependencies injected into {@link JiraMcpServer}.
 * Routing MCP tool calls through use cases guarantees identical validation,
 * normalization, and project-key resolution as the HTTP API.
 */
export interface McpServerDependencies {
  planTasksUC: PlanTasksUseCase;
  uploadTasksUC: UploadTasksUseCase;
  getMyTasksUC: GetMyTasksUseCase;
  generateCommentUC: GenerateCommentUseCase;
  uploadCommentUC: UploadCommentUseCase;
  manageProjectUC: ManageProjectUseCase;
  codebaseScanner: ICodebaseScanner;
}

/**
 * Model Context Protocol (MCP) server exposing Jira AI Orchestrator tools over stdio.
 */
export class JiraMcpServer {
  private readonly server: Server;
  private readonly deps: McpServerDependencies;

  constructor(deps: McpServerDependencies) {
    this.deps = deps;
    this.server = new Server(
      {
        name: "jira-ai-orchestrator-mcp",
        version: "2.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      },
    );

    this.registerHandlers();
  }

  private registerHandlers(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: "list_projects",
          description: "Lists all registered local projects and their Jira keys.",
          inputSchema: { type: "object", properties: {} },
        },
        {
          name: "plan_tasks",
          description:
            "Plans atomic Jira tasks using the project's stored AI context, rules, and task history.",
          inputSchema: {
            type: "object",
            properties: {
              projectId: { type: "string", description: "Target project UUID" },
              userPrompt: {
                type: "string",
                description: "Requirement or feature to decompose",
              },
            },
            required: ["projectId", "userPrompt"],
          },
        },
        {
          name: "upload_tasks_to_jira",
          description:
            "Uploads planned tasks into the target project's Jira Cloud board and logs them into history.",
          inputSchema: {
            type: "object",
            properties: {
              projectId: { type: "string", description: "Target project UUID" },
              tasks: {
                type: "array",
                description: "List of JiraTask objects to upload",
                items: { type: "object" },
              },
            },
            required: ["projectId", "tasks"],
          },
        },
        {
          name: "get_my_tasks",
          description: "Fetches active Jira tasks matching the given filters.",
          inputSchema: {
            type: "object",
            properties: {
              statusCategory: { type: "string" },
              projectKey: { type: "string" },
              maxResults: { type: "number", default: 25 },
              onlyMyTasks: { type: "boolean", default: true },
              onlyCurrentSprint: { type: "boolean", default: true },
            },
          },
        },
        {
          name: "scan_project_codebase",
          description:
            "Scans a local project directory and returns files and dependencies.",
          inputSchema: {
            type: "object",
            properties: {
              rootPath: { type: "string" },
            },
            required: ["rootPath"],
          },
        },
        {
          name: "generate_task_comment",
          description:
            "Generates a structured technical implementation comment for a completed Jira issue.",
          inputSchema: {
            type: "object",
            properties: {
              projectId: { type: "string" },
              issueKey: { type: "string" },
              summary: { type: "string" },
              jiraDescription: { type: "string" },
              dod: { type: "string" },
              rootPath: { type: "string" },
              keywords: { type: "array", items: { type: "string" } },
            },
            required: ["issueKey", "summary"],
          },
        },
        {
          name: "upload_comment_to_jira",
          description: "Posts a Markdown comment (converted to ADF) to a Jira issue.",
          inputSchema: {
            type: "object",
            properties: {
              issueKey: { type: "string" },
              commentMarkdown: { type: "string" },
            },
            required: ["issueKey", "commentMarkdown"],
          },
        },
      ],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case "list_projects": {
            const projects = await this.deps.manageProjectUC.listProjects();
            return {
              content: [{ type: "text", text: JSON.stringify(projects, null, 2) }],
            };
          }

          case "plan_tasks": {
            const tasks = await this.deps.planTasksUC.execute({
              projectId: String(args?.projectId || ""),
              userPrompt: String(args?.userPrompt || ""),
            });
            return {
              content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }],
            };
          }

          case "upload_tasks_to_jira": {
            const uploadResult = await this.deps.uploadTasksUC.execute({
              projectId: String(args?.projectId || ""),
              tasks: (args?.tasks as JiraTask[]) || [],
            });
            return {
              content: [
                { type: "text", text: JSON.stringify(uploadResult, null, 2) },
              ],
            };
          }

          case "get_my_tasks": {
            const tasks = await this.deps.getMyTasksUC.execute(
              args?.statusCategory ? String(args.statusCategory) : undefined,
              args?.maxResults ? Number(args.maxResults) : undefined,
              args?.projectKey ? String(args.projectKey) : undefined,
              args?.onlyMyTasks !== false,
              args?.onlyCurrentSprint !== false,
            );
            return {
              content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }],
            };
          }

          case "scan_project_codebase": {
            const scanResult = await this.deps.codebaseScanner.scanDirectory(
              String(args?.rootPath || ""),
            );
            return {
              content: [
                { type: "text", text: JSON.stringify(scanResult, null, 2) },
              ],
            };
          }

          case "generate_task_comment": {
            const comment = await this.deps.generateCommentUC.execute({
              projectId: args?.projectId ? String(args.projectId) : undefined,
              issueKey: String(args?.issueKey || ""),
              summary: String(args?.summary || ""),
              jiraDescription: args?.jiraDescription
                ? String(args.jiraDescription)
                : undefined,
              dod: args?.dod ? String(args.dod) : undefined,
              rootPath: args?.rootPath ? String(args.rootPath) : undefined,
              keywords: Array.isArray(args?.keywords)
                ? (args.keywords as string[])
                : undefined,
            });
            return {
              content: [{ type: "text", text: JSON.stringify(comment, null, 2) }],
            };
          }

          case "upload_comment_to_jira": {
            const res = await this.deps.uploadCommentUC.execute({
              issueKey: String(args?.issueKey || ""),
              commentMarkdown: String(args?.commentMarkdown || ""),
            });
            return {
              content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
            };
          }

          default:
            throw new Error(`Unrecognized MCP tool: ${name}`);
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        };
      }
    });
  }

  /**
   * Starts the MCP server over stdio transport.
   */
  public async startStdio(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}
