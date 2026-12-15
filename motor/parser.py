"""Parser do formato .glc descrito em FORMATO.md.

Lê o texto da gramática e devolve uma `Gramatica` com as regras já no formato
do contrato JSON (`{"id", "cabeca", "alternativa", "corpo", "peso", "linha"}`).
Qualquer problema que impeça gerar vira um `ErroGramatica` com o código do
contrato; problemas que não impedem viram avisos.

Linhas e colunas começam em 1. A coluna conta caracteres (não bytes) da linha
original, com o recuo incluído.
"""

from __future__ import annotations

import itertools
import math
import re
from dataclasses import dataclass, field
from typing import Optional

# Letras (com acento), dígitos e _, sem começar com dígito.
NOME_RE = re.compile(r"[^\W\d]\w*")
ESCAPAVEIS = set("<>|#{/\\")
EPSILON = "ε"
VAZIOS = (EPSILON, "eps")  # as duas formas de escrever a produção vazia


class ErroGramatica(Exception):
    """Erro que impede carregar a gramática. `codigo` é um código do contrato."""

    def __init__(self, codigo: str, mensagem: str, detalhes: Optional[dict] = None,
                 simbolo_inicial: Optional[str] = None):
        super().__init__(mensagem)
        self.codigo = codigo
        self.mensagem = mensagem
        self.detalhes = detalhes if detalhes is not None else {}
        self.simbolo_inicial = simbolo_inicial

    def como_dict(self) -> dict:
        return {"codigo": self.codigo, "mensagem": self.mensagem, "detalhes": self.detalhes}


@dataclass
class Gramatica:
    inicio: str
    regras: list  # dicts no formato do contrato, na ordem do arquivo
    por_cabeca: dict  # nome -> lista de ids de regra
    avisos: list = field(default_factory=list)


# Um caractere do corpo de uma regra, com a posição de onde veio.
@dataclass
class _Car:
    c: str
    linha: int
    coluna: int


@dataclass
class _RegraBruta:
    cabeca: str
    linha: int
    corpo: list  # lista de _Car, juntando as linhas de continuação


def _erro_sintaxe(mensagem: str, linha: int, coluna: int, linhas: list) -> ErroGramatica:
    trecho = linhas[linha - 1].strip() if 0 < linha <= len(linhas) else ""
    if len(trecho) > 60:
        trecho = trecho[:57] + "..."
    return ErroGramatica(
        "GRAMATICA_INVALIDA",
        f"Linha {linha}, coluna {coluna}: {mensagem}",
        {"linha": linha, "coluna": coluna, "trecho": trecho},
    )


def _sem_comentario(texto: str, numero: int) -> list:
    """Caracteres da linha até o primeiro # que não está escapado."""
    cars = []
    i = 0
    while i < len(texto):
        c = texto[i]
        if c == "#":
            break
        cars.append(_Car(c, numero, i + 1))
        if c == "\\" and i + 1 < len(texto):
            cars.append(_Car(texto[i + 1], numero, i + 2))
            i += 2
            continue
        i += 1
    while cars and cars[-1].c.isspace():
        cars.pop()
    return cars


def _acha_seta(cars: list) -> int:
    """Índice do primeiro '->' fora de escape, ou -1."""
    i = 0
    while i < len(cars) - 1:
        if cars[i].c == "\\":
            i += 2
            continue
        if cars[i].c == "-" and cars[i + 1].c == ">":
            return i
        i += 1
    return -1


@dataclass
class _Inicio:
    nome: str
    linha: int
    coluna: int  # coluna do '<' do nome


def _le_diretiva(cars: list, numero: int, linhas: list) -> _Inicio:
    """Lê uma linha sem recuo que começa com '@'. Só existe '@inicio <Nome>'."""
    primeiro = cars[0]
    palavra = "".join(c.c for c in itertools.takewhile(lambda c: not c.c.isspace(), cars))
    if palavra != "@inicio":
        raise _erro_sintaxe(f"diretiva desconhecida '{palavra}'. A única diretiva é "
                            "'@inicio <Nome>'.", numero, primeiro.coluna, linhas)
    resto = _apara(cars[len(palavra):])
    nome = "".join(c.c for c in resto[1:-1])
    if (len(resto) < 2 or resto[0].c != "<" or resto[-1].c != ">"
            or not NOME_RE.fullmatch(nome)):
        coluna = resto[0].coluna if resto else primeiro.coluna
        raise _erro_sintaxe("'@inicio' precisa de um nome entre '< >', como em "
                            "'@inicio <Cordel>'.", numero, coluna, linhas)
    return _Inicio(nome, numero, resto[0].coluna)


def _ler_linhas(linhas: list):
    """Agrupa as linhas em regras brutas (cabeça + corpo com continuações).

    Devolve (regras, inicio), em que `inicio` é o `@inicio` do arquivo ou None.
    """
    regras: list = []
    inicio: Optional[_Inicio] = None
    for numero, texto in enumerate(linhas, start=1):
        cars = _sem_comentario(texto, numero)
        if not cars or all(c.c.isspace() for c in cars):
            continue
        recuada = texto[0] in " \t"
        primeiro = next(c for c in cars if not c.c.isspace())

        if not recuada and primeiro.c == "@":
            diretiva = _le_diretiva(cars, numero, linhas)
            if inicio is not None:
                raise _erro_sintaxe(f"'@inicio' repetido: o símbolo inicial já foi escolhido "
                                    f"na linha {inicio.linha}. Deixe um '@inicio' só.",
                                    numero, primeiro.coluna, linhas)
            inicio = diretiva
            continue

        if recuada or primeiro.c == "|":
            if not regras:
                if primeiro.c == "|":
                    msg = "'|' de nova alternativa antes de qualquer regra."
                else:
                    msg = ("linha com recuo antes de qualquer regra. Uma linha recuada "
                           "continua a regra de cima, mas ainda não há regra.")
                raise _erro_sintaxe(msg, numero, primeiro.coluna, linhas)
            seta = _acha_seta(cars) if recuada else -1
            if seta >= 0:
                raise _erro_sintaxe(
                    "linha com recuo tem '->'. Uma linha recuada continua a regra de cima; "
                    "se é uma regra nova, tire o recuo. Para escrever '->' como texto, "
                    "use '-\\>'.", numero, cars[seta].coluna, linhas)
            # Continua a regra anterior, como se estivesse na mesma linha
            # separada por um espaço. Um '|' no começo abre nova alternativa.
            regras[-1].corpo.append(_Car(" ", numero, primeiro.coluna))
            regras[-1].corpo.extend(cars[cars.index(primeiro):])
            continue

        seta = _acha_seta(cars)
        if seta < 0:
            raise _erro_sintaxe(
                "falta '->'. Uma linha sem recuo precisa ser uma regra 'Nome -> ...' "
                "ou '@inicio <Nome>' (ou comentário, ou estar em branco).",
                numero, primeiro.coluna, linhas)
        cabeca = "".join(c.c for c in cars[:seta]).strip()
        if not NOME_RE.fullmatch(cabeca):
            if cabeca.startswith("<") and cabeca.endswith(">"):
                dica = " No lado esquerdo o nome vem sem '< >', como em 'Cordel -> ...'."
            else:
                dica = " O nome usa letras, dígitos e '_' e não pode começar com dígito."
            raise _erro_sintaxe(f"nome inválido no lado esquerdo: '{cabeca}'.{dica}",
                                numero, primeiro.coluna, linhas)
        regras.append(_RegraBruta(cabeca, numero, cars[seta + 2:]))
    return regras, inicio


def _separa_alternativas(corpo: list, linha_regra: int) -> list:
    """Divide o corpo nos '|' fora de escape. Devolve (separador, caracteres)."""
    alternativas = []
    atual: list = []
    separador = _Car("->", linha_regra, 0)
    i = 0
    while i < len(corpo):
        c = corpo[i]
        if c.c == "\\":
            atual.append(c)
            if i + 1 < len(corpo):
                atual.append(corpo[i + 1])
            i += 2
            continue
        if c.c == "|":
            alternativas.append((separador, atual))
            separador, atual = c, []
        else:
            atual.append(c)
        i += 1
    alternativas.append((separador, atual))
    return alternativas


def _apara(cars: list) -> list:
    ini, fim = 0, len(cars)
    while ini < fim and cars[ini].c.isspace():
        ini += 1
    while fim > ini and cars[fim - 1].c.isspace():
        fim -= 1
    return cars[ini:fim]


def _le_peso(cars: list, linhas: list):
    """Lê '{n}' no começo da alternativa. Devolve (peso, resto)."""
    if not cars or cars[0].c != "{":
        return 1, cars
    fecha = next((k for k, c in enumerate(cars) if c.c == "}"), -1)
    if fecha < 0:
        raise _erro_sintaxe("'{' de peso sem '}'.", cars[0].linha, cars[0].coluna, linhas)
    texto = "".join(c.c for c in cars[1:fecha]).strip()
    try:
        valor = float(texto)
    except ValueError:
        valor = math.nan
    if not math.isfinite(valor) or valor <= 0:
        raise _erro_sintaxe(f"peso '{{{texto}}}' inválido: o peso precisa ser um número positivo.",
                            cars[0].linha, cars[0].coluna, linhas)
    peso = int(valor) if valor.is_integer() else valor
    return peso, _apara(cars[fecha + 1:])


def _le_simbolos(cars: list, linhas: list, usos: list) -> list:
    """Transforma os caracteres de uma alternativa em símbolos do contrato."""
    corpo: list = []
    texto: list = []

    def fecha_terminal():
        if texto:
            corpo.append({"t": "".join(texto)})
            texto.clear()

    i = 0
    while i < len(cars):
        c = cars[i]
        if c.c == "\\":
            if i + 1 >= len(cars):
                raise _erro_sintaxe("'\\' no fim da alternativa, sem caractere para escapar.",
                                    c.linha, c.coluna, linhas)
            seguinte = cars[i + 1].c
            if seguinte not in ESCAPAVEIS:
                raise _erro_sintaxe(
                    f"escape desconhecido '\\{seguinte}'. Os escapes válidos são "
                    "\\< \\> \\| \\# \\{ \\/ \\\\.", c.linha, c.coluna, linhas)
            texto.append(seguinte)
            i += 2
        elif c.c == "<":
            fecha = next((k for k in range(i + 1, len(cars)) if cars[k].c == ">"), -1)
            if fecha < 0:
                raise _erro_sintaxe("'<' sem '>' correspondente.", c.linha, c.coluna, linhas)
            nome = "".join(x.c for x in cars[i + 1:fecha])
            if not NOME_RE.fullmatch(nome):
                raise _erro_sintaxe(
                    f"nome inválido '<{nome}>'. O nome usa letras, dígitos e '_' e não pode "
                    "começar com dígito. Para escrever '<' como texto, use '\\<'.",
                    c.linha, c.coluna, linhas)
            fecha_terminal()
            corpo.append({"nt": nome})
            usos.append((nome, c.linha, c.coluna))
            i = fecha + 1
        elif c.c == ">":
            raise _erro_sintaxe("'>' solto, sem '<' antes. Para escrever '>' como texto, use '\\>'.",
                                c.linha, c.coluna, linhas)
        elif c.c == "/":
            if i + 1 < len(cars) and cars[i + 1].c == "/":
                texto.append("\n\n")
                i += 2
            else:
                texto.append("\n")
                i += 1
        else:
            texto.append(c.c)
            i += 1
    fecha_terminal()
    return corpo


def _palavras(cars: list):
    """(palavra, primeiro caractere) de cada trecho separado por espaço."""
    palavra: list = []
    for c in cars + [_Car(" ", 0, 0)]:
        if c.c.isspace():
            if palavra:
                yield "".join(x.c for x in palavra), palavra[0]
                palavra = []
        else:
            palavra.append(c)


def _produtivos(regras: list) -> set:
    """Não-terminais que derivam algum texto só de terminais.

    Cada regra conta quantos não-terminais do corpo ainda não se sabe se são
    produtivos; quando a conta zera, a cabeça é produtiva. Tempo linear no
    tamanho da gramática (o ponto fixo ingênuo é quadrático numa cadeia longa).
    """
    faltam = []
    usado_em: dict = {}  # nome -> índices das regras que o usam, um por ocorrência
    pendentes = []
    for i, r in enumerate(regras):
        nts = [s["nt"] for s in r["corpo"] if "nt" in s]
        faltam.append(len(nts))
        for nome in nts:
            usado_em.setdefault(nome, []).append(i)
        if not nts:
            pendentes.append(r["cabeca"])
    produtivos: set = set()
    while pendentes:
        nome = pendentes.pop()
        if nome in produtivos:
            continue
        produtivos.add(nome)
        for i in usado_em.get(nome, ()):
            faltam[i] -= 1
            if faltam[i] == 0:
                pendentes.append(regras[i]["cabeca"])
    return produtivos


def _alcancaveis(inicio: str, regras: list, por_cabeca: dict) -> set:
    vistos = {inicio}
    pendentes = [inicio]
    while pendentes:
        nome = pendentes.pop()
        for i in por_cabeca.get(nome, ()):
            for s in regras[i]["corpo"]:
                if "nt" in s and s["nt"] not in vistos:
                    vistos.add(s["nt"])
                    pendentes.append(s["nt"])
    return vistos


def analisar(texto: str) -> Gramatica:
    """Lê e valida a gramática. Levanta `ErroGramatica` se não der para gerar."""
    texto = texto.lstrip("﻿").replace("\r\n", "\n").replace("\r", "\n")
    linhas = texto.split("\n")

    brutas, diretiva = _ler_linhas(linhas)
    # Só com '@inicio <S>' e nenhuma regra, o erro é o do símbolo sem regra
    # (NAO_TERMINAL_SEM_PRODUCAO, mais abaixo), que diz o que falta.
    if not brutas and not diretiva:
        raise ErroGramatica(
            "GRAMATICA_VAZIA",
            "A gramática não tem nenhuma regra: o texto está vazio ou só tem comentários. "
            "Escreva pelo menos uma regra, como 'Inicio -> texto'.")

    # Sem @inicio, o símbolo inicial é o lado esquerdo da primeira regra.
    inicio = diretiva.nome if diretiva else brutas[0].cabeca
    regras: list = []
    por_cabeca: dict = {}
    usos: list = []  # (nome, linha, coluna) de cada <Nome> no lado direito e no @inicio
    if diretiva:
        usos.append((diretiva.nome, diretiva.linha, diretiva.coluna))

    for bruta in brutas:
        for separador, cars in _separa_alternativas(bruta.corpo, bruta.linha):
            cars = _apara(cars)
            if not cars:
                coluna = separador.coluna if separador.coluna else 1
                raise _erro_sintaxe("alternativa vazia. Para a produção vazia, escreva 'ε' "
                                    "ou 'eps'.", separador.linha, coluna, linhas)
            linha_alt = cars[0].linha
            peso, cars = _le_peso(cars, linhas)
            if not cars:
                raise _erro_sintaxe("alternativa vazia depois do peso. Para a produção vazia, "
                                    "escreva 'ε' ou 'eps'.", linha_alt, 1, linhas)
            if "".join(c.c for c in cars) in VAZIOS:
                corpo = []
            elif vazio := next(((p, c) for p, c in _palavras(cars) if p in VAZIOS), None):
                palavra, onde = vazio
                raise _erro_sintaxe(f"'{palavra}' (produção vazia) precisa ficar sozinho na "
                                    "alternativa.", onde.linha, onde.coluna, linhas)
            else:
                corpo = _le_simbolos(cars, linhas, usos)
            ids = por_cabeca.setdefault(bruta.cabeca, [])
            regra = {
                "id": len(regras),
                "cabeca": bruta.cabeca,
                "alternativa": len(ids),
                "corpo": corpo,
                "peso": peso,
                "linha": linha_alt,
            }
            ids.append(regra["id"])
            regras.append(regra)

    # <Nome> usado (no corpo ou no @inicio) sem nenhuma regra Nome -> ...
    usos.sort(key=lambda u: (u[1], u[2]))
    faltando = [nome for nome, _, _ in usos if nome not in por_cabeca]
    if faltando:
        nome = faltando[0]
        outros = sorted(set(faltando) - {nome})
        if diretiva and nome == diretiva.nome:
            mensagem = (f"O símbolo inicial <{nome}>, escolhido no '@inicio' da linha "
                        f"{diretiva.linha}, não tem nenhuma regra. Defina uma linha "
                        f"'{nome} -> ...' ou corrija o nome.")
        else:
            mensagem = (f"O não-terminal <{nome}> é usado mas não tem nenhuma regra. "
                        f"Defina uma linha '{nome} -> ...' ou corrija o nome.")
        if outros:
            mensagem += " Também estão sem regra: " + ", ".join(f"<{n}>" for n in outros) + "."
        raise ErroGramatica(
            "NAO_TERMINAL_SEM_PRODUCAO", mensagem,
            {"nao_terminal": nome,
             "usos": [{"linha": l, "coluna": c} for n, l, c in usos if n == nome]},
            simbolo_inicial=inicio)

    # Não-terminal que nunca chega a um texto só de terminais.
    produtivos = _produtivos(regras)
    improdutivos = [n for n in por_cabeca if n not in produtivos]
    if improdutivos:
        nome = improdutivos[0]
        linha = regras[por_cabeca[nome][0]]["linha"]
        raise ErroGramatica(
            "NAO_TERMINAL_IMPRODUTIVO",
            f"O não-terminal <{nome}> nunca termina: toda alternativa dele acaba voltando a "
            "um não-terminal que também não termina (recursão sem caso base). "
            "Acrescente uma alternativa só com texto ou que leve a uma que termine.",
            {"nao_terminal": nome, "linha": linha, "coluna": 1,
             "nao_terminais": improdutivos},
            simbolo_inicial=inicio)

    avisos = []
    alcancaveis = _alcancaveis(inicio, regras, por_cabeca)
    for nome in por_cabeca:
        if nome not in alcancaveis:
            avisos.append({
                "codigo": "NAO_TERMINAL_INALCANCAVEL",
                "mensagem": f"O não-terminal <{nome}> tem regra, mas nunca é usado a partir "
                            f"do símbolo inicial <{inicio}>.",
                "nao_terminal": nome,
                "linha": regras[por_cabeca[nome][0]]["linha"],
            })

    return Gramatica(inicio=inicio, regras=regras, por_cabeca=por_cabeca, avisos=avisos)
