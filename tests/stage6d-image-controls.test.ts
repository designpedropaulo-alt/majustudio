import { describe,expect,it } from "vitest";
import { sanitizeImageControls } from "../src/shared/image-generation-controls";
describe("Stage 6D image controls",()=>{it("normalizes provider-neutral controls",()=>{expect(sanitizeImageControls({composition:"free",clothes:"preserve",scene:"free",identity:"maju",width:1024.4,height:1535.7,seed:42,negativePrompt:" blur "})).toMatchObject({width:1024,height:1536,seed:42,negativePrompt:"blur"});});});
