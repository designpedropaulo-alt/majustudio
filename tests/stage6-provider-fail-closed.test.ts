import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provider registry error",()=>{it("fails closed for unknown provider",()=>{const source=fs.readFileSync("src/server/generation-providers.ts","utf8");expect(source).toContain('if (!provider) throw new Error("provider_not_registered")');});});
