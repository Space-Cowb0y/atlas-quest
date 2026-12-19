# Atlas Quest

Aplicativo desktop (Electron) em português para acompanhar quests de **Dofus 3** manualmente, como overlay independente. Dados oficiais da API pública do [DofusDB](https://dofusdb.fr). Não lê memória do jogo, não automatiza o cliente: você marca o que fez.

> Documentação completa para o usuário final: **[LEIA-ME.md](LEIA-ME.md)** (português).

## Destaques (v1.2)

- **Catálogo local com 1.998 quests**, objetivos, coordenadas, pré-requisitos, recompensas e ligações item↔quest↔monstro↔NPC.
- **Guias de Dofus** (24 sequências geradas a partir das conquistas) e **guias de alinhamento de Bonta e Brakmar**: linha principal + sequência completa + as três ordens de cada cidade, ordenadas pelas dependências reais do jogo (inclusive as embutidas nos critérios `QF`/`Qf`).
- **Ações rápidas na própria lista e nos guias**: concluir/reabrir ✓, acompanhar ▶, favoritar ★ e bloquear ⊘ sem abrir a ficha.
- **Listas de materiais** (guia, sequência e aba Materiais) calculadas só com o que está pendente: quests concluídas saem da conta, objetivos concluídos também, e bloqueadas são opcionais. Campo "Tenho" por item desconta do total a comprar.
- **Caça ao Tesouro**: resolva pistas a partir da sua posição e direção usando os dados do DofusDB (como em dofusdb.fr/pt/tools/treasure-hunt), com filtro por nome do índice, distância em mapas, cópia de `/travel`, transporte mais próximo e histórico da caça por personagem.
- **Almanax semanal**: ofertas dos 7 dias (365 dias embutidos para uso offline), bônus e Meridia de cada dia, marcação de entregue e lista consolidada de compras da semana com desconto do estoque.
- **Tracker de almas estilo Metamob**: 286 arquimonstruos, 57 bosses e as 337 almas da Colheita eterna (Dofus Ocre), com progresso por etapa, marcação de captura e contador de almas na mochila.
- Perfis múltiplos (8 personagens do time em um clique), backup/importação JSON, overlay sempre no topo e modo compacto.
- **QoL de overlay**: ícone na bandeja com menu completo (mostrar/ocultar, compacto, sempre no topo, opacidade, atalhos das ferramentas), modo clique através (Ctrl+Shift+T), fechar para a bandeja e restauração da última aba aberta.

## Desenvolvimento

```bash
npm ci                       # instala dependências (Electron 39)
node node_modules/electron/install.js   # baixa o binário do Electron
npm start                    # abre o app
npm test                     # testes do modelo de dados (node:test)
npm run test:e2e             # E2E real: empacota app.asar no runtime portátil e dirige via CDP
npm run pack:asar            # empacota app/ + data/ + main/preload em dist-app/app.asar
```

Atualização dos dados locais (API DofusDB):

```bash
python data/sync.py          # catálogo de quests -> data/catalog.json + catalog.js
python data/sync_extras.py   # Almanax (365 dias) e almas -> almanax/souls .json+.js
```

## Créditos

Dados obtidos de `https://api.dofusdb.fr/` mediante a API pública DofusDB (nomes, identificadores, categorias, objetivos, relações, pistas de caça ao tesouro e ofertas do Almanax). Dofus é propriedade da Ankama. Projeto de uso pessoal e não oficial.
