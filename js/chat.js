"use strict";
// =====================================================================
//  Chat global: Enter abre, digita, Enter envia, Esc fecha.
//  As mensagens ficam no Supabase (tabela fm_chat, supabase/configurar-chat.sql), que confere
//  quem envia, o nome, o tamanho, o limite de velocidade e o banimento. Chegam na hora pelo Realtime.
//  O texto é mostrado sempre como texto puro (nunca como HTML).
// =====================================================================
const fmChat = (() => {
  const MAX_LINES = 60, SHOW_MS = 12000, FADE_MS = 2000;
  let box = null, log = null, input = null, open = false, started = false, channel = null;
  let rendered = -1, wasOpen = false, entradaSolicitada = false;
  const lines = [];
  const cardNoticeText = "achou um Cartão de Acesso a Serralume!";
  let cardNotices;
  const db = () => fmCloud.socialClient();

  function build() {
    if (box) return;
    const stage = document.querySelector(".stage");
    if (!stage) return;
    box = document.createElement("div");
    box.id = "fm-chat";
    log = document.createElement("div");
    log.className = "fm-chat-log";
    log.tabIndex = 0;
    log.addEventListener("wheel", e => { if (open) e.stopPropagation(); }, {passive: true});
    log.addEventListener("pointerdown", e => { if (open) e.stopPropagation(); });
    input = document.createElement("input");
    input.className = "fm-chat-input";
    input.maxLength = 200;
    input.placeholder = "Mensagem para todos · Enter envia · Esc fecha";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); send(); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    input.addEventListener("blur", () => { if (open) setTimeout(() => { if (open && document.activeElement !== input && !box.contains(document.activeElement)) close(); }, 0); });
    box.append(log, input);
    stage.appendChild(box);
    setInterval(render, 500);          // apaga as mensagens velhas quando o chat está fechado
  }

  function add(m, mine, live = true) {
    if (!m || typeof m.texto !== "string") return;
    if (m.id != null && lines.some((l) => l.id === m.id)) return;
    const cardNotice = m.texto === cardNoticeText && m.nome && m.jogador;
    const text = cardNotice ? `O jogador ${m.nome} ${cardNoticeText}` : m.texto;
    if (cardNotice && live) showCardNotice(text);
    const honor = m.tipo === "entrada_passe";
    lines.push({ id: m.id, name: String(m.nome || ""), text, at: performance.now(), mine: !!mine, sys: !!m.sys || honor || !!cardNotice, alerta: !!m.alerta, honor });
    while (lines.length > MAX_LINES) lines.shift();
    render(true);
  }
  function system(text) { add({ texto: text, sys: true }); }

  function render(force) {
    if (!log) return;
    if (open && wasOpen && !force && rendered === lines.length) return;
    const keepBottom = !wasOpen || log.scrollHeight - log.clientHeight - log.scrollTop < 30;
    const oldTop = log.scrollTop;
    const now = performance.now();
    const show = open ? lines.slice() : lines.filter((l) => now - l.at < SHOW_MS + FADE_MS).slice(-6);
    if (!force && !open && !show.length && !log.childElementCount) return;
    log.replaceChildren(...show.map((l) => {
      const p = document.createElement("div");
      p.className = "fm-chat-line" + (l.sys ? " sys" : "") + (l.alerta ? " alerta" : "") + (l.honor ? " honroso" : "");
      if (!l.sys) {
        const n = document.createElement("b");
        n.textContent = l.name + ": ";
        if (l.mine) n.className = "me";
        p.appendChild(n);
      }
      const prefix = "O HONROSO MEMBRO " + l.name;
      const suffix = l.honor && l.name && l.text.startsWith(prefix) ? l.text.slice(prefix.length) : "";
      if (suffix === " ACABOU DE ENTRAR!" || suffix === " ENTROU") {
        const name = document.createElement("span");
        name.className = "fm-chat-pass-name";
        name.textContent = l.name;
        p.append(document.createTextNode("O HONROSO MEMBRO "), name, document.createTextNode(suffix));
      } else {
        p.appendChild(document.createTextNode(l.text));
      }
      if (!open) p.style.opacity = String(Math.max(0, Math.min(1, (SHOW_MS + FADE_MS - (now - l.at)) / FADE_MS)));
      return p;
    }));
    box.classList.toggle("open", open);
    if (open) log.scrollTop = keepBottom ? log.scrollHeight : oldTop;
    wasOpen = open; rendered = lines.length;
  }

  async function start() {
    if (started || !fmCloud.isActive() || !db()) return;
    started = true;
    build();
    try {
      const { data, error } = await db().from("fm_chat").select("*")
        .order("criado_em", { ascending: false }).limit(30);
      if (error) throw error;
      const me = fmCloud.userId();
      (data || []).reverse().forEach((m) => { add(m, m.jogador === me, false); });
      lines.forEach((l) => { l.at = -1e9; });     // histórico só aparece com o chat aberto
      channel = db().channel("fm-chat-global")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "fm_chat" },
          (ev) => add(ev.new, ev.new && ev.new.jogador === fmCloud.userId()))
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && !entradaSolicitada) {
            entradaSolicitada = true;
            announcePassEntry();
          }
        });
    } catch (err) {
      console.warn("Chat indisponível:", err);
      started = false;
    }
  }

  async function announcePassEntry() {
    try {
      const { data, error } = await db().rpc("fm_chat_entrada_passe");
      if (error && error.code !== "PGRST202") console.warn("Aviso de entrada do passe indisponível:", error);
      if (data?.tipo === "entrada_passe") add(data, true);
    } catch (error) {
      console.warn("Aviso de entrada do passe indisponível:", error);
    }
  }


  function showCardNotice(text) {
    if (!cardNotices) {
      const stage = document.querySelector(".stage");
      if (!stage) return;
      cardNotices = document.createElement("div");
      cardNotices.setAttribute("aria-live", "polite");
      cardNotices.style.cssText = "position:absolute;bottom:18%;left:50%;transform:translateX(-50%);width:min(452px,90%);z-index:30;display:grid;gap:5px;pointer-events:none";
      stage.appendChild(cardNotices);
    }
    const notice = document.createElement("div");
    notice.className = "fm-serralume-notice";
    notice.style.cssText = "position:relative;padding:9px 36px 9px 14px;border:1.5px solid #ffb55a;border-radius:7px;background:rgba(22,12,4,.94);color:#ffd27a;text-align:center;font:bold 14px sans-serif";
    notice.textContent = text;
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      notice.animate([{borderColor:"#b87842"},{borderColor:"#ffcc7a"}], {duration:650,direction:"alternate",iterations:Infinity});
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Fechar anúncio do cartão");
    close.style.cssText = "position:absolute;right:6px;top:50%;transform:translateY(-50%);width:25px;height:25px;padding:0;border:0;background:transparent;color:inherit;font:20px sans-serif;cursor:pointer;pointer-events:auto";
    const expiry = setTimeout(() => notice.remove(), 60000);
    close.addEventListener("click", () => { clearTimeout(expiry); notice.remove(); });
    notice.append(close);
    cardNotices.append(notice);
  }

  async function announceSerralumeCard() {
    if (!fmCloud.isActive() || !db()) return;
    try {
      const { data, error } = await db().from("fm_chat").insert({ texto: cardNoticeText }).select("id,nome,texto,jogador").single();
      if (error) throw error;
      add(data, true);
    } catch (error) {
      console.warn("Anúncio do cartão de Serralume indisponível:", error);
    }
  }

  function openChat() {
    if (!box) build();
    if (!box) return;
    if (!started) start();
    open = true;
    for (const k in keys) keys[k] = false;      // o personagem para de andar enquanto digita
    mouse.down = false;
    box.classList.add("open");
    input.value = "";
    input.focus();
    render(true);
  }
  function close() {
    open = false;
    if (input) input.blur();
    render(true);
  }
  async function send() {
    const text = input.value.trim();
    if (!text) { close(); return; }
    if (!started) { system("O chat ainda está conectando. Tente de novo em instantes."); return; }
    input.value = "";
    try {
      const { data, error } = await db().from("fm_chat").insert({ texto: text }).select("id,nome,texto,jogador").single();
      if (error) throw error;
      add(data, true);
      close();                                     // enviou: volta para o jogo
    } catch (err) {
      const msg = err && err.message || "";
      system(/relation .*fm_chat|does not exist|schema cache/i.test(msg)
        ? "O chat ainda não foi ativado no servidor (supabase/configurar-chat.sql)."
        : /row-level security/i.test(msg) ? "Você não pode enviar mensagens agora." : msg || "Mensagem não enviada.");
    }
  }
  function alert(text) { build(); add({ texto: text, sys: true, alerta: true }); }
  return { start, announceSerralumeCard, open: openChat, close, typing: () => open, system, alert };
})();
