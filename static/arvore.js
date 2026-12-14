// Folheto nº 3: a árvore de derivação (tarefa 14).
//
// Desenha res.arvore como listas aninhadas e acompanha o passo escolhido no
// folheto nº 2 (evento "derivacao:passo"). Tudo vem do JSON: cada nó traz
// "passo" (o expandir ou emitir que o tratou) e os filhos de um nó nascem no
// passo em que ele foi expandido. Assim, no passo n:
//   - nó ainda não criado (pai expandido depois de n): oculto;
//   - nó criado mas ainda não tratado: "pendente" (é exatamente o que está na pilha);
//   - nó com passo <= n: feito;
//   - nó com id igual ao campo "no" do passo: destacado.
// Clicar num nó leva a derivação ao passo dele.
//
// Uso (em app.js): Arvore.mostrar(res) ANTES de Derivacao.mostrar(res),
// Arvore.esconder() quando não houver árvore.

window.Arvore = (() => {
  const $ = (id) => document.getElementById(id);
  const sec = $("arvore");
  const el = {
    div: $("arv-div"),
    raiz: $("arv-raiz"),
    caixa: $("arv-caixa"),
    status: $("arv-status"),
    inteira: $("arv-inteira"),
    emPe: $("arv-em-pe"),
  };

  let nos = []; // [{ no, li, botao, chip, ul, criadoEm, passo }]
  let porId = new Map();
  let estourou = null; // id do nó onde a geração parou (PROFUNDIDADE_EXCEDIDA)
  let ultimoPasso = null; // detail do último evento derivacao:passo

  const ligado = (b) => b.getAttribute("aria-pressed") === "true";

  function nomeDe(sim) {
    if (sim.eps) return "ε";
    if (sim.fundo) return "$";
    if ("nt" in sim) return "<" + sim.nt + ">";
    return "terminal “" + sim.t.replace(/\n/g, "↵") + "”";
  }

  // ---------- montar ----------

  function montarNo(no, criadoEm, k) {
    const li = document.createElement("li");
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "no-arv";
    const chip = window.Derivacao.simbolo({ ...no.simbolo, no: no.id }, { k, max: 16 });
    botao.append(chip);
    li.append(botao);

    const item = { no, li, botao, chip, ul: null, criadoEm, passo: no.passo ?? null };
    nos.push(item);
    porId.set(no.id, item);

    const filhos = no.filhos ?? [];
    if (filhos.length) {
      const ul = document.createElement("ul");
      // Os filhos nascem no passo em que este nó foi expandido.
      filhos.forEach((f, i) => ul.append(montarNo(f, no.passo ?? Infinity, i)));
      li.append(ul);
      item.ul = ul;
    }

    if (item.passo !== null) {
      botao.addEventListener("click", () => window.Derivacao.irParaPasso(item.passo));
    } else {
      botao.setAttribute("aria-disabled", "true");
    }
    return li;
  }

  function rotuloDe(item, estado) {
    const { no } = item;
    const partes = [nomeDe(no.simbolo), "nó " + no.id, "profundidade " + no.profundidade];
    if (no.regra !== undefined) partes.push(`expandido no passo ${no.passo} pela regra ${no.regra}`);
    else if (item.passo !== null) partes.push(`emitido no passo ${item.passo}`);
    else if (no.simbolo.eps) partes.push("vazio");
    else partes.push("não chegou a ser tratado");
    if (estado) partes.push(estado);
    return partes.join(", ");
  }

  // ---------- acompanhar o passo ----------

  function atualizar(detalhe) {
    if (!nos.length) return;
    ultimoPasso = detalhe;
    const n = detalhe?.n ?? Infinity;
    const alvo = detalhe?.no ?? null;
    const tudo = ligado(el.inteira);
    let visiveis = 0;
    let pendentes = 0;

    for (const item of nos) {
      const criado = item.criadoEm <= n;
      // ε não passa pela pilha: conta como feito assim que nasce.
      const feito = item.no.simbolo.eps ? criado : item.passo !== null && item.passo <= n;
      const pendente = criado && !feito;
      const eAlvo = item.no.id === alvo;
      const novo = criado && item.criadoEm === n && n > 0;

      item.li.classList.toggle("futuro", !criado && !tudo);
      // Os filhos nascem juntos, quando o nó é expandido: esconde a lista toda.
      if (item.ul) item.ul.classList.toggle("futuro", !(item.passo !== null && item.passo <= n) && !tudo);
      item.chip.classList.toggle("alvo", eAlvo);
      item.chip.classList.toggle("novo", novo && !eAlvo);
      item.chip.classList.toggle("pendente", pendente && !eAlvo && !novo);
      item.chip.classList.toggle("estourou", item.no.id === estourou);
      if (eAlvo) item.botao.setAttribute("aria-current", "step");
      else item.botao.removeAttribute("aria-current");

      let estado = "";
      if (eAlvo) estado = "símbolo deste passo";
      else if (!criado) estado = "ainda não criado neste passo";
      else if (pendente) estado = "ainda na pilha";
      if (item.no.id === estourou) estado += (estado ? "; " : "") + "a geração parou aqui";
      item.botao.setAttribute("aria-label", rotuloDe(item, estado));
      item.botao.title = rotuloDe(item, "");

      if (criado) visiveis++;
      if (pendente) pendentes++;
    }

    el.status.textContent = textoStatus(detalhe, tudo, visiveis, pendentes);

    if (alvo !== null) centralizar(porId.get(alvo));
  }

  // Cabeçalho da árvore. Com a árvore inteira à vista, não faz sentido dizer
  // quantos nós "já existem": diz o total e qual passo está destacado.
  function textoStatus(detalhe, tudo, visiveis, pendentes) {
    const total = `${nos.length} ${nos.length === 1 ? "nó" : "nós"}`;
    if (!detalhe) return `${total}.`;
    if (tudo) return `Árvore inteira, com ${total}. Em destaque, o símbolo do passo ${detalhe.n}.`;
    const existem = visiveis === 1 ? "já existe" : "já existem";
    const pilha = pendentes === 0
      ? "nenhum está na pilha"
      : `${pendentes} ainda ${pendentes === 1 ? "está" : "estão"} na pilha`;
    return `Passo ${detalhe.n}: ${visiveis} de ${total} ${existem}; ${pilha}.`;
  }

  // Leva a raiz para o meio da caixa, no topo (ao mostrar a árvore inteira).
  function mostrarRaiz() {
    const raiz = nos[0];
    if (!raiz || sec.hidden) return;
    const caixa = el.caixa.getBoundingClientRect();
    const b = raiz.chip.getBoundingClientRect();
    const left = el.caixa.scrollLeft + (b.left + b.width / 2) - (caixa.left + caixa.width / 2);
    el.caixa.scrollTo({ left: Math.max(0, left), top: 0 });
  }

  // Rola só a caixa da árvore (nunca a página) para o nó ficar à vista.
  function centralizar(item) {
    if (!item || sec.hidden) return;
    const caixa = el.caixa.getBoundingClientRect();
    const b = item.chip.getBoundingClientRect();
    const fora = b.left < caixa.left || b.right > caixa.right || b.top < caixa.top || b.bottom > caixa.bottom;
    if (!fora) return;
    const dy = b.top + b.height / 2 - (caixa.top + caixa.height / 2);
    let dx = b.left + b.width / 2 - (caixa.left + caixa.width / 2);
    if (!ligado(el.emPe)) {
      // Deitada: na horizontal rola só o bastante, para não cortar o começo dos nomes.
      const folga = 16;
      dx = b.right > caixa.right ? b.right - caixa.right + folga : b.left < caixa.left ? b.left - caixa.left - folga : 0;
    }
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.caixa.scrollBy({ left: dx, top: dy, behavior: suave ? "smooth" : "auto" });
  }

  document.addEventListener("derivacao:passo", (ev) => atualizar(ev.detail));

  el.inteira.addEventListener("click", () => {
    el.inteira.setAttribute("aria-pressed", String(!ligado(el.inteira)));
    atualizar(ultimoPasso);
    if (ligado(el.inteira)) mostrarRaiz();
  });

  // Em pé (o desenho de livro) é o padrão: a árvore tem a aba inteira.
  // Deitada (indentada) ocupa menos largura e lê bem os terminais longos.
  function aplicarForma() {
    const emPe = ligado(el.emPe);
    el.raiz.classList.toggle("em-pe", emPe);
    el.raiz.classList.toggle("deitada", !emPe);
  }
  el.emPe.addEventListener("click", () => {
    el.emPe.setAttribute("aria-pressed", String(!ligado(el.emPe)));
    aplicarForma();
    const item = ultimoPasso?.no != null ? porId.get(ultimoPasso.no) : null;
    if (item) centralizar(item);
  });
  aplicarForma();

  // ---------- barra de passos da aba Árvore ----------
  // Repete os botões do passo a passo (folheto nº 2): clicar aqui aperta o
  // botão de lá, e a barra copia o estado de lá (desabilitado, tocando, contador).
  const espelho = { "arv-ini": "der-inicio", "arv-ant": "der-ant", "arv-tocar": "der-tocar", "arv-prox": "der-prox", "arv-fim": "der-fim" };
  for (const [daqui, dela] of Object.entries(espelho)) $(daqui)?.addEventListener("click", () => $(dela)?.click());
  function copiarBarra() {
    for (const [daqui, dela] of Object.entries(espelho)) if ($(daqui) && $(dela)) $(daqui).disabled = $(dela).disabled;
    const tocar = $("der-tocar");
    if (tocar && $("arv-tocar")) { $("arv-tocar").textContent = tocar.textContent; $("arv-tocar").setAttribute("aria-pressed", tocar.getAttribute("aria-pressed") ?? "false"); }
    if ($("arv-passo")) $("arv-passo").textContent = $("der-contador")?.textContent ?? "";
  }
  const corpoDer = $("der-corpo");
  if (corpoDer) new MutationObserver(copiarBarra).observe(corpoDer, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["disabled", "aria-pressed"] });

  // ---------- API ----------

  function esconder() {
    sec.hidden = true;
    el.div.hidden = true;
    el.raiz.replaceChildren();
    nos = [];
    porId = new Map();
    ultimoPasso = null;
  }

  function mostrar(res) {
    esconder();
    if (!res?.arvore) return;
    estourou = res.erro?.codigo === "PROFUNDIDADE_EXCEDIDA" ? res.erro.detalhes?.no ?? null : null;
    el.raiz.append(montarNo(res.arvore, 0, 0));
    sec.hidden = false;
    el.div.hidden = false;
    el.caixa.scrollTo(0, 0);
    atualizar(null);
  }

  return { mostrar, esconder };
})();
