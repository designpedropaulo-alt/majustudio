import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const browserSource = readFileSync("scripts/image-agent/browser.mjs", "utf8");
const agentSource = readFileSync("scripts/image-agent/run.mjs", "utf8");

describe("image agent background contract", () => {
  it("never takes over the visible Chrome session to generate", () => {
    expect(browserSource).not.toContain("chrome.activate()");
    expect(browserSource).not.toContain("set frontmost to true");
    expect(browserSource).not.toContain("keystroke \"v\"");
    expect(browserSource).not.toContain("key code 36");
    expect(browserSource).not.toContain("pbcopy");
    expect(browserSource).toContain("set minimized of w to true");
    expect(browserSource).toContain("input.files = transfer.files");
    expect(browserSource).toContain("send.click()");
  });

  it("keeps Studio progress stages while ChatGPT runs in background", () => {
    expect(agentSource).toContain('stage: "Preparando referências"');
    expect(agentSource).toContain('stage: "Enviando para geração"');
    expect(agentSource).toContain('stage: "Gerando imagem"');
    expect(agentSource).toContain('stage: "Resultado recebido"');
    expect(agentSource).toContain('stage: "Salvando resultado"');
  });
});
