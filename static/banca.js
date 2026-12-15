// A banca: o carrinho de cordel desenhado no topo da página.
// O botão "Quero um cordel" envia o formulário do caderno (app.js); quando a
// resposta chega, app.js chama Banca.resposta(res) e o folheto é carimbado no
// varal do carrinho. O folheto aberto mostra res.texto; nada é recalculado.
(function () {
  const reduz = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dur = (ms) => (reduz() ? 0 : ms);
  const espera = (ms) => new Promise((r) => setTimeout(r, dur(ms)));
  const SAIDA = "cubic-bezier(.23,1,.32,1)";
  const NO_LUGAR = "cubic-bezier(.65,0,.35,1)";
  const BATE = "cubic-bezier(.55,0,1,.45)"; // a matriz cai e bate no papel
  const MOLA = "cubic-bezier(.34,1.56,.64,1)";
  const PASTEIS = ["#e9f0c9", "#f6c9d6", "#bfe3ea", "#f7ef9a", "#cfe8c9", "#efe3cf", "#f9d7b5"];
  const CORES_CAPA = ["#f3ec78", "#f4b3c8", "#a9dbe3", "#bfe6c8"];
  // papel do miolo de cada folheto: [página, causo de dentro, causo dentro do de dentro]
  const PAPEL = {
    "#f3ec78": ["#f8f2a8", "#f9cfdc", "#cfeaef"],
    "#f4b3c8": ["#f9d3df", "#f8f2a8", "#cfeaef"],
    "#a9dbe3": ["#d2ecf0", "#f8f2a8", "#f9d3df"],
    "#bfe6c8": ["#d9f0de", "#f9d3df", "#f8f2a8"],
  };
  const ICONES = ["x-sol", "x-cacto", "x-bode", "x-viola", "x-lua", "x-passaro", "x-estrela"];

  // As duas únicas falas do Seu Damião.
  const FALA_CHEGADA = "Bem-vindo à banca! Aqui cada cordel é escrito na hora por uma gramática. Use a do caderno, lá embaixo, ou escreva a sua. Depois é só pedir.";
  const FALA_PRONTO = "Pronto! Seu cordel está pendurado no carrinho, é o que está brilhando. Clique nele para ler. Vou esperar ali na cabine.";

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") e.className = v;
      else if (k === "style") e.style.cssText = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
    return e;
  }
  // pseudoaleatório com semente, para o varal do carrinho sair sempre igual
  function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function svgUse(id, viewBox = "0 0 100 100") {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", viewBox); s.setAttribute("aria-hidden", "true");
    s.innerHTML = `<use href="#${id}"/>`;
    return s;
  }

  // ---------- Seu Damião ----------
  const RETRATO = `<svg viewBox="0 0 100 100" aria-hidden="true">
   <rect width="100" height="100" fill="#a9dbe3"/>
   <path d="M10 106c4-24 20-34 40-34s36 10 40 34z" fill="#f4a259" stroke="#2b1d14" stroke-width="3"/>
   <rect x="43" y="60" width="14" height="14" fill="#a86c44" stroke="#2b1d14" stroke-width="3"/>
   <path d="M39 73l11 13 11-13" fill="#fdf3c4" stroke="#2b1d14" stroke-width="3" stroke-linejoin="round"/>
   <circle cx="31" cy="53" r="4.5" fill="#b97a50" stroke="#2b1d14" stroke-width="2.5"/><circle cx="69" cy="53" r="4.5" fill="#b97a50" stroke="#2b1d14" stroke-width="2.5"/>
   <circle cx="50" cy="51" r="19" fill="#b97a50" stroke="#2b1d14" stroke-width="3"/>
   <path d="M38 45q5-3 9 0M53 45q5-3 9 0" stroke="#2b1d14" stroke-width="2.5" fill="none" stroke-linecap="round"/>
   <circle cx="43" cy="50" r="2.6" fill="#2b1d14"/><circle cx="57" cy="50" r="2.6" fill="#2b1d14"/>
   <path class="boca" d="M43 59q7 6 14 0z" fill="#5b1d14" stroke="#2b1d14" stroke-width="2" stroke-linejoin="round"/>
   <path d="M30 36q2-22 20-23q18 1 20 23z" fill="#f2d27a" stroke="#2b1d14" stroke-width="3" stroke-linejoin="round"/>
   <path d="M40 17v12M50 14v15M60 17v12" stroke="#c9a24a" stroke-width="1.5"/>
   <path d="M31 30h38" stroke="#8e3b2b" stroke-width="4"/>
   <ellipse cx="50" cy="36" rx="40" ry="7" fill="#e9c46a" stroke="#2b1d14" stroke-width="3"/>
  </svg>`;

  function dialogo(raiz) {
    const molde = h("span", { class: "molde", "aria-hidden": "true" });
    const digitado = h("span", { "aria-hidden": "true" });
    const sr = h("span", { class: "so-leitor", "aria-live": "polite" });
    const ret = h("div", { class: "retrato" }); ret.innerHTML = RETRATO;
    raiz.append(ret, h("div", {}, h("p", { class: "quem" }, "Seu Damião, cordelista"), h("p", { class: "fala" }, molde, digitado), sr));
    let vez = 0, pular = null;
    // Clicar na fala mostra a frase inteira de uma vez.
    raiz.addEventListener("click", () => pular?.());
    // Escreve letra por letra, devagar para dar tempo de ler.
    function falar(txt) {
      const eu = ++vez;
      molde.textContent = txt; sr.textContent = txt; digitado.textContent = "";
      if (reduz()) { digitado.textContent = txt; return Promise.resolve(); }
      raiz.classList.add("falando");
      return new Promise((fim) => {
        let i = 0, tid = 0;
        const acabar = () => { clearTimeout(tid); digitado.textContent = txt; raiz.classList.remove("falando"); pular = null; fim(); };
        pular = acabar;
        const passo = () => {
          if (eu !== vez) return fim();
          i++; digitado.textContent = txt.slice(0, i);
          if (i >= txt.length) return acabar();
          tid = setTimeout(passo, /[,.!?:]/.test(txt[i - 1]) ? 320 : 48);
        };
        passo();
      });
    }
    // Só ocupa o espaço da fala (sem mostrar), para o layout não pular depois.
    const reservar = (txt) => { molde.textContent = txt; };
    return { falar, reservar };
  }

  // ---------- vento: rajadas que passam da esquerda para a direita ----------
  function vento(raiz, alvos) {
    if (reduz()) return;
    const camada = h("div", { class: "vento", "aria-hidden": "true" });
    raiz.append(camada);
    function rajada() {
      const rr = raiz.getBoundingClientRect();
      // fora da tela não venta: espera a próxima
      if (rr.bottom > 0 && rr.top < innerHeight) soprar(rr);
      setTimeout(rajada, 5200 + Math.random() * 3600);
    }
    function soprar(rr) {
      const W = raiz.clientWidth, H = Math.min(raiz.clientHeight, innerHeight);
      for (let i = 0; i < 4; i++) {
        const y = H * (0.12 + Math.random() * 0.55);
        const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        s.setAttribute("class", "risco"); s.setAttribute("viewBox", "0 0 240 34");
        s.innerHTML = `<path d="M2 18C50 4 90 30 140 16S210 6 238 14" fill="none" stroke="#fffdf7" stroke-width="4" stroke-linecap="round" stroke-dasharray="70 26"/>`;
        camada.append(s);
        s.animate([{ transform: `translate(-260px,${y}px)`, opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { opacity: 0.9, offset: 0.75 }, { transform: `translate(${W + 40}px,${y - 18}px)`, opacity: 0 }],
          { duration: 1300 + i * 140, delay: i * 130, easing: "ease-in-out" }).onfinish = () => s.remove();
      }
      ["folha", "papel", "papel am"].forEach((tipo, i) => {
        if (i === 2 && Math.random() < 0.5) return;
        const p = h("i", { class: "voa " + tipo }); camada.append(p);
        const y = H * (0.25 + Math.random() * 0.5), g = 1 + Math.random();
        p.animate([
          { transform: `translate(-40px,${y}px) rotate(0deg)` },
          { transform: `translate(${W * 0.3}px,${y - 60 * g}px) rotate(260deg)` },
          { transform: `translate(${W * 0.62}px,${y + 30 * g}px) rotate(520deg)` },
          { transform: `translate(${W + 60}px,${y - 40}px) rotate(760deg)` },
        ], { duration: 2400 + Math.random() * 900, delay: 150 + i * 260, easing: "linear" }).onfinish = () => p.remove();
      });
      // o que está pendurado balança, numa onda que atravessa a tela
      for (const el of alvos()) {
        const r = el.getBoundingClientRect();
        const x = (r.left + r.width / 2 - rr.left) / W;
        if (x < -0.1 || x > 1.1) continue;
        const a = el.classList.contains("placa") ? 2.5 : el.classList.contains("bandeira") ? 18 : 11;
        el.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${-a}deg)`, offset: 0.35 }, { transform: `rotate(${a * 0.45}deg)`, offset: 0.7 }, { transform: "rotate(0deg)" }],
          { duration: 1500, delay: Math.max(0, x) * 700, easing: "ease-in-out" });
      }
    }
    setTimeout(rajada, 1900);
  }

  // ---------- a cena desenhada ----------
  function folhetoPendurado(x, y, r) {
    const cor = PASTEIS[Math.floor(r() * PASTEIS.length)];
    const ic = ICONES[Math.floor(r() * ICONES.length)];
    const ang = (r() * 6 - 3).toFixed(1);
    const t = (2.4 + r() * 1.6).toFixed(2), dl = (-r() * 3).toFixed(2);
    return `<g transform="translate(${x} ${y}) rotate(${ang})"><g class="balanca" style="--t:${t}s;--dl:${dl}s">
      <rect x="0" y="0" width="30" height="42" rx="2" fill="${cor}" stroke="#2b1d14" stroke-width="1.6"/>
      <rect x="5" y="5" width="20" height="3.5" rx="1" fill="#2b1d14"/>
      <use href="#${ic}" x="6" y="13" width="18" height="18" style="color:#2b1d14;--cv:${cor}"/>
      <rect x="6" y="34" width="18" height="2" fill="#2b1d14" opacity=".6"/>
      <rect x="12" y="-6" width="6" height="10" rx="1.5" fill="#c99a5b" stroke="#2b1d14" stroke-width="1.4"/></g></g>`;
  }
  function carrinho() {
    const r = rnd(1907);
    let fol = "", cordas = "";
    for (let l = 0; l < 7; l++) for (let c = 0; c < 13; c++) {
      if (l === 3 && c === 6) continue; // vaga livre: é onde o folheto novo entra
      fol += folhetoPendurado(62 + c * 37, 34 + l * 40, r);
    }
    for (let l = 0; l < 7; l++) cordas += `<path d="M52 ${30 + l * 40} Q300 ${36 + l * 40} 548 ${30 + l * 40}" stroke="#3b2a1e" stroke-width="2" fill="none"/>`;
    const janela = "M632 238h86q12 0 17 13l24 70H632z";
    return `<g id="carrinho">
     <ellipse cx="410" cy="476" rx="400" ry="20" fill="rgba(43,29,20,.28)"/>
     <rect x="40" y="0" width="12" height="320" fill="#7a4e2d" stroke="#2b1d14" stroke-width="3"/>
     <rect x="548" y="0" width="12" height="320" fill="#7a4e2d" stroke="#2b1d14" stroke-width="3"/>
     <rect x="32" y="-8" width="536" height="14" rx="3" fill="#7a4e2d" stroke="#2b1d14" stroke-width="3"/>
     ${cordas}${fol}
     <g id="vaga" transform="translate(${62 + 6 * 37} ${34 + 3 * 40})"></g>
     <rect x="10" y="316" width="604" height="100" rx="6" fill="#8e3b2b" stroke="#2b1d14" stroke-width="4"/>
     <path d="M14 349h596M14 382h596" stroke="#6b2a1e" stroke-width="3"/>
     <path d="M90 318v96M170 318v96M250 318v96M330 318v96M410 318v96M490 318v96" stroke="#6b2a1e" stroke-width="2" opacity=".6"/>
     <text x="312" y="376" text-anchor="middle" font-family="Alfa Slab One, serif" font-size="34" fill="#f3ec78" stroke="#2b1d14" stroke-width="2" paint-order="stroke">CORDEL</text>
     <rect x="0" y="414" width="800" height="16" rx="4" fill="#3a2a20"/>
     <path d="M612 424V232q0-16 16-16h96q22 0 30 22l30 86q6 16 6 34v66z" fill="#f2b51d" stroke="#2b1d14" stroke-width="4"/>
     <clipPath id="janela-cab"><path d="${janela}"/></clipPath>
     <path d="${janela}" fill="#9ed8ef" stroke="#2b1d14" stroke-width="3"/>
     <g clip-path="url(#janela-cab)"><g id="damiao-cab" style="transform:translateY(90px)">
      <path d="M648 344q4-28 34-28t34 28z" fill="#f4a259" stroke="#2b1d14" stroke-width="3"/>
      <circle cx="682" cy="294" r="17" fill="#b97a50" stroke="#2b1d14" stroke-width="3"/>
      <circle cx="676" cy="292" r="2.2" fill="#2b1d14"/><circle cx="688" cy="292" r="2.2" fill="#2b1d14"/>
      <path d="M676 300q6 5 12 0" stroke="#2b1d14" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M669 281q1-15 13-16q12 1 13 16z" fill="#f2d27a" stroke="#2b1d14" stroke-width="2.5"/>
      <path d="M669.5 277h25" stroke="#8e3b2b" stroke-width="3"/>
      <ellipse cx="682" cy="281" rx="26" ry="5" fill="#e9c46a" stroke="#2b1d14" stroke-width="2.5"/>
      <g class="mao"><path d="M718 322v-22" stroke="#2b1d14" stroke-width="9" stroke-linecap="round"/><path d="M718 322v-22" stroke="#b97a50" stroke-width="5" stroke-linecap="round"/><circle cx="718" cy="295" r="6" fill="#b97a50" stroke="#2b1d14" stroke-width="2.5"/></g>
     </g></g>
     <path d="M648 246h16l-22 66h-14z" fill="rgba(255,255,255,.55)"/>
     <path d="M624 334v82" stroke="#c58a10" stroke-width="3"/><rect x="640" y="350" width="22" height="7" rx="3" fill="#2b1d14"/>
     <circle cx="784" cy="362" r="10" fill="#fff7c2" stroke="#2b1d14" stroke-width="3"/>
     <rect x="774" y="398" width="34" height="16" rx="5" fill="#3a2a20"/>
     <circle cx="160" cy="434" r="48" fill="#3a2a20"/><circle cx="702" cy="434" r="48" fill="#3a2a20"/>
     ${[160, 702].map((cx) => `<g class="roda"><circle cx="${cx}" cy="434" r="40" fill="#232020" stroke="#111" stroke-width="3"/><circle cx="${cx}" cy="434" r="17" fill="#b9b2a6" stroke="#2b1d14" stroke-width="3"/><path d="M${cx - 30} 434h60M${cx} 404v60" stroke="#5b5650" stroke-width="5"/><circle cx="${cx}" cy="434" r="5" fill="#2b1d14"/></g>`).join("")}
    </g>`;
  }
  function cena() {
    const casas = [["#f4a259", 0, 470, 230], ["#2a9d8f", 220, 440, 210], ["#e9c46a", 420, 480, 200], ["#e76f51", 610, 450, 230], ["#8ab17d", 830, 470, 210], ["#f4a259", 1030, 445, 220], ["#5fa8d3", 1240, 465, 200], ["#e9c46a", 1430, 455, 200]];
    const casario = casas.map(([cor, x, y, w]) => `<g><rect x="${x}" y="${y}" width="${w}" height="${720 - y}" fill="${cor}" stroke="#2b1d14" stroke-width="4"/>
       <rect x="${x - 6}" y="${y - 14}" width="${w + 12}" height="18" fill="#f9e3b0" stroke="#2b1d14" stroke-width="4"/>
       <rect x="${x + w * .18}" y="${y + 40}" width="${w * .2}" height="60" rx="${w * .1}" fill="#2b1d14" opacity=".85"/><rect x="${x + w * .58}" y="${y + 40}" width="${w * .2}" height="60" rx="${w * .1}" fill="#2b1d14" opacity=".85"/>
       <rect x="${x + w * .38}" y="${y + 140}" width="${w * .24}" height="${720 - y - 140}" rx="${w * .12}" fill="#5b3a29" stroke="#2b1d14" stroke-width="3"/></g>`).join("");
    let bandeiras = "";
    const cores = ["#e94f37", "#f2b51d", "#2a9d8f", "#5fa8d3", "#f4a259", "#8ab17d"];
    for (let k = 0; k < 2; k++) {
      const y0 = 30 + k * 64;
      bandeiras += `<path d="M-20 ${y0} Q800 ${y0 + 80} 1620 ${y0}" stroke="#2b1d14" stroke-width="2.5" fill="none"/>`;
      for (let i = 0; i < 30; i++) {
        const x = -10 + i * 56, t = (x + 20) / 1640, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + 80) + t * t * y0;
        bandeiras += `<g class="bandeira" style="animation-delay:${(-((i * 0.23 + k * 0.5) % 1.7)).toFixed(2)}s"><path d="M${x.toFixed(1)} ${y.toFixed(1)} l34 0 l-17 30z" fill="${cores[(i + k * 3) % cores.length]}" stroke="#2b1d14" stroke-width="2.5" stroke-linejoin="round"/></g>`;
      }
    }
    const raios = Array.from({ length: 12 }, (_, i) => `<path d="M0 -92 L12 -70 L-12 -70z" transform="rotate(${i * 30})" fill="#ffd23f" stroke="#2b1d14" stroke-width="3" stroke-linejoin="round"/>`).join("");
    return `<svg class="cena" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
     <defs><linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fcfea"/><stop offset="1" stop-color="#d4f0f7"/></linearGradient>
     <pattern id="pedras" width="70" height="40" patternUnits="userSpaceOnUse"><rect width="70" height="40" fill="#a39a8e"/><ellipse cx="18" cy="11" rx="15" ry="8" fill="#b5ada1" stroke="#857c70" stroke-width="2"/><ellipse cx="52" cy="11" rx="14" ry="8" fill="#ada498" stroke="#857c70" stroke-width="2"/><ellipse cx="35" cy="30" rx="15" ry="8" fill="#b9b1a5" stroke="#857c70" stroke-width="2"/><ellipse cx="0" cy="30" rx="14" ry="8" fill="#ada498" stroke="#857c70" stroke-width="2"/><ellipse cx="70" cy="30" rx="14" ry="8" fill="#ada498" stroke="#857c70" stroke-width="2"/></pattern></defs>
     <rect width="1600" height="900" fill="url(#ceu)"/>
     <g transform="translate(1420 200)"><g class="raios">${raios}</g><circle r="60" fill="#ffd23f" stroke="#2b1d14" stroke-width="5"/><circle cx="-18" cy="-8" r="5" fill="#2b1d14"/><circle cx="18" cy="-8" r="5" fill="#2b1d14"/><path d="M-20 14q20 18 40 0" stroke="#2b1d14" stroke-width="5" fill="none" stroke-linecap="round"/></g>
     <g fill="#fffdf7" stroke="#2b1d14" stroke-width="4"><path class="nuvem" transform="translate(560 -40)" d="M240 300q0-40 40-40q10-30 50-26q30-20 56 6q40-6 44 34q30 4 26 30h-216q-10-4 0-4z"/><path class="nuvem" transform="translate(170 -70)" style="animation-duration:34s" d="M960 250q0-30 30-30q10-24 42-20q26-14 44 8q30-2 32 26q22 4 18 22h-166z"/></g>
     ${casario}
     <rect y="700" width="1600" height="200" fill="url(#pedras)" stroke="#2b1d14" stroke-width="4"/>
     <g transform="translate(1390 300)"><path d="M0 0h230l-20 60H-20z" fill="#2f6fb3" stroke="#2b1d14" stroke-width="4"/><path d="M-20 60q20 22 40 0q20 22 40 0q20 22 40 0q20 22 40 0q20 22 40 0q20 22 40 0" fill="#2f6fb3" stroke="#2b1d14" stroke-width="4"/><rect x="0" y="60" width="10" height="340" fill="#7a4e2d" stroke="#2b1d14" stroke-width="3"/><rect x="190" y="60" width="10" height="340" fill="#7a4e2d" stroke="#2b1d14" stroke-width="3"/><rect x="-10" y="250" width="230" height="40" fill="#f6c9d6" stroke="#2b1d14" stroke-width="4"/></g>
     ${bandeiras}
     <g id="carrinho-pos" transform="translate(560 292)">${carrinho()}</g>
    </svg>`;
  }

  // Põe o carrinho no espaço ao lado do texto (ou embaixo, no celular), com as
  // rodas no calçamento. A conta segue o recorte "slice" da cena.
  function encaixar(raiz, svg, texto) {
    const g = svg.querySelector("#carrinho-pos");
    const estreito = raiz.clientWidth <= 760;
    raiz.style.height = "";
    if (estreito) {
      const W = raiz.clientWidth, base = texto.offsetTop + texto.offsetHeight;
      const precisa = Math.ceil((base + 18 + 490 * (W - 24) / 610) * 900 / 774);
      const nav = document.querySelector(".abas")?.offsetHeight ?? 0;
      raiz.style.height = Math.max(innerHeight - nav, 600, precisa) + "px";
    }
    const W = raiz.clientWidth, H = raiz.clientHeight;
    const s = Math.max(W / 1600, H / 900), offX = (W - 1600 * s) / 2;
    let k, x;
    if (!estreito) {
      const esq = texto.offsetLeft + texto.offsetWidth + 28, dir = W - 20;
      const cabe = (dir - esq) / s;
      k = Math.min(1, cabe / 820);
      x = (esq - offX) / s + (cabe - 820 * k) / 2;
    } else {
      // só o varal (0–610) precisa caber; a cabine pode ficar cortada
      k = Math.min(1, (W - 24) / s / 610);
      x = (12 - offX) / s;
    }
    g.setAttribute("transform", `translate(${x.toFixed(1)} ${(774 - 482 * k).toFixed(1)}) scale(${k.toFixed(3)})`);
  }

  // O folheto nasce na vaga do varal: o papel cai em branco e a matriz de
  // madeira desce e carimba a xilogravura.
  async function imprimirNaVaga(svg, cor, ic) {
    const vaga = svg.querySelector("#vaga");
    vaga.innerHTML = `<g class="f-alvo" tabindex="0" role="button" aria-label="Abrir o cordel gerado">
     <g class="balanca" style="--t:2.6s">
      <rect x="-6" y="-8" width="42" height="56" rx="4" class="f-brilho" opacity="0"/>
      <g class="f-cai">
       <rect class="f-papel" x="0" y="0" width="30" height="42" rx="2" fill="${cor}" stroke="#2b1d14" stroke-width="2"/>
       <g class="f-tinta" opacity="0"><rect x="5" y="5" width="20" height="3.5" rx="1" fill="#2b1d14"/><use href="#${ic}" x="5" y="12" width="20" height="20" style="color:#2b1d14;--cv:${cor}"/><rect x="6" y="34" width="18" height="2" fill="#2b1d14" opacity=".6"/></g>
       <g class="f-respingo" fill="#2b1d14" opacity="0"><circle cx="-4" cy="10" r="1.6"/><circle cx="35" cy="5" r="1.2"/><circle cx="34" cy="31" r="1.7"/><circle cx="-3" cy="37" r="1.1"/><circle cx="15" cy="46" r="1.3"/></g>
      </g>
      <rect x="12" y="-6" width="6" height="10" rx="1.5" fill="#c99a5b" stroke="#2b1d14" stroke-width="1.4"/>
     </g>
     <g class="matriz" opacity="0"><rect x="9" y="-16" width="12" height="15" rx="3" fill="#5b3a29" stroke="#2b1d14" stroke-width="2"/><rect x="-3" y="-2" width="36" height="46" rx="2" fill="#7a4e2d" stroke="#2b1d14" stroke-width="2"/><path d="M1 9h28M1 20h28M1 31h28" stroke="#5b3a29" stroke-width="2"/></g>
     <path class="seta-f" d="M8 -32h14l-7 11z" fill="#e94f37" stroke="#2b1d14" stroke-width="1.6" opacity="0"/>
    </g>`;
    const f = vaga.firstElementChild, $ = (s) => f.querySelector(s);
    const pronto = () => { $(".f-tinta").setAttribute("opacity", 1); $(".f-brilho").setAttribute("opacity", 1); $(".seta-f").setAttribute("opacity", 1); return f; };
    if (reduz()) return pronto();
    await $(".f-cai").animate([{ transform: "translateY(-150px) rotate(-14deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 480, easing: MOLA }).finished;
    const mat = $(".matriz"); mat.setAttribute("opacity", 1);
    await mat.animate([{ transform: "translateY(-90px)" }, { transform: "none" }], { duration: 180, easing: BATE, fill: "forwards" }).finished;
    $(".f-tinta").setAttribute("opacity", 1);
    $(".f-respingo").animate([{ opacity: 1, transform: "scale(.5)" }, { opacity: 0, transform: "scale(1.5)" }], { duration: 460, easing: SAIDA });
    svg.querySelector("#carrinho").animate([{ transform: "none" }, { transform: "translateY(3px)" }, { transform: "none" }], { duration: 170, easing: SAIDA });
    await espera(120);
    await mat.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-90px)", opacity: 0 }], { duration: 260, easing: SAIDA, fill: "forwards" }).finished;
    mat.remove();
    return pronto();
  }

  // ---------- o folheto aberto ----------
  // Divide res.texto em estrofes; as linhas « e » abrem e fecham o causo de dentro.
  function estrofes(texto) {
    const out = []; let nivel = 0, cur = [];
    const fecha = () => { if (cur.length) { out.push({ nivel, linhas: cur }); cur = []; } };
    for (const l of (texto ?? "").split("\n")) {
      const t = l.trim();
      if (!t) { fecha(); continue; }
      if (t === "«") { fecha(); nivel++; continue; }
      if (t === "»") { fecha(); nivel = Math.max(0, nivel - 1); continue; }
      cur.push(t);
    }
    fecha();
    return out;
  }
  // Título: se a primeira estrofe é uma linha sozinha e vem mais coisa depois
  // (o <Titulo> da gramática), ela é o título e não se repete nas páginas.
  // Sem título, a capa usa o primeiro verso, como nos folhetos de feira.
  // Só a apresentação muda: res.texto continua inteiro no "texto corrido".
  function partes(res) {
    const es = estrofes(res.texto);
    const temTitulo = es.length > 1 && es[0].nivel === 0 && es[0].linhas.length === 1;
    const primeira = es[0]?.linhas[0]?.replace(/[,.:;!?]$/, "");
    return { titulo: primeira || "Cordel", corpo: temTitulo ? es.slice(1) : es };
  }
  const titulo = (res) => partes(res).titulo;
  const orn = () => h("div", { class: "orn", "aria-hidden": "true" }, ...[0, 1, 2].map(() => svgUse("x-estrela")));

  function capaXilo(info) {
    return h("div", { class: "capa-xilo", style: `--cor:${info.cor}` },
      h("div", { class: "c-topo" }, info.topo), h("h3", {}, info.titulo),
      h("div", { class: "gravura" }, svgUse("g-capa", "0 0 120 100")), h("div", { class: "c-pe" }, info.pe));
  }
  function capaCartoon(cor, icone) {
    return h("div", { class: "capa-cartoon", style: `--cor:${cor}` }, h("i"), h("span", {}, svgUse(icone)));
  }
  // Cada cordel ganha uma cor e uma gravura na primeira vez que aparece,
  // e mantém as duas no varal do carrinho e no varal do folheto nº 1.
  const visual = new WeakMap();
  let cont = 0;
  function visualDe(res) {
    if (!visual.has(res)) { visual.set(res, { cor: CORES_CAPA[cont % CORES_CAPA.length], ic: ICONES[(cont * 3 + 2) % ICONES.length] }); cont++; }
    return visual.get(res);
  }
  function paginasDoCordel(res, cor = visualDe(res).cor) {
    const info = { cor, icone: visualDe(res).ic, topo: `Folheto nº ${res.semente ?? "?"}`, titulo: titulo(res), pe: "Escrito por uma gramática" };
    const paginas = [{ capa: true }, { rosto: true }, ...partes(res).corpo.map((e) => ({ estrofe: e })), { fim: true }];
    return { info, paginas, passos: res.estatisticas?.passos };
  }
  function desenharPagina(p, i, livroInfo) {
    const pg = h("div", { class: "pagina" });
    if (p.capa) return capaXilo(livroInfo.info);
    if (p.rosto) {
      pg.classList.add("rosto");
      pg.append(h("span", { class: "lab" }, livroInfo.info.topo), h("h4", {}, livroInfo.info.titulo), svgUse("x-viola"),
        h("p", {}, "Versos sorteados por uma gramática, na ordem que a pilha mandou."),
        livroInfo.passos ? h("span", { class: "lab" }, `Escrito em ${livroInfo.passos} passos`) : null);
    } else if (p.fim) {
      pg.classList.add("rosto", "fim");
      pg.append(h("h4", {}, "Fim"), svgUse("x-passaro"), h("p", {}, "Quer ver como ele foi escrito? Desça até a bancada."));
    } else if (p.contra) {
      pg.classList.add("contra"); pg.style.setProperty("--cor", livroInfo.info.cor);
      pg.append(svgUse("x-estrela"));
      return pg;
    } else {
      pg.append(orn());
      let bloco = h("p", { class: "estrofe" }, p.estrofe.linhas.join("\n"));
      for (let n = p.estrofe.nivel; n > 0; n--) bloco = h("div", { class: "dentro" }, h("span", { class: "rotulo" }, n === 1 ? "« causo dentro do causo »" : "« e mais um causo »"), bloco);
      pg.append(bloco);
    }
    pg.append(h("span", { class: "num" }, `— ${i} —`));
    return pg;
  }

  // Abre o folheto como um livreto. `de`: retângulo de onde ele sai voando.
  function abrirLeitor(livroInfo, { de = null, voltarFoco = null } = {}) {
    document.querySelectorAll(".leitor").forEach((x) => x.remove());
    const estreito = matchMedia("(max-width: 700px)").matches;
    const pags = livroInfo.paginas.slice();
    // No celular é uma página por vez (só a frente de cada folha tem conteúdo).
    if (!estreito && pags.length % 2) pags.push({ contra: true });
    const nFolhas = estreito ? pags.length : pags.length / 2;
    const [pf, pd, pd2] = PAPEL[livroInfo.info.cor] ?? PAPEL["#f3ec78"];

    const livro = h("div", { class: "livro fechado" });
    const folhas = [];
    for (let k = 0; k < nFolhas; k++) {
      const frente = estreito ? pags[k] : pags[2 * k];
      const verso = estreito ? null : pags[2 * k + 1];
      const f = h("div", { class: "folha", style: `z-index:${nFolhas - k}` },
        h("div", { class: "face frente" }, desenharPagina(frente, estreito ? k : 2 * k, livroInfo)),
        h("div", { class: "face verso" }, verso ? desenharPagina(verso, 2 * k + 1, livroInfo) : null));
      folhas.push(f); livro.append(f);
    }
    const info = h("span", { class: "lab", "aria-live": "polite" });
    const bAnt = h("button", { type: "button" }, "◀ Voltar"), bProx = h("button", { type: "button" }, "Virar ▶");
    const bFechar = h("button", { type: "button" }, "✕ Fechar");
    const palco = h("div", { class: "palco" }, livro);
    const raiz = h("div", { class: "leitor" + (estreito ? " estreito" : ""), style: `--pf:${pf};--pd:${pd};--pd2:${pd2}`,
      role: "dialog", "aria-modal": "true", "aria-label": "Folheto aberto: " + livroInfo.info.titulo },
      palco, h("div", { class: "controles-leitor" }, bAnt, info, bProx, bFechar));
    document.body.append(raiz);

    let viradas = 0;
    const maxViradas = estreito ? nFolhas - 1 : nFolhas;
    function sync() {
      bAnt.disabled = viradas === 0; bProx.disabled = viradas >= maxViradas;
      if (viradas === 0) info.textContent = "Capa";
      else if (estreito) info.textContent = `Página ${viradas} de ${nFolhas - 1}`;
      else if (viradas >= nFolhas) info.textContent = "Contracapa";
      else info.textContent = `Páginas ${2 * viradas - 1}–${2 * viradas} de ${pags.length - 2}`;
      livro.classList.toggle("fechado", viradas === 0 && !estreito);
    }
    function zs() { folhas.forEach((f, k) => { if (!f.classList.contains("movendo")) f.style.zIndex = f.classList.contains("virada") ? k + 1 : nFolhas - k; }); }
    function virar(dir) {
      const k = dir > 0 ? viradas : viradas - 1;
      if (k < 0 || k >= maxViradas) return;
      const f = folhas[k];
      f.classList.add("movendo"); f.style.zIndex = nFolhas + 2; f.classList.remove("fora");
      f.classList.toggle("virada", dir > 0);
      viradas += dir; sync();
      const fim = () => { f.classList.remove("movendo"); if (dir > 0 && estreito) f.classList.add("fora"); zs(); };
      if (reduz()) fim(); else setTimeout(fim, 660);
    }
    bAnt.addEventListener("click", () => virar(-1));
    bProx.addEventListener("click", () => virar(1));
    palco.addEventListener("click", (e) => { const r = palco.getBoundingClientRect(); virar(e.clientX > r.left + r.width / 2 || estreito ? 1 : -1); });
    function fechar() {
      document.removeEventListener("keydown", teclas);
      raiz.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur(180), easing: SAIDA }).onfinish = () => { raiz.remove(); voltarFoco?.focus?.({ preventScroll: true }); };
    }
    bFechar.addEventListener("click", fechar);
    function teclas(e) {
      if (!raiz.isConnected) return document.removeEventListener("keydown", teclas);
      if (e.key === "Escape") fechar();
      else if (e.key === "PageDown" || (e.key === " " && e.target === document.body)) { e.preventDefault(); virar(1); }
      else if (e.key === "PageUp") { e.preventDefault(); virar(-1); }
    }
    document.addEventListener("keydown", teclas);
    sync();

    raiz.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur(260), easing: SAIDA });
    // voo: o folheto desenhado sai do varal e vira a capa em xilogravura
    if (de && !reduz()) {
      livro.style.visibility = "hidden";
      requestAnimationFrame(() => {
        const alvo = folhas[0].getBoundingClientRect();
        const voa = h("div", { class: "voadora", style: `left:${alvo.left}px;top:${alvo.top}px;width:${alvo.width}px;height:${alvo.height}px;--W:${alvo.width}px` },
          capaCartoon(livroInfo.info.cor, de.icone), capaXilo(livroInfo.info));
        const xilo = voa.lastChild;
        document.body.append(voa);
        voa.animate([{ transform: `translate(${de.left - alvo.left}px,${de.top - alvo.top}px) scale(${de.width / alvo.width})` }, { transform: "none" }], { duration: 560, easing: SAIDA });
        xilo.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)" }], { duration: 260, delay: 300, easing: SAIDA, fill: "both" }).onfinish = () => {
          livro.style.visibility = ""; voa.remove();
          setTimeout(() => virar(1), 160);
        };
      });
    } else {
      setTimeout(() => virar(1), dur(200));
    }
    bFechar.focus({ preventScroll: true });

  }

  // ---------- o varal do folheto nº 1 ----------
  // Uma corda na página: cada cordel gerado cai nela em branco, é carimbado e
  // fica pendurado. Clicar abre o livreto. Guarda os últimos (cabe 2 a 5).
  function varalDaPagina(area) {
    if (area._varal) return area._varal;
    area.classList.add("varal-pagina");
    const corda = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    corda.setAttribute("class", "vp-corda"); corda.setAttribute("viewBox", "0 0 1000 60");
    corda.setAttribute("preserveAspectRatio", "none"); corda.setAttribute("aria-hidden", "true");
    corda.innerHTML = '<path d="M0 8 Q500 50 1000 8" fill="none" stroke="currentColor" stroke-width="3" vector-effect="non-scaling-stroke"/>';
    const lista = h("ul", { class: "vp-lista" });
    area.append(h("span", { class: "vp-poste e", "aria-hidden": "true" }), h("span", { class: "vp-poste d", "aria-hidden": "true" }), corda, lista);
    const itens = [];
    const yCorda = (t) => (1 - t) * (1 - t) * 8 + 2 * (1 - t) * t * 50 + t * t * 8;
    const cabe = () => { const fw = itens[0]?.offsetWidth || 110; return Math.max(2, Math.min(5, Math.floor((area.clientWidth - 30) / (fw + 30)))); };
    function arrumar() {
      const n = itens.length;
      itens.forEach((li, i) => {
        const t = (i + 0.5) / n;
        li.style.left = `${t * area.clientWidth - li.offsetWidth / 2}px`;
        li.style.top = `${yCorda(t) + 12}px`;
      });
      requestAnimationFrame(() => itens.forEach((li) => li.classList.add("posto")));
    }
    addEventListener("resize", arrumar);

    function folheto(res) {
      const { cor, ic } = visualDe(res);
      const nome = titulo(res);
      const b = h("button", { type: "button", class: "vp-folheto", style: `--cor:${cor}`, "aria-label": `Abrir o cordel nº ${res.semente ?? "?"}: ${nome}` },
        h("span", { class: "vp-pregador", "aria-hidden": "true" }),
        h("span", { class: "vp-papel" }, h("b", {}, `Nº ${res.semente ?? "?"}`), h("span", { class: "vp-desenho" }, svgUse(ic)), h("small", {}, "abrir")));
      b.addEventListener("click", () => {
        const r = b.querySelector(".vp-papel").getBoundingClientRect();
        abrirLeitor(paginasDoCordel(res, cor), { de: { left: r.left, top: r.top, width: r.width, height: r.height, icone: ic }, voltarFoco: b });
      });
      return b;
    }
    // a matriz desce, bate e deixa a xilogravura no papel
    async function carimbar(li) {
      const papel = li.querySelector(".vp-papel");
      const m = h("span", { class: "vp-matriz", "aria-hidden": "true" });
      papel.append(m);
      if (reduz()) { li.classList.remove("em-branco"); m.remove(); return; }
      await m.animate([{ transform: "translateY(-160%)" }, { transform: "none" }], { duration: 190, easing: BATE, fill: "forwards" }).finished;
      li.classList.remove("em-branco");
      li.animate([{ translate: "0 0" }, { translate: "0 5px" }, { translate: "0 0" }], { duration: 170, easing: SAIDA });
      await espera(120);
      await m.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-160%)", opacity: 0 }], { duration: 260, easing: SAIDA, fill: "forwards" }).finished;
      m.remove();
    }
    // espera o varal aparecer na tela para o carimbo não acontecer escondido
    const quandoVisivel = () => new Promise((ok) => {
      const obs = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { obs.disconnect(); ok(); } }, { threshold: 0.6 });
      obs.observe(area);
    });

    let fila = Promise.resolve();
    function pendurar(res) {
      fila = fila.then(async () => {
        const li = h("li", { class: "vp-item em-branco" }, folheto(res));
        if (itens.length >= cabe()) {
          const velho = itens.shift();
          velho.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(90px) rotate(12deg)", opacity: 0 }], { duration: dur(300), easing: "ease-in" }).onfinish = () => velho.remove();
        }
        itens.push(li); lista.append(li); arrumar();
        await quandoVisivel();
        await li.animate([{ transform: "translateY(-220px) rotate(-10deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: dur(520), easing: MOLA }).finished;
        await carimbar(li);
      });
      return fila;
    }
    return (area._varal = { pendurar });
  }

  // ---------- montagem ----------
  const raiz = document.getElementById("banca");
  if (!raiz) return;
  raiz.insertAdjacentHTML("afterbegin", cena());
  const svg = raiz.querySelector("svg.cena");
  const texto = document.getElementById("banca-texto");
  const dlgEl = document.getElementById("dialogo");
  const pedir = document.getElementById("pedir");
  const ler = document.getElementById("ler");
  const pular = document.getElementById("pular");
  const dlg = dialogo(dlgEl);

  dlg.reservar(FALA_CHEGADA);
  // a corda do folheto nº 1 já fica esticada, esperando o primeiro cordel
  const varalPg = document.getElementById("varal");
  if (varalPg) varalDaPagina(varalPg);
  const visivel = () => raiz.offsetParent !== null; // a aba Banca está aberta?
  const ajustar = () => { if (visivel()) encaixar(raiz, svg, texto); };
  ajustar(); document.fonts?.ready.then(ajustar);
  addEventListener("resize", ajustar);
  vento(raiz, () => [...svg.querySelectorAll(".bandeira,.balanca"), texto.querySelector(".placa")]);

  // chegada do carrinho
  const car = svg.querySelector("#carrinho");
  svg.classList.add("chegando");
  const anims = [car.animate([{ transform: "translateX(-1500px)" }, { transform: "none" }], { duration: dur(1400), easing: SAIDA }),
    ...[...svg.querySelectorAll(".roda")].map((r) => r.animate([{ transform: "rotate(-960deg)" }, { transform: "none" }], { duration: dur(1400), easing: SAIDA }))];
  let falou = 0; // quantas das duas falas já saíram
  anims[0].onfinish = () => {
    svg.classList.remove("chegando"); pular.remove();
    car.animate([{ transform: "translateY(0)" }, { transform: "translateY(5px)" }, { transform: "none" }], { duration: dur(280), easing: SAIDA });
    if (falou === 0) {
      falou = 1;
      dlgEl.classList.remove("esperando");
      dlgEl.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: dur(220), easing: SAIDA });
      dlg.falar(FALA_CHEGADA);
    }
  };
  pular.addEventListener("click", () => anims.forEach((a) => a.finish()));
  // Abriu direto noutra aba: o carrinho só chega quando a Banca aparecer.
  if (!visivel()) anims.forEach((a) => a.pause());
  addEventListener("abas:mudou", (e) => {
    if (e.detail !== "banca") return;
    ajustar();
    anims.forEach((a) => { if (a.playState === "paused") a.play(); });
  });

  // Depois da segunda fala, Seu Damião sai da caixa de fala e vai para a cabine.
  async function irParaCabine() {
    // a caixa encolhe até sumir e os botões sobem junto, sem salto
    const cs = getComputedStyle(dlgEl);
    dlgEl.style.overflow = "hidden";
    await dlgEl.animate([
      { height: dlgEl.offsetHeight + "px", marginTop: cs.marginTop, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, borderTopWidth: cs.borderTopWidth, borderBottomWidth: cs.borderBottomWidth, opacity: 1 },
      { height: "0px", marginTop: "0px", paddingTop: "0px", paddingBottom: "0px", borderTopWidth: "0px", borderBottomWidth: "0px", opacity: 0 },
    ], { duration: dur(340), easing: NO_LUGAR }).finished;
    dlgEl.hidden = true; ajustar();
    const cab = svg.querySelector("#damiao-cab");
    cab.animate([{ transform: "translateY(90px)" }, { transform: "none" }], { duration: dur(520), easing: MOLA, fill: "forwards" }).finished.then(() => {
      cab.style.transform = "none";
      cab.querySelector(".mao").animate([{ transform: "rotate(0)" }, { transform: "rotate(-22deg)" }, { transform: "rotate(16deg)" }, { transform: "rotate(0)" }], { duration: dur(700), iterations: 3, easing: "ease-in-out" });
    });
  }

  let atual = null, gerou = false, fila = Promise.resolve();
  async function abrir() {
    if (!atual) return;
    const { f, res, cor, ic } = atual, r = f.querySelector(".f-papel").getBoundingClientRect();
    const cr = raiz.getBoundingClientRect();
    const cx = r.left + r.width / 2 - cr.left, cy = r.top + r.height / 2 - cr.top;
    const zoom = svg.animate([{ transform: "none" }, { transform: `translate(${cx}px,${cy}px) scale(2.4) translate(${-cx}px,${-cy}px)` }], { duration: dur(520), easing: NO_LUGAR, fill: "forwards" });
    await zoom.finished;
    const r2 = f.querySelector(".f-papel").getBoundingClientRect();
    abrirLeitor(paginasDoCordel(res, cor), { de: { left: r2.left, top: r2.top, width: r2.width, height: r2.height, icone: ic }, voltarFoco: f });
    setTimeout(() => zoom.cancel(), dur(600));
  }
  ler.addEventListener("click", abrir);

  async function carimbar(res) {
    anims.forEach((a) => a.finish());
    const { cor, ic } = visualDe(res);
    const f = await imprimirNaVaga(svg, cor, ic);
    atual = { f, res, cor, ic };
    f.addEventListener("click", abrir);
    f.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } });
    ler.hidden = false;
    if (falou < 2) {
      falou = 2; dlgEl.classList.remove("esperando");
      await dlg.falar(FALA_PRONTO);
      await espera(2600);
      irParaCabine();
    }
  }

  window.Banca = {
    // app.js avisa quando o pedido começa e termina
    ocupado(sim) {
      pedir.disabled = sim;
      pedir.textContent = sim ? "Escrevendo…" : gerou ? "Gerar outro" : "Quero um cordel";
    },
    // O varal do folheto nº 1: cada cordel pronto fica pendurado nele.
    pendurar(res, area) { return varalDaPagina(area).pendurar(res); },
    // Só cordel pronto vai para o varal; erro aparece na bancada (app.js/erros.js).
    resposta(res) {
      if (res?.ok) { gerou = true; fila = fila.then(() => carimbar(res)); }
      return fila;
    },
  };
})();
