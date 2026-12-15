"""Gramáticas aceitas segundo FORMATO.md, incluindo a preservação das alternativas."""

from pathlib import Path

import pytest


GRAMMARS = Path(__file__).resolve().parents[1] / "gramaticas"


@pytest.mark.parametrize(
    "grammar, expected",
    [
        pytest.param("S -> x", [("x", 1)], id="single-terminal"),
        pytest.param("S -> a | b", [("a", 1), ("b", 1)], id="alternatives"),
        pytest.param("S -> ε", [("", 1)], id="epsilon"),
        pytest.param("S -> {2} ε", [("", 2)], id="weighted-epsilon"),
        pytest.param("S -> {3} x | {0.5} y", [("x", 3), ("y", 0.5)], id="weights"),
        pytest.param("# título\n\nS -> x # fim", [("x", 1)], id="comments"),
        pytest.param(
            r"S -> \<x\> \| \# \{ \/ \\",
            [("<x> | # { / \\", 1)],
            id="escaped-characters",
        ),
        pytest.param("S -> um\n  verso", [("um verso", 1)], id="continuation"),
        pytest.param("S -> a\n  | b", [("a", 1), ("b", 1)], id="next-line-alternative"),
        pytest.param("S -> a\nS -> b", [("a", 1), ("b", 1)], id="repeated-head"),
    ],
)
def test_terminal_alternatives_and_weights(validation, expected):
    assert validation["erro"] is None
    assert validation["avisos"] == []
    alternatives = []
    for rule in validation["regras"]:
        assert rule["cabeca"] == "S"
        text = "".join(symbol["t"] for symbol in rule["corpo"])
        if not text:
            assert rule["corpo"] == []  # ε não cria um terminal vazio.
        alternatives.append((text, rule["peso"]))
    assert alternatives == expected


@pytest.mark.parametrize(
    "grammar",
    [
        pytest.param("S -> x <S> | fim", id="direct-recursion"),
        pytest.param("S -> <A>\nA -> x <S> | fim", id="indirect-recursion"),
        pytest.param((GRAMMARS / "cordel.glc").read_text(encoding="utf-8"), id="cordel"),
        pytest.param(
            (GRAMMARS / "expressoes_aritmeticas.glc").read_text(encoding="utf-8"),
            id="arithmetic",
        ),
    ],
)
def test_productive_grammar_is_accepted(validation):
    assert validation["erro"] is None
    assert validation["regras"]
    assert validation["avisos"] == []


@pytest.mark.parametrize("grammar", ["S -> x\nUnused -> y"], ids=["unreachable"])
def test_unreachable_productive_rule_only_warns(validation):
    assert validation["erro"] is None
    assert validation["regras"]
    assert validation["avisos"]
