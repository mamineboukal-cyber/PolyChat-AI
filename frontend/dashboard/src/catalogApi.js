import { getToken, signOut } from "./auth";
import { ApiError } from "./api";

async function request(path, method = "GET", body) {
  const token = getToken();
  let response;
  try {
    response = await fetch("/admin/catalog" + path, {
      method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch { throw new ApiError("Network error. Try again."); }
  if (response.status === 401) { signOut(); throw new ApiError("Your session expired.", 401); }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(typeof data?.detail === "string" ? data.detail : "Catalog request failed.", response.status);
  if (!data) throw new ApiError("Unexpected server response.", response.status);
  return data;
}
export async function listProducts({ search = "", category = "", stock = "" } = {}) {
  const data = await request("?" + new URLSearchParams({ search, category, stock }));
  if (!Array.isArray(data.products) || !Array.isArray(data.categories)) throw new ApiError("Unexpected catalog response.");
  return data;
}
export const createProduct = product => request("", "POST", product);
export const updateProduct = (sku, product) => request("/" + encodeURIComponent(sku), "PUT", product);
export const deleteProduct = sku => request("/" + encodeURIComponent(sku), "DELETE");
export const previewImport = csv => request("/import/preview", "POST", { csv });
export const confirmImport = (csv, token) => request("/import/confirm", "POST", { csv, token });
