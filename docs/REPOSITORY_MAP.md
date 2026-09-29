# MAJUSTUDIO — mapa do repositório

Este documento separa o que roda em produção, o que existe para build/CI, o que é histórico obrigatório e o que é somente teste.

## Runtime de produção

### Frontend (`src/client`)
- `main.tsx`: entrada React e navegação.
- `CanvasPage.tsx`: Canvas e orquestração visual.
- `CanvasContextInspector.tsx`: inspector contextual compacto.
- `CanvasUploadControl.tsx`: upload, vídeo compatível e extração de frame.
- `CanvasBatchUploadControl.tsx`: lotes de referências.
- `CanvasDnaPreview.tsx`: DNA/Identity Board no Canvas.
- `CanvasImageAnimationControl.tsx`: animação de imagem.
- `CanvasMotionTransferControl.tsx`: Motion Transfer.
- `ProviderCreditsCard.tsx`: saldo PoYo.
- `generation-client.ts`: chamadas de geração.
- páginas Home, Projetos, Biblioteca, DNA e mídia preparada.
- CSS importado pelas entradas/componentes acima.

### Backend (`src/server`)
- `entry.ts`: entrada do Worker.
- `index.ts`: rotas principais.
- rotas Canvas/mídia, preflight, execução, animação e Motion Transfer.
- providers PoYo de imagem, animação e Motion Transfer.
- autenticação, conta do provider e cleanup de R2.

### Contratos compartilhados (`src/shared`)
Tipos, validações e configurações usadas por frontend/backend: Canvas, DNA, geração, provenance, provider registry, imagem e vídeo.

### Assets públicos (`public`)
- `brand.css`, logo e ícone do MAJUSTUDIO.
- `ffmpeg/worker.js`, necessário para compatibilidade de vídeo no navegador.

## Build / deploy / qualidade
- `.github/workflows/ci.yml`: CI + deploy.
- `package.json` / `package-lock.json`: dependências e scripts.
- `vite.config.ts`, `tsconfig.json`, `wrangler.toml`: configuração.
- `scripts/audit.mjs`: isolamento/contratos de auditoria.
- `scripts/dead-files-audit.mjs`: impede source files órfãos.
- `tests/`: contratos e regressões; não são runtime, mas são proteção ativa do projeto.

## Histórico obrigatório
`migrations/` não é lixo. As migrations antigas continuam necessárias para reconstruir um banco novo e para manter a história do schema. Não renomear nem apagar migrations aplicadas apenas por parecerem antigas.

## Regra de limpeza
Um arquivo só pode ser removido quando:
1. não é alcançável pelos entrypoints de runtime;
2. não é asset público referenciado;
3. não é migration aplicada/histórica necessária;
4. não é teste de contrato/regressão ainda válido;
5. CI (`npm run audit`) permanece verde após a remoção.

## Baseline atual
A baseline oficial é `main`. Mudanças grandes devem seguir: branch curta → PR → CI verde → merge → deploy → tag de marco.
