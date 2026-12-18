"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { compressPhoto } from "@/lib/compress-image";
import { PHOTO_KINDS, type PhotoKind } from "@/lib/photos";
import { uploadPhoto } from "@/app/m/actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Pick "before / after / healed", then one or more photos: each is shrunk on the phone and uploaded. */
export function PhotoUploader({ recordId }: { recordId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<PhotoKind>("before");
  const [progress, setProgress] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function upload(files: File[]) {
    let done = 0;
    for (const [i, file] of files.entries()) {
      setProgress(t.photos.uploading(i + 1, files.length));
      if (!file.type.startsWith("image/")) {
        toast.error(t.photos.notImage);
        continue;
      }
      try {
        const { photo, thumb } = await compressPhoto(file);
        const form = new FormData();
        form.set("record_id", recordId);
        form.set("kind", kind);
        form.set("photo", photo.blob);
        form.set("thumb", thumb.blob);
        form.set("width", String(photo.width));
        form.set("height", String(photo.height));
        const res = await uploadPhoto(null, form);
        if (res?.error) toast.error(res.error);
        else done++;
      } catch {
        toast.error(t.photos.notImage);
      }
    }
    setProgress(null);
    if (done) toast.success(t.photos.uploaded(done));
    startTransition(() => router.refresh());
  }

  return (
    <div className="grid gap-2">
      <div role="radiogroup" aria-label={t.photos.title} className="inline-flex rounded-xl bg-muted p-0.5 text-sm font-medium">
        {PHOTO_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              "flex-1 rounded-[0.6rem] px-3 py-1.5 transition-colors",
              kind === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {t.photos.kinds[k]}
          </button>
        ))}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      <button
        type="button"
        disabled={!!progress}
        onClick={() => input.current?.click()}
        className={cn(buttonVariants({ variant: "outline" }), "w-full")}
      >
        <Camera /> {progress ?? `${t.photos.add} · ${t.photos.kinds[kind]}`}
      </button>
    </div>
  );
}
