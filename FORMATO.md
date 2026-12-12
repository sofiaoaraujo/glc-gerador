# Formato do arquivo de gramática (`.glc`)

Este é o formato que o motor lê e que a interface carrega. Ele foi feito para
escrever **texto**: os terminais são trechos de frase (com espaços e
pontuação), e não símbolos isolados.

## Exemplo mínimo

```
# Comentários começam com #
Fabula     -> <Introducao> <Conflito>
Introducao -> Era uma vez <Personagem>, que vivia em <Lugar>.
Personagem -> um rato | uma topeira | um avião 747-300
Lugar      -> uma floresta
            | um restaurante
            | um hangar subterrâneo
Conflito   -> Certo dia, tudo mudou. | ε
```

## Regras do formato

| Elemento | Sintaxe | Observação |
|---|---|---|
| Regra | `Nome -> corpo` | `Nome` é o não-terminal do lado esquerdo |
| Símbolo inicial | lado esquerdo da **primeira** regra do arquivo | |
| Não-terminal no corpo | `<Nome>` | o nome usa letras, dígitos e `_` (acentos são permitidos) e não pode começar com dígito |
| Terminal | qualquer outro texto | é copiado do jeito que está, com espaços e pontuação |
| Alternativas | separadas por `\|` | espaços no começo e no fim de cada alternativa são ignorados |
| Continuação | linha que começa com `\|` | acrescenta alternativas à regra anterior |
| Mesma variável repetida | `A -> x` e depois `A -> y` | equivale a `A -> x \| y` |
| Produção vazia | `ε` sozinho como alternativa | |
| Peso (opcional) | `{n}` no **começo** de uma alternativa | `n` é um número positivo, inteiro ou decimal; sem peso, vale 1 |
| Comentário | `#` até o fim da linha | |
| Escapes | `\<` `\>` `\|` `\#` `\{` `\\` | para usar esses caracteres como texto |

### Pesos

```
Encontro -> {3} No caminho, não encontrou ninguém.
          | {1} No caminho, encontrou alguém que contou uma história: « <Historia> »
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
3. Os terminais são concatenados como estão. No resultado final, qualquer
   sequência de espaços ou quebras de linha vira **um espaço só**, e os
   espaços antes de `. , ; : ! ?` e de `»` (e depois de `«`) são removidos.

Como a geração usa pilha explícita, o limite de profundidade e o formato da
saída (passos da derivação e árvore) ficam com o motor e não fazem parte deste
formato. O formato da saída será combinado entre o Pierre e a Luciana.

## O que o parser deve rejeitar

Esta lista é o contrato entre o formato, o parser (Pierre) e os testes
(Gustavo). Cada erro deve indicar a linha.

**Erros** (a gramática não é carregada):

- uma linha que não é `Nome -> ...`, nem continuação com `|`, nem
  comentário ou linha em branco;
- uma continuação `|` antes de qualquer regra;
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
longos. Na `fabulas.glc`, `<Historia>` só reaparece em uma das 3 alternativas
de `<Encontro>`. Por isso, cada história gera em média 1/3 de história dentro
dela, e a recursão termina com probabilidade 1. Mesmo assim, o motor deve ter
um limite de profundidade para garantir que a geração termina.
