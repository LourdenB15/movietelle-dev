"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PropertyEditDialog } from "@/components/properties/property-edit-dialog";
import { PropertyPublicationPanel } from "@/components/properties/property-publication-panel";
import { RoomCreateDialog } from "@/components/rooms/room-create-dialog";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { userFacingError } from "@/lib/api-error";
import { formatDate } from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import { useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  BedDouble,
  CalendarDays,
  ChevronRight,
  KeyRound,
  MapPin,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const PREVIEW_LIMIT = 5;

function PropertyDetailSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading property details"
    >
      <div className="border-b border-line bg-canvas px-6 py-4 sm:px-7">
        <Skeleton className="h-3 w-28 rounded-control" />
        <Skeleton className="mt-2 h-7 w-56 rounded-control" />
      </div>
      <div className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="px-6 py-5 sm:px-7">
            <Skeleton className="h-8 w-20 rounded-control" />
            <Skeleton className="mt-2 h-3 w-24 rounded-control" />
          </div>
        ))}
      </div>
      <div className="grid divide-y divide-line border-b border-line bg-surface lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="space-y-3 px-6 py-5 sm:px-7">
          <Skeleton className="h-4 w-32 rounded-control" />
          <Skeleton className="h-24 w-full rounded-control" />
        </div>
        <div className="space-y-3 px-6 py-5 sm:px-7">
          <Skeleton className="h-4 w-44 rounded-control" />
          <Skeleton className="h-24 w-full rounded-control" />
        </div>
      </div>
    </div>
  );
}

function LedgerRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[110px_1fr] sm:gap-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="min-w-0 text-[13px] leading-5 text-ink">{value}</dd>
    </div>
  );
}

export function PropertyDetailView({ propertyId }: { propertyId: string }) {
  const { data, ready, upsertProperty, deleteProperty } = useAppData();
  const { selectedPropertyId, setSelectedPropertyId } = usePropertyFilter();
  const { isAdminOrOwner } = useActiveOrganizationRole();
  const queryClient = useQueryClient();
  const deskHref = useHostDeskHref();
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [addingRoom, setAddingRoom] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!ready) {
    return <PropertyDetailSkeleton />;
  }

  const property = data.properties.find((item) => item.id === propertyId);

  if (!property) {
    return (
      <div className="border-b border-line bg-surface px-6 py-12 sm:px-7">
        <EmptyState
          icon={<MapPin className="size-4" aria-hidden />}
          title="Property not found"
          description="This property is not in the workspace or may have been removed."
          action={
            <Link
              href={deskHref("/admin/properties")}
              className={buttonStyles({ variant: "primary", size: "sm" })}
            >
              Back to properties
            </Link>
          }
        />
      </div>
    );
  }

  const rooms = data.rooms.filter((room) => room.propertyId === property.id);
  const reservations = data.reservations
    .filter(
      (reservation) =>
        reservation.propertyId === property.id &&
        !["cancelled", "expired"].includes(reservation.operationalStatus),
    )
    .toSorted((a, b) => a.checkIn.localeCompare(b.checkIn));
  const readyRoomsCount = rooms.filter(
    (room) => room.status === "ready",
  ).length;
  const averageNightlyRate = rooms.length
    ? Math.round(
        rooms.reduce((sum, room) => sum + room.ratePerNight, 0) / rooms.length,
      )
    : 0;
  const locationSuffix = [property.city, property.province]
    .filter(Boolean)
    .join(", ");
  const fullAddress = [property.address, locationSuffix]
    .filter(Boolean)
    .join(", ");
  const managerSummary = [property.managerName, property.managerPhone]
    .filter(Boolean)
    .join(" · ");
  const previewRooms = rooms.slice(0, PREVIEW_LIMIT);
  const previewReservations = reservations.slice(0, PREVIEW_LIMIT);

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        eyebrow={
          property.archived ? `${property.city} · Archived` : property.city
        }
        title={property.name}
        description={property.description || undefined}
        actions={
          isAdminOrOwner ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditing(true)}
              >
                <SlidersHorizontal className="size-3.5" aria-hidden />
                Edit property
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={archiving}
                onClick={() => {
                  const nextArchived = !property.archived;
                  setArchiving(true);
                  void upsertProperty({ ...property, archived: nextArchived })
                    .then(() => {
                      toast.success(
                        nextArchived
                          ? "Property archived"
                          : "Property restored",
                        {
                          description: nextArchived
                            ? `${property.name} is hidden from public storefronts while preserving booking history.`
                            : `${property.name} is active again.`,
                        },
                      );
                    })
                    .catch((error) => {
                      toast.error("Could not update archive status", {
                        description: userFacingError(
                          error,
                          "Try again shortly.",
                        ),
                      });
                    })
                    .finally(() => setArchiving(false));
                }}
              >
                {property.archived ? (
                  <>
                    <ArchiveRestore className="size-3.5" aria-hidden />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="size-3.5" aria-hidden />
                    Archive
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger/8 hover:text-danger"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Delete
              </Button>
            </div>
          ) : undefined
        }
      />

      <dl className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-6 py-5 sm:px-7">
          <dd className="font-heading text-3xl font-normal leading-none text-ink tabular-nums">
            {rooms.length}
          </dd>
          <dt className="mt-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Rooms
          </dt>
        </div>
        <div className="px-6 py-5 sm:px-7">
          <dd className="font-heading text-3xl font-normal leading-none text-ink tabular-nums">
            {reservations.length}
          </dd>
          <dt className="mt-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Active bookings
          </dt>
        </div>
        <div className="px-6 py-5 sm:px-7">
          <dd className="font-heading text-3xl font-normal leading-none text-ink tabular-nums">
            {readyRoomsCount}
          </dd>
          <dt className="mt-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Rooms ready
          </dt>
        </div>
        <div className="px-6 py-5 sm:px-7">
          <dd className="font-heading text-3xl font-normal leading-none text-ink tabular-nums">
            {formatCurrency(averageNightlyRate)}
          </dd>
          <dt className="mt-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Avg. nightly rate
          </dt>
        </div>
      </dl>

      <PropertyPublicationPanel
        propertyId={property.id}
        onEditProperty={isAdminOrOwner ? () => setEditing(true) : undefined}
        onAddRoom={isAdminOrOwner ? () => setAddingRoom(true) : undefined}
      />

      <div className="grid divide-y divide-line border-b border-line bg-surface lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <section className="px-6 py-5 sm:px-7">
          <h2 className="font-heading text-lg font-normal text-ink">
            Property details
          </h2>
          <dl className="mt-3 divide-y divide-line/70">
            <LedgerRow label="Address" value={fullAddress || "—"} />
            <LedgerRow label="Manager" value={managerSummary || "—"} />
            <LedgerRow
              label="Hours"
              value={`Check-in ${property.checkInTime} · Check-out ${property.checkOutTime} (Philippine time)`}
            />
            <LedgerRow
              label="Amenities"
              value={
                property.amenities.length ? (
                  <span>{property.amenities.join(" · ")}</span>
                ) : (
                  <span className="text-muted">None listed</span>
                )
              }
            />
          </dl>
        </section>

        <section className="px-6 py-5 sm:px-7">
          <h2 className="font-heading text-lg font-normal text-ink">
            Access &amp; house rules
          </h2>

          {property.accessInstructions.length ? (
            <div className="mt-3 space-y-2">
              {property.accessInstructions.map((instruction) => (
                <div
                  key={instruction.id}
                  className="rounded-control border border-line bg-canvas/50 p-3"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound
                      className="size-3.5 shrink-0 text-primary"
                      aria-hidden
                    />
                    <p className="text-xs font-medium text-ink">
                      {instruction.label}
                    </p>
                    <Badge variant="flat" tone="neutral" className="ml-auto">
                      {humanize(instruction.type)}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-muted">
                    {instruction.details}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-4 border-t border-line/70 pt-3.5">
            <p className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Release gates
            </p>
            <p className="mt-1.5 text-xs leading-5 text-ink">
              Registration:{" "}
              <span className="text-muted">
                {property.releaseConditions.requireRegistrationSubmitted
                  ? "required"
                  : "not required"}
              </span>
              {" · "}ID review:{" "}
              <span className="text-muted">
                {property.releaseConditions.requireIdentityReviewed
                  ? "required"
                  : "not required"}
              </span>
              {" · "}Payment:{" "}
              <span className="text-muted">
                {property.releaseConditions.requirePaymentCleared
                  ? "required"
                  : "not required"}
              </span>
              {" · "}Window:{" "}
              <span className="text-muted">
                {property.releaseConditions.hoursBeforeArrival} hours before
                arrival
              </span>
            </p>
          </div>

          <div className="mt-4 border-t border-line/70 pt-3.5">
            <p className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              House rules
            </p>
            {property.houseRules.length ? (
              <ul className="mt-2 space-y-1.5 text-xs leading-5 text-ink">
                {property.houseRules.map((rule) => (
                  <li key={rule} className="flex items-start gap-2">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-muted">
                No house rules added yet.
              </p>
            )}
          </div>
        </section>
      </div>

      <section className="border-b border-line bg-surface">
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-lg font-normal text-ink">Rooms</h2>
            <span className="rounded-control bg-canvas px-1.5 py-0.5 font-mono text-xs text-muted tabular-nums">
              {rooms.length}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {isAdminOrOwner ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAddingRoom(true)}
                className="text-xs"
              >
                <Plus className="size-3.5" aria-hidden />
                Add room
              </Button>
            ) : null}
            <Link
              href={`${deskHref("/rooms")}?propertyId=${encodeURIComponent(property.id)}`}
              className="inline-flex items-center gap-0.5 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
            >
              Manage rooms
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
        {rooms.length ? (
          <>
            <Table variant="full-bleed">
              <Thead>
                <tr>
                  <Th>Room</Th>
                  <Th>Category &amp; floor</Th>
                  <Th>Capacity</Th>
                  <Th>Nightly rate</Th>
                  <Th>Status</Th>
                </tr>
              </Thead>
              <Tbody>
                {previewRooms.map((room) => (
                  <Tr key={room.id}>
                    <Td className="text-[13px] font-medium text-ink">
                      {room.name}
                    </Td>
                    <Td className="text-[13px] text-muted">
                      {[room.type, room.floor].filter(Boolean).join(" · ")}
                    </Td>
                    <Td className="text-[13px] text-muted">
                      {room.capacity} guests
                    </Td>
                    <Td className="text-[13px] text-ink tabular-nums">
                      {formatCurrency(room.ratePerNight)}
                    </Td>
                    <Td>
                      <StatusBadge status={room.status} variant="flat" />
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
            {rooms.length > PREVIEW_LIMIT ? (
              <div className="border-t border-line bg-canvas/40 px-6 py-2.5 text-xs text-muted sm:px-7">
                Showing {previewRooms.length} of {rooms.length} rooms
              </div>
            ) : null}
          </>
        ) : (
          <div className="px-6 py-10 sm:px-7">
            <EmptyState
              icon={<BedDouble className="size-4" aria-hidden />}
              title="No rooms yet"
              description="Add at least one room so guests can search availability and book this property."
              action={
                isAdminOrOwner ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setAddingRoom(true)}
                  >
                    Add room
                  </Button>
                ) : undefined
              }
            />
          </div>
        )}
      </section>

      <section className="border-b border-line bg-surface">
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-lg font-normal text-ink">
              Reservations
            </h2>
            <span className="rounded-control bg-canvas px-1.5 py-0.5 font-mono text-xs text-muted tabular-nums">
              {reservations.length}
            </span>
          </div>
          <Link
            href={deskHref("/reservations")}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
          >
            View all
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        {reservations.length ? (
          <>
            <Table variant="full-bleed">
              <Thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Guest</Th>
                  <Th>Check-in</Th>
                  <Th>Room</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </Thead>
              <Tbody>
                {previewReservations.map((reservation) => {
                  const guest = data.guests.find(
                    (item) => item.id === reservation.guestId,
                  );
                  const room = data.rooms.find(
                    (item) => item.id === reservation.roomId,
                  );
                  return (
                    <Tr key={reservation.id}>
                      <Td className="font-mono text-xs text-ink">
                        {reservation.code}
                      </Td>
                      <Td className="text-[13px] font-medium text-ink">
                        {guest?.fullName ?? "—"}
                      </Td>
                      <Td className="text-[13px] text-muted">
                        {formatDate(reservation.checkIn)}
                      </Td>
                      <Td className="text-[13px] text-muted">
                        {room?.name ?? "—"}
                      </Td>
                      <Td>
                        <StatusBadge
                          status={reservation.operationalStatus}
                          variant="flat"
                        />
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`${deskHref("/reservations")}?reservation=${reservation.id}`}
                          className="inline-flex items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink"
                        >
                          Inspect
                          <ChevronRight className="size-3.5" aria-hidden />
                        </Link>
                      </Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
            {reservations.length > PREVIEW_LIMIT ? (
              <div className="border-t border-line bg-canvas/40 px-6 py-2.5 text-xs text-muted sm:px-7">
                Showing {previewReservations.length} of {reservations.length}{" "}
                reservations
              </div>
            ) : null}
          </>
        ) : (
          <div className="px-6 py-10 sm:px-7">
            <EmptyState
              icon={<CalendarDays className="size-4" aria-hidden />}
              title="No active reservations"
              description="Bookings for this property will appear here."
            />
          </div>
        )}
      </section>

      <PropertyEditDialog
        property={property}
        open={editing}
        onClose={() => setEditing(false)}
      />

      <RoomCreateDialog
        open={addingRoom}
        onClose={() => setAddingRoom(false)}
        defaultPropertyId={property.id}
        onCreated={() => {
          void queryClient.invalidateQueries({
            queryKey: ["property-publication", property.id],
          });
        }}
      />

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onClose={() => {
          if (!deleting) {
            setConfirmDeleteOpen(false);
          }
        }}
        onConfirm={() => {
          setDeleting(true);
          void deleteProperty(property.id)
            .then(() => {
              if (selectedPropertyId === property.id) {
                setSelectedPropertyId("all");
              }
              toast.success("Property deleted", {
                description: `${property.name} was removed from this workspace.`,
              });
              setConfirmDeleteOpen(false);
              router.push(deskHref("/admin/properties"));
            })
            .catch((error) => {
              toast.error("Could not delete property", {
                description: userFacingError(error, "Try again shortly."),
              });
            })
            .finally(() => setDeleting(false));
        }}
        title={`Delete ${property.name}?`}
        description="This permanently deletes the property, its room categories, and its rooms. Properties with reservation records cannot be deleted."
        confirmLabel={deleting ? "Deleting…" : "Delete property"}
        cancelLabel="Cancel"
        tone="danger"
        loading={deleting}
      />
    </div>
  );
}
