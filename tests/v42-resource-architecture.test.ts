import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { CanvasBoard } from "../src/shared/canvas";
import type { LibraryAsset } from "../src/shared/library";
import { canvasBoardToV42, mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "../src/client/canvas-v42/canvas-v42-adapter";
import { buildCroquiResourceCatalog } from "../src/client/canvas-v42/croqui/resource-catalog";
import { addResourceToSnapshot, attachResourceToPrompt } from "../src/client/canvas-v42/croqui/resource-actions";

const asset = (overrides: Partial<LibraryAsset> & Pick<LibraryAsset,"id"|"kind"|"mimeType"|"sourceType">): LibraryAsset => ({
  id: overrides.id,
  name: overrides.name ?? overrides.id,
  kind: overrides.kind,
  identityVariant: overrides.identityVariant ?? null,
  identityRole: overrides.identityRole ?? null,
  mimeType: overrides.mimeType,
  sizeBytes: overrides.sizeBytes ?? 10,
  createdAt: overrides.createdAt ?? "2026-10-05T10:00:00.000Z",
  url: overrides.url ?? `/api/library/${overrides.id}/content`,
  favorite: overrides.favorite ?? false,
  sourceType: overrides.sourceType,
  sourceRef: overrides.sourceRef ?? null,
});

const blank: V42BoardSnapshot = { viewport:{x:0,y:0,zoom:1}, nodes:[], edges:[] };
const base: CanvasBoard = { version:2, viewport:{x:0,y:0,zoom:1}, nodes:[], edges:[], groups:[] };

describe("v42 canonical resource architecture", () => {
  it("classifies the same real asset into every relevant selector category", () => {
    const upload = asset({id:"upload",kind:"generated_image",mimeType:"image/png",sourceType:"upload"});
    const generatedCopy = asset({id:"copy",kind:"generated_image",mimeType:"image/png",sourceType:"generated",sourceRef:"result-1"});
    const prepared = asset({id:"prepared",kind:"prepared",mimeType:"image/png",sourceType:"prepared"});
    const video = asset({id:"video",kind:"video",mimeType:"video/mp4",sourceType:"upload"});
    const identityBoard = asset({id:"dna-active",kind:"identity",mimeType:"image/jpeg",sourceType:"identity",identityVariant:"identity_board",identityRole:"identity_board"});
    const unusedIdentity = asset({id:"dna-unused",kind:"identity",mimeType:"image/png",sourceType:"identity",identityVariant:"face",identityRole:"face_close"});
    const resources:any = {
      assets:[upload,generatedCopy,prepared,video,identityBoard,unusedIdentity],
      dna:{id:"maju",name:"MAJU",traits:{},rules:[],authorities:{face_close:[unusedIdentity],expression_angle:[],full_body:[],back:[]},identityBoard,updatedAt:"now"},
      results:[{id:"result-1",projectId:"p",projectName:"Teste",mediaKind:"image",mimeType:"image/png",createdAt:"2026-10-05T11:00:00.000Z",url:"/api/generation-results/result-1/media"}],
      references:[{id:"ref",name:"Perfil referência",assets:[{id:"prepared",name:"prepared",kind:"prepared",mimeType:"image/png",createdAt:"2026-10-05T10:00:00.000Z",url:"/api/library/prepared/content"}]}],
    };
    const catalog=buildCroquiResourceCatalog(resources);
    expect(catalog.find(x=>x.assetId==="upload")?.cats).toEqual(expect.arrayContaining(["imagens","uploads"]));
    expect(catalog.find(x=>x.assetId==="prepared")?.cats).toEqual(expect.arrayContaining(["imagens","referencias"]));
    expect(catalog.find(x=>x.assetId==="video")?.cats).toEqual(expect.arrayContaining(["videos","uploads"]));
    expect(catalog.find(x=>x.assetId==="result-1")?.cats).toEqual(expect.arrayContaining(["imagens","resultados"]));
    expect(catalog.filter(x=>x.type==="dna").map(x=>x.assetId)).toEqual(["dna-active"]);
    expect(catalog.some(x=>x.assetId==="dna-unused")).toBe(false);
    expect(catalog.some(x=>x.assetId==="copy")).toBe(false);
  });

  it("round-trips a Library selection through CanvasBoard without losing asset identity", () => {
    const media:any={id:"library:asset-a",assetId:"asset-a",name:"Imagem A",type:"image",mediaKind:"image",cat:"imagens",cats:["imagens","uploads"],origin:"Upload",cls:"upload",url:"/api/library/asset-a/content",source:"library",sourceType:"upload"};
    const added=addResourceToSnapshot(blank,media,{x:50,y:70});
    const persisted=mergeV42IntoCanvasBoard(added.snapshot,base);
    const node=persisted.nodes.find(n=>n.id===added.nodeId)!;
    expect(node).toMatchObject({kind:"upload",assetId:"asset-a",assetUrl:"/api/library/asset-a/content",assetMediaKind:"image"});
    const reopened=canvasBoardToV42(persisted);
    expect(reopened.nodes.find(n=>n.id===added.nodeId)?.results[0]).toMatchObject({assetId:"asset-a",assetUrl:"/api/library/asset-a/content",mediaKind:"image"});
  });

  it("connects selected media and DNA to a generation node using the real edge-role contract", () => {
    const image:any={id:"library:ref",assetId:"ref",name:"Ref",type:"image",mediaKind:"image",cat:"imagens",cats:["imagens"],origin:"Upload",cls:"upload",url:"/api/library/ref/content",source:"library",sourceType:"upload"};
    const dna:any={id:"dna:board",assetId:"board",name:"DNA",type:"dna",mediaKind:"image",cat:"dna",cats:["dna"],origin:"DNA MAJU",cls:"dna",url:"/api/library/board/content",source:"dna",sourceType:"identity"};
    let prepared=attachResourceToPrompt(blank,image);
    prepared=attachResourceToPrompt(prepared.snapshot,dna,prepared.targetId);
    const persisted=mergeV42IntoCanvasBoard(prepared.snapshot,base);
    const target=persisted.nodes.find(n=>n.id===prepared.targetId)!;
    expect(target.kind).toBe("image");
    const roles=persisted.edges.filter(e=>e.target===target.id).map(e=>e.role);
    expect(roles).toContain("reference");
    expect(roles).toContain("identity");
  });

  it("has a single Library backend and explicit generated provenance in every generation pipeline", () => {
    const index=fs.readFileSync("src/server/index.ts","utf8");
    const entry=fs.readFileSync("src/server/entry.ts","utf8");
    expect(index).not.toMatch(/app\.(get|post|delete|patch)\("\/api\/library/);
    expect(entry).toContain('root.route("/api", libraryUploadRoutes)');
    expect(entry).toContain('root.route("/api", libraryOrganizationRoutes)');
    expect(entry).toContain('root.route("/api", libraryContentRoutes)');
    for(const path of ["src/server/generation-execution-routes.ts","src/server/image-animation-routes.ts","src/server/motion-transfer-routes.ts"]){
      const text=fs.readFileSync(path,"utf8");
      expect(text).toContain("source_type,source_ref");
      expect(text).toContain("'generated'");
    }
    const migration=fs.readFileSync("migrations/0028_generated_library_origin.sql","utf8");
    expect(migration).toContain("source_type = 'generated'");
    expect(migration).toContain("source_ref = (");
  });
});
