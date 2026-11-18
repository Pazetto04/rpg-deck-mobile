import { validatePassword } from "./passwordRules";
import { profileAvatar } from "./userProfile";
// Public profile metadata is for display only. Authorization always uses the Auth user ID.
export function accountIdentity(user) {
  const avatar = profileAvatar(user.user_metadata?.rpg_deck_avatar);
  return { ...(avatar ? { avatar } : {}), id: user.id, email: user.email || "", displayName: typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name.trim().slice(0, 60) : "" };
}
export function needsWelcome({ ready, welcomeReady, welcomeCompleted, account }) {
  return !!(ready && welcomeReady && !welcomeCompleted && !account);
}
export function validateSignup({ displayName, email, password, confirm }) {
  const name = displayName.trim(), address = email.trim();
  if (!name || name.length > 60) throw Error("Informe um nome de exibição com até 60 caracteres.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) throw Error("Informe um e-mail válido.");
  validatePassword(password, confirm);
  return { displayName: name, email: address, password };
}
export async function registerAccount(auth, fields, redirectTo) {
  const values = validateSignup(fields);
  const result = await auth.signUp({ email: values.email, password: values.password, options: { emailRedirectTo: redirectTo, data: { display_name: values.displayName } } });
  if (result.error) throw result.error;
  return result.data.session
    ? { title: "Conta criada", message: `Bem-vindo, ${values.displayName}! Sua conta está pronta para usar.` }
    : { title: "Verifique seu e-mail", message: `Solicitação de cadastro enviada! Confira ${values.email} para encontrar o link de confirmação da sua conta. Verifique também a pasta de spam e abra o link neste aparelho.` };
}


