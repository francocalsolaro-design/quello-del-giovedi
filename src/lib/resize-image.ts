/**
 * Ridimensiona un'immagine nel browser (lato lungo massimo `max` px, JPEG)
 * così il caricamento è veloce anche da telefono. Restituisce un data URL.
 * Se il risultato supera `maxBytes`, riprova con qualità più bassa.
 */
export async function resizeImage(file: File, max: number, maxBytes = 1_100_000): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Immagine non leggibile"));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    let data = "";
    for (const q of [0.85, 0.75, 0.6]) {
      data = canvas.toDataURL("image/jpeg", q);
      if (data.length * 0.75 <= maxBytes) break;
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

