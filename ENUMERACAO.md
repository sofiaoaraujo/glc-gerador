# Enumeração de cadeias por busca em largura

O bônus da seção 2.5 permite escolher quantas cadeias distintas procurar.
`gerar` sorteia uma derivação de acordo com os pesos. Já `enumerar` visita os
níveis da árvore de derivações em ordem crescente de profundidade, sem
sorteio. Mesmo uma alternativa com peso muito pequeno participa da busca.

## Como executar

Na raiz do projeto, com o mesmo Python usado para executar o motor,
escolha um dos arquivos de gramática.

```bash
python enumerar.py gramaticas/expressoes_aritmeticas.glc -n 12
python enumerar.py gramaticas/cordel.glc -n 2 --max-expansoes 20000
python enumerar.py --help
```

O comando imprime JSON. Na gramática aritmética, os 12 primeiros resultados
são os dígitos de 0 a 9, seguidos de `0 + 0` e `0 + 1`. Para executar os
testes específicos, use `python -m pytest tests/test_enumerator.py`.

Também é possível usar a função pública diretamente, inclusive a partir
de uma interface que receba o texto da gramática.

```python
from motor import enumerar

resultado = enumerar("S -> a<S>b | ε", max_resultados=4)
print(resultado)
```

```python
{'cadeias': ['', 'ab', 'aabb', 'aaabbb'], 'completa': False,
 'limite': 'max_resultados', 'expansoes': 4, 'avisos': []}
```

Cada aplicação da primeira alternativa acrescenta um `a` e um `b` em torno
de `<S>`. A segunda remove `<S>`. Escolhê-la já na primeira expansão produz
a cadeia vazia, representada por `""`. A fila ainda contém uma forma
recursiva quando a quarta cadeia é encontrada.

## Como a fila funciona

1. O parser `analisar` fornece o símbolo inicial, as produções e os avisos.
   A fila começa com uma única forma sentencial, o símbolo inicial.
2. A fila é uma `collections.deque`. Sai a forma mais antiga pela esquerda.
   Para o primeiro não-terminal da forma, a busca consulta `por_cabeca` e
   considera cada alternativa na ordem do arquivo.
3. Cada substituição preserva o prefixo e o sufixo. Uma produção vazia
   substitui o não-terminal por zero símbolos. Formas ainda incompletas
   entram à direita da fila se forem inéditas.
4. Uma forma só com terminais já é uma folha. Seus textos são concatenados
   e passam pela mesma função `normalizar` do gerador. O resultado é emitido
   imediatamente, uma única vez, na ordem de descoberta.

Expandir sempre à esquerda é suficiente porque toda cadeia de uma GLC
possui uma derivação mais à esquerda. A fila FIFO garante **ordem pelo
número de expansões em cada derivação**. O comprimento do texto pode diminuir.
Na gramática abaixo, o resultado é `["longo", "x"]`. A cadeia `longo` exige
uma expansão e `x` exige duas.

```text
S -> <A> | longo
A -> x
```

## Duplicatas, ciclos e limites

O conjunto de formas visitadas usa tuplas de pares, distinguindo o texto
`A` do símbolo `<A>`. Se duas derivações chegam à mesma forma, as continuações
possíveis são as mesmas. Isso também corta ciclos como `A → B → A`.
Outro conjunto guarda os textos finais normalizados. Assim, `oi !` e `oi!`
produzem uma só saída. A enumeração conta textos, não árvores distintas.

Todos os limites são inteiros positivos e podem ser combinados.

| Argumento Python | Opção de terminal | Padrão | O que limita |
|---|---|---:|---|
| `max_resultados` | `-n` ou `--max-resultados` | 10 | Textos distintos |
| `max_expansoes` | `--max-expansoes` | 20000 | Formas retiradas da fila em toda a busca |
| `max_fila` | `--max-fila` | 20000 | Formas pendentes ao mesmo tempo |
| `max_simbolos` | `--max-simbolos` | 256 | Símbolos em uma forma, inclusive terminais |

`expansoes` é o total de formas retiradas, incluindo a última se houver
interrupção durante a exploração de suas alternativas. Se a busca esgotar
a fila e as alternativas, `completa` vale `True` e `limite` vale `None`.
Caso contrário, a primeira restrição atingida interrompe a busca inteira,
preserva os resultados obtidos e indica o nome do limite. Um retorno
incompleto pode ter zero cadeias. Ele não prova que a linguagem é infinita
ou que ainda há textos inéditos.

O campo `avisos` vem do parser. A função propaga `ErroGramatica` com o
código e os detalhes originais, e lança `ValueError` para limites inválidos.
O comando mostra o erro e termina com código 2.

## Formato .glc 1.1

O enumerador usa o mesmo parser do gerador e aceita o [formato .glc 1.1](FORMATO.md).
A diretiva opcional `@inicio <Nome>` escolhe o símbolo inicial da busca.
Ela pode aparecer uma única vez, em qualquer linha sem recuo. Sem a diretiva,
a busca começa pelo não-terminal da primeira regra.

```text
@inicio <S>
Letra -> a
S -> <Letra>b | eps
```

Com `@inicio <S>`, o campo `cadeias` contém `["", "ab"]`. A alternativa `eps`
produz a cadeia vazia na primeira expansão. Para obter `"ab"`, a busca ainda
precisa expandir `<Letra>`. Sem a diretiva, a busca começa em `<Letra>` e
produz apenas `"a"`.

`eps` e `ε` são equivalentes e devem aparecer sozinhos na alternativa.
Em uma linha recuada, o parser rejeita `->` sem escape. Para escrever a
seta como texto nessa linha, use `-\>`.

## Custo e limitações

Com até *b* alternativas por expansão, um nível de profundidade *d* pode
conter até *bᵈ* formas antes da deduplicação. Considerando *E* formas
expandidas e até *L* símbolos por forma, copiar, percorrer e comparar as
formas custa em média até O(E · b · L), além do parsing e do processamento
dos textos. A fila e o conjunto de visitados guardam até *E + max_fila*
formas distintas no total. Também é necessário armazenar os resultados.

Um terminal pode conter um verso inteiro. O limite de símbolos não é uma
cota de bytes. Comece com limites modestos e observe `limite` antes de
aumentá-los. Só limitar o número de resultados seria insuficiente para
`S -> <S><S> | ε`, que admite infinitas formas intermediárias e uma única
cadeia terminal.
