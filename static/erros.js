// Telas de erro do folheto do cordel (tarefa 13).
//
// Uma tela para cada erro.codigo do contrato. Os dados vêm só de res.erro
// (mensagem e detalhes) e de res.passos (para saber se há onde "ver onde
// parou"); as dicas são texto fixo da interface. Um código desconhecido cai
// na tela genérica, então o motor pode criar códigos novos sem quebrar a página.
//
// Uso (em app.js): Erros.desenhar(res, acoes) devolve o elemento da tela.
// `acoes` traz o que os botões fazem:
//   irParaLinha(linha, coluna), verOndeParou(), mudarLimite(campo, valor),
//   novaSemente(), usarExemplo()

window.Erros = (() => {
  const criar = (tag, classe, texto) => {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined && texto !== null) e.textContent = texto;
    return e;
  };

  function botao(texto, aoClicar) {
    const b = criar("button", null, texto);
    b.type = "button";
    b.addEventListener("click", aoClicar);
    return b;
  }

  function codigoInline(texto) {
    return criar("code", null, texto);
  }

  // Lista de dados: [[nome, valor ou elemento], ...]; pula valores ausentes.
  function dados(pares) {
    const dl = criar("dl", "numeros erro-dados");
    for (const [nome, valor] of pares) {
      if (valor === undefined || valor === null || valor === "") continue;
      const d = criar("div");
      d.append(criar("dt", null, nome));
      // Números no tipo grande; nomes (como <Apresenta>) na fonte de código.
      // { numero: "20 MB" }: texto que deve aparecer no tipo grande dos números.
      const ehNumero = typeof valor === "number" || (valor && typeof valor === "object" && "numero" in valor);
      const dd = criar("dd", ehNumero ? null : "texto");
      dd.append(valor instanceof Node ? valor : String(valor?.numero ?? valor));
      d.append(dd);
      dl.append(d);
    }
    return dl.children.length ? dl : null;
  }

  // Cada item pode ter texto e <code>: ["Crie a regra ", ["X -> …"], "."]
  // Botão de aumentar um limite. Dobra, mas sem passar do teto do servidor
  // (o max do campo no Caderno); o rótulo mostra o valor que vai ser usado.
  // Já no teto, não há botão: a dica do teto entra no lugar.
  function botaoLimite(nome, limite, acoes, rotulo) {
    if (!Number.isSafeInteger(limite) || limite <= 0) return null;
    const teto = Number(acoes.teto?.(nome)) || Infinity;
    if (limite >= teto) return null;
    const novo = Math.min(limite * 2, teto);
    const verbo = novo === limite * 2 ? "Dobrar" : "Aumentar";
    return botao(`${verbo} ${rotulo} (para ${novo})`, () => acoes.mudarLimite(nome, novo));
  }
  function noTeto(nome, limite, acoes, rotulo) {
    const teto = Number(acoes.teto?.(nome));
    return Number.isFinite(teto) && limite >= teto ? `${rotulo} já está no máximo que o servidor aceita (${teto}).` : null;
  }

  function dicas(itens) {
    const bloco = criar("div", "dicas");
    bloco.append(criar("h4", "lab", "O que fazer"));
    const ul = criar("ul");
    for (const item of itens) {
      const li = criar("li");
      for (const parte of [].concat(item)) li.append(Array.isArray(parte) ? codigoInline(parte[0]) : parte);
      ul.append(li);
    }
    bloco.append(ul);
    return bloco;
  }

  function linhaDeBotoes(botoes) {
    const b = botoes.filter(Boolean);
    if (!b.length) return null;
    const div = criar("div", "erro-acoes");
    div.append(...b);
    return div;
  }

  const temPassos = (res) => Array.isArray(res.passos) && res.passos.length > 0;
  const nt = (nome) => (nome ? "<" + nome + ">" : null);

  // ---------- uma função por código ----------

  const TELAS = {
    GRAMATICA_INVALIDA(res, d, acoes) {
      const trecho = d.trecho
        ? (() => {
            const f = criar("figure", "trecho");
            f.append(criar("figcaption", "lab", "Trecho com problema"));
            f.append(criar("pre", null, d.trecho));
            return f;
          })()
        : null;
      return {
        titulo: "Erro de escrita na gramática",
        corpo: [
          dados([["Linha", d.linha], ["Coluna", d.coluna]]),
          trecho,
          dicas([
            ["Confira se todo ", ["<"], " tem o seu ", [">"], " e se a regra tem a seta ", ["->"], "."],
            ["No lado esquerdo o nome vem sem ", ["< >"], ": ", ["Cordel -> …"], ", e não ", ["<Cordel> -> …"], "."],
            ["Para usar ", ["< > | # { /"], " como texto, escape com barra: ", ["\\<"], ", ", ["\\|"], ", ", ["\\/"], "…"],
            ["Linha que começa com ", ["|"], " ou com recuo continua a regra de cima; ela precisa ter uma regra antes."],
          ]),
        ],
        botoes: [d.linha ? botao(`Ir para a linha ${d.linha}`, () => acoes.irParaLinha(d.linha, d.coluna)) : null],
      };
    },

    NAO_TERMINAL_SEM_PRODUCAO(res, d, acoes) {
      const nome = nt(d.nao_terminal) ?? "Um não-terminal";
      const usos = Array.isArray(d.usos) ? d.usos : [];
      let lista = null;
      if (usos.length) {
        lista = criar("div", "usos");
        lista.append(criar("h4", "lab", usos.length === 1 ? "Onde ele é usado" : `Onde ele é usado (${usos.length} lugares)`));
        const ul = criar("ul");
        for (const u of usos) {
          const li = criar("li");
          li.append(botao(`Linha ${u.linha}, coluna ${u.coluna}`, () => acoes.irParaLinha(u.linha, u.coluna)));
          ul.append(li);
        }
        lista.append(ul);
      }
      return {
        titulo: `${nome} não tem regra`,
        corpo: [
          lista,
          dicas([
            ["Crie a regra: ", [`${d.nao_terminal ?? "Nome"} -> …`], "."],
            ["Ou corrija o nome onde ele é usado: maiúsculas, acentos e ", ["_"], " contam."],
          ]),
        ],
        botoes: [],
      };
    },

    NAO_TERMINAL_IMPRODUTIVO(res, d, acoes) {
      const nome = nt(d.nao_terminal) ?? "Um não-terminal";
      const outros = (Array.isArray(d.nao_terminais) ? d.nao_terminais : []).filter((n) => n !== d.nao_terminal);
      return {
        titulo: `${nome} nunca termina`,
        corpo: [
          dados([
            ["Linha", d.linha],
            ["Também presos", outros.length ? outros.map(nt).join(", ") : null],
          ]),
          dicas([
            "Toda alternativa dele volta para um não-terminal que também não termina: é uma recursão sem caso base.",
            ["Acrescente uma alternativa só com texto, como ", [`${d.nao_terminal ?? "Nome"} -> … | fim do verso`], ", ou uma que leve a um não-terminal que termina."],
            "O problema costuma estar no último da cadeia: confira os outros não-terminais listados acima.",
          ]),
        ],
        botoes: [d.linha ? botao(`Ir para a linha ${d.linha}`, () => acoes.irParaLinha(d.linha, d.coluna)) : null],
      };
    },

    GRAMATICA_VAZIA(res, d, acoes) {
      return {
        titulo: "A gramática está vazia",
        corpo: [
          dicas([
            ["Escreva pelo menos uma regra, como ", ["Inicio -> Era uma vez"], "."],
            ["Linhas que começam com ", ["#"], " são comentários e não contam como regra."],
          ]),
        ],
        botoes: [botao("Usar o exemplo cordel.glc", acoes.usarExemplo)],
      };
    },

    PROFUNDIDADE_EXCEDIDA(res, d, acoes) {
      const limite = Number(d.limite ?? res.parametros?.max_profundidade);
      return {
        titulo: "A árvore ficou funda demais",
        corpo: [
          dados([
            ["Limite", d.limite],
            ["Ao expandir", nt(d.nao_terminal)],
            ["Nó", d.no],
            ["No passo", d.passo],
          ]),
          dicas([
            "Tente outra semente: com outro sorteio a recursão pode acabar antes.",
            ["Diminua o peso da alternativa recursiva, por exemplo ", ["{1}"], " em vez de ", ["{3}"], "."],
            noTeto("max_profundidade", limite, acoes, "A profundidade") ?? "Ou aumente a profundidade máxima.",
          ]),
        ],
        botoes: [
          temPassos(res) ? botao("Ver onde parou", acoes.verOndeParou) : null,
          botaoLimite("max_profundidade", limite, acoes, "a profundidade"),
          botao("Sortear outra semente", acoes.novaSemente),
        ],
      };
    },

    PASSOS_EXCEDIDOS(res, d, acoes) {
      const limite = Number(d.limite ?? res.parametros?.max_passos);
      return {
        titulo: "Passos demais",
        corpo: [
          dados([["Limite", d.limite], ["Parou no passo", d.passo]]),
          dicas([
            noTeto("max_passos", limite, acoes, "O limite de passos") ?? "Se a gramática é grande, o limite pode estar curto: aumente os passos máximos.",
            "Se ela tem recursão, tente outra semente ou diminua o peso da alternativa recursiva.",
          ]),
        ],
        botoes: [
          temPassos(res) ? botao("Ver onde parou", acoes.verOndeParou) : null,
          botaoLimite("max_passos", limite, acoes, "os passos"),
          botao("Sortear outra semente", acoes.novaSemente),
        ],
      };
    },

    // A resposta ia passar do teto de tamanho (motor.gerador.MAX_TAMANHO):
    // o motor parou no último passo que coube. Os detalhes vêm em bytes.
    TAMANHO_EXCEDIDO(res, d, acoes) {
      return {
        titulo: "O folheto ficou grande demais",
        corpo: [
          dados([
            ["Limite da resposta", tamanhoLegivel(d.limite)],
            ["Já ocupado", tamanhoLegivel(d.tamanho)],
            ["O passo seguinte pedia", tamanhoLegivel(d.tamanho_passo)],
            ["Parou antes do passo", d.passo],
          ]),
          dicas([
            "Cada passo guarda a saída e a pilha inteiras, por isso a resposta cresce depressa.",
            "Encurte os terminais muito longos ou divida as alternativas com muitos símbolos.",
            "Ou diminua os passos máximos: a derivação para antes e a tela mostra até onde chegou.",
          ]),
        ],
        botoes: [
          temPassos(res) ? botao("Ver onde parou", acoes.verOndeParou) : null,
          botao("Sortear outra semente", acoes.novaSemente),
        ],
      };
    },
  };

  // Bytes em KB/MB, no formato brasileiro (20 MB, 1,5 MB, 830 KB).
  function tamanhoLegivel(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n)) return undefined;
    const fmt = (v) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(v);
    if (n >= 1e6) return { numero: fmt(n / 1e6) + " MB" };
    if (n >= 1e3) return { numero: fmt(n / 1e3) + " KB" };
    return { numero: fmt(n) + " bytes" };
  }

  function generica(res, d, acoes) {
    return {
      titulo: "A geração não terminou",
      corpo: [],
      botoes: [temPassos(res) ? botao("Ver onde parou", acoes.verOndeParou) : null],
    };
  }

  function desenhar(res, acoes) {
    const erro = res.erro ?? {};
    const d = erro.detalhes ?? {};
    const tela = (TELAS[erro.codigo] ?? generica)(res, d, acoes);

    const box = criar("div", "falha tela-erro");
    box.dataset.codigo = erro.codigo ?? "";
    box.append(criar("h3", null, tela.titulo));
    box.append(criar("p", "erro-msg", erro.mensagem ?? "O motor devolveu ok: false sem mensagem."));
    for (const parte of tela.corpo) if (parte) box.append(parte);
    const botoes = linhaDeBotoes(tela.botoes);
    if (botoes) box.append(botoes);
    return box;
  }

  return { desenhar };
})();
