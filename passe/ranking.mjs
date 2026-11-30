// Ranking de compradores do passe. Somente leitura, sem consultas com a aba oculta.
export function ligarRanking(checkout) {
  const lista = document.querySelector('#ranking-passe-lista');
  const status = document.querySelector('#ranking-passe-status');
  const temporada = document.querySelector('#ranking-passe-temporada');
  if (!lista || !status) return () => {};
  let ocupado = false, atualizado = false;
  const br = new Intl.NumberFormat('pt-BR');
  async function atualizar() {
    if (document.hidden || ocupado) return;
    ocupado = true;
    try {
      const dados = await checkout.ranking();
      if (dados === null) {
        lista.replaceChildren();
        atualizado = false;
        status.textContent = 'Entre na conta para ver o ranking.';
        return;
      }
      if (!Array.isArray(dados)) throw new Error('Ranking inválido.');
      const fragmento = document.createDocumentFragment();
      if (temporada && dados[0]?.temporada_nome) temporada.textContent = `Temporada ${dados[0].temporada_id} · ${dados[0].temporada_nome}`;
      for (const jogador of dados) {
        const posicao = Number(jogador.posicao), abates = Number(jogador.abates);
        if (!Number.isSafeInteger(posicao) || posicao < 1 || !Number.isSafeInteger(abates) || abates < 0) continue;
        const linha = document.createElement('li');
        linha.dataset.posicao = String(posicao);
        const pos = document.createElement('span');
        pos.className = 'ranking-posicao';
        pos.textContent = posicao + 'º';
        pos.setAttribute('aria-label', posicao + 'º lugar');
        const info = document.createElement('span');
        const nome = document.createElement('strong');
        nome.textContent = String(jogador.nome ?? '');
        const kills = document.createElement('small');
        kills.textContent = br.format(abates) + ' abates';
        const tipos = document.createElement('span');
        tipos.className = 'ranking-tipos';
        const adquiridos = Array.isArray(jogador.passes) ? jogador.passes : [];
        for (const [id, label] of [['pobre','Pobre'],['emergente','Emergente'],['black','Black Card']]) {
          if (!adquiridos.includes(id)) continue;
          const tipo = document.createElement('span');
          tipo.className = 'ranking-tipo ' + id;
          tipo.textContent = label;
          if (tipos.children.length) tipos.append(document.createTextNode(' · '));
          tipos.append(tipo);
        }
        info.append(nome,tipos,kills);
        linha.append(pos,info);
        fragmento.append(linha);
      }
      lista.replaceChildren(fragmento);
      atualizado = true;
      status.textContent = lista.children.length ? 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) : 'Nenhum comprador na temporada.';
    } catch {
      status.textContent = atualizado ? 'Última consulta mantida. Tentando novamente.' : 'Ranking indisponível no momento.';
    } finally {
      ocupado = false;
    }
  }
  const intervalo = setInterval(atualizar, 60_000);
  const visibilidade = () => { if (!document.hidden) void atualizar(); };
  document.addEventListener('visibilitychange', visibilidade);
  window.addEventListener('pagehide', () => {
    clearInterval(intervalo);
    document.removeEventListener('visibilitychange',visibilidade);
  }, {once:true});
  void atualizar();
  return atualizar;
}
