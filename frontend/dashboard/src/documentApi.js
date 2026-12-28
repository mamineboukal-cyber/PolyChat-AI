import { ApiError } from "./api";
import { getToken, signOut } from "./auth";

async function request(path, method = "GET") {
  const token = getToken();
  let response;
  try {
    response = await fetch(path, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch { throw new ApiError("Network error. Try again."); }
  if (response.status === 401) { signOut(); throw new ApiError("Your session expired.", 401); }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new ApiError(typeof data?.detail === "string" ? data.detail : "Document request failed.", response.status);
  return data;
}
export function listChunks(id, {search = "", offset = 0, limit = 20} = {}) {
  return request(`/admin/documents/${id}/chunks?${new URLSearchParams({search, offset, limit})}`);
}
export function listVersions(id) {
  return request(`/admin/documents/${id}/versions`);
}
export function restoreVersion(id, version) {
  return request(`/admin/documents/${id}/versions/${version}/restore`, "POST");
}
