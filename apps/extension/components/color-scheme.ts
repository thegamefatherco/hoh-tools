/** The web app uses an inline script for this, which the extension's CSP forbids. */
export const followColorScheme = (): void => {
  const query = matchMedia("(prefers-color-scheme: dark)");
  const apply = (): void => {
    document.documentElement.classList.toggle("dark", query.matches);
  };
  apply();
  query.addEventListener("change", apply);
};
