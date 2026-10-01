import fs from 'node:fs';

function patch(path, from, to) {
  const src = fs.readFileSync(path, 'utf8');
  if (!src.includes(from)) throw new Error(`anchor_missing:${path}`);
  fs.writeFileSync(path, src.replace(from, to));
}

patch('src/server/generation-preflight-routes.ts',
`async function readDna(db: D1Database): Promise<GenerationDnaSnapshot | null> {\n  const row = await db.prepare(\n    \`SELECT traits_json,rules_json,identity_board_asset_id FROM dna_profiles WHERE id='maju'\`,\n  ).first<DnaRow>();\n  if (!row) return null;\n\n  let traits: unknown = {};\n  let rules: string[] = [];\n  try { traits = JSON.parse(row.traits_json); } catch {}\n  try {\n    const parsed = JSON.parse(row.rules_json);\n    if (Array.isArray(parsed)) rules = parsed.filter((item): item is string => typeof item === "string");\n  } catch {}\n\n  return {\n    profileId: "maju",\n    traits,\n    rules,\n    identityBoardAssetId: row.identity_board_asset_id,\n    authorityAssetIds: {\n      faceClose: [],\n      expressionAngle: [],\n      fullBody: [],\n      back: [],\n    },\n  };\n}`,
`async function readDna(db: D1Database): Promise<GenerationDnaSnapshot | null> {\n  const row = await db.prepare(\n    \`SELECT traits_json,rules_json,identity_board_asset_id FROM dna_profiles WHERE id='maju'\`,\n  ).first<DnaRow>();\n  if (!row) return null;\n\n  let traits: unknown = {};\n  let rules: string[] = [];\n  try { traits = JSON.parse(row.traits_json); } catch {}\n  try {\n    const parsed = JSON.parse(row.rules_json);\n    if (Array.isArray(parsed)) rules = parsed.filter((item): item is string => typeof item === "string");\n  } catch {}\n\n  const authorityRows = await db.prepare(\n    \`SELECT group_key,asset_id FROM dna_authority_assets WHERE profile_id='maju' ORDER BY group_key,sort_order,created_at\`,\n  ).all<{ group_key: "face_close" | "expression_angle" | "full_body" | "back"; asset_id: string }>();\n  const authorityAssetIds = { faceClose: [] as string[], expressionAngle: [] as string[], fullBody: [] as string[], back: [] as string[] };\n  for (const item of authorityRows.results ?? []) {\n    if (item.group_key === "face_close") authorityAssetIds.faceClose.push(item.asset_id);\n    else if (item.group_key === "expression_angle") authorityAssetIds.expressionAngle.push(item.asset_id);\n    else if (item.group_key === "full_body") authorityAssetIds.fullBody.push(item.asset_id);\n    else if (item.group_key === "back") authorityAssetIds.back.push(item.asset_id);\n  }\n\n  return { profileId: "maju", traits, rules, identityBoardAssetId: row.identity_board_asset_id, authorityAssetIds };\n}`);

patch('src/server/generation-preflight-routes.ts',
`  const usesDna = hasConnectedDna(board, source.id);\n  const dna = usesDna ? await readDna(env.DB) : null;`,
`  const usesDna = source.identity === "maju" || hasConnectedDna(board, source.id);\n  const dna = usesDna ? await readDna(env.DB) : null;`);

patch('src/server/generation-preflight-routes.ts',
`  if (dna && !dna.identityBoardAssetId) {\n    issues.push({ code: "dna_identity_board_missing", message: "O DNA MAJU está conectado, mas a Identity Board canônica não está definida." });\n  }`,
`  if (dna && !dna.identityBoardAssetId && !Object.values(dna.authorityAssetIds).some((ids) => ids.length > 0)) {\n    issues.push({ code: "dna_identity_reference_missing", message: "O DNA MAJU está ativo, mas não possui nenhuma imagem canônica utilizável." });\n  }`);

patch('src/server/generation-preflight-routes.ts',
`  if (kind === "image" && dna?.identityBoardAssetId) {\n    const media = await validateAsset(env, dna.identityBoardAssetId, projectId, issues);\n    if (media?.media_kind === "image") {\n      references.unshift({\n        sourceNodeId: "maju",\n        sourceKind: "dna",\n        role: "identity",\n        assetId: dna.identityBoardAssetId,\n        text: null,\n        name: "Identity Board canônica",\n        mediaKind: media.media_kind,\n        mimeType: media.mime_type,\n        sizeBytes: media.size_bytes,\n        durationSeconds: null,\n      });\n    }\n  }`,
`  if (kind === "image" && dna) {\n    const canonicalIds = [\n      dna.identityBoardAssetId,\n      ...dna.authorityAssetIds.faceClose,\n      ...dna.authorityAssetIds.expressionAngle,\n      ...dna.authorityAssetIds.fullBody,\n      ...dna.authorityAssetIds.back,\n    ].filter((id): id is string => !!id);\n    for (const [index, assetId] of [...new Set(canonicalIds)].entries()) {\n      const media = await validateAsset(env, assetId, projectId, issues);\n      if (media?.media_kind !== "image") continue;\n      references.unshift({\n        sourceNodeId: "maju", sourceKind: "dna", role: "identity", assetId, text: null,\n        name: index === 0 && assetId === dna.identityBoardAssetId ? "Identity Board canônica" : "Referência canônica MAJU",\n        mediaKind: media.media_kind, mimeType: media.mime_type, sizeBytes: media.size_bytes, durationSeconds: null,\n      });\n    }\n  }`);

patch('src/server/generation-execution-routes.ts',
`  const identity = identityPlanFromPreflight(request.preflight);\n  const imageGenerationConfig`,
`  const identity = identityPlanFromPreflight(request.preflight);\n  if (request.preflight.controls.identity === "maju" && (identity.authority !== "canonical" || !request.preflight.dna)) {\n    throw new Error("maju_dna_required");\n  }\n  const canonicalReferenceIds = new Set([identity.identityBoardAssetId, ...identity.authorityAssetIds].filter((id): id is string => !!id));\n  if (request.preflight.controls.identity === "maju" && !request.preflight.references.some((ref) => !!ref.assetId && canonicalReferenceIds.has(ref.assetId))) {\n    throw new Error("maju_identity_reference_required");\n  }\n  const imageGenerationConfig`);

patch('src/client/CanvasPage.tsx',
`          const dnaConnected = hasRole(node.id, "identity");`,
`          const dnaConnected = node.identity === "maju" || hasRole(node.id, "identity");`);

patch('src/client/CanvasPage.tsx',
`<span className="canvasCompactChip">{config.aspectRatio}</span>{dnaConnected && <span className="canvasCompactChip">DNA ✓</span>}{batchCount > 0 && <span className="canvasCompactChip">Lote · {batchCount}</span>}</div><div className="canvasCompactPrompt">{node.text || "Descreva o que você quer criar"}</div>{compactGenerationStatus(node, running)}`,
`<span className="canvasCompactChip">{config.aspectRatio}</span>{dnaConnected && <span className="canvasCompactChip canvasDnaActive">DNA Maju ativo ✓</span>}{batchCount > 0 && <span className="canvasCompactChip">Lote · {batchCount}</span>}</div>{compactGenerationStatus(node, running)}`);

patch('src/client/CanvasPage.tsx',
`<span className="canvasCompactChip">{movementLabel(config.movement)}</span></div><div className="canvasCompactPrompt">{node.text || "Descreva como o vídeo deve se mover"}</div>{compactGenerationStatus(node, running)}`,
`<span className="canvasCompactChip">{movementLabel(config.movement)}</span>{node.identity === "maju" && <span className="canvasCompactChip canvasDnaActive">DNA Maju ativo ✓</span>}</div>{compactGenerationStatus(node, running)}`);

patch('src/client/CanvasPage.tsx',
`{dnaConnected && <span className="canvasCompactChip">DNA ✓</span>}`,
`{dnaConnected && <span className="canvasCompactChip canvasDnaActive">DNA Maju ativo ✓</span>}`);

fs.appendFileSync('src/client/canvas.css', '\n.canvasDnaActive{font-weight:700}\n');
