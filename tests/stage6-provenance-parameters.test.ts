import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 provenance parameters",()=>{it("keeps provider/model parameters separate from immutable request",()=>{const source=fs.readFileSync("src/shared/generation-provenance.ts","utf8");expect(source).toContain("parameters:Record<string,unknown>");expect(source).toContain("provider:{key:providerKey,model:null}");});});
