import { useEffect, useMemo, useState } from "react";
import type { DnaAuthorityIds, DnaHistoryEntry, DnaProfile, DnaSectionKey, DnaTraits } from "../shared/dna";
import type { IdentityVariant, LibraryAsset } from "../shared/library";
import { StudioSelect } from "./StudioSelect";
import "./dna.css";

type Modal = "edit" | "authorities" | "history" | null;

const AUTHORITY_META: Array<{ key: IdentityVariant; label: string; description: string }> = [
  { key: "face", label: "Rosto", description: "Autoridade facial" },
  { key: "half_body", label: "Meio corpo", description: "Proporção superior" },
  { key: "full_body", label: "Corpo inteiro", description: "Proporção corporal" },
  { key: "back", label: "Costas", description: "Referência posterior" },
];

const SECTION_META: Array<{ key: DnaSectionKey; label: string; fields: Array<{ key: string; label: string }> }> = [
  { key: "face", label: "Rosto", fields: [
    { key: "shape", label: "Formato" }, { key: "eyes", label: "Olhos" }, { key: "brows", label: "Sobrancelhas" },
    { key: "nose", label: "Nariz" }, { key: "lips", label: "Lábios" },
  ]},
  { key: "skin", label: "Pele", fields: [
    { key: "tone", label: "Tom" }, { key: "undertone", label: "Subtom" }, { key: "freckles", label: "Sardas" }, { key: "texture", label: "Textura" },
  ]},
  { key: "hair", label: "Cabelo", fields: [
    { key: "base", label: "Base" }, { key: "roots", label: "Raiz" }, { key: "highlights", label: "Luzes" }, { key: "hairstyleRule", label: "Regra" },
  ]},
  { key: "body", label: "Corpo", fields: [
    { key: "build", label: "Build" }, { key: "definition", label: "Definição" }, { key: "torso", label: "Torso" }, { key: "waist", label: "Cintura" },
  ]},
  { key: "proportions", label: "Proporções", fields: [
    { key: "legs", label: "Pernas" }, { key: "hips", label: "Quadris" }, { key: "thighs", label: "Coxas" }, { key: "bust", label: "Busto" },
  ]},
  { key: "fixed", label: "Marcas fixas", fields: [
    { key: "tattoos", label: "Tatuagens" }, { key: "jewelry", label: "Joias" }, { key: "phone", label: "Telefone" }, { key: "beautyFilter", label: "Filtro de beleza" },
  ]},
];

export function DNAPage() {
  const [profile, setProfile] = useState<DnaProfile | null>(null);
  const [identityAssets, setIdentityAssets] = useState<LibraryAsset[]>([]);
  const [history, setHistory] = useState<DnaHistoryEntry[]>([]);
  const [modal, setModal] = useState<Modal>(null);
  const [draftTraits, setDraftTraits] = useState<DnaTraits | null>(null);
  const [draftRules, setDraftRules] = useState<string[]>([]);
  const [draftAuthorities, setDraftAuthorities] = useState<DnaAuthorityIds>({ face: null, half_body: null, full_body: null, back: null });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [dnaResponse, libraryResponse] = await Promise.all([
        fetch("/api/dna/maju"),
        fetch("/api/library?kind=identity"),
      ]);
      if (!dnaResponse.ok || !libraryResponse.ok) throw new Error("load_failed");
      const dnaData = await dnaResponse.json() as { profile: DnaProfile };
      const libraryData = await libraryResponse.json() as { assets: LibraryAsset[] };
      setProfile(dnaData.profile);
      setIdentityAssets(libraryData.assets);
    } catch {
      setError("Não foi possível carregar o DNA Maju.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const authorityCount = useMemo(() => profile ? Object.values(profile.authorities).filter(Boolean).length : 0, [profile]);

  function openEdit() {
    if (!profile) return;
    setDraftTraits(structuredClone(profile.traits));
    setDraftRules([...profile.rules]);
    setModal("edit");
  }

  function openAuthorities() {
    if (!profile) return;
    setDraftAuthorities({
      face: profile.authorities.face?.id ?? null,
      half_body: profile.authorities.half_body?.id ?? null,
      full_body: profile.authorities.full_body?.id ?? null,
      back: profile.authorities.back?.id ?? null,
    });
    setModal("authorities");
  }

  async function openHistory() {
    setModal("history");
    const response = await fetch("/api/dna/maju/history");
    if (!response.ok) return;
    const data = await response.json() as { history: DnaHistoryEntry[] };
    setHistory(data.history);
  }

  async function saveTraits() {
    if (!draftTraits || draftRules.length !== 4) return;
    await save({ traits: draftTraits, rules: draftRules });
  }

  async function saveAuthorities() {
    await save({ authorityIds: draftAuthorities });
  }

  async function save(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/dna/maju", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("save_failed");
      const data = await response.json() as { profile: DnaProfile };
      setProfile(data.profile);
      setModal(null);
    } catch {
      setError("Não foi possível salvar o DNA Maju.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <main className="dnaPage"><div className="dnaState">Carregando DNA Maju…</div></main>;
  if (!profile) return <main className="dnaPage"><div className="dnaState">{error || "DNA Maju indisponível."}</div></main>;

  return (
    <main className="dnaPage">
      <section className="dnaHead">
        <div>
          <div className="dnaStatus"><span className="dnaStatusDot" /> Identidade principal ativa</div>
          <div className="eyebrow">DNA MAJU</div>
          <h1>A identidade oficial da MAJU.</h1>
          <p>Defina as autoridades visuais e as características que devem permanecer consistentes em todas as gerações. A Biblioteca guarda os arquivos; aqui você decide o que é canônico.</p>
        </div>
        <button className="primaryButton" type="button" onClick={openEdit}>Editar DNA</button>
      </section>

      {error && <div className="errorBanner">{error}</div>}

      <section className="dnaOverview">
        <article className="dnaPanel">
          <div className="dnaPanelHead">
            <div><h2>Autoridades visuais</h2><p>As imagens oficiais usadas como referência de identidade.</p></div>
            <button className="secondaryButton" type="button" onClick={openAuthorities}>Gerenciar</button>
          </div>
          <div className="dnaAuthorityGrid">
            {AUTHORITY_META.map((meta) => {
              const asset = profile.authorities[meta.key];
              return (
                <article className="dnaAuthorityCard" key={meta.key}>
                  <div className="dnaAuthorityVisual">
                    {asset ? <img src={asset.url} alt={`${meta.label}: ${asset.name}`} /> : <div className="dnaAuthorityEmpty">Sem imagem</div>}
                    <span className="dnaCanonicalBadge">CANÔNICA</span>
                  </div>
                  <div className="dnaAuthorityMeta"><strong>{meta.label}</strong><span>{asset?.name ?? meta.description}</span></div>
                </article>
              );
            })}
          </div>
        </article>

        <article className="dnaPanel">
          <div className="dnaPanelHead"><div><h2>Resumo do DNA</h2><p>Estado atual da identidade principal.</p></div></div>
          <div className="dnaSummary">
            <div className="dnaMetric"><strong>{String(authorityCount).padStart(2, "0")}</strong><span>autoridades definidas</span></div>
            <div className="dnaMetric"><strong>01</strong><span>identidade ativa</span></div>
            <div className="dnaMetric"><strong>06</strong><span>grupos de características</span></div>
            <div className="dnaMetric"><strong>{Math.round((authorityCount / 4) * 100)}%</strong><span>autoridades visuais</span></div>
          </div>
        </article>
      </section>

      <section className="dnaSection">
        <div className="dnaSectionHead"><div><h2>Características canônicas</h2><p>O que deve permanecer consistente na identidade visual.</p></div></div>
        <div className="dnaTraitsGrid">
          {SECTION_META.map((section) => (
            <article className="dnaTraitCard" key={section.key}>
              <div className="dnaTraitHead"><h3>{section.label}</h3><span className="dnaFixedBadge">FIXADO</span></div>
              <div className="dnaTraitRows">
                {section.fields.map((field) => (
                  <div className="dnaTraitRow" key={field.key}>
                    <span>{field.label}</span>
                    <span>{(profile.traits[section.key] as Record<string, string>)[field.key]}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="dnaRulesBox">
        <div className="dnaPanelHead"><div><h2>Regras de preservação</h2><p>Proteções que o Studio deve respeitar ao usar a identidade.</p></div></div>
        <div className="dnaRules">
          {profile.rules.map((rule, index) => <div className="dnaRule" key={rule}><strong>Regra {index + 1}.</strong> {rule}</div>)}
        </div>
      </section>

      <div className="dnaBottomActions">
        <button className="secondaryButton" type="button" onClick={openHistory}>Histórico do DNA</button>
        <button className="primaryButton" type="button" onClick={openEdit}>Editar DNA</button>
      </div>

      {modal === "authorities" && (
        <ModalShell title="Autoridades visuais" description="Escolha, para cada posição, um arquivo de Identidade já salvo na Biblioteca." onClose={() => !busy && setModal(null)}>
          <div className="dnaAuthorityForm">
            {AUTHORITY_META.map((meta) => {
              const options = [
                { value: "none", label: "Nenhuma imagem" },
                ...identityAssets.filter((asset) => asset.identityVariant === meta.key).map((asset) => ({ value: asset.id, label: asset.name })),
              ];
              return (
                <label className="dnaField" key={meta.key}>
                  <span>{meta.label}</span>
                  <StudioSelect
                    value={draftAuthorities[meta.key] ?? "none"}
                    options={options}
                    ariaLabel={`Autoridade de ${meta.label}`}
                    onChange={(value) => setDraftAuthorities((current) => ({ ...current, [meta.key]: value === "none" ? null : value }))}
                  />
                </label>
              );
            })}
          </div>
          <div className="modalActions"><button className="secondaryButton" type="button" onClick={() => setModal(null)} disabled={busy}>Cancelar</button><button className="primaryButton" type="button" onClick={saveAuthorities} disabled={busy}>{busy ? "Salvando..." : "Salvar autoridades"}</button></div>
        </ModalShell>
      )}

      {modal === "edit" && draftTraits && (
        <ModalShell title="Editar DNA Maju" description="Altere apenas características que realmente fazem parte da identidade canônica." wide onClose={() => !busy && setModal(null)}>
          <div className="dnaEditGrid">
            {SECTION_META.map((section) => (
              <fieldset className="dnaEditSection" key={section.key}>
                <legend>{section.label}</legend>
                {section.fields.map((field) => (
                  <label className="dnaTextField" key={field.key}>
                    <span>{field.label}</span>
                    <input
                      value={(draftTraits[section.key] as Record<string, string>)[field.key]}
                      onChange={(event) => setDraftTraits((current) => {
                        if (!current) return current;
                        const next = structuredClone(current);
                        (next[section.key] as Record<string, string>)[field.key] = event.target.value;
                        return next;
                      })}
                    />
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <div className="dnaRulesEdit">
            <h3>Regras de preservação</h3>
            {draftRules.map((rule, index) => (
              <label className="dnaTextField" key={index}><span>Regra {index + 1}</span><textarea value={rule} onChange={(event) => setDraftRules((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} /></label>
            ))}
          </div>
          <div className="modalActions"><button className="secondaryButton" type="button" onClick={() => setModal(null)} disabled={busy}>Cancelar</button><button className="primaryButton" type="button" onClick={saveTraits} disabled={busy}>{busy ? "Salvando..." : "Salvar DNA"}</button></div>
        </ModalShell>
      )}

      {modal === "history" && (
        <ModalShell title="Histórico do DNA" description="Registro das alterações anteriores do DNA principal." onClose={() => setModal(null)}>
          <div className="dnaHistoryList">
            {history.length === 0 ? <div className="dnaHistoryEmpty">Nenhuma alteração registrada ainda.</div> : history.map((entry, index) => (
              <div className="dnaHistoryItem" key={entry.id}><strong>Versão anterior {index + 1}</strong><span>{formatDateTime(entry.createdAt)}</span></div>
            ))}
          </div>
          <div className="modalActions"><button className="primaryButton" type="button" onClick={() => setModal(null)}>Fechar</button></div>
        </ModalShell>
      )}
    </main>
  );
}

function ModalShell({ title, description, children, onClose, wide = false }: { title: string; description: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`modal dnaModal ${wide ? "dnaModalWide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="dna-modal-title">
        <h2 id="dna-modal-title">{title}</h2><p>{description}</p>{children}
      </div>
    </div>
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}
