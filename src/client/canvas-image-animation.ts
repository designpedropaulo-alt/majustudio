import "./canvas-image-animation.css";

type AnimationConfig = {
  resolution: "720p" | "1080p";
  durationSeconds: number;
  movement: "subtle" | "natural" | "dynamic";
};

type CanvasNode = { id: string; kind: string; title?: string; estimatedCredits?: number | null; actualCredits?: number | null };
type CanvasBoard = { version: number; nodes: CanvasNode[]; edges: unknown[]; viewport: unknown };

const DEFAULT_CONFIG: AnimationConfig = { resolution: "720p", durationSeconds: 5, movement: "natural" };
const ENHANCED = "data-image-animation-enhanced";

function money(value: number) {
  return value.toFixed(2).replace(".", ",");
}

function rate(config: AnimationConfig) {
  return config.resolution === "1080p" ? 22 : 17;
}

function estimated(config: AnimationConfig) {
  return config.durationSeconds * rate(config);
}

function configKey(nodeId: string) {
  return `majustudio-animation-config:${nodeId}`;
}

function loadConfig(nodeId: string): AnimationConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(configKey(nodeId)) || "null") as Partial<AnimationConfig> | null;
    if (!raw) return { ...DEFAULT_CONFIG };
    const resolution = raw.resolution === "1080p" ? "1080p" : "720p";
    const durationSeconds = typeof raw.durationSeconds === "number" && raw.durationSeconds >= 3 && raw.durationSeconds <= 15 ? Math.round(raw.durationSeconds) : 5;
    const movement = raw.movement === "subtle" || raw.movement === "dynamic" ? raw.movement : "natural";
    return { resolution, durationSeconds, movement };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(nodeId: string, config: AnimationConfig) {
  localStorage.setItem(configKey(nodeId), JSON.stringify(config));
}

function findProject(nodeId: string): { projectId: string; board: CanvasBoard } | null {
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith("majustudio-canvas:")) continue;
    try {
      const board = JSON.parse(localStorage.getItem(key) || "null") as CanvasBoard | null;
      if (!board?.nodes?.some((node) => node.id === nodeId)) continue;
      return { projectId: key.slice("majustudio-canvas:".length), board };
    } catch {}
  }
  return null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function option(value: string, label: string) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function hideLegacyAnimationUi(body: HTMLElement) {
  for (const child of Array.from(body.children) as HTMLElement[]) {
    const text = child.textContent || "";
    if (text.includes("Integração não configurada") || text.includes("Preparar animação")) child.style.display = "none";
    if (child.classList.contains("canvasSetting") && text.includes("Duração desejada")) child.style.display = "none";
  }
}

async function json<T>(response: Response): Promise<T> {
  return await response.json().catch(() => ({})) as T;
}

async function runAnimation(nodeId: string, config: AnimationConfig, status: HTMLElement, button: HTMLButtonElement) {
  const project = findProject(nodeId);
  if (!project) {
    status.textContent = "Não foi possível localizar o projeto deste bloco.";
    return;
  }
  button.disabled = true;
  const original = button.textContent || "Gerar animação";
  button.textContent = "Preparando…";
  status.textContent = "Salvando Canvas e validando imagem…";
  try {
    const save = await fetch(`/api/projects/${project.projectId}/canvas`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ board: project.board }),
    });
    if (!save.ok) throw new Error("Falha ao salvar o Canvas antes da geração.");

    const preflightResponse = await fetch("/api/generation-preflights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.projectId, sourceNodeId: nodeId }),
    });
    const preflightPayload = await json<{ preflight?: { id: string; ready: boolean; issues?: Array<{ message?: string }> }; error?: string }>(preflightResponse);
    if (!preflightResponse.ok || !preflightPayload.preflight?.ready) {
      throw new Error(preflightPayload.preflight?.issues?.[0]?.message || preflightPayload.error || "Preflight da animação falhou.");
    }

    button.textContent = "Gerando vídeo…";
    status.textContent = "Gerando no Kling 3.0 Turbo…";
    const model = config.resolution === "1080p" ? "kling-3.0-turbo/pro" : "kling-3.0-turbo/standard";
    const response = await fetch("/api/image-animation-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        preflightId: preflightPayload.preflight.id,
        idempotencyKey: `canvas-animate:${nodeId}:${preflightPayload.preflight.id}`,
        config: { ...config, model },
      }),
    });
    const payload = await json<{ job?: { status?: string; errorCode?: string | null }; result?: unknown; error?: string }>(response);
    if (!response.ok || payload.job?.status !== "succeeded" || !payload.result) {
      throw new Error(payload.job?.errorCode || payload.error || "Falha ao animar imagem.");
    }
    status.textContent = "Animação concluída. Atualizando Canvas…";
    window.setTimeout(() => window.location.reload(), 250);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Falha ao animar imagem.";
    button.disabled = false;
    button.textContent = original;
  }
}

function enhanceAnimateNode(node: HTMLElement) {
  if (node.getAttribute(ENHANCED) === "1") return;
  const nodeId = node.dataset.canvasNodeId;
  const body = node.querySelector<HTMLElement>(".canvasNodeBody");
  if (!nodeId || !body) return;
  node.setAttribute(ENHANCED, "1");
  hideLegacyAnimationUi(body);

  let config = loadConfig(nodeId);
  const section = el("div", "majuAnimationControls");
  const label = el("div", "canvasSectionLabel");
  label.textContent = "ANIMAR IMAGEM";
  section.appendChild(label);

  const modelRow = el("div", "canvasSetting");
  const modelKey = el("span"); modelKey.textContent = "Modelo";
  const modelValue = el("span");
  modelRow.appendChild(modelKey);
  modelRow.appendChild(modelValue);
  section.appendChild(modelRow);

  const resolutionRow = el("div", "canvasSetting");
  const resolutionKey = el("span"); resolutionKey.textContent = "Resolução";
  const resolution = el("select", "canvasNativeSelect");
  resolution.appendChild(option("720p", "720p"));
  resolution.appendChild(option("1080p", "1080p"));
  resolution.value = config.resolution;
  resolutionRow.appendChild(resolutionKey);
  resolutionRow.appendChild(resolution);
  section.appendChild(resolutionRow);

  const durationRow = el("div", "canvasSetting");
  const durationKey = el("span"); durationKey.textContent = "Duração";
  const duration = el("select", "canvasNativeSelect");
  for (let seconds = 3; seconds <= 15; seconds++) duration.appendChild(option(String(seconds), `${seconds}s`));
  duration.value = String(config.durationSeconds);
  durationRow.appendChild(durationKey);
  durationRow.appendChild(duration);
  section.appendChild(durationRow);

  const movementRow = el("div", "canvasSetting");
  const movementKey = el("span"); movementKey.textContent = "Movimento";
  const movement = el("select", "canvasNativeSelect");
  movement.appendChild(option("subtle", "Sutil"));
  movement.appendChild(option("natural", "Natural"));
  movement.appendChild(option("dynamic", "Dinâmico"));
  movement.value = config.movement;
  movementRow.appendChild(movementKey);
  movementRow.appendChild(movement);
  section.appendChild(movementRow);

  const cost = el("div", "canvasVideoCost");
  const costStrong = el("strong");
  const costDetail = el("span");
  cost.appendChild(costStrong);
  cost.appendChild(costDetail);
  section.appendChild(cost);

  const status = el("div", "canvasStatus");
  const dot = el("i");
  status.appendChild(dot);
  status.appendChild(document.createTextNode("Pronto para animar imagem"));
  section.appendChild(status);

  const button = el("button", "canvasActionButton primary");
  button.type = "button";
  section.appendChild(button);

  const render = () => {
    const model = config.resolution === "1080p" ? "Kling 3.0 Turbo Pro" : "Kling 3.0 Turbo Standard";
    const credits = estimated(config);
    modelValue.textContent = model;
    costStrong.textContent = `Estimativa total: ≈ ${money(credits)} créditos`;
    costDetail.textContent = `${config.durationSeconds}s × ${rate(config)} créditos/s · ${config.resolution}. O valor real aparece no resultado após gerar.`;
    button.textContent = `Gerar animação · ≈ ${money(credits)} créditos`;
    saveConfig(nodeId, config);
  };

  resolution.addEventListener("change", () => { config = { ...config, resolution: resolution.value === "1080p" ? "1080p" : "720p" }; render(); });
  duration.addEventListener("change", () => { config = { ...config, durationSeconds: Number(duration.value) }; render(); });
  movement.addEventListener("change", () => { config = { ...config, movement: movement.value as AnimationConfig["movement"] }; render(); });
  button.addEventListener("click", () => void runAnimation(nodeId, config, status, button));

  body.appendChild(section);
  render();
}

function fixAnimationResultCards() {
  for (const node of document.querySelectorAll<HTMLElement>(".canvasNode-result_video")) {
    const title = node.querySelector<HTMLElement>(".canvasNodeHeading strong")?.textContent || "";
    if (title !== "Resultado animação") continue;
    const strong = node.querySelector<HTMLElement>(".canvasVideoCost strong");
    if (strong) strong.textContent = "Kling 3.0 Turbo · imagem → vídeo";
  }
}

function scan() {
  for (const node of document.querySelectorAll<HTMLElement>(".canvasNode-video_animate")) enhanceAnimateNode(node);
  fixAnimationResultCards();
}

const observer = new MutationObserver(scan);
observer.observe(document.documentElement, { childList: true, subtree: true });
scan();
