# Formato do arquivo de gramática (`.glc`)

Versão 1.1. O que mudou desde a 1.0 está no fim do arquivo.

Este é o formato que o motor lê e que a interface carrega. Ele foi feito para
escrever **texto em verso** (o tema do projeto é cordel): os terminais são
trechos de verso, com espaços e pontuação, e não símbolos isolados.

## Exemplo mínimo

```
# Comentários começam com #
@inicio <Cordel>

Cordel   -> <Estrofe> // <Fim>
Estrofe  -> No sertão do Cariri /
            Morava uma criatura /
            Por nome de <Nome>, /
            De valentia e ternura, /
            Que sonhava ver o mundo /
            Atrás de grande aventura.
Nome     -> Zé Firmino | Chica Lima
          | Bento Lira
Fim      -> E aqui termina o causo. | eps
```

## Regras do formato

| Elemento | Sintaxe | Observação |
|---|---|---|
| Regra | `Nome -> corpo` | `Nome` é o não-terminal do lado esquerdo, sem `< >` |
| Símbolo inicial | `@inicio <Nome>` | opcional; sem ele, é o lado esquerdo da **primeira** regra do arquivo |
| Não-terminal no corpo | `<Nome>` | o nome usa letras, dígitos e `_` (acentos são permitidos) e não pode começar com dígito |
| Terminal | qualquer outro texto | é copiado do jeito que está, com espaços e pontuação |
| Quebra de verso | `/` | vira uma quebra de linha no texto final |
| Quebra de estrofe | `//` | vira uma linha em branco no texto final |
| Alternativas | separadas por `\|` | espaços no começo e no fim de cada alternativa são ignorados |
| Nova alternativa em outra linha | linha que começa com `\|` | acrescenta uma alternativa à regra anterior |
| Continuação | linha que começa com espaço ou tab (e não com `\|`) | continua a alternativa atual, como se estivesse na mesma linha separada por um espaço |
| Mesma variável repetida | `A -> x` e depois `A -> y` | equivale a `A -> x \| y` |
| Produção vazia | `ε` ou `eps` sozinho como alternativa | |
| Peso (opcional) | `{n}` no **começo** de uma alternativa | `n` é um número positivo, inteiro ou decimal; sem peso, vale 1 |
| Comentário | `#` até o fim da linha | linhas em branco são ignoradas |
| Escapes | `\<` `\>` `\|` `\#` `\{` `\/` `\\` | para usar esses caracteres como texto |

Na prática, uma linha que não começa com espaço precisa ser `Nome -> ...` ou
`@inicio <Nome>`, a não ser que seja comentário ou esteja em branco. Qualquer
linha com recuo pertence à regra de cima.

### Símbolo inicial

`@inicio <Nome>` pode aparecer em qualquer linha sem recuo, no máximo uma vez.
Ele deixa explícito por onde a geração começa, sem depender da ordem das
regras. Sem `@inicio`, o símbolo inicial é o da primeira regra, como na 1.0.

### Terminais

Cada pedaço de texto entre dois não-terminais (ou entre um não-terminal e a
borda da alternativa) é **um** terminal. Em `Por nome de <Nome>, / De longe`,
os terminais são `Por nome de` e `, \nDe longe`.

### Pesos

```
Nome -> {3} Zé Firmino
      | {1} Chica Lima
```

A chance de uma alternativa ser sorteada é o peso dela dividido pela soma dos
pesos de todas as alternativas do mesmo não-terminal. No exemplo acima, as
chances são 3/4 e 1/4. Se nenhuma alternativa tiver peso, o sorteio é uniforme.
O peso pode vir antes de `ε`: `{2} ε`. Uma `{` que não esteja no começo da
alternativa é só texto.

### Proteção contra recuo por engano

Como uma linha com recuo continua a regra de cima, um espaço sem querer no
começo de `Nome -> ...` transformaria a regra nova em texto da anterior. Por
isso, uma linha com recuo que tem `->` é erro. Para escrever `->` como texto
numa continuação, use `-\>`.

## Como o texto final é montado

1. A geração começa pelo símbolo inicial.
2. Cada `<Nome>` é trocado por uma alternativa de `Nome`, sorteada de acordo
   com os pesos.
3. Os terminais são concatenados como estão, e depois o texto é limpo:
   - qualquer sequência de espaços vira **um espaço só**;
   - `/` vira quebra de linha e `//` vira linha em branco; os espaços em volta
     das quebras são removidos, e nunca sobra mais de uma linha em branco
     seguida;
   - os espaços antes de `. , ; : ! ?` e de `»` (e depois de `«`) são
     removidos.

A GLC não garante rima nem métrica. A rima vem das famílias de rima: um
trecho que cai em verso rimado sai de um não-terminal cujas alternativas
terminam todas com o mesmo som. A métrica vem dos versos, que já são escritos
com 7 sílabas poéticas.

O limite de profundidade, o limite de passos e a saída do motor (passos da
derivação, pilha e árvore) não fazem parte deste formato. Eles estão no
contrato JSON da saída do motor. Os exemplos desse contrato ficam em
`exemplos/saida-falsa-*.json`.

## O que o parser deve rejeitar

Esta lista é o contrato entre o formato, o parser (Pierre) e os testes
(Gustavo). Entre parênteses está o `erro.codigo` do contrato JSON. Os erros
`GRAMATICA_INVALIDA` indicam a linha, a coluna e o trecho.

**Erros** (a gramática não é carregada):

- um arquivo sem nenhuma regra, só com comentários e linhas em branco
  (`GRAMATICA_VAZIA`). Se ele tiver só um `@inicio <Nome>`, o erro é o do
  símbolo sem regra (`NAO_TERMINAL_SEM_PRODUCAO`, abaixo);
- uma linha sem recuo que não é `Nome -> ...`, nem `@inicio <Nome>`, nem
  comentário, nem linha em branco (`GRAMATICA_INVALIDA`);
- uma linha com `|` ou com recuo antes de qualquer regra
  (`GRAMATICA_INVALIDA`);
- uma linha com recuo que tem `->` fora de escape (`GRAMATICA_INVALIDA`);
- um nome inválido no lado esquerdo, inclusive com `< >`, como em
  `<Cordel> -> ...` (`GRAMATICA_INVALIDA`);
- uma alternativa vazia, como em `A -> x | | y` ou `A -> x |` (para vazio,
  use `ε`) (`GRAMATICA_INVALIDA`);
- um `ε` ou `eps` misturado com texto, como em `A -> ε x` ou
  `A -> o eps final` (`GRAMATICA_INVALIDA`);
- um `<` sem `>`, um nome inválido dentro de `< >` ou um `>` solto
  (`GRAMATICA_INVALIDA`);
- um escape desconhecido, como `\q` (`GRAMATICA_INVALIDA`);
- um peso que não é um número positivo, como `{0}`, `{-1}` ou `{abc}`, ou uma
  `{` de peso sem `}` (`GRAMATICA_INVALIDA`);
- mais de uma linha `@inicio`, ou `@inicio` sem `<Nome>` válido
  (`GRAMATICA_INVALIDA`);
- um `<Nome>` usado no corpo ou no `@inicio` sem nenhuma regra `Nome -> ...`
  (`NAO_TERMINAL_SEM_PRODUCAO`, com o nome e as linhas em que ele é usado);
- um não-terminal **improdutivo**, que nunca chega a um texto só de
  terminais. Exemplo: `A -> <A> x` sem outra alternativa (recursão sem caso
  base) (`NAO_TERMINAL_IMPRODUTIVO`).

**Avisos** (a gramática carrega mesmo assim e o aviso vai em `avisos`):

- um não-terminal que nunca é alcançado a partir do símbolo inicial
  (`NAO_TERMINAL_INALCANCAVEL`).

### Recursão e terminação

Uma gramática recursiva pode ser produtiva e mesmo assim gerar textos muito
longos. Na `cordel.glc`, `<Causo>` só reaparece se `<Encontro>` sortear o
velho cantador (1 em 3) e ele contar um causo inteiro em vez de um causo de
bicho (1 em 3), entre « ». Por isso, cada causo gera em média 1/9 de causo
dentro dele, e a recursão termina com probabilidade 1. Mesmo assim, o motor para com `PROFUNDIDADE_EXCEDIDA`,
`PASSOS_EXCEDIDOS` ou `TAMANHO_EXCEDIDO` se passar de `max_profundidade`,
`max_passos` ou do tamanho máximo da resposta.

## O que mudou

**1.1** (ideias trazidas do formato da Luciana e da revisão do motor):

- `@inicio <Nome>` para escolher o símbolo inicial;
- `eps` como outra forma de escrever `ε`, mais fácil de digitar;
- uma linha com recuo que tem `->` passa a ser erro, para pegar regra recuada
  por engano;
- o não-terminal improdutivo ganhou código próprio,
  `NAO_TERMINAL_IMPRODUTIVO`, e o inalcançável, `NAO_TERMINAL_INALCANCAVEL`.

Toda gramática 1.0 continua válida e gera o mesmo texto, com duas exceções:
`eps` passou a ser palavra reservada, então uma alternativa que só tem `eps`
vira produção vazia e `eps` como palavra solta no meio do texto (como em
`A -> o eps final`) é erro; e uma linha com recuo não pode ter `->`. `eps`
dentro de outra palavra (`epsilon`, `passos`) continua sendo texto.
