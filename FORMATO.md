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
| Alternativas | separadas por `\|` | |
| Continuação | linha que começa com `\|` | acrescenta alternativas à regra anterior |
| Mesma variável repetida | `A -> x` e depois `A -> y` | equivale a `A -> x \| y` |
| Produção vazia | `ε` sozinho como alternativa | |
| Comentário | `#` até o fim da linha | |
| Escapes | `\<` `\>` `\|` `\#` `\\` | para usar esses caracteres como texto |

## Como o motor monta o texto

1. Começa pelo símbolo inicial.
2. Para cada `<Nome>`, sorteia uma das alternativas de `Nome` com
   **probabilidade uniforme** e substitui.
3. Os terminais são concatenados como estão. No resultado final, qualquer
   sequência de espaços ou quebras de linha vira **um espaço só**, e os
   espaços antes de `. , ; : ! ?` e de `»` (e depois de `«`) são removidos.

### Recursão e profundidade máxima

A gramática é recursiva (uma história pode conter outra história). Ela foi
escrita para que, no sorteio uniforme, a recursão termine com probabilidade 1.
Mesmo assim, o motor deve aceitar uma **profundidade máxima**: passado esse
limite, ele escolhe só alternativas que não voltam a aumentar a recursão.
Para saber quais são essas alternativas, basta calcular a menor altura de
derivação de cada não-terminal. O `validar.py` mostra como fazer isso.

## Representação em JSON (para o motor e a interface)

`python3 ferramentas/validar.py gramatica.glc --json` converte o arquivo
para esta estrutura, para quem preferir não escrever o próprio parser:

```json
{
  "inicio": "Fabula",
  "regras": {
    "Personagem": [
      [{"t": "um rato"}],
      [{"t": "uma topeira"}]
    ],
    "Introducao": [
      [{"t": "Era uma vez "}, {"n": "Personagem"}, {"t": ", que vivia em "}, {"n": "Lugar"}, {"t": "."}]
    ]
  }
}
```

Cada regra é uma lista de alternativas. Cada alternativa é uma lista de
símbolos: `{"t": texto}` para terminal e `{"n": nome}` para não-terminal. A
alternativa vazia (ε) é `[]`.

## Validador

```
python3 ferramentas/validar.py gramaticas/fabulas.glc              # só verifica
python3 ferramentas/validar.py gramaticas/fabulas.glc -n 3         # verifica e gera 3 textos
python3 ferramentas/validar.py gramaticas/fabulas.glc -n 3 -s 42   # com semente fixa
```

Ele verifica:

- **erros:** sintaxe inválida; `<Nome>` usado sem regra; não-terminal
  **improdutivo**, ou seja, que nunca termina em texto (por exemplo, uma
  recursão sem caso base);
- **avisos:** não-terminal definido mas inalcançável a partir do símbolo
  inicial.
