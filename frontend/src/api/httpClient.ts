import { ApiResponse } from "../models/ApiResponse.js";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001";

/**
 * Executes a fetch request against the backend API and unwraps `ApiResponse<T>`.
 * Throws a clear error on network failure, non-JSON payloads, or API errors.
 */
export async function requestJson<T>(
  path: string,
  init?: RequestInit,
  fallbackError: string = "Request failed",
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      ...init,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Network error communicating with backend: ${message}`);
  }

  let json: ApiResponse<T>;
  try {
    json = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error(
      `${fallbackError} (HTTP ${response.status}: invalid server response)`,
    );
  }

  if (!response.ok || !json.success || json.data === undefined) {
    throw new Error(json.error || `${fallbackError} (HTTP ${response.status})`);
  }

  return json.data;
}
