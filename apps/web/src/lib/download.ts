export function safeFilename(name: string, fallback = "document"): string {
  const cleaned = name
    .trim()
    .replace(/[^\w\s.-]+/g, "")
    .replace(/\s+/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "");
  return cleaned || fallback;
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function downloadText(filename: string, content: string, mime = "text/plain"): void {
  downloadBlob(filename, new Blob([content], { type: `${mime};charset=utf-8` }));
}
