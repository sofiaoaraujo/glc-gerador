"""A validação deve rejeitar estas entradas antes de iniciar a geração."""

import pytest


@pytest.mark.parametrize(
    "grammar",
    [
        pytest.param("", id="empty-file"),
        pytest.param("# título\n\n# fim", id="comments-only"),
    ],
)
def test_missing_rules(validation):
    # GRAMATICA_VAZIA não tem uma regra à qual atribuir uma linha.
    assert validation["erro"]["codigo"] == "GRAMATICA_VAZIA"
    assert validation["regras"] is None


@pytest.mark.parametrize(
    "grammar, line",
    [
        pytest.param("# título\n\nS x", 3, id="missing-arrow"),
        pytest.param("1S -> x", 1, id="invalid-head"),
        pytest.param("S -> <1A>", 1, id="invalid-reference"),
        pytest.param("S -> <A>\nA -> <S", 2, id="unclosed-reference"),
        pytest.param("S -> x>", 1, id="stray-closing-bracket"),
        pytest.param("S -> a | | b", 1, id="empty-alternative"),
        pytest.param("S -> a |", 1, id="trailing-alternative"),
        pytest.param("S -> ε x", 1, id="mixed-epsilon"),
        pytest.param("S -> {0} x", 1, id="zero-weight"),
        pytest.param("S -> {-1} x", 1, id="negative-weight"),
        pytest.param("S -> {abc} x", 1, id="nonnumeric-weight"),
        pytest.param("S -> x\n  | \\q", 2, id="unknown-escape"),
        pytest.param("# título\n  texto\nS -> x", 2, id="orphan-continuation"),
        pytest.param("\n| texto\nS -> x", 2, id="orphan-alternative"),
    ],
)
def test_syntax_error_reports_source_line(validation, line):
    error = validation["erro"]
    assert error["codigo"] == "GRAMATICA_INVALIDA"
    assert error["detalhes"]["linha"] == line
    assert validation["regras"] is None


@pytest.mark.parametrize("grammar", ["S -> <A>\nA -> <Missing>"], ids=["undefined"])
def test_undefined_nonterminal_reports_use(validation):
    error = validation["erro"]
    assert error["codigo"] == "NAO_TERMINAL_SEM_PRODUCAO"
    assert error["detalhes"]["nao_terminal"] == "Missing"
    assert [use["linha"] for use in error["detalhes"]["usos"]] == [2]
    assert validation["regras"] is None


@pytest.mark.parametrize(
    "grammar, cycle_lines",
    [
        pytest.param("# ciclo\nS -> <S> x", {2}, id="direct-cycle"),
        pytest.param("# ciclo\nS -> <A>\nA -> <S>", {2, 3}, id="indirect-cycle"),
    ],
)
def test_unproductive_cycle_is_rejected_before_generation(validation, cycle_lines):
    error = validation["erro"]
    # O grupo ainda não definiu um código específico para improdutividade.
    assert error["codigo"]
    assert error["codigo"] not in {
        "GRAMATICA_VAZIA",
        "NAO_TERMINAL_SEM_PRODUCAO",
        "PASSOS_EXCEDIDOS",
        "PROFUNDIDADE_EXCEDIDA",
    }
    assert error["detalhes"]["linha"] in cycle_lines
    assert validation["regras"] is None
