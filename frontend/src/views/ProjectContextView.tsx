import React, { useState, useEffect } from "react";
import {
  Project,
  ProjectTaskRule,
  resolveEffectiveTaskRules,
  isValidJiraIssueKey,
} from "../models/Project.js";
import {
  ProjectContextState,
  ProjectContextActions,
} from "../viewmodels/useProjectContextViewModel.js";
import { TaskRulesEditor } from "./components/TaskRulesEditor.js";
import {
  Settings2,
  ScanSearch,
  Sparkles,
  Check,
  HelpCircle,
  Cpu,
  Loader2,
  FolderPlus,
  Edit3,
  Trash2,
  History,
} from "lucide-react";
import styles from "./ProjectContextView.module.css";

/**
 * Props for {@link ProjectContextView}.
 */
export interface ProjectContextViewProps {
  viewModel: {
    state: ProjectContextState;
    actions: ProjectContextActions;
  };
  onOpenCreateProjectModal: () => void;
  onOpenEditProjectModal: (project: Project) => void;
}

/**
 * Project configuration, AI technical context management, codebase scanner,
 * and historical task deduplication log view.
 */
export const ProjectContextView: React.FC<ProjectContextViewProps> = ({
  viewModel,
  onOpenCreateProjectModal,
  onOpenEditProjectModal,
}) => {
  const { state, actions } = viewModel;
  const activeProject = state.selectedProject;

  const [manualText, setManualText] = useState("");
  const [workspaceScanPath, setWorkspaceScanPath] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [rulesDraft, setRulesDraft] = useState<ProjectTaskRule[]>([]);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [rulesSaveSuccess, setRulesSaveSuccess] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (activeProject) {
      setRulesDraft(resolveEffectiveTaskRules(activeProject));
    } else {
      setRulesDraft([]);
    }
    setRulesError(null);
    setRulesSaveSuccess(false);
  }, [activeProject]);

  const handleSaveRules = async () => {
    if (!activeProject) return;
    for (const rule of rulesDraft) {
      if (!rule.name.trim()) {
        setRulesError("Todas as regras precisam ter um nome de categoria.");
        return;
      }
      if (!isValidJiraIssueKey(rule.parentKey)) {
        setRulesError(
          `Parent Key inválido em "${rule.name}": "${rule.parentKey}". Use CHAVE-123 ou deixe em branco.`,
        );
        return;
      }
    }

    setRulesError(null);
    try {
      const sanitizedRules = rulesDraft.map((r) => ({
        ...r,
        name: r.name.trim(),
        parentKey: r.parentKey.trim().toUpperCase(),
        phase: r.phase.trim(),
        activity: r.activity.trim(),
      }));
      const defaultRule =
        sanitizedRules.find((r) => r.isDefault) || sanitizedRules[0];

      await actions.updateProjectDetails(activeProject.id, {
        jiraParentKey: defaultRule?.parentKey || "",
        jiraRules: {
          ...activeProject.jiraRules,
          taskRules: sanitizedRules,
        },
      });
      setRulesSaveSuccess(true);
      setTimeout(() => setRulesSaveSuccess(false), 4000);
    } catch (err: unknown) {
      setRulesError(
        err instanceof Error ? err.message : "Erro ao salvar regras.",
      );
    }
  };

  const handleSaveDraft = async () => {
    if (!activeProject) {
      onOpenCreateProjectModal();
      return;
    }
    const ok = await actions.updateProjectContext(
      activeProject.id,
      state.refinedContextDraft,
    );
    if (ok) {
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    }
  };

  const handleConfirmDelete = async () => {
    if (!activeProject) return;
    const deleted = await actions.deleteProjectById(activeProject.id);
    if (deleted) {
      setConfirmingDelete(false);
    }
  };

  return (
    <div className={styles.container}>
      {/* Title Banner */}
      <div className={styles.headerBanner}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          <div>
            <h2 className={styles.headerTitle}>
              <Settings2
                style={{ width: "1.25rem", height: "1.25rem", color: "#60a5fa" }}
                aria-hidden="true"
              />
              <span>Projetos, Contexto & Histórico</span>
            </h2>
            <p className={styles.headerSubtitle}>
              O contexto técnico é criado a partir da descrição do projeto e
              usado automaticamente em toda criação de tasks.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            {activeProject ? (
              <>
                <div
                  style={{
                    backgroundColor: "var(--color-bg-surface-elevated)",
                    border: "1px solid var(--color-border-default)",
                    padding: "0.375rem 0.75rem",
                    borderRadius: "var(--radius-md)",
                    fontSize: "0.75rem",
                    color: "var(--color-text-secondary)",
                  }}
                >
                  Ativo:{" "}
                  <strong style={{ color: "var(--color-text-primary)" }}>
                    {activeProject.name}
                  </strong>{" "}
                  ({activeProject.jiraProjectKey})
                </div>
                <button
                  type="button"
                  onClick={() => onOpenEditProjectModal(activeProject)}
                  className={styles.primaryButton}
                  style={{
                    backgroundColor: "var(--color-bg-surface-elevated)",
                    border: "1px solid var(--color-border-default)",
                    color: "var(--color-text-primary)",
                  }}
                  aria-label="Editar configurações do projeto ativo"
                >
                  <Edit3 style={{ width: "0.875rem", height: "0.875rem" }} aria-hidden="true" />
                  <span>Editar</span>
                </button>
                {confirmingDelete ? (
                  <div style={{ display: "flex", gap: "0.375rem" }}>
                    <button
                      type="button"
                      onClick={() => void handleConfirmDelete()}
                      className={styles.primaryButton}
                      style={{ backgroundColor: "var(--color-danger)" }}
                    >
                      Confirmar Exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className={styles.primaryButton}
                      style={{
                        backgroundColor: "var(--color-bg-surface-elevated)",
                        color: "var(--color-text-secondary)",
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className={styles.primaryButton}
                    style={{
                      backgroundColor: "var(--color-danger-bg)",
                      border: "1px solid var(--color-danger-border)",
                      color: "#fca5a5",
                    }}
                    aria-label="Excluir projeto ativo"
                  >
                    <Trash2 style={{ width: "0.875rem", height: "0.875rem" }} aria-hidden="true" />
                    <span>Excluir</span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenCreateProjectModal}
                className={styles.primaryButton}
              >
                <FolderPlus style={{ width: "1rem", height: "1rem" }} aria-hidden="true" />
                <span>Cadastrar Projeto</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error Feedback Banner */}
      {state.error && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--color-danger-bg)",
            border: "1px solid var(--color-danger-border)",
            color: "#fca5a5",
            padding: "1rem",
            borderRadius: "var(--radius-lg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "0.75rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontWeight: 700 }}>Erro:</span>
            <span>{state.error}</span>
          </div>
          <button
            type="button"
            onClick={actions.clearError}
            style={{
              background: "transparent",
              border: "none",
              color: "#f87171",
              fontWeight: 700,
              cursor: "pointer",
              marginLeft: "0.5rem",
            }}
          >
            Dispensar
          </button>
        </div>
      )}

      {/* AI Scanning Banner */}
      {state.isScanning && (
        <div role="status" aria-live="polite" className={styles.scanningBanner}>
          <div className={styles.scanningHeader}>
            <div className={styles.scanningTitleGroup}>
              <div className={styles.scanningIconPulse} aria-hidden="true">
                <Cpu style={{ width: "1.25rem", height: "1.25rem" }} />
              </div>
              <div>
                <h3 className={styles.scanningTitle}>
                  IA Processando Contexto do Projeto...
                </h3>
                <p className={styles.scanningStepText}>
                  {state.scanStepMessage || "Estruturando arquitetura e padrões..."}
                </p>
              </div>
            </div>
            <Loader2
              style={{ width: "1.25rem", height: "1.25rem", color: "#818cf8" }}
              className="animate-spin"
              aria-hidden="true"
            />
          </div>
          <div className={styles.progressBarContainer} aria-hidden="true">
            <div className={styles.progressBarActive} />
          </div>
        </div>
      )}

      <div className={styles.mainGrid}>
        {/* Left Column: Ingestion / Refinement */}
        <div className={styles.leftColumn}>
          {activeProject?.description && (
            <div className={styles.optionCard}>
              <h3 className={styles.optionTitle}>Descrição Inicial do Projeto</h3>
              <p className={styles.optionDesc}>{activeProject.description}</p>
            </div>
          )}

          {/* Option 1: Automated Scan */}
          <div className={styles.optionCard}>
            <h3 className={styles.optionTitle}>
              <ScanSearch
                style={{ width: "1rem", height: "1rem", color: "#60a5fa" }}
                aria-hidden="true"
              />
              <span>Varredura Automática de Código</span>
            </h3>
            <p className={styles.optionDesc}>
              Aponte para o diretório local do projeto; a IA lê dependências e
              arquivos para atualizar o contexto técnico.
            </p>
            <div className={styles.scanInputRow}>
              <input
                type="text"
                aria-label="Caminho do diretório do projeto para varredura"
                value={workspaceScanPath}
                onChange={(e) => setWorkspaceScanPath(e.target.value)}
                placeholder={
                  activeProject?.rootPath ||
                  "ex: meu-projeto ou C:/projects/meu-projeto"
                }
                className={styles.textInput}
              />
              <button
                type="button"
                disabled={state.isLoading}
                onClick={() => {
                  const targetPath =
                    workspaceScanPath.trim() || activeProject?.rootPath || "";
                  void actions.autoGenerateContext(targetPath);
                }}
                className={styles.primaryButton}
              >
                {state.isScanning ? "Varrendo..." : "Escanear"}
              </button>
            </div>
          </div>

          {/* Option 2: Iterative AI Refinement */}
          <div className={styles.optionCard}>
            <h3 className={styles.optionTitle}>
              <Sparkles
                style={{ width: "1rem", height: "1rem", color: "#a5b4fc" }}
                aria-hidden="true"
              />
              <span>Refinar Contexto com IA</span>
            </h3>
            <p className={styles.optionDesc}>
              Adicione novas regras, decisões de arquitetura ou responda às
              perguntas da IA abaixo.
            </p>
            <textarea
              rows={4}
              aria-label="Instruções ou respostas para refinamento do contexto"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Descreva mudanças na stack, convenções Jira, módulos novos ou responda às perguntas da IA..."
              className={styles.manualTextarea}
            />
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                disabled={state.isLoading || !manualText.trim()}
                onClick={() => {
                  void actions.refineContextWithAi(manualText);
                  setManualText("");
                }}
                className={styles.refineButton}
              >
                {state.isScanning ? "Analisando..." : "Refinar com IA"}
              </button>
            </div>
          </div>

          {/* Clarification Questions */}
          {state.clarificationQuestions.length > 0 && (
            <div className={styles.clarificationCard}>
              <h4 className={styles.clarificationTitle}>
                <HelpCircle
                  style={{ width: "1rem", height: "1rem" }}
                  aria-hidden="true"
                />
                <span>Perguntas da IA para Aprimoramento:</span>
              </h4>
              <ul className={styles.questionsList}>
                {state.clarificationQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right Column: Active Context Editor */}
        <div className={styles.rightColumn}>
          <div>
            <div className={styles.editorHeader}>
              <label htmlFor="context-draft" className={styles.editorLabel}>
                Contexto Final Ativo (Usado em toda criação de tasks)
              </label>
              {saveSuccess && (
                <span className={styles.savedBadge} role="status">
                  <Check
                    style={{ width: "0.875rem", height: "0.875rem" }}
                    aria-hidden="true"
                  />
                  <span>Salvo com sucesso!</span>
                </span>
              )}
            </div>
            <textarea
              id="context-draft"
              rows={15}
              value={state.refinedContextDraft}
              onChange={(e) => actions.setDraft(e.target.value)}
              placeholder="O contexto compilado do projeto aparecerá aqui..."
              className={styles.draftTextarea}
            />
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: "0.5rem",
              paddingTop: "0.5rem",
            }}
          >
            <button
              type="button"
              disabled={state.isLoading || !state.refinedContextDraft.trim()}
              onClick={() => void handleSaveDraft()}
              className={styles.saveButton}
            >
              <Check
                style={{ width: "1rem", height: "1rem" }}
                aria-hidden="true"
              />
              <span>
                {activeProject
                  ? `Salvar Contexto em "${activeProject.name}"`
                  : "Cadastrar Projeto com este Contexto"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Per-Project Jira Routing Rules (Parent, Phase, Activity, SP) */}
      {activeProject && (
        <section
          aria-labelledby="task-rules-heading"
          className={styles.optionCard}
          style={{ marginTop: "0.5rem" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <h3 id="task-rules-heading" className={styles.optionTitle}>
              <Settings2
                style={{ width: "1rem", height: "1rem", color: "#60a5fa" }}
                aria-hidden="true"
              />
              <span>Regras de Parent, Phase & Activity ({activeProject.jiraProjectKey})</span>
            </h3>
            {rulesSaveSuccess && (
              <span className={styles.savedBadge} role="status">
                <Check
                  style={{ width: "0.875rem", height: "0.875rem" }}
                  aria-hidden="true"
                />
                <span>Regras salvas!</span>
              </span>
            )}
          </div>

          {rulesError && (
            <div
              role="alert"
              style={{
                backgroundColor: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                color: "#fca5a5",
                padding: "0.625rem 0.75rem",
                borderRadius: "var(--radius-md)",
                fontSize: "0.75rem",
              }}
            >
              {rulesError}
            </div>
          )}

          <TaskRulesEditor
            rules={rulesDraft}
            jiraProjectKey={activeProject.jiraProjectKey}
            onChange={setRulesDraft}
          />

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "0.5rem" }}>
            <button
              type="button"
              disabled={state.isLoading}
              onClick={() => void handleSaveRules()}
              className={styles.saveButton}
            >
              <Check
                style={{ width: "1rem", height: "1rem" }}
                aria-hidden="true"
              />
              <span>Salvar Regras em &quot;{activeProject.name}&quot;</span>
            </button>
          </div>
        </section>
      )}

      {/* Historical Tasks Deduplication Log */}
      {activeProject && (
        <section
          aria-labelledby="history-heading"
          className={styles.optionCard}
          style={{ marginTop: "0.5rem" }}
        >
          <h3 id="history-heading" className={styles.optionTitle}>
            <History
              style={{ width: "1rem", height: "1rem", color: "#60a5fa" }}
              aria-hidden="true"
            />
            <span>
              Histórico de Tasks Enviadas ({state.historicalTasks.length})
            </span>
          </h3>
          <p className={styles.optionDesc}>
            Estas tasks são enviadas à IA como memória do que já foi criado,
            evitando tarefas duplicadas.
          </p>

          {state.isLoadingHistory ? (
            <p className={styles.optionDesc}>Carregando histórico...</p>
          ) : state.historicalTasks.length === 0 ? (
            <p className={styles.optionDesc}>
              Nenhuma task registrada no histórico deste projeto ainda.
            </p>
          ) : (
            <ul
              role="list"
              style={{
                listStyle: "none",
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
                marginTop: "0.5rem",
              }}
            >
              {state.historicalTasks.map((item) => (
                <li
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                    padding: "0.625rem 0.75rem",
                    borderRadius: "var(--radius-md)",
                    backgroundColor: "var(--color-bg-input)",
                    border: "1px solid var(--color-border-subtle)",
                    fontSize: "0.75rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <strong style={{ color: "#93c5fd", fontFamily: "var(--font-mono)" }}>
                      {item.jiraIssueKey || `#${item.taskNumber}`}
                    </strong>
                    <span style={{ color: "var(--color-text-primary)" }}>
                      {item.summary}
                    </span>
                    <span style={{ color: "var(--color-text-dim)" }}>
                      ({item.storyPoints} SP)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void actions.removeHistoricalTask(item.id)}
                    aria-label={`Remover ${item.summary} do histórico`}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#f87171",
                      cursor: "pointer",
                      padding: "0.25rem",
                    }}
                  >
                    <Trash2
                      style={{ width: "0.875rem", height: "0.875rem" }}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};
