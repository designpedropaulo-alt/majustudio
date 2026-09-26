import { probeBrowser } from "./chatgpt-project.mjs";

export function probeGenerationTarget() {
  const browser = probeBrowser();
  return {
    ok: browser.ok,
    deferred: true,
    project: false,
    projectName: browser.projectName || "MAJUSTUDIO",
    browser,
    detail: browser.ok
      ? "Aguardando geração · ChatGPT roda invisível em segundo plano"
      : browser.detail || "Chrome invisível do MAJUSTUDIO indisponível",
  };
}
