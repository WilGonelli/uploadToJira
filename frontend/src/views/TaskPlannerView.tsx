import React from "react";
import { Project, resolveEffectiveTaskRules } from "../models/Project.js";
import { useTaskPlannerViewModel } from "../viewmodels/useTaskPlannerViewModel.js";
import { TaskCard } from "./components/TaskCard.js";
import {
  Sparkles,
  UploadCloud,
  Plus,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  CalendarPlus,
} from "lucide-react";
import styles from "./TaskPlannerView.module.css";

/**
 * Props for {@link TaskPlannerView}.
 */
export interface TaskPlannerViewProps {
  selectedProject: Project | null;
  isDryRun?: boolean;
  onOpenCreateProjectModal?: () => void;
  onOpenContextTab?: () => void;
}

/**
 * Primary workspace view where users describe features, inspect AI-decomposed
 * Jira task cards scoped to the active project context, and upload them to Jira Cloud.
 */
export const TaskPlannerView: React.FC<TaskPlannerViewProps> = ({
  selectedProject,
  isDryRun = false,
  onOpenCreateProjectModal,
  onOpenContextTab,
}) => {
  const { state, actions } = useTaskPlannerViewModel(selectedProject?.id);

  const hasContext = Boolean(selectedProject?.contextMarkdown?.trim());
  const defaultRuleParent = selectedProject
    ? (
        resolveEffectiveTaskRules(selectedProject).find((r) => r.isDefault) ||
        resolveEffectiveTaskRules(selectedProject)[0]
      )?.parentKey || selectedProject.jiraParentKey
    : "";
  const uploadResult = state.uploadResult;
  const hasFailures =
    uploadResult !== null && uploadResult.failedTasks.length > 0;
  const isAllFailed =
    uploadResult !== null &&
    uploadResult.successfulTasks.length === 0 &&
    uploadResult.failedTasks.length > 0;

  return (
    <div className={styles.container}>
      {/* Title & active project banner */}
      <div className={styles.banner}>
        <div>
          <h2 className={styles.bannerTitle}>
            <Sparkles
              style={{ width: "1.25rem", height: "1.25rem", color: "#60a5fa" }}
              aria-hidden="true"
            />
            Planejamento Inteligente de Tarefas
          </h2>
          <p className={styles.bannerSubtitle}>
            Projeto Selecionado:{" "}
            <span className={styles.projectHighlight}>
              {selectedProject
                ? `${selectedProject.name} (${selectedProject.jiraProjectKey})`
                : "Nenhum selecionado"}
            </span>
            {defaultRuleParent && (
              <>
                {" "}
                • Parent padrão:{" "}
                <span className={styles.projectHighlight}>
                  {defaultRuleParent}
                </span>
              </>
            )}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.625rem", flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={state.isUploading || !selectedProject}
            onClick={() => actions.handleGenerateWeeklyTasks(selectedProject)}
            className={styles.uploadJiraButton}
            style={{
              backgroundColor: "var(--color-bg-surface-elevated)",
              color: "var(--color-text-primary)",
              border: "1px solid var(--color-border-default)",
              boxShadow: "none",
            }}
            aria-label="Gerar tasks semanais padrão"
          >
            <CalendarPlus
              style={{ width: "1rem", height: "1rem", color: "#818cf8" }}
              aria-hidden="true"
            />
            <span>Gerar Tasks Semanais</span>
          </button>

          {state.plannedTasks.length > 0 && (
            <button
              type="button"
              disabled={state.isUploading || !selectedProject}
              onClick={() =>
                selectedProject &&
                void actions.handleUploadToJira(selectedProject.id)
              }
              className={styles.uploadJiraButton}
            >
              <UploadCloud
                style={{ width: "1rem", height: "1rem" }}
                aria-hidden="true"
              />
              <span>
                {state.isUploading
                  ? "Enviando ao Jira..."
                  : `Enviar para ${selectedProject?.jiraProjectKey || "Jira"} (${state.plannedTasks.length})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Missing project onboarding prompt */}
      {!selectedProject && (
        <div
          role="status"
          style={{
            backgroundColor: "var(--color-primary-light)",
            border: "1px solid var(--color-border-focus)",
            borderRadius: "var(--radius-lg)",
            padding: "1rem 1.25rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
            flexWrap: "wrap",
          }}
        >
          <div>
            <strong style={{ color: "#93c5fd", fontSize: "0.875rem" }}>
              Comece cadastrando seu primeiro projeto
            </strong>
            <p
              style={{
                color: "var(--color-text-secondary)",
                fontSize: "0.8125rem",
                marginTop: "0.25rem",
              }}
            >
              Ao criar um projeto você descreve o que ele faz e a IA gera o
              contexto técnico que será usado em todas as tasks.
            </p>
          </div>
          {onOpenCreateProjectModal && (
            <button
              type="button"
              onClick={onOpenCreateProjectModal}
              className={styles.uploadJiraButton}
            >
              <FolderPlus
                style={{ width: "1rem", height: "1rem" }}
                aria-hidden="true"
              />
              <span>Cadastrar Projeto</span>
            </button>
          )}
        </div>
      )}

      {/* Missing project context warning */}
      {selectedProject && !hasContext && (
        <div
          role="status"
          style={{
            backgroundColor: "var(--color-warning-bg)",
            border: "1px solid var(--color-warning-border)",
            borderRadius: "var(--radius-lg)",
            padding: "0.875rem 1rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
            flexWrap: "wrap",
            fontSize: "0.8125rem",
            color: "#fde68a",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <AlertTriangle
              style={{ width: "1rem", height: "1rem", flexShrink: 0 }}
              aria-hidden="true"
            />
            <span>
              Este projeto ainda não possui um contexto técnico gerado pela IA.
              Adicione um contexto para melhorar muito a precisão das tasks.
            </span>
          </div>
          {onOpenContextTab && (
            <button
              type="button"
              onClick={onOpenContextTab}
              style={{
                background: "rgba(245, 158, 11, 0.2)",
                border: "1px solid var(--color-warning-border)",
                color: "#fef3c7",
                padding: "0.375rem 0.75rem",
                borderRadius: "var(--radius-md)",
                fontSize: "0.75rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Gerar Contexto Agora
            </button>
          )}
        </div>
      )}

      {/* Dry-run indicator */}
      {isDryRun && (
        <div
          role="status"
          style={{
            backgroundColor: "var(--color-indigo-bg)",
            border: "1px solid rgba(99, 102, 241, 0.4)",
            borderRadius: "var(--radius-md)",
            padding: "0.625rem 1rem",
            fontSize: "0.75rem",
            color: "#c7d2fe",
          }}
        >
          <strong>Modo Dry-Run ativo:</strong> o envio simulará a criação das
          issues sem alterar o Jira Cloud real.
        </div>
      )}

      {/* Error Banner */}
      {state.error && (
        <div role="alert" className={styles.alertBox}>
          <div className={styles.alertContent}>
            <AlertCircle
              style={{
                width: "1rem",
                height: "1rem",
                flexShrink: 0,
                color: "#f87171",
              }}
              aria-hidden="true"
            />
            <span>{state.error}</span>
          </div>
          <button
            type="button"
            onClick={actions.clearError}
            className={styles.dismissButton}
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Upload Report (accurate full success, partial failure, or total failure) */}
      {uploadResult && (
        <div
          role={isAllFailed ? "alert" : "status"}
          className={hasFailures ? styles.alertBox : styles.successBox}
          style={{
            flexDirection: "column",
            alignItems: "stretch",
            gap: "0.5rem",
            ...(hasFailures && !isAllFailed
              ? {
                  backgroundColor: "var(--color-warning-bg)",
                  borderColor: "var(--color-warning-border)",
                  color: "#fde68a",
                }
              : {}),
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              fontWeight: 700,
              fontSize: "0.875rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              {hasFailures ? (
                <AlertTriangle
                  style={{ width: "1rem", height: "1rem" }}
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  style={{
                    width: "1rem",
                    height: "1rem",
                    color: "var(--color-success)",
                  }}
                  aria-hidden="true"
                />
              )}
              <span>
                {isAllFailed
                  ? `Falha no envio para ${uploadResult.projectKey} (0/${uploadResult.totalTasks} criadas)`
                  : hasFailures
                    ? `Envio parcial para ${uploadResult.projectKey} (${uploadResult.successfulTasks.length}/${uploadResult.totalTasks} criadas, ${uploadResult.failedTasks.length} com erro)`
                    : `Upload concluído em ${uploadResult.projectKey}! (${uploadResult.successfulTasks.length}/${uploadResult.totalTasks} tasks criadas${uploadResult.isDryRun ? " — simulação" : ""})`}
              </span>
            </div>
            <button
              type="button"
              onClick={actions.clearUploadResult}
              className={styles.dismissButton}
            >
              Fechar
            </button>
          </div>

          {uploadResult.successfulTasks.length > 0 && !hasFailures && (
            <p style={{ color: "var(--color-text-secondary)", fontSize: "0.8125rem" }}>
              As tarefas criadas foram registradas no histórico local para
              evitar duplicações futuras.
            </p>
          )}

          {uploadResult.failedTasks.length > 0 && (
            <ul
              style={{
                paddingLeft: "1.25rem",
                fontSize: "0.75rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.25rem",
              }}
            >
              {uploadResult.failedTasks.map((failure, idx) => (
                <li key={failure.task.id || idx}>
                  <strong>
                    #{failure.task.number} {failure.task.summary}:
                  </strong>{" "}
                  {failure.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Interactive Prompt & AI Generator Form */}
      <section aria-labelledby="prompt-heading" className={styles.promptCard}>
        <label
          id="prompt-heading"
          htmlFor="user-prompt"
          className={styles.promptLabel}
        >
          Descreva o requisito ou funcionalidade para a IA planejar
        </label>
        <div className={styles.promptRow}>
          <textarea
            id="user-prompt"
            rows={3}
            value={state.userPrompt}
            onChange={(e) => actions.setUserPrompt(e.target.value)}
            placeholder="ex: Implementar módulo de exportação em CSV com barra de progresso e testes unitários..."
            className={styles.promptTextarea}
          />
          <button
            type="button"
            disabled={
              state.isLoading || !state.userPrompt.trim() || !selectedProject
            }
            onClick={() =>
              void actions.handlePlanTasks(selectedProject?.id || "")
            }
            className={styles.planButton}
          >
            <Sparkles
              style={{ width: "1rem", height: "1rem" }}
              aria-hidden="true"
            />
            <span>{state.isLoading ? "Planejando..." : "Planejar com IA"}</span>
          </button>
        </div>
      </section>

      {/* Planned Tasks Header */}
      {state.plannedTasks.length > 0 && (
        <div className={styles.tasksHeader}>
          <h3 className={styles.tasksSectionTitle}>
            Cards de Tarefas Geradas ({state.plannedTasks.length})
          </h3>
          <button
            type="button"
            onClick={() => actions.handleAddTaskCard(selectedProject)}
            className={styles.uploadJiraButton}
            style={{
              backgroundColor: "var(--color-bg-surface-elevated)",
              color: "var(--color-text-secondary)",
              border: "1px solid var(--color-border-default)",
              boxShadow: "none",
            }}
          >
            <Plus
              style={{ width: "0.875rem", height: "0.875rem" }}
              aria-hidden="true"
            />
            <span>Adicionar Task Manual</span>
          </button>
        </div>
      )}

      {/* Grid of Task Cards */}
      <section aria-label="Planned Tasks List" className={styles.tasksGrid}>
        {state.plannedTasks.map((task, index) => (
          <TaskCard
            key={task.id || `${task.number}-${index}`}
            task={task}
            index={index}
            onUpdate={actions.handleUpdateTaskCard}
            onRemove={actions.handleRemoveTaskCard}
          />
        ))}
      </section>

      {state.plannedTasks.length === 0 && !state.isLoading && (
        <div className={styles.emptyState}>
          Nenhuma tarefa planejada no momento. Descreva uma funcionalidade acima
          para a IA decompor em tasks usando o contexto do projeto{" "}
          {selectedProject ? `"${selectedProject.name}"` : "selecionado"}.
        </div>
      )}
    </div>
  );
};
