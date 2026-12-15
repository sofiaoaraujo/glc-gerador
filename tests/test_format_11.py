"""Diferenças da entrada .glc 1.1 em relação à 1.0 (FORMATO.md)."""

import pytest

from motor import gerar, validar


def test_implicit_start_and_literal_eps_substring():
    result = gerar("First -> <A>epsilon\nA -> ε\nOther -> y", semente=0)
    assert result["simbolo_inicial"] == "First"
    assert result["texto"] == "epsilon"
    warning, = result["avisos"]
    assert warning["codigo"] == "NAO_TERMINAL_INALCANCAVEL"
    assert warning["nao_terminal"] == "Other"
    assert warning["linha"] == 3


@pytest.mark.xfail(strict=True, raises=AssertionError, reason="Parser ainda rejeita @inicio")
def test_start_directive_after_rules_overrides_first_rule():
    result = gerar("A -> x\nS -> y<A>\n@inicio <S>", semente=0)
    assert result["simbolo_inicial"] == "S"
    assert result["texto"] == "yx"
    assert result["avisos"] == []


@pytest.mark.xfail(strict=True, raises=AssertionError, reason="Falta validar o alvo de @inicio")
def test_undefined_start_reports_directive_line():
    error = validar("@inicio <Missing>\nS -> x")["erro"]
    assert error["codigo"] == "NAO_TERMINAL_SEM_PRODUCAO"
    assert error["detalhes"]["nao_terminal"] == "Missing"
    assert error["detalhes"]["usos"][0]["linha"] == 1


@pytest.mark.xfail(strict=True, raises=AssertionError, reason="Parser rejeita já o primeiro @inicio")
def test_duplicate_start_reports_second_directive():
    error = validar("@inicio <S>\nS -> x\n@inicio <S>")["erro"]
    assert error["codigo"] == "GRAMATICA_INVALIDA"
    assert error["detalhes"]["linha"] == 3


@pytest.mark.xfail(strict=True, raises=AssertionError, reason="Parser ainda lê eps como texto")
def test_eps_is_an_alias_for_empty_production():
    assert validar("S -> {2} eps")["regras"] == validar("S -> {2} ε")["regras"]


@pytest.mark.xfail(strict=True, raises=AssertionError, reason="Parser ainda aceita eps misturado")
def test_eps_cannot_be_mixed_with_text():
    result = validar("S -> eps x")
    assert not result["ok"]
    assert result["erro"]["codigo"] == "GRAMATICA_INVALIDA"
    assert result["erro"]["detalhes"]["linha"] == 1


@pytest.mark.parametrize(
    "grammar, line",
    [("S -> x\n  A -> y", 2), ("@inicio S\nS -> x", 1)],
)
def test_invalid_syntax_reports_location(grammar, line):
    error = validar(grammar)["erro"]
    assert error["codigo"] == "GRAMATICA_INVALIDA"
    details = error["detalhes"]
    assert details["linha"] == line
    assert details["coluna"] > 0
    assert details["trecho"].strip() == grammar.splitlines()[line - 1].strip()


def test_escaped_arrow_and_comment_in_continuation():
    result = gerar("S -> de A\n  -\\> B # -> comentário", semente=0)
    assert result["texto"] == "de A -> B"
