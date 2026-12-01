// Usernames for finding friends: unique, lower case, 3–20 characters,
// starting with a letter; letters, numbers, "_" and "." after that. The
// server checks the same rules and whether a name is free.
const SHAPE = /^[a-z][a-z0-9_.]{2,19}$/;

/** What someone typed, as a username: no "@", no spaces, lower case. */
export function cleanUsername(value: string): string {
  return value.trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase();
}

export function usernameShapeOk(value: string): boolean {
  return SHAPE.test(value) && !value.includes("..") && !value.endsWith(".");
}

const cyrillic: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

/** A first suggestion from someone's public name: "José Lima" → "jose_lima". */
export function usernameSeed(name: string): string {
  const latin = Array.from(name.toLowerCase())
    .map((ch) => cyrillic[ch] ?? ch)
    .join("")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const seed = latin
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .join("_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 20)
    .replace(/_+$/, "");
  return usernameShapeOk(seed) ? seed : "";
}
