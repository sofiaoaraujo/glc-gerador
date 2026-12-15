// Folheto nº 2: a derivação passo a passo (tarefa 12).
//
// Tudo vem de res.passos (e de res.regras, para mostrar a regra de um
// "expandir"). A página não lê a gramática nem simula o autômato: cada passo
// já traz a pilha (topo primeiro), a forma sentencial e a saída daquele
// momento. O "antes" de um passo é simplesmente o passo anterior da lista.
//
// Uso (em app.js): Derivacao.mostrar(res) depois de cada resposta,
// Derivacao.esconder() quando não houver resposta.

window.Derivacao = (() => {
  const $ = (id) => document.getElementById(id);
  const sec = $("derivacao");
  const el = {
    div: $("der-div"),
    vazio: $("der-vazio"),
    vazioMsg: $("der-vazio-msg"),
    corpo: $("der-corpo"),
    inicio: $("der-inicio"),
    ant: $("der-ant"),
    tocar: $("der-tocar"),
    prox: $("der-prox"),
    fim: $("der-fim"),
    vel: $("der-vel"),
    livro: $("der-livro"),
    slider: $("der-slider"),
    contador: $("der-contador"),
    num: $("der-num"),
    acao: $("der-acao"),
    desc: $("der-desc"),
    status: $("der-status"),
    detalhe: $("der-detalhe"),
    parcial: $("der-parcial"),
    fsAntes: $("der-fs-antes"),
    fsDepois: $("der-fs-depois"),
    pilhaAntes: $("der-pilha-antes"),
    pilhaDepois: $("der-pilha-depois"),
    saida: $("der-saida"),
  };

  // Frase curta para cada ação, usada quando o passo não traz "descricao".
  const ACOES = {
    inicio: "empilha o fundo $ e o símbolo inicial",
    expandir: "tira o não-terminal do topo e empilha o corpo da regra",
    emitir: "tira o terminal do topo e escreve na saída",
    fim: "desempilha $: derivação completa",
  };
  const CORES = ["var(--am)", "var(--ro)", "var(--az)", "var(--ve)"];

  let res = null;
  let passos = []; // res.passos, como veio
  let lista = []; // índices em `passos` visíveis (todos ou só os expandir)
  let pos = 0; // posição atual em `lista`
  let regras = new Map(); // id -> regra
  let timer = null;

  // ---------- símbolos (folhetinhos) ----------

  // Mesma cor para o mesmo não-terminal em todo lugar (pilha, forma, regra).
  function corDe(nome) {
    let h = 0;
    for (const c of nome) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return CORES[h % CORES.length];
  }

  // Terminal com as quebras de linha visíveis (↵), cortado se for longo.
  function textoTerminal(t, max = 28) {
    const v = t.replace(/\n/g, "↵");
    return "“" + (v.length > max ? v.slice(0, max - 1) + "…" : v) + "”";
  }

  function oculto(texto) {
    const s = document.createElement("span");
    s.className = "so-leitor";
    s.textContent = texto;
    return s;
  }

  // marca: "alvo" (campo no do passo), "novo" (acabou de entrar) ou "emitido".
  function simbolo(sim, { marca = null, k = 0, curto = true, max: maxPedido = null } = {}) {
    const max = maxPedido ?? (marca === "emitido" ? 14 : curto ? 28 : Infinity);
    const c = document.createElement("span");
    c.className = "sim";
    if (sim.fundo) {
      c.classList.add("fundo");
      c.textContent = "$";
      c.title = "fundo da pilha";
    } else if (sim.eps) {
      c.classList.add("t");
      c.textContent = "ε";
    } else if ("nt" in sim) {
      c.classList.add("nt");
      c.style.setProperty("--cs", corDe(sim.nt));
      c.textContent = "<" + sim.nt + ">";
    } else {
      c.classList.add("t");
      c.textContent = textoTerminal(sim.t, max);
      c.title = sim.t;
    }
    if (sim.no !== undefined && sim.no !== null) {
      c.dataset.no = sim.no;
      const id = document.createElement("small");
      id.className = "id";
      id.textContent = sim.no;
      id.title = "nó " + sim.no + " da árvore";
      c.append(id);
    }
    // Só o papel inclina; o ângulo alterna para parecer uma pilha de folhetos.
    c.style.setProperty("--r", [-0.8, 0.5, -0.3, 0.9][k % 4] + "deg");
    if (marca) {
      c.classList.add(marca);
      c.append(oculto({ alvo: " (símbolo deste passo)", novo: " (novo)", emitido: " (já emitido)" }[marca]));
    }
    return c;
  }

  function vazio(texto) {
    const s = document.createElement("span");
    s.className = "vazia";
    s.textContent = texto;
    return s;
  }

  // ---------- forma sentencial e pilha ----------

  // ids dos nós que estão na pilha do passo `depois` e não estavam no `antes`.
  function novos(antes, depois) {
    const tinha = new Set((antes?.pilha ?? []).map((s) => s.no));
    return new Set(depois.pilha.filter((s) => s.no !== undefined && !tinha.has(s.no)).map((s) => s.no));
  }

  // Invariante do contrato: forma sentencial = terminais emitidos + pilha sem o fundo.
  // Então os primeiros (forma.length - pilha sem fundo) símbolos já saíram.
  function quantosEmitidos(p) {
    const naPilha = p.pilha.filter((s) => !s.fundo).length;
    return Math.max(0, p.forma_sentencial.length - naPilha);
  }

  function desenharForma(alvo, p, { destaque = null, marcados = new Set() } = {}) {
    alvo.replaceChildren();
    if (!p) {
      alvo.append(vazio("(nada ainda)"));
      return;
    }
    const forma = p.forma_sentencial ?? [];
    if (!forma.length) {
      alvo.append(vazio("ε (vazia)"));
      return;
    }
    const emit = quantosEmitidos(p);
    forma.forEach((s, i) => {
      if (i === emit && emit > 0) {
        const barra = document.createElement("span");
        barra.className = "corte";
        barra.title = "à esquerda: já emitido · à direita: ainda na pilha";
        barra.setAttribute("aria-hidden", "true");
        alvo.append(barra);
      }
      let marca = null;
      if (destaque !== null && s.no === destaque) marca = "alvo";
      else if (marcados.has(s.no)) marca = "novo";
      else if (i < emit) marca = "emitido";
      alvo.append(simbolo(s, { marca, k: i }));
    });
  }

  function desenharPilha(alvo, p, { destaque = null, fundo = false, marcados = new Set() } = {}) {
    alvo.replaceChildren();
    const pilha = p?.pilha ?? [];
    const altura = pilha.filter((s) => !s.fundo).length;
    alvo.dataset.altura = !pilha.length ? "" : altura === 0 ? "só o fundo $" : `${altura} ${altura === 1 ? "símbolo" : "símbolos"} acima do $` + (marcados.size ? " · ▌ entrou agora" : "");
    if (!pilha.length) {
      const li = document.createElement("li");
      li.append(vazio("(vazia)"));
      alvo.append(li);
      return;
    }
    // Pilha muito alta (derivações parciais grandes): mostra o topo e o
    // fundo $, e resume o meio numa linha só, para a tela não virar um rolo.
    const TOPO_VISIVEL = 12;
    const corta = pilha.length > TOPO_VISIVEL + 8;
    pilha.forEach((s, i) => {
      if (corta && i >= TOPO_VISIVEL && i < pilha.length - 1) {
        if (i === TOPO_VISIVEL) {
          const li = document.createElement("li");
          li.className = "pilha-resumo";
          const escondidos = pilha.length - 1 - TOPO_VISIVEL;
          li.textContent = `… mais ${escondidos} símbolos até o fundo …`;
          alvo.append(li);
        }
        return;
      }
      const li = document.createElement("li");
      let marca = null;
      if ((destaque !== null && s.no === destaque) || (fundo && s.fundo)) marca = "alvo";
      else if (marcados.has(s.no)) marca = "novo";
      li.append(simbolo(s, { marca, k: i }));
      if (i === 0) li.append(Object.assign(document.createElement("span"), { className: "lab topo", textContent: "topo" }));
      alvo.append(li);
    });
  }

  // ---------- detalhe do passo ----------

  function numero(nome, valor) {
    const d = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = nome;
    const dd = document.createElement("dd");
    dd.textContent = valor;
    d.append(dt, dd);
    return d;
  }

  const fmtPct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });

  function desenharDetalhe(p) {
    el.detalhe.replaceChildren();
    const nums = document.createElement("dl");
    nums.className = "numeros";

    if (p.acao === "expandir") {
      const r = regras.get(p.regra);
      const bloco = document.createElement("div");
      bloco.className = "regra";
      const rot = document.createElement("span");
      rot.className = "lab";
      rot.textContent = "Regra usada";
      const linha = document.createElement("div");
      linha.className = "regra-linha";
      if (r) {
        linha.append(simbolo({ nt: r.cabeca }), Object.assign(document.createElement("span"), { className: "seta-regra", textContent: "→" }));
        if (!r.corpo.length) linha.append(simbolo({ eps: true }));
        r.corpo.forEach((s, i) => linha.append(simbolo(s, { k: i + 1 })));
        const meta = document.createElement("p");
        meta.className = "regra-meta";
        meta.textContent = `regra ${r.id} · alternativa ${r.alternativa} de <${r.cabeca}> · peso ${r.peso} · linha ${r.linha} da gramática`;
        bloco.append(rot, linha, meta);
      } else {
        linha.textContent = `regra ${p.regra} (não veio em res.regras)`;
        bloco.append(rot, linha);
      }
      el.detalhe.append(bloco);
      if (typeof p.probabilidade === "number") nums.append(numero("Probabilidade", fmtPct.format(p.probabilidade)));
      if (p.profundidade !== undefined) nums.append(numero("Profundidade", p.profundidade));
      if (p.no !== undefined) nums.append(numero("Nó expandido", p.no));
    } else if (p.acao === "emitir") {
      const bloco = document.createElement("div");
      bloco.className = "regra";
      const rot = document.createElement("span");
      rot.className = "lab";
      rot.textContent = "Terminal emitido";
      const pre = document.createElement("pre");
      pre.className = "terminal";
      pre.textContent = p.terminal ?? "";
      bloco.append(rot, pre);
      el.detalhe.append(bloco);
      if (p.profundidade !== undefined) nums.append(numero("Profundidade", p.profundidade));
      if (p.no !== undefined) nums.append(numero("Nó emitido", p.no));
    }
    if (nums.children.length) el.detalhe.append(nums);
  }

  // Mostra a saída do passo; o pedaço que este passo acrescentou fica marcado.
  function desenharSaida(p, antes) {
    el.saida.replaceChildren();
    const agora = p.saida ?? "";
    const velha = antes?.saida ?? "";
    if (!agora) {
      el.saida.append(vazio("(nada escrito ainda)"));
      return;
    }
    if (agora !== velha && agora.startsWith(velha)) {
      const mark = document.createElement("mark");
      mark.textContent = agora.slice(velha.length);
      el.saida.append(velha, mark);
    } else {
      el.saida.append(agora);
    }
  }

  function desenharParcial(ultimo) {
    const mostrar = res?.parcial && ultimo;
    el.parcial.hidden = !mostrar;
    if (!mostrar) return;
    const codigo = res.erro?.codigo ?? "ERRO";
    el.parcial.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = "Derivação parcial";
    const t = document.createElement("p");
    t.textContent = `O motor parou depois deste passo (${codigo}). Os passos acima são os que ele chegou a dar; não há passo fim.`;
    el.parcial.append(h, t);
  }

  // ---------- navegação ----------

  function desenhar() {
    const i = lista[pos];
    const p = passos[i];
    const antes = i > 0 ? passos[i - 1] : null;
    const ultimo = pos === lista.length - 1;

    el.slider.max = String(lista.length - 1);
    el.slider.value = String(pos);
    const rotulo = `Passo ${p.n} · ${pos + 1} de ${lista.length}${el.livro.getAttribute("aria-pressed") === "true" ? " expansões" : ""}`;
    el.contador.textContent = rotulo;
    el.slider.setAttribute("aria-valuetext", rotulo + ", " + p.acao);

    el.num.textContent = "Passo " + p.n;
    el.acao.textContent = p.acao;
    el.acao.dataset.acao = p.acao;
    el.desc.textContent = p.descricao ?? ACOES[p.acao] ?? "";
    // Durante a animação o leitor de tela não precisa ouvir cada passo.
    el.status.textContent = timer ? "" : `Passo ${p.n}: ${p.acao}.`;

    desenharDetalhe(p);
    desenharParcial(ultimo);

    const destaque = p.no ?? null;
    const marcados = novos(antes, p);
    desenharForma(el.fsAntes, antes, { destaque });
    desenharForma(el.fsDepois, p, {
      destaque: p.acao === "emitir" ? destaque : null,
      marcados,
    });
    desenharPilha(el.pilhaAntes, antes, { destaque, fundo: p.acao === "fim" });
    desenharPilha(el.pilhaDepois, p, { marcados });
    desenharSaida(p, antes);

    el.inicio.disabled = el.ant.disabled = pos === 0;
    el.fim.disabled = el.prox.disabled = ultimo;

    // Avisa a árvore (folheto nº 3) qual passo está na tela.
    document.dispatchEvent(new CustomEvent("derivacao:passo", { detail: { n: p.n, no: p.no ?? null, acao: p.acao } }));
  }

  function irPara(nova) {
    pos = Math.max(0, Math.min(lista.length - 1, nova));
    desenhar();
  }

  function parar() {
    if (timer) clearInterval(timer);
    timer = null;
    el.tocar.setAttribute("aria-pressed", "false");
    el.tocar.textContent = "▶ Tocar";
  }

  function tocar() {
    if (timer) return parar();
    if (pos === lista.length - 1) irPara(0);
    el.tocar.setAttribute("aria-pressed", "true");
    el.tocar.textContent = "‖ Pausar";
    timer = setInterval(() => {
      if (pos >= lista.length - 1) {
        parar();
        desenhar(); // anuncia o último passo
        return;
      }
      irPara(pos + 1);
    }, Number(el.vel.value));
  }

  function montarLista() {
    const livro = el.livro.getAttribute("aria-pressed") === "true";
    const atual = lista.length ? lista[pos] : 0;
    lista = passos.map((_, i) => i).filter((i) => !livro || passos[i].acao === "expandir");
    if (!lista.length) lista = passos.map((_, i) => i); // sem expansões: mostra tudo
    // Fica no passo mais próximo do que estava na tela.
    const k = lista.findIndex((i) => i >= atual);
    pos = k === -1 ? lista.length - 1 : k;
  }

  el.inicio.addEventListener("click", () => irPara(0));
  el.ant.addEventListener("click", () => irPara(pos - 1));
  el.prox.addEventListener("click", () => irPara(pos + 1));
  el.fim.addEventListener("click", () => irPara(lista.length - 1));
  el.tocar.addEventListener("click", tocar);
  el.slider.addEventListener("input", () => irPara(Number(el.slider.value)));
  el.vel.addEventListener("change", () => {
    if (timer) {
      parar();
      tocar();
    }
  });
  el.livro.addEventListener("click", () => {
    const liga = el.livro.getAttribute("aria-pressed") !== "true";
    el.livro.setAttribute("aria-pressed", String(liga));
    montarLista();
    desenhar();
  });

  // Setas, Home e End dentro do folheto (o slider já trata as próprias teclas).
  sec.addEventListener("keydown", (ev) => {
    if (!passos.length || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.target.matches("input, select, textarea")) return;
    const mapa = { ArrowLeft: pos - 1, ArrowRight: pos + 1, Home: 0, End: lista.length - 1 };
    if (!(ev.key in mapa)) return;
    ev.preventDefault();
    irPara(mapa[ev.key]);
  });

  // Passar o mouse num símbolo acende todos os que têm o mesmo nó,
  // aqui e na árvore.
  function parear(ev, liga) {
    const s = ev.target.closest?.("#derivacao [data-no], #arvore [data-no]");
    if (!s) return;
    document.querySelectorAll(`#derivacao [data-no="${CSS.escape(s.dataset.no)}"], #arvore [data-no="${CSS.escape(s.dataset.no)}"]`)
      .forEach((x) => x.classList.toggle("par", liga));
  }
  document.addEventListener("mouseover", (ev) => parear(ev, true));
  document.addEventListener("mouseout", (ev) => parear(ev, false));

  // ---------- API ----------

  function esconder() {
    parar();
    sec.hidden = true;
    el.div.hidden = true;
  }

  function mostrar(resposta) {
    parar();
    res = resposta;
    passos = Array.isArray(res?.passos) ? res.passos : [];
    regras = new Map((res?.regras ?? []).map((r) => [r.id, r]));
    // Erro antes da geração (gramática recusada): não há passos para mostrar,
    // então o folheto some e o erro fica só no folheto do cordel.
    if (!passos.length && res?.ok === false) return esconder();
    sec.hidden = false;
    el.div.hidden = false;

    el.vazio.hidden = passos.length > 0;
    el.corpo.hidden = passos.length === 0;
    if (!passos.length) {
      el.vazioMsg.textContent = "O motor não devolveu passos.";
      return;
    }
    lista = [];
    montarLista();
    pos = 0;
    desenhar();
  }

  // Leva ao último passo (onde uma geração parcial parou) e rola até o folheto.
  function verUltimo() {
    if (!passos.length) return;
    parar();
    irPara(lista.length - 1);
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    sec.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
    el.slider.focus({ preventScroll: true });
  }

  // Vai ao passo de número n (campo "n"). Se ele estiver escondido pelo modo
  // "derivação de livro" (um emitir, por exemplo), desliga o modo antes.
  function irParaPasso(n) {
    const i = passos.findIndex((p) => p.n === n);
    if (i === -1) return;
    parar();
    let k = lista.indexOf(i);
    if (k === -1) {
      el.livro.setAttribute("aria-pressed", "false");
      montarLista();
      k = lista.indexOf(i);
    }
    irPara(k);
  }

  return { mostrar, esconder, verUltimo, irParaPasso, simbolo };
})();
