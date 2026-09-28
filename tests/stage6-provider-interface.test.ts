import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider interface",()=>{it("uses a common ImageGenerationProvider interface",()=>{const source=fs.readFileSync("src/shared/generation-execution.ts","utf8");expect(source).toContain("interface ImageGenerationProvider");expect(source).toContain("generate(request: GenerationRequest, inputs?: ProviderGenerationInputs)");expect(source).toContain("capabilities");});});
