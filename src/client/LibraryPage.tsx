import { useEffect, useMemo, useState } from "react";
import type { IdentityRole, LibraryAsset, LibraryKind } from "../shared/library";
import { PreparedMediaPage } from "./PreparedMediaPage";
import { StudioSelect } from "./StudioSelect";
import "./library.css";

type Filter = "all" | LibraryKind;
type IdentityFilter = "all" | IdentityRole;
type Sort = "newest" | "oldest" | "name";
type ProjectOption = { id: string; name: string };

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "prepared", label: "Prontas" },
  { value: "generated_image", label: "Imagens geradas" },
  { value: "video", label: "Vídeos" },
  { value: "identity", label: "Identidade" },
];

const SORT_OPTIONS: Array<{ value: Sort; label: string }> = [
  { value: "newest", label: "Mais recentes" },
  { value: "oldest", label: "Mais antigas" },
  { value: "name", label: "Nome A–Z" },
];

const IDENTITY_FILTERS: Array<{ value: IdentityFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "face_close", label: "Rosto / Close" },
  { value: "expression_angle", label: "Expressões e ângulos" },
  { value: "full_body", label: "Corpo inteiro" },
  { value: "back", label: "Costas" },
  { value: "identity_board", label: "Identity Board" },
];

const UPLOAD_KIND_OPTIONS: Array<{ value: Exclude<LibraryKind, "prepared">; label: string }> = [
  { value: "generated_image", label: "Imagem gerada" },
  { value: "video", label: "Vídeo" },
  { value: "identity", label: "Identidade" },
];

const IDENTITY_ROLE_OPTIONS: Array<{ value: IdentityRole; label: string }> = [
  { value: "face_close", label: "Rosto / Close" },
  { value: "expression_angle", label: "Expressões e ângulos" },
  { value: "full_body", label: "Corpo inteiro" },
  { value: "back", label: "Costas" },
  { value: "identity_board", label: "Identity Board / Montagem canônica" },
];

export function LibraryPage() {
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [identityFilter, setIdentityFilter] = useState<IdentityFilter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<LibraryAsset | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [uploadKind, setUploadKind] = useState<Exclude<LibraryKind, "prepared">>("identity");
  const [uploadIdentityRole, setUploadIdentityRole] = useState<IdentityRole>("face_close");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [canvasAsset, setCanvasAsset] = useState<LibraryAsset | null>(null);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [canvasBusy, setCanvasBusy] = useState(false);

  async function loadAssets() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/library");
      if (!response.ok) throw new Error("load_failed");
      const data = await response.json() as { assets: LibraryAsset[] };
      setAssets(data.assets);
    } catch {
      setError("Não foi possível carregar a Biblioteca.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAssets();
  }, []);

  useEffect(() => {
    if (!previewAsset) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewAsset(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewAsset]);

  const counts = useMemo(() => ({
    all: assets.length,
    prepared: assets.filter((asset) => asset.kind === "prepared").length,
    generated_image: assets.filter((asset) => asset.kind === "generated_image").length,
    video: assets.filter((asset) => asset.kind === "video").length,
    identity: assets.filter((asset) => asset.kind === "identity").length,
  }), [assets]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const items = assets.filter((asset) => {
      const filterOk = filter === "all" || asset.kind === filter;
      const identityOk = filter !== "identity" || identityFilter === "all" || asset.identityRole === identityFilter;
      const queryOk = !normalized || asset.name.toLowerCase().includes(normalized);
      return filterOk && identityOk && queryOk;
    });

    return items.sort((a, b) => {
      if (sort === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sort === "name") return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [assets, filter, identityFilter, query, sort]);

  const uploadPreviews = useMemo(() => uploadFiles.map((file) => ({ file, url: URL.createObjectURL(file) })), [uploadFiles]);

  useEffect(() => () => {
    uploadPreviews.forEach((preview) => URL.revokeObjectURL(preview.url));
  }, [uploadPreviews]);

  function resetUploadSelection() {
    setUploadFiles([]);
    setUploadProgress({ current: 0, total: 0 });
  }

  function closeUpload() {
    if (busy) return;
    setUploadOpen(false);
    resetUploadSelection();
  }

  async function upload() {
    if (!uploadFiles.length) return;
    setBusy(true);
    setError("");
    setUploadProgress({ current: 0, total: uploadFiles.length });

    const failed: File[] = [];
    for (let index = 0; index < uploadFiles.length; index += 1) {
      const file = uploadFiles[index];
      const form = new FormData();
      form.set("file", file);
      form.set("kind", uploadKind);
      form.set("name", file.name.replace(/\.[^.]+$/, ""));
      if (uploadKind === "identity") form.set("identityRole", uploadIdentityRole);

      try {
        const response = await fetch("/api/library", { method: "POST", body: form });
        if (!response.ok) failed.push(file);
      } catch {
        failed.push(file);
      }
      setUploadProgress({ current: index + 1, total: uploadFiles.length });
    }

    try {
      await loadAssets();
      if (failed.length) {
        setUploadFiles(failed);
        setUploadProgress({ current: 0, total: failed.length });
        setError(`${failed.length} arquivo(s) não foram enviados. Os demais foram adicionados normalmente.`);
      } else {
        setUploadOpen(false);
        resetUploadSelection();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(asset: LibraryAsset) {
    if (!window.confirm(`Excluir “${asset.name}”?`)) return;
    const response = await fetch(`/api/library/${asset.id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Não foi possível excluir o arquivo.");
      return;
    }
    setAssets((current) => current.filter((item) => item.id !== asset.id));
    if (previewAsset?.id === asset.id) setPreviewAsset(null);
  }

  async function openCanvasPicker(asset: LibraryAsset) {
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/projects");
      if (!response.ok) throw new Error("projects_load_failed");
      const payload = await response.json() as { projects?: ProjectOption[] };
      const projects = payload.projects ?? [];
      if (!projects.length) {
        setError("Crie um projeto antes de enviar arquivos da Biblioteca para o Canvas.");
        return;
      }
      setProjectOptions(projects);
      setTargetProjectId(projects[0].id);
      setCanvasAsset(asset);
    } catch {
      setError("Não foi possível carregar os projetos.");
    }
  }

  async function addToCanvas() {
    if (!canvasAsset || !targetProjectId || canvasBusy) return;
    setCanvasBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/projects/${targetProjectId}/canvas/library-assets`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ assetId: canvasAsset.id }),
      });
      if (!response.ok) throw new Error("canvas_add_failed");
      const projectName = projectOptions.find((project) => project.id === targetProjectId)?.name ?? "projeto";
      setNotice(`“${canvasAsset.name}” foi adicionado ao Canvas de ${projectName}.`);
      setCanvasAsset(null);
      setPreviewAsset(null);
    } catch {
      setError("Não foi possível adicionar o arquivo ao Canvas.");
    } finally {
      setCanvasBusy(false);
    }
  }

  if (preparing) {
    return <PreparedMediaPage onBack={() => {
      setPreparing(false);
      setFilter("prepared");
      void loadAssets();
    }} />;
  }

  return (
    <main className="libraryPage">
      <section className="libraryHead">
        <div>
          <div className="eyebrow">BIBLIOTECA</div>
          <h1>Tudo que você criou, em um só lugar.</h1>
          <p>Imagens geradas, arquivos prontos, vídeos e identidade oficial da MAJU.</p>
        </div>
        <div className="libraryHeadActions">
          <button className="secondaryButton" type="button" onClick={() => setPreparing(true)}>Preparar mídia</button>
          <button className="primaryButton" type="button" onClick={() => setUploadOpen(true)}>＋ Upload</button>
        </div>
      </section>

      <div className="libraryToolbar">
        <input
          className="librarySearch"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar na biblioteca..."
          aria-label="Buscar na biblioteca"
        />
        <div className="libraryToolbarRight">
          <div className="libraryFilters">
            {FILTERS.map((item) => (
              <button
                className={`filterButton ${filter === item.value ? "active" : ""}`}
                type="button"
                key={item.value}
                onClick={() => {
                  setFilter(item.value);
                  if (item.value !== "identity") setIdentityFilter("all");
                }}
              >
                {item.label}<span className="libraryFilterCount">{counts[item.value]}</span>
              </button>
            ))}
          </div>
          <div className="librarySort">
            <StudioSelect value={sort} options={SORT_OPTIONS} ariaLabel="Ordenar biblioteca" onChange={setSort} />
          </div>
        </div>
      </div>

      {filter === "identity" && (
        <div className="identitySubfilters" aria-label="Tipos de identidade">
          {IDENTITY_FILTERS.map((item) => (
            <button
              className={`identitySubfilter ${identityFilter === item.value ? "active" : ""}`}
              type="button"
              key={item.value}
              onClick={() => setIdentityFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {error && <div className="errorBanner">{error}</div>}
      {notice && <div className="libraryResultSummary">{notice}</div>}

      {!loading && filtered.length > 0 && !notice && (
        <div className="libraryResultSummary">{filtered.length} {filtered.length === 1 ? "arquivo" : "arquivos"}</div>
      )}

      {loading ? (
        <div className="libraryState">Carregando Biblioteca…</div>
      ) : filtered.length === 0 ? (
        <div className="libraryState">
          <strong>Nada por aqui ainda.</strong>
          <span>{query ? `Nenhum arquivo encontrado para “${query}”.` : filter === "prepared" ? "As imagens preparadas aparecerão aqui." : "Seus arquivos aparecerão aqui."}</span>
        </div>
      ) : (
        <section className="libraryGrid">
          {filtered.map((asset) => (
            <article className="libraryCard" key={asset.id}>
              <button className="libraryVisual" type="button" onClick={() => setPreviewAsset(asset)} aria-label={`Abrir ${asset.name}`}>
                {asset.kind === "video" ? (
                  <video src={asset.url} muted preload="metadata" />
                ) : (
                  <img src={asset.url} alt={asset.name} loading="lazy" />
                )}
                <span className="libraryBadge">{assetLabel(asset)}</span>
                <span className="libraryOpenHint">Abrir</span>
              </button>
              <div className="libraryMeta">
                <div className="libraryTitleRow">
                  <div>
                    <h3>{asset.name}</h3>
                    <span>{formatDate(asset.createdAt)} · {formatBytes(asset.sizeBytes)}</span>
                  </div>
                  <div className="libraryActions">
                    <button className="libraryActionButton" type="button" onClick={() => void openCanvasPicker(asset)} aria-label={`Usar ${asset.name} no Canvas`}>＋</button>
                    <button className="libraryActionButton" type="button" onClick={() => setPreviewAsset(asset)} aria-label={`Visualizar ${asset.name}`}>⌕</button>
                    <a className="libraryActionButton" href={asset.url} download={asset.name} aria-label={`Baixar ${asset.name}`}>↓</a>
                    <button className="libraryActionButton danger" type="button" onClick={() => remove(asset)} aria-label={`Excluir ${asset.name}`}>×</button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {previewAsset && (
        <div className="libraryPreviewBackdrop" role="presentation" onMouseDown={(event) => {
          if (event.currentTarget === event.target) setPreviewAsset(null);
        }}>
          <div className="libraryPreviewModal" role="dialog" aria-modal="true" aria-label={`Visualização de ${previewAsset.name}`}>
            <div className="libraryPreviewTopbar">
              <div>
                <strong>{previewAsset.name}</strong>
                <span>{assetLabel(previewAsset)} · {formatDate(previewAsset.createdAt)} · {formatBytes(previewAsset.sizeBytes)}</span>
              </div>
              <div className="libraryPreviewActions">
                <button className="primaryButton" type="button" onClick={() => void openCanvasPicker(previewAsset)}>Usar no Canvas</button>
                <a className="secondaryButton" href={previewAsset.url} download={previewAsset.name}>Baixar</a>
                <button className="libraryPreviewClose" type="button" onClick={() => setPreviewAsset(null)} aria-label="Fechar visualização">×</button>
              </div>
            </div>
            <div className="libraryPreviewStage">
              {previewAsset.kind === "video" ? (
                <video src={previewAsset.url} controls autoPlay={false} />
              ) : (
                <img src={previewAsset.url} alt={previewAsset.name} />
              )}
            </div>
          </div>
        </div>
      )}

      {canvasAsset && (
        <div className="modalBackdrop" role="presentation" onMouseDown={(event) => {
          if (event.currentTarget === event.target && !canvasBusy) setCanvasAsset(null);
        }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="library-canvas-title">
            <h2 id="library-canvas-title">Usar no Canvas</h2>
            <p>Escolha em qual projeto adicionar “{canvasAsset.name}”. O arquivo continuará na Biblioteca e não será duplicado.</p>
            <div className="libraryField">
              <span>Projeto</span>
              <StudioSelect
                value={targetProjectId}
                options={projectOptions.map((project) => ({ value: project.id, label: project.name }))}
                ariaLabel="Projeto de destino"
                onChange={setTargetProjectId}
              />
            </div>
            <div className="modalActions">
              <button className="secondaryButton" type="button" onClick={() => setCanvasAsset(null)} disabled={canvasBusy}>Cancelar</button>
              <button className="primaryButton" type="button" onClick={() => void addToCanvas()} disabled={!targetProjectId || canvasBusy}>{canvasBusy ? "Adicionando…" : "Adicionar ao Canvas"}</button>
            </div>
          </div>
        </div>
      )}

      {uploadOpen && (
        <div className="modalBackdrop" role="presentation" onMouseDown={(event) => {
          if (event.currentTarget === event.target) closeUpload();
        }}>
          <div className="modal libraryUploadModal" role="dialog" aria-modal="true" aria-labelledby="library-upload-title">
            <h2 id="library-upload-title">Adicionar à Biblioteca</h2>
            <p>Escolha onde estes arquivos pertencem.</p>

            <div className="libraryUploadFields">
              <div className="libraryField">
                <span>Categoria</span>
                <StudioSelect
                  value={uploadKind}
                  options={UPLOAD_KIND_OPTIONS}
                  ariaLabel="Categoria do arquivo"
                  onChange={(value) => {
                    setUploadKind(value);
                    resetUploadSelection();
                  }}
                />
              </div>

              {uploadKind === "identity" && (
                <div className="libraryField">
                  <span>Tipo de identidade</span>
                  <StudioSelect
                    value={uploadIdentityRole}
                    options={IDENTITY_ROLE_OPTIONS}
                    ariaLabel="Tipo de identidade"
                    onChange={(value) => {
                      setUploadIdentityRole(value);
                      resetUploadSelection();
                    }}
                  />
                </div>
              )}
            </div>

            <label className="libraryFileInput">
              <input
                type="file"
                multiple
                accept={uploadKind === "video" ? "video/*" : "image/*"}
                onChange={(event) => setUploadFiles(Array.from(event.target.files ?? []))}
              />
              <span>{uploadFiles.length ? `${uploadFiles.length} arquivo(s) selecionado(s)` : "Selecionar arquivos"}</span>
            </label>

            {uploadPreviews.length > 0 && (
              <div className="libraryUploadPreviewGrid" aria-label="Prévia dos arquivos selecionados">
                {uploadPreviews.map(({ file, url }) => (
                  <div className="libraryUploadPreview" key={`${file.name}-${file.size}-${file.lastModified}`}>
                    {file.type.startsWith("video/") ? <video src={url} muted /> : <img src={url} alt={file.name} />}
                  </div>
                ))}
              </div>
            )}

            <div className="modalActions libraryUploadActions">
              <button className="secondaryButton" type="button" onClick={closeUpload} disabled={busy}>Cancelar</button>
              <button className="primaryButton" type="button" onClick={upload} disabled={!uploadFiles.length || busy}>
                {busy ? `Enviando ${uploadProgress.current}/${uploadProgress.total}...` : `Adicionar${uploadFiles.length > 1 ? ` ${uploadFiles.length} arquivos` : ""}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function assetLabel(asset: LibraryAsset) {
  if (asset.kind === "prepared") return "Pronta";
  if (asset.kind === "generated_image") return "Imagem gerada";
  if (asset.kind === "video") return "Vídeo";
  return asset.identityRole ? `Identidade · ${identityRoleLabel(asset.identityRole)}` : "Identidade";
}

function identityRoleLabel(role: IdentityRole) {
  if (role === "face_close") return "Rosto / Close";
  if (role === "expression_angle") return "Expressões e ângulos";
  if (role === "full_body") return "Corpo inteiro";
  if (role === "back") return "Costas";
  return "Identity Board";
}

function formatDate(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
