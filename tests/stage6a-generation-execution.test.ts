import { describe, expect, it } from "vitest";
import { MockImageProvider, getImageProvider } from "../src/server/generation-providers";

describe("Stage 6A provider-neutral execution", () => {
  it("registers a mock image provider without external API", () => {
    const provider = getImageProvider();
    expect(provider).toBeInstanceOf(MockImageProvider);
    expect(provider.key).toBe("mock-image-v1");
    expect(provider.capabilities).toContain("image.textToImage");
  });
  it("returns a valid PNG signature", async () => {
    const provider = getImageProvider();
    const output = await provider.generate({ version:1, projectId:"p", preflightId:"pf", sourceNodeId:"n", kind:"image", prompt:"test", preflight:{version:1,id:"pf",projectId:"p",sourceNodeId:"n",kind:"image",prompt:"test",controls:{composition:"free",clothes:"free",scene:"free",identity:"free"},references:[],dna:null,ready:true,issues:[],provider:null,createdAt:new Date(0).toISOString()} });
    expect(Array.from(output.bytes.slice(0,8))).toEqual([137,80,78,71,13,10,26,10]);
    expect(output.mimeType).toBe("image/png");
  });
});
