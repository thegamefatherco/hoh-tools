/** Hands the viewer a text file to save. */
export const downloadText = (
  fileName: string,
  text: string,
  type = "application/json"
): void => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke after the click has been handled, so the download can start.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
};
