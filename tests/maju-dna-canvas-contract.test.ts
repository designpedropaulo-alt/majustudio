import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("MAJU DNA Canvas contract", () => {
  it("activates canonical DNA from the node identity without requiring a legacy DNA node", () => {
    const preflight = fs.readFileSync("src/server/generation-preflight-routes.ts", "utf8");
    expect(preflight).toContain('const usesDna = source.identity === "maju" || hasConnectedDna(board, source.id)');
    expect(preflight).toContain("dna.identityBoardAssetId");
    expect(preflight).toContain('name: "Identity Board canônica"');
    expect(preflight).toContain('role: "identity"');
    expect(preflight).toContain('dna_identity_board_missing');
    expect(preflight).not.toContain("FROM dna_authority_assets WHERE profile_id='maju'");
  });

  it("fails closed before a MAJU image can reach a provider without the single canonical reference", () => {
    const execution = fs.readFileSync("src/server/generation-execution-routes.ts", "utf8");
    expect(execution).toContain('throw new Error("maju_dna_required")');
    expect(execution).toContain('throw new Error("maju_identity_board_required")');
    expect(execution).toContain('throw new Error("maju_identity_reference_required")');
  });

  it("keeps the prompt out of the image card and exposes the active identity", () => {
    const canvas = fs.readFileSync("src/client/CanvasPage.tsx", "utf8");
    expect(canvas).toContain('DNA Maju ativo ✓');
    expect(canvas).toContain('const dnaConnected = node.identity === "maju" || hasRole(node.id, "identity")');
    expect(canvas).not.toContain('<div className="canvasCompactPrompt">{node.text || "Descreva o que você quer criar"}</div>');
  });
});
