import { requireMaster } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/page-header";
import { ServiceForm } from "../service-form";

export default async function NewServicePage() {
  const { master } = await requireMaster();
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.services.new} backHref="/m/settings/services" />
      <ServiceForm currency={master.currency} />
    </>
  );
}
