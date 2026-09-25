import { useRef, useState } from "react";
import type { CanvasNode, CanvasReferenceItem } from "../shared/canvas";
import "./canvas-generation.css";

type Props = { projectId: string; node: CanvasNode; onChange: (patch: Partial<CanvasNode>) => void; onNotify: (message: string) => void };
type CanvasAsset = { id: string; url: string };

const ROLE_OPTIONS: { value: CanvasReferenceItem["role"]; label: string }[] = [
  { value: "reference", label: "Principal" },
  { value: "composition", label: "Composição" },
  { value: "clothes", label: "Roupa" },
  { value: "scene", label: "Cenário" },
  { value: "face", label: "Rosto" },
  { value: "body", label: "Corpo" },
  { value: "other", label: "Outra" },
];

export function CanvasBatchUploadControl({ projectId, node, onChange, onNotify }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [openRoleFor, setOpenRoleFor] = useState<string | null>(null);
  const items = node.referenceItems ?? [];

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
    <button className="canvasActionButton" type="button" disabled={uploading} onClick={() => inputRef.current?.click()}>
      {uploading ? `${progress}%` : items.length ? "Adicionar mais imagens" : "Adicionar imagens"}
    </button>
    <div className="canvasBatchList">
      {items.map((item, index) => {
        const roleLabel = ROLE_OPTIONS.find((option) => option.value === item.role)?.label ?? "Principal";
        return <div className="canvasBatchItem" key={item.id}>
          <img src={item.assetUrl} alt="" />
          <div className="canvasBatchItemContent">
            <strong>{String(index + 1).padStart(2, "0")} · {item.name}</strong>
            <div className="canvasBatchRole">
              <button type="button" onClick={() => setOpenRoleFor((current) => current === item.id ? null : item.id)}>{roleLabel}<span>⌄</span></button>
              {openRoleFor === item.id && <div className="canvasBatchRoleMenu">{ROLE_OPTIONS.map((option) => <button key={option.value} type="button" className={option.value === item.role ? "active" : ""} onClick={() => { updateItem(item.id, { role: option.value }); setOpenRoleFor(null); }}>{option.label}</button>)}</div>}
            </div>
            <textarea placeholder="Instrução só para esta referência..." value={item.instruction} onChange={(event) => updateItem(item.id, { instruction: event.target.value })} />
          </div>
          <button className="canvasBatchRemove" type="button" aria-label="Remover referência" onClick={() => onChange({ referenceItems: items.filter((current) => current.id !== item.id) })}>×</button>
        </div>;
      })}
    </div>
    <div className="canvasStatus"><i /> {uploading ? `${progress}% · enviando lote` : `${items.length} referência(s)`}</div>
  </>;
}
