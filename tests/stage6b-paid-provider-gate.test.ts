import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6B paid-provider gate",()=>{it("contains no real external provider adapter or credential in execution runtime",()=>{const provider=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(provider).toContain("mock-image-v1");expect(provider).not.toMatch(/api[_-]?key|bearer |openai|kling|runway|replicate/i);});});
