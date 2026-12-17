import type {
  AppData,
  Guest,
  Payment,
  Property,
  Reservation,
  Room,
  RoomBlock,
  StaffTask,
} from "@/types/domain";
import { adminApiFetch } from "@/services/http/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

async function parseError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  throw new Error(body?.error?.message ?? fallback);
}

export async function httpUpsertGuest(guest: Guest) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/guests/${encodeURIComponent(guest.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(guest),
    },
  );
  if (!response.ok) {
    await parseError(response, "Unable to save guest.");
  }
}

export async function httpUpsertProperty(property: Property) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/properties/${encodeURIComponent(property.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(property),
    },
  );
  if (!response.ok) {
    await parseError(response, "Unable to save property.");
  }
}

export async function httpCreateRoomBlock(block: Omit<RoomBlock, "id">) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(block.roomId)}/blocks`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(block),
    },
  );
  if (!response.ok) await parseError(response, "Unable to block dates.");
}

export async function httpRemoveRoomBlock(block: RoomBlock) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(block.roomId)}/blocks/${encodeURIComponent(block.id)}`,
    { method: "DELETE" },
  );
  if (!response.ok) await parseError(response, "Unable to remove block.");
}

export async function httpUpsertRoom(room: Room) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(room.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(room),
    },
  );
  if (!response.ok) {
    await parseError(response, "Unable to save room.");
  }
}

export async function httpUpdatePayment(
  id: string,
  patch: Partial<Payment>,
): Promise<{ payment: Payment; reservation?: Reservation }> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/payments/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await parseError(response, "Unable to update payment.");
  }
  return (await response.json()) as {
    payment: Payment;
    reservation?: Reservation;
  };
}

export async function httpUpdateTask(id: string, patch: Partial<StaffTask>) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/tasks/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await parseError(response, "Unable to update task.");
  }
}

export async function httpUpdateSettings(patch: Partial<AppData["settings"]>) {
  const response = await adminApiFetch(`${API_BASE}/api/admin/settings`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) {
    await parseError(response, "Unable to save settings.");
  }
}

export async function httpPatchReservation(
  id: string,
  patch: Partial<Reservation>,
): Promise<Reservation> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/reservations/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await parseError(response, "Unable to update reservation.");
  }
  const body = (await response.json()) as { reservation: Reservation };
  return body.reservation;
}
