import { useEffect, useMemo, useRef, useState } from "react";
import type { LibraryAsset } from "../shared/library";
import "./asset-picker.css";

type Props = {
  assets: LibraryAsset[];
  value: string[];
  onChange: (ids: string[]) => void;
  ariaLabel: string;
  placeholder?: string;
  maxSelections?: number;
  disabled?: boolean;
};

export function AssetPicker({ assets, value, onChange, ariaLabel, placeholder = "Selecionar imagens", maxSelections, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(() => {
    const map = new Map(assets.map((asset) => [asset.id, asset]));
    return value.map((id) => map.get(id)).filter((asset): asset is LibraryAsset => !!asset);
  }, [assets, value]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return assets.filter((asset) => !normalized || asset.name.toLowerCase().includes(normalized));
  }, [assets, query]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function toggle(id: string) {
    if (value.includes(id)) {
      onChange(value.filter((item) => item !== id));
      return;
    }
    const next = maxSelections === 1 ? [id] : [...value, id];
    if (maxSelections && next.length > maxSelections) return;
    onChange(next);
    if (maxSelections === 1) setOpen(false);
  }

  return (
    <div className={`assetPicker ${open ? "open" : ""}`} ref={rootRef}>
      <button
        className="assetPickerTrigger"
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="assetPickerTriggerVisuals">
          {selected.slice(0, 3).map((asset) => <img key={asset.id} src={asset.url} alt="" />)}
          {selected.length === 0 && <span className="assetPickerEmptyThumb">＋</span>}
        </span>
        <span className="assetPickerTriggerText">
          <strong>{selected.length ? (selected.length === 1 ? selected[0].name : `${selected.length} imagens selecionadas`) : placeholder}</strong>
          <span>{selected.length ? "Clique para revisar a seleção" : `${assets.length} imagem(ns) disponível(is)`}</span>
        </span>
        <span className="assetPickerChevron" aria-hidden="true" />
      </button>

      {open && (
        <div className="assetPickerMenu">
          <div className="assetPickerSearchWrap">
            <input
              className="assetPickerSearch"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar imagem..."
              aria-label="Buscar imagem"
              autoFocus
            />
          </div>
          <div className="assetPickerList">
            {filtered.length === 0 ? (
              <div className="assetPickerNoResults">Nenhuma imagem encontrada.</div>
            ) : filtered.map((asset) => {
              const active = value.includes(asset.id);
              return (
                <button
                  className={`assetPickerOption ${active ? "active" : ""}`}
                  type="button"
                  key={asset.id}
                  onClick={() => toggle(asset.id)}
                >
                  <img src={asset.url} alt="" />
                  <span className="assetPickerOptionText"><strong>{asset.name}</strong><span>{roleLabel(asset)}</span></span>
                  <span className="assetPickerCheck" aria-hidden="true">{active ? "✓" : ""}</span>
                </button>
              );
            })}
          </div>
          {value.length > 0 && (
            <button className="assetPickerClear" type="button" onClick={() => onChange([])}>Limpar seleção</button>
          )}
        </div>
      )}
    </div>
  );
}

function roleLabel(asset: LibraryAsset) {
  if (asset.identityRole === "face_close") return "Rosto / Close";
  if (asset.identityRole === "expression_angle") return "Expressões e ângulos";
  if (asset.identityRole === "full_body") return "Corpo inteiro";
  if (asset.identityRole === "back") return "Costas";
  if (asset.identityRole === "identity_board") return "Identity Board";
  return "Imagem";
}
