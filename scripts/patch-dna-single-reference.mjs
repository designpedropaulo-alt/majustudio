import fs from 'node:fs';

function patch(path, from, to) {
  const src = fs.readFileSync(path, 'utf8');
  if (!src.includes(from)) throw new Error(`anchor_missing:${path}`);
  fs.writeFileSync(path, src.replace(from, to));
}

patch('src/server/generation-preflight-routes.ts',
`  const authorityRows = await db.prepare(\n    \`SELECT group_key,asset_id FROM dna_authority_assets WHERE profile_id='maju' ORDER BY group_key,sort_order,created_at\`,\n  ).all<{ group_key: "face_close" | "expression_angle" | "full_body" | "back"; asset_id: string }>();\n  const authorityAssetIds = { faceClose: [] as string[], expressionAngle: [] as string[], fullBody: [] as string[], back: [] as string[] };\n  for (const item of authorityRows.results ?? []) {\n    if (item.group_key === "face_close") authorityAssetIds.faceClose.push(item.asset_id);\n    else if (item.group_key === "expression_angle") authorityAssetIds.expressionAngle.push(item.asset_id);\n    else if (item.group_key === "full_body") authorityAssetIds.fullBody.push(item.asset_id);\n    else if (item.group_key === "back") authorityAssetIds.back.push(item.asset_id);\n  }\n\n  return { profileId: "maju", traits, rules, identityBoardAssetId: row.identity_board_asset_id, authorityAssetIds };`,
`  return {\n    profileId: "maju",\n    traits,\n    rules,\n    identityBoardAssetId: row.identity_board_asset_id,\n    authorityAssetIds: { faceClose: [], expressionAngle: [], fullBody: [], back: [] },\n  };`);

patch('src/server/generation-preflight-routes.ts',
`  if (dna && !dna.identityBoardAssetId && !Object.values(dna.authorityAssetIds).some((ids) => ids.length > 0)) {\n    issues.push({ code: "dna_identity_reference_missing", message: "O DNA MAJU está ativo, mas não possui nenhuma imagem canônica utilizável." });\n  }`,
`  if (dna && !dna.identityBoardAssetId) {\n    issues.push({ code: "dna_identity_board_missing", message: "O DNA MAJU está ativo, mas a imagem canônica única não está definida." });\n  }`);

patch('src/server/generation-preflight-routes.ts',
`  if (kind === "image" && dna) {\n    const canonicalIds = [\n      dna.identityBoardAssetId,\n      ...dna.authorityAssetIds.faceClose,\n      ...dna.authorityAssetIds.expressionAngle,\n      ...dna.authorityAssetIds.fullBody,\n      ...dna.authorityAssetIds.back,\n    ].filter((id): id is string => !!id);\n    for (const [index, assetId] of [...new Set(canonicalIds)].entries()) {\n      const media = await validateAsset(env, assetId, projectId, issues);\n      if (media?.media_kind !== "image") continue;\n      references.unshift({\n        sourceNodeId: "maju", sourceKind: "dna", role: "identity", assetId, text: null,\n        name: index === 0 && assetId === dna.identityBoardAssetId ? "Identity Board canônica" : "Referência canônica MAJU",\n        mediaKind: media.media_kind, mimeType: media.mime_type, sizeBytes: media.size_bytes, durationSeconds: null,\n      });\n    }\n  }`,
`  if (kind === "image" && dna?.identityBoardAssetId) {\n    const media = await validateAsset(env, dna.identityBoardAssetId, projectId, issues);\n    if (media?.media_kind === "image") {\n      references.unshift({\n        sourceNodeId: "maju",\n        sourceKind: "dna",\n        role: "identity",\n        assetId: dna.identityBoardAssetId,\n        text: null,\n        name: "Identity Board canônica",\n        mediaKind: media.media_kind,\n        mimeType: media.mime_type,\n        sizeBytes: media.size_bytes,\n        durationSeconds: null,\n      });\n    }\n  }`);

patch('src/server/generation-execution-routes.ts',
`  const canonicalReferenceIds = new Set([identity.identityBoardAssetId, ...identity.authorityAssetIds].filter((id): id is string => !!id));\n  if (request.preflight.controls.identity === "maju" && !request.preflight.references.some((ref) => !!ref.assetId && canonicalReferenceIds.has(ref.assetId))) {\n    throw new Error("maju_identity_reference_required");\n  }`,
`  if (request.preflight.controls.identity === "maju" && !identity.identityBoardAssetId) {\n    throw new Error("maju_identity_board_required");\n  }\n  if (request.preflight.controls.identity === "maju" && !request.preflight.references.some((ref) => ref.assetId === identity.identityBoardAssetId && ref.role === "identity")) {\n    throw new Error("maju_identity_reference_required");\n  }`);

patch('src/client/CanvasPage.tsx',
`function compactGenerationStatus(node: CanvasNode, running: boolean) {`,
`function generationFailureStage(error: unknown) {\n  const message = error instanceof Error ? error.message : "Erro na geração";\n  const code = typeof error === "object" && error !== null && "code" in error && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "";\n  return code && code !== message ? \`${'${message}'} · ${'${code}'}\` : message;\n}\nfunction compactGenerationStatus(node: CanvasNode, running: boolean) {`);

patch('src/client/CanvasPage.tsx',
`      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: "Erro na geração" });\n      setSaveLabel("Erro na geração");\n      notify(error instanceof Error ? error.message : "Falha ao gerar imagem");`,
`      const failureStage = generationFailureStage(error);\n      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: failureStage });\n      setSaveLabel("Erro na geração");\n      notify(failureStage);`);

patch('src/client/CanvasPage.tsx',
`      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: "Erro na geração" });\n      setSaveLabel("Erro na animação"); notify(error instanceof Error ? error.message : "Falha ao animar imagem");`,
`      const failureStage = generationFailureStage(error);\n      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: failureStage });\n      setSaveLabel("Erro na animação"); notify(failureStage);`);

patch('src/client/CanvasPage.tsx',
`      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: "Erro na geração" });\n      setSaveLabel("Erro no vídeo"); notify(error instanceof Error ? error.message : "Falha no Motion Transfer");`,
`      const failureStage = generationFailureStage(error);\n      updateNode(nodeId, { runStatus: "failed", progress: undefined, stage: failureStage });\n      setSaveLabel("Erro no vídeo"); notify(failureStage);`);
