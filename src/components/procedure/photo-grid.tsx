import { Trash2 } from "lucide-react";
import { getI18n } from "@/lib/i18n/server";
import { PHOTO_KINDS, type PhotoKind } from "@/lib/photos";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { deletePhoto } from "@/app/m/actions";

export type PhotoView = { id: string; kind: PhotoKind; thumbUrl?: string; fullUrl?: string };

/** Thumbnails grouped as before / after / healed. A tap opens the full photo. */
export async function PhotoGrid({ photos, editable = false }: { photos: PhotoView[]; editable?: boolean }) {
  const { t } = await getI18n();
  const groups = PHOTO_KINDS.map((k) => ({ kind: k, items: photos.filter((p) => p.kind === k) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <div className="grid gap-3">
      {groups.map((g) => (
        <div key={g.kind}>
          <div className="mb-1 text-xs font-medium text-muted-foreground">{t.photos.kinds[g.kind]}</div>
          <div className="grid grid-cols-3 gap-2">
            {g.items.map((p) => (
              <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-muted">
                {p.thumbUrl ? (
                  <a href={p.fullUrl ?? p.thumbUrl} target="_blank" rel="noopener noreferrer" aria-label={t.photos.open}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs from private storage */}
                    <img src={p.thumbUrl} alt={t.photos.kinds[p.kind]} loading="lazy" className="size-full object-cover" />
                  </a>
                ) : null}
                {editable ? (
                  <ActionForm action={deletePhoto} className="absolute top-1 right-1 gap-0">
                    <input type="hidden" name="id" value={p.id} />
                    <SubmitButton variant="ghost" size="sm" aria-label={t.photos.delete} className="size-7 rounded-full bg-black/50 p-0 text-white hover:bg-black/70">
                      <Trash2 className="size-3.5" />
                    </SubmitButton>
                  </ActionForm>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
