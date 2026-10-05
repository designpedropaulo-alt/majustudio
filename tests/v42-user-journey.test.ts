import { describe, expect, it, vi } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import type { GenerationExecutionStatus } from "../src/client/generation-client";
import { mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "../src/client/canvas-v42/canvas-v42-adapter";
import { executeV42ImageGeneration } from "../src/client/canvas-v42/canvas-v42-generation";
import { attachResourceToPrompt } from "../src/client/canvas-v42/croqui/resource-actions";
import { applyV42ResultAction } from "../src/client/canvas-v42/canvas-v42-resources";

function baseNode(id:string,kind:CanvasNode["kind"]):CanvasNode{return {id,kind,x:0,y:0,title:kind,text:"",composition:"free",clothes:"free",scene:"free",identity:"free"};}

describe("v42 simulated user journey",()=>{
  it("opens Canvas, connects a Library reference + DNA, generates, and reopens without losing anything",async()=>{
    const empty:V42BoardSnapshot={viewport:{x:0,y:0,zoom:1},nodes:[],edges:[]};
    const reference:any={id:"library:look",assetId:"look",name:"Look",type:"image",mediaKind:"image",cat:"imagens",cats:["imagens","uploads"],origin:"Upload",cls:"upload",url:"/api/library/look/content",source:"library",sourceType:"upload"};
    const dna:any={id:"dna:board",assetId:"board",name:"DNA MAJU",type:"dna",mediaKind:"image",cat:"dna",cats:["dna"],origin:"DNA MAJU",cls:"dna",url:"/api/library/board/content",source:"dna",sourceType:"identity"};
    let flow=attachResourceToPrompt(empty,reference);
    const generatorId=flow.targetId;
    flow=attachResourceToPrompt(flow.snapshot,dna,generatorId);
    const snapshot:V42BoardSnapshot={...flow.snapshot,nodes:flow.snapshot.nodes.map(n=>n.id===generatorId?{...n,prompt:"Maju em editorial natural, preserve a referência"}:n)};
    const base:CanvasBoard={version:2,viewport:{x:0,y:0,zoom:1},nodes:[],edges:[],groups:[]};
    const persisted=mergeV42IntoCanvasBoard(snapshot,base);
    expect(persisted.edges.filter(e=>e.target===generatorId).map(e=>e.role)).toEqual(expect.arrayContaining(["reference","identity"]));
    expect(persisted.nodes.find(n=>n.kind==="upload")?.assetId).toBe("look");

    const executor=vi.fn(async(args:{projectId:string;sourceNodeId:string;board:CanvasBoard;onStatus?:(s:GenerationExecutionStatus)=>void})=>{
      const result:CanvasNode={...baseNode("result-1","result_image"),assetId:"generated-1",assetUrl:"/api/generation-results/generated-1/media",assetMediaKind:"image",runStatus:"completed"};
      return {board:{...args.board,nodes:[...args.board.nodes,result],edges:[...args.board.edges,{id:"result-edge",source:args.sourceNodeId,target:result.id,role:"result" as const}]},job:{id:"job-1",providerKey:"mock-image-v1"}};
    });
    const generated=await executeV42ImageGeneration({projectId:"project-journey",sourceNodeId:generatorId,quantity:1,snapshot,baseBoard:persisted},executor);
    expect(executor).toHaveBeenCalledTimes(1);
    const visualGenerator=generated.snapshot.nodes.find(n=>n.id===generatorId)!;
    expect(visualGenerator.prompt).toContain("editorial natural");
    expect(visualGenerator.results[0]).toMatchObject({assetId:"generated-1",mediaKind:"image"});
    const reopenedBoard=mergeV42IntoCanvasBoard(generated.snapshot,generated.board);
    expect(reopenedBoard.nodes.find(n=>n.kind==="upload")?.assetId).toBe("look");
    expect(reopenedBoard.edges.some(e=>e.role==="identity"&&e.target===generatorId)).toBe(true);
    expect(reopenedBoard.edges.some(e=>e.role==="reference"&&e.target===generatorId)).toBe(true);
    expect(reopenedBoard.edges.some(e=>e.role==="result"&&e.source===generatorId)).toBe(true);
  });


  it("prepares image-to-video from a generated result with a real anchor and MAJU identity", () => {
    const result: CanvasNode = {
      ...baseNode("result-image", "result_image"),
      x: 120,
      y: 80,
      identity: "maju",
      assetId: "generated-image",
      assetUrl: "/api/generation-results/generated-image/media",
      assetMediaKind: "image",
      imageGenerationConfig: { model: "gpt-image-2.5-flare", quality: "medium", resolution: "2K", aspectRatio: "4:5" },
    };
    const board: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [result],
      edges: [],
      groups: [],
    };
    const prepared = applyV42ResultAction({ board, resultId: result.id, action: "animate" });
    const target = prepared.board.nodes.find((node) => node.id === prepared.targetId)!;
    expect(target.kind).toBe("video_animate");
    expect(target.identity).toBe("maju");
    expect(target.imageAnimationConfig).toMatchObject({
      model: "kling-3.0-turbo/standard",
      resolution: "720p",
      durationSeconds: 5,
    });
    expect(prepared.board.edges).toContainEqual(expect.objectContaining({
      source: result.id,
      target: target.id,
      role: "anchor",
    }));
  });

  it("maps uploaded video and image into Motion Control source and anchor roles", () => {
    const base: CanvasBoard = {
      version: 2,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [
        { ...baseNode("anchor", "upload"), assetId: "anchor-image", assetUrl: "/api/library/anchor-image/content", assetMediaKind: "image" },
        { ...baseNode("source", "upload"), assetId: "source-video", assetUrl: "/api/library/source-video/content", assetMediaKind: "video", videoDurationSeconds: 8 },
        { ...baseNode("motion", "video_replicate"), identity: "maju", videoGenerationConfig: { model: "kling-3.0-motion-control", resolution: "720p", characterOrientation: "video" } },
      ],
      edges: [],
      groups: [],
    };
    const snapshot: V42BoardSnapshot = {
      viewport: base.viewport,
      nodes: [
        { id: "anchor", kind: "upload", x: 0, y: 0, title: "Âncora", prompt: "", refs: [], results: [{ id: "a", assetId: "anchor-image", assetUrl: "/api/library/anchor-image/content", mediaKind: "image" }], activeResultIndex: 0 },
        { id: "source", kind: "upload", x: 0, y: 0, title: "Fonte", prompt: "", refs: [], results: [{ id: "v", assetId: "source-video", assetUrl: "/api/library/source-video/content", mediaKind: "video" }], activeResultIndex: 0 },
        { id: "motion", kind: "video", x: 0, y: 0, title: "Replicar", prompt: "", refs: [], results: [], activeResultIndex: 0 },
      ],
      edges: [
        { id: "anchor-edge", source: "anchor", target: "motion" },
        { id: "source-edge", source: "source", target: "motion" },
      ],
    };
    const merged = mergeV42IntoCanvasBoard(snapshot, base);
    expect(merged.edges.find((edge) => edge.id === "anchor-edge")?.role).toBe("anchor");
    expect(merged.edges.find((edge) => edge.id === "source-edge")?.role).toBe("source");
    expect(merged.nodes.find((node) => node.id === "source")?.assetMediaKind).toBe("video");
    expect(merged.nodes.find((node) => node.id === "motion")?.videoGenerationConfig?.model).toBe("kling-3.0-motion-control");
  });
});
