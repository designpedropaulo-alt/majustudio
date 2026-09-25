import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const main = readFileSync("src/client/main.tsx", "utf8");
const control = readFileSync("src/client/AgentControl.tsx", "utf8");
const css = readFileSync("src/client/agent-control.css", "utf8");

describe("MAJU Agent control UI", () => {
  it("mounts only in the Canvas workspace", () => {
    expect(main).toContain('import { AgentControl } from "./AgentControl"');
    expect(main).toContain('canvasAgentControlMount');
    expect(main).toContain('<AgentControl />');
  });

  it("uses the official Worker control API", () => {
    expect(control).toContain('/api/agent-control/status');
    expect(control).toContain('/api/agent-control/command');
    expect(control).toContain('/api/agent-control/cancel-current');
    expect(control).toContain('"activate" | "pause" | "restart"');
  });

  it("shows the approved operational states", () => {
    for (const label of ["Agent offline", "Agent parado", "Agent iniciando", "Agent pronto", "Gerando imagem", "Erro no Agent"]) {
      expect(control).toContain(label);
    }
    expect(control).toContain("Project: MAJU Generation");
    expect(control).toContain("Reiniciar Agent");
  });

  it("allows an active generation to be cancelled or the Agent to be stopped", () => {
    expect(control).toContain('const generating = state === "generating"');
    expect(control).toContain("Cancelar geração");
    expect(control).toContain("Parar Agent");
    expect(control).toContain('disabled={busy || !active || generating}');
    expect(control).not.toContain("A geração atual termina antes que o Agent possa ser pausado ou reiniciado.");
  });

  it("keeps the control clear of the Canvas save-state text", () => {
    expect(css).toContain('.canvasAgentControlMount');
    expect(css).toContain('position: fixed');
    expect(css).toContain('right: 286px');
    expect(css).toContain('.agentPanel');
  });
});
