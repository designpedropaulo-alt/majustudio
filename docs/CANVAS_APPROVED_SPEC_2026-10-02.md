# MAJUSTUDIO — Canvas aprovado — especificação canônica — 2026-10-02

Esta especificação congela o croqui aprovado pelo usuário antes do porte para o Canvas real. O porte deve reproduzir este comportamento sem redesign ou reinterpretação não solicitada.

## Princípio do produto

O Canvas combina a sensação visual do Google Flow com um espaço livre/infinito baseado em nodes. O usuário pode criar, mover, conectar e reaproveitar recursos sem ficar preso a um fluxo linear.

## Shell

- Topbar MAJUSTUDIO existente permanece: marca, projeto, estado de salvamento, tema, créditos e voltar.
- Área principal preta e livre.
- Composer principal centralizado na parte inferior.
- Sem sidebar fixa do Flow.
- Sem busca global/top chrome do Flow.
- Sem dica flutuante permanente no topo do Canvas.

## Viewport / navegação

- Canvas livre/infinito.
- Trackpad do Mac com dois dedos deve deslocar/panar horizontal e verticalmente.
- Deslizar no trackpad não deve virar zoom involuntário.
- Pinch pode controlar zoom.
- Nodes pertencem ao mundo do Canvas, não à viewport.
- Snap é apenas assistência temporária; nunca trava o node.
- Auto-layout só acontece quando o usuário pedir.

## Composer principal

- Modos principais: `Imagem` e `Vídeo`.
- O modo altera configurações e placeholder.
- Painel de configuração abre a partir do resumo à direita.

### Imagem

- Modelo de imagem.
- Proporção.
- Resolução.
- Quantidade/variações.
- Créditos estimados.

### Vídeo

- Modelo de vídeo.
- Proporção.
- Resolução.
- Duração.
- Quantidade/variações.
- Créditos estimados.
- Não usar a divisão Flow `Frames / Elementos`.

## Botão `+` / biblioteca

O `+` abre uma paleta/biblioteca central. Ela deve permitir clique e drag.

Categorias previstas:

- Upload
- Imagem
- Vídeo
- DNA Maju
- Texto / Prompt
- Múltiplas referências
- Imagens e vídeos existentes da Biblioteca/Resultados

Comportamento:

- Clique abre/filtra normalmente.
- Arrastar categoria para Canvas:
  - Imagem -> node vazio de imagem.
  - Vídeo -> node vazio de vídeo.
  - Upload -> node vazio de upload.
  - DNA Maju -> node DNA pronto/fixo.
  - Texto / Prompt -> node de prompt.
  - Múltiplas referências -> node de grupo de referências.
- Arrastar recurso pronto da lista -> node preenchido com aquela mídia.
- Durante o drag da paleta, a paleta e o overlay somem totalmente; não ficam semitransparentes sobre o Canvas.

## Drag de nodes

- Todos os nodes são livres e arrastáveis.
- Pointer down + movimento inicia drag.
- Pointer up encerra imediatamente o drag no ponto de soltura.
- Nunca exigir um segundo clique para parar.
- Toolbar/menu do node desaparecem totalmente durante drag.
- Seleção múltipla:
  - Shift + clique.
  - Marquee/área de seleção.
  - Mover vários nodes juntos.

## Conexões

- Conector circular com `+` fica oculto por padrão.
- Surge no hover do node.
- Flutua ao lado do node; sem pequeno traço/tether ligando ao card.
- Assim que surge já pode ser arrastado; não exige clique de ativação.
- Linha de conexão é curva, suave, sólida, sem tracejado.
- Linha acompanha nodes em tempo real.
- Alvo magnético: ao se aproximar de outro node, o conector de destino aparece/destaca e permite encaixe suave.
- Regras semânticas reais devem respeitar os contratos existentes de Canvas; o protótipo permitia qualquer conexão apenas para teste visual.

## Geração pelo composer principal

- Após gerar, resultados aparecem no topo esquerdo, alinhados em sequência.
- Novas gerações não apagam gerações antigas; acumulam.
- Se faltar espaço, a organização inicial pode quebrar linha, mas depois os nodes são livres.
- Ciclo visual de geração:
  1. reservar slots;
  2. entrada suave/stagger;
  3. shimmer/loading;
  4. porcentagem no canto superior direito;
  5. resolver/crossfade para mídia;
  6. node permanece livre.
- Porcentagem sobe durante processamento e chega a 100% antes de sumir.

## Nodes de mídia pronta / resultados

- Visual limpo de mídia vertical.
- Sem nome/prompt/card auxiliar visível por padrão.
- Mesmo padrão visual para resultados gerados e mídia pronta arrastada da Biblioteca.
- Hover mostra toolbar compacta no topo da mídia.
- Toolbar inclui ações rápidas e botão `•••`.
- `•••` abre menu lateral maior, fora da mídia, com ações como favoritar, reutilizar comando, animar, incluir no comando, download, copiar, renomear, compartilhar e lixeira.
- Ícones/textos devem ser legíveis, não minúsculos.
- Toolbar e menu desaparecem totalmente durante drag.

## Node vazio de Imagem / Vídeo

- Mesmo formato base de mídia dos resultados, em estado vazio.
- Sem botão interno `Configurar`.
- Clique curto abre composer específico daquele node na parte inferior.
- Arrasto não abre composer.
- Cada node guarda sua própria configuração.

### Composer específico

Imagem:
- prompt;
- modelo;
- proporção;
- resolução;
- quantidade.

Vídeo:
- prompt;
- modelo;
- proporção;
- resolução;
- duração;
- quantidade.

## Geração dentro de node

- Resultado preenche o MESMO node que iniciou a geração.
- Não criar outro node visual apenas para mostrar o resultado.
- O contrato persistido existente `generator -> result` pode permanecer internamente; a apresentação deve ficar no mesmo node.
- Quando `x1`: mostra a única mídia.
- Quando `x2/x3/x4`: mostra uma variação principal no node e um controle `xN` para as demais.

## Variações

- Painel abre ao lado do node, nunca cobrindo a mídia.
- Painel é maior/adaptável.
- Mostrar todas as variações de modo confortável, evitando scroll desnecessário para pequenos lotes.
- Thumbnails grandes em grade, semelhantes ao painel de variações aprovado.
- Clicar numa variação troca a mídia principal do node.

## Node Texto / Prompt

- Texto editável diretamente dentro do próprio node.
- Não abrir `window.prompt`, modal ou composer separado para digitar o texto.
- Sem texto/footer explicativo extra abaixo da área principal.
- Node continua livre, arrastável e conectável.

## Node Múltiplas referências

Estado vazio:
- mesma linguagem visual do node Upload;
- ícone central + texto simples para adicionar imagens.

Estado preenchido:
- continua sendo UM único node/grupo;
- mostra todas as imagens dentro dele;
- quantidade não é limitada por um seletor fixo; usuário pode adicionar quantas imagens quiser;
- node cresce/adapta conforme quantidade;
- imagens nunca podem se sobrepor;
- comportamento de grade:
  - 1–2 referências: uma linha/grade compacta;
  - 3–4: 2×2;
  - 5–6: 3×2;
  - 7–9: 3×3;
  - acima disso: aumentar colunas/linhas e o próprio node conforme necessário;
- evitar scroll interno desnecessário: preferir crescimento natural do node;
- botão/card para adicionar novas referências permanece disponível;
- remover referência pode aparecer no hover;
- duplo clique pode abrir visualização temporária maior do grupo.

## DNA Maju

- Nome: `DNA Maju` na paleta.
- Node de DNA vem pronto/fixo e segue a linguagem visual limpa dos demais nodes.
- Não alterar regras canônicas de identidade durante o porte.

## Organizar / snap

- Snap suave opcional durante movimento.
- Botão `Organizar` pode reorganizar visualmente os nodes apenas quando clicado.
- Depois de organizado, todos continuam livres.
- Nenhum auto-layout permanente.

## Persistência e contratos existentes

O porte visual NÃO autoriza quebrar ou substituir:

- CanvasBoard v2;
- persistência atual;
- geração real;
- jobs;
- créditos;
- R2;
- D1;
- Biblioteca;
- DNA Maju;
- providers;
- contratos de edge;
- histórico interno já existente.

A apresentação nova deve usar os contratos reais existentes e só alterar storage/schema quando uma necessidade concreta for identificada e auditada.

## Regra de implementação

- Portar em pacotes pequenos.
- CI verde antes de merge.
- Visual só é considerado aprovado após validação do usuário.
- Não redesenhar o croqui aprovado por iniciativa própria.
