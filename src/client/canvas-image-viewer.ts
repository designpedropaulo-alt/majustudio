const OVERLAY_ID = "majustudio-canvas-image-viewer";
const STYLE_ID = "majustudio-canvas-image-viewer-style";

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .canvasPage img { cursor: zoom-in; }
    .canvasPage video.canvasMediaPreview { cursor: zoom-in; }
    #${OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 20000;
      display: grid;
      place-items: center;
      padding: 40px;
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
      max-width: 82vw;
      max-height: 82vh;
    }
    #${OVERLAY_ID} img,
    #${OVERLAY_ID} video {
      display: block;
      width: auto;
      height: auto;
      max-width: min(72vw, 960px);
      max-height: min(70vh, 720px);
      object-fit: contain;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0,0,0,.38);
      cursor: default;
      user-select: none;
      background: #050505;
    }
    #${OVERLAY_ID} video {
      width: min(72vw, 960px);
      max-width: min(72vw, 960px);
      max-height: min(66vh, 680px);
    }
    #${OVERLAY_ID} .canvasImageViewerClose {
      position: absolute;
      top: -18px;
      right: -18px;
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
      #${OVERLAY_ID} { padding: 22px; }
      #${OVERLAY_ID} .canvasImageViewerFrame { max-width: 92vw; max-height: 84vh; }
      #${OVERLAY_ID} img,
      #${OVERLAY_ID} video { max-width: 88vw; max-height: 74vh; }
      #${OVERLAY_ID} video { width: 88vw; }
      #${OVERLAY_ID} .canvasImageViewerClose { top: -14px; right: -14px; }
    }
  `;
  document.head.appendChild(style);
}

function closeViewer() {
  document.getElementById(OVERLAY_ID)?.remove();
  document.body.style.removeProperty("overflow");
}

function openViewer(src: string, alt: string, kind: "image" | "video") {
  closeViewer();
  ensureStyle();
  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", alt || (kind === "video" ? "Vídeo do Canvas" : "Imagem em tela cheia"));

  const frame = document.createElement("div");
  frame.className = "canvasImageViewerFrame";

  const media = kind === "video" ? document.createElement("video") : document.createElement("img");
  media.src = src;
  if (media instanceof HTMLImageElement) {
    media.alt = alt;
    media.draggable = false;
  } else {
    media.controls = true;
    media.autoplay = true;
    media.playsInline = true;
    media.preload = "metadata";
  }

  const closeButton = document.createElement("button");
  closeButton.className = "canvasImageViewerClose";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Fechar visualização");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", closeViewer);

  frame.appendChild(media);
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
  openViewer(src, target.alt || "Imagem do Canvas", "image");
}

function onCanvasVideoDoubleClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof HTMLVideoElement)) return;
  if (!target.matches(".canvasMediaPreview")) return;
  if (!target.closest(".canvasPage")) return;
  if (target.closest(`#${OVERLAY_ID}`)) return;
  const src = target.currentSrc || target.src;
  if (!src) return;
  event.preventDefault();
  event.stopPropagation();
  openViewer(src, "Vídeo do Canvas", "video");
}

document.addEventListener("click", onCanvasImageClick, true);
document.addEventListener("dblclick", onCanvasVideoDoubleClick, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.getElementById(OVERLAY_ID)) closeViewer();
});
ensureStyle();
