# Gerador de cordel com GLC

Projeto 2 de Linguagens Formais e Computabilidade: geração de texto com
gramáticas livres de contexto (seção 2.6 do enunciado).

*Link do vídeo:* [Apresentação](https://drive.google.com/file/d/1tp-YjpwtBZdmZGJ0wBXEuN-3I_cpfDv1/view?usp=sharing)

O programa lê uma gramática num arquivo `.glc` e sorteia um texto a partir
dela. A gramática principal escreve cordel: sextilhas de 7 sílabas, rimando
os versos 2, 4 e 6. No meio da história, um cantador pode contar outro causo,
entre « », e esse causo pode ter outro cantador dentro, e assim por diante. O
aninhamento dos « » é o motivo de usar uma GLC e não uma expressão regular.

A interface mostra o cordel como um folheto e também cada passo da
derivação: a pilha, a forma sentencial e a árvore de derivação.

## Como rodar

Precisa de Python 3 (testado com o 3.12 e o 3.14).

```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --reload
```

Depois, abra http://127.0.0.1:8000. A página já abre com a gramática de
cordel no caderno; o botão "Quero um cordel" gera um. No caderno dá para
colar ou carregar outra gramática, ou usar o exemplo de expressões
aritméticas.

Para ver uma tela de erro sem precisar de uma gramática com erro, abra a
página com `?mock=<nome>`, por exemplo `/?mock=erro-profundidade`. Os nomes
estão em `app.py`.

## Testes

```
pip install pytest httpx
python -m pytest
```

## Usar o motor direto no Python

```python
from motor import gerar

texto = open("gramaticas/cordel.glc", encoding="utf-8").read()
resultado = gerar(texto, semente=6)
print(resultado["texto"])
```

`gerar(gramatica, semente=None, max_profundidade=50, max_passos=10000, max_tamanho=20_000_000)`
devolve um dicionário com o texto, os passos da derivação, a árvore e, se
der errado, o erro. A mesma semente gera sempre o mesmo cordel. Sem
semente, o motor sorteia uma e devolve a que usou. Para só checar uma
gramática, sem gerar, use `validar(gramatica)`.

## Limites

Cada passo do JSON guarda a pilha, a saída e a forma sentencial inteiras,
então a resposta cresce com o quadrado do número de passos e com o tamanho
dos terminais. Por isso a geração tem limites, e a página (`POST /api/gerar`)
tem tetos:

| Limite | No motor | Pela página | Quando passa |
|---|---|---|---|
| `max_profundidade` | padrão 50 | até 500 | erro `PROFUNDIDADE_EXCEDIDA` |
| `max_passos` | padrão 10000 | padrão 1000, até 2000 | erro `PASSOS_EXCEDIDOS` |
| `max_tamanho` | padrão 20 MB, mínimo 10 mil bytes | fixo em 20 MB | erro `TAMANHO_EXCEDIDO` |
| tamanho da gramática | sem limite | até 100 mil caracteres | HTTP 422 |

Nos três primeiros, a resposta volta com `parcial: true` e os passos até onde
a geração chegou, para a página mostrar onde parou.

`max_tamanho` é o tamanho da **resposta inteira** em JSON UTF-8: regras,
passos, árvore, texto e erro. Um passo que não cabe não é aplicado, então a
derivação parcial para num estado coerente. A única exceção é quando nem a
resposta sem passos (com as regras) cabe: aí a geração para no passo 0 e a
resposta sai com esse mínimo. A RAM do servidor é maior que a resposta, e
o pico depende da gramática e da versão do Python: nos piores casos que
medimos com 20 MB, ficou entre ~100 e ~180 MiB. O mais pesado é texto ASCII
misturado a emoji, que o Python guarda com 4 bytes por caractere.

O `cordel.glc` fica longe desses tetos: em 2000 sementes, usa no máximo 236
passos e cerca de 2 MB de resposta (a maior teve 2.010.215 bytes).

## Como funciona

O gerador é o autômato com pilha da conversão GLC → AP (Sipser, seção 2.2).
A pilha começa com o fundo `$` e o símbolo inicial. Em cada passo:

- se o topo é um não-terminal, ele sai da pilha e entra o corpo de uma regra
  sorteada de acordo com os pesos (`expandir`);
- se o topo é um terminal, ele sai da pilha e vai para o texto (`emitir`);
- se o topo é `$`, a derivação termina (`fim`).

Não há recursão no código: a derivação inteira vive na pilha. Os passos
`expandir`, em ordem, formam a derivação mais à esquerda. Uma gramática
recursiva pode demorar para terminar, por isso os [limites](#limites).

## Erros e avisos

Uma gramática com erro não gera nada, e a resposta diz o código, a linha e
o motivo. A página tem uma tela própria para cada erro da tabela abaixo e
para `PROFUNDIDADE_EXCEDIDA` e `PASSOS_EXCEDIDOS`; o aviso de inalcançável
aparece junto do cordel gerado. Qualquer outro código, como
`TAMANHO_EXCEDIDO`, cai numa tela genérica com a mensagem do motor. Dá para
ver as telas de erro sem gramática nenhuma, com `?mock=<nome>`.

| Código | Quando |
|---|---|
| `GRAMATICA_VAZIA` | o arquivo não tem nenhuma regra (só com `@inicio <Nome>`, o erro é `NAO_TERMINAL_SEM_PRODUCAO`) |
| `GRAMATICA_INVALIDA` | erro de sintaxe, com linha, coluna e trecho |
| `NAO_TERMINAL_SEM_PRODUCAO` | um `<Nome>` (ou o `@inicio`) aponta para um não-terminal sem regra |
| `NAO_TERMINAL_IMPRODUTIVO` | um não-terminal nunca chega a um texto só de terminais |
| `NAO_TERMINAL_INALCANCAVEL` | **aviso**: a regra existe, mas nunca é usada a partir do símbolo inicial; a gramática gera mesmo assim |

Os erros de execução estão nos [limites](#limites). A lista completa do que
o parser recusa está no [FORMATO.md](FORMATO.md).

## Bônus: enumeração sistemática (BFS)

Além de sortear, o motor enumera as cadeias da gramática em ordem, sem pesos:
uma busca em largura que expande sempre o não-terminal mais à esquerda e
tenta todas as alternativas.

```
python enumerar.py gramaticas/expressoes_aritmeticas.glc -n 12
```

```python
from motor import enumerar

enumerar("S -> a<S>b | ε", max_resultados=4)["cadeias"]
# ['', 'ab', 'aabb', 'aaabbb']
```

O resultado diz se a busca acabou ou qual limite a interrompeu
(`max_resultados`, `max_expansoes`, `max_fila` ou `max_simbolos`). Como o
número de derivações pode crescer exponencialmente, os limites são
obrigatórios. Os detalhes estão no [ENUMERACAO.md](ENUMERACAO.md).

## Arquivos

| Caminho | O que é |
|---|---|
| `FORMATO.md` | o formato do arquivo `.glc` e os erros que o parser aponta |
| `gramaticas/cordel.glc` | a gramática principal |
| `gramaticas/expressoes_aritmeticas.glc` | a segunda gramática: expressões com `+ - *` e parênteses aninhados |
| `motor/parser.py` | lê e valida o `.glc` |
| `motor/gerador.py` | o gerador com pilha explícita |
| `motor/enumerador.py` | a enumeração por busca em largura (bônus) |
| `enumerar.py` | roda a enumeração pelo terminal |
| `ENUMERACAO.md` | como a enumeração funciona, seus limites e custo |
| `app.py` | o servidor (FastAPI): serve a página e expõe `POST /api/gerar` |
| `static/` | a página: folheto, caderno, passo a passo e árvore |
| `exemplos/` | saídas de exemplo do motor, uma para cada tela |
| `tests/` | os testes: parser, formato 1.1, motor, contrato JSON, limites, enumeração e API |
| `requirements.txt` | as dependências para rodar o servidor |

## Escrever uma gramática

O formato completo está no [FORMATO.md](FORMATO.md). Um exemplo pequeno:

```
@inicio <Cordel>

Cordel   -> <Estrofe> // <Fim>
Estrofe  -> No sertão do Cariri /
            Morava uma criatura /
            Por nome de <Nome>, /
            De valentia e ternura, /
            Que sonhava ver o mundo /
            Atrás de grande aventura.
Nome     -> {3} Zé Firmino | Chica Lima
Fim      -> E aqui termina o causo. | eps
```

`<Nome>` é um não-terminal, `/` quebra o verso, `//` separa estrofes,
`{3}` dá peso 3 a uma alternativa e `ε` (ou `eps`) é a produção vazia.
`@inicio <Cordel>` escolhe o símbolo inicial; sem ele, vale o da primeira
regra. Uma linha com recuo continua a regra de cima, e `#` começa um
comentário.

## Como trabalhamos

A equipe definiu em conjunto as funcionalidades, a forma de implementar e como
aplicar os conceitos da disciplina. Usamos ferramentas de IA para encontrar erros e criar testes; a equipe revisou e validou
tudo.

## Equipe

- Sofia: gramática principal, formato do arquivo, revisão e integração.
- Pierre: motor (parser e gerador com pilha).
- Luciana: interface.
- Gustavo: testes, segunda gramática e enumeração.

