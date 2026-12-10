"use strict";

const market = { query: "", searching: false, browseAll: false, rows: [], tab: "comprar", page: 0, filter: "all", filterOpen: false, filterOffset: 0, error: "", loading: false, confirm: null, seller: null };
const MARKET_MAX_PRICE = 999999999;

const MARKET_FILTERS = [
  ["all", "Todos"], ["credits", "Créditos"], ["ammo", "Munição"], ["vest", "Coletes"], ["machinegun", "Metralhadoras"],
  ["pistols", "Pistolas"], ["rifles", "Rifles"], ["shotguns", "Escopetas"], ["melee", "Corpo a corpo"],
  ["implant", "Implantes"], ["mat", "Materiais"], ["food", "Comida"], ["supplies", "Suprimentos"]
];
const MARKET_SUPPLIES = { water: "Água", med: "Kit médico", anti: "Antibiótico" };

function marketCategory(item) {
  if (item.kind === "weapon") return WDEF[item.id]?.cat;
  if (item.kind === "credits") return "credits";
  return Object.hasOwn(MARKET_SUPPLIES, item.kind) ? "supplies" : item.kind;
}

function marketItemTextColor(item, fallback) {
  const weapon = item?.kind === "weapon" ? WDEF[item.id] : null;
  return weapon ? rarColor(weapon) : fallback;
}
function marketItemName(item) {
  if (item.kind === "credits") return `${Number(item.qty).toLocaleString("pt-BR")} créditos`;
  if (item.kind === "weapon" && WDEF[item.id]) return instName(item);
  if (item.kind === "mat" && MATS[item.id]) return `${item.qty}× ${MATS[item.id].name}`;
  if (item.kind === "ammo") return `${item.qty}× Munição ${item.id}`;
  if (item.kind === "vest" && VESTS[item.id]) return `${VESTS[item.id].name} · ${vestDurDisplay(item.id, item.dur ?? 100).text}`;
  if (item.kind === "implant" && IMP[item.id]) return implantName(item);
  if (item.kind === "food" && FOOD_Q[item.id]) return `${item.qty}× ${FOOD_Q[item.id].name}`;
  if (Object.hasOwn(MARKET_SUPPLIES, item.kind)) return `${item.qty}× ${MARKET_SUPPLIES[item.kind]}`;
  return "Item desconhecido";
}

function marketInventory() {
  const visible = invPackEntries().slice(0, INV_BASE_SLOTS).filter(Boolean);
  const rows = [];
  const add = (item, local, index = 0) => {
    if (!item || !validMarketInventoryItem(item) || itemSaleLocked(item)) return;
    if (item.kind === "vest" && (ownedVestSaleLocked(item.id) || (save.vestSemTroca || []).includes(item.id))) return;
    rows.push({ item, local, index });
  };
  const ammo = new Map();
  for (const entry of visible) {
    const { area, item, i } = entry;
    if (area === "pack" && ["weapon", "mat", "vest", "implant"].includes(item.kind)) add(item, area, i);
    else if (area === "bag") add({ ...item, kind: "implant" }, area, i);
    else if (area === "vests" && VESTS[item.i]) add({ kind: "vest", id: item.i, dur: vestDur(item.i) }, "vest", item.i);
    else if (area === "ammo") ammo.set(item.t, (ammo.get(item.t) || 0) + item.n);
    else if (area === "supply" && item.id === "food") {
      for (const id of Object.keys(FOOD_Q)) {
        const qty = player.foodQ[id];
        if (qty > 0) add({ kind: "food", id, qty }, "food:" + id);
      }
    } else if (area === "supply" && Object.hasOwn(MARKET_SUPPLIES, item.id)) {
      add({ kind: item.id, qty: item.n }, item.id);
    }
  }
  for (const [id, visibleQty] of ammo) {
    const qty = Math.min(visibleQty, sellableAmmo(id));
    if (qty > 0) add({ kind: "ammo", id, qty }, "ammo:" + id);
  }
  return rows;
}
function validMarketInventoryItem(item) {
  return !item.tokenBound && !item.semTroca &&
    !(item.kind === "weapon" && WDEF[item.id]?.noTrade) &&
    !(item.kind === "implant" && IMP[item.id]?.noTrade) &&
    !(item.kind === "vest" && VESTS[item.id]?.passOnly);
}
const MARKET_COLLATOR = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
function marketNormalize(value) {
  return String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
}
function marketSellerName(row) {
  return row.meu ? playerName() : row.vendedor || "";
}
function marketBaseName(item) {
  if (item.kind === "weapon") return WDEF[item.id]?.name || marketItemName(item);
  if (item.kind === "credits") return "Créditos";
  if (item.kind === "vest") return VESTS[item.id]?.name || marketItemName(item);
  if (item.kind === "mat") return MATS[item.id]?.name || marketItemName(item);
  return marketItemName(item).replace(/^\d+× /, "");
}
function marketEntries() {
  const query = marketNormalize(market.query.trim());
  if (market.tab === "comprar" && !query && market.filter === "all" && !market.browseAll) return [];
  const available = market.tab === "vender" ? marketInventory()
    : market.rows.filter(row => market.tab === "meus" ? row.meu : !row.meu || row.state !== "sold");
  return available.filter(row => (market.filter === "all" || marketCategory(row.item) === market.filter) &&
    (!query || [marketItemName(row.item), marketBaseName(row.item),
      WDEF[row.item.kind === "weapon" ? row.item.id : ""]?.short, marketSellerName(row)]
      .some(value => marketNormalize(value).includes(query))))
    .sort((a, b) => MARKET_COLLATOR.compare(marketBaseName(a.item), marketBaseName(b.item)) ||
      (Number(a.price) || 0) - (Number(b.price) || 0));
}
function marketSearchKey(event) {
  if (game?.menu !== "market" || !market.searching) return false;
  if (event.key === "Escape" || event.key === "Enter" || event.key === "Tab") {
    market.searching = false;
  } else if (event.key === "Backspace") {
    market.query = market.query.slice(0, -1);
  } else if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1 && market.query.length < 64) {
    market.query += event.key;
  }
  market.page = 0;
  event.preventDefault();
  return true;
}

async function marketRefresh() {
  if (market.loading) return;
  market.loading = true;
  market.error = "";
  try {
    const { data, error } = await fmCloud.socialClient().rpc("fm_mercado_listar");
    if (error) throw error;
    market.rows = Array.isArray(data) ? data : [];
  } catch (error) {
    market.rows = [];
    market.error = /schema cache|could not find the function/i.test(error.message || "")
      ? "O Mercado Negro ainda não está disponível no servidor."
      : "Não foi possível carregar os anúncios. Tente atualizar.";
  } finally {
    market.loading = false;
  }
}

function openMarket() {
  if (!game.hub || !fmCloud.isActive()) return;
  game.menu = "market";
  game.clicks = [];
  market.tab = "comprar";
  market.query = "";
  market.searching = false;
  market.browseAll = false;
  market.filter = "all";
  market.filterOpen = false;
  market.page = 0;
  market.confirm = null;
  market.aviso = null;
  market.seller = null;
  marketRefresh();
}

window.fmClanWalletBalance = () => Math.max(0, Math.floor(game?.money || 0));
window.fmDonateClanWallet = async (amount, operation) => {
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("Informe um valor inteiro positivo.");
  if (game.marketBusy || game.updateSaving) throw new Error("Aguarde a operação em andamento.");
  const balance = window.fmClanWalletBalance();
  if (amount > balance) throw new Error("Saldo insuficiente na mochila.");
  const saved = checkpoint("Doação ao clã");
  game.marketBusy = true;
  try {
    if (!await saved) throw new Error("Salve a partida antes de doar.");
    return await fmCloud.clanDonation(amount, operation, confirmed => {
      game.money = confirmed + (game.money - balance);
      save.run.g.money = game.money;
    });
  } finally {
    game.marketBusy = false;
  }
};
window.fmMoveClanVault=async(args, expected)=>{
 if(args.p_acao==="depositar"&&JSON.stringify((args.p_origem==="bag"?player.bag:player.pack)?.[args.p_pos])!==JSON.stringify(expected)){const current=(args.p_origem==="bag"?player.bag:player.pack)?.[args.p_pos];if(!current||Object.keys(expected||{}).some(key=>JSON.stringify(current[key])!==JSON.stringify(expected[key])))throw new Error("O item da mochila mudou. Reabra o baú.");}
 if(!game?.hub||game.marketBusy)throw new Error("Use o Baú do Clã na base.");
 if(args.p_acao==="retirar"&&(packUsed()>=packCapacity()||(args.p_origem==="bag"&&player.bag.length>=8)))throw new Error("Mochila cheia.");
 const saved=checkpoint("Baú do Clã");
 game.marketBusy=true;
 try{
  if(!await saved)throw new Error("Não foi possível salvar antes da transferência.");
  return await fmCloud.clanVaultMove(args,data=>{
   player.pack=data.pack;
   player.bag=data.bag;
   save.run.p.pack=data.pack;
   save.run.p.bag=data.bag;
  });
 }finally{game.marketBusy=false;}
};
window.fmClanVaultIcon = (canvas, item, origin) => {
  const entry = origin === "bag" || (!item.kind && IMP[item.id])
    ? {type:"implant", item} : fmStashStoredEntry(item);
  if (!entry?.item || (entry.type === "implant" && !IMP[item.id])) return;
  const previous = ctx;
  try {
    ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    fmStashIcon(entry, 0, 0, canvas.width, canvas.height);
  } finally { ctx = previous; }
};
window.fmClanVaultItemName=(item,origin)=>(origin==="bag" || item.kind==="implant" || (!item.kind && IMP[item.id]))?(IMP[item.id]?.name||item.id):item.kind==="weapon"?(WDEF[item.id]?.name||item.id):item.kind==="vest"?(VESTS[item.id]?.name||item.id):(MATS[item.id]?.name||item.id);
async function marketTrade(acao, args) {
  if (game.menu !== "market" || !game.hub || game.marketBusy || market.error) return;
  if (acao === "listar" &&
      !marketInventory().some(row => row.local === args.local_item && row.index === args.posicao)) return;
  market.confirm = null;
  const saved = checkpoint("Mercado Negro");
  game.marketBusy = true;
  try {
    if (!await saved) return;
    const result = await fmCloud.marketAction({
      acao, anuncio: null, local_item: null, posicao: null, preco: null, ...args
    });
    save.run = result.run;
    const p = result.run.p;
    player.pack = p.pack;
    player.slots = p.slots;
    player.reserve = p.reserve;
    player.bag = p.bag;
    player.food = p.food;
    player.foodQ = p.foodQ;
    for (const kind of Object.keys(MARKET_SUPPLIES)) player[kind] = p[kind];
    save.vault = result.vault;
    save.vestsOwned = result.vestsOwned;
    save.vestDur = result.vestDur;
    save.vestUpgrades = result.vestUpgrades;
    if (!player.slots[player.cur]) {
      player.cur = Math.max(0, player.slots.findIndex(Boolean));
      player.reloading = 0;
    }
    const antesMercado = game.money;
    game.money = result.run.g.money;
    logMoney("Mercado Negro", acao, game.money - antesMercado);
    if (Number.isFinite(Number(result.credits))) save.credits = Number(result.credits);
    toast({ listar: "Anúncio publicado.", comprar: "Item entregue na mochila.", cancelar: "Item devolvido à mochila.", receber: "Dinheiro recebido." }[acao]);
  } catch (error) {
    toast(error.message || "Operação indisponível.");
  } finally {
    game.marketBusy = false;
    marketRefresh();
  }
}

// valores de referência para quem anuncia: preço na Loja (créditos contam a $CREDIT_PRICE) e quanto o Ferro Velho paga
function marketRefPrices(item) {
  const q = Number(item.qty) || 1, R = { shop: 0, scrap: 0, shopTxt: "" };
  try {
    if (item.kind === "weapon" && WDEF[item.id]) {
      const d = WDEF[item.id];
      R.scrap = d.noTrade ? 0 : weaponSellPrice(item);
      if (d.shop) R.shop = d.shop;
      else if (SHOP_WEAPONS.includes(d)) R.shop = d.price;
      else if (d.credits) { R.shop = d.credits * CREDIT_PRICE; R.shopTxt = `${d.credits.toLocaleString("pt-BR")} créditos`; }
    } else if (item.kind === "implant" && IMP[item.id]) {
      const im = IMP[item.id];
      R.scrap = implantSellPrice(item);
      if (im.price > 0 && !im.kitOnly && !im.craftOnly) { R.shop = im.price * CREDIT_PRICE; R.shopTxt = `${im.price.toLocaleString("pt-BR")} créditos`; }
    } else if (item.kind === "vest" && VESTS[item.id]) {
      const v = VESTS[item.id];
      R.scrap = vestSellPrice(item.id, item.dur ?? 100, item.upgrades);
      if (v.price) R.shop = v.price;
      else if (v.credits) { R.shop = v.credits * CREDIT_PRICE; R.shopTxt = `${v.credits.toLocaleString("pt-BR")} créditos`; }
    } else if (item.kind === "mat" && MATS[item.id]) {
      R.scrap = item.id === "reset_stats" ? 0 : matSellPrice(item.id) * q;
      if (MATS[item.id].price) R.shop = MATS[item.id].price * q;
    } else if (item.kind === "ammo" && AMMO[item.id]) {
      R.scrap = Math.round(ammoSellPrice(item.id) * q);
      R.shop = Math.round(ammoPackPrice(item.id) / AMMO_PACK_SIZE * q);
    } else if (item.kind === "food" && JUNK_CONS[item.id]) R.scrap = JUNK_CONS[item.id] * q;
    else if (JUNK_CONS[item.kind]) R.scrap = JUNK_CONS[item.kind] * q;
  } catch (e) { /* item sem referência */ }
  R.shop = Math.round(R.shop || 0); R.scrap = Math.round(R.scrap || 0);
  return R;
}
function marketRefText(item) {
  const R = marketRefPrices(item), parts = [];
  if (R.shop) parts.push(`Loja: ${bankMoney(R.shop)}${R.shopTxt ? ` (${R.shopTxt})` : ""}`);
  if (R.scrap) parts.push(`Ferro Velho: ${bankMoney(R.scrap)}`);
  return parts.join(" · ");
}
// avisos antes de publicar: abaixo do preço da Loja e/ou abaixo do Ferro Velho (aí vender no Ferro Velho rende mais)
function marketPriceWarnings(item, price) {
  const R = marketRefPrices(item), w = [];
  if (R.scrap && price < R.scrap) w.push(`Abaixo do Ferro Velho (${bankMoney(R.scrap)}): vender no Ferro Velho rende mais.`);
  if (R.shop && price < R.shop) w.push(`Abaixo do preço da Loja (${bankMoney(R.shop)}${R.shopTxt ? " = " + R.shopTxt : ""}).`);
  return w;
}
function marketAskQuantity(row) {
  row = { ...row, item: structuredClone(row.item) };
  const max = row.item.qty;
  if (!Number.isInteger(max) || max <= 1) {
    marketAskPrice(row, max === 1 ? 1 : undefined);
    return;
  }
  game.input = {
    mode: "market", unit: "", text: "", label: `Quantas unidades anunciar? (1 a ${max})`,
    fn(qty) {
      if (!Number.isInteger(qty) || qty < 1 || qty > max) {
        toast(`Escolha uma quantidade de 1 a ${max}.`);
        marketAskQuantity(row);
        return;
      }
      marketAskPrice(row, qty);
    }
  };
}
function marketListOffer(row, price, qty) {
  const current = marketInventory().find(item => item.local === row.local && item.index === row.index);
  if (!current || JSON.stringify(current.item) !== JSON.stringify(row.item)) {
    toast("O item mudou. Selecione-o novamente.");
    return;
  }
  const args = { local_item: row.local, posicao: row.index, preco: price };
  if (qty != null) args.unidades = qty;
  marketTrade("listar", args);
}
function marketAskPrice(row, qty) {
  const item = qty == null ? row.item : { ...row.item, qty };
  game.input = {
    mode: "market", text: "", label: marketItemName(item), ref: marketRefText(item), refItem: item,
    fn(price) {
      if (!Number.isInteger(price) || price < 1 || price > MARKET_MAX_PRICE) {
        toast(`Digite um preço entre $1 e ${bankMoney(MARKET_MAX_PRICE)}.`);
        return;
      }
      const avisos = marketPriceWarnings(item, price);
      if (avisos.length) {
        market.aviso = { row, item, price, qty, avisos };
        return;
      }
      marketListOffer(row, price, qty);
    }
  };
}

function drawMarket() {
  menuFrame("Mercado Negro", `Dinheiro na mochila · ${bankMoney(game.money)}`, "natal-mercado");
  const locked = game.marketBusy || !!game.input || !!market.confirm || !!market.aviso || !!market.seller;
  const tabs = [["comprar", "Comprar"], ["vender", "Anunciar"], ["meus", "Meus anúncios"]];
  tabs.forEach(([key, label], i) => btn(60 + i * 132, 84, 122, 34, label, () => {
    market.tab = key;
    market.searching = false;
    market.query = "";
    market.filter = "all";
    market.browseAll = false;
    market.page = 0;
  }, market.tab === key, locked));
  btn(W - 300, 84, 118, 34, "Atualizar", marketRefresh, false, locked || market.loading);
  btn(W - 170, 84, 110, 34, "Voltar", () => { game.menu = null; }, false, locked);

  const selected = MARKET_FILTERS.findIndex(([key]) => key === market.filter);
  btn(60, 127, 230, 32, "Categoria · " + MARKET_FILTERS[selected][1] + " ▾", () => {
    market.searching = false;
    market.filterOpen = true;
    market.filterOffset = Math.min(selected, MARKET_FILTERS.length - MARKET_VISIBLE);
  }, false, locked);
  const searchX = 302, searchWidth = W - 362;
  rowBox(searchX, 127, searchWidth, 32, false, market.searching ? "#ffd96a" : null);
  const caret = market.searching && Math.floor(performance.now() / 450) % 2 ? "|" : "";
  txt(market.query || market.searching ? market.query + caret : "Buscar por nome do item ou vendedor",
    searchX + 11, 148, 14, market.query || market.searching ? "#f2eedc" : "#b6ad96", "left", false, searchWidth - 54);
  if (!locked) regClick(searchX, 127, searchWidth, 32, () => { market.searching = true; market.filterOpen = false; });
  if (market.query) btn(W - 98, 129, 34, 27, "×", () => { market.query = ""; market.page = 0; }, false, locked);
  const entries = marketEntries();
  const pageSize = 6;
  const last = Math.max(0, Math.ceil(entries.length / pageSize) - 1);
  market.page = Math.min(market.page, last);
  const status = market.error || (market.loading ? "Carregando anúncios…" : "");
  if (status) txt(status, W / 2, 201, 14, "#ffd96a", "center");
  if (!entries.length && !status) {
    const prompt = market.tab === "comprar" && !market.query.trim() && market.filter === "all" && !market.browseAll;
    txt(prompt ? "Digite um nome ou selecione uma categoria para ver anúncios." : market.tab === "vender"
      ? "Nenhum item do inventário disponível para anunciar." : "Nenhum anúncio encontrado.",
      W / 2, 230, 16, "#c9c4ad", "center");
  }
  entries.slice(market.page * pageSize, (market.page + 1) * pageSize).forEach((row, i) => {
    const y = 212 + i * 44;
    const published = market.tab !== "vender";
    ctx.save();
    ctx.fillStyle = "rgba(15,17,13,.90)";
    rr(60, y, W - 120, 40, 6);
    ctx.fill();
    ctx.strokeStyle = "#b78c4a";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    const condition = row.item.kind === "vest" ? vestDurDisplay(row.item.id, row.item.dur ?? 100) : null;
    txt(marketItemName(row.item), 78, y + 25, 15, marketItemTextColor(row.item, condition?.color || "#f2eedc"), "left", true, published ? W / 2 - 160 : W - 390);
    if (published) {
      const x = W / 2 - 64, canInspect = !!(marketSellerName(row) && row.id) && !locked && !market.filterOpen;
      const hover = canInspect && mouse.x >= x && mouse.x <= x + 156 && mouse.y >= y + 5 && mouse.y <= y + 35;
      txt(marketSellerName(row) || "—", W / 2 + 14, y + 25, 14, hover ? "#ffd96a" : "#c6bda4", "center", true, 156);
      if (canInspect) regClick(x, y + 5, 156, 30, () => { market.seller = { row, busy: false, status: "" }; });
    }
    if (row.price) txt(bankMoney(row.price), W - 214, y + 25, 15, "#aad279", "right", true);
    const action = market.tab === "vender" ? "" : !row.meu ? "comprar" : row.state === "sold" ? "receber" : "cancelar";
    const label = { comprar: "Comprar", receber: "Receber", cancelar: "Cancelar" }[action] || "Definir preço";
    btn(W - 194, y + 5, 122, 30, label, () => {
      if (!action) marketAskQuantity(row);
      else market.confirm = { action, label, row };
    }, true, locked || !!status);
  });
  btn(60, 492, 105, 32, "Anterior", () => market.page--, false, locked || market.page === 0);
  btn(W - 165, 492, 105, 32, "Próxima", () => market.page++, false, locked || market.page === last);
  txt(`Página ${market.page + 1} de ${last + 1}`, W / 2, 514, 13, "#c9c4ad", "center");

  if (game.marketBusy) txt("Processando operação…", W / 2, 550, 14, "#ffd96a", "center");
  if (market.filterOpen) {
    drawMarketDropdown();
    return;
  }
  if (market.seller) { drawMarketSeller(); return; }
  if (!game.input && !market.confirm && !market.aviso) return;
  ctx.fillStyle = "rgba(7,7,5,0.9)";
  if (market.aviso && !game.input) {
    const { row, item, price, qty, avisos } = market.aviso;
    const by = 258 + avisos.length * 22 + 10;
    ctx.fillRect(W / 2 - 250, 176, 500, by + 33 + 18 - 176);
    txt("Atenção: preço baixo", W / 2, 204, 18, "#ff8a5a", "center", true);
    txt(`${marketItemName(item)} · ${bankMoney(price)}`, W / 2, 230, 15, marketItemTextColor(item, "#f2eedc"), "center", true, 460);
    avisos.forEach((a, i) => txt(a, W / 2, 258 + i * 22, 14, i === 0 ? "#ffb08a" : "#e5d9a8", "center", false, 470));
    btn(W / 2 - 235, by, 140, 33, "Mudar preço", () => { market.aviso = null; marketAskPrice(row, qty); });
    btn(W / 2 - 85, by, 110, 33, "Voltar", () => { market.aviso = null; });
    btn(W / 2 + 35, by, 200, 33, "Anunciar mesmo assim", () => {
      market.aviso = null;
      marketListOffer(row, price, qty);
    }, true);
    return;
  }
  ctx.fillRect(W / 2 - 210, 196, 420, game.input && game.input.ref ? 190 : 170);
  if (game.input) {
    txt(game.input.label, W / 2, 231, 16, "#f2eedc", "center", true, 375);
    txt(game.input.unit === "" ? `Quantidade · ${game.input.text || "0"}` : `Preço em dinheiro · $${game.input.text || "0"}`, W / 2, 275, 21, "#ffd96a", "center");
    if (game.input.ref) {
      const v = Number(game.input.text) || 0, baixo = v > 0 && marketPriceWarnings(game.input.refItem, v).length > 0;
      txt(game.input.ref, W / 2, 372, 12, baixo ? "#ff8a5a" : "#9c977f", "center", false, 400);
    }
    btn(W / 2 - 155, 310, 140, 33, "Voltar", () => { game.input = null; });
    btn(W / 2 + 15, 310, 140, 33, game.input.unit === "" ? "Continuar (Enter)" : "Anunciar (Enter)", () => inputKey("enter"), true);
  } else {
    const { action, label, row } = market.confirm;
    txt(`${label} · ${marketItemName(row.item)}`, W / 2, 235, 16, marketItemTextColor(row.item, "#f2eedc"), "center", true, 375);
    if (action === "comprar" && row.vendedor)
      txt("Anunciado por " + row.vendedor, W / 2, 254, 12, "#c6bda4", "center", false, 375);
    txt(bankMoney(row.price), W / 2, 275, 21, "#ffd96a", "center");
    btn(W / 2 - 155, 310, 140, 33, "Voltar", () => { market.confirm = null; });
    btn(W / 2 + 15, 310, 140, 33, "Confirmar", () => marketTrade(action, { anuncio: row.id }), true);
  }
}

function drawMarketSeller() {
  const seller = market.seller, { row } = seller, x = W / 2 - 255, y = 220;
  ctx.fillStyle = "rgba(7,7,5,0.68)"; ctx.fillRect(0, 0, W, H);
  regClick(0, 0, W, H, () => { market.seller = null; });
  uiPanel(x, y, 510, seller.status ? 151 : 127, 9);
  txt(marketSellerName(row), W / 2, y + 37, 19, "#f2eedc", "center", true, 466);
  btn(x + 22, y + 63, 218, 36, "Inspecionar jogador", () => {
    market.seller = null;
    openPlayerInspection(row.id, row.vendedor);
  }, true);
  btn(x + 250, y + 63, 120, 36, seller.busy ? "Enviando…" : "Adicionar", async () => {
    seller.busy = true;
    try { seller.status = await fmSocial.addFriend(row.vendedor); }
    finally { seller.busy = false; }
  }, false, row.meu || seller.busy);
  btn(x + 380, y + 63, 108, 36, "Voltar", () => { market.seller = null; });
  if (seller.status) txt(seller.status, W / 2, y + 128, 13, "#ffd96a", "center", false, 466);
}

const MARKET_VISIBLE = 5;

function drawMarketDropdown() {
  const x = 60, y = 162, width = 230, row = 32;
  regClick(0, 0, W, H, () => { market.filterOpen = false; });
  ctx.fillStyle = UI_GLASS ? "rgba(22,21,16,0.94)" : "#211f19";
  ctx.fillRect(x, y, width, row * MARKET_VISIBLE);
  MARKET_FILTERS.slice(market.filterOffset, market.filterOffset + MARKET_VISIBLE).forEach(([key, label], i) => {
    btn(x, y + i * row, width - 8, row, label, () => {
      market.filter = key;
      market.browseAll = key === "all";
      market.page = 0;
      market.filterOpen = false;
    }, market.filter === key);
  });
  const unit = row * MARKET_VISIBLE / MARKET_FILTERS.length;
  ctx.fillStyle = "#baa46c";
  ctx.fillRect(x + width - 6, y + market.filterOffset * unit, 4, MARKET_VISIBLE * unit);
}

const saleMailState = { rows: [], next: 0, busy: false, loaded: false, error: false };
window.addEventListener("fm-sales", ({ detail }) => {
  const extra = detail.total - (Number(save.saleTotal) || 0);
  save.bank += extra; if (extra > 0) logMoney("Mercado Negro", "venda recebida", extra);
  save.saleTotal = detail.total;
  if (extra > 0) toast("Mercado Negro · venda creditada no banco: " + bankMoney(extra));
  saleMailState.rows = detail.rows;
  saleMailState.loaded = true;
  saleMailState.error = false;
});
function pollSaleMail() {
  if (!fmCloud.isActive() || saleMailState.busy || Date.now() < saleMailState.next) return;
  saleMailState.busy = true;
  saleMailState.next = Date.now() + 15000;
  fmCloud.saleMail().catch(() => { saleMailState.error = true; }).finally(() => { saleMailState.busy = false; });
}
function saleMailEmpty() {
  if (saleMailState.error) return "Correio indisponível";
  return saleMailState.loaded ? "Nenhuma venda registrada" : "Buscando vendas…";
}
function drawSaleMail() {
  pollSaleMail();
  menuFrame("Caixa de correio", "Vendas e convites de Clã");
  btn(W - 350, 74, 174, 32, "Convites de Clã", () => {
    if (!window.fmOpenClanMail?.()) toast("Correio do Clã indisponível.");
  });
  btn(W - 158, 74, 100, 32, "Voltar", () => { game.menu = null; });
  if (!saleMailState.rows.length) txt(saleMailEmpty(), W / 2, 225, 16, "#c9c4ad", "center");
  saleMailState.rows.forEach((row, i) => {
    const y = 139 + 39 * i;
    txt(marketItemName(row.item) + " vendido", 55, y, 15, marketItemTextColor(row.item, "#eee5cb"), "left", true, 355);
    txt(bankMoney(row.price) + " no banco", 440, y, 14, "#a5c481", "left");
    txt(new Date(row.sold_at).toLocaleString("pt-BR"), W - 60, y, 12, "#b6af9a", "right");
  });
}
function drawSaleStatement() {
  pollSaleMail();
  const x = W - 202, y = 364;
  ctx.fillStyle = "rgba(15,14,11,0.88)";
  ctx.fillRect(x, y, 188, 186);
  txt("Últimas 10 vendas", x + 9, y + 18, 13, "#dec180", "left", true);
  if (!saleMailState.rows.length) txt(saleMailEmpty(), x + 9, y + 45, 11, "#b6af9a", "left");
  saleMailState.rows.forEach((row, i) => {
    const line = y + 38 + 15 * i;
    txt(marketItemName(row.item), x + 9, line, 11, marketItemTextColor(row.item, "#e4ddcd"), "left", false, 98);
    txt("+" + bankMoney(row.price), x + 180, line, 11, "#a5c481", "right", true, 72);
  });
}
