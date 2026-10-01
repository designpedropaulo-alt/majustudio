import { Hono } from "hono";
import { DNA_AUTHORITY_GROUPS, normalizeDnaRules, normalizeDnaTraits, type DnaAuthorityGroup, type DnaProfile } from "../shared/dna";

type Bindings={DB:D1Database};
type HistoryRow={id:string;snapshot_json:string;created_at:string};
type AssetIdRow={id:string};

export const dnaHistoryRoutes=new Hono<{Bindings:Bindings}>();

function snapshot(raw:string):DnaProfile|null{try{const parsed=JSON.parse(raw) as DnaProfile;if(!parsed||parsed.id!=="maju"||!normalizeDnaTraits(parsed.traits)||!normalizeDnaRules(parsed.rules)||!parsed.authorities||typeof parsed.authorities!=="object")return null;return parsed;}catch{return null;}}
function summary(profile:DnaProfile|null){if(!profile)return{authorityCount:0,groupCount:0,hasIdentityBoard:false};const counts=DNA_AUTHORITY_GROUPS.map((group)=>Array.isArray(profile.authorities[group])?profile.authorities[group].length:0);return{authorityCount:counts.reduce((a,b)=>a+b,0),groupCount:counts.filter(Boolean).length,hasIdentityBoard:!!profile.identityBoard};}

dnaHistoryRoutes.get("/dna/maju/history",async(c)=>{
  const rows=(await c.env.DB.prepare("SELECT id,snapshot_json,created_at FROM dna_profile_history WHERE profile_id='maju' ORDER BY created_at DESC LIMIT 30").all<HistoryRow>()).results??[];
  return c.json({history:rows.map((row)=>({id:row.id,createdAt:row.created_at,...summary(snapshot(row.snapshot_json))}))});
});

dnaHistoryRoutes.post("/dna/maju/history/:id/restore",async(c)=>{
  const row=await c.env.DB.prepare("SELECT id,snapshot_json,created_at FROM dna_profile_history WHERE id=?1 AND profile_id='maju'").bind(c.req.param("id")).first<HistoryRow>();
  if(!row)return c.json({error:"dna_history_not_found"},404);
  const target=snapshot(row.snapshot_json);if(!target)return c.json({error:"invalid_dna_history_snapshot"},409);
  const traits=normalizeDnaTraits(target.traits),rules=normalizeDnaRules(target.rules);if(!traits||!rules)return c.json({error:"invalid_dna_history_snapshot"},409);
  const authorityIds:Record<DnaAuthorityGroup,string[]>={face_close:[],expression_angle:[],full_body:[],back:[]};
  for(const group of DNA_AUTHORITY_GROUPS){for(const asset of target.authorities[group]??[]){if(typeof asset?.id!=="string")continue;const exists=await c.env.DB.prepare("SELECT id FROM library_assets WHERE id=?1 AND kind='identity'").bind(asset.id).first<AssetIdRow>();if(exists)authorityIds[group].push(asset.id);}}
  const boardId=target.identityBoard?.id??null;
  const validBoard=boardId?await c.env.DB.prepare("SELECT id FROM library_assets WHERE id=?1 AND kind='identity' AND identity_variant='identity_board'").bind(boardId).first<AssetIdRow>():null;
  const current=await c.env.DB.prepare("SELECT traits_json,rules_json,identity_board_asset_id,updated_at FROM dna_profiles WHERE id='maju'").first<{traits_json:string;rules_json:string;identity_board_asset_id:string|null;updated_at:string}>();
  if(!current)return c.json({error:"dna_profile_not_found"},404);
  const currentAuthorities=(await c.env.DB.prepare("SELECT group_key,asset_id,sort_order FROM dna_authority_assets WHERE profile_id='maju' ORDER BY group_key,sort_order").all<{group_key:DnaAuthorityGroup;asset_id:string;sort_order:number}>()).results??[];
  const currentSnapshot={id:"maju",name:"MAJU",traits:JSON.parse(current.traits_json),rules:JSON.parse(current.rules_json),authorities:Object.fromEntries(DNA_AUTHORITY_GROUPS.map((group)=>[group,currentAuthorities.filter((item)=>item.group_key===group).map((item)=>({id:item.asset_id}))])),identityBoard:current.identity_board_asset_id?{id:current.identity_board_asset_id}:null,updatedAt:current.updated_at};
  const now=new Date().toISOString();const historyId=crypto.randomUUID();const statements:D1PreparedStatement[]=[
    c.env.DB.prepare("INSERT INTO dna_profile_history(id,profile_id,snapshot_json,created_at) VALUES(?1,'maju',?2,?3)").bind(historyId,JSON.stringify(currentSnapshot),now),
    c.env.DB.prepare("UPDATE dna_profiles SET traits_json=?1,rules_json=?2,identity_board_asset_id=?3,updated_at=?4 WHERE id='maju'").bind(JSON.stringify(traits),JSON.stringify(rules),validBoard?.id??null,now),
    c.env.DB.prepare("DELETE FROM dna_authority_assets WHERE profile_id='maju'")
  ];
  for(const group of DNA_AUTHORITY_GROUPS)authorityIds[group].forEach((assetId,index)=>statements.push(c.env.DB.prepare("INSERT INTO dna_authority_assets(profile_id,group_key,asset_id,sort_order,created_at) VALUES('maju',?1,?2,?3,?4)").bind(group,assetId,index,now)));
  await c.env.DB.batch(statements);
  return c.json({ok:true,restoredFrom:row.id,updatedAt:now});
});
