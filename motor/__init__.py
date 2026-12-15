"""Motor do gerador de cordel: parser do .glc e gerador com pilha explícita.

Uso:
    from motor import gerar
    resultado = gerar(texto_da_gramatica, semente=42)
"""

from .gerador import gerar, normalizar, validar
from .parser import ErroGramatica, Gramatica, analisar

__all__ = ["gerar", "validar", "normalizar", "analisar", "ErroGramatica", "Gramatica"]
