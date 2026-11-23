import { addDoc, collection } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { BusinessUnitKey, LEGAL_UNITS } from "@/lib/legal-content";

export interface ArrepentimientoPayload {
  unit: BusinessUnitKey;
  bookingCode: string;
  dniOrCuit?: string;
  email?: string;
  reason?: string;
}

export interface ArrepentimientoResult {
  trackingCode: string;
  savedToFirestore: boolean;
}

export async function submitArrepentimientoRequest(
  payload: ArrepentimientoPayload
): Promise<ArrepentimientoResult> {
  const year = new Date().getFullYear();
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  const trackingCode = `ARR-${year}-${randomDigits}`;
  const unitInfo = LEGAL_UNITS[payload.unit];

  try {
    await addDoc(collection(db, "leads"), {
      type: "arrepentimiento_ley_24240",
      category: "Botón de Arrepentimiento (Res. 424/2020)",
      source: `BOTON_ARREPENTIMIENTO_${payload.unit.toUpperCase()}`,
      businessUnit: unitInfo.name,
      trackingCode,
      bookingCode: payload.bookingCode.trim(),
      dniOrCuit: (payload.dniOrCuit || "").trim(),
      email: (payload.email || "").trim().toLowerCase(),
      reason: (payload.reason || "").trim(),
      status: "Pendiente_24hs",
      createdAt: new Date().toISOString(),
      timestamp: Date.now(),
    });
    return { trackingCode, savedToFirestore: true };
  } catch (err) {
    console.warn("[Arrepentimiento] No se pudo registrar en Firestore:", err);
    return { trackingCode, savedToFirestore: false };
  }
}
