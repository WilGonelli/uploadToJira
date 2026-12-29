import { JiraTask, TaskUploadResult } from "../models/JiraTask.js";
import { requestJson } from "./httpClient.js";

export async function planTasks(
  projectId: string,
  userPrompt: string,
): Promise<JiraTask[]> {
  return requestJson<JiraTask[]>(
    "/api/tasks/plan",
    {
      method: "POST",
      body: JSON.stringify({ projectId, userPrompt }),
    },
    "Failed to plan tasks",
  );
}

export async function uploadTasks(
  projectId: string,
  tasks: JiraTask[],
): Promise<TaskUploadResult> {
  return requestJson<TaskUploadResult>(
    "/api/tasks/upload",
    {
      method: "POST",
      body: JSON.stringify({ projectId, tasks }),
    },
    "Failed to upload tasks to Jira",
  );
}

export async function fetchMyTasks(
  projectKey?: string,
  statusCategory?: string,
  onlyMyTasks: boolean = true,
  onlyCurrentSprint: boolean = true,
): Promise<JiraTask[]> {
  const params = new URLSearchParams();
  if (projectKey && projectKey.trim()) {
    params.set("projectKey", projectKey.trim().toUpperCase());
  }
  if (statusCategory && statusCategory.trim()) {
    params.set("statusCategory", statusCategory.trim());
  }
  params.set("onlyMyTasks", String(onlyMyTasks));
  params.set("onlyCurrentSprint", String(onlyCurrentSprint));

  return requestJson<JiraTask[]>(
    `/api/tasks/my-tasks?${params.toString()}`,
    undefined,
    "Failed to fetch assigned tasks",
  );
}
