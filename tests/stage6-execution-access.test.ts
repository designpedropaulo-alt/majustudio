import { describe, expect, it } from "vitest";
import { isProtectedStudioMutation } from "../src/server/access-auth";
describe("Stage 6 execution access",()=>{it("protects job creation",()=>expect(isProtectedStudioMutation(new Request("https://studio.test/api/generation-jobs",{method:"POST"}))).toBe(true));it("keeps result media reads non-mutating",()=>expect(isProtectedStudioMutation(new Request("https://studio.test/api/generation-results/x/media"))).toBe(false));});
