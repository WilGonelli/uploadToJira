import { useState, useCallback, useEffect } from "react";
import {
  JiraTask,
  TaskUploadResult,
  buildWeeklyTrainingTasks,
} from "../models/JiraTask.js";
import { Project, resolveEffectiveTaskRules } from "../models/Project.js";
import * as taskApi from "../api/taskApi.js";

/**
 * Reactive state exposed by {@link useTaskPlannerViewModel}.
 */
export interface TaskPlannerState {
  userPrompt: string;
  plannedTasks: JiraTask[];
  isLoading: boolean;
  isUploading: boolean;
  error: string | null;
  uploadResult: TaskUploadResult | null;
}

/**
 * Actions exposed by {@link useTaskPlannerViewModel}.
 */
export interface TaskPlannerActions {
  setUserPrompt: (prompt: string) => void;
  handlePlanTasks: (projectId: string) => Promise<void>;
  handleUpdateTaskCard: (index: number, updatedTask: Partial<JiraTask>) => void;
  handleRemoveTaskCard: (index: number) => void;
  handleAddTaskCard: (project?: Project | null) => void;
  handleGenerateWeeklyTasks: (project: Project | null) => void;
  handleUploadToJira: (projectId: string) => Promise<void>;
  clearUploadResult: () => void;
  clearError: () => void;
}

function generateLocalTaskId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * ViewModel governing AI task planning, manual card editing,
 * and batch Jira upload scoped to the active project.
 */
export function useTaskPlannerViewModel(activeProjectId?: string): {
  state: TaskPlannerState;
  actions: TaskPlannerActions;
} {
  const [userPrompt, setUserPrompt] = useState<string>("");
  const [plannedTasks, setPlannedTasks] = useState<JiraTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<TaskUploadResult | null>(
    null,
  );

  // Reset planned tasks when switching projects to prevent accidental cross-project uploads.
  useEffect(() => {
    setPlannedTasks([]);
    setUploadResult(null);
    setError(null);
  }, [activeProjectId]);

  const handlePlanTasks = useCallback(
    async (projectId: string) => {
      if (!projectId) {
        setError("Selecione um projeto antes de planejar tarefas.");
        return;
      }
      if (!userPrompt.trim()) {
        setError("Descreva o requisito ou funcionalidade para a IA planejar.");
        return;
      }

      setIsLoading(true);
      setError(null);
      setUploadResult(null);

      try {
        const tasks = await taskApi.planTasks(projectId, userPrompt.trim());
        setPlannedTasks(
          tasks.map((task, idx) => ({
            ...task,
            id: task.id || generateLocalTaskId(),
            number: task.number || String(idx + 1).padStart(2, "0"),
          })),
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Falha ao planejar tarefas com a IA.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [userPrompt],
  );

  const handleUpdateTaskCard = useCallback(
    (index: number, updatedTask: Partial<JiraTask>) => {
      setPlannedTasks((prev) =>
        prev.map((task, idx) =>
          idx === index ? { ...task, ...updatedTask } : task,
        ),
      );
    },
    [],
  );

  const handleRemoveTaskCard = useCallback((index: number) => {
    setPlannedTasks((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((task, idx) => ({
          ...task,
          number: String(idx + 1).padStart(2, "0"),
        })),
    );
  }, []);

  const handleAddTaskCard = useCallback((project?: Project | null) => {
    const defaultRule = project
      ? resolveEffectiveTaskRules(project).find((r) => r.isDefault) ||
        resolveEffectiveTaskRules(project)[0]
      : undefined;

    setPlannedTasks((prev) => [
      ...prev,
      {
        id: generateLocalTaskId(),
        number: String(prev.length + 1).padStart(2, "0"),
        summary: "Nova tarefa personalizada",
        status: "OPEN",
        parent: defaultRule?.parentKey || project?.jiraParentKey || "",
        storyPoints:
          defaultRule?.defaultStoryPoints ||
          project?.jiraRules?.defaultStoryPoints ||
          1,
        phase: defaultRule?.phase || project?.jiraRules?.defaultPhase || "",
        activity:
          defaultRule?.activity || project?.jiraRules?.defaultActivity || "",
        assign: "me",
        jiraDescription:
          "Descreva os objetivos técnicos e o escopo da implementação.",
        dod: "1. Funcionalidade implementada conforme escopo\n2. Verificações de qualidade aprovadas",
        implementation: "",
      },
    ]);
  }, []);

  const handleGenerateWeeklyTasks = useCallback((project: Project | null) => {
    if (!project) {
      setError("Selecione um projeto antes de gerar as tasks semanais padrão.");
      return;
    }

    setError(null);
    setUploadResult(null);

    setPlannedTasks((prev) => {
      const existingKeys = new Set(
        prev.map((t) => `${t.summary.trim().toLowerCase()}::${t.assign.trim().toLowerCase()}`),
      );
      const generated = buildWeeklyTrainingTasks(
        project,
        prev.length,
        generateLocalTaskId,
      );
      const uniqueNew = generated.filter(
        (t) =>
          !existingKeys.has(
            `${t.summary.trim().toLowerCase()}::${t.assign.trim().toLowerCase()}`,
          ),
      );

      if (uniqueNew.length === 0) {
        setError("As tasks semanais padrão já estão na lista atual.");
        return prev;
      }

      return [...prev, ...uniqueNew].map((task, idx) => ({
        ...task,
        number: String(idx + 1).padStart(2, "0"),
      }));
    });
  }, []);

  const handleUploadToJira = useCallback(
    async (projectId: string) => {
      if (!projectId) {
        setError("Selecione um projeto antes de enviar tarefas ao Jira.");
        return;
      }
      if (plannedTasks.length === 0) {
        setError("Nenhuma tarefa planejada para envio.");
        return;
      }

      setIsUploading(true);
      setError(null);

      try {
        const result = await taskApi.uploadTasks(projectId, plannedTasks);
        setUploadResult(result);

        // Merge returned issue keys into matching local cards so successful items stay linked.
        if (result.successfulTasks.length > 0) {
          const uploadedByNumber = new Map<string, JiraTask>();
          const uploadedById = new Map<string, JiraTask>();
          for (const uploaded of result.successfulTasks) {
            if (uploaded.id) uploadedById.set(uploaded.id, uploaded);
            uploadedByNumber.set(uploaded.number, uploaded);
          }

          setPlannedTasks((prev) =>
            prev.map((task) => {
              const match =
                (task.id && uploadedById.get(task.id)) ||
                uploadedByNumber.get(task.number);
              return match
                ? {
                    ...task,
                    jiraIssueKey: match.jiraIssueKey,
                    jiraIssueUrl: match.jiraIssueUrl,
                  }
                : task;
            }),
          );
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Falha ao enviar tarefas para o Jira.",
        );
      } finally {
        setIsUploading(false);
      }
    },
    [plannedTasks],
  );

  const clearUploadResult = useCallback(() => setUploadResult(null), []);
  const clearError = useCallback(() => setError(null), []);

  return {
    state: {
      userPrompt,
      plannedTasks,
      isLoading,
      isUploading,
      error,
      uploadResult,
    },
    actions: {
      setUserPrompt,
      handlePlanTasks,
      handleUpdateTaskCard,
      handleRemoveTaskCard,
      handleAddTaskCard,
      handleGenerateWeeklyTasks,
      handleUploadToJira,
      clearUploadResult,
      clearError,
    },
  };
}
