# MAJUSTUDIO — auditoria de repositório — 2026-10-02

## Baseline

- Branch oficial: `main`
- Commit auditado: `bd1e23fd299df3c2e81d75f2bb1c823edfe155de`
- Último CI da baseline: run #669 — verde
- O croqui aprovado do novo Canvas é especificação visual/interativa e não deve ser reinterpretado durante o porte.

## Achados

### 1. Fonte runtime

O projeto já possui `scripts/dead-files-audit.mjs`, que calcula alcançabilidade a partir dos entrypoints:

- `src/client/main.tsx`
- `src/client/canvas-image-viewer.ts`
- `src/server/entry.ts`

Na baseline atual, o CI passa com esse auditor. Portanto, não há arquivo fonte/CSS/public órfão conhecido que possa ser removido apenas por nome.

### 2. Canvas excessivamente espalhado

A implementação do Canvas está distribuída diretamente na raiz de `src/client`, misturada com páginas e componentes do restante do Studio.

`CanvasPage.tsx` concentra grande parte da orquestração visual e tem aproximadamente 72 KB.

Existem componentes/helpers específicos do Canvas, entre eles:

- `CanvasPage.tsx`
- `CanvasBatchUploadControl.tsx`
- `CanvasContextInspector.tsx`
- `CanvasDnaPreview.tsx`
- `CanvasGenerationHistory.tsx`
- `CanvasImageAnimationControl.tsx`
- `CanvasInlineResult.tsx`
- `CanvasMediaContextBar.tsx`
- `CanvasMotionTransferControl.tsx`
- `CanvasPromptMentions.tsx`
- `CanvasUploadControl.tsx`
- `canvas-edge-routing.ts`
- `canvas-editing.ts`
- `canvas-groups.ts`
- `canvas-organize.ts`
- `canvas-result-projection.ts`
- CSS específico de Canvas

### 3. Camadas históricas de CSS

`CanvasPage.tsx` importa o shell atual (`canvas.css`, `canvas-contextual.css`, `canvas-recovery.css`, `canvas-groups.css`).

`canvas-recovery.css` ainda carrega camadas históricas por `@import`, incluindo:

- `canvas-v2.css`
- `canvas-nodes-v3.css`
- `canvas-node-card-polish.css`
- `canvas-zoom.css`

Há testes de regressão que exigem explicitamente essa cadeia. Portanto, essas folhas não devem ser apagadas antes de o novo Canvas substituir a apresentação antiga.

### 4. Backend e providers

O backend atual está ativo e separado em rotas de Canvas, geração, preflight, execução, animação, Motion Transfer, biblioteca e provider account.

PoYo não é arquivo morto: a implementação atual usa providers PoYo na geração real. Não remover durante a higiene.

### 5. Migrations

Há migrations históricas com numerações duplicadas (`0015`, `0016`) e migrations de stacks posteriormente abandonadas/resetadas.

Elas permanecem história obrigatória do D1 e não devem ser renomeadas nem apagadas.

### 6. Git

Existem 7 tags históricas de marco:

- `majustudio-foundation-v1`
- `majustudio-home-v1`
- `majustudio-projects-v1`
- `majustudio-library-v1`
- `majustudio-dna-v1`
- `majustudio-canvas-v1`
- `majustudio-contextual-canvas-v1`

Depois desses marcos, o projeto avançou por muitos PRs sem novas tags.

Também existem mais de 100 branches antigas de feature/fix/diagnóstico. A limpeza dessas branches é recomendada após confirmar que todos os PRs relevantes já foram mergeados/fechados.

## Estratégia aprovada para a limpeza

1. Não alterar backend, D1, R2, providers ou DNA durante a organização inicial.
2. Criar uma pasta dedicada de Canvas no frontend.
3. Mover código de Canvas em pacotes pequenos, atualizando imports e testes sem alterar comportamento.
4. Manter temporariamente a cadeia CSS legada até o novo Canvas estar funcional.
5. Portar o croqui aprovado 1:1 para a nova pasta de Canvas.
6. Reconectar geração, persistência, Biblioteca, DNA e edges usando os contratos existentes.
7. Só depois remover componentes/CSS legados que deixarem de ser alcançáveis.
8. Rodar `npm run audit` a cada pacote.
9. Após a substituição ficar verde e validada visualmente, criar um novo marco/tag de baseline limpa.

## Estrutura alvo

```text
src/client/
  canvas/
    CanvasPage.tsx
    components/
    nodes/
    interactions/
    generation/
    styles/
  pages/
  components/
  main.tsx
```

A estrutura alvo pode ser aplicada em etapas para minimizar risco de regressão.
