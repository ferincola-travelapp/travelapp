import type { Metadata } from "next";
import { LegalDocumentPage } from "@/components/legal/LegalDocumentPage";
import {
  BUSINESS_UNIT_ORDER,
  COMPANY_LEGAL_INFO,
  LEGAL_UNITS,
  resolveBusinessUnit,
} from "@/lib/legal-content";

export function generateStaticParams() {
  return BUSINESS_UNIT_ORDER.map((key) => ({ unidad: LEGAL_UNITS[key].slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ unidad: string }>;
}): Promise<Metadata> {
  const { unidad } = await params;
  const unitKey = resolveBusinessUnit(unidad);
  const unit = LEGAL_UNITS[unitKey];

  return {
    title: `Política de Privacidad — ${unit.name} | ${COMPANY_LEGAL_INFO.razonSocial}`,
    description: unit.privacySummary,
  };
}

export default async function PrivacidadUnidadPage({
  params,
}: {
  params: Promise<{ unidad: string }>;
}) {
  const { unidad } = await params;
  const unitKey = resolveBusinessUnit(unidad);

  return <LegalDocumentPage docType="privacidad" unitKey={unitKey} />;
}
