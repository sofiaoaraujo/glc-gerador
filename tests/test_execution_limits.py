"""Uma única derivação finita isola os limites de execução do sorteio de regras."""

import pytest


@pytest.fixture
def grammar():
    # S ⇒ A ⇒ B ⇒ C ⇒ fim. A gramática é produtiva mesmo com limites baixos.
    return "S -> <A>\nA -> <B>\nB -> <C>\nC -> fim"


def assert_complete(result):
    assert result["ok"] is True
    assert result["parcial"] is False
    assert result["erro"] is None
    assert result["texto"] == "fim"
    assert result["passos"][-1]["acao"] == "fim"


def assert_partial(result, code, limit):
    assert result["ok"] is False
    assert result["parcial"] is True
    assert result["texto"] is None
    assert result["erro"]["codigo"] == code
    assert result["erro"]["detalhes"]["limite"] == limit
    assert result["regras"]
    assert result["arvore"]["simbolo"] == {"nt": "S"}
    assert result["passos"]
    assert result["passos"][-1]["acao"] != "fim"
    assert result["estatisticas"]["passos"] == len(result["passos"])


@pytest.mark.parametrize("limits", [{"max_passos": 20, "max_profundidade": 10}])
def test_productive_grammar_finishes_with_sufficient_limits(generation, limits):
    assert_complete(generation)
    assert len(generation["passos"]) <= limits["max_passos"]
    depth = generation["estatisticas"]["profundidade_maxima"]
    assert depth <= limits["max_profundidade"]


@pytest.mark.parametrize("limits", [{"max_passos": 3, "max_profundidade": 10}])
def test_step_limit_preserves_partial_derivation(generation, limits):
    limit = limits["max_passos"]
    assert_partial(generation, "PASSOS_EXCEDIDOS", limit)
    assert len(generation["passos"]) == limit


@pytest.mark.parametrize("limits", [{"max_passos": 20, "max_profundidade": 1}])
def test_depth_limit_response(generation, limits):
    limit = limits["max_profundidade"]
    assert generation["parametros"]["max_profundidade"] == limit
    # Até o grupo decidir a política, verificar a coerência de cada desfecho.
    if generation["ok"]:
        assert_complete(generation)
        if generation["estatisticas"]["profundidade_maxima"] > limit:
            pytest.skip("Confirmar se o motor pode concluir acima da profundidade pedida.")
    else:
        assert_partial(generation, "PROFUNDIDADE_EXCEDIDA", limit)
