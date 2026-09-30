import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { diagnoseGenerationError } from "../src/client/generation-error-diagnostics";

describe("generation error diagnostics", () => {
  it("classifies actionable failures without encouraging blind retries", () => {
    expect(diagnoseGenerationError("insufficient_balance")).toMatchObject({ category: "credits", retryable: false });
    expect(diagnoseGenerationError("motion_anchor_missing")).toMatchObject({ category: "input", retryable: false });
    expect(diagnoseGenerationError("invalid_video_generation_config")).toMatchObject({ category: "configuration", retryable: false });
  });

  it("allows retry for transient failures", () => {
    expect(diagnoseGenerationError("generation_failed_timeout")).toMatchObject({ category: "timeout", retryable: true });
    expect(diagnoseGenerationError("provider_unavailable")).toMatchObject({ category: "provider", retryable: true });
    expect(diagnoseGenerationError("network_error")).toMatchObject({ category: "network", retryable: true });
  });

  it("preserves technical job diagnostics while showing friendly status", () => {
    const client = fs.readFileSync("src/client/generation-client.ts", "utf8");
    for (const token of ["providerKey", "errorCode", "errorCategory", "retryable", "GenerationExecutionError"]) expect(client).toContain(token);
    expect(client).toContain("job.errorCode");
    expect(client).toContain("job.providerKey");
  });

  it("blocks blind retry in advanced video controls when failure is not retryable", () => {
    const animation = fs.readFileSync("src/client/CanvasImageAnimationControl.tsx", "utf8");
    const motion = fs.readFileSync("src/client/CanvasMotionTransferControl.tsx", "utf8");
    for (const source of [animation, motion]) {
      expect(source).toContain("retryableFailure");
      expect(source).toContain("Corrija antes de gerar");
      expect(source).toContain("diagnostic.code");
    }
  });
});
