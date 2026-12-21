import { compile } from "../compiler/index.js";
export const localApp = document.querySelector('meta[name="backend"]').content === "flask";
const key = "parseform.history.1";
const stored = () => JSON.parse(localStorage.getItem(key) || "[]");
async function request(path, method = "GET", body) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Parseform": "1" },
    body: body ? JSON.stringify(body) : null,
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Cannot connect to the Flask application. Restart it and try again.");
  return res.json();
}
export const api = {
  config: () => (localApp ? request("config") : Promise.resolve({ execution: false })),
  async history() {
    return localApp ? request("history") : stored();
  },
  async remove(id) {
    if (localApp) return request("history/" + id, "DELETE");
    localStorage.setItem(key, JSON.stringify(stored().filter((x) => x.id !== id)));
  },
  models: () => request("ollama"),
  installModel: (starter) => request("ollama/download", "POST", { confirm: starter }),
  downloadProgress: () => request("ollama/progress"),
  async generate(text, language, mode = "compiler", model = "") {
    if (localApp) return request("generate", "POST", { text, language, mode, model });
    const r = compile(text, language);
    if (!r.error) {
      try {
        const entry = {
          id: crypto.randomUUID(),
          created: new Date().toISOString(),
          text,
          language,
          code: r.code,
        };
        localStorage.setItem(key, JSON.stringify([entry, ...stored()].slice(0, 100)));
      } catch {
        r.warning = "Storage unavailable. Download your code to keep it.";
      }
    }
    return r;
  },
  run: (text, language, input) =>
    request("run", "POST", { text, language, input: input.trim().split(/\s+/).join("\n") + "\n" }),
};
