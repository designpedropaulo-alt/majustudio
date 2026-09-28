import { describe, expect, it } from "vitest";
import { MockImageProvider } from "../src/server/generation-providers";
import type { GenerationRequest } from "../src/shared/generation-execution";

describe("Stage 6 mock output", () => {
  it("uses deterministic PNG output for repeatable integration testing", async () => {
    const provider = new MockImageProvider();
    const request = { kind: "image", prompt: "same" } as GenerationRequest;
    const a = await provider.generate(request);
    const b = await provider.generate(request);
    expect(Array.from(a.bytes)).toEqual(Array.from(b.bytes));
  });
});
