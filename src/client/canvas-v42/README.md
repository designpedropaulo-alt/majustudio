# Canvas v42 — implementação isolada

Esta pasta é a reconstrução do Canvas aprovado no croqui v42.

Regras desta branch:

- não importar nem renderizar `src/client/CanvasPage.tsx` dentro do Canvas v42;
- não aplicar CSS novo por cima do Canvas legado;
- não alterar `main`/produção até a validação visual do Canvas v42 isolado;
- o croqui aprovado é a autoridade visual e de interação;
- backend, D1, R2, DNA, providers e geração serão ligados depois por adaptadores explícitos;
- nenhuma migração visual pode depender de classes CSS do Canvas antigo.

Implementado no primeiro pacote isolado:

- shell preto do v42;
- composer inferior;
- paleta do botão `+`;
- nodes de imagem, vídeo, upload, DNA, texto/prompt e múltiplas referências;
- drag livre;
- seleção múltipla com Shift;
- botão Organizar;
- edges Bézier e criação de conexão;
- prompt digitado dentro do próprio node;
- múltiplas referências no mesmo node/grupo adaptável.

Ainda propositalmente fora deste pacote:

- persistência D1;
- R2/library;
- geração real;
- carregamento das imagens reais de referência;
- Motion/Image→Video;
- substituição do Canvas oficial.
