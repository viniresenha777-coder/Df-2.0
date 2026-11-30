import { criarCheckout } from './checkout.mjs';
import { ligarTooltips, htmlDetalhes } from './item-tooltip.mjs';
import { ligarRanking } from './ranking.mjs';

const $ = selector => document.querySelector(selector);
const br = value => Number(value).toLocaleString('pt-BR');
const html = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
const dialog = $('#janela'), content = $('#janela-conteudo');
const sprites = {
  municao: [433, 379, 483, 419], nucleo: [672, 375, 711, 415],
  creditos: [834, 377, 886, 424], medicamento: [513, 627, 573, 670],
  'mochila-exclusiva': [994, 623, 1045, 673],
};

function art(code) {
  if (sprites[code]) {
    const [x, y, right, bottom] = sprites[code], w = right - x, h = bottom - y;
    const scale = Math.min(59 / w, 34 / h);
    return `<span class="art art-frame" aria-hidden="true"><span class="poster" style="width:${w*scale}px;height:${h*scale}px;background-size:${1672*scale}px ${941*scale}px;background-position:${-x*scale}px ${-y*scale}px"></span></span>`;
  }
  const atlas = /^(mochila|implante)(\d+)$/.exec(code);
  if (atlas) {
    const implant = atlas[1] === 'implante', columns = implant ? 6 : 5;
    const index = Number(atlas[2]) - Number(implant), height = implant ? 170 : 68;
    return `<span class="art art-frame" aria-hidden="true"><span class="${implant ? 'implants' : 'atlas'}" style="background-size:${34*columns}px ${height}px;background-position:${-34*(index%columns)}px ${-34*Math.floor(index/columns)}px"></span></span>`;
  }
  return `<img class="art" alt="" src="img/${html(code)}">`;
}

function show(title, markup) {
  $('#janela-titulo').textContent = title;
  content.innerHTML = markup;
  dialog.showModal();
}

function loginPasse(checkout, depoisDeEntrar) {
  show('Entrar na conta do jogo', `<form id="login-passe">
    <label>E-mail <input name="email" type="email" autocomplete="username" required></label>
    <label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>
    <button type="submit">Entrar</button><p role="status"></p>
  </form>`);
  const form = $('#login-passe');
  const submit = form.querySelector('button');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    const fields = new FormData(form);
    form.elements.senha.value = '';
    try {
      await checkout.entrar(String(fields.get('email')).trim(), String(fields.get('senha')));
      await depoisDeEntrar();
      if (form.isConnected) dialog.close();
    } catch (erro) {
      form.querySelector('[role="status"]').textContent = erro.message;
      submit.disabled = false;
    }
  });
}

function ligarAbates(catalog, checkout, mostrarProgresso) {
  const contador = $('#abates-passe');
  const barra = $('#progresso .progress-track');
  const status = $('#abates-status');
  const entrar = $('#entrar-progresso');
  const metaCatalogo = Math.max(...catalog.metas);
  let consulta = 0;

  async function atualizar() {
    const pedido = ++consulta;
    let progresso, abates, meta = metaCatalogo, mensagem, precisaEntrar = false;
    try {
      const dados = await checkout.abates();
      if (!dados) {
        precisaEntrar = true;
        mensagem = 'Entre na conta do jogo para ver seus abates.';
      } else if (!dados.ativa) {
        mensagem = 'A temporada está inativa.';
      } else {
        if (!Number.isSafeInteger(dados.abates) || dados.abates < 0) throw new Error();
        abates = dados.abates;
        progresso = dados;
        if (Number.isSafeInteger(dados.meta) && dados.meta > 0) meta = dados.meta;
        mensagem = 'Zumbis abatidos na temporada';
      }
    } catch {
      mensagem = 'Não foi possível consultar os abates agora.';
    }
    if (pedido !== consulta) return;
    contador.textContent = `${abates == null ? '—' : br(abates)} / ${br(meta)}`;
    barra.style.setProperty('--abates', `${Math.min(100, (abates ?? 0) / meta * 100)}%`);
    status.textContent = mensagem;
    status.hidden = precisaEntrar;
    entrar.hidden = !precisaEntrar;
    mostrarProgresso(progresso);
  }

  entrar.addEventListener('click', () => loginPasse(checkout, atualizar));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void atualizar();
  });
  setInterval(() => {
    if (!document.hidden) void atualizar();
  }, 30_000);
  void atualizar();
  return atualizar;
}

const precoPasse = (preco, moeda) => preco === 0 ? 'Grátis' :
  moeda === 'dinheiro' ? `$${br(preco)} no jogo` : `${br(preco)} créditos`;

async function ligarCompras(catalog, checkout, atualizarAbates) {
  const buttons = [...document.querySelectorAll('[data-comprar]')];
  const status = $('#status');
  let estado = null;
  let ocupado = false;
  const aberto = await checkout.aberto();
  if (!aberto) return;

  function atualizar() {
    const creditos = estado?.saldo_creditos;
    const dinheiro = estado?.saldo_dinheiro;
    for (const button of buttons) {
      const passe = estado?.passes?.[button.dataset.comprar];
      const saldo = passe?.moeda === 'dinheiro' ? dinheiro : creditos;
      const podePagar = passe?.preco === 0 || (Number.isSafeInteger(saldo) && saldo >= passe?.preco);
      if (passe) {
        const preco = button.parentElement.querySelector('[data-preco-passe]');
        const desconto = passe.desconto && !passe.adquirido ? ` (−${passe.desconto}%)` : '';
        preco.textContent = precoPasse(passe.adquirido ? passe.preco_base : passe.preco, passe.moeda) + desconto;
      }
      button.disabled = ocupado || (estado != null && (!passe?.aberta || passe.adquirido || !podePagar));
      button.textContent = estado == null ? (checkout.contaDaPartida ? 'Consultar conta' : 'Entrar para comprar') : passe?.adquirido ? 'Adquirido' :
        passe?.aberta ? (podePagar ? (passe.preco === 0 ? 'Liberar grátis' : 'Comprar') : 'Saldo insuficiente') : 'Compra fechada';
    }
    if (estado) $('#saldo').textContent = `${estado.personagem || 'Conta autenticada'} · Créditos: ${Number.isSafeInteger(creditos) ? br(creditos) : 'indisponíveis'} · Dinheiro: ${Number.isSafeInteger(dinheiro) ? '$' + br(dinheiro) : 'indisponível'}`;
  }

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      if (ocupado) return;
      if (!estado) {
        ocupado = true;
        try {
          estado = await checkout.situacao();
        } catch {
          // A sessão de compras pode ainda não existir.
        } finally {
          ocupado = false;
          atualizar();
        }
      }
      if (!estado) {
        if (checkout.contaDaPartida) {
          status.textContent = 'A partida não respondeu. Abra o passe novamente pelo jogo.';
          return;
        }
        loginPasse(checkout, async () => {
          await atualizarAbates();
          estado = await checkout.situacao();
          status.textContent = 'Escolha o passe que deseja comprar.';
          atualizar();
        });
        return;
      }

      const id = button.dataset.comprar;
      const track = catalog.passes.find(p => p.id === id);
      const passe = estado.passes[id];
      if (!track || !passe?.aberta || passe.adquirido || !Number.isSafeInteger(passe.preco) || passe.preco < 0 || passe.moeda !== track.moeda) return;
      show('Confirmar compra', `<p>${html(track.nome)} · ${precoPasse(passe.preco, passe.moeda)}.</p>
        <p>Mantenha o jogo aberto na mesma conta para concluir a compra.</p>
        <button id="confirmar-compra-passe" type="button">Confirmar compra</button>
        <p id="compra-passe-status" role="status"></p>`);
      const confirmar = $('#confirmar-compra-passe');
      confirmar.addEventListener('click', async () => {
        if (ocupado) return;
        ocupado = true;
        confirmar.disabled = true;
        let compraConfirmada = false;
        const jaTinhaPobre = estado.passes.pobre?.adquirido;
        try {
          const compra = await checkout.comprar(id, passe);
          compraConfirmada = true;
          estado.passes[id].adquirido = true;
          if (!compra.ja_adquirido) {
            estado.saldo_creditos = compra.saldo_creditos;
            estado.saldo_dinheiro = compra.saldo_dinheiro;
          }
          status.textContent = `${track.nome} adquirido.`;
          void atualizarAbates();
          const avisos = [];
          if (id === 'black' && !jaTinhaPobre) avisos.push('Passe Pobre liberado grátis.');
          try {
            estado = await checkout.situacao();
            for (const outro of catalog.passes) {
              const oferta = estado.passes[outro.id];
              if (!oferta?.adquirido && oferta?.desconto > 0) {
                avisos.push(`${outro.nome} com ${oferta.desconto}% de desconto · ${precoPasse(oferta.preco, oferta.moeda)}.`);
              }
            }
          } catch {
            avisos.push('Os descontos elegíveis são aplicados automaticamente ao consultar os preços.');
          }
          dialog.close();
          show(compra.ja_adquirido ? 'Passe já adquirido' : 'Compra confirmada', `<p>${html(track.nome)} adquirido.</p>
            ${avisos.map(aviso => `<p>${html(aviso)}</p>`).join('')}`);
        } catch (erro) {
          const aviso = $('#compra-passe-status');
          if (aviso) aviso.textContent = erro.message;
          confirmar.disabled = false;
        } finally {
          if (!compraConfirmada) {
            try { estado = await checkout.situacao(); } catch { /* Permite consultar a compra novamente. */ }
          }
          ocupado = false;
          atualizar();
        }
      });
    });
  }
  if (checkout.contaDaPartida) {
    try { estado = await checkout.situacao(); } catch { /* O botão permite consultar novamente. */ }
  }
  atualizar();
}

const calibresPasse = [
  '9mm', '.45', '.50', '5.56', '7.62', 'cartucho', 'combustível',
  'virote', 'granada', 'Célula de Energia', '12.7mm Rifle',
];

function ligarRecompensas(catalog, checkout) {
  let progresso = null;
  const entregues = new Set();
  const roleta = $('#roleta'), tudo = $('#resgatar-tudo');
  let ocupado = false;
  const mensagemPendente = resposta => ({
    inventario_cheio: 'Mochila cheia.',
    save_desatualizado: 'Salve a partida e tente novamente.',
    inventario_indisponivel: 'Inventário indisponível.',
    mochila_ja_possuida: 'Mochila já possuída.',
  }[resposta.motivo] ?? 'Entrega pendente.');
  function chave(dados, passe, index) {
    return `${dados.sessaoPasse}:${dados.temporada}:${passe}:${index}`;
  }
  function estado(id, index) {
    if (!progresso?.passes?.[id]?.adquirido || progresso.abates < catalog.metas[index]) return 'bloqueado';
    return entregues.has(chave(progresso, id, index)) ? 'resgatado' : 'disponível';
  }

  function pendentes() {
    return catalog.passes.flatMap(track => track.premios
      .map((reward, index) => ({ passe: track.id, index, reward }))
      .filter(({ passe, index }) => estado(passe, index) === 'disponível'));
  }
  function atualizar(dados) {
    progresso = dados;
    const autenticado = !!(dados?.ativa && dados.sessaoPasse);
    roleta.disabled = ocupado || !autenticado || !catalog.passes.some(p => dados?.passes?.[p.id]?.adquirido);
    tudo.disabled = ocupado || !autenticado || !pendentes().length;
    roleta.textContent = roleta.disabled ? 'Roleta indisponível' : 'Roleta de Blueprints';
    tudo.textContent = tudo.disabled ? 'Resgates fechados' : 'Resgatar tudo';
    for (const button of document.querySelectorAll('.reward[data-reward]')) {
      const [passe, index] = button.dataset.reward.split(':');
      button.dataset.status = estado(passe, Number(index));
      button.querySelector('[data-reward-status]').textContent = {
        bloqueado: '🔒', disponível: 'Disponível', resgatado: 'Resgatado',
      }[button.dataset.status];
    }
  }

  function controles(passe, index, reward) {
    const situacao = estado(passe, index);
    if (situacao === 'resgatado') return '<p>Recompensa resgatada.</p>';
    if (situacao !== 'disponível') return '';
    const munição = reward.arte === 'municao';
    return `<form id="resgate-etapa">
      ${munição ? `<label>Calibre <select name="calibre" required>
        <option value="">Escolha um calibre</option>
        ${calibresPasse.map(calibre => `<option value="${html(calibre)}">${html(calibre)}</option>`).join('')}
      </select></label>` : ''}
      <p>Mantenha o jogo aberto na mesma conta para receber a recompensa.</p>
      <button type="submit">${progresso.sessaoPasse ? 'Resgatar recompensa' : 'Entrar para resgatar'}</button>
      <p role="status"></p>
    </form>`;
  }

  function ligar(passe, index, atualizarAbates) {
    const form = $('#resgate-etapa');
    if (!form) return;
    const submit = form.querySelector('button');
    const antes = progresso;
    if (!antes.sessaoPasse) form.elements.calibre?.removeAttribute('required');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (!antes.sessaoPasse) {
        loginPasse(checkout, async () => {
          await atualizarAbates();
          dialog.close();
          document.querySelector(`.reward[data-reward="${passe}:${index}"]`)?.click();
        });
        return;
      }
      const status = form.querySelector('[role="status"]');
      const calibre = new FormData(form).get('calibre');
      submit.disabled = true;
      try {
        const resposta = await checkout.resgatar({
          temporada: antes.temporada, conta: antes.sessaoPasse, passe, etapa: index + 1, calibre,
        });
        if (resposta.status === 'entregue') {
          entregues.add(`${antes.sessaoPasse}:${antes.temporada}:${passe}:${index}`);
          atualizar(progresso);
          status.textContent = resposta.ja_entregue ? 'Recompensa já resgatada.' : 'Recompensa entregue no jogo.';
          return;
        }
        status.textContent = {
          inventario_cheio: 'Libere espaço na mochila, salve a partida e tente novamente.',
          save_desatualizado: 'O save mudou durante a consulta. Salve no jogo e tente novamente.',
          inventario_indisponivel: 'Salve a partida antes de tentar novamente.',
        }[resposta.motivo] ?? 'Esta recompensa está com a entrega pendente.';
      } catch (erro) {
        status.textContent = erro.message;
      }
      submit.disabled = false;
    });
  }

  roleta.addEventListener('click', () => {
    if (ocupado || !progresso?.sessaoPasse) return;
    const antes = progresso;
    show('Roleta de Blueprints', '<p>Cada novo sorteio consome um giro. Uma entrega pendente pode ser retomada sem consumir outro giro.</p><button id="girar-passe" type="button">Girar / receber pendente</button><p role="status"></p>');
    const botao = $('#girar-passe'), status = content.querySelector('[role="status"]');
    botao.addEventListener('click', async () => {
      if (ocupado || progresso?.sessaoPasse !== antes.sessaoPasse || progresso?.temporada !== antes.temporada) return;
      ocupado = true; botao.disabled = true; atualizar(progresso);
      const key = 'fm-passe-giro:' + antes.sessaoPasse + ':' + antes.temporada;
      try {
        let operacao = localStorage.getItem(key);
        if (!operacao) { operacao = crypto.randomUUID(); localStorage.setItem(key, operacao); }
        const resposta = await checkout.girar({ conta: antes.sessaoPasse, temporada: antes.temporada, operacao });
        if (resposta.status === 'entregue') {
          localStorage.removeItem(key);
          const premio = catalog.blueprints.find(b => b.id === resposta.blueprint);
          status.textContent = 'Blueprint recebido: ' + (premio?.nome ?? resposta.blueprint);
        } else {
          status.textContent = mensagemPendente(resposta) + ' Tente novamente para receber o mesmo sorteio.';
        }
      } catch (erro) { status.textContent = erro.message; }
      finally { ocupado = false; botao.disabled = false; atualizar(progresso); }
    });
  });
  tudo.addEventListener('click', () => {
    if (ocupado || !progresso?.sessaoPasse) return;
    const antes = progresso, lista = pendentes();
    if (!lista.length) return;
    const temMunicao = lista.some(p => p.reward.arte === 'municao');
    show('Resgatar tudo', `<form id="resgate-lote"><p>Serão consultadas as recompensas disponíveis, sem duplicar as já entregues.</p>
      ${temMunicao ? `<label>Calibre para pacotes de munição <select name="calibre" required><option value="">Escolha um calibre</option>${calibresPasse.map(c => `<option value="${html(c)}">${html(c)}</option>`).join('')}</select></label>` : ''}
      <p>Mantenha o jogo aberto. As entregas são realizadas uma por vez.</p><button type="submit">Confirmar resgates</button><p role="status"></p></form>`);
    const form = $('#resgate-lote'), botao = form.querySelector('button'), status = form.querySelector('[role="status"]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (ocupado || progresso?.sessaoPasse !== antes.sessaoPasse || progresso?.temporada !== antes.temporada) return;
      const calibre = new FormData(form).get('calibre');
      ocupado = true; botao.disabled = true; atualizar(progresso);
      let novas = 0, ja = 0, pendencia = 0, erroFinal = '';
      try {
        for (const [i, item] of lista.entries()) {
          if (!dialog.open || !form.isConnected || progresso?.sessaoPasse !== antes.sessaoPasse || progresso?.temporada !== antes.temporada) break;
          status.textContent = `Consultando ${i + 1} de ${lista.length}…`;
          const resposta = await checkout.resgatar({ conta: antes.sessaoPasse, temporada: antes.temporada,
            passe: item.passe, etapa: item.index + 1, calibre: item.reward.arte === 'municao' ? calibre : null });
          if (resposta.status === 'entregue') {
            entregues.add(chave(antes, item.passe, item.index));
            resposta.ja_entregue ? ja++ : novas++;
          } else {
            pendencia++;
          }
          atualizar(progresso);
        }
      } catch (erro) { erroFinal = ' ' + erro.message; }
      finally {
        status.textContent = `Novas entregas: ${novas}; já recebidas: ${ja}; pendentes: ${pendencia}.${erroFinal}`;
        ocupado = false; botao.disabled = false; atualizar(progresso);
      }
    });
  });
  return { atualizar, controles, ligar };
}

function render(catalog, recompensas, atualizarAbates) {
  $('#nome-temporada').textContent = `Temporada ${catalog.temporada} · ${catalog.nome}`;
  $('#tempo').textContent = `Duração: ${catalog.dias} dias`;
  $('#tabuleiro').innerHTML = `<div class="stage-row"><div class="stage"><strong>Passes</strong><span>Independentes e acumuláveis</span></div>
    ${catalog.metas.map(n => `<div class="stage"><strong>${br(n)}</strong><span>abates</span></div>`).join('')}</div>` +
    catalog.passes.map(track => `<section class="track ${track.id}">
      <div class="track-name"><h2>${html(track.nome)}</h2><small data-preco-passe>${precoPasse(track.preco, track.moeda)}</small><button data-comprar="${html(track.id)}" disabled>Compra fechada</button></div>
      ${track.premios.map((reward, i) => {
        const name = `${reward.qtd ? `${br(reward.qtd)}× ` : ''}${reward.nome}`, up = reward.melhorias?.join('.');
        return `<button class="reward" data-reward="${track.id}:${i}" data-exclusive="${!!reward.maestria}" data-status="bloqueado" title="${html(name)} · Ver detalhes">
          ${art(reward.arte)}<span class="short">${html(name)}</span><small>${up ? `<b>${up}</b> · ` : ''}<span data-reward-status>🔒</span></small></button>`;
      }).join('')}</section>`).join('');
  $('#destaques').innerHTML = `
    <button class="feature infernal-crossbow" data-reward="emergente:9" title="Ver detalhes da Empaladora"><span class="visually-hidden">Empaladora RR-10</span><span>4 flechas sequenciais de 175 de dano cada. Aos 5.000 abates com o exemplar, ganha flechas infinitas.</span></button>
    <button class="feature infernal-mythic" data-reward="black:9" title="Ver detalhes da Dominadora"><span class="visually-hidden">Dominadora X-10</span><span>Escopeta mítica · Escopetas 120 · 12.12.12. Aos 10.000 abates com o exemplar, evolui para 20.20.20.</span></button>`;

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.view === 'regulamento') {
      const headers = catalog.blueprints.map(row => `<th>${html(row.nome)}</th>`).join('');
      const rows = catalog.garantia.map((odds, streak) => `<tr><th>${streak}</th>${odds.map(o => `<td>${br(o)}%</td>`).join('')}</tr>`).join('');
      show('Regulamento', `<p>Os abates da temporada são compartilhados pelos passes adquiridos.</p>
        <h3>Descontos entre passes</h3>
        <ul><li>Black Card dá 35% no Emergente e libera o Pobre grátis.</li>
        <li>Emergente dá 20% no Black Card e 50% no Pobre.</li>
        <li>Pobre dá 20% no Black Card e 10% no Emergente.</li></ul>
        <p>O maior desconto disponível é aplicado automaticamente, sem acumular percentuais.</p>
        <h3>Roleta de Blueprints</h3><table class="regra"><thead><tr><th>Pistolas seguidas</th>${headers}</tr></thead><tbody>${rows}</tbody></table>`);
    }
    if (!button?.dataset.reward) return;
    const [id, index] = button.dataset.reward.split(':');
    const track = catalog.passes.find(pass => pass.id === id), reward = track.premios[Number(index)];
    show(reward.nome, `<div class="details">${art(reward.arte)}<dl><dt>Passe</dt><dd>${html(track.nome)}</dd>
      <dt>Meta</dt><dd>${br(catalog.metas[Number(index)])} abates</dd><dt>Quantidade</dt><dd>${br(reward.qtd ?? 1)}</dd>
      ${reward.melhorias ? `<dt>Melhorias</dt><dd>${reward.melhorias.join('.')}</dd>` : ''}
      ${reward.maestria ? `<dt>Maestria</dt><dd>${br(reward.maestria)} abates com o próprio exemplar</dd>` : ''}
      ${reward.espacos ? `<dt>Mochila</dt><dd>+${reward.espacos} espaços · +${reward.velocidade}% velocidade</dd>` : ''}
      </dl>${htmlDetalhes(reward)}</div>${recompensas.controles(id, Number(index), reward)}`);
    recompensas.ligar(id, Number(index), atualizarAbates);
  });
}

try {
  const response = await fetch(new URL('./catalogo.json', import.meta.url));
  if (!response.ok) throw new Error('Catálogo indisponível');
  const catalog = await response.json();
  const checkout = criarCheckout();
  ligarRanking(checkout);
  const recompensas = ligarRecompensas(catalog, checkout);
  const atualizarAbates = ligarAbates(catalog, checkout, recompensas.atualizar);
  render(catalog, recompensas, atualizarAbates);
  ligarTooltips(catalog);
  void ligarCompras(catalog, checkout, atualizarAbates);
} catch {
  $('#status').textContent = 'Não foi possível carregar o Passe. Atualize a página para tentar novamente.';
}
