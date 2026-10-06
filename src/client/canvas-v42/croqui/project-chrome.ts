import { formatV42Credits } from "../v42-generation-config";
import type { CroquiApi } from "./dom-adapter";

const NAVIGATION_KEY = "majustudio-navigation-v1";

async function refreshProviderCredits(croqui: CroquiApi, announce = false) {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".topBtn")]
    .find((candidate) => candidate.textContent?.trim().startsWith("Créditos"));
  if (!button) return;
  try {
    const response = await fetch("/api/provider-account", { cache: "no-store" });
    const payload = await response.json() as { credits?: number; fetchedAt?: string; stale?: boolean; warning?: string; error?: string };
    if (!response.ok || typeof payload.credits !== "number") {
      button.textContent = "Créditos";
      button.title = payload.error || "Saldo do provider indisponível";
      if (announce) croqui.showToast("Não foi possível consultar o saldo do provider");
      return;
    }
    button.textContent = `Créditos · ${formatV42Credits(payload.credits)}`;
    button.title = payload.stale
      ? "Saldo PoYo em cache; o provider limitou a atualização recente."
      : "Saldo real disponível no provider PoYo.";
    if (announce) croqui.showToast(`Saldo PoYo: ${formatV42Credits(payload.credits)} créditos`);
  } catch (error) {
    console.error("v42 provider credits", error);
    button.textContent = "Créditos";
    button.title = "Saldo do provider indisponível";
    if (announce) croqui.showToast("Não foi possível consultar o saldo do provider");
  }
}

export async function bindProviderCredits(croqui: CroquiApi) {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".topBtn")]
    .find((candidate) => candidate.textContent?.trim() === "Créditos");
  if (!button) return;
  if (!button.dataset.v42CreditsBound) {
    button.dataset.v42CreditsBound = "1";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      void refreshProviderCredits(croqui, true);
    });
  }
  await refreshProviderCredits(croqui, false);
}

export async function bindProjectChrome(projectId: string, embedded: boolean) {
  try {
    const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { cache: "no-store" });
    if (response.ok) {
      const payload = await response.json() as { project?: { name?: string } };
      const projectName = payload.project?.name?.trim();
      if (projectName) {
        const label = document.querySelector<HTMLElement>(".project strong");
        if (label) label.textContent = projectName;
      }
    }
  } catch (error) {
    console.error("v42 project chrome", error);
  }

  const back = [...document.querySelectorAll<HTMLButtonElement>(".topBtn")]
    .find((button) => button.textContent?.trim() === "Voltar");
  back?.addEventListener("click", () => {
    if (embedded && window.parent !== window) {
      window.parent.postMessage({ type: "majustudio:v42-back" }, window.location.origin);
      return;
    }
    localStorage.setItem(NAVIGATION_KEY, JSON.stringify({ page: "projects", projectId: null }));
    window.location.assign("/");
  });
}
