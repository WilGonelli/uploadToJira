import React from "react";
import {
  ProjectTaskRule,
  createImpctPresetTaskRules,
} from "../../models/Project.js";
import { Plus, Trash2, Sparkles } from "lucide-react";
import styles from "./TaskRulesEditor.module.css";

/**
 * Props for {@link TaskRulesEditor}.
 */
export interface TaskRulesEditorProps {
  rules: ProjectTaskRule[];
  jiraProjectKey?: string;
  onChange: (rules: ProjectTaskRule[]) => void;
}

function makeRuleId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `rule-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Accessible editor for per-project Jira routing rules (Parent Key, Phase, Activity,
 * default Story Points, and summary match keywords).
 */
export const TaskRulesEditor: React.FC<TaskRulesEditorProps> = ({
  rules,
  jiraProjectKey = "",
  onChange,
}) => {
  const handleUpdateRule = (
    index: number,
    patch: Partial<ProjectTaskRule>,
  ) => {
    const next = rules.map((rule, idx) =>
      idx === index ? { ...rule, ...patch } : rule,
    );
    onChange(next);
  };

  const handleSetDefault = (index: number) => {
    const next = rules.map((rule, idx) => ({
      ...rule,
      isDefault: idx === index,
    }));
    onChange(next);
  };

  const handleAddRule = () => {
    const prefix = jiraProjectKey.trim().toUpperCase();
    onChange([
      ...rules,
      {
        id: makeRuleId(),
        name: "Nova Categoria",
        parentKey: prefix ? `${prefix}-` : "",
        phase: "",
        activity: "",
        defaultStoryPoints: 1,
        matchKeywords: [],
        isDefault: rules.length === 0,
      },
    ]);
  };

  const handleRemoveRule = (index: number) => {
    const target = rules[index];
    if (rules.length <= 1) return;
    const filtered = rules.filter((_, idx) => idx !== index);
    if (target.isDefault && filtered.length > 0) {
      filtered[0] = { ...filtered[0], isDefault: true };
    }
    onChange(filtered);
  };

  const handleApplyImpctPreset = () => {
    onChange(createImpctPresetTaskRules());
  };

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <p className={styles.helper}>
          Defina Parent Key, Phase, Activity e Story Points para cada categoria
          de task deste projeto.
        </p>
        <div className={styles.toolbarActions}>
          <button
            type="button"
            onClick={handleApplyImpctPreset}
            className={styles.presetButton}
          >
            <Sparkles
              style={{ width: "0.75rem", height: "0.75rem" }}
              aria-hidden="true"
            />
            <span>Carregar preset IMPCT</span>
          </button>
          <button
            type="button"
            onClick={handleAddRule}
            className={styles.actionButton}
          >
            <Plus
              style={{ width: "0.75rem", height: "0.75rem" }}
              aria-hidden="true"
            />
            <span>Adicionar Regra</span>
          </button>
        </div>
      </div>

      <div className={styles.ruleList}>
        {rules.map((rule, index) => (
          <fieldset
            key={rule.id}
            className={`${styles.ruleCard} ${rule.isDefault ? styles.ruleCardDefault : ""}`}
          >
            <div className={styles.ruleHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <legend
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--color-text-primary)",
                  }}
                >
                  {rule.name || `Regra ${index + 1}`}
                </legend>
                {rule.isDefault && (
                  <span className={styles.defaultBadge}>Padrão (Fallback)</span>
                )}
              </div>

              <div className={styles.headerControls}>
                {!rule.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(index)}
                    className={styles.actionButton}
                    style={{ padding: "0.2rem 0.5rem", fontSize: "0.6875rem" }}
                  >
                    Tornar padrão
                  </button>
                )}
                {rules.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveRule(index)}
                    className={styles.deleteButton}
                    aria-label={`Remover regra ${rule.name || index + 1}`}
                  >
                    <Trash2
                      style={{ width: "0.875rem", height: "0.875rem" }}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
            </div>

            <div className={styles.gridFields}>
              <div className={styles.field}>
                <label htmlFor={`rule-name-${rule.id}`} className={styles.label}>
                  Categoria
                </label>
                <input
                  id={`rule-name-${rule.id}`}
                  type="text"
                  value={rule.name}
                  onChange={(e) =>
                    handleUpdateRule(index, { name: e.target.value })
                  }
                  placeholder="ex: Testes / QA"
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label
                  htmlFor={`rule-parent-${rule.id}`}
                  className={styles.label}
                >
                  Parent Key
                </label>
                <input
                  id={`rule-parent-${rule.id}`}
                  type="text"
                  value={rule.parentKey}
                  onChange={(e) =>
                    handleUpdateRule(index, {
                      parentKey: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder={
                    jiraProjectKey ? `ex: ${jiraProjectKey}-100` : "ex: PROJ-100"
                  }
                  className={`${styles.input} ${styles.inputMono}`}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor={`rule-phase-${rule.id}`} className={styles.label}>
                  Phase
                </label>
                <input
                  id={`rule-phase-${rule.id}`}
                  type="text"
                  value={rule.phase}
                  onChange={(e) =>
                    handleUpdateRule(index, { phase: e.target.value })
                  }
                  placeholder="ex: 3"
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label
                  htmlFor={`rule-activity-${rule.id}`}
                  className={styles.label}
                >
                  Activity
                </label>
                <input
                  id={`rule-activity-${rule.id}`}
                  type="text"
                  value={rule.activity}
                  onChange={(e) =>
                    handleUpdateRule(index, { activity: e.target.value })
                  }
                  placeholder="ex: 5"
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor={`rule-sp-${rule.id}`} className={styles.label}>
                  SP Padrão
                </label>
                <input
                  id={`rule-sp-${rule.id}`}
                  type="number"
                  min="0"
                  step="0.5"
                  value={rule.defaultStoryPoints ?? ""}
                  onChange={(e) =>
                    handleUpdateRule(index, {
                      defaultStoryPoints:
                        e.target.value === ""
                          ? undefined
                          : parseFloat(e.target.value),
                    })
                  }
                  placeholder="1"
                  className={styles.input}
                />
              </div>
            </div>

            {!rule.isDefault && (
              <div className={styles.field}>
                <label
                  htmlFor={`rule-keywords-${rule.id}`}
                  className={styles.label}
                >
                  Palavras-chave de identificação (separadas por vírgula)
                </label>
                <input
                  id={`rule-keywords-${rule.id}`}
                  type="text"
                  value={rule.matchKeywords.join(", ")}
                  onChange={(e) =>
                    handleUpdateRule(index, {
                      matchKeywords: e.target.value
                        .split(",")
                        .map((k) => k.trim())
                        .filter((k) => k.length > 0),
                    })
                  }
                  placeholder="ex: test, teste, vitest, qa"
                  className={styles.input}
                />
              </div>
            )}
          </fieldset>
        ))}
      </div>
    </div>
  );
};
