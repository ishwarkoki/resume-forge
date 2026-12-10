/**
 * Page count read straight from the PDF's page tree (`/Type /Pages ... /Count N`). The PDF writer
 * leaves the tree uncompressed, which lets fitting count pages without a second PDF parser.
 * Returns null when the tree can't be found.
 */
export function countPdfPages(bytes: Uint8Array): number | null {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  const counts: number[] = [];
  for (const m of text.matchAll(/<<[^<>]*\/Type\s*\/Pages[^<>]*>>/g)) {
    const c = /\/Count\s+(\d+)/.exec(m[0]);
    if (c?.[1]) counts.push(Number(c[1]));
  }
  // Nested page trees list the root last; the largest count is the whole document.
  return counts.length > 0 ? Math.max(...counts) : null;
}
