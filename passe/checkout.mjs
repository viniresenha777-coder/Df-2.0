// Mesma chave pública do cliente oficial. O login de compras fica em memória.
const SUPABASE_URL = "https://udoxuzyvyuxrqektdrxf.supabase.co";
const PUBLIC_KEY = "sb_publishable_8serkqz1z5k9fZLnDxMNlQ_hv_PF88z";

function operarNaPartida(tipo, pedido) {
  if (typeof BroadcastChannel !== 'function') {
    throw new Error('Abra o passe e o jogo no mesmo navegador para usar o passe.');
  }
  const canal = new BroadcastChannel('fm-passe-operacao');
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const prazo = setTimeout(() => {
      canal.close();
      reject(new Error('A partida não respondeu. Abra o jogo na mesma conta e tente novamente.'));
    }, 15_000);
    canal.addEventListener('message', ({ data }) => {
      if (data?.tipo !== 'resposta' || data.id !== id) return;
      clearTimeout(prazo);
      canal.close();
      if (data.erro) reject(new Error(data.erro));
      else resolve(data.resultado);
    });
    canal.postMessage({ ...pedido, id, tipo });
  });
}

export function criarCheckout(fabrica = globalThis.supabase?.createClient) {
  const client = typeof fabrica === 'function' ? fabrica(SUPABASE_URL, PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'fronteira-morta-passe-auth' },
  }) : null;

  const aba = new URL(globalThis.location?.href ?? 'http://localhost').searchParams.get('partida');
  const consultarPartida = () => operarNaPartida('consulta', { aba });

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
      const { conta, progresso, compras, recompensas } = await consultarPartida();
      const passes = compras?.temporada === progresso.temporada ? compras?.passes : null;
      return { ...progresso, passes, recompensas, sessaoPasse: conta };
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
    const recompensas = progresso.data.ativa ? await origem.rpc('fm_passe_situacao_recompensas', {
      p_temporada: progresso.data.temporada,
    }) : null;
    return { ...progresso.data, passes, recompensas: recompensas?.data, sessaoPasse: session?.user.id };
  }

  async function situacao() {
    if (aba) {
      const { compras } = await consultarPartida();
      if (!compras?.passes) throw new Error('Não foi possível confirmar o saldo da conta.');
      return compras;
    }
    const { data, error } = await client.rpc('fm_passe_situacao_compra');
    if (error || !data?.passes) throw new Error('Não foi possível confirmar o saldo da conta.');
    return data;
  }

  return {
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
    async ranking() {
      if (!client) throw new Error('Serviço indisponível.');
      const { data: { session } } = await client.auth.getSession();
      const origem = session ? client : sessaoJogo() ? progressoJogo : null;
      if (!origem) return null;
      const { data, error } = await origem.rpc('fm_passe_ranking_detalhes');
      if (error) throw error;
      return data;
    },
    contaDaPartida: !!aba,
    async entrar(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error('Não foi possível entrar. Confira seu e-mail e senha.');
    },
    situacao,
    async resgatar(pedido) {
      if (aba) return operarNaPartida('resgate', { ...pedido, aba });
      const { data: { session } } = await client.auth.getSession();
      if (!session || session.user.id !== pedido.conta) throw new Error('Entre novamente na conta do passe.');
      return operarNaPartida('resgate', pedido);
    },
    async girar(pedido) {
      if (aba) return operarNaPartida('giro', { ...pedido, aba });
      const { data: { session } } = await client.auth.getSession();
      if (!session || session.user.id !== pedido.conta) throw new Error('Entre novamente na conta do passe.');
      return operarNaPartida('giro', pedido);
    },
    async comprar(passe, { preco, moeda }) {
      const conta = aba ? (await consultarPartida()).conta : (await client.auth.getSession()).data.session?.user.id;
      if (!conta) throw new Error('Entre novamente na conta do passe.');
      const data = await operarNaPartida('compra', { passe, conta, aba, preco, moeda });
      if (data?.passe !== passe || (!data.ja_adquirido && (data.preco !== preco || data.moeda !== moeda)))
        throw new Error('Não foi possível confirmar a compra. Consulte seu saldo antes de tentar novamente.');
      return data;
    },
  };
}
