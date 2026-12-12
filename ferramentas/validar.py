#!/usr/bin/env python3
"""Valida um arquivo .glc (ver FORMATO.md) e, opcionalmente, gera amostras.

Ferramenta de apoio para escrever e testar a gramática; não é o motor oficial.
"""
import argparse
import json
import random
import re
import sys

NOME = re.compile(r"[^\W\d]\w*")
REGRA = re.compile(r"^\s*([^\W\d]\w*)\s*->(.*)$")
ESCAPES = {"<", ">", "|", "#", "\\"}


class ErroGramatica(Exception):
    pass


def remover_comentario(linha):
    i = 0
    while i < len(linha):
        if linha[i] == "\\":
            i += 2
            continue
        if linha[i] == "#":
            return linha[:i]
        i += 1
    return linha


def dividir_alternativas(corpo):
    partes, atual, i = [], "", 0
    while i < len(corpo):
        c = corpo[i]
        if c == "\\" and i + 1 < len(corpo):
            atual += corpo[i:i + 2]
            i += 2
            continue
        if c == "|":
            partes.append(atual)
            atual = ""
        else:
            atual += c
        i += 1
    partes.append(atual)
    return partes


def simbolos(alt, nlinha):
    """Converte o texto de uma alternativa numa lista de {'t':..} / {'n':..}."""
    alt = alt.strip()
    if alt == "ε":
        return []
    if not alt:
        raise ErroGramatica(f"linha {nlinha}: alternativa vazia (use ε)")
    res, texto, i = [], "", 0
    while i < len(alt):
        c = alt[i]
        if c == "\\":
            if i + 1 >= len(alt) or alt[i + 1] not in ESCAPES:
                raise ErroGramatica(f"linha {nlinha}: escape inválido")
            texto += alt[i + 1]
            i += 2
        elif c == "<":
            fim = alt.find(">", i)
            nome = alt[i + 1:fim] if fim != -1 else ""
            if fim == -1 or not NOME.fullmatch(nome):
                raise ErroGramatica(f"linha {nlinha}: não-terminal mal formado perto de {alt[i:i+20]!r}")
            if texto:
                res.append({"t": texto})
                texto = ""
            res.append({"n": nome})
            i = fim + 1
        elif c == ">":
            raise ErroGramatica(f"linha {nlinha}: '>' solto (use \\>)")
        else:
            texto += c
            i += 1
    if texto:
        res.append({"t": texto})
    return res


def ler(caminho):
    regras, inicio, ultima = {}, None, None
    with open(caminho, encoding="utf-8") as f:
        for n, linha in enumerate(f, 1):
            linha = remover_comentario(linha.rstrip("\n"))
            if not linha.strip():
                continue
            m = REGRA.match(linha)
            if m:
                ultima, corpo = m.group(1), m.group(2)
                inicio = inicio or ultima
            elif linha.lstrip().startswith("|") and ultima:
                corpo = linha.lstrip()[1:]
            else:
                raise ErroGramatica(f"linha {n}: esperado 'Nome -> ...' ou continuação com '|'")
            alts = regras.setdefault(ultima, [])
            alts.extend(simbolos(a, n) for a in dividir_alternativas(corpo))
    if not inicio:
        raise ErroGramatica("arquivo sem regras")
    return {"inicio": inicio, "regras": regras}


def alturas(g):
    """Menor altura de derivação de cada não-terminal (ausente = improdutivo)."""
    alt = {}
    mudou = True
    while mudou:
        mudou = False
        for nome, alts in g["regras"].items():
            for a in alts:
                filhos = [alt.get(s["n"]) for s in a if "n" in s]
                if None in filhos:
                    continue
                h = 1 + max(filhos, default=0)
                if h < alt.get(nome, float("inf")):
                    alt[nome] = h
                    mudou = True
    return alt


def verificar(g):
    erros, avisos = [], []
    regras = g["regras"]
    usados = {s["n"] for alts in regras.values() for a in alts for s in a if "n" in s}
    for nome in sorted(usados - regras.keys()):
        erros.append(f"<{nome}> é usado mas não tem regra")
    if erros:
        return erros, avisos
    h = alturas(g)
    for nome in sorted(regras.keys() - h.keys()):
        erros.append(f"{nome} é improdutivo (nunca termina em texto)")
    vistos, pilha = {g["inicio"]}, [g["inicio"]]
    while pilha:
        for a in regras[pilha.pop()]:
            for s in a:
                if "n" in s and s["n"] not in vistos:
                    vistos.add(s["n"])
                    pilha.append(s["n"])
    for nome in sorted(regras.keys() - vistos):
        avisos.append(f"{nome} é inalcançável a partir de {g['inicio']}")
    return erros, avisos


def gerar(g, rng, prof_max=8):
    h = alturas(g)

    def altura_alt(a):
        return 1 + max((h[s["n"]] for s in a if "n" in s), default=0)

    def expandir(nome, prof):
        alts = g["regras"][nome]
        if prof >= prof_max:  # passou do limite: só alternativas de menor altura
            menor = min(map(altura_alt, alts))
            alts = [a for a in alts if altura_alt(a) == menor]
        a = rng.choice(alts)
        return "".join(s["t"] if "t" in s else expandir(s["n"], prof + 1) for s in a)

    texto = re.sub(r"\s+", " ", expandir(g["inicio"], 0)).strip()
    texto = re.sub(r"\s+([.,;:!?»])", r"\1", texto)
    return re.sub(r"«\s+", "«", texto)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("arquivo")
    p.add_argument("-n", "--amostras", type=int, default=0, help="quantos textos gerar")
    p.add_argument("-s", "--semente", type=int, help="semente do sorteio")
    p.add_argument("-p", "--profundidade", type=int, default=40, help="profundidade máxima de expansão")
    p.add_argument("--json", action="store_true", help="imprime a gramática em JSON")
    args = p.parse_args()

    try:
        g = ler(args.arquivo)
    except (ErroGramatica, OSError) as e:
        sys.exit(f"erro: {e}")
    erros, avisos = verificar(g)
    for a in avisos:
        print(f"aviso: {a}", file=sys.stderr)
    for e in erros:
        print(f"erro: {e}", file=sys.stderr)
    if erros:
        sys.exit(1)

    if args.json:
        print(json.dumps(g, ensure_ascii=False, indent=2))
        return
    n_alts = sum(len(a) for a in g["regras"].values())
    print(f"ok: {len(g['regras'])} não-terminais, {n_alts} alternativas, início = {g['inicio']}")
    rng = random.Random(args.semente)
    for i in range(args.amostras):
        print(f"\n--- {i + 1} ---\n{gerar(g, rng, args.profundidade)}")


if __name__ == "__main__":
    main()
