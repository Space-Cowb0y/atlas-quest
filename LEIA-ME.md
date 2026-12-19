# Atlas Quest — companheiro de Dofus 3 (v1.2)

Aplicativo desktop independente para acompanhar quests manualmente, inspirado na categoria de ferramentas de guias e overlays. Visual e código originais. Não é Duffus, DofusDB ou Ankama e não utiliza os guias editoriais desses serviços.

## Novidades da v1.2
- **Ações rápidas na lista e nos guias**: ao lado de cada quest, botões para concluir/reabrir ✓, acompanhar ▶, favoritar ★ e bloquear ⊘, sem abrir a ficha.
- **Materiais mais inteligentes**: a lista de itens de cada guia/sequência agora considera apenas o que está pendente — quests concluídas saem da conta, objetivos já concluídos também, e há opção de incluir ou não as bloqueadas. O que você já tem ("Tenho") desconta do total a comprar.
- **Alinhamentos Bonta e Brakmar**: novos roteiros na aba Guias com a linha principal, a sequência completa e as três ordens de cada cidade (Menalt, Jiva, Silvosse em Bonta; Djaul, Hecate, Brumário em Brakmar), na ordem real das dependências do jogo.
- **Almanax** (nova aba): planeje as ofertas da semana inteira. Veja dia a dia o item e a quantidade (ex.: 19/12 — 2× Floco de neve), o Meridia e o bônus do dia, marque o que já entregou e copie a lista de compras da semana com o estoque descontado. Funciona offline com as 365 datas embutidas e pode ser atualizado online pelo DofusDB.
- **Almas** (nova aba): tracker de captura no estilo Metamob. Marque quando capturar a alma de um boss ou arquimonstro, conte quantas almas você tem na mochila e acompanhe o progresso das 337 almas da Colheita eterna (Dofus Ocre) por etapa.
- **Caça ao Tesouro** (nova aba): informe sua posição, escolha a direção e selecione o índice lido no jogo para receber as coordenadas exatas, a distância em mapas, o transporte mais próximo e o comando /travel — usando os mesmos dados da ferramenta do DofusDB, sem sair do overlay.
- Pré-requisitos embutidos nas condições do jogo (critérios de conclusão) agora contam para bloquear e ordenar quests.
- **Ícone na bandeja do sistema** com menu: mostrar/ocultar, modo compacto, sempre no topo, opacidade, atalhos para Almanax, Almas e Caça ao Tesouro, e Sair. O app também ganhou ícone próprio na barra de tarefas.
- **Clique através** (Ctrl Shift T ou ⚙ > Overlay): o overlay passa a ignorar o mouse, ideal para clicar no jogo por trás; um aviso flutuante lembra o atalho para desativar.
- **Fechar para a bandeja**: por padrão o × esconde a janela em vez de sair (desative em ⚙ > Overlay; para sair use o menu da bandeja). A última aba aberta é restaurada ao iniciar.

## Windows
**Versão portátil**: execute o arquivo Atlas Quest 1.0.0.exe, se estiver disponível como executável único, ou extraia integralmente o ZIP Windows x64 e abra `Atlas Quest.exe`. Não execute o .exe de dentro do ZIP; as DLLs e a pasta resources precisam estar ao lado dele.
- Recomendado: Windows 10/11 de 64 bits, Dofus em modo janela ou janela sem borda.
- A janela é redimensionável e pode ser arrastada pela barra superior; o botão diamante fixa/desfixa, o quadrado alterna o diário completo e o overlay compacto.
- Ctrl+Shift+O: mostrar/ocultar.
- Ctrl+Shift+M: alternar modo compacto.
- Ctrl+Shift+P: alternar sempre no topo.
- Ctrl+Shift+T: alternar clique através (overlay ignora o mouse).
- Ctrl+K: focar pesquisa.
- Clique nas coordenadas para copiar **/travel x,y**. Cole manualmente no Dofus. Coordenadas correspondem aos dados do jogo; mapas interiores/dimensões podem exigir deslocamento manual.
- O executável não tem assinatura digital de editor. Windows pode mostrar aviso de editor desconhecido. Não desative suas proteções; avalie o arquivo/origem antes de executá-lo. O código-fonte está disponível para auditoria e build próprio.

## O que está disponível
- Catálogo local com 1.998 quests e 44 categorias consultadas da API DofusDB em 18/12/2026.
- Objetivos e coordenadas quando disponíveis, mapa de início, NPC, pré-requisitos, recompensas por etapa, dependências e sucessoras.
- A ficha da quest segue a ordem: pré-requisitos, itens a preparar, onde começar e passo a passo.
- 24 árvores de Dofus geradas a partir das conquistas que entregam cada ovo e das dependências declaradas pelo jogo. A árvore do Dofus Esmeralda, por exemplo, contém as 8 quests do feito Verde-esmeralda e todos os pré-requisitos anteriores.
- Cada árvore mostra as quests principais e os pré-requisitos, progresso separado por personagem e uma lista consolidada de todos os itens da sequência. Quantidades repetidas são somadas; quantidades ausentes continuam marcadas como desconhecidas.
- Guias adicionais por categoria e região. A ordenação não garante otimização geográfica. Regras complexas de critérios são mostradas como dados brutos, não interpretadas automaticamente.
- Pesquisa unificada, filtros de nível, status e categoria; busca online de itens/monstros/NPCs/donjons nas respectivas abas.
- Ligações navegáveis item↔quest, monstro↔quest, NPC↔quest, entrada do donjon, fontes de drop, receitas e ingredientes. Não há cálculo de chance de drop quando a fonte não oferece taxa confiável.
- Múltiplos perfis e criação rápida dos oito personagens do time (Panda, Feca, Elio, Eni, Zobal, Sadida, Forjalanca e Cra); cada um com objetivos, favoritas, anotações e estoque independentes.
- Lista de materiais de quests em andamento/favoritas e de cada sequência de Dofus, com quantidades conhecidas e indicação de valores desconhecidos. Itens obtidos durante a própria quest também podem aparecer; revise a origem antes de comprar e não confunda a lista com uma rota de compras otimizada.
- Backup JSON do progresso, importação, opacidade configurável, modo compacto com próximo objetivo e navegação entre quests do roteiro.
- O catálogo local inclui entidades ligadas às quests e nomes de itens de drops/receitas; resultados adicionais podem ser consultados pela rede. Imagens de itens/monstros, quando disponíveis, são carregadas da API e não são empacotadas.

## Usar o código-fonte
1. Instale Node.js 22+ (LTS) de https://nodejs.org/ e Python 3.10+ apenas se precisar atualizar dados.
2. Extraia o projeto e execute `INICIAR-ATLAS.bat`, ou no terminal: `npm ci`, `node node_modules/electron/install.js`, `npm start`.
3. Para validar o modelo: `npm test`. Os testes de interface em `tests/ui_smoke.py` usam Playwright Python e o Electron local no Linux headless.
4. Para gerar seu próprio executável: `GERAR-PORTATIL.bat` ou `npm run build:win` no Windows. A pasta dist será criada.

O progresso fica no perfil local do aplicativo Electron (%APPDATA%/Atlas Quest ou pasta correspondente). Faça backups pelo menu ⚙ antes de reinstalar ou migrar.

## Atualizar o catálogo
Na pasta do código-fonte, execute `ATUALIZAR-DADOS.bat`. O script Python usa a API pública com paginação, concorrência moderada e tentativas de reconexão. Pode levar alguns minutos. Ele atualiza data/catalog.json e data/catalog.js. No app portátil, abra ⚙ > Importar catálogo atualizado e selecione data/catalog.json. Isso preserva os IDs e o progresso existente. O arquivo é guardado na pasta de dados do aplicativo. Regras e entidades podem mudar conforme o patch e a API.

## Limitações e uso responsável
- O acompanhamento exige marcar objetivos manualmente; não lê memória, arquivos de execução, pacotes de rede ou credenciais do jogo, não envia teclas nem automatiza o cliente.
- Always-on-top usa uma janela normal do sistema. Tela cheia exclusiva pode esconder a janela; prefira modo janela/sem borda.
- A API retorna objetivos estruturados, nem sempre as instruções específicas de diálogo, soluções de puzzles, imagens de mapas, estratégias de lutas e rotas elaboradas presentes nos guias autorais. O Atlas não substitui completamente tais guias. Campos faltantes aparecem como desconhecidos ou referências por ID.
- Nível e dependências declaradas são aproximações da disponibilidade; critérios adicionais podem bloquear quests. A base pode conter quests inativas, sazonais ou não acessíveis a todos os personagens.
- Não existe sincronização com a conta Ankama; o progresso está no aplicativo. Não há garantia de compatibilidade com todos os patches do jogo.
- O build Windows foi empacotado, mas a execução e o comportamento de sobreposição sobre o cliente Dofus precisam ser confirmados em Windows real. Os fluxos foram validados em Electron Linux headless.

## Créditos
Dados obtidos de https://api.dofusdb.fr/ e apresentados mediante a API pública DofusDB (nomes, identificadores, categorias, objetivos e relações). Dofus é propriedade da Ankama. Este é um projeto de uso pessoal e não oficial.
