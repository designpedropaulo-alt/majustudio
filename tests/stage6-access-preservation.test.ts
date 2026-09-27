import { describe,expect,it } from "vitest";
import fs from "node:fs";
describe("Stage 6 Access preservation",()=>{it("preserves RS256 JWT verification while adding generation-jobs protection",()=>{const source=fs.readFileSync("src/server/access-auth.ts","utf8");for(const token of ["RS256","crypto.subtle.importKey","crypto.subtle.verify","cf-access-jwt-assertion","/api/generation-jobs"])expect(source).toContain(token);});});
