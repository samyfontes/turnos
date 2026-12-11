"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { removeLogo, uploadLogo } from "./logo-actions";
import { Alert, Card } from "@/components/ui";

const SIZE = 256;

/** Recorta al centro en cuadrado y lo baja a 256 px: sube ~20 KB aunque la foto sea de 5 MB. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const toBlob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
  const webp = await toBlob("image/webp");
  // Safari viejo no genera webp (devuelve png): en ese caso, jpeg
  return webp && webp.type === "image/webp" ? webp : (await toBlob("image/jpeg"))!;
}

export function LogoForm({ src, businessName }: { src: string | null; businessName: string }) {
  const [state, action, pending] = useActionState(uploadLogo, undefined);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, startRemove] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setPreparing(true);
    try {
      const blob = await shrink(file);
      const fd = new FormData();
      fd.set("logo", new File([blob], "logo", { type: blob.type }));
      startRemove(() => action(fd));
    } catch {
      setError("No pudimos leer esa imagen. Probá con otra (JPG o PNG).");
    } finally {
      setPreparing(false);
      if (input.current) input.current.value = "";
    }
  }

  const busy = preparing || pending || removing;
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Logo o foto</h2>
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-100 text-2xl font-bold text-neutral-400">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen propia de 256 px, ya optimizada */}
          {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : businessName.slice(0, 1).toUpperCase()}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <label className={`cursor-pointer rounded-lg border border-neutral-300 px-3 py-2 font-medium ${busy ? "opacity-50" : ""}`}>
            {busy ? "Subiendo…" : src ? "Cambiar" : "Subir imagen"}
            <input ref={input} type="file" accept="image/*" className="hidden" disabled={busy} onChange={onPick} />
          </label>
          {src && (
            <button type="button" disabled={busy} onClick={() => startRemove(() => removeLogo())} className="px-2 text-neutral-500 underline">
              Quitar
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-neutral-500">Aparece en tu página de turnos y cuando compartís el link por WhatsApp. Ideal: el logo o la foto de perfil de tu Instagram.</p>
      {(error || state?.error) && <Alert>{error ?? state?.error}</Alert>}
    </Card>
  );
}
