# Canvas v42 — runtime oficial

Esta pasta contém o Canvas aprovado no croqui v42 e sua integração com o MAJUSTUDIO.

## Autoridade visual

- o croqui v42 aprovado é a autoridade visual e de interação;
- a integração não deve redesenhar o croqui por cima com CSS legado;
- o Canvas legado (`src/client/CanvasPage.tsx` e controles/CSS associados) não faz mais parte do runtime;
- não existe fallback `legacyCanvas` no Studio oficial.

## Integração atual

O Canvas v42 é aberto pelo `src/client/main.tsx` quando um projeto é criado ou selecionado. A Home continua sendo a entrada normal do Studio.

O `croqui/connected-runtime.ts`, apoiado pelo `runtime-bridge.ts` e pelos adaptadores v42, conecta a UI aprovada aos contratos reais do projeto. Hoje ele cobre:

- carregamento do projeto e hidratação do snapshot;
- persistência/autosave do Canvas;
- recursos da Biblioteca e DNA Maju canônico;
- upload de imagem e vídeo, inclusive múltiplas referências;
- geração real de imagem dentro do node;
- múltiplas variações no mesmo node;
- resultados gerados e ações de favorito/download/reuso/referência;
- preparação da ação de animação;
- retorno do Canvas para a área de Projetos quando incorporado ao Studio.

Algumas ações que aparecem no croqui podem continuar marcadas como “ainda não conectadas”; isso deve ser resolvido no runtime/adaptadores, preservando o visual aprovado.

## Fronteiras

- backend, D1, R2, DNA, providers e geração permanecem fora do croqui visual e são acessados por adaptadores explícitos;
- nenhuma funcionalidade nova deve reintroduzir dependência do Canvas legado;
- provider/modelo não deve ser hardcoded na camada visual quando o contrato compartilhado ou o servidor já é a autoridade;
- alterações no Canvas precisam preservar os testes de cutover, persistência, roundtrip, integração, upload e geração real do v42.
