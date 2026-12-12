// Gera o seed fictício em JSON (datas relativas a hoje) para os testes da API PHP.
// Uso: npx vite-node scripts/gerar-seed-json.ts > /caminho/seed.json
import { gerarSeed } from "../src/data/seed";
import { hojeISO, somarDias } from "../src/lib/format";

const hoje = hojeISO();
const dados = gerarSeed({
  dia: (n) => somarDias(hoje, n),
  instante: (n, h = 9) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(h, 0, 0, 0);
    return d.toISOString();
  },
});
process.stdout.write(JSON.stringify(dados));
