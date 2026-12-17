import { pool } from "../db.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import {
  findAvailableRoomForType,
  isPhysicalRoomAvailable,
  validateStayDates,
} from "./availability.js";
import { processSimulatedPayment } from "./payment.js";
import { calculateStayPricing, toPricingSnapshot } from "./pricing.js";
import {
  bookingId,
  bookingReference,
  confirmationToken,
  guestPortalToken,
} from "./records.js";
import type { BeginBookingInput, SimulatedPaymentOutcome } from "./types.js";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

async function saveHold(hold: JsonRecord) {
  await pool.query(
    `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [hold.id, JSON.stringify(hold)],
  );
}

async function saveAttempt(attempt: JsonRecord) {
  await pool.query(
    `INSERT INTO booking_attempts (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [attempt.id, JSON.stringify(attempt)],
  );
}

async function saveTransaction(transaction: JsonRecord) {
  await pool.query(
    `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [transaction.id, JSON.stringify(transaction)],
  );
}

async function saveActivity(activity: JsonRecord) {
  await pool.query(
    `INSERT INTO activities (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [activity.id, JSON.stringify(activity)],
  );
}

async function saveGuest(guest: JsonRecord) {
  const id = String(guest.id);
  await pool.query(
    `INSERT INTO guests (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = guests.payload || EXCLUDED.payload`,
    [id, JSON.stringify(guest)],
  );
}

async function saveReservation(reservation: JsonRecord) {
  await pool.query(
    `INSERT INTO reservations (
       id, token, guest_id, property_id, room_id, check_in, check_out,
       booking_status, operational_status, payload
     ) VALUES ($1, $2, $3, $4, $5, $6::date, $7::date, $8, $9, $10::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       token = EXCLUDED.token,
       booking_status = EXCLUDED.booking_status,
       operational_status = EXCLUDED.operational_status,
       payload = EXCLUDED.payload`,
    [
      reservation.id,
      reservation.token,
      reservation.guestId,
      reservation.propertyId,
      reservation.roomId,
      reservation.checkIn,
      reservation.checkOut,
      reservation.bookingStatus,
      reservation.operationalStatus,
      JSON.stringify(reservation),
    ],
  );
}

async function savePayment(payment: JsonRecord) {
  await pool.query(
    `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       reservation_id = EXCLUDED.reservation_id,
       payload = EXCLUDED.payload`,
    [payment.id, payment.reservationId, JSON.stringify(payment)],
  );
}

export async function beginPublicBooking(input: BeginBookingInput) {
  const data = await buildAppSnapshot();
  const settings = asRecord(data.settings);
  const startedAt = new Date().toISOString();
  const currentDate = startedAt.slice(0, 10);
  const dates = validateStayDates(input.checkIn, input.checkOut, currentDate);
  if (!dates.valid) {
    return {
      ok: false as const,
      message: dates.message ?? "Invalid stay dates.",
    };
  }

  const roomTypes = asArray<JsonRecord>(data.roomTypes);
  const roomType = roomTypes.find((item) => item.id === input.roomTypeId);
  if (!roomType) {
    return {
      ok: false as const,
      message: "This room type is no longer available.",
    };
  }
  const capacity = Number(roomType.capacity ?? 0);
  if (capacity < input.adults + input.children) {
    return {
      ok: false as const,
      message: `This room type sleeps up to ${capacity} guests.`,
    };
  }

  const nightlyRate = Number(roomType.baseRate ?? 0);
  const pricing = calculateStayPricing({
    nightlyRate,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    settings: {
      taxRatePercent: Number(settings.taxRatePercent ?? 0),
      depositPolicy:
        settings.depositPolicy === "fixed" ? "fixed" : "percentage",
      depositValue: Number(settings.depositValue ?? 0),
    },
    paymentOption: input.paymentOption,
  });

  const availabilityData = {
    rooms: asArray<JsonRecord>(data.rooms).map((room) => ({
      id: String(room.id),
      roomTypeId: String(room.roomTypeId),
      status: String(room.status),
    })),
    reservations: asArray<JsonRecord>(data.reservations).map((reservation) => ({
      id: String(reservation.id),
      roomId: String(reservation.roomId),
      checkIn: String(reservation.checkIn),
      checkOut: String(reservation.checkOut),
      operationalStatus: String(reservation.operationalStatus ?? "not_started"),
    })),
    bookingHolds: asArray<JsonRecord>(data.bookingHolds).map((hold) => ({
      id: String(hold.id),
      roomId: String(hold.roomId),
      checkIn: String(hold.checkIn),
      checkOut: String(hold.checkOut),
      status: String(hold.status),
      expiresAt: String(hold.expiresAt),
    })),
    roomBlocks: asArray<JsonRecord>(data.roomBlocks ?? []).map((block) => ({
      roomId: String(block.roomId),
      from: String(block.from),
      to: String(block.to),
    })),
  };

  const room = findAvailableRoomForType(
    availabilityData,
    input.roomTypeId,
    input.checkIn,
    input.checkOut,
    startedAt,
  );
  if (!room) {
    return {
      ok: false as const,
      message:
        "No physical room is available for these dates. Another guest may have just booked it.",
    };
  }

  const holdMinutes = Math.max(1, Number(settings.holdMinutes ?? 15));
  const hold = {
    id: bookingId("hold"),
    roomTypeId: roomType.id,
    propertyId: roomType.propertyId,
    roomId: room.id,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    createdAt: startedAt,
    expiresAt: new Date(Date.now() + holdMinutes * 60_000).toISOString(),
    status: "active",
  };
  const attempt = {
    id: bookingId("attempt"),
    holdId: hold.id,
    roomTypeId: roomType.id,
    propertyId: roomType.propertyId,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    children: input.children,
    guest: input.guest,
    additionalGuests: input.additionalGuests,
    specialRequests: input.specialRequests,
    paymentOption: input.paymentOption,
    method: input.method,
    pricing: toPricingSnapshot(pricing, startedAt),
    status: "PENDING_PAYMENT",
    paymentState: "PENDING",
    reservationId: null,
    confirmationToken: null,
    createdAt: startedAt,
    updatedAt: startedAt,
  };

  await saveHold(hold);
  await saveAttempt(attempt);
  return { ok: true as const, attempt, hold };
}

export async function releasePublicHold(holdId: string) {
  const data = await buildAppSnapshot();
  const hold = asArray<JsonRecord>(data.bookingHolds).find(
    (item) => item.id === holdId,
  );
  if (!hold || hold.status !== "active") {
    return { ok: false as const, message: "Hold not found." };
  }
  const next = { ...hold, status: "released" };
  await saveHold(next);
  return { ok: true as const, hold: next };
}

export interface BookingConfirmPayload {
  guest: JsonRecord;
  reservation: JsonRecord;
  payment: JsonRecord;
  transaction: JsonRecord;
  attemptId: string;
  holdId: string;
  now: string;
}

export async function processPublicBookingPayment(
  attemptId: string,
  outcome: SimulatedPaymentOutcome,
) {
  const data = await buildAppSnapshot();
  const attempts = asArray<JsonRecord>(data.bookingAttempts);
  const attempt = attempts.find((item) => item.id === attemptId);
  if (!attempt) {
    return {
      ok: false as const,
      message: "This payment session was not found.",
    };
  }
  if (attempt.paymentState === "SUCCEEDED" && attempt.reservationId) {
    const existing = asArray<JsonRecord>(data.reservations).find(
      (item) => item.id === attempt.reservationId,
    );
    if (existing?.confirmationToken) {
      return {
        ok: true as const,
        reservation: existing,
        confirmationToken: String(existing.confirmationToken),
      };
    }
  }
  if (attempt.paymentState === "PROCESSING") {
    return {
      ok: false as const,
      message: "This payment is already being processed. Please wait.",
    };
  }
  if (attempt.status !== "PENDING_PAYMENT") {
    return {
      ok: false as const,
      message: "This payment session has already been completed.",
    };
  }

  const processingAt = new Date().toISOString();
  const holds = asArray<JsonRecord>(data.bookingHolds);
  const hold = holds.find((item) => item.id === attempt.holdId);
  const holdActive =
    hold && hold.status === "active" && String(hold.expiresAt) > processingAt;

  if (!hold || !holdActive) {
    if (hold && hold.status === "active") {
      await saveHold({ ...hold, status: "expired" });
    }
    const patch = {
      ...attempt,
      status: "EXPIRED",
      updatedAt: processingAt,
    };
    await saveAttempt(patch);
    return {
      ok: false as const,
      message:
        "Your room hold has expired. Choose your room again to restart the booking.",
    };
  }

  const processingAttempt = {
    ...attempt,
    paymentState: "PROCESSING",
    updatedAt: processingAt,
  };
  await saveAttempt(processingAttempt);

  const pricing = asRecord(attempt.pricing);
  const dueNow = Number(pricing.dueNow ?? 0);
  const result = await processSimulatedPayment({
    attemptId,
    amount: dueNow,
    currency: "PHP",
    method: attempt.method as BeginBookingInput["method"],
    description: `Movietelle stay · ${attempt.checkIn} to ${attempt.checkOut}`,
    outcome,
  });

  if (result.state !== "SUCCEEDED") {
    const transaction = {
      id: bookingId("txn"),
      attemptId: attempt.id,
      reservationId: null,
      kind: "charge",
      state: result.state,
      amount: dueNow,
      method: attempt.method,
      reference: result.reference,
      createdAt: result.processedAt,
      note: "Simulated payment did not complete.",
    };
    await saveTransaction(transaction);
    const failedAttempt = {
      ...attempt,
      status: result.state === "CANCELLED" ? "CANCELLED" : "PAYMENT_FAILED",
      paymentState: result.state,
      updatedAt: result.processedAt,
    };
    await saveAttempt(failedAttempt);
    await saveHold({ ...hold, status: "released" });
    return {
      ok: false as const,
      message:
        result.state === "CANCELLED"
          ? "Payment was cancelled. Your card was not charged and the room hold has been released."
          : "Payment failed. No booking was created and the room hold has been released. You can try again.",
      transaction,
      attempt: failedAttempt,
      hold: { ...hold, status: "released" },
    };
  }

  const confirmedAt = new Date().toISOString();
  const availabilityData = {
    rooms: asArray<JsonRecord>(data.rooms).map((room) => ({
      id: String(room.id),
      roomTypeId: String(room.roomTypeId),
      status: String(room.status),
    })),
    reservations: asArray<JsonRecord>(data.reservations).map((reservation) => ({
      id: String(reservation.id),
      roomId: String(reservation.roomId),
      checkIn: String(reservation.checkIn),
      checkOut: String(reservation.checkOut),
      operationalStatus: String(reservation.operationalStatus ?? "not_started"),
    })),
    bookingHolds: holds.map((item) => ({
      id: String(item.id),
      roomId: String(item.roomId),
      checkIn: String(item.checkIn),
      checkOut: String(item.checkOut),
      status: String(item.status),
      expiresAt: String(item.expiresAt),
    })),
    roomBlocks: asArray<JsonRecord>(data.roomBlocks ?? []).map((block) => ({
      roomId: String(block.roomId),
      from: String(block.from),
      to: String(block.to),
    })),
  };

  const roomStillAvailable =
    String(hold.expiresAt) > confirmedAt &&
    isPhysicalRoomAvailable(
      availabilityData,
      String(hold.roomId),
      String(attempt.checkIn),
      String(attempt.checkOut),
      confirmedAt,
      String(hold.id),
    );

  if (!roomStillAvailable) {
    const expiredAttempt = {
      ...attempt,
      status: "EXPIRED",
      paymentState: "FAILED",
      updatedAt: confirmedAt,
    };
    await saveAttempt(expiredAttempt);
    await saveHold({ ...hold, status: "expired" });
    return {
      ok: false as const,
      message:
        "The room became unavailable before confirmation. No booking was created.",
    };
  }

  const guestInput = asRecord(attempt.guest);
  const normalizedEmail = String(guestInput.email ?? "")
    .trim()
    .toLowerCase();
  const guests = asArray<JsonRecord>(data.guests);
  const existingGuest = guests.find(
    (guest) =>
      String(guest.email ?? "")
        .trim()
        .toLowerCase() === normalizedEmail,
  );
  const guest = existingGuest
    ? {
        ...existingGuest,
        fullName: guestInput.fullName,
        phone: guestInput.phone,
        address: guestInput.address,
        city: guestInput.city,
        country: guestInput.country,
      }
    : {
        id: bookingId("guest"),
        fullName: guestInput.fullName,
        email: guestInput.email,
        phone: guestInput.phone,
        address: guestInput.address,
        city: guestInput.city,
        country: guestInput.country,
        idType: null,
        idNumber: null,
        idSubmittedAt: null,
        createdAt: confirmedAt,
        tags: ["Direct booking"],
      };

  const reservations = asArray<JsonRecord>(data.reservations);
  const code = bookingReference(reservations);
  const portalToken = guestPortalToken(reservations);
  const confirmation = confirmationToken(reservations);
  const paymentOption =
    attempt.paymentOption === "deposit" ? "deposit" : "full";
  const paymentStatus = paymentOption === "deposit" ? "partial" : "paid";
  const totalAmount = Number(pricing.total ?? 0);
  const remainingBalance = Number(pricing.remainingBalance ?? 0);

  const payment = {
    id: bookingId("pay"),
    reservationId: "",
    amount: dueNow,
    method: attempt.method,
    status: paymentStatus,
    paidAt: result.processedAt,
    reference: result.reference,
    refundedAmount: 0,
  };
  const reservation = {
    id: bookingId("res"),
    code,
    token: portalToken,
    guestId: guest.id,
    propertyId: attempt.propertyId,
    roomId: hold.roomId,
    checkIn: attempt.checkIn,
    checkOut: attempt.checkOut,
    adults: attempt.adults,
    children: attempt.children,
    bookingStatus: "confirmed",
    lifecycleStatus: "CONFIRMED",
    paymentStatus,
    totalAmount,
    balance: remainingBalance,
    confirmationToken: confirmation,
    pricingSnapshot: pricing,
    paymentSnapshot: {
      method: attempt.method,
      option: paymentOption,
      amountPaid: dueNow,
      remainingBalance,
      status: paymentStatus,
      reference: result.reference,
      paidAt: result.processedAt,
    },
    specialRequests: attempt.specialRequests,
    additionalGuests: attempt.additionalGuests,
    registrationStatus: "not_started",
    operationalStatus: "not_started",
    arrivalConfirmedAt: null,
    checkedInAt: null,
    checkedOutAt: null,
    accessReleasedAt: null,
    notes: attempt.specialRequests,
    createdAt: confirmedAt,
  };
  payment.reservationId = reservation.id;

  const transaction = {
    id: bookingId("txn"),
    attemptId: attempt.id,
    reservationId: reservation.id,
    kind: "charge",
    state: "SUCCEEDED",
    amount: dueNow,
    method: attempt.method,
    reference: result.reference,
    createdAt: result.processedAt,
    note:
      paymentOption === "deposit"
        ? "Deposit collected. Remaining balance due later."
        : "Full payment collected.",
  };

  const confirmedAttempt = {
    ...attempt,
    status: "CONFIRMED",
    paymentState: "SUCCEEDED",
    reservationId: reservation.id,
    confirmationToken: confirmation,
    updatedAt: confirmedAt,
  };
  const convertedHold = { ...hold, status: "converted" };

  const activityItem = {
    id: bookingId("act"),
    type: "payment",
    title: "Direct booking confirmed",
    description: `${guest.fullName} booked ${code} · ${attempt.checkIn} to ${attempt.checkOut}.`,
    at: confirmedAt,
    reservationId: reservation.id,
  };

  await pool.query("BEGIN");
  try {
    await saveGuest(guest);
    await saveReservation(reservation);
    await savePayment(payment);
    await saveTransaction(transaction);
    await saveAttempt(confirmedAttempt);
    await saveHold(convertedHold);
    await saveActivity(activityItem);
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }

  const payload: BookingConfirmPayload = {
    guest,
    reservation,
    payment,
    transaction,
    attemptId: String(attempt.id),
    holdId: String(hold.id),
    now: confirmedAt,
  };

  return {
    ok: true as const,
    reservation,
    confirmationToken: confirmation,
    confirm: payload,
    attempt: confirmedAttempt,
    hold: convertedHold,
  };
}

export async function getPublicBookingConfirmation(token: string) {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false as const, message: "Invalid confirmation link." };
  }
  const data = await buildAppSnapshot();
  const reservations = asArray<JsonRecord>(data.reservations);
  const reservation = reservations.find(
    (item) => String(item.confirmationToken ?? "") === trimmed,
  );
  if (!reservation) {
    return { ok: false as const, message: "Confirmation not found." };
  }
  const guest = asArray<JsonRecord>(data.guests).find(
    (item) => item.id === reservation.guestId,
  );
  const property = asArray<JsonRecord>(data.properties).find(
    (item) => item.id === reservation.propertyId,
  );
  const room = asArray<JsonRecord>(data.rooms).find(
    (item) => item.id === reservation.roomId,
  );
  const payment = asArray<JsonRecord>(data.payments).find(
    (item) => item.reservationId === reservation.id,
  );
  if (!guest || !property || !room) {
    return {
      ok: false as const,
      message: "Confirmation details are incomplete.",
    };
  }
  return {
    ok: true as const,
    reservation,
    guest,
    property,
    room,
    payment: payment ?? null,
    cancellationPolicy: String(
      asRecord(data.settings).cancellationPolicy ?? "",
    ),
  };
}
