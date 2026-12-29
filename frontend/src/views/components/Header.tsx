import React from "react";
import { Project } from "../../models/Project.js";
import { SystemHealthStatus } from "../../models/SystemStatus.js";
import {
  FolderGit2,
  Plus,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
} from "lucide-react";
import styles from "./Header.module.css";

/**
 * Props for {@link Header}.
 */
export interface HeaderProps {
  projects: Project[];
  selectedProject: Project | null;
  health: SystemHealthStatus | null;
  onSelectProject: (id: string) => void;
  onOpenCreateProjectModal: () => void;
}

/**
 * Top application banner displaying branding, active project selector,
 * project creation trigger, and live backend/Jira mode status.
 */
export const Header: React.FC<HeaderProps> = ({
  projects,
  selectedProject,
  health,
  onSelectProject,
  onOpenCreateProjectModal,
}) => {
  const renderStatusPill = () => {
    if (!health) {
      return (
        <div role="status" className={styles.statusPill}>
          <span>Verificando API...</span>
        </div>
      );
    }

    if (health.status === "offline") {
      return (
        <div
          role="status"
          className={`${styles.statusPill} ${styles.statusOffline}`}
        >
          <WifiOff className={styles.statusIcon} aria-hidden="true" />
          <span>API Offline</span>
        </div>
      );
    }

    if (!health.geminiConfigured) {
      return (
        <div
          role="status"
          className={`${styles.statusPill} ${styles.statusWarning}`}
        >
          <AlertTriangle className={styles.statusIcon} aria-hidden="true" />
          <span>Gemini sem chave</span>
        </div>
      );
    }

    if (health.dryRun) {
      return (
        <div
          role="status"
          className={`${styles.statusPill} ${styles.statusWarning}`}
        >
          <AlertTriangle className={styles.statusIcon} aria-hidden="true" />
          <span>Modo Dry-Run</span>
        </div>
      );
    }

    return (
      <div
        role="status"
        className={`${styles.statusPill} ${styles.statusLive}`}
      >
        <CheckCircle2 className={styles.statusIcon} aria-hidden="true" />
        <span>Jira Live</span>
      </div>
    );
  };

  return (
    <header role="banner" className={styles.header}>
      <div className={styles.brand}>
        <div className={styles.logoIcon} aria-hidden="true">
          <FolderGit2 className={styles.logoSvg} />
        </div>
        <div>
          <h1 className={styles.title}>Jira AI Flow</h1>
          <p className={styles.subtitle}>Orquestrador de Tarefas com IA & MCP</p>
        </div>
      </div>

      <div className={styles.actionsGroup}>
        <div className={styles.selectorWrapper}>
          <label htmlFor="project-select" className={styles.selectorLabel}>
            Projeto Ativo:
          </label>
          <select
            id="project-select"
            value={selectedProject?.id || ""}
            onChange={(e) => onSelectProject(e.target.value)}
            className={styles.selectInput}
            aria-label="Selecionar projeto ativo"
          >
            {projects.length === 0 ? (
              <option value="" disabled>
                Nenhum projeto cadastrado
              </option>
            ) : (
              projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name} ({proj.jiraProjectKey})
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenCreateProjectModal}
          className={styles.newProjectButton}
          aria-label="Cadastrar novo projeto"
        >
          <Plus className={styles.buttonIcon} aria-hidden="true" />
          <span>Novo Projeto</span>
        </button>

        {renderStatusPill()}
      </div>
    </header>
  );
};
