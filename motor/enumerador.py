"""Enumeração por busca em largura com derivações mais à esquerda."""

from collections import deque

from .gerador import normalizar
from .parser import analisar


def _symbols(body):
    """Pares imutáveis distinguem o terminal 'A' do não-terminal <A>."""
    return tuple(("nt", s["nt"]) if "nt" in s else ("t", s["t"]) for s in body)


def enumerar(
    gramatica: str,
    *,
    max_resultados: int = 10,
    max_expansoes: int = 20_000,
    max_fila: int = 20_000,
    max_simbolos: int = 256,
) -> dict:
    """Enumera textos distintos por número de expansões, na ordem das regras.

    Cada expansão retira uma forma da fila e considera todas as alternativas
    do primeiro não-terminal. O retorno indica se a fila foi esgotada ou qual
    limite interrompeu a busca. Gramáticas inválidas levantam ErroGramatica.
    """
    limits = {
        "max_resultados": max_resultados,
        "max_expansoes": max_expansoes,
        "max_fila": max_fila,
        "max_simbolos": max_simbolos,
    }
    for name, value in limits.items():
        if type(value) is not int or value < 1:
            raise ValueError(f"{name} precisa ser um inteiro positivo")

    grammar = analisar(gramatica)
    bodies = [_symbols(rule["corpo"]) for rule in grammar.regras]
    start = (("nt", grammar.inicio),)
    queue = deque([start])
    visited = {start}
    results = []
    emitted = set()
    expansions = 0

    def finish(limit=None):
        return {
            "cadeias": results,
            "completa": limit is None,
            "limite": limit,
            "expansoes": expansions,
            "avisos": grammar.avisos,
        }

    while queue:
        if expansions == max_expansoes:
            return finish("max_expansoes")
        form = queue.popleft()
        expansions += 1
        # Só entram na fila formas que ainda contêm algum não-terminal.
        index = next(i for i, (kind, _) in enumerate(form) if kind == "nt")
        name = form[index][1]
        rule_ids = grammar.por_cabeca[name]
        for rule_id in rule_ids:
            body = bodies[rule_id]
            if len(form) - 1 + len(body) > max_simbolos:
                return finish("max_simbolos")
            child = form[:index] + body + form[index + 1:]
            if any(kind == "nt" for kind, _ in child):
                if child in visited:
                    continue
                if len(queue) == max_fila:
                    return finish("max_fila")
                visited.add(child)
                queue.append(child)
                continue

            # Folhas já estão em ordem BFS. Uma forma sem símbolos produz "".
            text = normalizar("".join(value for _, value in child))
            if text in emitted:
                continue
            emitted.add(text)
            results.append(text)
            if len(results) == max_resultados and (queue or rule_id != rule_ids[-1]):
                return finish("max_resultados")

    return finish()
