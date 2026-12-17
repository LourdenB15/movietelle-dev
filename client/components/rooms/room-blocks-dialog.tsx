"use client";

import { useState } from "react";
import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToday } from "@/hooks/use-today";
import { addDays, formatDate } from "@/lib/dates";
import {
  httpCreateRoomBlock,
  httpRemoveRoomBlock,
} from "@/services/http/admin-resources-api";
import type { Room } from "@/types/domain";

export function RoomBlocksDialog({
  room,
  onClose,
}: {
  room: Room;
  onClose: () => void;
}) {
  const { data, refreshSnapshotFromApi } = useAppData();
  const today = useToday();
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const property = data.properties.find((p) => p.id === room.propertyId);
  const blocks = data.roomBlocks.filter(
    (b) => b.roomId === room.id && (!today || b.to > today),
  );

  async function save(change: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await change();
      try {
        await refreshSnapshotFromApi();
      } catch {
        setError("Change saved. Reload the page to see the updated dates.");
        return;
      }
      onClose();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to update room blocks.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title={`Block dates · ${room.name}`}
      description={property?.name}
    >
      <div className="space-y-5">
        {blocks.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Scheduled blocks</h3>
            {blocks.map((block) => (
              <div
                key={block.id}
                className="flex items-center justify-between gap-2 rounded-control border border-line p-3 text-sm"
              >
                <div className="min-w-0 break-words">
                  <p>
                    {formatDate(block.from)} – {formatDate(block.to)}
                  </p>
                  <p className="text-xs text-muted">{block.reason}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Remove the block from ${formatDate(block.from)} to ${formatDate(block.to)}?`,
                      )
                    )
                      void save(() => httpRemoveRoomBlock(block));
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            void save(() =>
              httpCreateRoomBlock({
                roomId: room.id,
                from,
                to: String(fields.get("to")),
                reason: String(fields.get("reason")),
              }),
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Start date" htmlFor="block-from" required>
              <Input
                id="block-from"
                type="date"
                required
                min={today || undefined}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label="End date" htmlFor="block-to" required>
              <Input
                id="block-to"
                name="to"
                type="date"
                required
                min={
                  from && /^\d{4}-\d{2}-\d{2}$/.test(from)
                    ? addDays(from, 1)
                    : today || undefined
                }
              />
            </Field>
          </div>
          <p className="text-xs text-muted">
            Guests can check in on the end date. This block leaves the room’s
            status unchanged.
          </p>
          <Field label="Reason (optional)" htmlFor="block-reason">
            <Input
              id="block-reason"
              name="reason"
              maxLength={200}
              placeholder="e.g. Bathroom repairs"
            />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Save block
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
