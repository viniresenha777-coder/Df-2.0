// Protege somente operações de autenticação interativas. A validação é do Supabase Auth.
(() => {
  const sdk = window.supabase;
  if (!sdk?.createClient || location.hostname !== 'fronteiramorta.pages.dev') return;
  const sitekey = '0x4AAAAAAGs6ivZ35AXoKVTj';
  let loading, active = false;
  const load = () => {
    if (window.turnstile?.render) return Promise.resolve();
    if (!loading) loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => { loading = null; script.remove(); reject(new Error('Verificação indisponível')); };
      document.head.append(script);
    });
    return loading;
  };
  function verify(action) {
    if (active) return Promise.reject(new Error('Aguarde a verificação em andamento.'));
    active = true;
    return new Promise((resolve, reject) => {
      const box = document.createElement('dialog');
      box.setAttribute('aria-label','Verificação de segurança');
      box.style.cssText = 'position:fixed;inset:0;margin:auto;max-width:94vw;padding:16px;border:1px solid #766447;border-radius:10px;background:#17191b;color:#fff;font:16px system-ui;z-index:2147483647';
      const title = document.createElement('p');
      title.textContent = 'Aguardando a Cloudflare…';
      title.setAttribute('role','status');
      title.style.cssText='max-width:300px;line-height:1.45;white-space:normal';
      const host = document.createElement('div');
      host.style.minHeight = '68px';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.textContent = 'Cancelar';
      cancel.style.cssText = 'padding:8px 16px;margin-top:12px;cursor:pointer';
      box.append(title, host, cancel);
      document.body.append(box);
      let id, done = false;
      function finish(token, message) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(slow);
        try { if (id != null) window.turnstile.remove(id); } catch {}
        box.remove();
        active = false;
        if (token) resolve(token);
        else reject(new Error(message || 'Verificação indisponível. Confira a conexão e tente novamente.'));
      }
      const slow = setTimeout(() => {
        title.textContent = 'Ainda verificando. Se aparecer uma caixa de confirmação, marque-a. Você também pode cancelar e tentar de novo.';
      }, 12000);
      const timer = setTimeout(() => { if (!window.turnstile) loading = null; finish(null,'O tempo de verificação terminou. Tente novamente.'); }, 90000);
      cancel.onclick = box.oncancel = () => finish(null, 'Verificação cancelada.');
      try {
        if (box.showModal) box.showModal(); else box.open = true;
        load().then(() => {
          if (done) return;
          id = window.turnstile.render(host, {
            sitekey, action, language:'pt-br', theme:'dark', size:innerWidth < 370 ? 'compact' : 'normal',
            callback: token => finish(token),
            'error-callback': () => { finish(); return true; },
            'expired-callback': () => finish(), 'timeout-callback': () => finish()
          });
        }).catch(() => finish());
      } catch { finish(); }
    });
  }
  const wrapped = Object.create(sdk);
  Object.defineProperty(wrapped, 'createClient', {value(...args) {
    const client = sdk.createClient(...args);
    for (const name of ['signInWithPassword','signUp','resetPasswordForEmail','resend','signInWithOtp']) {
      const original = client.auth[name];
      if (typeof original !== 'function') continue;
      client.auth[name] = async function(input, options) {
        let captchaToken;
        try { captchaToken = await verify(name); }
        catch (error) { return {data:{user:null,session:null}, error}; }
        if (name === 'resetPasswordForEmail') return original.call(this,input,{...options,captchaToken});
        return original.call(this,{...input,options:{...input.options,captchaToken}});
      };
    }
    return client;
  }});
  window.supabase = wrapped;
  // Permite conferir a integração no navegador sem enviar credenciais.
  if (new URLSearchParams(location.search).get('fm_verificar') === '1') {
    const show = () => {
      const test = document.createElement('button');
      test.type='button';
      test.style.cssText='position:fixed;bottom:8px;right:8px;z-index:2147483646;padding:12px;background:#16191d;color:white';
      test.textContent='Testar verificação de segurança';
      test.onclick=async()=>{
        test.disabled=true;
        const status=document.querySelector('body > p#status');
        const report=(message,ok)=>{
          if(status){
            status.textContent=message;
            status.style.cssText='font-size:20px;font-weight:bold;padding:14px;border-left:4px solid currentColor;color:'+(ok?'#8ce9ae':'#ffcd81');
          }
        };
        report('Aguardando a verificação…',false);
        try {
          await verify('diagnostico');
          report('✓ Verificação concluída no navegador. Você pode fechar esta página.',true);
          test.textContent='Verificação concluída no navegador';
        } catch(error) {
          report(error.message,false);
          test.textContent='Tentar novamente';
        }
        finally {test.disabled=false;}
      };
      document.body.append(test);
    };
    if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',show,{once:true});
    else show();
  }
})();
