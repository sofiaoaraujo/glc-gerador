"""Pontos de integração da tarefa 16. As entradas vêm dos próprios testes."""

import pytest

from motor import gerar, validar


@pytest.fixture
def validation(grammar):
    """Validar o texto sem sortear uma derivação, inclusive nos casos de recursão.

    Expõe regras, avisos e erro nos campos do contrato 1.0, com os códigos e
    as linhas informados pelo parser.
    """
    return validar(grammar)


@pytest.fixture
def generation(grammar, limits):
    """Executar a gramática com os limites do caso e devolver o JSON do motor."""
    return gerar(grammar, semente=0, **limits)
