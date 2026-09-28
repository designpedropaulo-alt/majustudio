const OVERLAY_ID = "majustudio-canvas-image-viewer";
const STYLE_ID = "majustudio-canvas-image-viewer-style";

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .canvasPage img { cursor: zoom-in; }
    #${OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 20000;
      display: grid;
      place-items: center;
      padding: 28px;
      background: rgba(8, 8, 10, .88);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }
    #${OVERLAY_ID} .canvasImageViewerFrame {
      position: relative;
      display: grid;
      place-items: center;
      width: min(96vw, 1600px);
      height: min(92vh, 1200px);
    }
    #${OVERLAY_ID} img {
      display: block;
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      border-radius: 10px;
      box-shadow: 0 24px 80px rgba(0,0,0,.45);
      cursor: default;
      user-select: none;
    }
    #${OVERLAY_ID} .canvasImageViewerClose {
      position: absolute;
      top: 0;
      right: 0;
      width: 38px;
      height: 38px;
      border: 1px solid rgba(255,255,255,.24);
      border-radius: 999px;
      background: rgba(20,20,22,.72);
      color: #fff;
      font-size: 24px;
      line-height: 1;
      cursor: pointer;
      backdrop-filter: blur(10px);
    }
    @media (max-width: 700px) {
      #${OVERLAY_ID} { padding: 12px; }
      #${OVERLAY_ID} .canvasImageViewerFrame { width: 100%; height: 94vh; }
    }
  `;
  document.head.appendChild(style);
}

function closeViewer() {
  document.getElementById(OVERLAY_ID)?.remove();
  document.body.style.removeProperty("overflow");
}

function openViewer(src: string, alt: string) {
  closeViewer();
  ensureStyle();
  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", alt || "Imagem em tela cheia");

  const frame = document.createElement("div");
  frame.className = "canvasImageViewerFrame";

  const image = document.createElement("img");
  image.src = src;
  image.alt = alt;
  image.draggable = false;

  const closeButton = document.createElement("button");
  closeButton.className = "canvasImageViewerClose";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Fechar imagem");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", closeViewer);

  frame.appendChild(image);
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
  openViewer(src, target.alt || "Imagem do Canvas");
}

document.addEventListener("click", onCanvasImageClick, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.getElementById(OVERLAY_ID)) closeViewer();
});
ensureStyle();
