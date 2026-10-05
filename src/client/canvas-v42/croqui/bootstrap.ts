import type { CroquiApi } from "./dom-adapter";

declare global {
  interface Window {
    __V42_CROQUI_API__?: CroquiApi;
  }
}

const root = document.documentElement;
const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

async function waitForCroquiApi(timeoutMs = 8000): Promise<CroquiApi | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const api = window.__V42_CROQUI_API__;
    if (api) return api;
    await sleep(25);
  }
  return null;
}

async function boot() {
  root.dataset.v42Runtime = "waiting-api";
  const api = await waitForCroquiApi();
  if (!api) {
    root.dataset.v42Runtime = "api-timeout";
    console.error("v42 bootstrap: croqui api was not exposed in time");
    return;
  }

  root.dataset.v42Runtime = "api-ready";
  await import("./connected-runtime");

  const deadline = Date.now() + 12000;
  while (document.documentElement.classList.contains("v42-resource-boot") && Date.now() < deadline) {
    await sleep(50);
  }
  root.dataset.v42Runtime = document.documentElement.classList.contains("v42-resource-boot")
    ? "resources-timeout"
    : "resources-loaded";
}

void boot().catch((error) => {
  root.dataset.v42Runtime = "bootstrap-error";
  console.error("v42 bootstrap", error);
});
