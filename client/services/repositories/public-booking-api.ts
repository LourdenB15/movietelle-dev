import type {
  BookingAttempt,
  BookingHold,
  Guest,
  Payment,
  PaymentTransaction,
  Property,
  Reservation,
  Room,
} from "@/types/domain";
import { readApiErrorMessage } from "@/lib/api-error";
import type { SimulatedPaymentOutcome } from "@/services/booking/checkout-types";
import type {
  BeginBookingInput,
  BookingConfirmPayload,
} from "@/services/booking/checkout-types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export async function httpGetPublicBookingConfirmation(token: string) {
  const response = await fetch(
    `${API_BASE}/api/public/booking/confirmation/${encodeURIComponent(token)}`,
  );
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    reservation?: Reservation;
    guest?: Guest;
    property?: Property;
    room?: Room;
    payment?: Payment | null;
    cancellationPolicy?: string;
  } | null;
  if (!response.ok) {
    return {
      ok: false as const,
      message: body?.error?.message ?? "Confirmation not found.",
    };
  }
  if (!body?.reservation || !body.guest || !body.property || !body.room) {
    return { ok: false as const, message: "Invalid confirmation response." };
  }
  return {
    ok: true as const,
    reservation: body.reservation,
    guest: body.guest,
    property: body.property,
    room: body.room,
    payment: body.payment ?? undefined,
    cancellationPolicy: body.cancellationPolicy,
  };
}

export async function httpBeginBooking(input: BeginBookingInput) {
  const response = await fetch(`${API_BASE}/api/public/booking/begin`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    attempt?: BookingAttempt;
    hold?: BookingHold;
  } | null;
  if (!response.ok) {
    return {
      ok: false as const,
      message: body?.error?.message ?? "Unable to start checkout.",
    };
  }
  if (!body?.attempt || !body.hold) {
    return { ok: false as const, message: "Invalid checkout response." };
  }
  return { ok: true as const, attempt: body.attempt, hold: body.hold };
}

export async function httpProcessBookingPayment(
  attemptId: string,
  outcome: SimulatedPaymentOutcome,
) {
  const response = await fetch(
    `${API_BASE}/api/public/booking/attempts/${encodeURIComponent(attemptId)}/payment`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ outcome }),
    },
  );
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    reservation?: Reservation;
    confirmationToken?: string;
    confirm?: BookingConfirmPayload;
    attempt?: BookingAttempt;
    hold?: BookingHold;
    transaction?: unknown;
  } | null;
  if (!response.ok) {
    return {
      ok: false as const,
      message: body?.error?.message ?? "Payment could not be processed.",
      attempt: body?.attempt,
      hold: body?.hold,
      transaction: body?.transaction as PaymentTransaction | undefined,
    };
  }
  if (!body?.reservation || !body.confirmationToken) {
    return { ok: false as const, message: "Invalid payment response." };
  }
  return {
    ok: true as const,
    reservation: body.reservation,
    confirmationToken: body.confirmationToken,
    confirm: body.confirm,
    attempt: body.attempt,
    hold: body.hold,
  };
}

export async function httpReleaseBookingHold(holdId: string) {
  const response = await fetch(
    `${API_BASE}/api/public/booking/holds/${encodeURIComponent(holdId)}/release`,
    { method: "POST" },
  );
  if (!response.ok) {
    return {
      ok: false as const,
      message: await readApiErrorMessage(
        response,
        "Unable to release the booking hold.",
      ),
    };
  }
  return { ok: true as const };
}
