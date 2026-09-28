import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProviderCreditsCard } from "./ProviderCreditsCard";

const HOST_ID = "majustudio-provider-credits-host";
let root: Root | null = null;

function mount() {
  const inCanvas = Boolean(document.querySelector(".canvasPage"));
  let host = document.getElementById(HOST_ID);

  if (!inCanvas) {
    if (root) {
      root.unmount();
      root = null;
    }
    host?.remove();
    return;
  }

  if (!host) {
    host = document.createElement("div");
    host.id = HOST_ID;
    document.body.appendChild(host);
  }

  if (!root) {
    root = createRoot(host);
    root.render(React.createElement(ProviderCreditsCard));
  }
}

const observer = new MutationObserver(mount);
observer.observe(document.documentElement, { childList: true, subtree: true });
mount();
