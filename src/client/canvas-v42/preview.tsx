import React from "react";
import ReactDOM from "react-dom/client";
import { CanvasV42Page } from "./CanvasV42Page";
import type { V42BoardSnapshot } from "./canvas-v42-adapter";

type IsolatedPreviewContract = V42BoardSnapshot | null;
const previewContract: IsolatedPreviewContract = null;
void previewContract;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <CanvasV42Page />
  </React.StrictMode>,
);
