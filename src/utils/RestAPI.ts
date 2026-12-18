// src/utils/RestAPI.ts

// Backend address: VITE_API_URL in .env; local backend if unset.
// "/" means the frontend's own site: on Vercel, vercel.json forwards /api/* to the backend, so the login cookie is
// first-party (Safari, iPhones and incognito windows block a cookie from another site). BASE_URL is then "".
// Without a scheme the browser would treat it as a path on the frontend's own host (whose catch-all rewrite answers
// with index.html), so a bare host like "api.example.com" is read as https://api.example.com.
function resolveBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL || "").trim() || "http://localhost:5000";
  if (raw === "/") return "";
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  if (url !== raw) console.warn(`VITE_API_URL "${raw}" has no http(s)://; using ${url}`);
  return url.replace(/\/+$/, "");
}
export const BASE_URL = resolveBaseUrl();
// For messages: where requests go
const API_LABEL = BASE_URL || `${window.location.origin} (forwarded to the backend)`;

// A wrapper for fetch
export async function apiRequest(
  endpoint: string,
  options: RequestInit = {}
) {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    credentials: "include", // important for cookies!!
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  // Anything that isn't JSON (e.g. an HTML page from a wrong VITE_API_URL) is not our API answering
  if (!(response.headers.get("content-type") || "").includes("application/json") && response.status !== 204) {
    throw Object.assign(new Error(`The server at ${API_LABEL} did not respond like the Casiguro API.`), {
      status: response.status,
    });
  }

  const data = await response.json().catch(() => ({}));

  // Session ended server-side (e.g. account deactivated): let the app sign the user out
  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent("auth:expired", { detail: data.message }));
  }

  if (!response.ok) {
    // status lets callers react to specific failures (e.g. 409 = someone else saved first)
    throw Object.assign(new Error(data.message || "API Error"), { status: response.status });
    console.log("API Failed");
  }

  return data;
}