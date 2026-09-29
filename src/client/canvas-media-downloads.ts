const DOWNLOAD_ATTR = "data-canvas-download";

function safeBaseName(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return normalized || "majustudio-media";
}

function extensionFor(contentType: string, url: string, element: HTMLImageElement | HTMLVideoElement) {
  if (contentType.includes("jpeg")) return "jpg";
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  if (contentType.includes("mp4")) return "mp4";
  if (contentType.includes("quicktime")) return "mov";
  if (contentType.includes("webm")) return "webm";
  const clean = url.split("?")[0]?.split("#")[0] ?? "";
  const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (match) return match[1].toLowerCase();
  return element instanceof HTMLVideoElement ? "mp4" : "jpg";
}

async function downloadMedia(url: string, filenameBase: string, index: number, total: number, element: HTMLImageElement | HTMLVideoElement) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`download_failed_${response.status}`);
    const blob = await response.blob();
    const extension = extensionFor(blob.type, url, element);
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `${filenameBase}${total > 1 ? `-${index + 1}` : ""}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch (error) {
    console.error("canvas_media_download_failed", error);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${filenameBase}${total > 1 ? `-${index + 1}` : ""}`;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
}

function nodeTitle(node: HTMLElement) {
  return node.querySelector<HTMLElement>(".canvasNodeHeading strong")?.textContent?.trim() || "majustudio-media";
}

function hasNativeDownloadAction(node: HTMLElement) {
  return [...node.querySelectorAll<HTMLButtonElement>("button")]
    .some((button) => button.textContent?.trim().toLowerCase().startsWith("baixar"));
}

function mediaElements(node: HTMLElement) {
  return [...node.querySelectorAll<HTMLImageElement | HTMLVideoElement>(".canvasNodeBody img, .canvasNodeBody video")]
    .filter((element) => Boolean(element.currentSrc || element.src));
}

function ensureDownloadButton(node: HTMLElement) {
  const media = mediaElements(node);
  const existing = node.querySelector<HTMLButtonElement>(`button[${DOWNLOAD_ATTR}]`);

  if (!media.length || hasNativeDownloadAction(node)) {
    existing?.remove();
    return;
  }
  if (existing) return;

  const body = node.querySelector<HTMLElement>(".canvasNodeBody");
  if (!body) return;

  let row = body.querySelector<HTMLElement>(".canvasActionRow");
  if (!row) {
    row = document.createElement("div");
    row.className = "canvasActionRow canvasInjectedDownloadRow";
    body.appendChild(row);
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "canvasActionButton";
  button.textContent = media.length > 1 ? "Baixar mídias" : "Baixar";
  button.setAttribute(DOWNLOAD_ATTR, "true");
  button.addEventListener("pointerdown", (event) => event.stopPropagation());
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const currentMedia = mediaElements(node);
    const base = safeBaseName(nodeTitle(node));
    await Promise.all(currentMedia.map((element, index) => {
      const url = element.currentSrc || element.src;
      return downloadMedia(url, base, index, currentMedia.length, element);
    }));
  });
  row.appendChild(button);
}

function scanCanvasMedia() {
  document.querySelectorAll<HTMLElement>(".canvasPage .canvasNode").forEach(ensureDownloadButton);
}

const observer = new MutationObserver(() => scanCanvasMedia());

function mount() {
  scanCanvasMedia();
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount, { once: true });
} else {
  mount();
}
