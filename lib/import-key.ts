/** Chave para reconhecer uma foto já importada: nome sem extensão + dia em que foi tirada. */
export const importKey = (name: string, date: string | null) => `${name.replace(/\.[^.]+$/, "").toLowerCase()}|${date ?? ""}`;
