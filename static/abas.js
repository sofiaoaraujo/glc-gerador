// As abas do gerador: Banca, Caderno, Passo a passo e Árvore.
// Cada aba tem endereço próprio (#banca, #caderno, #passos, #arvore), então
// dá para abrir direto numa delas (útil para gravar o vídeo) e o botão
// Voltar do navegador funciona. Ao trocar, avisa com o evento "abas:mudou".
window.Abas = (() => {
  const NOMES = ["banca", "caderno", "passos", "arvore"];
  const links = [...document.querySelectorAll(".abas ul a")];
  let atual = null;

  function mostrar(nome, { rolar = true } = {}) {
    if (!NOMES.includes(nome)) nome = "banca";
    const mudou = nome !== atual;
    for (const n of NOMES) document.getElementById("aba-" + n).hidden = n !== nome;
    for (const a of links) {
      if (a.hash === "#" + nome) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    atual = nome;
    if (mudou && rolar) scrollTo(0, 0);
    if (mudou) dispatchEvent(new CustomEvent("abas:mudou", { detail: nome }));
    return mudou;
  }

  const doEndereco = () => mostrar(location.hash.slice(1));
  addEventListener("hashchange", doEndereco);
  addEventListener("popstate", doEndereco);
  mostrar(location.hash.slice(1), { rolar: false });

  return {
    atual: () => atual,
    // Troca de aba pelo código (ações das telas de erro, depois de gerar).
    // Devolve true se a aba mudou.
    ir(nome) {
      if (location.hash !== "#" + nome) history.pushState(null, "", "#" + nome);
      return mostrar(nome);
    },
  };
})();
