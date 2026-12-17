import { getI18n } from "@/lib/i18n/server";
import { fmtDateTime } from "@/lib/time";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { setPhotoConsent } from "@/app/m/actions";

/** "The client agreed to photos" switch, with when it was given. */
export async function PhotoConsent({ clientId, consentAt, tz }: { clientId: string; consentAt: string | null; tz: string }) {
  const { t, locale } = await getI18n();
  return (
    <ActionForm action={setPhotoConsent} className="gap-2">
      <input type="hidden" name="client_id" value={clientId} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" defaultChecked={!!consentAt} className="mt-0.5 size-5 accent-[var(--primary)]" />
        <span>
          {t.photos.consent}
          {consentAt ? <span className="block text-xs text-muted-foreground">{fmtDateTime(consentAt, tz, locale)}</span> : null}
        </span>
      </label>
      <p className="text-xs text-muted-foreground">{t.photos.consentHint}</p>
      <SubmitButton variant="outline" size="sm">{t.common.save}</SubmitButton>
    </ActionForm>
  );
}
