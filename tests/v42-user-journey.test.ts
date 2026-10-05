import { describe, expect, it, vi } from "vitest";
import type { CanvasBoard, CanvasNode } from "../src/shared/canvas";
import type { GenerationExecutionStatus } from "../src/client/generation-client";
import { mergeV42IntoCanvasBoard, type V42BoardSnapshot } from "../src/client/canvas-v42/canvas-v42-adapter";
import { executeV42ImageGeneration } from "../src/client/canvas-v42/canvas-v42-generation";
import { attachResourceToPrompt } from "../src/client/canvas-v42/croqui/resource-actions";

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
});
