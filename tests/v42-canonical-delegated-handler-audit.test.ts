// @ts-nocheck
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const runtime = fs.readFileSync("src/client/canvas-v42/croqui/connected-runtime.ts", "utf8");

describe("v42 delegated handler authority", () => {
  it("materializes canonical UI without legacy fake delegated actions", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v42-handler-authority-"));
    const output = path.join(dir, "canvas-v42-preview.html");
    try {
      execFileSync(process.execPath, ["scripts/materialize-v42-production.mjs", output], { stdio: "pipe" });
      const html = fs.readFileSync(output, "utf8");

      expect(html).toContain("if(type==='upload') return;");
      expect(html).toContain("btn.addEventListener('click',()=>{ node.classList.remove('menuOpen'); });");
      expect(html).toContain("btn.addEventListener('click',()=>{});");
      expect(html).toContain("addCard?.addEventListener('click',()=>{});");
      expect(html).toContain("node.querySelector('.nodePreview')?.addEventListener('click',()=>{});");

      expect(html).not.toContain("if(type==='upload'){ showToast('Upload simulado'); return; }");
      expect(html).not.toContain("if(tool==='favorite') showToast('Favoritado'); if(tool==='reuse') showToast('Comando reutilizado');");
      expect(html).not.toContain("if(action==='download') showToast('Download simulado');");
      expect(html).not.toContain("refs.splice(idx,1); renderRefs(); showToast(\`Referência removida");
      expect(html).not.toContain("refs.push({id:\`ref_\${Date.now()}_\${refs.length}\`}); renderRefs(); showToast(\`Referência adicionada");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps delegated actions under connected runtime without propagation interception", () => {
    expect(runtime).not.toContain("stopImmediatePropagation()");
    expect(runtime).toContain('target?.closest<HTMLButtonElement>(".multiRefGroupRemove")');
    expect(runtime).toContain('target?.closest(".multiRefGroupAddCard,.multiRefFloatingAdd,.multiRefAddSolo")');
    expect(runtime).toContain("const emptyRefPreview = !hasRefs");
    expect(runtime).toContain('api.showToast("Referência removida")');
    expect(runtime).toContain('closest<HTMLButtonElement>("[data-menu],[data-tool]")');
  });
});
