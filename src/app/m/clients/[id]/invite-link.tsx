"use client";

import { useActionState } from "react";
import { Copy, Link2, Share } from "lucide-react";
import { toast } from "sonner";
import { SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";
import { createInvite } from "../../actions";

/** Creates an invite link and offers the iPhone share sheet (Messages, WhatsApp, Telegram...). */
export function InviteLink({ clientId, masterName, hasLink }: { clientId: string; masterName: string; hasLink: boolean }) {
  const { t } = useI18n();
  const [state, action] = useActionState(createInvite, null);
  const url = state?.data?.url;

  async function copy() {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    toast.success(t.common.copied);
  }
  async function share() {
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: t.app.name, text: t.clients.inviteMessage(masterName, url) });
      } catch {
        /* the share sheet was closed */
      }
    } else {
      await copy();
    }
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t.clients.inviteHint}</p>
      {url ? (
        <>
          <div className="break-all rounded-xl bg-muted p-3 font-mono text-xs">{url}</div>
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={share}><Share /> {t.common.share}</Button>
            <Button variant="outline" onClick={copy}><Copy /> {t.common.copy}</Button>
          </div>
        </>
      ) : (
        <form action={action}>
          <input type="hidden" name="id" value={clientId} />
          <SubmitButton className="w-full" variant={hasLink ? "outline" : "default"}>
            <Link2 /> {hasLink ? t.clients.newInvite : t.clients.createInvite}
          </SubmitButton>
        </form>
      )}
      {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
    </div>
  );
}
