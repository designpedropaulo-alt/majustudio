# MAJUSTUDIO — mapa do repositório

Este documento separa o que roda em produção, o que existe para build/CI, o que é histórico obrigatório e o que é somente teste.

## Runtime de produção

### Frontend (`src/client`)
- `HomeWorkspace.tsx`: workspace da Home.
- `LibraryPage.tsx`: Biblioteca.
- `DNAPage.tsx`: DNA Maju.
- `generation-client.ts` e utilitários frontend ainda alcançáveis: contratos de execução/diagnóstico compartilhados com os fluxos ativos.
- CSS importado pelos entrypoints/componentes atuais.


### Backend (`src/server`)
- `entry.ts`: entrada do Worker.
- `index.ts`: rotas principais.
- rotas de projetos/Canvas, mídia, preflight, execução, histórico, animação e Motion Transfer.
- providers PoYo de imagem, animação e Motion Transfer, selecionados pelo registry/configuração do servidor.
- autenticação, conta do provider e cleanup de R2.

### Contratos compartilhados (`src/shared`)
Tipos, validações e configurações usadas por frontend/backend: Canvas, DNA, geração, provenance, provider registry, imagem e vídeo.

### Assets públicos (`public`)
- assets de marca e demais arquivos públicos alcançáveis pelo runtime.

## Build / deploy / qualidade
- `.github/workflows/ci.yml`: CI + deploy de `main`.
- `package.json` / `package-lock.json`: dependências e scripts.
- `vite.config.ts`, `tsconfig.json`, `wrangler.toml`: configuração.
- `scripts/audit.mjs`: isolamento/contratos de auditoria.
- `scripts/dead-files-audit.mjs`: impede source files órfãos.
- `scripts/production-smoke.mjs`: valida o runtime de produção e os providers/modelos esperados após deploy.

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

### Baseline canônica de recursos — 2026-10-05
