/** Адрес общего ИИ приходит вместе со сведениями об обновлении: включили — появился у всех, выключили — пропал. */
const OK = /^(https:\/\/[\w.-]+(\/[\w./-]*)?|http:\/\/localhost:\d+\/?)$/;
export const shared = (): string => { const u = localStorage.getItem('ai') ?? ''; return OK.test(u) ? u : ''; };
export const setShared = (u?: string) => { if (u && OK.test(u) && u.startsWith('https:')) localStorage.setItem('ai', u); else localStorage.removeItem('ai'); };
