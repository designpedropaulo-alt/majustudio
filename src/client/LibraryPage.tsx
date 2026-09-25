import { useEffect, useMemo, useState } from "react";
import type { IdentityVariant, LibraryAsset, LibraryKind } from "../shared/library";
import { StudioSelect } from "./StudioSelect";
import "./library.css";

type Filter = "all" | LibraryKind;
type IdentityFilter = "all" | IdentityVariant;

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "generated_image", label: "Imagens geradas" },
  { value: "video", label: "Vídeos" },
  { value: "identity", label: "Identidade" },
];

const IDENTITY_FILTERS: Array<{ value: IdentityFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "face", label: "Rosto" },
  { value: "half_body", label: "Meio corpo" },
  { value: "full_body", label: "Corpo inteiro" },
  { value: "back", label: "Costas" },
];

const UPLOAD_KIND_OPTIONS: Array<{ value: LibraryKind; label: string }> = [
  { value: "generated_image", label: "Imagem gerada" },
  { value: "video", label: "Vídeo" },
  { value: "identity", label: "Identidade" },
];

const IDENTITY_VARIANT_OPTIONS: Array<{ value: IdentityVariant; label: string }> = [
  { value: "face", label: "Rosto" },
  { value: "half_body", label: "Meio corpo" },
  { value: "full_body", label: "Corpo inteiro" },
  { value: "back", label: "Costas" },
];

export function LibraryPage() {
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [identityFilter, setIdentityFilter] = useState<IdentityFilter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadKind, setUploadKind] = useState<LibraryKind>("identity");
  const [uploadIdentityVariant, setUploadIdentityVariant] = useState<IdentityVariant>("face");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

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

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return assets.filter((asset) => {
      const filterOk = filter === "all" || asset.kind === filter;
      const identityOk = filter !== "identity" || identityFilter === "all" || asset.identityVariant === identityFilter;
      const queryOk = !normalized || asset.name.toLowerCase().includes(normalized);
      return filterOk && identityOk && queryOk;
    });
  }, [assets, filter, identityFilter, query]);

  async function upload() {
    if (!uploadFile) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", uploadFile);
      form.set("kind", uploadKind);
      form.set("name", uploadFile.name.replace(/\.[^.]+$/, ""));
      if (uploadKind === "identity") form.set("identityVariant", uploadIdentityVariant);

      const response = await fetch("/api/library", { method: "POST", body: form });
      if (!response.ok) throw new Error("upload_failed");
      setUploadOpen(false);
      setUploadFile(null);
      await loadAssets();
    } catch {
      setError("Não foi possível enviar o arquivo. Confira a categoria, o tipo e o tamanho máximo de 50 MB.");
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
  }

  return (
    <main className="libraryPage">
      <section className="libraryHead">
        <div>
          <div className="eyebrow">BIBLIOTECA</div>
          <h1>Tudo que você criou, em um só lugar.</h1>
          <p>Imagens geradas, vídeos e arquivos oficiais de identidade da MAJU.</p>
        </div>
        <button className="primaryButton" type="button" onClick={() => setUploadOpen(true)}>＋ Upload</button>
      </section>

      <div className="libraryToolbar">
        <input
          className="librarySearch"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar na biblioteca..."
          aria-label="Buscar na biblioteca"
        />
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
              {item.label}
            </button>
          ))}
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

      {loading ? (
        <div className="libraryState">Carregando Biblioteca…</div>
      ) : filtered.length === 0 ? (
        <div className="libraryState">
          <strong>Nada por aqui ainda.</strong>
          <span>{query ? `Nenhum arquivo encontrado para “${query}”.` : "Seus arquivos aparecerão aqui."}</span>
        </div>
      ) : (
        <section className="libraryGrid">
          {filtered.map((asset) => (
            <article className="libraryCard" key={asset.id}>
              <a className="libraryVisual" href={asset.url} target="_blank" rel="noreferrer">
                {asset.kind === "video" ? (
                  <video src={asset.url} muted preload="metadata" />
                ) : (
                  <img src={asset.url} alt={asset.name} loading="lazy" />
                )}
                <span className="libraryBadge">{assetLabel(asset)}</span>
              </a>
              <div className="libraryMeta">
                <div className="libraryTitleRow">
                  <div>
                    <h3>{asset.name}</h3>
                    <span>{formatDate(asset.createdAt)} · {formatBytes(asset.sizeBytes)}</span>
                  </div>
                  <div className="libraryActions">
                    <a className="libraryActionButton" href={asset.url} download={asset.name} aria-label={`Baixar ${asset.name}`}>↓</a>
                    <button className="libraryActionButton danger" type="button" onClick={() => remove(asset)} aria-label={`Excluir ${asset.name}`}>×</button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {uploadOpen && (
        <div className="modalBackdrop" role="presentation" onMouseDown={(event) => {
          if (event.currentTarget === event.target && !busy) setUploadOpen(false);
        }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="library-upload-title">
            <h2 id="library-upload-title">Adicionar à Biblioteca</h2>
            <p>Escolha onde este arquivo pertence.</p>

            <div className="libraryField">
              <span>Categoria</span>
              <StudioSelect
                value={uploadKind}
                options={UPLOAD_KIND_OPTIONS}
                ariaLabel="Categoria do arquivo"
                onChange={(value) => {
                  setUploadKind(value);
                  setUploadFile(null);
                }}
              />
            </div>

            {uploadKind === "identity" && (
              <div className="libraryField">
                <span>Tipo de identidade</span>
                <StudioSelect
                  value={uploadIdentityVariant}
                  options={IDENTITY_VARIANT_OPTIONS}
                  ariaLabel="Tipo de identidade"
                  onChange={setUploadIdentityVariant}
                />
              </div>
            )}

            <label className="libraryFileInput">
              <input
                type="file"
                accept={uploadKind === "video" ? "video/*" : "image/*"}
                onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)}
              />
              <span>{uploadFile ? uploadFile.name : "Selecionar arquivo"}</span>
            </label>

            <div className="modalActions">
              <button className="secondaryButton" type="button" onClick={() => setUploadOpen(false)} disabled={busy}>Cancelar</button>
              <button className="primaryButton" type="button" onClick={upload} disabled={!uploadFile || busy}>{busy ? "Enviando..." : "Adicionar"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function assetLabel(asset: LibraryAsset) {
  if (asset.kind === "generated_image") return "Imagem gerada";
  if (asset.kind === "video") return "Vídeo";
  return asset.identityVariant ? `Identidade · ${identityVariantLabel(asset.identityVariant)}` : "Identidade";
}

function identityVariantLabel(variant: IdentityVariant) {
  if (variant === "face") return "Rosto";
  if (variant === "half_body") return "Meio corpo";
  if (variant === "full_body") return "Corpo inteiro";
  return "Costas";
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
