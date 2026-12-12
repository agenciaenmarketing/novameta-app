import { toast } from "sonner";
import { mudou } from "@/data";

/** Executa uma gravação: mostra o erro em português, recarrega a base e avisa o sucesso. */
export async function executar<T>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
  try {
    const r = await fn();
    await mudou();
    if (ok) toast.success(ok);
    return r;
  } catch (e) {
    toast.error(traduzirErro(e));
    return undefined;
  }
}

export function traduzirErro(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/row-level security|permission denied|Sem acesso/i.test(m)) return "Seu acesso não permite esta ação. Peça à direção.";
  if (/duplicate key.*matricula/i.test(m)) return "Já existe um aluno com essa matrícula.";
  if (/duplicate key.*nome/i.test(m)) return "Já existe um cadastro com esse nome.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Sem conexão. Verifique a internet e tente de novo.";
  return m;
}

export async function copiar(txt: string, ok = "Copiado") {
  try {
    await navigator.clipboard.writeText(txt);
    toast.success(ok);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let feito = false;
    try { feito = document.execCommand("copy"); } catch { /* */ }
    ta.remove();
    if (feito) toast.success(ok);
    else toast.warning("Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C.");
  }
}
