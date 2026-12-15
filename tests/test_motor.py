"""Testes do motor (Pierre): propriedades do contrato que valem para qualquer semente."""

from pathlib import Path

import pytest

from motor import gerar, normalizar

CORDEL = (Path(__file__).resolve().parents[1] / "gramaticas" / "cordel.glc").read_text(encoding="utf-8")


def _sem_no(simbolos):
    return [{k: v for k, v in s.items() if k != "no"} for s in simbolos]


@pytest.mark.parametrize("semente", range(20))
def test_cordel_gera_ate_o_fim(semente):
    r = gerar(CORDEL, semente=semente)
    assert r["ok"] and not r["parcial"] and r["erro"] is None
    assert r["semente"] == semente
    assert r["passos"][0]["acao"] == "inicio"
    assert r["passos"][-1]["acao"] == "fim"
    assert r["passos"][-1]["pilha"] == []
    assert r["texto"] == r["texto"].strip()
    assert "\n\n\n" not in r["texto"]


def test_mesma_semente_mesmo_resultado():
    assert gerar(CORDEL, semente=123) == gerar(CORDEL, semente=123)


def test_sem_semente_devolve_a_usada():
    r = gerar(CORDEL)
    assert isinstance(r["semente"], int)
    assert gerar(CORDEL, semente=r["semente"])["texto"] == r["texto"]


@pytest.mark.parametrize("semente", range(10))
def test_invariante_forma_sentencial(semente):
    r = gerar(CORDEL, semente=semente)
    emitidos = []
    for p in r["passos"]:
        if p["acao"] == "emitir":
            emitidos.append({"t": p["terminal"], "no": p["no"]})
        pilha = [s for s in p["pilha"] if "fundo" not in s]
        assert p["forma_sentencial"] == emitidos + pilha
        assert p["saida"] == "".join(s["t"] for s in emitidos)
        assert p["n"] == r["passos"].index(p)


def test_expandir_e_a_derivacao_mais_a_esquerda():
    r = gerar(CORDEL, semente=5)
    expansoes = [p for p in r["passos"] if p["acao"] == "expandir"]
    for p in expansoes:
        # Antes de expandir, o não-terminal mais à esquerda da forma sentencial
        # é o topo da pilha: é ele que o passo expande.
        anterior = r["passos"][p["n"] - 1]
        topo = anterior["pilha"][0]
        assert topo["no"] == p["no"]
        assert "nt" in topo and r["regras"][p["regra"]]["cabeca"] == topo["nt"]


def test_arvore_bate_com_os_passos():
    r = gerar("S -> <A> x <B>\nA -> {2} ε | a\nB -> b", semente=0)
    nos = {}
    pendentes = [r["arvore"]]
    while pendentes:
        no = pendentes.pop()
        nos[no["id"]] = no
        pendentes.extend(no["filhos"])
    assert len(nos) == r["estatisticas"]["nos"]
    for p in r["passos"]:
        if p["acao"] in ("expandir", "emitir"):
            assert nos[p["no"]]["passo"] == p["n"]
            assert nos[p["no"]]["profundidade"] == p["profundidade"]


def test_epsilon_vira_folha_na_arvore():
    r = gerar("S -> <A> fim\nA -> ε", semente=0)
    a = r["arvore"]["filhos"][0]
    assert a["filhos"] == [{"id": a["filhos"][0]["id"], "simbolo": {"eps": True},
                            "profundidade": 2, "filhos": []}]
    assert r["texto"] == "fim"


def test_profundidade_conta_como_nos_mocks():
    # Com limite 1, expande S (prof. 0) e A (prof. 1) e para ao tentar B (prof. 2).
    r = gerar("S -> <A>\nA -> <B>\nB -> fim", semente=0, max_profundidade=1)
    assert r["erro"]["codigo"] == "PROFUNDIDADE_EXCEDIDA"
    assert r["erro"]["detalhes"] == {"limite": 1, "nao_terminal": "B", "no": 2, "passo": 3}
    assert len(r["passos"]) == 3


def test_regras_no_formato_do_contrato():
    r = gerar("S -> <A> saiu / da toca\nA -> {0.5} o bode", semente=0)
    assert r["regras"][0] == {"id": 0, "cabeca": "S", "alternativa": 0,
                              "corpo": [{"nt": "A"}, {"t": " saiu \n da toca"}],
                              "peso": 1, "linha": 1}
    assert r["regras"][1]["peso"] == 0.5
    assert r["texto"] == "o bode saiu\nda toca"


def test_sem_producao_lista_os_usos_com_coluna():
    r = gerar("S -> <A> e <A>\nA -> <X>", semente=0)
    assert r["erro"]["codigo"] == "NAO_TERMINAL_SEM_PRODUCAO"
    assert r["erro"]["detalhes"] == {"nao_terminal": "X", "usos": [{"linha": 2, "coluna": 6}]}
    assert r["simbolo_inicial"] == "S"


@pytest.mark.parametrize(
    "bruto, limpo",
    [
        ("  a   b  ", "a b"),
        ("verso um \n  verso dois", "verso um\nverso dois"),
        ("a\n\n\n\nb", "a\n\nb"),
        ("Olá , mundo ! « causo » fim .", "Olá, mundo! «causo» fim."),
    ],
)
def test_normalizar(bruto, limpo):
    assert normalizar(bruto) == limpo
