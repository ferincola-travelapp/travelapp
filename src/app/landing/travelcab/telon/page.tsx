import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "TravelCab — Lanzamiento Oficial 21 de Diciembre",
  description:
    "Nacimos en Tucumán. La nueva plataforma de movilidad de nuestra provincia. Viajá seguro con choferes locales, habilitados y tarifas justas.",
  icons: {
    icon: "/assets/favicom.png",
    apple: "/assets/favicom.png",
  },
  openGraph: {
    title: "TravelCab — Lanzamiento Oficial 21 de Diciembre",
    description:
      "Nacimos en Tucumán. La nueva plataforma de movilidad de nuestra provincia. Viajá seguro con choferes locales, habilitados y tarifas justas.",
    images: ["/assets/travelcab-telon.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "TravelCab — Lanzamiento Oficial 21 de Diciembre",
    description:
      "Nacimos en Tucumán. La nueva plataforma de movilidad de nuestra provincia. Viajá seguro con choferes locales, habilitados y tarifas justas.",
    images: ["/assets/travelcab-telon.jpg"],
  },
};

export default function TravelCabTelonPage() {
  return (
    <main className="fixed inset-0 z-[99999] h-dvh w-screen overflow-hidden flex items-center justify-center bg-[#072655] select-none">
      <style>{`.mcwidget-embed{display:none!important;}`}</style>
      <img
        src="/assets/travelcab-telon.jpg"
        alt="TravelCab — 21 de Diciembre, Lanzamiento Oficial. Nacimos en Tucumán. La nueva plataforma de movilidad de nuestra provincia."
        className="h-full w-full max-h-full max-w-full object-contain"
        decoding="async"
        fetchPriority="high"
      />
    </main>
  );
}
