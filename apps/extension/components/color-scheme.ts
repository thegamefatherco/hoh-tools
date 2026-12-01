/**
 * Follows the system colour scheme. The web app does this with an inline script, which
 * the extension's content security policy does not allow.
 */
export const followColorScheme = (): void => {
  const query = matchMedia("(prefers-color-scheme: dark)");
  const apply = (): void => {
    document.documentElement.classList.toggle("dark", query.matches);
  };
  apply();
  query.addEventListener("change", apply);
};
