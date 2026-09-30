import { useEffect, useMemo, useState } from "react";
import type { LibraryAsset } from "../shared/library";
import "./prepared-media.css";

type PreparedItem = {
  file: File;
  previewUrl: string;
};

type ProcessedItem = {
  sourceName: string;
  asset: LibraryAsset;
};

const SUPPORTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const SUPPORTED_VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);
const ACCEPTED_MEDIA = "image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm";

function isImageFile(file: File) { return SUPPORTED_IMAGE_TYPES.has(file.type); }
function isVideoFile(file: File) { return SUPPORTED_VIDEO_TYPES.has(file.type); }
function isSupportedMedia(file: File) { return isImageFile(file) || isVideoFile(file); }

export function PreparedMediaPage({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<PreparedItem[]>([]);
  const [pattern, setPattern] = useState("maju-{n}");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [processed, setProcessed] = useState<ProcessedItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => () => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
  }, [items]);

  const names = useMemo(() => items.map((item, index) => outputName(item.file, pattern, index, items.length)), [items, pattern]);
  const imageCount = items.filter((item) => isImageFile(item.file)).length;
  const videoCount = items.filter((item) => isVideoFile(item.file)).length;
  const mediaLabel = imageCount && videoCount ? "Mídia" : videoCount ? "Vídeo" : "Imagem";

  function selectFiles(files: File[]) {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    const supported = files.filter(isSupportedMedia);
    setItems(supported.map((file) => ({ file, previewUrl: URL.createObjectURL(file) })));
    setProcessed([]);
    setError(supported.length !== files.length ? "Alguns arquivos foram ignorados. Use PNG, JPEG, WebP, MP4, MOV ou WebM." : "");
  }

  async function prepareAll() {
    if (!items.length || busy) return;
    setBusy(true);
    setError("");
    setProcessed([]);
    setProgress({ current: 0, total: items.length });
    const completed: ProcessedItem[] = [];

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      try {
        const filename = outputName(item.file, pattern, index, items.length);
        const prepared = isImageFile(item.file)
          ? await reencodeImage(item.file, filename)
          : renamedVideoCopy(item.file, filename);
        const form = new FormData();
        form.set("file", prepared);
        form.set("kind", isVideoFile(item.file) ? "video" : "prepared");
        form.set("name", prepared.name);
        const response = await fetch("/api/library", { method: "POST", body: form });
        if (!response.ok) {
          const detail = await response.json().catch(() => ({})) as { error?: string };
          throw new Error(detail.error || "upload_failed");
        }
        const data = await response.json() as { asset: LibraryAsset };
        completed.push({ sourceName: item.file.name, asset: data.asset });
        setProcessed([...completed]);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(`Não foi possível preparar “${item.file.name}”: ${message}`);
        break;
      } finally {
        setProgress({ current: index + 1, total: items.length });
      }
    }
    setBusy(false);
  }

  function downloadAll() {
    processed.forEach(({ asset }, index) => {
      window.setTimeout(() => {
        const anchor = document.createElement("a");
        anchor.href = asset.url;
        anchor.download = asset.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }, index * 180);
    });
  }

  return (
    <main className="preparedPage">
      <section className="preparedHead">
        <div>
          <button className="preparedBack" type="button" onClick={onBack}>← Voltar para Biblioteca</button>
          <div className="eyebrow">PREPARAR MÍDIA</div>
          <h1>Arquivos prontos para publicar.</h1>
          <p>Prepare imagens e vídeos com nomes organizados sem alterar os originais. Imagens são regravadas para limpar metadados comuns; vídeos são copiados sem recompressão.</p>
        </div>
        <label className="primaryButton preparedUploadButton">
          ＋ Adicionar mídia
          <input type="file" accept={ACCEPTED_MEDIA} multiple onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
        </label>
      </section>

      <section className="preparedWorkspace">
        <aside className="preparedPanel preparedQueue">
          <div className="preparedPanelHead"><strong>Seleção</strong><span>{items.length} arquivo(s)</span></div>
          {!items.length ? (
            <label className="preparedDropzone">
              <input type="file" accept={ACCEPTED_MEDIA} multiple onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
              <span className="preparedDropIcon">＋</span>
              <strong>Escolher imagens ou vídeos</strong>
              <span>PNG, JPEG, WebP, MP4, MOV ou WebM</span>
            </label>
          ) : (
            <div className="preparedFileList">
              {items.map((item, index) => (
                <article className="preparedFileRow" key={`${item.file.name}-${item.file.size}-${item.file.lastModified}`}>
                  {isVideoFile(item.file) ? <video src={item.previewUrl} muted preload="metadata" /> : <img src={item.previewUrl} alt="" />}
                  <div><strong>{item.file.name}</strong><span>{formatBytes(item.file.size)} → {names[index]}</span></div>
                </article>
              ))}
            </div>
          )}
        </aside>

        <section className="preparedPanel preparedPreview">
          <div className="preparedPanelHead"><strong>Prévia</strong><span>Originais preservados</span></div>
          <div className="preparedPreviewStage">
            {items[0]
              ? isVideoFile(items[0].file)
                ? <video src={items[0].previewUrl} controls preload="metadata" />
                : <img src={items[0].previewUrl} alt={items[0].file.name} />
              : <div className="preparedEmptyPreview">Suas mídias aparecem aqui</div>}
          </div>
          <div className="preparedInfoStrip">
            <div><span>Processamento</span><strong>{videoCount && !imageCount ? "Cópia sem recompressão" : imageCount && !videoCount ? "Nova cópia regravada" : "Adaptado ao tipo"}</strong></div>
            <div><span>Biblioteca</span><strong>Prontas / Vídeos</strong></div>
            <div><span>Qualidade</span><strong>Preservada</strong></div>
          </div>
        </section>

        <aside className="preparedPanel preparedSettings">
          <div className="preparedPanelHead"><strong>Preparação</strong><span>{busy ? `${progress.current}/${progress.total}` : mediaLabel}</span></div>
          <label className="preparedField">
            <span>Padrão de nome</span>
            <input value={pattern} maxLength={80} onChange={(event) => setPattern(event.target.value)} placeholder="maju-{n}" />
            <small>Use <b>{"{n}"}</b> para numeração automática. Ex.: maju-look-001.mp4</small>
          </label>

          <div className="preparedChecks">
            <div><span className="preparedCheck">✓</span><div><strong>Preparar uma nova cópia</strong><p>Imagens são regravadas; vídeos são copiados sem recompressão.</p></div></div>
            <div><span className="preparedCheck">✓</span><div><strong>Limpar metadados de imagem</strong><p>Para imagens, a nova cópia não reutiliza EXIF, GPS, XMP ou comentários do original.</p></div></div>
            <div><span className="preparedCheck">✓</span><div><strong>Manter qualidade</strong><p>Sem redimensionamento de imagem e sem recompressão de vídeo.</p></div></div>
            <div><span className="preparedCheck">✓</span><div><strong>Salvar na Biblioteca</strong><p>Imagens entram em Prontas; vídeos entram em Vídeos.</p></div></div>
          </div>

          {error && <div className="errorBanner">{error}</div>}

          <button className="primaryButton preparedPrimary" type="button" disabled={!items.length || busy || !pattern.trim()} onClick={prepareAll}>
            {busy ? `Preparando ${progress.current}/${progress.total}…` : `Preparar ${items.length || ""} ${items.length === 1 ? "arquivo" : "arquivos"}`}
          </button>

          {processed.length > 0 && (
            <div className="preparedResults">
              <div className="preparedResultHead"><strong>{processed.length} pronta(s)</strong><button type="button" onClick={downloadAll}>Baixar todas ↓</button></div>
              {processed.map(({ asset }) => <a key={asset.id} href={asset.url} download={asset.name}>{asset.name}<span>↓</span></a>)}
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}

async function reencodeImage(file: File, filename: string): Promise<File> {
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) throw new Error("formato de imagem não suportado; use PNG, JPEG ou WebP");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { alpha: file.type !== "image/jpeg" });
    if (!context) throw new Error("canvas indisponível");
    if (file.type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("falha ao regravar imagem")), file.type, file.type === "image/png" ? undefined : 0.98));
    return new File([blob], filename, { type: file.type, lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

function renamedVideoCopy(file: File, filename: string): File {
  if (!SUPPORTED_VIDEO_TYPES.has(file.type)) throw new Error("formato de vídeo não suportado; use MP4, MOV ou WebM");
  return new File([file], filename, { type: file.type, lastModified: Date.now() });
}

function outputName(file: File, pattern: string, index: number, total: number) {
  const extension = extensionFor(file.type);
  const number = String(index + 1).padStart(3, "0");
  const fallback = `maju-${number}`;
  let base = pattern.trim() || fallback;
  base = base.replace(/\{n\}/gi, number).replace(/\.[a-z0-9]{2,5}$/i, "");
  base = base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^[-_]+|[-_]+$/g, "");
  if (!base) base = fallback;
  if (total > 1 && !/\{n\}/i.test(pattern)) base = `${base}-${number}`;
  return `${base}.${extension}`;
}

function extensionFor(type: string) {
  if (type === "image/jpeg") return "jpg";
  if (type === "image/webp") return "webp";
  if (type === "video/mp4") return "mp4";
  if (type === "video/quicktime") return "mov";
  if (type === "video/webm") return "webm";
  return "png";
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
