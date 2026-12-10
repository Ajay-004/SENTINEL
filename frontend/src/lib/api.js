import { auth } from "../config/firebaseClient";

export const API_BASE = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function authToken() {
  if (!auth.currentUser) {
    throw new ApiError("You need to sign in to continue.", 401);
  }
  return auth.currentUser.getIdToken();
}

export async function api(path, { method = "GET", body, headers = {}, signal } = {}) {
  const token = await authToken();
  const init = {
    method,
    signal,
    headers: { Authorization: `Bearer ${token}`, ...headers },
  };
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) message = data.detail[0].msg;
      else if (data.message) message = data.message;
    } catch {
      /* ignore */
    }
    if (response.status === 401) message = "Your session expired. Please sign in again.";
    throw new ApiError(message, response.status);
  }
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return response.json();
  return response;
}

export async function apiStream(path, { method = "POST", body, signal } = {}, onEvent) {
  const token = await authToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "text/event-stream",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) message = data.detail[0].msg;
      else if (data.message) message = data.message;
    } catch {
      /* ignore */
    }
    if (response.status === 401) message = "Your session expired. Please sign in again.";
    throw new ApiError(message, response.status);
  }
  if (!response.body) return;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const dispatch = (raw) => {
    let event = "message";
    const dataLines = [];
    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    let payload;
    try {
      payload = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }
    onEvent?.(event, payload);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.search(/\r?\n\r?\n/);
    while (boundary !== -1) {
      const raw = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + buffer.slice(boundary).match(/^\r?\n\r?\n/)[0].length);
      dispatch(raw);
      boundary = buffer.search(/\r?\n\r?\n/);
    }
  }
  if (buffer.trim()) dispatch(buffer);
}

export async function apiBlobUrl(path) {
  const token = await authToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") message = data.detail;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, response.status);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function downloadDocument(documentId, filename) {
  const url = await apiBlobUrl(`/api/documents/${documentId}/file`);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || "document.pdf";
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

export async function openDocument(documentId) {
  const url = await apiBlobUrl(`/api/documents/${documentId}/file`);
  window.open(url, "_blank", "noopener,noreferrer");
}
