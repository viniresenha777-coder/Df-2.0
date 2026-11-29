// Mesma chave pública do cliente oficial. O login de compras fica em memória.
const SUPABASE_URL = "https://udoxuzyvyuxrqektdrxf.supabase.co";
const PUBLIC_KEY = "sb_publishable_8serkqz1z5k9fZLnDxMNlQ_hv_PF88z";

function consultarAba(aba) {
  if (typeof BroadcastChannel !== 'function') throw new Error('Consulta entre abas indisponível.');
  const canal = new BroadcastChannel('fm-passe-consulta');
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const prazo = setTimeout(() => {
      canal.close();
      reject(new Error('Abra o passe novamente pela aba do jogo.'));
    }, 8000);
    canal.addEventListener('message', ({ data }) => {
      if (data?.resposta !== id) return;
      clearTimeout(prazo);
      canal.close();
      resolve(data);
    });
    canal.postMessage({ aba, id });
  });
}

export function criarCheckout(fabrica = globalThis.supabase?.createClient) {
  const client = typeof fabrica === 'function' ? fabrica(SUPABASE_URL, PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'fronteira-morta-passe-auth' },
  }) : null;

  const aba = new URL(globalThis.location?.href ?? 'http://localhost').searchParams.get('partida');
  let consultaAtual;
  const partida = () => consultaAtual ??= consultarAba(aba).finally(() => { consultaAtual = null; });
  const sessao = async () => (await client.auth.getSession()).data.session;

  const storageKey = 'fronteira-morta-df20-auth';
  function sessaoJogo() {
    try {
      const tab = sessionStorage.getItem('fm-aba');
      const entry = (tab && sessionStorage.getItem(storageKey + '-aba-' + tab))
        ?? localStorage.getItem(storageKey);
      const session = JSON.parse(entry);
      return session?.expires_at > Date.now() / 1000 ? session.access_token : null;
    } catch {
      return null;
    }
  }

  const progressoJogo = client && fabrica(SUPABASE_URL, PUBLIC_KEY, {
    accessToken: async () => sessaoJogo(),
  });

  async function abates() {
    if (aba) {
      const { conta, progresso, compras } = await partida();
      const login = await sessao();
      return { ...progresso, passes: compras?.temporada === progresso.temporada ? compras?.passes : null,
        sessaoPasse: login?.user.id === conta ? conta : null };
    }
    if (!client) throw new Error('Serviço indisponível.');
    const { data: { session } } = await client.auth.getSession();
    const origem = session ? client : sessaoJogo() ? progressoJogo : null;
    if (!origem) return null;
    const [progresso, compras] = await Promise.all([
      origem.rpc('fm_passe_abates_confirmados'),
      origem.rpc('fm_passe_situacao_compra'),
    ]);
    if (progresso.error || !progresso.data) throw new Error('Não foi possível consultar os abates.');
    const passes = compras.data?.temporada === progresso.data.temporada ? compras.data?.passes : null;
    return { ...progresso.data, passes, sessaoPasse: session?.user.id };
  }

  async function situacao() {
    const { data, error } = await client.rpc('fm_passe_situacao_compra');
    if (error || !data?.passes) throw new Error('Não foi possível confirmar o saldo da conta.');
    return data;
  }

  return {
    contaDaPartida: !!aba,
    async contaVinculada() { return (await partida()).compras; },
    async autenticado() { return !!(await sessao()); },
    async aberto() {
      if (!client) return false;
      try {
        const { data, error } = await client.rpc('fm_passe_compras_abertas');
        return !error && data === true;
      } catch {
        return false;
      }
    },
    abates,
    async entrar(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error('Não foi possível entrar. Confira seu e-mail e senha.');
      if (aba && (await sessao())?.user.id !== (await partida()).conta) {
        await client.auth.signOut({ scope: 'local' });
        throw new Error('Entre com a mesma conta da aba do jogo.');
      }
    },
    situacao,
    async resgatar({ temporada, passe, etapa, calibre, conta }) {
      const { data: { session } } = await client.auth.getSession();
      if (!session || session.user.id !== conta) throw new Error('Entre novamente na conta do passe.');
      const { data: partida, error: falhaSave } = await client.from('fm_partidas')
        .select('revisao').eq('jogador', conta).maybeSingle();
      if (falhaSave || !partida?.revisao) throw new Error('Salve a partida antes de resgatar.');
      const { data, error } = await client.rpc('fm_passe_resgatar', {
        p_temporada: temporada, p_passe: passe, p_etapa: etapa,
        p_revisao: partida.revisao, p_calibre: calibre,
      });
      if (error || !data) throw new Error('Não foi possível confirmar o resgate. Tente novamente.');
      return data;
    },
    async comprar(passe) {
      const { data, error } = await client.rpc('fm_passe_comprar', { p_passe: passe });
      if (error || data?.passe !== passe || data?.preco !== 999999) {
        throw new Error(error?.code === '22023' ? 'O saldo é insuficiente ou está indisponível.' :
          'Não foi possível confirmar a compra. Consulte seu saldo antes de tentar novamente.');
      }
      return data;
    },
  };
}
