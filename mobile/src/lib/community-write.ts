import { Alert, Platform } from "react-native";
import { backend } from "./backend";
import type { Language } from "./content";

// What a member writes for others is checked by AI before it is shown, and
// that needs their permission. Without it every message would wait for a
// moderator to read by hand, so the question is asked once, at the moment
// someone first writes, and says plainly what "Not now" means.
export const WRITE_WORDS: Record<Language, { title: string; body: string; without: string; card: string; declined: string; agree: string; later: string; failed: string }> = {
  en: {
    title: "Before you write",
    body: "Messages and posts are checked by AI before others see them. For that, your text is sent to our AI provider, Alibaba Cloud.",
    without: "If you choose Not now, you can still read everything, but you can't send messages in groups or post in discussions, prayers and stories. You can change this any time in Preferences.",
    card: "Without it you can still read everything, but you can’t send messages in groups or post in discussions, prayers and stories.",
    declined: "Not sent. To write here, tap send again and choose “I agree”.",
    agree: "I agree",
    later: "Not now",
    failed: "Couldn’t save your choice. Try again.",
  },
  pt: {
    title: "Antes de escrever",
    body: "Mensagens e publicações são verificadas por IA antes que outras pessoas as vejam. Para isso, seu texto é enviado ao nosso provedor de IA, a Alibaba Cloud.",
    without: "Se você escolher Agora não, ainda poderá ler tudo, mas não poderá enviar mensagens nos grupos nem publicar em conversas, orações e histórias. Você pode mudar isso quando quiser em Preferências.",
    card: "Sem isso você ainda pode ler tudo, mas não pode enviar mensagens nos grupos nem publicar em conversas, orações e histórias.",
    declined: "Não enviado. Para escrever aqui, toque em enviar de novo e escolha “Concordo”.",
    agree: "Concordo",
    later: "Agora não",
    failed: "Não foi possível salvar sua escolha. Tente novamente.",
  },
  es: {
    title: "Antes de escribir",
    body: "Los mensajes y publicaciones son revisados por IA antes de que otras personas los vean. Para eso, tu texto se envía a nuestro proveedor de IA, Alibaba Cloud.",
    without: "Si eliges Ahora no, podrás seguir leyendo todo, pero no podrás enviar mensajes en los grupos ni publicar en conversaciones, oraciones e historias. Puedes cambiarlo cuando quieras en Preferencias.",
    card: "Sin esto puedes seguir leyendo todo, pero no puedes enviar mensajes en los grupos ni publicar en conversaciones, oraciones e historias.",
    declined: "No enviado. Para escribir aquí, toca enviar otra vez y elige “Acepto”.",
    agree: "Acepto",
    later: "Ahora no",
    failed: "No se pudo guardar tu elección. Inténtalo de nuevo.",
  },
  ru: {
    title: "Прежде чем написать",
    body: "Сообщения и публикации проверяет ИИ, прежде чем их увидят другие. Для этого ваш текст отправляется нашему поставщику ИИ, Alibaba Cloud.",
    without: "Если выбрать «Не сейчас», вы по-прежнему сможете всё читать, но не сможете писать в группах и публиковать в обсуждениях, молитвах и историях. Это можно изменить в любой момент в Настройках.",
    card: "Без этого вы по-прежнему можете всё читать, но не сможете писать в группах и публиковать в обсуждениях, молитвах и историях.",
    declined: "Не отправлено. Чтобы писать здесь, нажмите «Отправить» ещё раз и выберите «Разрешить».",
    agree: "Разрешить",
    later: "Не сейчас",
    failed: "Не удалось сохранить выбор. Попробуйте ещё раз.",
  },
};

// Only a yes is remembered, and only for the person who gave it. A no is
// asked again the next time they try to write, so they can change their mind
// on the spot.
let agreed: string | null = null;
export function forgetWriteChoice() {
  agreed = null;
}

// On the web the question is a dialog inside the page (WriteAskHost). The
// browser's own confirm box is only a last resort: in-app browsers often
// block it and answer "no" at once, which made sending fail silently.
let pageDialog: ((language: Language) => Promise<boolean>) | null = null;
export function registerWriteAsk(ask: ((language: Language) => Promise<boolean>) | null) {
  pageDialog = ask;
}

function ask(language: Language): Promise<boolean> {
  const t = WRITE_WORDS[language] ?? WRITE_WORDS.en;
  const message = t.body + "\n\n" + t.without;
  if (Platform.OS === "web" && pageDialog) return pageDialog(language);
  if (Platform.OS === "web") {
    const confirm = (globalThis as { confirm?: (text: string) => boolean }).confirm;
    return Promise.resolve(confirm ? confirm(t.title + "\n\n" + message) : false);
  }
  return new Promise((resolve) =>
    Alert.alert(t.title, message, [
      { text: t.later, style: "cancel", onPress: () => resolve(false) },
      { text: t.agree, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}

/**
 * True when the person may send what they wrote. Asks once if they have not
 * agreed yet. When the answer cannot be read (offline, signed out), the write
 * goes ahead as it always did, and the server decides.
 */
export async function mayWrite(language: Language): Promise<boolean> {
  if (!backend) return true;
  try {
    const { data } = await backend.auth.getSession();
    const user = data.session?.user.id;
    if (!user) return true;
    if (agreed === user) return true;
    const current = await backend.rpc("ai_community_permission");
    if (current.error) return true;
    if (current.data === true) {
      agreed = user;
      return true;
    }
    if (!(await ask(language))) return false;
    const saved = await backend.rpc("set_ai_community_permission", { p_allowed: true, p_expected_user: user });
    if (saved.error) {
      Alert.alert((WRITE_WORDS[language] ?? WRITE_WORDS.en).failed);
      return false;
    }
    agreed = user;
    return true;
  } catch {
    return true;
  }
}
