import { useState } from "react";
import { Copy, Upload } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Consulta para o SQL Editor do Supabase: devolve todos os dados num JSON só. */
export const CONSULTA_EXPORTACAO = `select json_build_object(
  'profiles', (select coalesce(json_agg(t), '[]') from public.profiles t),
  'user_roles', (select coalesce(json_agg(t), '[]') from public.user_roles t),
  'senhas', (select coalesce(json_object_agg(id, encrypted_password), '{}') from auth.users where coalesce(encrypted_password, '') <> ''),
  'turmas', (select coalesce(json_agg(t), '[]') from public.turmas t),
  'alunos', (select coalesce(json_agg(t), '[]') from public.alunos t),
  'passeios', (select coalesce(json_agg(t), '[]') from public.passeios t),
  'passeio_turmas', (select coalesce(json_agg(t), '[]') from public.passeio_turmas t),
  'participacoes', (select coalesce(json_agg(t), '[]') from public.participacoes t),
  'cobrancas', (select coalesce(json_agg(t), '[]') from public.cobrancas t),
  'custos_passeio', (select coalesce(json_agg(t), '[]') from public.custos_passeio t),
  'parametros_precificacao', (select coalesce(json_agg(t), '[]') from public.parametros_precificacao t),
  'comunicados', (select coalesce(json_agg(t), '[]') from public.comunicados t),
  'historico', (select coalesce(json_agg(t), '[]') from public.historico t),
  'configuracoes', (select coalesce(json_agg(t), '[]') from public.configuracoes t),
  'professor_turmas', (select coalesce(json_agg(t), '[]') from public.professor_turmas t),
  'audit_log', (select coalesce(json_agg(t), '[]') from public.audit_log t)
)::text as dados;`;

/** Aceita o JSON puro ou o CSV que o Supabase baixa (uma coluna "dados"). */
export function lerExportacao(texto: string): Record<string, unknown> {
  const t = texto.trim().replace(/^﻿/, "");
  if (t.startsWith("{")) return JSON.parse(t);
  const ini = t.indexOf('"');
  const fim = t.lastIndexOf('"');
  if (ini < 0 || fim <= ini) throw new Error("Arquivo não reconhecido.");
  return JSON.parse(t.slice(ini + 1, fim).replace(/""/g, '"'));
}

/** Migração única: dados do Supabase → MySQL do novameta.app. Só aparece no modo API para a Direção. */
export default function ImportarSupabase() {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Record<string, number> | null>(null);

  const importar = async (arquivo: File) => {
    setEnviando(true);
    try {
      const dados = lerExportacao(await arquivo.text());
      if (!Array.isArray(dados.passeios)) throw new Error("O arquivo não tem a lista de eventos. Confira a consulta.");
      const r = await db.importar!(dados);
      setResultado(r);
      toast.success("Dados importados.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Trazer os dados do sistema antigo (Supabase)</CardTitle>
        <CardDescription>Uma vez só, com o sistema novo ainda vazio. As senhas da equipe continuam as mesmas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <ol className="list-decimal space-y-1 pl-5">
          <li>No Supabase, abra <strong>SQL Editor</strong> → <strong>New query</strong>.</li>
          <li>Cole a consulta abaixo e clique em <strong>Run</strong>.</li>
          <li>No resultado, clique em <strong>Export</strong> → <strong>Download CSV</strong>.</li>
          <li>Envie o arquivo baixado aqui. Depois, apague o arquivo do computador (ele tem dados dos alunos).</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigator.clipboard?.writeText(CONSULTA_EXPORTACAO).then(() => toast.success("Consulta copiada."))}><Copy /> Copiar consulta</Button>
          <Button asChild variant="marca" disabled={enviando}>
            <label className="cursor-pointer">
              <Upload /> {enviando ? "Importando…" : "Enviar arquivo"}
              <input type="file" accept=".csv,.json,.txt" className="sr-only" disabled={enviando}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importar(f); }} />
            </label>
          </Button>
        </div>
        {resultado && (
          <p className="rounded-md bg-muted p-3 text-xs">
            Importado: {Object.entries(resultado).map(([k, v]) => `${k} ${v}`).join(" · ")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
