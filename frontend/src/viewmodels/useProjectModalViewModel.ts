import { useState, useEffect, useCallback } from "react";
import {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  JiraProjectSummary,
  TaskLanguage,
  ProjectJiraRules,
  ProjectTaskRule,
  createDefaultProjectJiraRules,
  resolveEffectiveTaskRules,
  isValidJiraProjectKey,
  isValidJiraIssueKey,
} from "../models/Project.js";
import * as projectApi from "../api/projectApi.js";
import * as systemApi from "../api/systemApi.js";

/**
 * Steps in the project creation/edit wizard.
 */
export type ProjectModalStep = "details" | "context";

/**
 * Reactive state exposed by {@link useProjectModalViewModel}.
 */
export interface ProjectModalState {
  step: ProjectModalStep;
  name: string;
  description: string;
  jiraProjectKey: string;
  jiraParentKey: string;
  jiraIssueType: string;
  taskLanguage: TaskLanguage;
  rootPath: string;
  contextMarkdown: string;
  jiraRules: ProjectJiraRules;
  clarificationQuestions: string[];
  clarificationAnswers: string;
  jiraProjects: JiraProjectSummary[];
  isLoadingJiraProjects: boolean;
  isGeneratingContext: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
}

/**
 * Action callbacks exposed by {@link useProjectModalViewModel}.
 */
export interface ProjectModalActions {
  setStep: (step: ProjectModalStep) => void;
  setName: (value: string) => void;
  setDescription: (value: string) => void;
  setJiraProjectKey: (value: string) => void;
  setJiraParentKey: (value: string) => void;
  setJiraIssueType: (value: string) => void;
  setTaskLanguage: (value: TaskLanguage) => void;
  setRootPath: (value: string) => void;
  setContextMarkdown: (value: string) => void;
  updateJiraRules: (patch: Partial<ProjectJiraRules>) => void;
  setClarificationAnswers: (value: string) => void;
  loadJiraProjects: () => Promise<void>;
  selectDiscoveredJiraProject: (key: string) => void;
  handleGenerateContext: (useAnswers?: boolean) => Promise<void>;
  handleSubmit: () => Promise<boolean>;
  clearError: () => void;
}

export interface UseProjectModalParams {
  isOpen: boolean;
  editingProject?: Project | null;
  onCreateProject: (input: CreateProjectInput) => Promise<Project>;
  onUpdateProject?: (id: string, input: UpdateProjectInput) => Promise<Project>;
  onClose: () => void;
}

/**
 * ViewModel for the 2-step Project Creation & Edit modal.
 * Step 1 collects project metadata and a natural-language description (with optional Jira lookup).
 * Step 2 uses Gemini AI to synthesize the reusable technical context markdown (with optional Q&A refinement).
 */
export function useProjectModalViewModel({
  isOpen,
  editingProject,
  onCreateProject,
  onUpdateProject,
  onClose,
}: UseProjectModalParams): {
  state: ProjectModalState;
  actions: ProjectModalActions;
} {
  const [step, setStep] = useState<ProjectModalStep>("details");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [jiraProjectKey, setJiraProjectKey] = useState("");
  const [jiraParentKey, setJiraParentKey] = useState("");
  const [jiraIssueType, setJiraIssueType] = useState("Task");
  const [taskLanguage, setTaskLanguage] = useState<TaskLanguage>("pt-BR");
  const [rootPath, setRootPath] = useState("");
  const [contextMarkdown, setContextMarkdown] = useState("");
  const [jiraRules, setJiraRules] = useState<ProjectJiraRules>(
    createDefaultProjectJiraRules(),
  );
  const [clarificationQuestions, setClarificationQuestions] = useState<
    string[]
  >([]);
  const [clarificationAnswers, setClarificationAnswers] = useState("");
  const [jiraProjects, setJiraProjects] = useState<JiraProjectSummary[]>([]);
  const [isLoadingJiraProjects, setIsLoadingJiraProjects] = useState(false);
  const [isGeneratingContext, setIsGeneratingContext] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset or hydrate form fields whenever modal opens or target project changes.
  useEffect(() => {
    if (!isOpen) return;

    setStep("details");
    setErrorMessage(null);
    setClarificationQuestions([]);
    setClarificationAnswers("");

    if (editingProject) {
      const effectiveRules = resolveEffectiveTaskRules(editingProject);
      setName(editingProject.name);
      setDescription(editingProject.description || "");
      setJiraProjectKey(editingProject.jiraProjectKey);
      setJiraParentKey(editingProject.jiraParentKey || "");
      setJiraIssueType(editingProject.jiraIssueType || "Task");
      setTaskLanguage(editingProject.taskLanguage || "pt-BR");
      setRootPath(editingProject.rootPath || "");
      setContextMarkdown(editingProject.contextMarkdown || "");
      setJiraRules({
        ...(editingProject.jiraRules || createDefaultProjectJiraRules()),
        taskRules: effectiveRules,
      });
    } else {
      setName("");
      setDescription("");
      setJiraProjectKey("");
      setJiraParentKey("");
      setJiraIssueType("Task");
      setTaskLanguage("pt-BR");
      setRootPath("");
      setContextMarkdown("");
      setJiraRules(createDefaultProjectJiraRules());
    }
  }, [isOpen, editingProject]);

  const updateJiraRules = useCallback((patch: Partial<ProjectJiraRules>) => {
    setJiraRules((prev) => ({ ...prev, ...patch }));
  }, []);

  const loadJiraProjects = useCallback(async () => {
    setIsLoadingJiraProjects(true);
    setErrorMessage(null);
    try {
      const list = await systemApi.fetchJiraProjects();
      setJiraProjects(list);
      if (list.length === 0) {
        setErrorMessage("Nenhum projeto acessível encontrado no Jira.");
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Falha ao carregar projetos do Jira.",
      );
    } finally {
      setIsLoadingJiraProjects(false);
    }
  }, []);

  const selectDiscoveredJiraProject = useCallback(
    (key: string) => {
      const upper = key.toUpperCase();
      setJiraProjectKey(upper);
      if (!name.trim()) {
        const found = jiraProjects.find((p) => p.key === upper);
        if (found) setName(found.name);
      }
    },
    [jiraProjects, name],
  );

  const validateDetails = useCallback((): string | null => {
    if (!name.trim()) return "O nome do projeto é obrigatório.";
    if (!jiraProjectKey.trim()) {
      return "A chave do projeto no Jira (Jira Project Key) é obrigatória.";
    }
    if (!isValidJiraProjectKey(jiraProjectKey)) {
      return "Chave Jira inválida. Use letras maiúsculas, números ou underscore (ex: PROJ, IMPCT).";
    }
    for (const rule of jiraRules.taskRules || []) {
      if (!rule.name.trim()) {
        return "Todas as regras de categoria precisam ter um nome.";
      }
      if (!isValidJiraIssueKey(rule.parentKey)) {
        return `Parent Key inválido na regra "${rule.name}": "${rule.parentKey}". Use CHAVE-123 ou deixe em branco.`;
      }
    }
    return null;
  }, [name, jiraProjectKey, jiraRules.taskRules]);

  const handleGenerateContext = useCallback(
    async (useAnswers: boolean = false) => {
      const detailError = validateDetails();
      if (detailError) {
        setErrorMessage(detailError);
        return;
      }

      if (!description.trim() && !rootPath.trim()) {
        setErrorMessage(
          "Descreva o projeto (ou informe o caminho do código) para que a IA gere o contexto.",
        );
        return;
      }

      setIsGeneratingContext(true);
      setErrorMessage(null);
      setStep("context");

      try {
        const result = await projectApi.generateProjectContext({
          projectName: name.trim(),
          jiraProjectKey: jiraProjectKey.trim().toUpperCase(),
          description: description.trim(),
          rootPath: rootPath.trim() || undefined,
          taskLanguage,
          existingContext: useAnswers ? contextMarkdown : undefined,
          clarificationAnswers: useAnswers
            ? clarificationAnswers.trim()
            : undefined,
        });

        setContextMarkdown(result.refinedContext);
        setClarificationQuestions(result.clarificationQuestions || []);
        if (useAnswers) {
          setClarificationAnswers("");
        }
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Falha ao gerar contexto com a IA.",
        );
      } finally {
        setIsGeneratingContext(false);
      }
    },
    [
      validateDetails,
      description,
      rootPath,
      name,
      jiraProjectKey,
      taskLanguage,
      contextMarkdown,
      clarificationAnswers,
    ],
  );

  const handleSubmit = useCallback(async (): Promise<boolean> => {
    const detailError = validateDetails();
    if (detailError) {
      setErrorMessage(detailError);
      setStep("details");
      return false;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const sanitizedRules: ProjectTaskRule[] = (jiraRules.taskRules || []).map(
      (r) => ({
        ...r,
        name: r.name.trim(),
        parentKey: r.parentKey.trim().toUpperCase(),
        phase: r.phase.trim(),
        activity: r.activity.trim(),
      }),
    );

    // Derive legacy jiraParentKey directly from the default routing rule to avoid duplicate inputs.
    const defaultRule =
      sanitizedRules.find((r) => r.isDefault) || sanitizedRules[0];
    const derivedParentKey = (defaultRule?.parentKey || jiraParentKey)
      .trim()
      .toUpperCase();

    const payload: CreateProjectInput = {
      name: name.trim(),
      description: description.trim(),
      jiraProjectKey: jiraProjectKey.trim().toUpperCase(),
      jiraParentKey: derivedParentKey,
      jiraIssueType: jiraIssueType.trim() || "Task",
      taskLanguage,
      rootPath: rootPath.trim(),
      contextMarkdown,
      jiraRules: {
        ...jiraRules,
        taskRules: sanitizedRules,
      },
    };

    try {
      if (editingProject && onUpdateProject) {
        await onUpdateProject(editingProject.id, payload);
      } else {
        await onCreateProject(payload);
      }
      onClose();
      return true;
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao salvar projeto.",
      );
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [
    validateDetails,
    name,
    description,
    jiraProjectKey,
    jiraParentKey,
    jiraIssueType,
    taskLanguage,
    rootPath,
    contextMarkdown,
    jiraRules,
    editingProject,
    onUpdateProject,
    onCreateProject,
    onClose,
  ]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    state: {
      step,
      name,
      description,
      jiraProjectKey,
      jiraParentKey,
      jiraIssueType,
      taskLanguage,
      rootPath,
      contextMarkdown,
      jiraRules,
      clarificationQuestions,
      clarificationAnswers,
      jiraProjects,
      isLoadingJiraProjects,
      isGeneratingContext,
      isSubmitting,
      errorMessage,
    },
    actions: {
      setStep,
      setName,
      setDescription,
      setJiraProjectKey,
      setJiraParentKey,
      setJiraIssueType,
      setTaskLanguage,
      setRootPath,
      setContextMarkdown,
      updateJiraRules,
      setClarificationAnswers,
      loadJiraProjects,
      selectDiscoveredJiraProject,
      handleGenerateContext,
      handleSubmit,
      clearError,
    },
  };
}
