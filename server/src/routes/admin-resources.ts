import { randomUUID } from "node:crypto";
import { Router } from "express";
import { isCalendarDate } from "../booking/availability.js";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import {
  mergeReservationStayPatch,
  persistReservationRow,
} from "../admin/reservation-stay-patch.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";

export const adminResourcesRouter = Router();
adminResourcesRouter.use(requireAdminAuth);

function errorMessage(message: string) {
  return { error: { message } };
}

adminResourcesRouter.post(
  "/rooms/:id/blocks",
  asyncRoute(async (req, res) => {
    const roomId = String(req.params.id);
    const { from, to, reason = "" } = asRecord(req.body);
    if (
      !isCalendarDate(from) ||
      !isCalendarDate(to) ||
      from >= to ||
      from < new Date().toISOString().slice(0, 10)
    ) {
      return res
        .status(400)
        .json(
          errorMessage(
            "Choose a start date today or later and a later end date.",
          ),
        );
    }
    if (typeof reason !== "string" || reason.length > 200) {
      return res
        .status(400)
        .json(errorMessage("Use up to 200 characters for the reason."));
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Serialize staff edits for this room before checking for overlaps.
      const room = await client.query(
        "SELECT id FROM rooms WHERE id = $1 FOR UPDATE",
        [roomId],
      );
      if (!room.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json(errorMessage("Room not found."));
      }
      const id = randomUUID();
      const result = await client.query(
        `INSERT INTO room_blocks (id, room_id, starts_on, ends_on, reason)
         SELECT $1, $2, $3::date, $4::date, $5
         WHERE NOT EXISTS (
           SELECT 1 FROM room_blocks WHERE room_id = $2
             AND starts_on < $4 AND ends_on > $3
           UNION ALL
           SELECT 1 FROM reservations WHERE room_id = $2
             AND operational_status NOT IN ('cancelled', 'expired')
             AND check_in < $4 AND check_out > $3
           UNION ALL
           SELECT 1 FROM booking_holds WHERE payload->>'roomId' = $2
             AND payload->>'status' = 'active'
             AND (payload->>'expiresAt')::timestamptz > now()
             AND (payload->>'checkIn')::date < $4 AND (payload->>'checkOut')::date > $3
         )`,
        [id, roomId, from, to, reason.trim()],
      );
      await client.query("COMMIT");
      if (!result.rowCount) {
        return res
          .status(409)
          .json(
            errorMessage(
              "These dates overlap a reservation, active hold or another block.",
            ),
          );
      }
      return res
        .status(201)
        .json({ id, roomId, from, to, reason: reason.trim() });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }),
);

adminResourcesRouter.delete(
  "/rooms/:id/blocks/:blockId",
  asyncRoute(async (req, res) => {
    await pool.query("DELETE FROM room_blocks WHERE id = $1 AND room_id = $2", [
      req.params.blockId,
      req.params.id,
    ]);
    return res.status(204).end();
  }),
);

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function balanceForPayment(
  total: number,
  status: string,
  amount: number,
): number {
  if (status === "refunded") {
    return total;
  }
  if (status === "paid" || status === "partial") {
    return Math.max(0, total - amount);
  }
  return total;
}

adminResourcesRouter.put(
  "/guests/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const guest = asRecord(req.body);
    if (guest.id && guest.id !== id) {
      return res.status(400).json(errorMessage("Guest id mismatch."));
    }
    const payload = { ...guest, id };
    try {
      await pool.query(
        `INSERT INTO guests (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [id, JSON.stringify(payload)],
      );
      return res.json({ guest: payload });
    } catch (err) {
      console.error("guest upsert failed", err);
      return res.status(500).json(errorMessage("Unable to save guest."));
    }
  }),
);

adminResourcesRouter.put(
  "/properties/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const property = asRecord(req.body);
    if (property.id && property.id !== id) {
      return res.status(400).json(errorMessage("Property id mismatch."));
    }
    const payload = { ...property, id };
    try {
      await pool.query(
        `INSERT INTO properties (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [id, JSON.stringify(payload)],
      );
      return res.json({ property: payload });
    } catch (err) {
      console.error("property upsert failed", err);
      return res.status(500).json(errorMessage("Unable to save property."));
    }
  }),
);

adminResourcesRouter.put(
  "/room-types/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id);
    const body = asRecord(req.body);
    const { propertyId, name, capacity, baseRate, sizeSqm } = body;
    const amenities = body.amenities ?? [];
    const photos = body.photos ?? [];
    if (
      (body.id !== undefined && body.id !== id) ||
      !id.trim() ||
      typeof propertyId !== "string" ||
      !propertyId.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof capacity !== "number" ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      typeof baseRate !== "number" ||
      !Number.isFinite(baseRate) ||
      baseRate <= 0 ||
      typeof sizeSqm !== "number" ||
      !Number.isFinite(sizeSqm) ||
      sizeSqm <= 0 ||
      !Array.isArray(amenities) ||
      !Array.isArray(photos) ||
      ![...amenities, ...photos].every((value) => typeof value === "string")
    ) {
      return res.status(400).json(errorMessage("Invalid room type details."));
    }
    const payload = {
      name: name.trim(),
      capacity,
      baseRate,
      sizeSqm,
      amenities,
      photos,
      description: String(body.description ?? ""),
      bedConfiguration: String(
        body.bedConfiguration ?? "Bed details on request",
      ),
    };
    const result = await pool.query(
      `INSERT INTO room_types (id, property_id, payload)
       SELECT $1, id, $3::jsonb FROM properties WHERE id = $2
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
       WHERE room_types.property_id = EXCLUDED.property_id`,
      [id, propertyId, JSON.stringify(payload)],
    );
    if (!result.rowCount) {
      return res.status(409).json(errorMessage("Invalid room type property."));
    }
    return res.json({ roomType: { ...payload, id, propertyId } });
  }),
);

adminResourcesRouter.put(
  "/rooms/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const room = asRecord(req.body);
    if (room.id && room.id !== id) {
      return res.status(400).json(errorMessage("Room id mismatch."));
    }
    const propertyId = room.propertyId;
    if (typeof propertyId !== "string" || !propertyId) {
      return res.status(400).json(errorMessage("Room requires propertyId."));
    }
    const payload = { ...room, id };
    try {
      const result = await pool.query(
        `INSERT INTO rooms (id, property_id, payload)
         SELECT $1, property_id, $3::jsonb FROM room_types
         WHERE id = $4 AND property_id = $2
       ON CONFLICT (id) DO UPDATE SET
         property_id = EXCLUDED.property_id,
         payload = EXCLUDED.payload`,
        [id, propertyId, JSON.stringify(payload), room.roomTypeId],
      );
      if (!result.rowCount) {
        return res
          .status(400)
          .json(errorMessage("Choose a valid room type for this property."));
      }
      return res.json({ room: payload });
    } catch (err) {
      console.error("room upsert failed", err);
      return res.status(500).json(errorMessage("Unable to save room."));
    }
  }),
);

adminResourcesRouter.patch(
  "/payments/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const patch = asRecord(req.body);
    try {
      const data = await buildAppSnapshot();
      const current = data.payments.find((item) => asRecord(item).id === id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        return res.status(404).json(errorMessage("Payment not found."));
      }
      const payment: Record<string, unknown> = {
        ...asRecord(current),
        ...patch,
        id,
      };
      const reservationId = payment.reservationId;
      let reservation: Record<string, unknown> | null = null;
      if (typeof reservationId === "string") {
        const found = data.reservations.find(
          (item) => asRecord(item).id === reservationId,
        );
        if (found) {
          const total = Number(asRecord(found).totalAmount ?? 0);
          reservation = {
            ...asRecord(found),
            paymentStatus: payment.status,
            balance: balanceForPayment(
              total,
              String(payment.status ?? "pending"),
              Number(payment.amount ?? 0),
            ),
          };
        }
      }

      await pool.query("BEGIN");
      try {
        await pool.query(
          `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           reservation_id = EXCLUDED.reservation_id,
           payload = EXCLUDED.payload`,
          [
            id,
            typeof reservationId === "string" ? reservationId : null,
            JSON.stringify(payment),
          ],
        );
        if (reservation) {
          await pool.query(
            `UPDATE reservations SET payload = $1::jsonb WHERE id = $2`,
            [JSON.stringify(reservation), reservation.id],
          );
        }
        await pool.query("COMMIT");
      } catch (inner) {
        await pool.query("ROLLBACK");
        throw inner;
      }
      return res.json({ payment, reservation });
    } catch (err) {
      console.error("payment update failed", err);
      return res.status(500).json(errorMessage("Unable to update payment."));
    }
  }),
);

adminResourcesRouter.patch(
  "/tasks/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const patch = asRecord(req.body);
    try {
      const data = await buildAppSnapshot();
      const current = data.tasks.find((item) => asRecord(item).id === id);
      if (!current) {
        return res.status(404).json(errorMessage("Task not found."));
      }
      const task = { ...asRecord(current), ...patch, id };
      await pool.query(
        `INSERT INTO staff_tasks (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [id, JSON.stringify(task)],
      );
      return res.json({ task });
    } catch (err) {
      console.error("task update failed", err);
      return res.status(500).json(errorMessage("Unable to update task."));
    }
  }),
);

adminResourcesRouter.patch(
  "/settings",
  asyncRoute(async (req, res) => {
    const patch = asRecord(req.body);
    try {
      const data = await buildAppSnapshot();
      const settings = { ...asRecord(data.settings), ...patch };
      await pool.query(
        `INSERT INTO app_settings (id, payload) VALUES ('workspace', $1::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [JSON.stringify(settings)],
      );
      return res.json({ settings });
    } catch (err) {
      console.error("settings update failed", err);
      return res.status(500).json(errorMessage("Unable to save settings."));
    }
  }),
);

adminResourcesRouter.patch(
  "/reservations/:id",
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const patch = asRecord(req.body);
    try {
      const merged = await mergeReservationStayPatch(id, patch);
      if (!merged.ok) {
        return res.status(merged.status).json(errorMessage(merged.message));
      }
      const reservation = merged.reservation;
      const bookingStatus = String(reservation.bookingStatus ?? "confirmed");
      const operationalStatus = String(
        reservation.operationalStatus ?? "not_started",
      );
      await persistReservationRow(
        reservation,
        bookingStatus,
        operationalStatus,
      );
      return res.json({ reservation });
    } catch (err) {
      console.error("reservation update failed", err);
      return res
        .status(500)
        .json(errorMessage("Unable to update reservation."));
    }
  }),
);
