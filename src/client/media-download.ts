function safeBaseName(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return normalized || "majustudio-media";
}

function extensionFor(contentType: string, url: string, mediaKind?: "image" | "video") {
  if (contentType.includes("jpeg")) return "jpg";
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  if (contentType.includes("mp4")) return "mp4";
  if (contentType.includes("quicktime")) return "mov";
  if (contentType.includes("webm")) return "webm";
  const clean = url.split("?")[0]?.split("#")[0] ?? "";
  const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (match) return match[1].toLowerCase();
  return mediaKind === "video" ? "mp4" : "jpg";
}

export async function downloadMedia(url: string, name: string, mediaKind?: "image" | "video") {
  const base = safeBaseName(name);
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`download_failed_${response.status}`);
    const blob = await response.blob();
    const extension = extensionFor(blob.type, url, mediaKind);
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `${base}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = base;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
}

export async function downloadMediaBatch(items: Array<{ url: string; name: string; mediaKind?: "image" | "video" }>) {
  for (const item of items) await downloadMedia(item.url, item.name, item.mediaKind);
}
