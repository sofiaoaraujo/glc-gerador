"""Gerador com pilha explícita: o AP da conversão GLC -> AP (Sipser, Seção 2.2).

A pilha começa com o fundo $ e o símbolo inicial. Em cada passo:
- topo não-terminal: desempilha e empilha o corpo de uma regra sorteada (expandir);
- topo terminal: desempilha e escreve na saída (emitir);
- topo $: desempilha e termina (fim).

Não há recursão da linguagem: a derivação inteira vive na lista `pilha`, que é
exatamente o que cada passo do JSON mostra.
"""

from __future__ import annotations

import json
import random
import re
from typing import Optional

from .parser import ErroGramatica, Gramatica, analisar

VERSAO = "1.0"
FUNDO = {"fundo": True}

# Teto do tamanho da resposta inteira (regras, passos, árvore e texto), em
# bytes do JSON em UTF-8. Cada passo guarda a pilha, a saída e a forma
# sentencial inteiras, então o JSON cresce com o quadrado dos passos e com o
# tamanho dos terminais: sem teto, um terminal de 3 mil caracteres em 2000
# passos dava 2,2 GB. O cordel.glc fica abaixo de 2 MB em 2000 sementes.
# Com 20 MB, o pico de RAM medido no pior caso fica perto de 150 MiB (eram
# ~390 MiB com 50 MB).
MAX_TAMANHO = 20_000_000
# Menor max_tamanho aceito: abaixo disso não cabe nem uma gramática pequena.
MIN_TAMANHO = 10_000
# Bytes guardados para o que só entra na resposta no fim: estatisticas, a
# mensagem de erro e as chaves que faltam. O nome de um não-terminal, que a
# mensagem de PROFUNDIDADE_EXCEDIDA repete, é somado à parte.
_RESERVA = 2048


def _bytes(obj) -> int:
    """Tamanho de `obj` no JSON da resposta (json.dumps em UTF-8, como o app.py)."""
    return len(json.dumps(obj, ensure_ascii=False).encode("utf-8"))


def normalizar(texto: str) -> str:
    """Limpa o texto concatenado, como descrito em FORMATO.md."""
    texto = re.sub(r"[ \t]+", " ", texto)          # espaços repetidos viram um
    texto = re.sub(r" *\n *", "\n", texto)          # sem espaços em volta das quebras
    texto = re.sub(r"\n{3,}", "\n\n", texto)        # no máximo uma linha em branco
    texto = re.sub(r" +([.,;:!?»])", r"\1", texto)  # sem espaço antes da pontuação
    texto = re.sub(r"« +", "«", texto)              # sem espaço depois de «
    return texto.strip()


def _milhar(n: int) -> str:
    """1234567 -> '1.234.567'."""
    return f"{n:,}".replace(",", ".")


def _resposta(semente, simbolo_inicial, parametros) -> dict:
    return {
        "versao": VERSAO,
        "ok": False,
        "parcial": False,
        "semente": semente,
        "simbolo_inicial": simbolo_inicial,
        "parametros": parametros,
        "texto": None,
        "regras": None,
        "passos": [],
        "arvore": None,
        "estatisticas": None,
        "avisos": [],
        "erro": None,
    }


def validar(gramatica: str) -> dict:
    """Só lê e valida a gramática, sem sortear uma derivação."""
    try:
        g = analisar(gramatica)
    except ErroGramatica as e:
        return {"versao": VERSAO, "ok": False, "simbolo_inicial": e.simbolo_inicial,
                "regras": None, "avisos": [], "erro": e.como_dict()}
    return {"versao": VERSAO, "ok": True, "simbolo_inicial": g.inicio,
            "regras": g.regras, "avisos": g.avisos, "erro": None}


def _sorteia(g: Gramatica, nome: str, rng: random.Random):
    """Escolhe uma regra de `nome` de acordo com os pesos. Devolve (regra, probabilidade)."""
    ids = g.por_cabeca[nome]
    pesos = [g.regras[i]["peso"] for i in ids]
    total = sum(pesos)
    # Sorteio próprio (em vez de rng.choices) para o resultado de uma semente
    # depender só de rng.random(), que é estável entre versões do Python.
    alvo = rng.random() * total
    acumulado = 0.0
    escolhido = ids[-1]
    for i, peso in zip(ids, pesos):
        acumulado += peso
        if alvo < acumulado:
            escolhido = i
            break
    return g.regras[escolhido], g.regras[escolhido]["peso"] / total


def gerar(gramatica: str, semente: Optional[int] = None,
          max_profundidade: int = 50, max_passos: int = 10000,
          max_tamanho: int = MAX_TAMANHO) -> dict:
    """Gera um texto a partir da gramática e devolve o objeto do contrato 1.0.

    `max_tamanho` limita o tamanho da resposta em bytes do JSON (UTF-8). Um
    passo que não cabe não é aplicado: a derivação para com TAMANHO_EXCEDIDO
    no estado do último passo registrado. Se nem a resposta sem passos (com as
    regras da gramática) cabe, ela para no passo 0 e sai com esse mínimo, que
    pode passar do limite. Abaixo de MIN_TAMANHO, levanta ValueError.
    """
    for nome, valor in (("max_profundidade", max_profundidade), ("max_passos", max_passos),
                        ("max_tamanho", max_tamanho)):
        if isinstance(valor, bool) or not isinstance(valor, int) or valor < 1:
            raise ValueError(f"{nome} precisa ser um inteiro >= 1, veio {valor!r}")
    if max_tamanho < MIN_TAMANHO:
        raise ValueError(f"max_tamanho precisa ser pelo menos {MIN_TAMANHO} bytes, "
                         f"veio {max_tamanho}")
    parametros = {"max_profundidade": max_profundidade, "max_passos": max_passos,
                  "max_tamanho": max_tamanho}

    try:
        g = analisar(gramatica)
    except ErroGramatica as e:
        res = _resposta(semente, e.simbolo_inicial, parametros)
        res["erro"] = e.como_dict()
        return res

    if semente is None:
        semente = random.SystemRandom().randrange(2**31)
    rng = random.Random(semente)

    res = _resposta(semente, g.inicio, parametros)
    res["regras"] = g.regras
    res["avisos"] = g.avisos

    nos: list = []  # nós da árvore, indexados pelo id

    def novo_no(simbolo: dict, profundidade: int) -> dict:
        no = {"id": len(nos), "simbolo": simbolo, "profundidade": profundidade, "filhos": []}
        nos.append(no)
        return no

    raiz = novo_no({"nt": g.inicio}, 0)
    pilha: list = [FUNDO, {"nt": g.inicio, "no": raiz["id"]}]  # o topo é o FIM da lista
    emitidos: list = []   # terminais já escritos, para a forma sentencial
    saida = ""
    passos: list = []
    expansoes = 0
    # Bytes que a resposta já ocupa: o esqueleto com as regras, a raiz da árvore
    # e a reserva do fim. Cada passo soma o próprio tamanho e o que acrescenta à
    # árvore e ao texto final.
    tamanho = (_bytes(res) + _bytes(raiz) + _RESERVA
               + 2 * max(_bytes(nome) for nome in g.por_cabeca))
    erro = None

    def cabe(passo: dict, nova_pilha: list, nova_saida: str, novos_emitidos: list,
             extra: int) -> bool:
        """Monta o passo sobre o estado seguinte e o registra se couber no teto."""
        nonlocal tamanho, erro
        topo_primeiro = nova_pilha[::-1]
        passo["pilha"] = topo_primeiro
        passo["saida"] = nova_saida
        # Invariante: forma sentencial = terminais emitidos + pilha sem o $.
        passo["forma_sentencial"] = novos_emitidos + [s for s in topo_primeiro
                                                      if "fundo" not in s]
        custo = _bytes(passo) + 2 + extra  # 2: a vírgula e o espaço entre passos
        if tamanho + custo > max_tamanho:
            n = passo["n"]
            erro = {
                "codigo": "TAMANHO_EXCEDIDO",
                "mensagem": f"A derivação ficou grande demais para mostrar passo a passo: o "
                            f"passo {n} precisaria de {_milhar(custo)} bytes, mas a resposta "
                            f"já tem {_milhar(tamanho)} dos {_milhar(max_tamanho)} permitidos. "
                            "Cada passo guarda a saída e a pilha inteiras, então terminais "
                            "muito longos ou alternativas com muitos símbolos enchem a resposta "
                            "depressa; encurte-os ou diminua o limite de passos.",
                "detalhes": {"limite": max_tamanho, "tamanho": tamanho, "passo": n,
                             "tamanho_passo": custo},
            }
            return False
        tamanho += custo
        passos.append(passo)
        return True

    cabe({"n": 0, "acao": "inicio", "descricao": "empilha o fundo $ e o símbolo inicial"},
         pilha, saida, emitidos, 0)

    while erro is None:
        n = len(passos)
        if n >= max_passos:
            erro = {
                "codigo": "PASSOS_EXCEDIDOS",
                "mensagem": f"A geração chegou ao limite de {max_passos} passos sem terminar. "
                            "A gramática pode ser grande demais para esse limite ou ter uma "
                            "recursão que demora a acabar; aumente o limite ou tente outra semente.",
                "detalhes": {"limite": max_passos, "passo": n},
            }
            break

        topo = pilha[-1]
        if "fundo" in topo:
            if cabe({"n": n, "acao": "fim", "descricao": "desempilha $: derivação completa"},
                    pilha[:-1], saida, emitidos, 0):
                pilha.pop()
            break

        no = nos[topo["no"]]
        if "nt" in topo:
            if no["profundidade"] > max_profundidade:
                erro = {
                    "codigo": "PROFUNDIDADE_EXCEDIDA",
                    "mensagem": f"A derivação passou da profundidade máxima ({max_profundidade}) "
                                f"ao expandir <{topo['nt']}>. A gramática pode ter recursão que "
                                "raramente termina; tente outra semente, reduza o peso da "
                                "alternativa recursiva ou aumente o limite.",
                    "detalhes": {"limite": max_profundidade, "nao_terminal": topo["nt"],
                                 "no": no["id"], "passo": n},
                }
                break
            regra, probabilidade = _sorteia(g, topo["nt"], rng)
            # Os filhos ainda não existem: o passo é montado com os ids que eles
            # vão ter e só é aplicado se couber.
            prof = no["profundidade"] + 1
            simbolos = [dict(s) for s in regra["corpo"]] or [{"eps": True}]
            filhos = [{"id": len(nos) + k, "simbolo": s, "profundidade": prof, "filhos": []}
                      for k, s in enumerate(simbolos)]
            novos = [{**s, "no": f["id"]} for s, f in zip(regra["corpo"], filhos)]
            extra = (sum(_bytes(f) + 2 for f in filhos)
                     + _bytes({"regra": regra["id"], "passo": n}))
            if not cabe({"n": n, "acao": "expandir", "no": no["id"], "regra": regra["id"],
                         "probabilidade": round(probabilidade, 4),
                         "profundidade": no["profundidade"]},
                        pilha[:-1] + novos[::-1], saida, emitidos, extra):
                break
            pilha.pop()
            for s in simbolos:
                no["filhos"].append(novo_no(s, prof))
            pilha.extend(reversed(novos))
            no["regra"] = regra["id"]
            no["passo"] = n
            expansoes += 1
        else:
            # O terminal entra no passo, na saída e, no fim, no texto.
            extra = _bytes(topo["t"]) + _bytes({"passo": n})
            if not cabe({"n": n, "acao": "emitir", "no": no["id"], "terminal": topo["t"],
                         "profundidade": no["profundidade"]},
                        pilha[:-1], saida + topo["t"], emitidos + [topo], extra):
                break
            pilha.pop()
            emitidos.append(topo)
            saida += topo["t"]
            no["passo"] = n

    res["passos"] = passos
    res["arvore"] = raiz
    res["estatisticas"] = {
        "passos": len(passos),
        "expansoes": expansoes,
        "terminais_emitidos": len(emitidos),
        "profundidade_maxima": max(no["profundidade"] for no in nos),
        "nos": len(nos),
    }
    if erro:
        res["parcial"] = True
        res["erro"] = erro
    else:
        res["ok"] = True
        res["texto"] = normalizar(saida)
    return res
