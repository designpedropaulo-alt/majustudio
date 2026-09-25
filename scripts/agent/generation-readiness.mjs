import { probeBrowser } from "./chatgpt-project.mjs";

export function probeGenerationTarget() {
  const browser = probeBrowser();
  return {
    ok: true,
    deferred: true,
    project: false,
    projectName: browser.projectName || "MAJU Generation",
    browser,
    detail: browser.chrome
      ? "Aguardando geração · ChatGPT abre somente quando um job real começar"
      : "Aguardando geração · Chrome será validado somente quando um job real começar",
  };
}
