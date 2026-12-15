"""Contrato JSON do gerador em derivações completas, interrompidas e inválidas."""

import json
from pathlib import Path

import pytest

from motor import gerar, normalizar


GRAMMARS = Path(__file__).resolve().parents[1] / "gramaticas"
ARITHMETIC = (GRAMMARS / "expressoes_aritmeticas.glc").read_text(encoding="utf-8")


def check_response(result, *, code=None, partial=False):
    # A interface recebe JSON. Campos extras são permitidos.
    assert json.loads(json.dumps(result, allow_nan=False)) == result
    assert result["versao"] == "1.0"
    assert result["ok"] is (code is None)
    assert result["parcial"] is partial
    assert type(result["semente"]) is int  # todos os cenários fornecem uma semente
    assert isinstance(result["parametros"], dict)
    for key in ("max_passos", "max_profundidade"):
        assert type(result["parametros"][key]) is int
    assert isinstance(result["avisos"], list)
    assert isinstance(result["passos"], list)
    if code is None:
        assert result["erro"] is None
        assert isinstance(result["texto"], str)
    else:
        assert result["texto"] is None
        assert result["erro"]["codigo"] == code
        assert isinstance(result["erro"]["mensagem"], str)
        assert isinstance(result["erro"]["detalhes"], dict)

    if result["ok"] or partial:
        assert isinstance(result["simbolo_inicial"], str)
        assert isinstance(result["regras"], list)
        assert isinstance(result["arvore"], dict)
        assert isinstance(result["estatisticas"], dict)


def check_expansion(step, node, rules, nodes):
    rule = rules[step["regra"]]
    assert rule["id"] == node["regra"] == step["regra"]
    assert rule["cabeca"] == node["simbolo"]["nt"]
    children = node["filhos"]
    expected = rule["corpo"] or [{"eps": True}]
    assert [child["simbolo"] for child in children] == expected
    for child in children:
        assert child["id"] not in nodes
        assert child["profundidade"] == node["profundidade"] + 1
        nodes[child["id"]] = child
    # ε cria uma folha, mas não entra na pilha.
    return [{**c["simbolo"], "no": c["id"]} for c in children if "eps" not in c["simbolo"]]


def check_derivation(result):
    """Reconstruir a pilha pelos filhos da árvore, sem copiar a pilha do passo."""
    root = result["arvore"]
    assert root["simbolo"] == {"nt": result["simbolo_inicial"]}
    assert root["profundidade"] == 0
    nodes = {root["id"]: root}
    bottom = {"fundo": True}
    stack = [{**root["simbolo"], "no": root["id"]}, bottom]
    emitted = []
    expansions = 0

    for index, step in enumerate(result["passos"]):
        assert step["n"] == index
        action = step["acao"]
        if index == 0:
            assert action == "inicio"
        elif action == "fim":
            assert stack == [bottom]
            stack = []
        else:
            top = stack.pop(0)
            node = nodes[top["no"]]
            assert step["no"] == node["id"]
            assert step["profundidade"] == node["profundidade"]
            if "t" in top:
                assert action == "emitir"
                assert step["terminal"] == top["t"]
                emitted.append(top)
            else:
                assert action == "expandir"
                expansions += 1
                stack[:0] = check_expansion(step, node, result["regras"], nodes)

        assert step["pilha"] == stack
        assert step["forma_sentencial"] == emitted + stack[:-1]
        assert step["saida"] == "".join(symbol["t"] for symbol in emitted)

    stats = result["estatisticas"]
    assert stats["passos"] == len(result["passos"])
    assert stats["nos"] == len(nodes)
    assert stats["expansoes"] == expansions
    assert stats["terminais_emitidos"] == len(emitted)
    assert stats["profundidade_maxima"] == max(n["profundidade"] for n in nodes.values())
    if result["ok"]:
        assert not stack
        assert result["texto"] == normalizar(result["passos"][-1]["saida"])
    else:
        assert stack


@pytest.mark.parametrize(
    "limits, code",
    [
        ({}, None),
        ({"max_passos": 12}, "PASSOS_EXCEDIDOS"),
        ({"max_profundidade": 1}, "PROFUNDIDADE_EXCEDIDA"),
    ],
)
def test_arithmetic_trace_and_replay(limits, code):
    result = gerar(ARITHMETIC, semente=8, **limits)
    check_response(result, code=code, partial=code is not None)
    check_derivation(result)
    assert result["semente"] == 8
    replay = gerar(ARITHMETIC, semente=result["semente"], **limits)
    for key in ("texto", "passos", "arvore", "erro", "estatisticas"):
        assert replay[key] == result[key]


def test_empty_branches_and_normalized_output():
    grammar = "S -> <A> um   <B> , / fim !\nA -> ε\nB -> ε"
    result = gerar(grammar, semente=0, max_profundidade=1)
    check_response(result)
    check_derivation(result)
    assert result["estatisticas"]["profundidade_maxima"] == 2  # folhas ε
    assert result["passos"][-1]["saida"] != result["texto"]
    assert result["texto"] == "um,\nfim!"


def test_step_budget_includes_start_and_finish():
    # O terminal já saiu no terceiro passo. Ainda resta desempilhar o fundo.
    partial = gerar("S -> x", semente=0, max_passos=3)
    check_response(partial, code="PASSOS_EXCEDIDOS", partial=True)
    assert partial["passos"][-1]["saida"] == "x"
    complete = gerar("S -> x", semente=0, max_passos=4)
    check_response(complete)
    assert complete["passos"][:-1] == partial["passos"]
    assert complete["passos"][-1]["acao"] == "fim"


@pytest.mark.parametrize(
    "grammar, code",
    [
        ("", "GRAMATICA_VAZIA"),
        ("S -> x |", "GRAMATICA_INVALIDA"),
        ("S -> <X>", "NAO_TERMINAL_SEM_PRODUCAO"),
        ("S -> <A>\nA -> <S>", "NAO_TERMINAL_IMPRODUTIVO"),
    ],
)
def test_invalid_grammar_has_no_derivation(grammar, code):
    result = gerar(grammar, semente=0)
    check_response(result, code=code)
    assert result["simbolo_inicial"] is None or isinstance(result["simbolo_inicial"], str)
    assert result["regras"] is None
    assert result["passos"] == []
    assert result["arvore"] is None
    assert result["estatisticas"] is None
