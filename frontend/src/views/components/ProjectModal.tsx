import React, { useEffect } from "react";
import {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  TaskLanguage,
} from "../../models/Project.js";
import { useProjectModalViewModel } from "../../viewmodels/useProjectModalViewModel.js";
import { TaskRulesEditor } from "./TaskRulesEditor.js";
import {
  X,
  FolderPlus,
  Sparkles,
  Search,
  Loader2,
  HelpCircle,
  Check,
  ArrowLeft,
} from "lucide-react";
import styles from "./ProjectModal.module.css";

/**
 * Props for {@link ProjectModal}.
 */
export interface ProjectModalProps {
  isOpen: boolean;
  editingProject?: Project | null;
  onClose: () => void;
  onSubmit: (input: CreateProjectInput) => Promise<Project>;
  onUpdate?: (id: string, input: UpdateProjectInput) => Promise<Project>;
}

/**
 * Accessible 2-step dialog for creating or editing a project.
 * Step 1 captures project details, Jira mapping, and a natural-language description.
 * Step 2 generates and refines the reusable AI context markdown saved with the project.
 */
export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  editingProject,
  onClose,
  onSubmit,
  onUpdate,
}) => {
  const { state, actions } = useProjectModalViewModel({
    isOpen,
    editingProject,
    onCreateProject: onSubmit,
    onUpdateProject: onUpdate,
    onClose,
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isEditing = Boolean(editingProject);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal}>
        <div className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <FolderPlus className={styles.headerIcon} aria-hidden="true" />
            <h2 id="project-modal-title" className={styles.title}>
              {isEditing ? "Editar Projeto" : "Cadastrar Novo Projeto"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeButton}
            aria-label="Fechar modal de projeto"
          >
            <X style={{ width: "1.25rem", height: "1.25rem" }} aria-hidden="true" />
          </button>
        </div>

        {/* Step Navigation */}
        <div className={styles.stepper} role="tablist" aria-label="Etapas do projeto">
          <button
            type="button"
            role="tab"
            aria-selected={state.step === "details"}
            onClick={() => actions.setStep("details")}
            className={`${styles.stepTab} ${state.step === "details" ? styles.stepTabActive : ""}`}
          >
            1. Dados & Descrição
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={state.step === "context"}
            onClick={() => actions.setStep("context")}
            className={`${styles.stepTab} ${state.step === "context" ? styles.stepTabActive : ""}`}
          >
            2. Contexto Gerado pela IA
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void actions.handleSubmit();
          }}
          className={styles.body}
        >
          {state.errorMessage && (
            <div role="alert" className={styles.errorMessage}>
              <span>{state.errorMessage}</span>
              <button
                type="button"
                onClick={actions.clearError}
                className={styles.dismissButton}
              >
                Dispensar
              </button>
            </div>
          )}

          {state.step === "details" ? (
            <>
              {/* Jira Cloud Project Discovery */}
              <div className={styles.jiraLookupBox}>
                <div className={styles.jiraLookupRow}>
                  <button
                    type="button"
                    disabled={state.isLoadingJiraProjects}
                    onClick={() => void actions.loadJiraProjects()}
                    className={styles.secondaryButton}
                  >
                    {state.isLoadingJiraProjects ? (
                      <Loader2
                        style={{ width: "0.875rem", height: "0.875rem" }}
                        className={styles.spin}
                        aria-hidden="true"
                      />
                    ) : (
                      <Search
                        style={{ width: "0.875rem", height: "0.875rem" }}
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {state.isLoadingJiraProjects
                        ? "Buscando no Jira..."
                        : "Buscar Projetos do Jira"}
                    </span>
                  </button>
                  <span className={styles.helperText}>
                    Carregue as chaves reais da sua instância Jira para evitar
                    erros no upload.
                  </span>
                </div>

                {state.jiraProjects.length > 0 && (
                  <div className={styles.field}>
                    <label htmlFor="jira-discovered-select" className={styles.label}>
                      Selecionar projeto encontrado no Jira
                    </label>
                    <select
                      id="jira-discovered-select"
                      value={state.jiraProjectKey}
                      onChange={(e) =>
                        actions.selectDiscoveredJiraProject(e.target.value)
                      }
                      className={styles.select}
                    >
                      <option value="">-- Escolha um projeto --</option>
                      {state.jiraProjects.map((jp) => (
                        <option key={jp.id} value={jp.key}>
                          {jp.name} ({jp.key})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className={styles.gridTwo}>
                <div className={styles.field}>
                  <label htmlFor="proj-name" className={styles.label}>
                    Nome do Projeto *
                  </label>
                  <input
                    id="proj-name"
                    type="text"
                    required
                    value={state.name}
                    onChange={(e) => actions.setName(e.target.value)}
                    placeholder="ex: Portal de Pagamentos"
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="proj-key" className={styles.label}>
                    Jira Project Key *
                  </label>
                  <input
                    id="proj-key"
                    type="text"
                    required
                    value={state.jiraProjectKey}
                    onChange={(e) =>
                      actions.setJiraProjectKey(e.target.value.toUpperCase())
                    }
                    placeholder="ex: PAY, PROJ, IMPCT"
                    className={styles.input}
                    aria-describedby="proj-key-help"
                  />
                  <span id="proj-key-help" className={styles.helperText}>
                    Chave exata usada na criação das issues no Jira.
                  </span>
                </div>
              </div>

              <div className={styles.gridTwo}>
                <div className={styles.field}>
                  <label htmlFor="proj-issue-type" className={styles.label}>
                    Tipo de Issue
                  </label>
                  <input
                    id="proj-issue-type"
                    type="text"
                    value={state.jiraIssueType}
                    onChange={(e) => actions.setJiraIssueType(e.target.value)}
                    placeholder="Task"
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="proj-lang" className={styles.label}>
                    Idioma das Tasks
                  </label>
                  <select
                    id="proj-lang"
                    value={state.taskLanguage}
                    onChange={(e) =>
                      actions.setTaskLanguage(e.target.value as TaskLanguage)
                    }
                    className={styles.select}
                  >
                    <option value="pt-BR">Português (pt-BR)</option>
                    <option value="en">English (en)</option>
                  </select>
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="proj-description" className={styles.label}>
                  Descrição do Projeto (para a IA criar o contexto) *
                </label>
                <textarea
                  id="proj-description"
                  rows={4}
                  value={state.description}
                  onChange={(e) => actions.setDescription(e.target.value)}
                  placeholder="Explique o objetivo do projeto, stack técnica (ex: React, Node, Postgres), arquitetura, módulos principais, padrões de teste e como o time gosta de dividir as tarefas..."
                  className={styles.textarea}
                />
                <span className={styles.helperText}>
                  A IA transformará essa descrição em um documento de contexto
                  estruturado usado automaticamente em toda criação de tasks.
                </span>
              </div>

              <div className={styles.field}>
                <label htmlFor="proj-path" className={styles.label}>
                  Caminho do Código no Workspace (opcional)
                </label>
                <input
                  id="proj-path"
                  type="text"
                  value={state.rootPath}
                  onChange={(e) => actions.setRootPath(e.target.value)}
                  placeholder="ex: meu-projeto ou C:/projects/meu-projeto"
                  className={styles.input}
                />
              </div>

              <details className={styles.advancedRules} open>
                <summary className={styles.advancedSummary}>
                  Regras de Parent, Phase & Activity por Categoria
                </summary>
                <div className={styles.advancedBody}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={state.jiraRules.separateTestAndDocsTasks}
                      onChange={(e) =>
                        actions.updateJiraRules({
                          separateTestAndDocsTasks: e.target.checked,
                        })
                      }
                    />
                    <span>
                      Separar automaticamente tarefas de Testes e Documentação
                    </span>
                  </label>

                  <TaskRulesEditor
                    rules={state.jiraRules.taskRules || []}
                    jiraProjectKey={state.jiraProjectKey}
                    onChange={(nextRules) =>
                      actions.updateJiraRules({ taskRules: nextRules })
                    }
                  />

                  <div className={styles.field}>
                    <label htmlFor="rule-custom" className={styles.label}>
                      Instruções Extras para a IA
                    </label>
                    <textarea
                      id="rule-custom"
                      rows={2}
                      value={state.jiraRules.customInstructions || ""}
                      onChange={(e) =>
                        actions.updateJiraRules({
                          customInstructions: e.target.value,
                        })
                      }
                      placeholder="ex: Sempre seguir arquitetura MVVM e WCAG 2.1 AA; nunca criar subtasks acima de 2 SP..."
                      className={styles.textarea}
                    />
                  </div>
                </div>
              </details>
            </>
          ) : (
            <>
              {state.isGeneratingContext && (
                <div role="status" aria-live="polite" className={styles.generatingBanner}>
                  <Loader2
                    style={{ width: "1.125rem", height: "1.125rem" }}
                    className={styles.spin}
                    aria-hidden="true"
                  />
                  <span>
                    A IA está analisando a descrição do projeto e criando o
                    contexto técnico reutilizável...
                  </span>
                </div>
              )}

              {state.clarificationQuestions.length > 0 && (
                <div className={styles.clarificationBox}>
                  <div className={styles.clarificationTitle}>
                    <HelpCircle
                      style={{ width: "1rem", height: "1rem" }}
                      aria-hidden="true"
                    />
                    <span>Perguntas da IA para deixar o contexto completo</span>
                  </div>
                  <ul className={styles.clarificationList}>
                    {state.clarificationQuestions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                  <div className={styles.field}>
                    <label
                      htmlFor="proj-clarification-answers"
                      className={styles.label}
                    >
                      Responda aqui (opcional)
                    </label>
                    <textarea
                      id="proj-clarification-answers"
                      rows={2}
                      value={state.clarificationAnswers}
                      onChange={(e) =>
                        actions.setClarificationAnswers(e.target.value)
                      }
                      placeholder="Ex: Usamos React 19 + Vitest + PostgreSQL..."
                      className={styles.textarea}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      disabled={
                        state.isGeneratingContext ||
                        !state.clarificationAnswers.trim()
                      }
                      onClick={() => void actions.handleGenerateContext(true)}
                      className={styles.aiButton}
                    >
                      <Sparkles
                        style={{ width: "0.875rem", height: "0.875rem" }}
                        aria-hidden="true"
                      />
                      <span>Refinar com Respostas</span>
                    </button>
                  </div>
                </div>
              )}

              <div className={styles.field}>
                <label htmlFor="proj-context" className={styles.label}>
                  Contexto Técnico Ativo (Markdown editável)
                </label>
                <textarea
                  id="proj-context"
                  rows={12}
                  value={state.contextMarkdown}
                  onChange={(e) => actions.setContextMarkdown(e.target.value)}
                  placeholder="Clique em 'Gerar Contexto com IA' na etapa anterior ou escreva manualmente..."
                  className={`${styles.textarea} ${styles.textareaMono}`}
                />
                <span className={styles.helperText}>
                  Este contexto será carregado automaticamente sempre que você
                  planejar tasks para "{state.name || "este projeto"}".
                </span>
              </div>
            </>
          )}

          {/* Footer controls inside form */}
          <div className={styles.footer}>
            <div>
              {state.step === "context" && (
                <button
                  type="button"
                  onClick={() => actions.setStep("details")}
                  className={styles.secondaryButton}
                >
                  <ArrowLeft
                    style={{ width: "0.875rem", height: "0.875rem" }}
                    aria-hidden="true"
                  />
                  <span>Voltar aos Dados</span>
                </button>
              )}
            </div>

            <div className={styles.footerRight}>
              <button
                type="button"
                onClick={onClose}
                className={styles.cancelButton}
              >
                Cancelar
              </button>

              {state.step === "details" && (
                <button
                  type="button"
                  disabled={state.isGeneratingContext}
                  onClick={() => void actions.handleGenerateContext(false)}
                  className={styles.aiButton}
                >
                  <Sparkles
                    style={{ width: "0.875rem", height: "0.875rem" }}
                    aria-hidden="true"
                  />
                  <span>
                    {state.isGeneratingContext
                      ? "Gerando..."
                      : "Gerar Contexto com IA"}
                  </span>
                </button>
              )}

              <button
                type="submit"
                disabled={state.isSubmitting || state.isGeneratingContext}
                className={styles.submitButton}
              >
                <Check
                  style={{ width: "0.875rem", height: "0.875rem" }}
                  aria-hidden="true"
                />
                <span>
                  {state.isSubmitting
                    ? "Salvando..."
                    : isEditing
                      ? "Salvar Alterações"
                      : "Salvar Projeto"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
