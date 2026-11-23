import type { Metadata } from "next";
import { headers } from "next/headers";
import { LegalDocumentPage } from "@/components/legal/LegalDocumentPage";
import {
  COMPANY_LEGAL_INFO,
  LEGAL_UNITS,
  resolveBusinessUnitFromHost,
} from "@/lib/legal-content";

export async function generateMetadata(): Promise<Metadata> {
  const headersList = await headers();
  const host = headersList.get("x-forwarded-host") || headersList.get("host") || "";
  const unitKey = resolveBusinessUnitFromHost(host);
  const unit = LEGAL_UNITS[unitKey];

  return {
    title: `Términos y Condiciones — ${unit.name} | ${COMPANY_LEGAL_INFO.razonSocial}`,
    description: unit.termsSummary,
  };
}

export default async function TerminosIndexPage() {
  const headersList = await headers();
  const host = headersList.get("x-forwarded-host") || headersList.get("host") || "";
  const unitKey = resolveBusinessUnitFromHost(host);

  return <LegalDocumentPage docType="terminos" unitKey={unitKey} />;
}
