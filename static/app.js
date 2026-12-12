// Tela do gerador de cordel: carrega a gramática, chama POST /api/gerar
// e mostra o texto final. Tudo que aparece vem do JSON do contrato;
// a página nunca recalcula nada a partir da gramática.

const EXEMPLO = "/exemplos/cordel.glc";
// Só para desenvolvimento: /?mock=erro-profundidade faz o mock do servidor
// devolver exemplos/saida-falsa-erro-profundidade.json (ver app.py).
const MOCK = new URLSearchParams(location.search).get("mock");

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

const saida = {
  vazio: $("vazio"),
  cabeca: $("cabeca-resultado"),
  texto: $("texto"),
  numeros: $("numeros"),
  notaMock: $("nota-mock"),
};

// ---------- gramática ----------

async function carregarExemplo() {
  try {
    const r = await fetch(EXEMPLO);
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    glc.value = await r.text();
    nomeArquivo.textContent = "cordel.glc (exemplo)";
  } catch (e) {
    nomeArquivo.textContent = "Não deu para carregar o exemplo (" + e.message + ").";
  }
}

$("exemplo").addEventListener("click", carregarExemplo);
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

function inteiro(input, { vazio = false, minimo = null } = {}) {
  const v = input.value.trim();
  if (v === "" && vazio) return { ok: true, valor: null };
  if (!/^-?\d+$/.test(v)) return { ok: false };
  const n = Number(v);
  if (!Number.isSafeInteger(n) || (minimo !== null && n < minimo)) return { ok: false };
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
    max_profundidade: marcar(maxProf, inteiro(maxProf, { minimo: 1 }), "A profundidade máxima precisa ser um inteiro maior que zero."),
    max_passos: marcar(maxPassos, inteiro(maxPassos, { minimo: 1 }), "Os passos máximos precisam ser um inteiro maior que zero."),
  };
  if (!pedido.gramatica.trim()) erros.unshift("Cole ou carregue uma gramática antes de gerar.");
  return { pedido, erros };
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
  saida.texto.hidden = true;
  saida.texto.textContent = "";
  saida.numeros.hidden = true;
  saida.numeros.replaceChildren();
  saida.notaMock.hidden = true;
  saida.cabeca.parentElement.querySelector(".falha")?.remove();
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
  window.Derivacao?.mostrar(res);

  if (res.ok) {
    saida.cabeca.append(selo("Certo ✓", true));
    if (res.semente !== null && res.semente !== undefined) saida.cabeca.append(rotulo("Semente " + res.semente));
    if (res.simbolo_inicial) saida.cabeca.append(rotulo("Início <" + res.simbolo_inicial + ">"));
    // textContent + white-space: pre-wrap preservam as quebras de linha.
    saida.texto.textContent = res.texto ?? "";
    saida.texto.hidden = false;
  } else {
    // Tela simples; as telas próprias de cada código são a tarefa 13.
    saida.cabeca.append(selo("Revisar", false));
    const codigo = res.erro?.codigo ?? "ERRO";
    saida.cabeca.append(rotulo(codigo));
    mostrarFalha("A geração não terminou", res.erro?.mensagem ?? "O motor devolveu ok: false sem mensagem.");
  }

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
  const { pedido, erros } = lerPedido();
  erroForm.hidden = erros.length === 0;
  erroForm.textContent = erros.join(" ");
  if (erros.length) return;

  botaoGerar.disabled = true;
  botaoGerar.textContent = "Gerando…";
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
      try { detalhe += ": " + JSON.stringify((await r.json()).detail); } catch (_) {}
      throw new Error(detalhe);
    }
    const ehMock = r.headers.get("X-Motor") === "mock";
    mostrarResposta(await r.json(), ehMock ? (r.headers.get("X-Mock-Arquivo") ?? "saida-falsa-ok.json") : null);
  } catch (e) {
    limparResultado();
    window.Derivacao?.esconder();
    saida.cabeca.append(selo("Revisar", false));
    mostrarFalha("Não deu para falar com o servidor", e.message);
  } finally {
    botaoGerar.disabled = false;
    botaoGerar.textContent = "Gerar";
    form.removeAttribute("aria-busy");
    document.getElementById("resultado").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
});

carregarExemplo();
