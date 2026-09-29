import { useEffect, useRef, useState } from "react";
import type { CanvasNode, CanvasReferenceItem } from "../shared/canvas";
import { downloadMediaBatch } from "./media-download";
import "./canvas-generation.css";

type Props = { projectId: string; node: CanvasNode; onChange: (patch: Partial<CanvasNode>) => void; onNotify: (message: string) => void };
type CanvasAsset = { id: string; url: string };

const ROLE_OPTIONS: { value: CanvasReferenceItem["role"]; label: string }[] = [
  { value: "reference", label: "Referência geral" },
  { value: "composition", label: "Composição / pose" },
  { value: "clothes", label: "Roupa" },
  { value: "scene", label: "Cenário" },
  { value: "face", label: "Rosto" },
  { value: "body", label: "Corpo" },
  { value: "other", label: "Outra função" },
];

export function CanvasBatchUploadControl({ projectId, node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const items = node.referenceItems ?? [];

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const stopCanvasWheel = (event: WheelEvent) => event.stopPropagation();
    list.addEventListener("wheel", stopCanvasWheel, { passive: true });
    return () => list.removeEventListener("wheel", stopCanvasWheel);
  }, []);

  const updateItem = (id: string, patch: Partial<CanvasReferenceItem>) => {
    onChange({ referenceItems: items.map((item) => item.id === id ? { ...item, ...patch } : item) });
  };

  const uploadOne = (file: File) => new Promise<CanvasReferenceItem>((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("projectId", projectId);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/canvas-assets");
    request.responseType = "json";
    request.addEventListener("load", () => {
      const body = request.response as { asset?: CanvasAsset } | null;
      if (request.status < 200 || request.status >= 300 || !body?.asset) return reject(new Error("upload_failed"));
      resolve({ id: crypto.randomUUID(), name: file.name, assetId: body.asset.id, assetUrl: body.asset.url, role: "reference", instruction: "" });
    });
    request.addEventListener("error", () => reject(new Error("upload_failed")));
    request.send(form);
  });

  const uploadFiles = async (files: File[]) => {
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (!images.length) return onNotify("Escolha imagens para o lote.");
    setUploading(true);
    setProgress(0);
    const added: CanvasReferenceItem[] = [];
    try {
      for (let index = 0; index < images.length; index += 1) {
        added.push(await uploadOne(images[index]));
        setProgress(Math.round(((index + 1) / images.length) * 100));
      }
      onChange({ referenceItems: [...items, ...added], progress: 100, stage: `${items.length + added.length} referências prontas` });
      onNotify(`${added.length} referência(s) adicionada(s)`);
    } catch {
      if (added.length) onChange({ referenceItems: [...items, ...added] });
      onNotify("Uma das imagens não pôde ser enviada.");
    } finally {
      setUploading(false);
    }
  };

  return <>
    <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(event) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      void uploadFiles(files);
    }} />
    <div className="canvasActionRow">
      <button className="canvasActionButton" type="button" disabled={uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? `${progress}%` : items.length ? "Adicionar mais imagens" : "Adicionar imagens"}
      </button>
      {items.length > 0 && <button className="canvasActionButton" type="button" onClick={() => void downloadMediaBatch(items.map((item, index) => ({ url: item.assetUrl, name: item.name || `referencia-${index + 1}`, mediaKind: "image" })))}>Baixar mídias</button>}
    </div>
    <div className="canvasBatchHelp">Cada imagem gera um resultado. Em “Usar como”, diga qual parte daquela referência deve ter prioridade.</div>
    <div className="canvasBatchList" ref={listRef}>
      {items.map((item, index) => <div className="canvasBatchItem" key={item.id}>
        <img src={item.assetUrl} alt="" />
        <div className="canvasBatchItemContent">
          <strong>{String(index + 1).padStart(2, "0")} · {item.name}</strong>
          <label className="canvasBatchRoleLabel">
            <span>Usar esta referência como</span>
            <select
              className="canvasBatchRoleSelect"
              aria-label={`Função da referência ${index + 1}`}
              value={item.role}
              onChange={(event) => updateItem(item.id, { role: event.target.value as CanvasReferenceItem["role"] })}
            >
              {ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <textarea placeholder="Instrução só para esta referência..." value={item.instruction} onChange={(event) => updateItem(item.id, { instruction: event.target.value })} />
        </div>
        <button className="canvasBatchRemove" type="button" aria-label="Remover referência" onClick={() => onChange({ referenceItems: items.filter((current) => current.id !== item.id) })}>×</button>
      </div>)}
    </div>
    <div className="canvasStatus"><i /> {uploading ? `${progress}% · enviando lote` : `${items.length} referência(s)`}</div>
  </>;
}
