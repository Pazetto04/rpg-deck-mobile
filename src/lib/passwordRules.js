export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export const PASSWORD_HINT = `Use de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres.`;
export class AuthFormError extends Error {
  constructor(field, message) { super(message); this.name = "AuthFormError"; this.field = field; }
}
export function passwordIssue(password) {
  if (typeof password !== "string" || !password) return "Crie uma senha para sua conta.";
  if (password.length < PASSWORD_MIN) return `Sua senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`;
  if (password.length > PASSWORD_MAX) return `Sua senha pode ter no máximo ${PASSWORD_MAX} caracteres.`;
  return "";
}
export function confirmationIssue(password, confirm) {
  if (!confirm) return "Confirme sua senha.";
  if (password !== confirm) return "As senhas precisam ser iguais. Confira a confirmação.";
  return "";
}
export function validatePassword(password, confirm) {
  const issue = passwordIssue(password);
  if (issue) throw new AuthFormError("password", issue);
  const mismatch = confirmationIssue(password, confirm);
  if (mismatch) throw new AuthFormError("confirm", mismatch);
  return password;
}
export function weakPasswordFeedback(error) {
  const reasons = Array.isArray(error.reasons) ? error.reasons : [];
  if (reasons.includes("pwned")) return "Esta senha apareceu em vazamentos de dados. Escolha outra senha que você não use em outros serviços.";
  if (reasons.includes("characters")) return "A senha foi recusada pelas regras de segurança da conta. Inclua as letras, números ou símbolos exigidos pelo serviço.";
  if (reasons.includes("length")) return `${PASSWORD_HINT} O serviço pode exigir um tamanho mínimo maior; tente uma senha mais longa.`;
  return `A senha foi recusada por segurança. ${PASSWORD_HINT} Tente uma senha mais longa e menos previsível.`;
}
