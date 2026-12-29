import React, { useEffect, useRef } from "react";
import { JiraTask } from "../../models/JiraTask.js";
import { TaskComment } from "../../models/TaskComment.js";
import {
  X,
  Sparkles,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import styles from "./CommentModal.module.css";

/**
 * Props for {@link CommentModal}.
 */
export interface CommentModalProps {
  isOpen: boolean;
  task: JiraTask | null;
  commentDraft: TaskComment | null;
  isGenerating: boolean;
  isUploading: boolean;
  errorMessage: string | null;
  successMessage: string | null;
  onClose: () => void;
  onGenerate: () => void;
  onUpdateMarkdown: (markdown: string) => void;
  onUploadToJira: () => void;
}

/**
 * Accessible modal for generating, reviewing, editing, and publishing
 * a technical implementation comment to a Jira issue.
 */
export const CommentModal: React.FC<CommentModalProps> = ({
  isOpen,
  task,
  commentDraft,
  isGenerating,
  isUploading,
  errorMessage,
  successMessage,
  onClose,
  onGenerate,
  onUpdateMarkdown,
  onUploadToJira,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !task) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="comment-modal-title"
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className={styles.modal}>
        <div className={styles.header}>
          <div>
            <span className={styles.issueKeyBadge}>
              {task.jiraIssueKey || task.number}
            </span>
            <h2 id="comment-modal-title" className={styles.title}>
              Registro de Atividades: {task.summary}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeButton}
            aria-label="Fechar janela de comentário"
          >
            <X
              style={{ width: "1.25rem", height: "1.25rem" }}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className={styles.body}>
          {errorMessage && (
            <div
              role="alert"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                backgroundColor: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                color: "#fca5a5",
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-md)",
                fontSize: "0.8125rem",
              }}
            >
              <AlertCircle
                style={{ width: "1rem", height: "1rem", flexShrink: 0 }}
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className={styles.aiActionBox}>
            <div>
              <p className={styles.aiActionTitle}>
                Análise de Código & Comentário Automático
              </p>
              <p className={styles.aiActionSubtitle}>
                A IA lê o contexto do projeto, a descrição da task e os arquivos
                relevantes para redigir o comentário.
              </p>
            </div>
            <button
              type="button"
              disabled={isGenerating}
              onClick={onGenerate}
              className={styles.generateButton}
            >
              <Sparkles
                style={{ width: "1rem", height: "1rem" }}
                aria-hidden="true"
              />
              <span>{isGenerating ? "Inspecionando..." : "Gerar com IA"}</span>
            </button>
          </div>

          <div>
            <label htmlFor="comment-editor" className={styles.editorLabel}>
              Comentário Técnico (Revisão Manual)
            </label>
            <textarea
              id="comment-editor"
              rows={10}
              value={commentDraft?.rawMarkdown || ""}
              onChange={(e) => onUpdateMarkdown(e.target.value)}
              placeholder="Clique em 'Gerar com IA' para criar o comentário ou escreva manualmente..."
              className={styles.editorTextarea}
            />
          </div>
        </div>

        <div className={styles.footer}>
          <div>
            {successMessage && (
              <span className={styles.successMessage} role="status">
                <CheckCircle2
                  style={{ width: "1rem", height: "1rem" }}
                  aria-hidden="true"
                />
                <span>{successMessage}</span>
              </span>
            )}
          </div>

          <div
            style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}
          >
            <button
              type="button"
              onClick={onClose}
              className={styles.closeButton}
              style={{ padding: "0.5rem 1rem", fontSize: "0.75rem" }}
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={
                isUploading || !commentDraft || !commentDraft.rawMarkdown.trim()
              }
              onClick={onUploadToJira}
              className={styles.uploadButton}
            >
              <UploadCloud
                style={{ width: "1rem", height: "1rem" }}
                aria-hidden="true"
              />
              <span>{isUploading ? "Enviando..." : "Publicar Comentário"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
