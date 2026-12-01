# Evento Bug — Natal, Halloween e Páscoa

## Operação

O evento reúne os três temas com duração global **inicial de 48 horas**, editável de 1 minuto a 30 dias. Calendário, nomes, percentuais e a opção de missão vêm de `public.fm_evento_bug`. O jogo recebe alterações pelo Realtime e também consulta a configuração a cada 15 segundos. Início e fim já conhecidos são aplicados pelo relógio comum sem depender da próxima consulta. Entrar no jogo não reinicia a contagem.

No painel de administrador (**F2 → Evento Bug**):

1. Clique em **Início** ou **Encerramento** para digitar `DD/MM/AAAA HH:mm`, no horário de Brasília. Os caracteres `/` e `:` são aceitos.
2. Clique em **Duração global** para informar horas; frações são convertidas para minutos. Alterar início ou duração recalcula o encerramento. Alterar encerramento recalcula a duração.
3. Use **Estado do evento** para ligar ou desligar. Sem uma agenda futura válida, ligar oferece iniciar agora; com uma agenda válida, usa o período configurado.
4. **Nome do evento** altera o título. **Editar bônus** abre cada tema, com seu nome, seis percentuais e os nomes exibidos de cada atributo. Armas e coletes têm percentuais independentes.
5. **Tem missão?** alterna entre **SIM** e **NÃO**. A opção controla os quatro chefes novos, seus materiais e as duas receitas do Ovo do Pesadelo.
6. **Zerar todos os bônus do evento** grava os 18 percentuais como zero. Cada tema também tem seu próprio botão para zerar.
7. **Ver como aparece no jogo** abre a tela pública; Esc retorna ao painel.

Cada edição é salva e aplicada após confirmação do servidor. Jogadores conectados recebem a mudança automaticamente, sem precisar entrar novamente; a consulta periódica cobre falhas do canal Realtime. Os campos começam preenchidos: digitar substitui o valor, Enter salva e Esc cancela. Percentuais aceitam vírgula ou ponto e até duas casas decimais. A revisão enviada ao servidor impede sobrescrever silenciosamente a alteração de outro administrador.

A migração cria uma agenda inativa, sem data. Ela não inicia o evento. Antes da primeira edição, o Natal existente continua após o carregamento bem-sucedido da agenda. Depois da primeira abertura do Bug, o Natal segue a mesma janela dos demais temas e não é reativado entre futuras edições. Sem uma primeira agenda válida, os bônus sazonais ficam suspensos; uma falha posterior de rede conserva o prazo conhecido, sem estendê-lo.

## Bônus iniciais, editáveis no painel

| Atributo | Natal | Halloween | Páscoa | Total durante o Bug |
|---|---:|---:|---:|---:|
| Experiência | +100% | +50% | +100% | +250% |
| Chance de encontrar armas | +100% | +50% | +100% | +250% |
| Chance de encontrar coletes | +100% | +50% | +100% | +250% |
| Dinheiro encontrado, quantidade | +100% | +50% | +100% | +250% |
| Lugares com saque | +30% | +20% | +30% | +80% |
| Redução do dano recebido | +10% | — | +10% | +20% |

Os bônus entram no recálculo de atributos uma única vez. **0% é um valor real**, sem restauração automática do padrão, inclusive para o Natal legado antes da primeira edição do Bug. Zerar remove apenas os bônus sazonais; atributos de profissão, equipamentos e implantes continuam seguindo suas próprias regras.

Nomes e rótulos são apresentação; os atributos internos continuam sendo experiência, armas, coletes, dinheiro, lugares com saque e redução de dano. Os limites e outras regras existentes de combate e saque continuam a ser aplicados. O Natal antigo não é somado uma segunda vez. Limites de configuração por tema: 0–1000% para experiência/armas/coletes/dinheiro, 0–100% para lugares com saque e 0–95% para redução de dano.

### Tem missão?

Com **SIM**, os quatro chefes e seus drops aparecem durante a janela ativa, e as receitas ficam disponíveis. Com **NÃO**, a seção do implante/chefes/receita é ocultada, os quatro chefes e seus corpos saem do mapa e novos saques/fabricações são bloqueados. Uma ação atrasada de combate ou de rede também não entrega recompensa.

Os bônus sazonais são independentes dessa opção. Itens já recebidos e efeitos de implantes já possuídos permanecem. O conteúdo próprio do Natal legado mantém as regras existentes.

## Chefes e drops

| Tema | Chefes novos | Material de evento | Chance por corpo/encontro |
|---|---|---|---:|
| Páscoa | Wendigo da Páscoa; Hollowhop | Pumpkin Head | 25% |
| Halloween | Happy Halloween; Caixão Assombrado | Horror Cup | 25% |

Com a missão habilitada e o evento ativo, há um exemplar de cada tipo por cor, em células separadas dos chefes normais e natalinos: **36 chefes adicionais** no mapa de nove regiões. Eles acompanham o ciclo global existente de 20 minutos; a ativação, o término e a mudança de **Tem missão?** também atualizam o mapa imediatamente.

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

O custo é o mesmo nas duas versões, antes dos descontos normais da oficina. Com **Tem missão? = SIM**, a receita continua disponível depois do evento para quem guardou os materiais. Com **NÃO**, as duas receitas ficam ocultas e não consomem recursos nem por clique/Enter pendente.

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
node --test tests/evento-bug-calendar.cjs tests/evento-bug-config.cjs tests/evento-bug-missions.cjs tests/evento-bug-bosses.cjs tests/evento-bug-implants.cjs tests/loot-balance.cjs tests/boss-armor.cjs
```

Os testes novos cobrem fronteiras de início/fim, soma única dos bônus, falha de consulta, agendamento de outra edição, 36 spawns, dificuldade regional, chance de 25%, sorteio reservado, expiração, golpes, sincronização, seleção de quadros, probabilidades dos novos atributos, receitas, incompatibilidade e preservação dos itens em saves.

Na implantação inicial, **32 testes novos foram aprovados**. Na suíte anterior, os mesmos 44 casos foram executados no commit-base `4ac2273c3d65801c014be3137684cc516c92a9a0` e na implantação inicial: **26 aprovados e 18 falhas preexistentes** nas duas versões, com nomes e causas idênticos. Essas falhas incluem mocks incompletos e expectativas antigas; os casos interrompidos não oferecem cobertura completa. Não foram alterados os testes antigos para ocultar essas falhas.

A tela do evento, as duas receitas, os controles administrativos, o modal de agenda, os ícones e os quatro chefes foram renderizados com as funções reais em Canvas e inspecionados visualmente. O bundle compilado passou pela inicialização e pelo primeiro quadro em VM com DOM/Canvas e serviços isolados, sem erros de referência ou console. Não houve sessão completa de jogo em navegador durante essa validação.

Migração inicial: `supabase/migrations/20261201074953_evento_bug_48h.sql`. O servidor foi verificado com a agenda inativa, sete casos de compatibilidade de slots, permissões de leitura/validação, RLS contra atualização sem administrador e a duração fixa então vigente. Os testes de escrita da agenda foram transacionais e revertidos.

A atualização `supabase/migrations/20261201082634_evento_bug_configuravel.sql` permite os controles descritos acima. As duas migrações completas passaram por PostgreSQL isolado: **17 cenários**, incluindo permissões, zeros, decimais, revisão concorrente, calendário, Natal legado e compatibilidade. `tests/evento-bug-settings.sql` contém **23 verificações somente de leitura** para conferir o servidor após a aplicação. A atualização não inicia o evento nem modifica os percentuais atuais por conta própria.

Os testes de configuração usam o recálculo real de atributos e cobrem atualizações remotas, falha de gravação, resposta antiga em voo, valores zero, nomes, teclado e missão desativada.

Resultado da atualização dos controles: **73 testes aprovados** no comando acima (58 de evento e 15 de saque/armadura). Dez telas reais de Canvas foram inspecionadas, incluindo percentuais zerados, missão desativada, nomes longos e entradas de data/decimal. O bundle recompilado inicializou e desenhou o primeiro quadro sem erros em VM com serviços isolados.

### Arquivos da atualização dos controles

São 15 arquivos em relação à implantação inicial:

| Grupo | Arquivos |
|---|---|
| Configuração e painel | `js/evento_bug.js`, `js/menus.js`, `js/main.js` |
| Missão no jogo | `js/world.js`, `js/combat.js`, `js/interact.js`, `js/inventory.js` |
| Pacote publicado | `index.html`, `js/jogo.min.js` |
| Banco de dados | `supabase/migrations/20261201082634_evento_bug_configuravel.sql` |
| Testes | `tests/evento-bug-calendar.cjs`, `tests/evento-bug-config.cjs`, `tests/evento-bug-missions.cjs`, `tests/evento-bug-settings.sql` |
| Documentação | `EVENTO-BUG.md` |

## Arquivos da implantação inicial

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
