import { AuthFormError, weakPasswordFeedback } from "./passwordRules";
export function authErrorMessage(error, mode = "login") {
  if (error.field) return error.message;
  if (/fetch|network|abort|timeout/i.test(error.message || "") || error.code === "request_timeout") return "Sem conexão. Seus dados locais continuam disponíveis. Conecte-se e tente novamente.";
  if (error.code === "invalid_credentials") return "E-mail ou senha incorretos. Confira o e-mail, as letras maiúsculas/minúsculas e os espaços da senha. Se precisar, toque em ‘Esqueci minha senha’.";
  if (error.code === "weak_password" || error.name === "AuthWeakPasswordError") return weakPasswordFeedback(error);
  if (error.code === "email_not_confirmed") return "Confirme seu e-mail antes de entrar. Confira a caixa de entrada e o spam ou toque em ‘Reenviar confirmação de e-mail’.";
  if (["over_request_rate_limit", "over_email_send_rate_limit"].includes(error.code) || error.status === 429) return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
  if (["user_already_exists", "email_exists"].includes(error.code)) return "Este e-mail já está em uso. Tente entrar ou recuperar sua senha.";
  if (error.code === "email_address_invalid") return "Informe um e-mail válido.";
  if (error.code === "email_address_not_authorized") return "Não foi possível enviar o e-mail de confirmação. Tente novamente mais tarde.";
  if (error.code === "signup_disabled") return "O cadastro de contas está indisponível no momento. Tente novamente mais tarde.";
  if (error.code) return mode === "signup" ? "Não foi possível criar sua conta. Confira os dados e tente novamente." : "Não foi possível entrar. Tente novamente.";
  return error.message || "Não foi possível concluir. Tente novamente.";
}
export function validateLoginFields({ email, password }) {
  const address = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) throw Error("Informe um e-mail válido.");
  if (!password) throw new AuthFormError("password", "Informe sua senha para entrar.");
  // Existing accounts may predate the current signup policy. Let Auth verify them.
  return { email: address, password };
}
export async function loginAccount(auth, fields) {
  const values = validateLoginFields(fields);
  const result = await auth.signInWithPassword(values);
  if (result.error) throw result.error;
  return result.data;
}
