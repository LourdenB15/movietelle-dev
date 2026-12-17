import { nightsBetween } from "../lib/dates.js";

interface BookingHold {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  status: string;
  expiresAt: string;
}

interface Reservation {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  operationalStatus: string;
}

interface Room {
  id: string;
  roomTypeId: string;
  status: string;
}

interface RoomBlock {
  roomId: string;
  from: string;
  to: string;
}

export interface SnapshotForAvailability {
  rooms: Room[];
  reservations: Reservation[];
  bookingHolds: BookingHold[];
  roomBlocks: RoomBlock[];
}

export function stayOverlaps(
  firstCheckIn: string,
  firstCheckOut: string,
  secondCheckIn: string,
  secondCheckOut: string,
): boolean {
  return firstCheckIn < secondCheckOut && secondCheckIn < firstCheckOut;
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  // Parsing can roll impossible dates such as February 30 into March.
  const date = new Date(value);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function validateStayDates(
  checkIn: string,
  checkOut: string,
  today?: string,
): { valid: boolean; message?: string } {
  if (!checkIn || !checkOut) {
    return {
      valid: false,
      message: "Choose both check-in and check-out dates.",
    };
  }
  if (!isCalendarDate(checkIn) || !isCalendarDate(checkOut)) {
    return {
      valid: false,
      message: "Please enter valid check-in and check-out dates.",
    };
  }
  if (checkOut <= checkIn) {
    return { valid: false, message: "Check-out must be after check-in." };
  }
  if (today && checkIn < today) {
    return { valid: false, message: "Check-in cannot be in the past." };
  }
  if (nightsBetween(checkIn, checkOut) > 30) {
    return {
      valid: false,
      message: "Stays longer than 30 nights need a direct enquiry.",
    };
  }
  return { valid: true };
}

export function isHoldActive(hold: BookingHold, now: string): boolean {
  return hold.status === "active" && hold.expiresAt > now;
}

function isReservationBlocking(reservation: Reservation): boolean {
  return !["cancelled", "expired"].includes(reservation.operationalStatus);
}

export function isPhysicalRoomAvailable(
  data: SnapshotForAvailability,
  roomId: string,
  checkIn: string,
  checkOut: string,
  now: string,
  ignoreHoldId?: string,
  ignoreReservationId?: string,
): boolean {
  const room = data.rooms.find((item) => item.id === roomId);
  if (!room || room.status === "blocked" || room.status === "maintenance") {
    return false;
  }
  const blockedByDates = (data.roomBlocks ?? []).some(
    (block) =>
      block.roomId === roomId &&
      stayOverlaps(checkIn, checkOut, block.from, block.to),
  );
  if (blockedByDates) {
    return false;
  }
  const reserved = data.reservations.some(
    (reservation) =>
      reservation.id !== ignoreReservationId &&
      reservation.roomId === roomId &&
      isReservationBlocking(reservation) &&
      stayOverlaps(
        checkIn,
        checkOut,
        reservation.checkIn,
        reservation.checkOut,
      ),
  );
  if (reserved) {
    return false;
  }
  return !data.bookingHolds.some(
    (hold) =>
      hold.id !== ignoreHoldId &&
      hold.roomId === roomId &&
      isHoldActive(hold, now) &&
      stayOverlaps(checkIn, checkOut, hold.checkIn, hold.checkOut),
  );
}

export function findAvailableRoomForType(
  data: SnapshotForAvailability,
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  now: string,
  ignoreHoldId?: string,
): Room | undefined {
  return data.rooms.find(
    (room) =>
      room.roomTypeId === roomTypeId &&
      isPhysicalRoomAvailable(
        data,
        room.id,
        checkIn,
        checkOut,
        now,
        ignoreHoldId,
      ),
  );
}
