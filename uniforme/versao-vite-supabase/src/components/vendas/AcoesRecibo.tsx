import { useState } from "react";
import { toast } from "sonner";
import { bytesCupom, ehAndroid, imprimirBluetooth, imprimirRawBT, temBluetooth } from "@/lib/escpos";
import { Download, Printer } from "lucide-react";
import { useB } from "@/data";
import type { VendaC } from "@/lib/dominio";
import type { FormatoRecibo } from "@/lib/tipos";
import { cupomPDF, reciboPDF } from "@/lib/pdf";
import { imprimir } from "@/print/imprimir";
import { ReciboCupom, ReciboImpresso } from "@/print/Recibo";
import { Button } from "../ui/button";
import { Select } from "../ui/input";

// Cada aparelho lembra o formato que usa (ex.: tablet com impressora Bluetooth = bt58; computador = A4).
type Formato = FormatoRecibo | "bt58" | "bt80" | "rawbt58" | "rawbt80";
const CHAVE = "novameta-formato-recibo";
const lerFormato = (): Formato | null => {
  try { return (localStorage.getItem(CHAVE) as Formato) || null; } catch { return null; }
};
const larguraDe = (f: Formato) => (f.endsWith("80") ? "80mm" : "58mm") as "58mm" | "80mm";

export function useRecibo() {
  const { base, calc } = useB();
  const [formato, setFormatoEstado] = useState<Formato>(() => lerFormato() ?? base.config.formato_recibo);
  const setFormato = (f: Formato) => {
    setFormatoEstado(f);
    try { localStorage.setItem(CHAVE, f); } catch { /* sem storage */ }
  };
  const atendente = (v: VendaC) => (v.vendedor_id ? calc.userMap.get(v.vendedor_id) ?? "Equipe" : "—");
  return {
    formato, setFormato,
    imprimirRecibo: async (v: VendaC) => {
      if (formato.startsWith("bt") || formato.startsWith("rawbt")) {
        const dados = bytesCupom(v, base.config, atendente(v), larguraDe(formato));
        const viaApp = () => imprimirRawBT(dados);
        if (formato.startsWith("rawbt")) {
          if (!ehAndroid()) return toast.error("O app RawBT só existe para Android.");
          return viaApp();
        }
        if (!temBluetooth()) {
          if (ehAndroid()) return toast.error("Este navegador não acessa o Bluetooth. Use o Google Chrome ou escolha \"Bluetooth pelo app RawBT\".");
          return toast.error("Este aparelho não permite imprimir por Bluetooth pelo navegador. Use o Google Chrome no Android ou no computador.");
        }
        try {
          toast.info("Escolha a impressora na lista e toque em Parear/Conectar.");
          await imprimirBluetooth(dados);
          toast.success("Recibo enviado para a impressora.");
        } catch (e) {
          const m = (e as Error).message || "";
          if (/cancel/i.test(m)) return;
          toast.error(ehAndroid() ? "Não consegui imprimir direto. Tente pelo app RawBT." : `Não consegui imprimir: ${m}`, ehAndroid() ? { action: { label: "Abrir RawBT", onClick: viaApp }, duration: 10000 } : undefined);
        }
        return;
      }
      if (formato === "a4") imprimir(<ReciboImpresso v={v} cfg={base.config} atendente={atendente(v)} />);
      else imprimir(<ReciboCupom v={v} cfg={base.config} atendente={atendente(v)} largura={formato as "58mm" | "80mm"} />, formato as "58mm" | "80mm");
    },
    baixarRecibo: (v: VendaC) => {
      if (formato === "a4") reciboPDF(v, base.config, atendente(v));
      else cupomPDF(v, base.config, atendente(v), formato === "80mm" || formato === "58mm" ? formato : larguraDe(formato));
    },
  };
}

export function BotoesRecibo({ v, tamanho = "default" }: { v: VendaC; tamanho?: "default" | "sm" }) {
  const { formato, setFormato, imprimirRecibo, baixarRecibo } = useRecibo();
  return (
    <>
      <Button size={tamanho} onClick={() => imprimirRecibo(v)}><Printer /> Imprimir recibo</Button>
      <Button size={tamanho} variant="outline" onClick={() => baixarRecibo(v)}><Download /> Baixar PDF</Button>
      <Select aria-label="Formato do recibo" title="Formato do recibo" className={tamanho === "sm" ? "h-8 w-auto text-xs" : "w-auto"} value={formato} onChange={(e) => setFormato(e.target.value as Formato)}>
        <optgroup label="Impressora comum / maquininha smart">
          <option value="a4">Folha A4</option>
          <option value="80mm">Cupom 80 mm</option>
          <option value="58mm">Cupom 58 mm</option>
        </optgroup>
        <optgroup label="Impressora térmica Bluetooth">
          <option value="bt58">Bluetooth 58 mm (direto)</option>
          <option value="bt80">Bluetooth 80 mm (direto)</option>
          <option value="rawbt58">Bluetooth 58 mm pelo app RawBT</option>
          <option value="rawbt80">Bluetooth 80 mm pelo app RawBT</option>
        </optgroup>
      </Select>
    </>
  );
}
