# MAJUSTUDIO

Studio criativo com Canvas, DNA MAJU, geração de imagem, animação, Motion Transfer, Biblioteca e integração com providers.

## Estado atual

Baseline oficial: `main`.

Fluxo de entrega: branch curta → PR → `npm run audit` → merge → deploy → tag de marco.

## Estrutura

- `src/client`: interface e Canvas.
- `src/server`: Worker, rotas, providers e persistência.
- `src/shared`: contratos e configurações compartilhadas.
- `public`: assets públicos e worker FFmpeg.
- `migrations`: histórico obrigatório do schema D1.
- `tests`: contratos e regressões.
- `scripts`: auditorias do repositório.

Mapa detalhado: [`docs/REPOSITORY_MAP.md`](docs/REPOSITORY_MAP.md).

## Regra de limpeza

Arquivo só é removido quando estiver comprovadamente fora do runtime/build, não for migration histórica necessária, não for teste de contrato ainda válido e o CI continuar verde após a remoção.
