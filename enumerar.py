"""Executa a enumeração de uma gramática .glc pelo terminal."""

import argparse
import json
from pathlib import Path

from motor import ErroGramatica, enumerar


def main():
    parser = argparse.ArgumentParser(description=__doc__, argument_default=argparse.SUPPRESS)
    parser.add_argument("arquivo", type=Path, help="arquivo .glc em UTF-8")
    parser.add_argument("-n", "--max-resultados", type=int, help="máximo de cadeias distintas")
    parser.add_argument("--max-expansoes", type=int, help="máximo de formas expandidas")
    parser.add_argument("--max-fila", type=int, help="máximo de formas pendentes")
    parser.add_argument("--max-simbolos", type=int, help="máximo de símbolos por forma")
    options = vars(parser.parse_args())
    path = options.pop("arquivo")
    try:
        result = enumerar(path.read_text(encoding="utf-8"), **options)
    except ErroGramatica as error:
        parser.error(f"{error.codigo} — {error.mensagem}")
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
