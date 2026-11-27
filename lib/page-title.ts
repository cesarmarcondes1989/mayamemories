// Título da aba: "<nome da criança ou do evento> · Guardei pra você".
export const BRAND_SUFFIX = "Guardei pra você";
export const pageTitle = (name?: string | null) => (name?.trim() ? `${name.trim()} · ${BRAND_SUFFIX}` : BRAND_SUFFIX);
