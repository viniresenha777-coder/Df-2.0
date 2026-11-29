// Mesma chave pública do cliente oficial. O login de compras fica em memória.
const URL = "https://udoxuzyvyuxrqektdrxf.supabase.co";
const PUBLIC_KEY = "sb_publishable_8serkqz1z5k9fZLnDxMNlQ_hv_PF88z";

export function criarCheckout(fabrica = globalThis.supabase?.createClient) {
  const client = typeof fabrica === 'function' ? fabrica(URL, PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) : null;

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

  const progressoJogo = client && fabrica(URL, PUBLIC_KEY, {
    accessToken: async () => sessaoJogo(),
  });

  async function abates() {
    if (!client) throw new Error('Serviço indisponível.');
    const { data: { session } } = await client.auth.getSession();
    const origem = session ? client : sessaoJogo() ? progressoJogo : null;
    if (!origem) return null;
    const { data, error } = await origem.rpc('fm_passe_abates_confirmados');
    if (error || !data) throw new Error('Não foi possível consultar os abates.');
    return data;
  }

  async function situacao() {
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
    async entrar(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error('Não foi possível entrar. Confira seu e-mail e senha.');
    },
    situacao,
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
