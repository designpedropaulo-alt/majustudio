import { useEffect, useMemo, useState } from "react";
import type { DnaProfile } from "../shared/dna";
import "./canvas-media.css";

export function CanvasDnaPreview() {
  const [profile, setProfile] = useState<DnaProfile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/dna/maju");
        if (!response.ok) throw new Error("dna_load_failed");
        const data = await response.json() as { profile: DnaProfile };
        if (!cancelled) setProfile(data.profile);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const fallbackAssets = useMemo(() => {
    if (!profile) return [];
    return [
      ...profile.authorities.face_close.slice(0, 1),
      ...profile.authorities.expression_angle.slice(0, 1),
      ...profile.authorities.full_body.slice(0, 1),
      ...profile.authorities.back.slice(0, 1),
    ].slice(0, 4);
  }, [profile]);

  const groups = profile ? [
    ["Rosto / Close", profile.authorities.face_close.length],
    ["Expressões", profile.authorities.expression_angle.length],
    ["Corpo inteiro", profile.authorities.full_body.length],
    ["Costas", profile.authorities.back.length],
  ] as const : [];

  if (failed) {
    return <>
      <div className="canvasMediaEmpty dna">Não foi possível carregar o DNA</div>
      <div className="canvasStatus error"><i /> DNA indisponível</div>
    </>;
  }

  if (!profile) {
    return <>
      <div className="canvasMediaEmpty dna">Carregando DNA Maju…</div>
      <div className="canvasStatus"><i /> Sincronizando identidade</div>
    </>;
  }

  return <>
    {profile.identityBoard ? (
      <img className="canvasMediaPreview dna" src={profile.identityBoard.url} alt="Identity Board da MAJU" />
    ) : fallbackAssets.length ? (
      <div className="canvasDnaMosaic">
        {fallbackAssets.map((asset) => <img key={asset.id} src={asset.url} alt={asset.name} />)}
      </div>
    ) : (
      <div className="canvasMediaEmpty dna">DNA sem imagens canônicas</div>
    )}
    <div className="canvasSectionLabel">AUTORIDADES</div>
    <div className="canvasPills">
      {groups.map(([label, count]) => <span key={label}>{label} · {count}</span>)}
      {profile.identityBoard && <span>Identity Board</span>}
    </div>
    <div className="canvasStatus"><i /> DNA canônico sincronizado</div>
  </>;
}
