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

function render(catalog) {
  $('#nome-temporada').textContent = `Temporada ${catalog.temporada} · ${catalog.nome}`;
  $('#tempo').textContent = `Duração: ${catalog.dias} dias`;
  $('#tabuleiro').innerHTML = `<div class="stage-row"><div class="stage"><strong>Passes</strong><span>Independentes e acumuláveis</span></div>
    ${catalog.metas.map(n => `<div class="stage"><strong>${br(n)}</strong><span>abates</span></div>`).join('')}</div>` +
    catalog.passes.map(track => `<section class="track ${track.id}">
      <div class="track-name"><h2>${html(track.nome)}</h2><small>${br(track.preco)} créditos</small><button disabled>Compra fechada</button></div>
      ${track.premios.map((reward, i) => {
        const name = `${reward.qtd ? `${br(reward.qtd)}× ` : ''}${reward.nome}`, up = reward.melhorias?.join('.');
        return `<button class="reward" data-reward="${track.id}:${i}" data-exclusive="${!!reward.maestria}" data-status="bloqueado" title="${html(name)} · Ver detalhes">
          ${art(reward.arte)}<span class="short">${html(name)}</span><small>${up ? `<b>${up}</b> · ` : ''}🔒</small></button>`;
      }).join('')}</section>`).join('');
  $('#destaques').innerHTML = `
    <button class="feature infernal-crossbow" data-reward="emergente:9" title="Ver detalhes da Empaladora"><span class="visually-hidden">Empaladora RR-10</span><span>4 flechas sequenciais de 175 de dano cada. Aos 5.000 abates com o exemplar, ganha flechas infinitas.</span></button>
    <button class="feature infernal-mythic" data-reward="black:9" title="Ver detalhes da Dominadora"><span class="visually-hidden">Dominadora X-10</span><span>Mítica, 12.12.12. Aos 10.000 abates com o exemplar, evolui para 20.20.20.</span></button>`;

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.view === 'regulamento') {
      const headers = catalog.blueprints.map(row => `<th>${html(row.nome)}</th>`).join('');
      const rows = catalog.garantia.map((odds, streak) => `<tr><th>${streak}</th>${odds.map(o => `<td>${br(o)}%</td>`).join('')}</tr>`).join('');
      show('Regulamento', `<p>As compras, os giros e os resgates estão fechados. Quando a temporada abrir, os abates da temporada serão compartilhados pelos passes adquiridos.</p><h3>Roleta de Blueprints</h3><table class="regra"><thead><tr><th>Pistolas seguidas</th>${headers}</tr></thead><tbody>${rows}</tbody></table>`);
    }
    if (!button?.dataset.reward) return;
    const [id, index] = button.dataset.reward.split(':');
    const track = catalog.passes.find(pass => pass.id === id), reward = track.premios[Number(index)];
    show(reward.nome, `<div class="details">${art(reward.arte)}<dl><dt>Passe</dt><dd>${html(track.nome)}</dd>
      <dt>Meta</dt><dd>${br(catalog.metas[Number(index)])} abates</dd><dt>Quantidade</dt><dd>${br(reward.qtd ?? 1)}</dd>
      ${reward.melhorias ? `<dt>Melhorias</dt><dd>${reward.melhorias.join('.')}</dd>` : ''}
      ${reward.maestria ? `<dt>Maestria</dt><dd>${br(reward.maestria)} abates com o próprio exemplar</dd>` : ''}
      ${reward.espacos ? `<dt>Mochila</dt><dd>+${reward.espacos} espaços · +${reward.velocidade}% velocidade</dd>` : ''}
      </dl></div>`);
  });
}

try {
  const response = await fetch(new URL('./catalogo.json', import.meta.url));
  if (!response.ok) throw new Error('Catálogo indisponível');
  render(await response.json());
} catch {
  $('#status').textContent = 'Não foi possível carregar o Passe. Atualize a página para tentar novamente.';
}
