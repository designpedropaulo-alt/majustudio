import { describe,expect,it } from "vitest";
import { PROVIDER_POLICY } from "../src/shared/provider-registry";
describe("Stage 6F provider neutrality",()=>{it("forbids Canvas-owned provider selection",()=>expect(PROVIDER_POLICY.canvasOwnsProviderChoice).toBe(false));it("requires explicit enablement before paid execution",()=>expect(PROVIDER_POLICY.paidExecutionRequiresExplicitEnablement).toBe(true));});
