import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const browser = readFileSync("scripts/agent/chatgpt-project.mjs", "utf8");
const agent = readFileSync("scripts/agent/image-agent.mjs", "utf8");
const boot = readFileSync("scripts/agent/boot.mjs", "utf8");

describe("Stage 6 P1 hardening", () => {
  it("uses the same broad image candidate rules for baseline and generated output", () => {
    const snapshotStart = browser.indexOf("function generationSnapshot()");
    const stateStart = browser.indexOf("function currentGenerationState");
    expect(snapshotStart).toBeGreaterThan(-1);
    expect(stateStart).toBeGreaterThan(snapshotStart);
    const snapshot = browser.slice(snapshotStart, stateStart);
    expect(snapshot).toContain("renderedLarge");
    expect(snapshot).toContain("naturalLarge");
    expect(snapshot).toContain("composerArea?.contains(img)");
    expect(snapshot).toContain("data-message-author-role");
  });

  it("tracks authenticated download success and failure instead of waiting blindly", () => {
    expect(browser).toContain("window.__majustudioDownloads");
    expect(browser).toContain("status: 'pending'");
    expect(browser).toContain("status: 'success'");
    expect(browser).toContain("status: 'error'");
    expect(browser).toContain("authenticatedDownloadState(download.filename)");
    expect(browser).toContain('downloadState.status !== "success"');
  });

  it("preserves the actual generated image type", () => {
    expect(browser).toContain("function detectDownloadedImageType");
    expect(browser).toContain('extension: ".webp"');
    expect(browser).toContain('extension: ".jpg"');
    expect(browser).toContain('extension: ".avif"');
    expect(agent).toContain("function mimeForImagePath");
    expect(agent).not.toContain('type: "image/png" }), path.basename(filePath)');
  });

  it("keeps user-turn confirmation short and nonfatal", () => {
    expect(browser).toContain("timeoutMs = 6_000");
    expect(browser).toContain('return "__submitted_unconfirmed__"');
  });

  it("restores the previous Chrome tab by original location before URL fallback", () => {
    expect(browser).toContain("function activeChromeTabLocation()");
    expect(browser).toContain("previousTabLocation = activeChromeTabLocation()");
    expect(browser).toContain("previous.windowIndex");
    expect(browser).toContain("previous.tabIndex");
  });

  it("reports meaningful generation stages and cleans job temp files", () => {
    expect(agent).toContain('progress: 70, stage: "Imagem pronta"');
    expect(agent).toContain('progress: 78, stage: "Baixando resultado"');
    expect(agent).toContain('progress: 85, stage: "Resultado recebido"');
    expect(agent).toContain('progress: 92, stage: "Salvando resultado"');
    expect(agent).toContain("rmSync(preparedDir, { recursive: true, force: true })");
    expect(agent).toContain("rmSync(TMP_DIR, { recursive: true, force: true })");
  });

  it("backs off repeated network failures in both Boot and Image Agent", () => {
    expect(boot).toContain("MAX_POLL_BACKOFF_MS");
    expect(boot).toContain("pollDelay * 2");
    expect(agent).toContain("MAX_POLL_BACKOFF_MS");
    expect(agent).toContain("pollDelay * 2");
  });
});
