import { validatePassword } from "./passwordRules";
export function validateNewPassword(password, confirm) {
  return validatePassword(password, confirm);
}
export function passwordError(error) {
  if (/fetch|network|abort|timeout/i.test(error.message || "")) return "Sem conexão. Conecte-se à internet para alterar sua senha.";
  if (["invalid_credentials", "invalid_current_password"].includes(error.code)) return "A senha atual está incorreta.";
  if (error.code === "same_password") return "Escolha uma senha diferente da atual.";
  if (error.code === "weak_password") return "A senha não atende às regras da conta. Use uma senha mais forte.";
  if (["over_request_rate_limit"].includes(error.code) || error.status === 429) return "Muitas tentativas. Aguarde antes de tentar novamente.";
  if (["reauthentication_needed", "reauthentication_not_valid"].includes(error.code)) return "Entre novamente na sua conta e tente alterar a senha outra vez.";
  return error.message || "Não foi possível alterar a senha. Tente novamente.";
}
async function requireAccount(auth, owner) {
  if (!auth || !owner) throw Error("Entre na sua conta para alterar a senha.");
  const result = await auth.getSession();
  if (result.error) throw result.error;
  if (result.data.session?.user?.id !== owner) throw Error("Sua sessão mudou ou expirou. Entre novamente nesta conta.");
  return result.data.session.user;
}
export async function changeWithCurrentPassword(auth, owner, current, password, confirm) {
  validateNewPassword(password, confirm);
  if (!current || current.length > 200) throw Error("Informe sua senha atual.");
  if (current === password) throw Error("Escolha uma senha diferente da atual.");
  await requireAccount(auth, owner);
  const result = await auth.updateUser({ password, current_password: current });
  if (result.error) throw result.error;
}


