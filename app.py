"""Servidor FastAPI do gerador de cordel.

Serve a página em static/ e expõe POST /api/gerar.

Por enquanto /api/gerar devolve uma saída falsa de exemplos/: por padrão
saida-falsa-ok.json; com ?mock=erro-profundidade (ou erro-passos,
erro-sem-producao, erro-sintaxe, erro-improdutivo, erro-vazia) devolve o arquivo saida-falsa-<mock>.json, para testar a tela.
Quando o motor existir, troque o corpo de `gerar_rota` por uma chamada a
`gerar(gramatica, semente, max_profundidade, max_passos)`.
"""

import json
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

RAIZ = Path(__file__).resolve().parent
STATIC = RAIZ / "static"
EXEMPLOS = RAIZ / "exemplos"

app = FastAPI(title="Gerador de cordel com GLC")


# Saídas falsas que o mock pode devolver (?mock=<nome>). Lista fechada:
# o nome vira caminho de arquivo, então nada fora daqui é aceito.
MOCKS = {
    "ok": "saida-falsa-ok.json",
    "erro-profundidade": "saida-falsa-erro-profundidade.json",
    "erro-sem-producao": "saida-falsa-erro-sem-producao.json",
    "erro-sintaxe": "saida-falsa-erro-sintaxe.json",
    "erro-improdutivo": "saida-falsa-erro-improdutivo.json",
    "erro-vazia": "saida-falsa-erro-vazia.json",
    "erro-passos": "saida-falsa-erro-passos.json",
}


class PedidoGerar(BaseModel):
    gramatica: str
    semente: Optional[int] = None
    max_profundidade: int = Field(50, ge=1)
    max_passos: int = Field(10000, ge=1)


@app.post("/api/gerar")
def gerar_rota(pedido: PedidoGerar, response: Response, mock: Optional[str] = None) -> dict:
    # TODO(Pierre): trocar o mock pelo motor real, algo como:
    #   from motor import gerar
    #   return gerar(pedido.gramatica, pedido.semente,
    #                pedido.max_profundidade, pedido.max_passos)
    # A resposta é sempre o objeto do contrato, com HTTP 200 mesmo quando ok=false.
    arquivo = MOCKS.get(mock or "ok", MOCKS["ok"])
    response.headers["X-Motor"] = "mock"
    response.headers["X-Mock-Arquivo"] = arquivo
    with open(EXEMPLOS / arquivo, encoding="utf-8") as f:
        return json.load(f)


@app.get("/", include_in_schema=False)
def pagina() -> FileResponse:
    return FileResponse(STATIC / "index.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> FileResponse:
    # Navegadores pedem /favicon.ico mesmo com o <link rel="icon">; devolve o SVG.
    return FileResponse(STATIC / "favicon.svg", media_type="image/svg+xml")


# Gramáticas de exemplo (a página carrega exemplos/cordel.glc ao abrir).
app.mount("/exemplos", StaticFiles(directory=EXEMPLOS), name="exemplos")
# Gramáticas do projeto (o Caderno carrega a de expressões aritméticas daqui).
app.mount("/gramaticas", StaticFiles(directory=RAIZ / "gramaticas"), name="gramaticas")
app.mount("/static", StaticFiles(directory=STATIC), name="static")
