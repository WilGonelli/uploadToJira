import { useState, useEffect, useCallback } from "react";
import { SystemHealthStatus } from "../models/SystemStatus.js";
import * as systemApi from "../api/systemApi.js";

/**
 * Reactive state exposed by {@link useAppViewModel}.
 */
export interface AppViewModelState {
  health: SystemHealthStatus | null;
  isCheckingHealth: boolean;
}

/**
 * Actions exposed by {@link useAppViewModel}.
 */
export interface AppViewModelActions {
  refreshHealth: () => Promise<void>;
}

/**
 * ViewModel tracking backend connectivity and runtime mode (DRY-RUN vs LIVE,
 * Gemini & Jira configuration flags).
 */
export function useAppViewModel(): {
  state: AppViewModelState;
  actions: AppViewModelActions;
} {
  const [health, setHealth] = useState<SystemHealthStatus | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState<boolean>(false);

  const refreshHealth = useCallback(async () => {
    setIsCheckingHealth(true);
    try {
      const status = await systemApi.fetchHealthStatus();
      setHealth(status);
    } catch {
      setHealth({
        status: "offline",
        timestamp: new Date().toISOString(),
        dryRun: false,
        geminiConfigured: false,
        geminiModel: "",
        jiraConfigured: false,
        jiraDomain: "",
      });
    } finally {
      setIsCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return {
    state: { health, isCheckingHealth },
    actions: { refreshHealth },
  };
}
