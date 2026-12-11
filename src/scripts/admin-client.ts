let csrf = "";

/** Error from the admin API, keeping the HTTP status, error code and zod issues. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public issues?: unknown,
  ) {
    super(message);
  }
}
export async function api(path: string, options: RequestInit = {}) {
  if (!csrf && options.method && options.method !== "GET") {
    const response = await fetch("/api/admin/session");
    const value = await response.json();
    csrf = value.csrf || "";
  }
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("content-type", "application/json");
  if (options.method && options.method !== "GET")
    headers.set("x-csrf-token", csrf);
  const response = await fetch(`/api/admin${path}`, { ...options, headers });
  const value = await response.json();
  if (!response.ok) {
    const detail = value.error?.issues;
    throw new ApiError(
      `${value.error?.message || "操作失败"}${Array.isArray(detail) && detail.length ? "\n" + detail.map((x: unknown) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n") : ""}`,
      response.status,
      value.error?.code,
      detail,
    );
  }
  if (value.csrf) csrf = value.csrf;
  return value;
}
export function notice(message: string, error = false) {
  const element = document.querySelector<HTMLElement>("#notice");
  if (element) {
    element.textContent = message;
    element.classList.toggle("error", error);
  }
}
/** Transient bottom-right confirmation, styled like the site's ink dock. */
export function toast(message: string, error = false, ms = 3200) {
  const stack = document.querySelector<HTMLElement>("#toast-stack");
  if (!stack) return notice(message, error);
  const item = document.createElement("div");
  item.className = error ? "toast is-error" : "toast";
  item.setAttribute("role", error ? "alert" : "status");
  item.textContent = message;
  stack.append(item);
  window.setTimeout(() => {
    item.classList.add("is-leaving");
    item.addEventListener("animationend", () => item.remove(), { once: true });
    window.setTimeout(() => item.remove(), 600);
  }, ms);
}
