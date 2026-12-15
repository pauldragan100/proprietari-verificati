"use client";

import { useRef, useState } from "react";
import { useL } from "./locale-provider";

const MAX_PX = 2000;

/** Micșorează o poză în browser (max. 2000 px, JPEG ~85%) ca trimiterea să meargă și pe date mobile (PV-12). */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 900_000) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, MAX_PX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // serverul refuză oricum ce nu poate citi, cu un mesaj clar
  }
}

/** Câmpul de poze: micșorează pozele înainte de trimitere și arată ce s-a ales. */
export function PhotoInput({ required = false, max = 12 }: { required?: boolean; max?: number }) {
  const L = useL();
  const ref = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; names: string[]; mb: number }>({ busy: false, names: [], mb: 0 });

  async function onChange() {
    const input = ref.current;
    if (!input?.files?.length) return setState({ busy: false, names: [], mb: 0 });
    setState((s) => ({ ...s, busy: true }));
    const files = await Promise.all([...input.files].slice(0, max).map(shrink));
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    setState({ busy: false, names: files.map((f) => f.name), mb: files.reduce((n, f) => n + f.size, 0) / 1e6 });
  }

  return (
    <div>
      <input
        ref={ref}
        name="photos"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        required={required}
        onChange={onChange}
        aria-describedby="photos-status"
        className="mt-2 block text-sm"
      />
      <p id="photos-status" role="status" className="mt-2 text-xs text-ink-600">
        {state.busy
          ? L("Pregătim pozele…", "Preparing photos…")
          : state.names.length
            ? L(`${state.names.length} poze alese (${state.mb.toFixed(1)} MB în total).`, `${state.names.length} photos chosen (${state.mb.toFixed(1)} MB in total).`)
            : null}
      </p>
    </div>
  );
}
