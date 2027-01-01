// Which hosted services the app should wake up when it opens. Pure, so it can be tested without a phone.
// Only https addresses are used: local development servers never sleep.
export function warmTargets(config: { auth?: string; api?: string; seller?: string }): string[] {
  const urls = new Set<string>();
  const add = (build: () => string) => { try { urls.add(build()); } catch { /* An invalid address is ignored. */ } };
  const auth = config.auth?.trim();
  if (auth) add(() => `${auth.replace(/\/+$/, '')}/health`);
  for (const base of [config.api?.trim(), config.seller?.trim()]) if (base) add(() => `${base.replace(/\/+$/, '')}/api/health`);
  return [...urls].filter(url => /^https:\/\//i.test(url));
}
