# Formato do arquivo de gramática (`.glc`)

Este é o formato que o motor lê e que a interface carrega. Ele foi feito para
escrever **texto em verso** (o tema do projeto é cordel): os terminais são
trechos de verso, com espaços e pontuação, e não símbolos isolados.

## Exemplo mínimo

```
# Comentários começam com #
Cordel   -> <Estrofe> <Fim>
Estrofe  -> No sertão do Cariri /
            Morava uma criatura /
            Por nome de <Nome>, /
            De valentia e ternura, /
            Que sonhava ver o mundo /
            Atrás de grande aventura. //
Nome     -> Zé Firmino | Chica Lima
          | Bento Lira
Fim      -> E aqui termina o causo. | ε
```

## Regras do formato

| Elemento | Sintaxe | Observação |
|---|---|---|
| Regra | `Nome -> corpo` | `Nome` é o não-terminal do lado esquerdo |
| Símbolo inicial | lado esquerdo da **primeira** regra do arquivo | |
| Não-terminal no corpo | `<Nome>` | o nome usa letras, dígitos e `_` (acentos são permitidos) e não pode começar com dígito |
| Terminal | qualquer outro texto | é copiado do jeito que está, com espaços e pontuação |
| Quebra de verso | `/` | vira uma quebra de linha no texto final |
| Quebra de estrofe | `//` | vira uma linha em branco no texto final |
| Alternativas | separadas por `\|` | espaços no começo e no fim de cada alternativa são ignorados |
| Nova alternativa em outra linha | linha que começa com `\|` | acrescenta uma alternativa à regra anterior |
| Continuação | linha que começa com espaço ou tab (e não com `\|`) | continua a alternativa atual, como se estivesse na mesma linha separada por um espaço |
| Mesma variável repetida | `A -> x` e depois `A -> y` | equivale a `A -> x \| y` |
| Produção vazia | `ε` sozinho como alternativa | |
| Peso (opcional) | `{n}` no **começo** de uma alternativa | `n` é um número positivo, inteiro ou decimal; sem peso, vale 1 |
| Comentário | `#` até o fim da linha | linhas em branco são ignoradas |
| Escapes | `\<` `\>` `\|` `\#` `\{` `\/` `\\` | para usar esses caracteres como texto |

Na prática, uma linha que não começa com espaço precisa ser `Nome -> ...`, a
não ser que seja comentário ou esteja em branco. Qualquer linha com recuo
pertence à regra de cima.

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

Como a geração usa pilha explícita, o limite de profundidade e o formato da
saída (passos da derivação e árvore) ficam com o motor e não fazem parte deste
formato. O formato da saída será combinado entre o Pierre e a Luciana.

## O que o parser deve rejeitar

Esta lista é o contrato entre o formato, o parser (Pierre) e os testes
(Gustavo). Cada erro deve indicar a linha.

**Erros** (a gramática não é carregada):

- uma linha sem recuo que não é `Nome -> ...`, nem comentário, nem linha
  em branco;
- uma linha com `|` ou com recuo antes de qualquer regra;
- uma alternativa vazia, como em `A -> x | | y` (para vazio, use `ε`);
- um `<` sem `>`, um nome inválido dentro de `< >` ou um `>` solto;
- um escape desconhecido, como `\q`;
- um peso que não é um número positivo, como `{0}`, `{-1}` ou `{abc}`;
- um `<Nome>` usado no corpo sem nenhuma regra `Nome -> ...`;
- um não-terminal **improdutivo**, que nunca chega a um texto só de
  terminais. Exemplo: `A -> <A> x` sem outra alternativa (recursão sem caso
  base).

**Avisos** (a gramática carrega mesmo assim):

- um não-terminal que nunca é alcançado a partir do símbolo inicial.

### Recursão e terminação

Uma gramática recursiva pode ser produtiva e mesmo assim gerar textos muito
longos. Na `cordel.glc`, `<Historia>` só reaparece em uma das 3 alternativas
de `<Encontro>` (o velho cantador que conta um causo). Por isso, cada
história gera em média 1/3 de história dentro dela, e a recursão termina com
probabilidade 1. Mesmo assim, o motor deve ter um limite de profundidade
para garantir que a geração termina.
