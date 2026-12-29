import { useState, useCallback, useEffect } from "react";
import { JiraTask } from "../models/JiraTask.js";
import { TaskComment } from "../models/TaskComment.js";
import * as taskApi from "../api/taskApi.js";
import * as commentApi from "../api/commentApi.js";

/**
 * Reactive state exposed by {@link useMyTasksViewModel}.
 */
export interface MyTasksState {
  projectKey: string;
  statusCategory: string;
  onlyMyTasks: boolean;
  onlyCurrentSprint: boolean;
  assignedTasks: JiraTask[];
  isLoading: boolean;
  error: string | null;
  selectedTaskForComment: JiraTask | null;
  isCommentModalOpen: boolean;
  generatedCommentDraft: TaskComment | null;
  isGeneratingComment: boolean;
  isUploadingComment: boolean;
  commentError: string | null;
  commentSuccessMessage: string | null;
}

/**
 * Actions exposed by {@link useMyTasksViewModel}.
 */
export interface MyTasksActions {
  setProjectKey: (key: string) => void;
  setStatusCategory: (category: string) => void;
  setOnlyMyTasks: (onlyMine: boolean) => void;
  setOnlyCurrentSprint: (onlyCurrent: boolean) => void;
  loadAssignedTasks: (
    projectKeyOverride?: string,
    statusCategoryOverride?: string,
    onlyMyTasksOverride?: boolean,
    onlyCurrentSprintOverride?: boolean,
  ) => Promise<void>;
  openCommentModal: (task: JiraTask) => void;
  closeCommentModal: () => void;
  handleGenerateComment: (params?: {
    projectId?: string;
    rootPath?: string;
  }) => Promise<void>;
  handleUpdateCommentMarkdown: (markdown: string) => void;
  handleUploadCommentToJira: () => Promise<void>;
  clearError: () => void;
}

/**
 * ViewModel governing Jira issue querying and AI technical comment logging.
 */
export function useMyTasksViewModel(initialProjectKey: string = ""): {
  state: MyTasksState;
  actions: MyTasksActions;
} {
  const [projectKey, setProjectKey] = useState<string>(initialProjectKey);
  const [statusCategory, setStatusCategory] =
    useState<string>("In Progress, To Do");
  const [onlyMyTasks, setOnlyMyTasks] = useState<boolean>(true);
  const [onlyCurrentSprint, setOnlyCurrentSprint] = useState<boolean>(true);
  const [assignedTasks, setAssignedTasks] = useState<JiraTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedTaskForComment, setSelectedTaskForComment] =
    useState<JiraTask | null>(null);
  const [isCommentModalOpen, setIsCommentModalOpen] = useState<boolean>(false);
  const [generatedCommentDraft, setGeneratedCommentDraft] =
    useState<TaskComment | null>(null);
  const [isGeneratingComment, setIsGeneratingComment] =
    useState<boolean>(false);
  const [isUploadingComment, setIsUploadingComment] = useState<boolean>(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentSuccessMessage, setCommentSuccessMessage] = useState<
    string | null
  >(null);

  const loadAssignedTasks = useCallback(
    async (
      projectKeyOverride?: string,
      statusCategoryOverride?: string,
      onlyMyTasksOverride?: boolean,
      onlyCurrentSprintOverride?: boolean,
    ) => {
      setIsLoading(true);
      setError(null);
      const targetProjectKey =
        projectKeyOverride !== undefined ? projectKeyOverride : projectKey;
      const targetCategory =
        statusCategoryOverride !== undefined
          ? statusCategoryOverride
          : statusCategory;
      const targetOnlyMyTasks =
        onlyMyTasksOverride !== undefined ? onlyMyTasksOverride : onlyMyTasks;
      const targetOnlyCurrentSprint =
        onlyCurrentSprintOverride !== undefined
          ? onlyCurrentSprintOverride
          : onlyCurrentSprint;

      try {
        const tasks = await taskApi.fetchMyTasks(
          targetProjectKey,
          targetCategory,
          targetOnlyMyTasks,
          targetOnlyCurrentSprint,
        );
        setAssignedTasks(tasks);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Falha ao carregar tarefas do Jira.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [projectKey, statusCategory, onlyMyTasks, onlyCurrentSprint],
  );

  useEffect(() => {
    void loadAssignedTasks(initialProjectKey, undefined, true, true);
    // Intentionally runs once on mount with initialProjectKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCommentModal = useCallback((task: JiraTask) => {
    setSelectedTaskForComment(task);
    setGeneratedCommentDraft(null);
    setCommentError(null);
    setCommentSuccessMessage(null);
    setIsCommentModalOpen(true);
  }, []);

  const closeCommentModal = useCallback(() => {
    setIsCommentModalOpen(false);
    setSelectedTaskForComment(null);
    setGeneratedCommentDraft(null);
    setCommentError(null);
    setCommentSuccessMessage(null);
  }, []);

  const handleGenerateComment = useCallback(
    async (params?: { projectId?: string; rootPath?: string }) => {
      if (!selectedTaskForComment) return;

      setIsGeneratingComment(true);
      setCommentError(null);
      setCommentSuccessMessage(null);

      try {
        const comment = await commentApi.generateComment({
          projectId: params?.projectId,
          issueKey:
            selectedTaskForComment.jiraIssueKey ||
            selectedTaskForComment.number,
          summary: selectedTaskForComment.summary,
          jiraDescription: selectedTaskForComment.jiraDescription,
          dod: selectedTaskForComment.dod,
          rootPath: params?.rootPath || "",
        });
        setGeneratedCommentDraft(comment);
      } catch (err: unknown) {
        setCommentError(
          err instanceof Error
            ? err.message
            : "Falha ao gerar comentário técnico com a IA.",
        );
      } finally {
        setIsGeneratingComment(false);
      }
    },
    [selectedTaskForComment],
  );

  const handleUpdateCommentMarkdown = useCallback((markdown: string) => {
    setGeneratedCommentDraft((prev) =>
      prev ? { ...prev, rawMarkdown: markdown } : null,
    );
  }, []);

  const handleUploadCommentToJira = useCallback(async () => {
    if (
      !selectedTaskForComment?.jiraIssueKey ||
      !generatedCommentDraft?.rawMarkdown
    ) {
      setCommentError(
        "Não é possível enviar: chave da issue ou texto do comentário ausentes.",
      );
      return;
    }

    setIsUploadingComment(true);
    setCommentError(null);

    try {
      await commentApi.uploadComment(
        selectedTaskForComment.jiraIssueKey,
        generatedCommentDraft.rawMarkdown,
      );
      setCommentSuccessMessage(
        `Comentário publicado com sucesso em ${selectedTaskForComment.jiraIssueKey}!`,
      );
    } catch (err: unknown) {
      setCommentError(
        err instanceof Error
          ? err.message
          : "Falha ao publicar comentário no Jira.",
      );
    } finally {
      setIsUploadingComment(false);
    }
  }, [selectedTaskForComment, generatedCommentDraft]);

  const clearError = useCallback(() => setError(null), []);

  return {
    state: {
      projectKey,
      statusCategory,
      onlyMyTasks,
      onlyCurrentSprint,
      assignedTasks,
      isLoading,
      error,
      selectedTaskForComment,
      isCommentModalOpen,
      generatedCommentDraft,
      isGeneratingComment,
      isUploadingComment,
      commentError,
      commentSuccessMessage,
    },
    actions: {
      setProjectKey,
      setStatusCategory,
      setOnlyMyTasks,
      setOnlyCurrentSprint,
      loadAssignedTasks,
      openCommentModal,
      closeCommentModal,
      handleGenerateComment,
      handleUpdateCommentMarkdown,
      handleUploadCommentToJira,
      clearError,
    },
  };
}
