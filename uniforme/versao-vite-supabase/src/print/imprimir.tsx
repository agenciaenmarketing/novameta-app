// Impressão nativa do navegador: renderiza o conteúdo numa área própria e chama window.print().
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

export function imprimir(conteudo: ReactNode, pagina: "A4" | "etiqueta" | "80mm" | "58mm" = "A4") {
  const area = document.createElement("div");
  area.className = "area-impressao";
  const estilo = document.createElement("style");
  estilo.textContent = {
    A4: "@page { size: A4; margin: 0; }",
    etiqueta: "@page { size: 100mm 62mm; margin: 0; }",
    // bobina térmica: largura fixa, altura acompanha o conteúdo
    "80mm": "@page { size: 80mm auto; margin: 0; } html, body { width: 80mm; }",
    "58mm": "@page { size: 58mm auto; margin: 0; } html, body { width: 58mm; }",
  }[pagina];
  document.head.appendChild(estilo);
  document.body.appendChild(area);
  const root = createRoot(area);
  flushSync(() => root.render(conteudo));
  document.body.classList.add("imprimindo");
  if (pagina === "80mm" || pagina === "58mm") {
    // bobina: a altura da "página" acompanha o cupom (o navegador não aceita altura automática)
    area.style.display = "block";
    const alturaMm = Math.ceil((area.scrollHeight * 25.4) / 96) + 4;
    area.style.display = "";
    estilo.textContent = `@page { size: ${pagina} ${alturaMm}mm; margin: 0; } html, body { width: ${pagina}; }`;
  }
  const limpar = () => {
    document.body.classList.remove("imprimindo");
    root.unmount();
    area.remove();
    estilo.remove();
    window.removeEventListener("afterprint", limpar);
  };
  window.addEventListener("afterprint", limpar);
  // espera o logo carregar antes de abrir a janela de impressão
  setTimeout(() => {
    window.print();
    setTimeout(() => document.body.classList.contains("imprimindo") && limpar(), 1500);
  }, 150);
}
