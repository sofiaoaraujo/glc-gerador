"""Pontos de integração da tarefa 16. As entradas vêm dos próprios testes."""

import pytest


@pytest.fixture
def validation(grammar):
    """Validar o texto sem sortear uma derivação, inclusive nos casos de recursão.

    Ao integrar o parser, expor aqui regras, avisos e erro nos campos do
    contrato 1.0. Preservar os códigos e as linhas informados pelo parser.
    """
    pytest.skip("Parser oficial ainda indisponível. Conectar a fixture validation.")


@pytest.fixture
def generation(grammar, limits):
    """Executar a gramática com os limites do caso e devolver o JSON do motor."""
    pytest.skip("Motor oficial ainda indisponível. Conectar a fixture generation.")
