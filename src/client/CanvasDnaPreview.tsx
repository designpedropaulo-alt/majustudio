import { useEffect, useMemo, useState } from "react";
import type { DnaProfile } from "../shared/dna";
import { downloadMedia, downloadMediaBatch } from "./media-download";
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

  const downloadItems = profile.identityBoard
    ? [{ url: profile.identityBoard.url, name: profile.identityBoard.name || "maju-identity-board", mediaKind: "image" as const }]
    : fallbackAssets.map((asset) => ({ url: asset.url, name: asset.name, mediaKind: "image" as const }));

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
    {downloadItems.length > 0 && <div className="canvasActionRow"><button className="canvasActionButton" type="button" onClick={() => void (downloadItems.length === 1 ? downloadMedia(downloadItems[0].url, downloadItems[0].name, "image") : downloadMediaBatch(downloadItems))}>{downloadItems.length === 1 ? "Baixar" : "Baixar mídias"}</button></div>}
    <div className="canvasStatus"><i /> DNA canônico sincronizado</div>
  </>;
}
