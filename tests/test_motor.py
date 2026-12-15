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


# ---------- formato 1.1: @inicio e eps ----------

from motor import analisar, validar  # noqa: E402


def test_inicio_antes_das_regras_e_inalcancavel_pela_ordem():
    r = gerar("@inicio <B>\nA -> a\nB -> b", semente=0)
    assert r["simbolo_inicial"] == "B" and r["texto"] == "b"
    assert [a["nao_terminal"] for a in r["avisos"]] == ["A"]


@pytest.mark.parametrize("linha", ["@comeco <S>", "@inicio", "@inicio <1S>", "@inicio <S> x"])
def test_diretiva_invalida(linha):
    e = validar(f"{linha}\nS -> x")["erro"]
    assert e["codigo"] == "GRAMATICA_INVALIDA" and e["detalhes"]["linha"] == 1


def test_inicio_inexistente_tem_mensagem_propria():
    e = validar("S -> <X>\n@inicio <Nada>")["erro"]
    assert e["codigo"] == "NAO_TERMINAL_SEM_PRODUCAO"
    assert e["detalhes"]["nao_terminal"] == "X"  # o uso que vem primeiro no arquivo
    e = validar("S -> x\n@inicio <Nada>")["erro"]
    assert "@inicio" in e["mensagem"] and e["detalhes"]["usos"] == [{"linha": 2, "coluna": 9}]


def test_linha_recuada_com_seta_aponta_a_seta():
    e = validar("S -> x\n   A -> y")["erro"]
    assert e["codigo"] == "GRAMATICA_INVALIDA"
    assert (e["detalhes"]["linha"], e["detalhes"]["coluna"]) == (2, 6)
    assert "recuo" in e["mensagem"]


@pytest.mark.parametrize("corpo, coluna", [("x eps", 8), ("ε <A>", 6), ("{2} eps eps", 10)])
def test_vazio_misturado_aponta_a_palavra(corpo, coluna):
    e = validar(f"S -> {corpo}\nA -> a")["erro"]
    assert e["codigo"] == "GRAMATICA_INVALIDA"
    assert (e["detalhes"]["linha"], e["detalhes"]["coluna"]) == (1, coluna)


def test_eps_dentro_de_palavra_e_texto():
    assert gerar("S -> passos | {0.0001} eps", semente=1)["texto"] == "passos"
    assert gerar("S -> <A>eps\nA -> eps", semente=1)["texto"] == "eps"


def test_cordel_continua_valido_no_11():
    assert gerar(CORDEL, semente=7) == gerar(CORDEL, semente=7)
    assert validar(CORDEL)["ok"]


def _tempo_analise(n):
    import time
    g = "\n".join(f"A{i} -> <A{i + 1}>" for i in range(n)) + f"\nA{n} -> x"
    t = time.perf_counter()
    assert analisar(g).inicio == "A0"
    return time.perf_counter() - t


def test_analise_linear_em_gramatica_longa():
    # Uma cadeia A0 -> <A1> -> ... era quadrática (10 s com 9 mil regras).
    # Compara proporções, não segundos, para não depender da máquina: com o
    # quádruplo de regras, o tempo linear cresce ~4x; o quadrático, ~16x.
    _tempo_analise(500)  # aquece
    pequeno = min(_tempo_analise(2000) for _ in range(3))
    grande = min(_tempo_analise(8000) for _ in range(3))
    assert grande / pequeno < 9


def test_so_inicio_sem_regras_e_sem_producao():
    e = validar("@inicio <S>  # e mais nada")["erro"]
    assert e["codigo"] == "NAO_TERMINAL_SEM_PRODUCAO"
    assert e["detalhes"] == {"nao_terminal": "S", "usos": [{"linha": 1, "coluna": 9}]}
    assert validar("# nada")["erro"]["codigo"] == "GRAMATICA_VAZIA"


# ---------- teto de tamanho da resposta ----------

def _bytes_resposta(r):
    import json
    return len(json.dumps(r, ensure_ascii=False).encode("utf-8"))


def _arvore_coerente(r):
    """Nenhum nó da árvore aponta para um passo que não foi registrado, e os
    símbolos da pilha do último passo ainda não foram processados."""
    nos = []
    def anda(no):
        nos.append(no)
        for f in no["filhos"]:
            anda(f)
    anda(r["arvore"])
    assert len(nos) == r["estatisticas"]["nos"]
    assert all(no.get("passo", -1) < len(r["passos"]) for no in nos)
    por_id = {no["id"]: no for no in nos}
    for s in r["passos"][-1]["pilha"] if r["passos"] else []:
        if "no" in s:
            assert "passo" not in por_id[s["no"]]


def test_tamanho_excedido_para_com_derivacao_parcial():
    r = gerar("S -> {1000} <X><S> | x\nX -> " + "a" * 500, semente=1,
              max_passos=2000, max_tamanho=200_000)
    assert not r["ok"] and r["parcial"]
    assert r["erro"]["codigo"] == "TAMANHO_EXCEDIDO"
    d = r["erro"]["detalhes"]
    assert d["limite"] == 200_000 and d["tamanho"] + d["tamanho_passo"] > 200_000
    assert d["passo"] == len(r["passos"]) < 2000
    assert r["parametros"]["max_tamanho"] == 200_000
    assert _bytes_resposta(r) <= 200_000
    _arvore_coerente(r)


def test_tamanho_vale_para_o_passo_fim():
    # Revisão do Gustavo (P1): o passo "fim" entrava sem conferir o teto.
    g = "S -> " + "x" * 20_000
    cheio = _bytes_resposta(gerar(g, semente=0))
    r = gerar(g, semente=0, max_tamanho=cheio - 1)
    assert not r["ok"] and r["erro"]["codigo"] == "TAMANHO_EXCEDIDO"
    assert r["passos"][-1]["acao"] != "fim"
    assert _bytes_resposta(r) <= cheio - 1
    _arvore_coerente(r)
    assert gerar(g, semente=0, max_tamanho=cheio + 3000)["ok"]


def test_resposta_minima_maior_que_o_teto():
    # Revisão (R2): se nem as regras cabem, para no passo 0 com esse mínimo.
    r = gerar("S -> " + "<A>" * 5000 + "\nA -> x", semente=0, max_tamanho=10_000)
    assert r["erro"]["codigo"] == "TAMANHO_EXCEDIDO" and r["passos"] == []
    with pytest.raises(ValueError):
        gerar("S -> x", semente=0, max_tamanho=600)


def test_erro_de_profundidade_com_nome_longo_cabe_no_teto():
    # Revisão (R1): a mensagem repete o nome do não-terminal; com um nome de
    # milhares de caracteres, ela passava da reserva fixa.
    nome = "Z" * 5000
    g = ("S -> " + "<E>" * 300 + "<A>\nE -> eps\nA -> <" + nome + ">\n" + nome + " -> x")
    cheio = _bytes_resposta(gerar(g, semente=0, max_profundidade=1))
    for limite in range(cheio - 30_000, cheio + 30_000, 997):
        r = gerar(g, semente=0, max_profundidade=1, max_tamanho=limite)
        assert r["erro"]["codigo"] in ("PROFUNDIDADE_EXCEDIDA", "TAMANHO_EXCEDIDO")
        assert _bytes_resposta(r) <= limite, limite
        _arvore_coerente(r)


@pytest.mark.parametrize("caractere", ["a", "é", "😀"])
def test_tamanho_conta_bytes_utf8(caractere):
    # Revisão do Gustavo (P2): contando caracteres, "😀" dava ~200 MB.
    g = "S -> " + "<A>" * 100 + "\nA -> " + caractere * 300
    r = gerar(g, semente=0, max_passos=1000, max_tamanho=2_000_000)
    assert r["erro"]["codigo"] == "TAMANHO_EXCEDIDO"
    assert 1_500_000 < _bytes_resposta(r) <= 2_000_000
    _arvore_coerente(r)


def test_tamanho_cobre_alternativa_larga():
    r = gerar("S -> " + "<A>" * 3000 + "\nA -> ε", semente=1, max_tamanho=1_000_000)
    assert r["erro"]["codigo"] == "TAMANHO_EXCEDIDO"
    assert _bytes_resposta(r) <= 1_000_000
    _arvore_coerente(r)


def test_tamanho_invalido():
    with pytest.raises(ValueError):
        gerar("S -> x", max_tamanho=0)


def test_api_recusa_gramatica_grande_demais_sem_ecoar():
    pytest.importorskip("httpx")  # o TestClient precisa dele
    from fastapi.testclient import TestClient
    from app import app
    c = TestClient(app)
    r = c.post("/api/gerar", json={"gramatica": "S -> " + "😀" * 100_000})
    assert r.status_code == 422
    assert len(r.content) < 1000  # sem devolver a gramática (revisão, P4)
    erro, = r.json()["detail"]
    assert erro["loc"] == ["body", "gramatica"] and "input" not in erro
    r = c.post("/api/gerar", json={"gramatica": "S -> x", "semente": 1})
    assert r.status_code == 200 and r.json()["texto"] == "x"
