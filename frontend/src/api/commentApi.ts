import { TaskComment, CommentUploadResult } from "../models/TaskComment.js";
import { requestJson } from "./httpClient.js";

/**
 * Payload sent to generate a technical Jira implementation comment.
 */
export interface GenerateCommentPayload {
  projectId?: string;
  issueKey: string;
  summary: string;
  jiraDescription?: string;
  dod?: string;
  rootPath?: string;
  keywords?: string[];
}

export async function generateComment(
  payload: GenerateCommentPayload,
): Promise<TaskComment> {
  return requestJson<TaskComment>(
    "/api/comments/generate",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    "Failed to generate comment",
  );
}

export async function uploadComment(
  issueKey: string,
  commentMarkdown: string,
): Promise<CommentUploadResult> {
  return requestJson<CommentUploadResult>(
    "/api/comments/upload",
    {
      method: "POST",
      body: JSON.stringify({ issueKey, commentMarkdown }),
    },
    "Failed to upload comment",
  );
}
