import {
  isPhysicalRoomAvailable,
  validateStayDates,
  type SnapshotForAvailability,
} from "../booking/availability.js";
import { calculateStayPricing } from "../booking/pricing.js";
import { pool } from "../db.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function snapshotForAvailability(
  data: Awaited<ReturnType<typeof buildAppSnapshot>>,
) {
  return {
    rooms: asArray<Record<string, unknown>>(data.rooms).map((room) => ({
      id: String(room.id),
      roomTypeId: String(room.roomTypeId),
      status: String(room.status),
    })),
    reservations: asArray<Record<string, unknown>>(data.reservations).map(
      (reservation) => ({
        id: String(reservation.id),
        roomId: String(reservation.roomId),
        checkIn: String(reservation.checkIn),
        checkOut: String(reservation.checkOut),
        operationalStatus: String(
          reservation.operationalStatus ?? "not_started",
        ),
      }),
    ),
    bookingHolds: asArray<Record<string, unknown>>(data.bookingHolds).map(
      (hold) => ({
        id: String(hold.id),
        roomId: String(hold.roomId),
        checkIn: String(hold.checkIn),
        checkOut: String(hold.checkOut),
        status: String(hold.status),
        expiresAt: String(hold.expiresAt),
      }),
    ),
    roomBlocks: asArray<Record<string, unknown>>(data.roomBlocks ?? []).map(
      (block) => ({
        roomId: String(block.roomId),
        from: String(block.from),
        to: String(block.to),
      }),
    ),
  } satisfies SnapshotForAvailability;
}

const LOCKED_OPERATIONAL = new Set([
  "checked_in",
  "checked_out",
  "cancelled",
  "expired",
]);

export async function mergeReservationStayPatch(
  reservationId: string,
  patch: Record<string, unknown>,
): Promise<
  | { ok: true; reservation: Record<string, unknown> }
  | { ok: false; status: number; message: string }
> {
  const row = await pool.query<{
    payload: Record<string, unknown>;
    booking_status: string;
    operational_status: string;
    property_id: string;
    room_id: string;
    check_in: string;
    check_out: string;
  }>(
    `SELECT payload, booking_status, operational_status, property_id, room_id, check_in, check_out
     FROM reservations WHERE id = $1`,
    [reservationId],
  );
  if (!row.rows[0]) {
    return { ok: false, status: 404, message: "Reservation not found." };
  }

  const currentPayload: Record<string, unknown> = {
    ...row.rows[0].payload,
    id: reservationId,
    propertyId: row.rows[0].payload.propertyId ?? row.rows[0].property_id,
    roomId: row.rows[0].payload.roomId ?? row.rows[0].room_id,
    checkIn: row.rows[0].payload.checkIn ?? row.rows[0].check_in,
    checkOut: row.rows[0].payload.checkOut ?? row.rows[0].check_out,
    operationalStatus:
      row.rows[0].payload.operationalStatus ?? row.rows[0].operational_status,
  };

  const operational = String(currentPayload.operationalStatus);
  const hasStayChange =
    patch.checkIn !== undefined ||
    patch.checkOut !== undefined ||
    patch.roomId !== undefined;

  if (!hasStayChange) {
    return {
      ok: true,
      reservation: { ...asRecord(currentPayload), ...patch, id: reservationId },
    };
  }

  if (LOCKED_OPERATIONAL.has(operational)) {
    return {
      ok: false,
      status: 409,
      message:
        "Checked-in, completed, cancelled, or expired stays cannot be reassigned.",
    };
  }

  const checkIn = String(patch.checkIn ?? currentPayload.checkIn);
  const checkOut = String(patch.checkOut ?? currentPayload.checkOut);
  const roomId = String(patch.roomId ?? currentPayload.roomId);
  const propertyId = String(currentPayload.propertyId);

  const today = new Date().toISOString().slice(0, 10);
  const dates = validateStayDates(checkIn, checkOut, today);
  if (!dates.valid) {
    return {
      ok: false,
      status: 400,
      message: dates.message ?? "Invalid dates.",
    };
  }

  const roomRow = await pool.query<{
    property_id: string;
    payload: Record<string, unknown>;
  }>(`SELECT property_id, payload FROM rooms WHERE id = $1`, [roomId]);
  if (!roomRow.rows[0]) {
    return { ok: false, status: 400, message: "Room not found." };
  }
  if (roomRow.rows[0].property_id !== propertyId) {
    return {
      ok: false,
      status: 400,
      message: "Room must belong to the same property as the reservation.",
    };
  }

  const snapshot = await buildAppSnapshot();
  const availability = snapshotForAvailability(snapshot);
  const now = new Date().toISOString();
  if (
    !isPhysicalRoomAvailable(
      availability,
      roomId,
      checkIn,
      checkOut,
      now,
      undefined,
      reservationId,
    )
  ) {
    return {
      ok: false,
      status: 409,
      message:
        "That room is not available for the selected dates. Check holds, blocks, or overlapping stays.",
    };
  }

  const roomPayload = roomRow.rows[0].payload;
  const nightlyRate = Number(roomPayload.ratePerNight ?? 0);
  const settings = asRecord(snapshot.settings);
  const paymentOption =
    (asRecord(currentPayload).paymentOption as
      | "full"
      | "deposit"
      | undefined) ?? "full";
  const pricing = calculateStayPricing({
    nightlyRate,
    checkIn,
    checkOut,
    settings: {
      taxRatePercent: Number(settings.taxRatePercent ?? 12),
      depositPolicy:
        settings.depositPolicy === "fixed" ? "fixed" : "percentage",
      depositValue: Number(settings.depositValue ?? 30),
    },
    paymentOption,
  });

  const paymentStatus = String(currentPayload.paymentStatus ?? "pending");
  const paidAmount =
    paymentStatus === "paid"
      ? pricing.total
      : paymentStatus === "partial"
        ? Math.max(
            0,
            Number(currentPayload.totalAmount ?? 0) -
              Number(currentPayload.balance ?? 0),
          )
        : 0;
  const balance = Math.max(0, pricing.total - paidAmount);

  const pricingSnapshot = {
    nightlyRate: pricing.nightlyRate,
    nights: pricing.nights,
    subtotal: pricing.subtotal,
    taxRatePercent: pricing.taxRatePercent,
    taxAmount: pricing.taxAmount,
    total: pricing.total,
    paymentOption: pricing.paymentOption,
    depositPolicy: pricing.depositPolicy,
    depositValue: pricing.depositValue,
    dueNow: pricing.dueNow,
    remainingBalance: pricing.remainingBalance,
    capturedAt: now,
  };

  const reservation: Record<string, unknown> = {
    ...asRecord(currentPayload),
    ...patch,
    id: reservationId,
    checkIn,
    checkOut,
    roomId,
    totalAmount: pricing.total,
    balance,
    pricingSnapshot,
    notes:
      typeof patch.notes === "string"
        ? patch.notes
        : [
            typeof currentPayload.notes === "string"
              ? currentPayload.notes
              : "",
            `Stay reassigned on ${today} to ${roomPayload.name ?? roomId}.`,
          ]
            .filter(Boolean)
            .join(" "),
  };

  return { ok: true, reservation };
}

export async function persistReservationRow(
  reservation: Record<string, unknown>,
  bookingStatus: string,
  operationalStatus: string,
) {
  const id = String(reservation.id);
  await pool.query(
    `UPDATE reservations
     SET booking_status = $1,
         operational_status = $2,
         check_in = $3::date,
         check_out = $4::date,
         room_id = $5,
         property_id = $6,
         payload = $7::jsonb
     WHERE id = $8`,
    [
      bookingStatus,
      operationalStatus,
      String(reservation.checkIn),
      String(reservation.checkOut),
      String(reservation.roomId),
      String(reservation.propertyId),
      JSON.stringify(reservation),
      id,
    ],
  );
}
