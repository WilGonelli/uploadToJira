import { Request, Response } from "express";
import { GenerateCommentUseCase } from "../../application/use-cases/GenerateCommentUseCase.js";
import { UploadCommentUseCase } from "../../application/use-cases/UploadCommentUseCase.js";
import {
  generateCommentSchema,
  uploadCommentSchema,
  formatZodError,
} from "./validation.js";

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * HTTP controller for AI comment drafting and posting comments to Jira issues.
 */
export class CommentController {
  constructor(
    private readonly generateCommentUC: GenerateCommentUseCase,
    private readonly uploadCommentUC: UploadCommentUseCase,
  ) {}

  public async generateComment(req: Request, res: Response): Promise<void> {
    const parsed = generateCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    try {
      const comment = await this.generateCommentUC.execute(parsed.data);
      res.json({ success: true, data: comment });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to generate comment"),
      });
    }
  }

  public async uploadComment(req: Request, res: Response): Promise<void> {
    const parsed = uploadCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ success: false, error: formatZodError(parsed.error) });
      return;
    }

    try {
      const result = await this.uploadCommentUC.execute(parsed.data);
      res.json({ success: true, data: result });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: toErrorMessage(err, "Failed to upload comment"),
      });
    }
  }
}
