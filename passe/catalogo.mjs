import { criarCheckout } from './checkout.mjs';
import { ligarTooltips, htmlDetalhes, detalhesItem, brilhoRecompensa } from './item-tooltip.mjs?v=black-card-premium';
import { ligarRanking } from './ranking.mjs';

const $ = selector => document.querySelector(selector);
const br = value => Number(value).toLocaleString('pt-BR');
const html = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
const dialog = $('#janela'), content = $('#janela-conteudo');
const sprites = {
  municao: [433, 379, 483, 419], nucleo: [672, 375, 711, 415],
  creditos: [834, 377, 886, 424], medicamento: [513, 627, 573, 670],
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
  'virote', 'granada', 'Célula de Energia', '12.7mm Rifle', '10 Gauge',
];
const nomeCalibre = calibre => calibre === '10 Gauge' ? 'Calibre 10 (10 Gauge)' : calibre;

function ligarRecompensas(catalog, checkout) {
  const todos = $('#resgatar-tudo');
  const roleta = $('#roleta');
  const aviso = $('#status');
  let progresso = null;
  let ocupado = false;
  let atualizarAbates;
  const dadosServidor = () => progresso?.recompensas;
  const chave = (id, index) => `${id}:${index + 1}`;
  const registro = (id, index) => dadosServidor()?.resgates?.[chave(id, index)];
  const disponiveis = () => catalog.passes.flatMap(track => track.premios.flatMap((reward, index) =>
    estado(track.id, index) === 'disponível' ? [{ track, reward, index }] : []));

  function estado(id, index) {
    if (registro(id, index)?.entregue) return 'resgatado';
    if (!dadosServidor()?.ativa) return 'bloqueado';
    if (!progresso?.passes?.[id]?.adquirido || (index < 10 ? progresso.abates : (progresso.abates_expansao ?? 0)) < catalog.metas[index]) return 'bloqueado';
    return 'disponível';
  }

  function atualizar(dados) {
    progresso = dados;
    const servidor = dadosServidor();
    todos.disabled = ocupado || !disponiveis().length;
    roleta.disabled = ocupado || !servidor?.roleta || !(servidor.ativa || servidor.sorteio_pendente);
    roleta.textContent = servidor?.roleta ? `Roleta de Blueprints · ${br(servidor.giros)}` : 'Roleta de Blueprints';
    for (const button of document.querySelectorAll('.reward[data-reward]')) {
      const [passe, index] = button.dataset.reward.split(':');
      button.dataset.status = estado(passe, Number(index));
      button.querySelector('[data-reward-status]').textContent = {
        bloqueado: '🔒', disponível: 'Disponível', resgatado: 'Resgatado',
      }[button.dataset.status];
    }
  }

  function seletorCalibre(name, label, escolhido) {
    if (escolhido) return `<p>${html(label)}: ${html(nomeCalibre(escolhido))}</p><input type="hidden" name="${name}" value="${html(escolhido)}">`;
    return `<label>${html(label)} <select name="${name}" required>
      <option value="">Escolha um calibre</option>
      ${calibresPasse.map(calibre => `<option value="${html(calibre)}">${html(nomeCalibre(calibre))}</option>`).join('')}
    </select></label>`;
  }

  const falta = resposta => ({
    escolha_robo: 'Abra a recompensa individual para escolher um robô.',
    inventario_cheio: 'Libere espaço na mochila, salve a partida e tente novamente.',
    save_desatualizado: 'O save mudou durante a consulta. Salve no jogo e tente novamente.',
    inventario_indisponivel: 'Salve a partida antes de tentar novamente.',
  }[resposta.motivo] ?? 'A entrega ficou pendente.');

  async function operacao(form, executar) {
    if (ocupado || !progresso?.sessaoPasse) return;
    const submit = form.querySelector('button');
    const status = form.querySelector('[role="status"]');
    const antes = progresso;
    ocupado = true;
    submit.disabled = true;
    atualizar(progresso);
    try {
      await executar({ temporada: antes.temporada, conta: antes.sessaoPasse }, status);
    } catch (erro) {
      status.textContent = [status.textContent, erro.message].filter(Boolean).join(' ');
    } finally {
      aviso.textContent = status.textContent;
      try {
        await atualizarAbates();
      } finally {
        ocupado = false;
        submit.disabled = false;
        atualizar(progresso);
      }
    }
  }

  function controles(passe, index, reward) {
    const situacao = estado(passe, index);
    if (situacao === 'resgatado') return '<p>Recompensa resgatada.</p>';
    if (situacao !== 'disponível') return '';
    return `<form id="resgate-etapa">
      ${reward.tipo === 'municao' ? seletorCalibre('calibre', 'Calibre', reward.calibre ?? registro(passe, index)?.calibre) : ''}
      <p>Mantenha o jogo aberto na mesma conta para receber a recompensa.</p>
      <button type="submit">${progresso.sessaoPasse ? 'Resgatar recompensa' : 'Entrar para resgatar'}</button>
      <p role="status"></p>
    </form>`;
  }

  function ligar(passe, index) {
    const form = $('#resgate-etapa');
    if (!form) return;
    const submit = form.querySelector('button');
    if (!progresso.sessaoPasse) form.elements.calibre?.removeAttribute('required');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (!progresso?.sessaoPasse) {
        loginPasse(checkout, async () => {
          await atualizarAbates();
          dialog.close();
          document.querySelector(`.reward[data-reward="${passe}:${index}"]`)?.click();
        });
        return;
      }
      const calibre = new FormData(form).get('calibre');
      void operacao(form, async (sessao, status) => {
        const resposta = await checkout.resgatar({ ...sessao, passe, etapa: index + 1, calibre });
        if (resposta.motivo === 'escolha_robo') {
          form.querySelector('[data-robo]')?.remove();
          const label = document.createElement('label');
          label.dataset.robo = '';
          label.textContent = 'Escolha um robô ';
          const select = document.createElement('select');
          select.name = 'calibre';
          const nomes = ['Robô bípedo', 'Buster', 'Drone de Combate'];
          for (const id of resposta.opcoes) select.add(new Option(nomes[id], 'robo:' + id));
          label.append(select);
          form.insertBefore(label, submit);
          select.focus();
          status.textContent = 'Selecione um robô e confirme.';
          return;
        }
        status.textContent = resposta.status === 'entregue'
          ? resposta.ja_entregue ? 'Recompensa já resgatada.' : 'Recompensa confirmada.'
          : falta(resposta);
        if (resposta.status === 'entregue') submit.hidden = true;
      });
    });
  }

  function abrirColeta() {
    const premios = disponiveis();
    if (!premios.length) return;
    if (!progresso.sessaoPasse) {
      loginPasse(checkout, async () => { await atualizarAbates(); dialog.close(); abrirColeta(); });
      return;
    }
    show('Resgatar tudo', `<form id="coleta-passe">
      <p>${premios.length} recompensas disponíveis. Mantenha o jogo aberto.</p>
      ${premios.filter(({ reward }) => reward.tipo === 'municao').map(({ track, reward, index }) =>
        seletorCalibre(track.id + ":" + index, `${track.nome} · ${br(reward.qtd)} munições`, reward.calibre ?? registro(track.id, index)?.calibre)).join('')}
      <button type="submit">Confirmar resgate</button><p role="status"></p>
    </form>`);
    const form = $('#coleta-passe');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const campos = new FormData(form);
      void operacao(form, async (sessao, status) => {
        let confirmadas = 0, pendentes = 0;
        const motivos = new Set();
        for (const { track, index, reward } of premios) {
          status.textContent = `Confirmando recompensas… ${confirmadas + pendentes}/${premios.length}`;
          const resposta = await checkout.resgatar({
            ...sessao, passe: track.id, etapa: index + 1,
            calibre: reward.tipo === 'municao' ? campos.get(track.id + ":" + index) : null,
          });
          if (resposta.status === 'entregue') confirmadas++;
          else {
            pendentes++;
            motivos.add(falta(resposta));
          }
          status.textContent = `${confirmadas} confirmadas · ${pendentes} pendentes. ${[...motivos].join(' ')}`;
        }
        form.querySelector('button').hidden = true;
      });
    });
  }

  function abrirRoleta() {
    const servidor = dadosServidor();
    if (!servidor?.roleta) return;
    if (!progresso.sessaoPasse) {
      loginPasse(checkout, async () => { await atualizarAbates(); dialog.close(); abrirRoleta(); });
      return;
    }
    const pendente = servidor.sorteio_pendente;
    show('Roleta de Blueprints', `<form id="giro-passe">
      <div class="opcoes-roleta">${catalog.blueprints.map(item =>
        `<span data-blueprint="${html(item.id)}">${art(item.arte)}${html(item.nome)}</span>`).join('')}</div>
      <p>${br(servidor.giros)} giros disponíveis. Resgate a recompensa de Blueprint para ganhar giros.</p>
      <button type="submit" ${!pendente && !servidor.giros ? 'disabled' : ''}>${pendente ? 'Receber Blueprint pendente' : 'Girar'}</button>
      <p role="status"></p>
    </form>`);
    const form = $('#giro-passe');
    const pedido = pendente?.operacao || crypto.randomUUID();
    form.addEventListener('submit', event => {
      event.preventDefault();
      void operacao(form, async (sessao, status) => {
        status.textContent = 'Confirmando giro…';
        const resposta = await checkout.girar({ ...sessao, operacao: pedido });
        const premio = catalog.blueprints.find(item => item.id === resposta.blueprint);
        if (!premio) throw new Error('Não foi possível identificar o resultado.');
        const carta = form.querySelector(`[data-blueprint="${premio.id}"]`);
        carta.classList.add('sorteado');
        status.textContent = resposta.status === 'entregue'
          ? `Blueprint de ${premio.nome} entregue no jogo.`
          : `Blueprint de ${premio.nome} sorteado. ${falta(resposta)}`;
        form.querySelector('button').hidden = true;
      });
    });
  }

  function ligarAcoes(atualizar) {
    atualizarAbates = atualizar;
    todos.addEventListener('click', abrirColeta);
    roleta.addEventListener('click', abrirRoleta);
  }

  return { atualizar, controles, ligar, ligarAcoes };
}

function render(catalog, recompensas) {
  $('#nome-temporada').textContent = `Temporada ${catalog.temporada} · ${catalog.nome}`;
  $('#tempo').textContent = `Duração: ${catalog.dias} dias`;
  $('#tabuleiro').innerHTML = `<div class="stage-row"><div class="stage"><strong>Passes</strong><span>Independentes e acumuláveis</span></div>
    ${catalog.metas.map(n => `<div class="stage"><strong>${br(n)}</strong><span>abates</span></div>`).join('')}</div>` +
    catalog.passes.map(track => `<section class="track ${track.id}">
      <div class="track-name"><h2>${html(track.nome)}</h2><small data-preco-passe>${precoPasse(track.preco, track.moeda)}</small><button data-comprar="${html(track.id)}" disabled>Compra fechada</button></div>
      ${track.premios.map((reward, i) => {
        const name = `${reward.qtd ? `${br(reward.qtd)}× ` : ''}${reward.nome}`, up = reward.melhorias?.join('.');
        const cor = detalhesItem(reward)?.color;
        const brilho = brilhoRecompensa(reward, cor);
        return `<button class="reward" data-reward="${track.id}:${i}" data-exclusive="${!!reward.maestria}"${brilho ? ` data-glow="${brilho}"` : ''} data-status="bloqueado" title="${html(name)} · Ver detalhes">
          ${brilho ? '<span class="reward-edge" aria-hidden="true"></span>' : ''}${art(reward.arte)}<span class="short">${html(name)}</span><small>${up ? `<b>${up}</b> · ` : ''}<span data-reward-status>🔒</span></small></button>`;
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
    recompensas.ligar(id, Number(index));
  });
}



try {
  const response = await fetch(new URL('./catalogo.json?v=expansao-1', import.meta.url));
  if (!response.ok) throw new Error('Catálogo indisponível');
  const catalog = await response.json();
  const checkout = criarCheckout();
  const recompensas = ligarRecompensas(catalog, checkout);
  let pagina = 0;
  const atualizarPagina = () => {
    const grade = $('#tabuleiro');
    for (const linha of grade.children) {
      [...linha.children].slice(1).forEach((celula, i) => celula.hidden = Math.floor(i / 10) !== pagina);
    }
    $('#etapas-faixa').textContent = pagina ? 'Etapas 11–20' : 'Etapas 1–10';
    $('#etapas-anteriores').disabled = pagina === 0;
    $('#etapas-proximas').disabled = pagina === 1;
    grade.closest('.scroller').scrollLeft = 0;
  };
  render(catalog, recompensas);
  $('#etapas-anteriores').onclick = () => { pagina = 0; atualizarPagina(); $('#etapas-proximas').focus(); };
  $('#etapas-proximas').onclick = () => { pagina = 1; atualizarPagina(); $('#etapas-anteriores').focus(); };
  atualizarPagina();
  ligarRanking(checkout);
  const atualizarAbates = ligarAbates(catalog, checkout, recompensas.atualizar);
  recompensas.ligarAcoes(atualizarAbates);
  ligarTooltips(catalog);
  void ligarCompras(catalog, checkout, atualizarAbates);
} catch {
  $('#status').textContent = 'Não foi possível carregar o Passe. Atualize a página para tentar novamente.';
}

