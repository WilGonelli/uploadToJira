import { useState, useEffect, useCallback } from "react";
import {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
} from "../models/Project.js";
import { HistoricalTask } from "../models/HistoricalTask.js";
import * as projectApi from "../api/projectApi.js";

/**
 * Reactive state exposed by {@link useProjectContextViewModel}.
 */
export interface ProjectContextState {
  projects: Project[];
  selectedProject: Project | null;
  historicalTasks: HistoricalTask[];
  isLoading: boolean;
  isLoadingHistory: boolean;
  isScanning: boolean;
  scanStepMessage: string;
  error: string | null;
  clarificationQuestions: string[];
  refinedContextDraft: string;
  isContextReady: boolean;
}

/**
 * Actions exposed by {@link useProjectContextViewModel}.
 */
export interface ProjectContextActions {
  reloadProjects: () => Promise<void>;
  selectProject: (projectId: string) => void;
  createNewProject: (input: CreateProjectInput) => Promise<Project>;
  updateProjectDetails: (
    projectId: string,
    input: UpdateProjectInput,
  ) => Promise<Project>;
  deleteProjectById: (projectId: string) => Promise<boolean>;
  updateProjectContext: (
    projectId: string,
    contextMarkdown: string,
  ) => Promise<boolean>;
  setDraft: (markdown: string) => void;
  refineContextWithAi: (manualContext: string) => Promise<void>;
  autoGenerateContext: (rootPath: string) => Promise<void>;
  loadProjectHistory: (projectId: string) => Promise<void>;
  removeHistoricalTask: (historyId: string) => Promise<void>;
  clearError: () => void;
}

/**
 * ViewModel managing the active project list, project context editing,
 * AI refinement, codebase scanning, and historical task deduplication log.
 */
export function useProjectContextViewModel(): {
  state: ProjectContextState;
  actions: ProjectContextActions;
} {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [historicalTasks, setHistoricalTasks] = useState<HistoricalTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanStepMessage, setScanStepMessage] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [clarificationQuestions, setClarificationQuestions] = useState<
    string[]
  >([]);
  const [refinedContextDraft, setRefinedContextDraft] = useState<string>("");
  const [isContextReady, setIsContextReady] = useState<boolean>(false);

  const loadProjectHistory = useCallback(async (projectId: string) => {
    if (!projectId) {
      setHistoricalTasks([]);
      return;
    }
    setIsLoadingHistory(true);
    try {
      const items = await projectApi.fetchProjectHistory(projectId);
      setHistoricalTasks(items);
    } catch {
      setHistoricalTasks([]);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  const reloadProjects = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await projectApi.fetchProjects();
      setProjects(data);
      setSelectedProject((current) => {
        if (current) {
          const refreshed = data.find((p) => p.id === current.id);
          if (refreshed) {
            setRefinedContextDraft(refreshed.contextMarkdown);
            setIsContextReady(Boolean(refreshed.contextMarkdown.trim()));
            return refreshed;
          }
        }
        const first = data[0] ?? null;
        setRefinedContextDraft(first?.contextMarkdown || "");
        setIsContextReady(Boolean(first?.contextMarkdown.trim()));
        return first;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadProjects();
  }, [reloadProjects]);

  useEffect(() => {
    if (selectedProject?.id) {
      void loadProjectHistory(selectedProject.id);
    } else {
      setHistoricalTasks([]);
    }
  }, [selectedProject?.id, loadProjectHistory]);

  const selectProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId) || null;
      setSelectedProject(target);
      setRefinedContextDraft(target?.contextMarkdown || "");
      setClarificationQuestions([]);
      setIsContextReady(Boolean(target?.contextMarkdown.trim()));
      setError(null);
    },
    [projects],
  );

  const createNewProject = useCallback(
    async (input: CreateProjectInput): Promise<Project> => {
      setIsLoading(true);
      setError(null);
      try {
        const created = await projectApi.createProject(input);
        setProjects((prev) => [created, ...prev]);
        setSelectedProject(created);
        setRefinedContextDraft(created.contextMarkdown || "");
        setClarificationQuestions([]);
        setIsContextReady(Boolean(created.contextMarkdown.trim()));
        return created;
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to create project";
        setError(message);
        throw new Error(message);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const updateProjectDetails = useCallback(
    async (projectId: string, input: UpdateProjectInput): Promise<Project> => {
      setIsLoading(true);
      setError(null);
      try {
        const updated = await projectApi.updateProject(projectId, input);
        setProjects((prev) =>
          prev.map((p) => (p.id === projectId ? updated : p)),
        );
        setSelectedProject((prev) => (prev?.id === projectId ? updated : prev));
        if (input.contextMarkdown !== undefined) {
          setRefinedContextDraft(updated.contextMarkdown);
          setIsContextReady(Boolean(updated.contextMarkdown.trim()));
        }
        return updated;
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to update project";
        setError(message);
        throw new Error(message);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const deleteProjectById = useCallback(
    async (projectId: string): Promise<boolean> => {
      setIsLoading(true);
      setError(null);
      try {
        await projectApi.deleteProject(projectId);
        setProjects((prev) => {
          const remaining = prev.filter((p) => p.id !== projectId);
          setSelectedProject((current) => {
            if (current?.id !== projectId) return current;
            const next = remaining[0] ?? null;
            setRefinedContextDraft(next?.contextMarkdown || "");
            setClarificationQuestions([]);
            setIsContextReady(Boolean(next?.contextMarkdown.trim()));
            return next;
          });
          return remaining;
        });
        return true;
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to delete project",
        );
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const updateProjectContext = useCallback(
    async (projectId: string, contextMarkdown: string): Promise<boolean> => {
      try {
        await updateProjectDetails(projectId, { contextMarkdown });
        return true;
      } catch {
        return false;
      }
    },
    [updateProjectDetails],
  );

  const setDraft = useCallback((markdown: string) => {
    setRefinedContextDraft(markdown);
  }, []);

  const refineContextWithAi = useCallback(
    async (manualContext: string) => {
      setIsLoading(true);
      setIsScanning(true);
      setScanStepMessage(
        "A IA está analisando a descrição e refinando o contexto do projeto...",
      );
      setError(null);
      try {
        const result = await projectApi.generateProjectContext({
          projectName: selectedProject?.name,
          jiraProjectKey: selectedProject?.jiraProjectKey,
          description: selectedProject?.description || manualContext,
          existingContext: refinedContextDraft || undefined,
          clarificationAnswers: refinedContextDraft
            ? manualContext
            : undefined,
          taskLanguage: selectedProject?.taskLanguage || "pt-BR",
        });
        setRefinedContextDraft(result.refinedContext);
        setClarificationQuestions(result.clarificationQuestions || []);
        setIsContextReady(result.isReady);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to refine context with AI",
        );
      } finally {
        setIsLoading(false);
        setIsScanning(false);
        setScanStepMessage("");
      }
    },
    [selectedProject, refinedContextDraft],
  );

  const autoGenerateContext = useCallback(
    async (rootPath: string) => {
      setIsLoading(true);
      setIsScanning(true);
      setScanStepMessage(
        "Inspecionando estrutura de arquivos e dependências do repositório...",
      );
      setError(null);
      try {
        const result = await projectApi.generateProjectContext({
          projectName: selectedProject?.name,
          jiraProjectKey: selectedProject?.jiraProjectKey,
          description: selectedProject?.description,
          rootPath,
          taskLanguage: selectedProject?.taskLanguage || "pt-BR",
        });
        setRefinedContextDraft(result.refinedContext);
        setClarificationQuestions(result.clarificationQuestions || []);
        setIsContextReady(result.isReady);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to auto-generate context from codebase",
        );
      } finally {
        setIsLoading(false);
        setIsScanning(false);
        setScanStepMessage("");
      }
    },
    [selectedProject],
  );

  const removeHistoricalTask = useCallback(async (historyId: string) => {
    try {
      await projectApi.deleteHistoricalTask(historyId);
      setHistoricalTasks((prev) => prev.filter((item) => item.id !== historyId));
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to remove historical task",
      );
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    state: {
      projects,
      selectedProject,
      historicalTasks,
      isLoading,
      isLoadingHistory,
      isScanning,
      scanStepMessage,
      error,
      clarificationQuestions,
      refinedContextDraft,
      isContextReady,
    },
    actions: {
      reloadProjects,
      selectProject,
      createNewProject,
      updateProjectDetails,
      deleteProjectById,
      updateProjectContext,
      setDraft,
      refineContextWithAi,
      autoGenerateContext,
      loadProjectHistory,
      removeHistoricalTask,
      clearError,
    },
  };
}
