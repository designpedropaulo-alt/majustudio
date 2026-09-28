import type { GenerationRequest, ImageGenerationProvider, ProviderOutput } from "../shared/generation-execution";

export type PoyoImageProviderEnv = { POYO_API_KEY?: string; POYO_BASE_URL?: string };
type SubmitResponse = { data?: { task_id?: string }; task_id?: string };
type TaskResponse = { data?: { status?: string; files?: string[]; output?: { files?: string[] } }; status?: string; files?: string[]; output?: { files?: string[] } };
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function taskState(payload:TaskResponse){const data=payload.data??payload;return{status:data.status??"",files:data.files??data.output?.files??[]};}
function pngDimensions(bytes:Uint8Array){if(bytes.length<24||bytes[0]!==137||bytes[1]!==80||bytes[2]!==78||bytes[3]!==71)throw new Error("poyo_invalid_png");const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);const width=view.getUint32(16);const height=view.getUint32(20);if(!width||!height)throw new Error("poyo_invalid_dimensions");return{width,height};}

export class PoyoGptImageProvider implements ImageGenerationProvider {
  readonly key="poyo-gpt-image-2";
  readonly capabilities=["image.textToImage","image.imageToImage","image.multiReference","identity.reference","composition.reference"] as const;
  constructor(private readonly env:PoyoImageProviderEnv){}
  async generate(request:GenerationRequest):Promise<ProviderOutput>{
    if(request.kind!=="image")throw new Error("poyo_unsupported_kind");
    const apiKey=this.env.POYO_API_KEY?.trim();if(!apiKey)throw new Error("poyo_not_configured");
    const base=(this.env.POYO_BASE_URL?.trim()||"https://api.poyo.ai").replace(/\/$/,"");
    const headers={Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"};
    const submit=await fetch(`${base}/api/generate/submit`,{method:"POST",headers,body:JSON.stringify({model:"gpt-image-2",input:{prompt:request.prompt,output_format:"png",n:1}})});
    if(!submit.ok)throw new Error(`poyo_submit_${submit.status}`);
    const submitted=await submit.json<SubmitResponse>();const taskId=submitted.data?.task_id??submitted.task_id;if(!taskId)throw new Error("poyo_task_id_missing");
    let fileUrl:string|undefined;
    for(let attempt=0;attempt<60;attempt++){const response=await fetch(`${base}/api/generate/status?task_id=${encodeURIComponent(taskId)}`,{headers});if(!response.ok)throw new Error(`poyo_status_${response.status}`);const state=taskState(await response.json<TaskResponse>());if(["failed","error","cancelled"].includes(state.status))throw new Error(`poyo_${state.status}`);if(["succeeded","finished","completed"].includes(state.status)&&state.files[0]){fileUrl=state.files[0];break;}await sleep(1000);}
    if(!fileUrl)throw new Error("poyo_timeout");
    const media=await fetch(fileUrl);if(!media.ok)throw new Error(`poyo_media_${media.status}`);
    const bytes=new Uint8Array(await media.arrayBuffer());const mimeType=media.headers.get("content-type")?.split(";")[0]??"";if(mimeType!=="image/png")throw new Error("poyo_unexpected_media_type");
    const {width,height}=pngDimensions(bytes);
    return{bytes,mimeType:"image/png",width,height,metadata:{providerTaskId:taskId,providerModel:"gpt-image-2",transientProviderUrl:true}};
  }
}
