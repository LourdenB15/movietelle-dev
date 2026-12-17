import { pool } from "../db.js";
import { type AppData, type Identified, upsertById } from "./app-data.js";

function emptySnapshot(): AppData {
  return {
    properties: [],
    roomTypes: [],
    rooms: [],
    guests: [],
    registrations: [],
    reservations: [],
    payments: [],
    checkIns: [],
    checkOuts: [],
    activities: [],
    tasks: [],
    bookingHolds: [],
    roomBlocks: [],
    bookingAttempts: [],
    paymentTransactions: [],
    settings: {},
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function buildAppSnapshot(): Promise<AppData> {
  const snapshot = emptySnapshot();

  const [
    properties,
    roomTypes,
    rooms,
    roomBlocks,
    guests,
    reservations,
    registrations,
    payments,
    bookingHolds,
    bookingAttempts,
    paymentTransactions,
    tasks,
    activities,
    settingsRows,
  ] = await Promise.all([
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM properties",
    ),
    pool.query<{
      id: string;
      property_id: string;
      payload: Record<string, unknown>;
    }>("SELECT id, property_id, payload FROM room_types ORDER BY id"),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM rooms",
    ),
    pool.query<Identified>(
      `SELECT id, room_id AS "roomId", starts_on::text AS "from",
              ends_on::text AS "to", reason
       FROM room_blocks ORDER BY starts_on, id`,
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM guests",
    ),
    pool.query<{
      id: string;
      payload: Record<string, unknown>;
      booking_status: string;
      operational_status: string;
    }>(
      `SELECT id, payload, booking_status, operational_status FROM reservations`,
    ),
    pool.query<{ payload: Record<string, unknown> }>(
      "SELECT payload FROM registrations",
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM payments",
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM booking_holds",
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM booking_attempts",
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM payment_transactions",
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM staff_tasks",
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM activities",
    ),
    pool.query<{ payload: Record<string, unknown> }>(
      "SELECT payload FROM app_settings WHERE id = 'workspace'",
    ),
  ]);

  let next: AppData = { ...snapshot };
  next.roomBlocks = roomBlocks.rows;

  next.roomTypes = roomTypes.rows.map((row) => ({
    ...row.payload,
    id: row.id,
    propertyId: row.property_id,
  }));

  for (const row of properties.rows) {
    next.properties = upsertById(next.properties as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of rooms.rows) {
    next.rooms = upsertById(next.rooms as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of guests.rows) {
    next.guests = upsertById(next.guests as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of reservations.rows) {
    const payload = asRecord(row.payload);
    const merged = {
      ...payload,
      id: row.id,
      bookingStatus: payload.bookingStatus ?? row.booking_status,
      operationalStatus: payload.operationalStatus ?? row.operational_status,
    };
    next.reservations = upsertById(
      next.reservations as Identified[],
      merged as Identified,
    );
  }

  for (const row of registrations.rows) {
    const payload = asRecord(row.payload);
    const id = typeof payload.id === "string" ? payload.id : null;
    if (!id) {
      continue;
    }
    next.registrations = upsertById(
      next.registrations as Identified[],
      {
        id,
        ...payload,
      } as Identified,
    );
  }

  for (const row of payments.rows) {
    next.payments = upsertById(next.payments as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of bookingHolds.rows) {
    next.bookingHolds = upsertById(next.bookingHolds as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of bookingAttempts.rows) {
    next.bookingAttempts = upsertById(next.bookingAttempts as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of paymentTransactions.rows) {
    next.paymentTransactions = upsertById(
      next.paymentTransactions as Identified[],
      { id: row.id, ...row.payload },
    );
  }

  for (const row of tasks.rows) {
    next.tasks = upsertById(next.tasks as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of activities.rows) {
    next.activities = upsertById(next.activities as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  const settingsPayload = settingsRows.rows[0]?.payload;
  if (settingsPayload && typeof settingsPayload === "object") {
    next.settings = {
      ...asRecord(next.settings),
      ...asRecord(settingsPayload),
    };
  }

  return next;
}
