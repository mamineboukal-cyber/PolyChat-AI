import { getToken, signOut } from "./auth";

export async function fetchAnalytics(days) {
  if (![7,30,90].includes(days)) throw new Error("Unsupported analytics range.");
  const token = getToken();
  const response = await fetch("/admin/analytics?days="+days, {
    cache:"no-store", ...(token ? {headers:{Authorization:"Bearer "+token}} : {}),
  });
  if (response.status === 401) signOut();
  const data = await response.json().catch(()=>null);
  if (!response.ok) throw Error(typeof data?.detail === "string" ? data.detail : "Unable to load analytics.");
  if (!data || !data.containment || !data.csat || !data.first_human_reply || !data.resolution || !Array.isArray(data.failed_themes?.themes)) {
    throw Error("Unexpected analytics response.");
  }
  return data;
}
