import type { Metadata } from "next";
import { TelonShell, type TelonConfig } from "@/components/telon/TelonShell";

export const metadata: Metadata = {
  title: "TravelApp — ¡El viaje comienza el 04 de Enero!",
  description:
    "Estamos preparando el ecosistema completo para recorrer nuestro país y el mundo. Lanzamiento oficial: 04/01/2027.",
  icons: {
    icon: "/assets/favicom.png",
    apple: "/assets/favicom.png",
  },
};

const TRAVELAPP_CONFIG: TelonConfig = {
  variant: "travelapp",
  unitKey: "travelapp",
  businessUnitForChat: "OTA",
  headline: "¡EL VIAJE COMIENZA EL 04 DE ENERO!",
  accentSubheadline:
    "Estamos preparando el ecosistema completo para recorrer nuestro país y el mundo",
  descriptionLine1:
    "Muy pronto vas a poder planificar, reservar y disfrutar de todas nuestras unidades en un solo lugar.",
  descriptionLine2:
    "Mientras tanto, ¡ya podés viajar con TravelCab en Tucumán y consultarle todo a Travis!",
  showLaunchDateUnderTitle: false,
  showCountdownCaption: true,
  leadFormHeading:
    "Dejanos tus datos y enterate antes de las novedades de TravelApp",
  whatsappText:
    "¡Hola Travis! Vengo desde travelapp.ar y quiero consultar sobre el lanzamiento del 04 de enero.",
  travisImage: "/assets/content-studio/travis_phone.png",
  travisClassName: "md:h-[370px] lg:h-[470px] xl:h-[550px] 2xl:h-[620px] translate-x-2",
  theme: {
    accentHex: "#FF8C1A",
    countdownBorder: "rgba(255, 146, 56, 0.72)",
    countdownGlow:
      "0 0 36px rgba(255, 126, 20, 0.28), inset 0 1px 0 rgba(255,255,255,0.22)",
    dateColor: "#FF9924",
    submitGradient: "bg-gradient-to-r from-[#FF8C1A] to-[#FF5A00]",
    activeTabClass: "text-[#FF9924]",
  },
};

export default function TravelAppTelonPage() {
  return <TelonShell config={TRAVELAPP_CONFIG} />;
}
