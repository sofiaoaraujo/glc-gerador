"""Casos de enumeração com o parser real e as duas gramáticas do projeto."""

from pathlib import Path

import pytest

from motor import ErroGramatica, enumerar, gerar


GRAMMARS = Path(__file__).resolve().parents[1] / "gramaticas"


def test_breadth_first_order_ignores_weights_and_text_length():
    grammar = "S -> <A> | {0.01} longo | {99} curto\nA -> x"
    result = enumerar(grammar, max_resultados=3, max_expansoes=2)
    assert result["cadeias"] == ["longo", "curto", "x"]
    assert result["expansoes"] == 2
    assert result["completa"] is True
    assert result["limite"] is None
    assert enumerar(grammar) == result


def test_leftmost_expansion_with_empty_alternatives():
    # A varia primeiro. Cada escolha de A dá origem a todas as escolhas de B.
    grammar = "S -> <A><B>\nA -> a | ε\nB -> b | ε"
    assert enumerar(grammar)["cadeias"] == ["ab", "a", "b", ""]


def test_recursive_language_stops_after_requested_prefix():
    result = enumerar("S -> a<S>b | ε", max_resultados=4)
    assert result["cadeias"] == ["", "ab", "aabb", "aaabbb"]
    assert result["limite"] == "max_resultados"
    assert result["completa"] is False


def test_ambiguous_paths_and_normalization_emit_each_text_once():
    grammar = "S -> <A> | <B> | fim\nA -> fim | oi !\nB -> fim | oi!"
    result = enumerar(grammar)
    assert result["cadeias"] == ["fim", "oi!"]
    assert result["completa"]


def test_cycle_and_repeated_forms_do_not_refill_queue():
    grammar = "S -> <A> | <A>\nA -> <S> | x"
    result = enumerar(grammar, max_fila=1, max_expansoes=2)
    assert result["cadeias"] == ["x"]
    assert result["completa"]


def test_literal_and_nonterminal_with_same_name_are_distinct():
    grammar = "S -> A<B> | <A>B\nA -> x\nB -> y\nUnused -> z"
    result = enumerar(grammar)
    assert result["cadeias"] == ["Ay", "xB"]
    assert result["avisos"][0]["codigo"] == "NAO_TERMINAL_INALCANCAVEL"


@pytest.mark.parametrize(
    "grammar, limit",
    [
        ("S -> x | a<S>", "max_expansoes"),
        ("S -> x | <A> | <B>\nA -> a\nB -> b", "max_fila"),
        ("S -> x | a<S>b", "max_simbolos"),
    ],
)
def test_safety_limit_keeps_already_emitted_texts(grammar, limit):
    result = enumerar(grammar, **{limit: 1})
    assert result["cadeias"] == ["x"]
    assert result["expansoes"] == 1
    assert result["limite"] == limit
    assert not result["completa"]


@pytest.mark.parametrize("value", [0, -1, True, 1.5])
def test_limits_require_positive_integers(value):
    with pytest.raises(ValueError, match="max_resultados"):
        enumerar("S -> x", max_resultados=value)


def test_invalid_grammar_preserves_parser_diagnostics():
    with pytest.raises(ErroGramatica) as error:
        enumerar("S -> <A>\nA -> <Missing>")
    assert error.value.codigo == "NAO_TERMINAL_SEM_PRODUCAO"
    assert error.value.detalhes["usos"][0]["linha"] == 2


def test_arithmetic_starts_with_digits_then_binary_operations():
    grammar = (GRAMMARS / "expressoes_aritmeticas.glc").read_text(encoding="utf-8")
    before = gerar(grammar, semente=8)
    result = enumerar(grammar, max_resultados=12)
    assert result["cadeias"] == list("0123456789") + ["0 + 0", "0 + 1"]
    assert gerar(grammar, semente=8) == before


def test_cordel_produces_distinct_texts_within_budget():
    grammar = (GRAMMARS / "cordel.glc").read_text(encoding="utf-8")
    result = enumerar(grammar, max_resultados=2, max_expansoes=20_000)
    assert result["limite"] == "max_resultados"
    assert len(result["cadeias"]) == len(set(result["cadeias"])) == 2
    for text in result["cadeias"]:
        # Título e marcadores do causo podem ocupar linhas próprias.
        assert any(len(stanza.splitlines()) == 6 for stanza in text.split("\n\n"))
        assert "<" not in text and ">" not in text
