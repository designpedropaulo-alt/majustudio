type BalancePayload = { provider?: string; credits?: number; fetchedAt?: string; error?: string };

const CARD_ID = "majustudio-poyo-credits";
const STYLE_ID = "majustudio-poyo-credits-style";
const POLL_MS = 15_000;

let timer: number | null = null;
let loading = false;

function formatCredits(value: number) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
}

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${CARD_ID} {
      position: fixed;
      right: 22px;
      bottom: 22px;
      z-index: 10000;
      width: 218px;
      padding: 13px 14px;
      border: 1px solid color-mix(in srgb, var(--text, #171717) 12%, transparent);
      border-radius: 16px;
      background: color-mix(in srgb, var(--bg, #fff) 92%, transparent);
      color: var(--text, #171717);
      box-shadow: 0 12px 34px rgba(0,0,0,.12);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      font-family: inherit;
      user-select: none;
    }
    #${CARD_ID} .poyoCreditTop { display:flex; align-items:center; justify-content:space-between; gap:10px; }
    #${CARD_ID} .poyoCreditLabel { font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; opacity:.58; }
    #${CARD_ID} .poyoCreditLive { display:flex; align-items:center; gap:5px; font-size:10px; opacity:.62; }
    #${CARD_ID} .poyoCreditLive i { width:6px; height:6px; border-radius:999px; background:#45a36a; display:block; }
    #${CARD_ID}[data-state="error"] .poyoCreditLive i { background:#b55a52; }
    #${CARD_ID} .poyoCreditValue { margin-top:5px; font-size:24px; font-weight:700; line-height:1.1; letter-spacing:-.03em; }
    #${CARD_ID} .poyoCreditValue span { font-size:11px; font-weight:500; letter-spacing:0; opacity:.56; margin-left:4px; }
    #${CARD_ID} .poyoCreditBottom { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:8px; font-size:10px; opacity:.58; }
    #${CARD_ID} .poyoCreditRefresh { border:0; background:transparent; color:inherit; font:inherit; padding:2px 0; cursor:pointer; opacity:.8; }
    #${CARD_ID} .poyoCreditRefresh:hover { opacity:1; }
    @media (max-width: 700px) { #${CARD_ID} { right:12px; bottom:12px; width:190px; } }
  `;
  document.head.appendChild(style);
}

function cardElement() {
  let card = document.getElementById(CARD_ID);
  if (card) return card;
  ensureStyle();
  card = document.createElement("aside");
  card.id = CARD_ID;
  card.setAttribute("aria-live", "polite");
  card.innerHTML = `
    <div class="poyoCreditTop">
      <div class="poyoCreditLabel">Créditos PoYo</div>
      <div class="poyoCreditLive"><i></i><span>ao vivo</span></div>
    </div>
    <div class="poyoCreditValue">— <span>créditos</span></div>
    <div class="poyoCreditBottom">
      <span class="poyoCreditTime">carregando…</span>
      <button type="button" class="poyoCreditRefresh">Atualizar</button>
    </div>
  `;
  card.querySelector<HTMLButtonElement>(".poyoCreditRefresh")?.addEventListener("click", () => void refreshBalance());
  document.body.appendChild(card);
  return card;
}

function removeCard() {
  document.getElementById(CARD_ID)?.remove();
  if (timer !== null) window.clearInterval(timer);
  timer = null;
}

async function refreshBalance() {
  if (loading || !document.querySelector(".canvasPage")) return;
  loading = true;
  const card = cardElement();
  const time = card.querySelector<HTMLElement>(".poyoCreditTime");
  if (time) time.textContent = "atualizando…";
  try {
    const response = await fetch("/api/provider-account", { cache: "no-store" });
    const payload = await response.json() as BalancePayload;
    if (!response.ok || typeof payload.credits !== "number") throw new Error(payload.error || "balance_unavailable");
    card.dataset.state = "ok";
    const value = card.querySelector<HTMLElement>(".poyoCreditValue");
    if (value) value.innerHTML = `${formatCredits(payload.credits)} <span>créditos</span>`;
    const fetched = payload.fetchedAt ? new Date(payload.fetchedAt) : new Date();
    if (time) time.textContent = `atualizado ${fetched.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  } catch {
    card.dataset.state = "error";
    if (time) time.textContent = "saldo indisponível";
  } finally {
    loading = false;
  }
}

function syncCanvasState() {
  const inCanvas = Boolean(document.querySelector(".canvasPage"));
  if (!inCanvas) {
    removeCard();
    return;
  }
  cardElement();
  if (timer === null) {
    void refreshBalance();
    timer = window.setInterval(() => void refreshBalance(), POLL_MS);
  }
}

const observer = new MutationObserver(syncCanvasState);
observer.observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refreshBalance(); });
syncCanvasState();
