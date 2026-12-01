# Evento Bug — Natal, Halloween e Páscoa

## Operação

O evento reúne os três temas durante **48 horas globais**. O prazo vem da agenda compartilhada em `public.fm_evento_bug`, consultada pelo jogo a cada 15 segundos. Início e fim já conhecidos são aplicados pelo relógio comum sem depender da próxima consulta. Entrar no jogo não reinicia a contagem.

No painel de administrador (**F2 → Evento Bug**):

1. Use **Ver bônus, chefes e implante** para conferir a tela pública.
2. Escolha **Iniciar Evento Bug agora** ou **Agendar início**.
3. Para agendar, informe `DD/MM/AAAA HH:mm`, no horário de Brasília.
4. O encerramento é calculado automaticamente, exatamente 48 horas depois. **Encerrar evento** permite antecipar o fim.

A migração cria uma agenda inativa, sem data. Ela não inicia o evento. Antes da primeira edição, o Natal existente continua após o carregamento bem-sucedido da agenda. Depois da primeira abertura do Bug, o Natal segue a mesma janela dos demais temas e não é reativado entre futuras edições. Sem uma primeira agenda válida, os bônus sazonais ficam suspensos; uma falha posterior de rede conserva o prazo conhecido, sem estendê-lo.

## Bônus

| Atributo | Natal | Halloween | Páscoa | Total durante o Bug |
|---|---:|---:|---:|---:|
| Experiência | +100% | +50% | +100% | +250% |
| Chance de encontrar armas | +100% | +50% | +100% | +250% |
| Chance de encontrar coletes | +100% | +50% | +100% | +250% |
| Dinheiro encontrado, quantidade | +100% | +50% | +100% | +250% |
| Lugares com saque | +30% | +20% | +30% | +80% |
| Redução do dano recebido | +10% | — | +10% | +20% |

Os bônus entram no recálculo de atributos uma única vez. Os limites e outras regras existentes de combate e saque continuam a ser aplicados. O Natal antigo não é somado uma segunda vez.

## Chefes e drops

| Tema | Chefes novos | Material de evento | Chance por corpo/encontro |
|---|---|---|---:|
| Páscoa | Wendigo da Páscoa; Hollowhop | Pumpkin Head | 25% |
| Halloween | Happy Halloween; Caixão Assombrado | Horror Cup | 25% |

Há um exemplar de cada tipo por cor, em células separadas dos chefes normais e natalinos: **36 chefes adicionais** no mapa de nove regiões. Eles acompanham o ciclo global existente de 20 minutos; a ativação ou o término do evento também atualiza o mapa imediatamente.

Cada corpo elegível oferece um sorteio fixo de 25% para **uma unidade** do material. Nos outros 75%, oferece uma arma ou um colete da região. VIP, sorte e bônus de loot não aumentam a chance dos materiais do evento. O resultado preparado fica reservado no save do jogador para aquele encontro; reconectar ou reencontrar o mesmo corpo não oferece outro sorteio. O implante é fabricado, não cai diretamente dos chefes.

| Faixa | Regiões | Materiais | Implante produzido |
|---|---|---|---|
| Inicial | Azul, Verde, Amarela e Laranja | Horror Cup — Inicial; Pumpkin Head — Inicial | Ovo do Pesadelo — Inicial |
| Avançada | Vermelha em diante | Horror Cup — Avançado; Pumpkin Head — Avançado | Ovo do Pesadelo — Avançado |

A Amarela está na faixa inicial por estar antes da Vermelha na progressão do mapa. Os quatro materiais possuem IDs separados. Materiais iniciais não substituem avançados na oficina.

Vida e dano seguem a região: a vida inicial equivale a 75% da maior vida entre os chefes normais da mesma cor; a avançada, a 110%. O dano usa a fórmula regional existente, com redução adicional de 20% na faixa inicial. Os ataques têm preparação visual, cone frontal e alcance definidos, permitindo esquiva. O mesmo encontro possui a mesma dificuldade para todos os jogadores, inclusive no multiplayer.

## Ovo do Pesadelo

Categoria **Especial**, cor vermelha. A versão inicial tem metade de todos os atributos, incluindo as penalidades.

| Atributo | Inicial | Avançado |
|---|---:|---:|
| Velocidade de movimento | −12,5% | −25% |
| Dano causado | −10% | −20% |
| Chance de encontrar armas | +35% | +70% |
| Chance de encontrar coletes | +35% | +70% |
| Chance de encontrar blueprint | +7,5% | +15% |
| Chance de encontrar dinheiro | +50% | +100% |

`blueprintFind` altera apenas a chance de blueprint. `cashFind` altera a chance de sair dinheiro; não aumenta o valor encontrado. No pool de saque comum, o aumento é aplicado à probabilidade normalizada depois do ajuste de água por sede, limitado a 100%. Esses efeitos são independentes dos bônus de materiais e de quantidade de dinheiro.

### Receita de cada versão

| Ingrediente | Quantidade |
|---|---:|
| Interface de implante | 6 |
| Bateria de implante | 1 |
| Placa de circuito | 5 |
| Horror Cup da mesma faixa | 5 |
| Pumpkin Head da mesma faixa | 5 |
| Moedas | 2.000.000 |

O custo é o mesmo nas duas versões, antes dos descontos normais da oficina. A receita continua disponível depois do evento para quem guardou os materiais.

Só é permitido **um Ovo do Pesadelo equipado por vez**, incluindo cópias da mesma versão. Instalação, presets, recálculo, carregamento e salvamento validam essa família. Ao corrigir um save inconsistente, o jogo conserva os exemplares excedentes na bolsa, baú ou fila de recuperação persistida. O banco também rejeita saves com mais de um Ovo instalado, sem remover os itens guardados.

No encerramento, chefes sazonais, corpos, buscas e saques pendentes deixam de gerar novas recompensas. Itens já recebidos e implantes fabricados continuam com o jogador. Missões natalinas já concluídas podem ser entregues; novas ofertas e progresso natalino ficam suspensos.

## Arte

- `img/mats/pumpkin_head.png`: imagem fornecida pelo criador, com fundo removido; PNG RGBA de 1254 × 1254.
- `img/mats/horror_cup.png`: PNG transparente renderizado do modelo Horror Cup fornecido.
- `img/evento_bug/*-atlas.webp`: quatro atlas RGBA de 1920 × 1920, com oito direções e oito quadros de 240 × 240; pivô `(120, 180)`.
- `tools/render-evento-bug-assets.py`: preparação e renderização dos modelos. Os JSON junto aos atlas documentam o enquadramento.

Os ícones dos materiais têm identificação I/II e nomes distintos para evitar confusão entre faixas. Créditos e adaptações estão em `CREDITOS-ASSETS.md`.

## Validação

```sh
node --test tests/evento-bug-calendar.cjs tests/evento-bug-bosses.cjs tests/evento-bug-implants.cjs tests/loot-balance.cjs tests/boss-armor.cjs
```

Os testes novos cobrem fronteiras de início/fim, soma única dos bônus, falha de consulta, agendamento de outra edição, 36 spawns, dificuldade regional, chance de 25%, sorteio reservado, expiração, golpes, sincronização, seleção de quadros, probabilidades dos novos atributos, receitas, incompatibilidade e preservação dos itens em saves.

Resultado: **32 testes novos aprovados**. Na suíte anterior, os mesmos 44 casos foram executados no commit-base `4ac2273c3d65801c014be3137684cc516c92a9a0` e nesta alteração: **26 aprovados e 18 falhas preexistentes** nas duas versões, com nomes e causas idênticos. Essas falhas incluem mocks incompletos e expectativas antigas; os casos interrompidos não oferecem cobertura completa. Não foram alterados os testes antigos para ocultar essas falhas.

A tela do evento, as duas receitas, os controles administrativos, o modal de agenda, os ícones e os quatro chefes foram renderizados com as funções reais em Canvas e inspecionados visualmente. O bundle compilado passou pela inicialização e pelo primeiro quadro em VM com DOM/Canvas e serviços isolados, sem erros de referência ou console. Não houve sessão completa de jogo em navegador durante essa validação.

Migração: `supabase/migrations/20261201074953_evento_bug_48h.sql`. O servidor foi verificado com a agenda inativa, sete casos de compatibilidade de slots, permissões de leitura/validação, RLS contra atualização sem administrador e rejeição de duração diferente de 48 horas. Os testes de escrita da agenda foram transacionais e revertidos.

## Arquivos alterados ou adicionados

Total: **38 arquivos** em relação ao commit-base.

| Grupo | Arquivos |
|---|---|
| Documentação | `CREDITOS-ASSETS.md`, `EVENTO-BUG.md` |
| Carregamento e pacote | `index.html`, `tools/dev.html`, `js/jogo.min.js` |
| Calendário e regras | `js/evento_bug.js`, `js/config.js`, `js/main.js`, `js/menus.js`, `js/objectives.js` |
| Itens e salvamento | `js/items.js`, `js/character.js`, `js/inventory.js`, `js/save.js`, `js/checkpoint.js` |
| Mundo, combate e rede | `js/world.js`, `js/combat.js`, `js/interact.js`, `js/shared_world.js` |
| Desenho e inspeção | `js/render.js`, `js/render_extra.js`, `js/render_hub.js`, `js/inspection.js` |
| Ícones | `img/mats/pumpkin_head.png`, `img/mats/horror_cup.png` |
| Hollowhop | `img/evento_bug/hollowhop-atlas.webp`, `img/evento_bug/hollowhop-atlas.json` |
| Wendigo | `img/evento_bug/wendigo-atlas.webp`, `img/evento_bug/wendigo-atlas.json` |
| Happy Halloween | `img/evento_bug/halloween-atlas.webp`, `img/evento_bug/halloween-atlas.json` |
| Caixão | `img/evento_bug/coffin-atlas.webp`, `img/evento_bug/coffin-atlas.json` |
| Renderização dos modelos | `tools/render-evento-bug-assets.py` |
| Banco de dados | `supabase/migrations/20261201074953_evento_bug_48h.sql` |
| Testes | `tests/evento-bug-calendar.cjs`, `tests/evento-bug-bosses.cjs`, `tests/evento-bug-implants.cjs` |
