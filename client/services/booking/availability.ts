import { nightsBetween } from "@/lib/dates";
import type {
  AppData,
  BookingHold,
  Property,
  Reservation,
  Room,
  RoomType,
} from "@/types/domain";

export interface AvailabilityQuery {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  propertySlug?: string;
  now?: string;
}

export interface AvailableRoomType {
  roomType: RoomType;
  property: Property;
  availableRooms: Room[];
  availableCount: number;
  nightlyRate: number;
  nights: number;
  total: number;
}

export interface StayValidation {
  valid: boolean;
  message?: string;
}

/** ISO date strings compare lexicographically, which is enough here. */
export function stayOverlaps(
  firstCheckIn: string,
  firstCheckOut: string,
  secondCheckIn: string,
  secondCheckOut: string,
): boolean {
  return firstCheckIn < secondCheckOut && secondCheckIn < firstCheckOut;
}

function isCalendarDate(value: string): boolean {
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
): StayValidation {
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

export function isReservationBlocking(reservation: Reservation): boolean {
  return !["cancelled", "expired"].includes(reservation.operationalStatus);
}

/**
 * A physical room is blocked when it is out of service, already reserved for
 * overlapping dates, or held by another active booking session.
 */
export function isPhysicalRoomAvailable(
  data: AppData,
  roomId: string,
  checkIn: string,
  checkOut: string,
  now: string,
  ignoreHoldId?: string,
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

export function availableRoomsForType(
  data: AppData,
  roomType: RoomType,
  query: AvailabilityQuery,
): Room[] {
  const now = query.now ?? new Date().toISOString();
  return data.rooms.filter(
    (room) =>
      room.roomTypeId === roomType.id &&
      room.propertyId === roomType.propertyId &&
      isPhysicalRoomAvailable(
        data,
        room.id,
        query.checkIn,
        query.checkOut,
        now,
      ),
  );
}

export function searchAvailability(
  data: AppData,
  query: AvailabilityQuery,
): AvailableRoomType[] {
  const totalGuests = query.adults + query.children;
  const property = query.propertySlug
    ? data.properties.find(
        (item) =>
          item.slug === query.propertySlug || item.id === query.propertySlug,
      )
    : undefined;
  return data.roomTypes
    .filter(
      (roomType) =>
        roomType.capacity >= totalGuests &&
        (!property || roomType.propertyId === property.id),
    )
    .map((roomType) => {
      const propertyForType = data.properties.find(
        (item) => item.id === roomType.propertyId,
      );
      const availableRooms = availableRoomsForType(data, roomType, query);
      const nights = nightsBetween(query.checkIn, query.checkOut);
      return {
        roomType,
        property: propertyForType as Property,
        availableRooms,
        availableCount: availableRooms.length,
        nightlyRate: roomType.baseRate,
        nights,
        total: roomType.baseRate * nights,
      };
    })
    .filter((entry) => entry.property && entry.availableCount > 0);
}

export function findAvailableRoomForType(
  data: AppData,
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
