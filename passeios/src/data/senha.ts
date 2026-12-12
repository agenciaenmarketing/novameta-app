// Convite e recuperação chegam com "type=invite|recovery" no endereço: a pessoa precisa criar a senha.
const CHAVE_SENHA = "novameta-precisa-senha";

export function marcarPrecisaSenha() {
  try { sessionStorage.setItem(CHAVE_SENHA, "1"); } catch { /* sem storage */ }
}
export function precisaDefinirSenha(): boolean {
  try { return sessionStorage.getItem(CHAVE_SENHA) === "1"; } catch { return false; }
}
export function senhaDefinida() {
  try { sessionStorage.removeItem(CHAVE_SENHA); } catch { /* */ }
}
