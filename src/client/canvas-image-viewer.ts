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
      padding: 40px;
      background: rgba(8, 8, 10, .76);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    #${OVERLAY_ID} .canvasImageViewerFrame {
      position: relative;
      display: inline-grid;
      place-items: center;
      width: fit-content;
      height: fit-content;
      max-width: 82vw;
      max-height: 82vh;
    }
    #${OVERLAY_ID} img {
      display: block;
      width: auto;
      height: auto;
      max-width: min(78vw, 1100px);
      max-height: min(78vh, 820px);
      object-fit: contain;
      border-radius: 10px;
      box-shadow: 0 20px 60px rgba(0,0,0,.38);
      cursor: default;
      user-select: none;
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
      #${OVERLAY_ID} img { max-width: 88vw; max-height: 80vh; }
      #${OVERLAY_ID} .canvasImageViewerClose { top: -14px; right: -14px; }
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
