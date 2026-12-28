import { getToken, signOut } from "./auth";
import { ApiError, listConversations } from "./api";

async function request(url, options = {}) {
  let response;
  try {
    const token = getToken();
    response = await fetch(url, { ...options, headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    } });
  } catch {
    throw new ApiError("Unable to reach the server. Please retry.");
  }
  if (response.status === 401) signOut();
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new ApiError(data?.detail || "The request failed.", response.status);
  return data;
}

export function listWorkflowConversations(mode, limit, offset, search, priority, status, sort) {
  if (!priority && !status && !sort) return listConversations(mode, limit, offset, search);
  const params = new URLSearchParams();
  if (mode) params.set("mode", mode);
  params.set("limit", limit);
  params.set("offset", offset);
  if (search) params.set("q", search);
  if (priority) params.set("priority", priority);
  if (status) params.set("ticket_status", status);
  if (sort) params.set("sort", sort);
  return request(`/admin/conversations?${params}`);
}

export function changeWorkflow(id, values) {
  return request(`/admin/conversations/${encodeURIComponent(id)}/workflow`,
    { method: "PATCH", body: JSON.stringify(values) });
}

export function generateHandoffDraft(id) {
  return request(`/admin/conversations/${encodeURIComponent(id)}/draft`, { method: "POST" });
}
