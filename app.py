"""Servidor FastAPI do gerador de cordel.

Serve a página em static/ e expõe POST /api/gerar, que chama o motor
(`motor.gerar`) e devolve o objeto do contrato.

Para testar as telas sem depender da gramática, ?mock=<nome> devolve uma
saída falsa de exemplos/: ok, erro-profundidade, erro-passos,
erro-sem-producao, erro-sintaxe, erro-improdutivo ou erro-vazia.
"""

import json
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from motor import gerar

RAIZ = Path(__file__).resolve().parent
STATIC = RAIZ / "static"
EXEMPLOS = RAIZ / "exemplos"
GRAMATICAS = RAIZ / "gramaticas"

app = FastAPI(title="Gerador de cordel com GLC")


@app.exception_handler(RequestValidationError)
async def pedido_invalido(request: Request, exc: RequestValidationError) -> JSONResponse:
    # O 422 padrão devolve, em detail[].input, o valor recusado inteiro: uma
    # gramática grande demais voltaria toda na resposta. Fica só onde e por quê.
    detalhes = [{k: v for k, v in e.items() if k in ("type", "loc", "msg", "ctx")}
                for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(detalhes)})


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
    # O cordel.glc tem 12 mil caracteres; 100 mil sobram para qualquer gramática
    # escrita à mão e mantêm a análise (linear no tamanho) instantânea.
    gramatica: str = Field(max_length=100_000)
    # Inteiro que o JavaScript representa sem perder precisão.
    semente: Optional[int] = Field(None, ge=-(2**53 - 1), le=2**53 - 1)
    # Tetos para o servidor não ficar sem memória. Cada passo do JSON guarda a
    # pilha, a saída e a forma sentencial inteiras, então o JSON cresce com o
    # QUADRADO do número de passos e com o tamanho dos terminais. Os passos
    # limitam o número; o motor ainda para com TAMANHO_EXCEDIDO antes de a
    # resposta inteira passar de 20 MB em UTF-8 (motor.gerador.MAX_TAMANHO),
    # o que cobre terminais longos e alternativas largas. Pico de RAM medido
    # no pior caso: ~100 MiB; ~150 MiB com texto ASCII misturado a emoji, que
    # o Python guarda com 4 bytes por caractere. O cordel.glc usa no máximo
    # 236 passos e 2 MB em 2000 sementes.
    max_profundidade: int = Field(50, ge=1, le=500)
    max_passos: int = Field(1000, ge=1, le=2000)


@app.post("/api/gerar")
def gerar_rota(pedido: PedidoGerar, response: Response, mock: Optional[str] = None) -> dict:
    # A resposta é sempre o objeto do contrato, com HTTP 200 mesmo quando ok=false.
    if mock is not None:
        if mock not in MOCKS:
            raise HTTPException(404, f"Mock desconhecido: {mock!r}. Use um de: {', '.join(MOCKS)}.")
        arquivo = MOCKS[mock]
        response.headers["X-Motor"] = "mock"
        response.headers["X-Mock-Arquivo"] = arquivo
        with open(EXEMPLOS / arquivo, encoding="utf-8") as f:
            return json.load(f)
    res = gerar(pedido.gramatica, pedido.semente, pedido.max_profundidade, pedido.max_passos)
    # Serializa com o json da biblioteca padrão: o serializador do FastAPI
    # (pydantic) desiste de árvores fundas ("Circular reference detected
    # (depth exceeded)") e respondia 500 já com max_profundidade=300.
    return Response(json.dumps(res, ensure_ascii=False), media_type="application/json",
                    headers={"X-Motor": "real"})


@app.get("/", include_in_schema=False)
def pagina() -> FileResponse:
    return FileResponse(STATIC / "index.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> FileResponse:
    # Navegadores pedem /favicon.ico mesmo com o <link rel="icon">; devolve o SVG.
    return FileResponse(STATIC / "favicon.svg", media_type="image/svg+xml")


# A página carrega gramaticas/cordel.glc ao abrir (e o Caderno, a de expressões);
# exemplos/ tem as saídas falsas.
app.mount("/gramaticas", StaticFiles(directory=GRAMATICAS), name="gramaticas")
app.mount("/exemplos", StaticFiles(directory=EXEMPLOS), name="exemplos")
app.mount("/static", StaticFiles(directory=STATIC), name="static")
