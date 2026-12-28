import { ApiError } from "./api";
import { getToken, signOut } from "./auth";

export async function testAnswer(question) {
  const token = getToken();
  let response;
  try {
    response = await fetch("/admin/playground", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ question }),
    });
  } catch {
    throw new ApiError("Could not reach the server. Try again.");
  }
  if (response.status === 401) {
    signOut();
    throw new ApiError("Your session expired. Sign in again.", 401);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(typeof result?.detail === "string" ? result.detail : `Request failed (${response.status}).`, response.status);
  }
  if (typeof result?.reply !== "string" || !["normal", "inquiry", "handoff", "error"].includes(result.kind)
    || !Number.isFinite(result.latency_ms) || result.latency_ms < 0 || !Array.isArray(result.sources)) {
    throw new ApiError("Unexpected server response.");
  }
  return result;
}
