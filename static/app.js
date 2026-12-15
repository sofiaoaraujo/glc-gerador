// Tela do gerador de cordel: carrega a gramática, chama POST /api/gerar
// e mostra o texto final. Tudo que aparece vem do JSON do contrato;
// a página nunca recalcula nada a partir da gramática.

const EXEMPLO = "/gramaticas/cordel.glc";
// Segunda gramática (do Gustavo), para mostrar que o motor não é só de cordel.
const EXEMPLO_EXPRESSOES = "/gramaticas/expressoes_aritmeticas.glc";
// Só para desenvolvimento: /?mock=erro-profundidade faz o mock do servidor
// devolver exemplos/saida-falsa-erro-profundidade.json (ver app.py).
const MOCK = new URLSearchParams(location.search).get("mock");
// Tamanho máximo da gramática que o servidor aceita (app.py).
const MAX_GRAMATICA = 100_000;
const fmtInt = new Intl.NumberFormat("pt-BR");

const $ = (id) => document.getElementById(id);
const form = $("form");
const glc = $("glc");
const arquivo = $("arquivo");
const nomeArquivo = $("nome-arquivo");
const semente = $("semente");
const maxProf = $("max-prof");
const maxPassos = $("max-passos");
const erroForm = $("erro-form");
const botaoGerar = $("gerar");

const erroEditor = $("erro-editor");

const saida = {
  vazio: $("vazio"),
  cabeca: $("cabeca-resultado"),
  texto: $("texto"),
  varal: $("varal"),
  corrido: $("texto-corrido"),
  numeros: $("numeros"),
  notaMock: $("nota-mock"),
};

// ---------- gramática ----------

async function carregarExemplo(url = EXEMPLO) {
  const nome = url.split("/").pop();
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    glc.value = await r.text();
    nomeArquivo.textContent = nome + " (exemplo)";
  } catch (e) {
    nomeArquivo.textContent = "Não deu para carregar o exemplo (" + e.message + ").";
  }
}

$("exemplo").addEventListener("click", () => carregarExemplo(EXEMPLO));
$("exemplo-expr").addEventListener("click", () => carregarExemplo(EXEMPLO_EXPRESSOES));
$("carregar").addEventListener("click", () => arquivo.click());
arquivo.addEventListener("change", async () => {
  const f = arquivo.files[0];
  if (!f) return;
  glc.value = await f.text();
  nomeArquivo.textContent = f.name;
  arquivo.value = ""; // permite carregar o mesmo arquivo de novo
});
glc.addEventListener("input", () => {
  if (nomeArquivo.textContent && !nomeArquivo.textContent.endsWith("(editado)")) {
    nomeArquivo.textContent += " (editado)";
  }
});

// ---------- validação dos campos ----------

function inteiro(input, { vazio = false, minimo = null, maximo = null } = {}) {
  const v = input.value.trim();
  if (v === "" && vazio) return { ok: true, valor: null };
  if (!/^-?\d+$/.test(v)) return { ok: false };
  const n = Number(v);
  if (!Number.isSafeInteger(n) || (minimo !== null && n < minimo) || (maximo !== null && n > maximo)) return { ok: false };
  return { ok: true, valor: n };
}

function lerPedido() {
  const erros = [];
  const marcar = (input, r, msg) => {
    input.setAttribute("aria-invalid", r.ok ? "false" : "true");
    if (!r.ok) erros.push(msg);
    return r.valor;
  };
  const pedido = {
    gramatica: glc.value,
    semente: marcar(semente, inteiro(semente, { vazio: true }), "A semente precisa ser um número inteiro (ou ficar vazia)."),
    max_profundidade: marcar(maxProf, inteiro(maxProf, { minimo: 1, maximo: Number(maxProf.max) }), `A profundidade máxima precisa ser um inteiro de 1 a ${maxProf.max}.`),
    max_passos: marcar(maxPassos, inteiro(maxPassos, { minimo: 1, maximo: Number(maxPassos.max) }), `Os passos máximos precisam ser um inteiro de 1 a ${maxPassos.max}.`),
  };
  if (!pedido.gramatica.trim()) erros.unshift("Cole ou carregue uma gramática antes de gerar.");
  // Mesmo teto do servidor (app.py, max_length da gramática). Conta caracteres
  // como o Python, e não unidades UTF-16 como o .length.
  const tamanho = [...pedido.gramatica].length;
  if (tamanho > MAX_GRAMATICA) {
    erros.unshift(`A gramática tem ${fmtInt.format(tamanho)} caracteres, e o servidor aceita até ${fmtInt.format(MAX_GRAMATICA)}. Tire comentários ou regras que não são usadas.`);
    glc.setAttribute("aria-invalid", "true");
  }
  return { pedido, erros };
}

// ---------- ações das telas de erro ----------

const suave = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

// Vai para uma aba e rola até `alvo`. Se a aba acabou de mudar, pula direto
// (sem rolagem suave desde o topo).
function irPara(aba, alvo, block = "start") {
  const mudou = window.Abas ? window.Abas.ir(aba) : false;
  alvo?.scrollIntoView({ behavior: mudou ? "auto" : suave(), block });
}

// Seleciona a linha no editor e rola até ela. Só localiza a linha no texto
// digitado; a posição (linha, coluna) vem de erro.detalhes.
function irParaLinha(linha, coluna) {
  const linhas = glc.value.split("\n");
  const n = Math.min(Math.max(1, Number(linha) || 1), linhas.length);
  let ini = 0;
  for (let i = 0; i < n - 1; i++) ini += linhas[i].length + 1;
  irPara("caderno", $("gramatica"));
  glc.focus({ preventScroll: true });
  glc.setSelectionRange(ini, ini + linhas[n - 1].length);
  const altura = parseFloat(getComputedStyle(glc).lineHeight) || 21;
  glc.scrollTop = Math.max(0, (n - 1) * altura - glc.clientHeight / 3);
  glc.scrollLeft = 0;
}

function irParaGerar(campo) {
  irPara("caderno", $("parametros"), "center");
  if (campo) {
    campo.classList.remove("mudou");
    void campo.offsetWidth; // reinicia a animação
    campo.classList.add("mudou");
  }
  botaoGerar.focus({ preventScroll: true });
}

const acoesErro = {
  irParaLinha,
  verOndeParou() {
    window.Abas?.ir("passos");
    window.Derivacao?.verUltimo();
  },
  // Teto de cada limite: o max do campo, que acompanha o do servidor (app.py).
  teto(nome) {
    return Number((nome === "max_passos" ? maxPassos : maxProf).max) || Infinity;
  },
  mudarLimite(nome, valor) {
    const campo = nome === "max_passos" ? maxPassos : maxProf;
    campo.value = Math.min(valor, Number(campo.max));
    campo.setAttribute("aria-invalid", "false");
    irParaGerar(campo);
  },
  novaSemente() {
    semente.value = "";
    semente.setAttribute("aria-invalid", "false");
    form.requestSubmit();
  },
  async usarExemplo() {
    await carregarExemplo();
    irParaGerar(null);
  },
};

// Códigos de erro que apontam uma linha da gramática.
const ERROS_COM_LINHA = new Set(["GRAMATICA_INVALIDA", "NAO_TERMINAL_SEM_PRODUCAO", "NAO_TERMINAL_IMPRODUTIVO"]);

// Aviso em cima do editor quando o erro aponta uma linha da gramática.
function marcarEditor(res) {
  const codigo = res.ok ? null : res.erro?.codigo;
  const comLinha = ERROS_COM_LINHA.has(codigo);
  erroEditor.hidden = !comLinha;
  erroEditor.textContent = comLinha ? res.erro.mensagem ?? "" : "";
  if (comLinha) {
    glc.setAttribute("aria-invalid", "true");
    glc.setAttribute("aria-describedby", "erro-editor");
  } else {
    glc.removeAttribute("aria-invalid");
    glc.removeAttribute("aria-describedby");
  }
}

// ---------- resultado ----------

function selo(texto, ok) {
  const s = document.createElement("span");
  s.className = "selo" + (ok ? " ok" : "");
  s.textContent = texto;
  return s;
}

function rotulo(texto) {
  const s = document.createElement("span");
  s.className = "lab";
  s.textContent = texto;
  return s;
}

function limparResultado() {
  saida.vazio.hidden = true;
  saida.cabeca.hidden = false;
  saida.cabeca.replaceChildren();
  saida.texto.textContent = "";
  saida.corrido.hidden = true;
  saida.numeros.hidden = true;
  saida.numeros.replaceChildren();
  saida.notaMock.hidden = true;
  saida.cabeca.parentElement.querySelectorAll(".falha, .avisos").forEach((f) => f.remove());
}

// Avisos do motor (res.avisos): a gramática carregou, mas tem algo estranho,
// como um não-terminal que nunca é usado. Cada aviso pode apontar uma linha.
function mostrarAvisos(res) {
  const avisos = Array.isArray(res.avisos) ? res.avisos : [];
  if (!avisos.length) return null;
  const box = document.createElement("section");
  box.className = "avisos";
  box.setAttribute("aria-label", "Avisos da gramática");
  const h = document.createElement("h3");
  h.textContent = avisos.length === 1 ? "1 aviso da gramática" : avisos.length + " avisos da gramática";
  const p = document.createElement("p");
  p.className = "nota";
  p.textContent = "A gramática funcionou mesmo assim, mas vale dar uma olhada.";
  const ul = document.createElement("ul");
  for (const a of avisos) {
    const li = document.createElement("li");
    if (a.codigo) {
      const c = document.createElement("code");
      c.textContent = a.codigo;
      li.append(c, " ");
    }
    li.append(a.mensagem ?? "");
    if (a.linha) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Ver linha " + a.linha;
      b.addEventListener("click", () => irParaLinha(a.linha, a.coluna));
      li.append(" ", b);
    }
    ul.append(li);
  }
  box.append(h, p, ul);
  return box;
}

function mostrarFalha(titulo, mensagem) {
  const box = document.createElement("div");
  box.className = "falha";
  const h = document.createElement("h3");
  h.textContent = titulo;
  const p = document.createElement("p");
  p.textContent = mensagem;
  box.append(h, p);
  saida.cabeca.after(box);
}

function mostrarResposta(res, mockArquivo) {
  limparResultado();
  saida.notaMock.hidden = !mockArquivo;
  if (mockArquivo) document.getElementById("mock-arquivo").textContent = "exemplos/" + mockArquivo;
  // A árvore primeiro: a derivação avisa o passo inicial assim que é montada.
  window.Arvore?.mostrar(res);
  window.Derivacao?.mostrar(res);
  marcarEditor(res);

  if (res.ok) {
    saida.cabeca.append(selo("Certo ✓", true));
    if (res.semente !== null && res.semente !== undefined) saida.cabeca.append(rotulo("Semente " + res.semente));
    if (res.simbolo_inicial) saida.cabeca.append(rotulo("Início <" + res.simbolo_inicial + ">"));
    // O cordel fica pendurado no varal do folheto (banca.js); clicar abre o
    // livreto. O texto exato do motor fica logo abaixo: textContent +
    // white-space: pre-wrap preservam as quebras de linha.
    saida.texto.textContent = res.texto ?? "";
    saida.corrido.hidden = false;
    if (window.Banca) window.Banca.pendurar(res, saida.varal);
    else saida.corrido.open = true;
  } else {
    saida.cabeca.append(selo("Revisar", false));
    saida.cabeca.append(rotulo(res.erro?.codigo ?? "ERRO"));
    if (res.semente !== null && res.semente !== undefined) saida.cabeca.append(rotulo("Semente " + res.semente));
    if (res.parcial) saida.cabeca.append(rotulo("Saída parcial"));
    saida.cabeca.after(window.Erros.desenhar(res, acoesErro));
  }

  const avisos = mostrarAvisos(res);
  if (avisos) saida.numeros.before(avisos);

  const est = res.estatisticas;
  if (est) {
    const itens = [
      ["Passos", est.passos],
      ["Expansões", est.expansoes],
      ["Terminais emitidos", est.terminais_emitidos],
      ["Profundidade máxima", est.profundidade_maxima],
    ];
    for (const [nome, valor] of itens) {
      if (valor === undefined) continue;
      const d = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = nome;
      const dd = document.createElement("dd");
      dd.textContent = valor;
      d.append(dt, dd);
      saida.numeros.append(d);
    }
    saida.numeros.hidden = saida.numeros.children.length === 0;
  }
}

// ---------- gerar ----------

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  // O botão "Quero um cordel" da banca (lá no topo) também envia este formulário.
  const daBanca = ev.submitter?.id === "pedir";
  const { pedido, erros } = lerPedido();
  erroForm.hidden = erros.length === 0;
  erroForm.textContent = erros.join(" ");
  if (erros.length) {
    irPara("caderno", $("parametros"), "center");
    return;
  }

  let res = null;
  botaoGerar.disabled = true;
  botaoGerar.textContent = "Gerando…";
  window.Banca?.ocupado(true);
  form.setAttribute("aria-busy", "true");
  try {
    const url = "/api/gerar" + (MOCK ? "?mock=" + encodeURIComponent(MOCK) : "");
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pedido),
    });
    if (!r.ok) {
      // O contrato responde 200 até com ok: false; outro status é problema no servidor.
      let detalhe = r.status + " " + r.statusText;
      try {
        const d = (await r.json()).detail;
        // 422 do FastAPI: uma lista de {loc, msg}; mostra campo e motivo.
        detalhe += ": " + (Array.isArray(d) ? d.map((x) => `${(x.loc ?? []).slice(1).join(".")}: ${x.msg}`).join("; ") : JSON.stringify(d));
      } catch (_) {}
      throw new Error(detalhe);
    }
    const ehMock = r.headers.get("X-Motor") === "mock";
    res = await r.json();
    mostrarResposta(res, ehMock ? (r.headers.get("X-Mock-Arquivo") ?? "saida-falsa-ok.json") : null);
    // Cordel pronto: a banca carimba o folheto no varal do carrinho.
    window.Banca?.resposta(res);
  } catch (e) {
    limparResultado();
    marcarEditor({ ok: true }); // tira o aviso de erro de uma geração anterior
    window.Derivacao?.esconder();
    window.Arvore?.esconder();
    saida.cabeca.append(selo("Revisar", false));
    mostrarFalha("Não deu para falar com o servidor", e.message);
  } finally {
    botaoGerar.disabled = false;
    botaoGerar.textContent = "Gerar cordel";
    form.removeAttribute("aria-busy");
    window.Banca?.ocupado(false);
    // Para onde a tela vai depois de gerar:
    // - pedido na banca e cordel pronto: fica na banca para ver o carimbo;
    // - erro que aponta uma linha, pedido no caderno: fica no caderno, no aviso;
    // - nos outros casos: o varal (ou a tela de erro) do folheto nº 1, na banca.
    const codigo = res && !res.ok ? res.erro?.codigo : null;
    const comLinha = ERROS_COM_LINHA.has(codigo);
    if (daBanca && res?.ok) { /* fica onde está */ }
    else if (!daBanca && comLinha) irPara("caderno", erroEditor, "center");
    else irPara("banca", $("resultado"));
  }
});

carregarExemplo();
