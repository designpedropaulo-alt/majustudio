const OVERLAY_ID = "majustudio-canvas-image-viewer";
const STYLE_ID = "majustudio-canvas-image-viewer-style";

type ViewerMedia =
  | { kind: "image"; src: string; label: string }
  | { kind: "video"; src: string; label: string; poster?: string };

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .canvasPage img { cursor: zoom-in; }
    .canvasPage .canvasNode-result_video video.canvasMediaPreview { cursor: zoom-in; }
    #${OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 20000;
      display: grid;
      place-items: center;
      padding: 32px;
      background: rgba(8, 8, 10, .76);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    #${OVERLAY_ID} .canvasImageViewerFrame {
      position: relative;
      display: grid;
      place-items: center;
      width: fit-content;
      height: fit-content;
      max-width: min(86vw, 1180px);
      max-height: 84vh;
    }
    #${OVERLAY_ID} img,
    #${OVERLAY_ID} video {
      display: block;
      width: auto;
      height: auto;
      max-width: min(82vw, 1120px);
      max-height: min(78vh, 820px);
      object-fit: contain;
      border-radius: 12px;
      background: #09090b;
      box-shadow: 0 20px 60px rgba(0,0,0,.38);
      cursor: default;
      user-select: none;
    }
    #${OVERLAY_ID} video {
      min-width: min(420px, 72vw);
    }
    #${OVERLAY_ID} .canvasImageViewerClose {
      position: absolute;
      top: -18px;
      right: -18px;
      z-index: 2;
      width: 36px;
      height: 36px;
      border: 1px solid rgba(255,255,255,.26);
      border-radius: 999px;
      background: rgba(20,20,22,.82);
      color: #fff;
      font-size: 22px;
      line-height: 1;
      cursor: pointer;
      backdrop-filter: blur(10px);
    }
    @media (max-width: 700px) {
      #${OVERLAY_ID} { padding: 18px; }
      #${OVERLAY_ID} .canvasImageViewerFrame { max-width: 94vw; max-height: 88vh; }
      #${OVERLAY_ID} img,
      #${OVERLAY_ID} video { max-width: 90vw; max-height: 80vh; min-width: 0; }
      #${OVERLAY_ID} .canvasImageViewerClose { top: -14px; right: -10px; }
    }
  `;
  document.head.appendChild(style);
}

function closeViewer() {
  const overlay = document.getElementById(OVERLAY_ID);
  const video = overlay?.querySelector("video");
  if (video instanceof HTMLVideoElement) video.pause();
  overlay?.remove();
  document.body.style.removeProperty("overflow");
}

function openViewer(media: ViewerMedia) {
  closeViewer();
  ensureStyle();
  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", media.label || (media.kind === "video" ? "Vídeo do Canvas" : "Imagem do Canvas"));

  const frame = document.createElement("div");
  frame.className = "canvasImageViewerFrame";

  if (media.kind === "video") {
    const video = document.createElement("video");
    video.src = media.src;
    if (media.poster) video.poster = media.poster;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = "metadata";
    frame.appendChild(video);
  } else {
    const image = document.createElement("img");
    image.src = media.src;
    image.alt = media.label;
    image.draggable = false;
    frame.appendChild(image);
  }

  const closeButton = document.createElement("button");
  closeButton.className = "canvasImageViewerClose";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Fechar visualização");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", closeViewer);

  frame.appendChild(closeButton);
  overlay.appendChild(frame);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeViewer();
  });
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  closeButton.focus();
}

function onCanvasImageClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof HTMLImageElement)) return;
  if (!target.closest(".canvasPage")) return;
  if (target.closest(`#${OVERLAY_ID}`)) return;
  const src = target.currentSrc || target.src;
  if (!src) return;
  event.preventDefault();
  event.stopPropagation();
  openViewer({ kind: "image", src, label: target.alt || "Imagem do Canvas" });
}

function onCanvasVideoDoubleClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof HTMLVideoElement)) return;
  if (!target.closest(".canvasPage .canvasNode-result_video")) return;
  if (target.closest(`#${OVERLAY_ID}`)) return;
  const src = target.currentSrc || target.src;
  if (!src) return;
  event.preventDefault();
  event.stopPropagation();
  openViewer({
    kind: "video",
    src,
    poster: target.poster || undefined,
    label: "Vídeo gerado no Canvas",
  });
}

document.addEventListener("click", onCanvasImageClick, true);
document.addEventListener("dblclick", onCanvasVideoDoubleClick, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.getElementById(OVERLAY_ID)) closeViewer();
});
ensureStyle();
