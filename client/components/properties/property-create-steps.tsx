"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { AmenityChipGroup } from "@/components/ui/amenity-chip-group";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import type {
  Property,
  Room,
  RoomStatus,
  RoomType,
} from "@/controllers/domain-types";
import { fetchPropertyPublication } from "@/controllers/property-publication-controller";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  BedDouble,
  Building2,
  Check,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const ROOM_AMENITY_OPTIONS = [
  "Wi-Fi",
  "Air conditioning",
  "Workspace",
  "Balcony",
  "Kitchenette",
  "Smart TV",
] as const;

const INITIAL_STATUS_OPTIONS: {
  value: Extract<RoomStatus, "ready" | "cleaning" | "maintenance">;
  label: string;
}[] = [
  { value: "ready", label: "Ready" },
  { value: "cleaning", label: "Needs cleaning" },
  { value: "maintenance", label: "Out of service" },
];

type RoomSectionId = "identity" | "pricing" | "housekeeping";

const roomStepSchema = z.object({
  name: z.string().trim().min(2, "Enter a room name."),
  type: z.string().trim().min(2, "Enter a room category."),
  floor: z.string().trim().optional().default(""),
  capacity: z
    .number({ error: "Enter a number of guests." })
    .int("Use whole guests.")
    .min(1, "Capacity must be at least one.")
    .max(20, "Capacity cannot exceed 20."),
  ratePerNight: z
    .number({ error: "Enter a nightly rate." })
    .min(1, "Rate must be at least ₱1."),
  sizeSqm: z
    .number({ error: "Enter a valid size." })
    .min(1, "Size must be at least 1 sqm.")
    .max(100_000, "Size is too large.")
    .optional(),
  amenities: z.array(z.string()).default([]),
  status: z.enum(["ready", "cleaning", "maintenance"]).default("ready"),
  readinessNote: z
    .string()
    .trim()
    .max(200, "Keep notes under 200 characters.")
    .optional()
    .default(""),
});

type RoomStepInput = z.input<typeof roomStepSchema>;
type RoomStepValues = z.output<typeof roomStepSchema>;

const defaultRoomValues: RoomStepInput = {
  name: "",
  type: "",
  floor: "",
  capacity: 2,
  ratePerNight: 2500,
  sizeSqm: undefined,
  amenities: ["Wi-Fi", "Air conditioning"],
  status: "ready",
  readinessNote: "Inspected and ready",
};

export function PropertyCreateRoomStep({
  property,
  onCreated,
  onSubmittingChange,
}: {
  property: Property;
  onCreated: (room: Room) => void;
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const { data, upsertRoom, upsertRoomType } = useAppData();
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState<RoomSectionId>("identity");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<RoomSectionId, HTMLElement | null>>({
    identity: null,
    pricing: null,
    housekeeping: null,
  });

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RoomStepInput, unknown, RoomStepValues>({
    resolver: zodResolver(roomStepSchema),
    mode: "onBlur",
    defaultValues: defaultRoomValues,
  });

  useEffect(() => {
    onSubmittingChange(isSubmitting);
  }, [isSubmitting, onSubmittingChange]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }

    const orderedIds: RoomSectionId[] = ["identity", "pricing", "housekeeping"];
    const updateActiveSection = () => {
      if (container.scrollTop <= 8) {
        setActiveSection("identity");
        return;
      }
      if (
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - 8
      ) {
        setActiveSection("housekeeping");
        return;
      }
      const containerTop = container.getBoundingClientRect().top;
      let current: RoomSectionId = "identity";
      for (const id of orderedIds) {
        const node = sectionRefs.current[id];
        if (!node) {
          continue;
        }
        if (node.getBoundingClientRect().top - containerTop <= 72) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    container.addEventListener("scroll", updateActiveSection, {
      passive: true,
    });
    return () => {
      container.removeEventListener("scroll", updateActiveSection);
    };
  }, []);

  const [rawName, rawType, rawCapacity, rawRatePerNight, rawStatus] = useWatch({
    control,
    name: ["name", "type", "capacity", "ratePerNight", "status"],
  });

  const watchedName = rawName ?? "";
  const watchedType = rawType ?? "";
  const watchedCapacity = rawCapacity ?? 0;
  const watchedRate = rawRatePerNight ?? 0;
  const watchedStatus = rawStatus ?? "ready";

  const identityMissingFields = [
    watchedName.trim().length < 2 ? "Room name" : null,
    watchedType.trim().length < 2 ? "category" : null,
    !Number.isFinite(watchedCapacity) ||
    watchedCapacity < 1 ||
    watchedCapacity > 20
      ? "capacity"
      : null,
  ].filter((item): item is string => item !== null);
  const identityMissingCount = identityMissingFields.length;
  const identityComplete = identityMissingCount === 0;
  const identityStatusLabel =
    identityMissingFields.length === 0
      ? null
      : identityMissingFields.length === 1
        ? `${identityMissingFields[0].charAt(0).toUpperCase()}${identityMissingFields[0].slice(1)} required`
        : identityMissingFields.length === 2
          ? `${identityMissingFields[0].charAt(0).toUpperCase()}${identityMissingFields[0].slice(1)} & ${identityMissingFields[1]} required`
          : `${identityMissingFields[0].charAt(0).toUpperCase()}${identityMissingFields[0].slice(1)}, ${identityMissingFields[1]} & ${identityMissingFields.length - 2} more required`;
  const pricingComplete = Number.isFinite(watchedRate) && watchedRate >= 1;
  const statusMeta =
    watchedStatus === "cleaning"
      ? "Cleaning"
      : watchedStatus === "maintenance"
        ? "Out of service"
        : "Ready";

  const scrollToSection = (sectionId: RoomSectionId) => {
    setActiveSection(sectionId);
    sectionRefs.current[sectionId]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const navItems: {
    id: RoomSectionId;
    label: string;
    mobileLabel: string;
    meta: string;
    complete?: boolean;
  }[] = [
    {
      id: "identity",
      label: "Unit identity",
      mobileLabel: "Identity",
      meta: identityComplete ? "Done" : `${identityMissingCount} req`,
      complete: identityComplete,
    },
    {
      id: "pricing",
      label: "Pricing & specs",
      mobileLabel: "Pricing",
      meta: pricingComplete ? "Done" : "1 req",
      complete: pricingComplete,
    },
    {
      id: "housekeeping",
      label: "Housekeeping",
      mobileLabel: "Housekeeping",
      meta: statusMeta,
    },
  ];

  const onSubmit = handleSubmit(async (values) => {
    try {
      const resolvedSizeSqm =
        typeof values.sizeSqm === "number" && Number.isFinite(values.sizeSqm)
          ? values.sizeSqm
          : 0;
      const label = values.type.trim();
      const existing = data.roomTypes.find(
        (item) =>
          item.propertyId === property.id &&
          item.name.toLowerCase() === label.toLowerCase(),
      );
      let roomTypeId = existing?.id;
      if (!roomTypeId) {
        const roomType: RoomType = {
          id: crypto.randomUUID(),
          propertyId: property.id,
          name: label,
          description: `${label} units at this property.`,
          capacity: values.capacity,
          bedConfiguration: "Contact property for bed setup.",
          sizeSqm: resolvedSizeSqm,
          baseRate: values.ratePerNight,
          amenities: values.amenities,
          photos: [],
        };
        await upsertRoomType(roomType);
        roomTypeId = roomType.id;
      }

      const room: Room = {
        id: crypto.randomUUID(),
        propertyId: property.id,
        roomTypeId,
        name: values.name.trim(),
        type: label,
        floor: values.floor.trim(),
        capacity: values.capacity,
        ratePerNight: values.ratePerNight,
        sizeSqm: resolvedSizeSqm,
        status: values.status,
        amenities: values.amenities,
        readinessNote: values.readinessNote.trim(),
        lastInspectedAt: new Date().toISOString(),
      };
      await upsertRoom(room);
      toast.success("Room added", {
        description: `${room.name} is ready. Review and submit ${property.name} next.`,
      });
      onCreated(room);
    } catch (error) {
      toast.error("Could not add room", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-canvas/50 px-4 py-2 md:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={activeSection === item.id ? "step" : undefined}
            onClick={() => scrollToSection(item.id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
              activeSection === item.id
                ? "bg-primary/10 text-primary"
                : "text-muted hover:text-ink",
            )}
          >
            {item.complete ? (
              <CheckCircle2 className="size-3 text-success" aria-hidden />
            ) : null}
            {item.mobileLabel}
          </button>
        ))}
      </div>

      <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-line bg-canvas/40 p-3 md:flex">
        <nav aria-label="Room form sections" className="space-y-1">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => scrollToSection(item.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-control border-l-2 px-3 py-2 text-left text-xs transition-colors",
                  active
                    ? "border-primary bg-primary/8 font-medium text-primary"
                    : "border-transparent text-muted hover:bg-canvas hover:text-ink",
                )}
              >
                <span className="truncate">{item.label}</span>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 font-mono text-[10px]",
                    item.complete
                      ? "text-success"
                      : active
                        ? "text-primary"
                        : "text-muted",
                  )}
                >
                  {item.complete ? (
                    <CheckCircle2 className="size-3 shrink-0" aria-hidden />
                  ) : null}
                  {item.meta}
                </span>
              </button>
            );
          })}
        </nav>
        <p className="px-3 pb-1 text-[11px] leading-4 text-muted">
          Sections highlight as you scroll.
        </p>
      </aside>

      <div
        ref={scrollContainerRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin"
      >
        <form
          id="property-create-room-form"
          onSubmit={onSubmit}
          noValidate
          className="divide-y divide-line"
        >
          <section
            ref={(node) => {
              sectionRefs.current.identity = node;
            }}
            data-section-id="identity"
            className="space-y-4 px-5 py-5 sm:px-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Unit identity
              </h3>
              {identityStatusLabel ? (
                <span className="text-[11px] font-medium text-warning">
                  {identityStatusLabel}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Essentials complete
                </span>
              )}
            </div>

            <div className="rounded-control border border-line bg-canvas/60 px-3.5 py-2.5 text-xs">
              <span className="text-muted">Property: </span>
              <span className="font-medium text-ink">{property.name}</span>
              <span className="text-muted"> · {property.city}</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Room name"
                htmlFor="wizard-room-name"
                required
                error={errors.name?.message}
              >
                <Input
                  id="wizard-room-name"
                  placeholder="Loft 109"
                  invalid={Boolean(errors.name)}
                  {...register("name")}
                />
              </Field>
              <Field
                label="Room category"
                htmlFor="wizard-room-type"
                required
                error={errors.type?.message}
                hint="Creates a category for the public site"
              >
                <Input
                  id="wizard-room-type"
                  placeholder="Heritage Loft"
                  invalid={Boolean(errors.type)}
                  {...register("type")}
                />
              </Field>
              <Field
                label="Floor / location"
                htmlFor="wizard-room-floor"
                hint="Optional"
                error={errors.floor?.message}
              >
                <Input
                  id="wizard-room-floor"
                  placeholder="1F"
                  invalid={Boolean(errors.floor)}
                  {...register("floor")}
                />
              </Field>
              <Field
                label="Capacity"
                htmlFor="wizard-room-capacity"
                required
                error={errors.capacity?.message}
              >
                <div className="relative">
                  <Input
                    id="wizard-room-capacity"
                    type="number"
                    min={1}
                    max={20}
                    className="pr-16 tabular-nums"
                    invalid={Boolean(errors.capacity)}
                    {...register("capacity", { valueAsNumber: true })}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">
                    guests
                  </span>
                </div>
              </Field>
            </div>
          </section>

          <section
            ref={(node) => {
              sectionRefs.current.pricing = node;
            }}
            data-section-id="pricing"
            className="space-y-4 px-5 py-5 sm:px-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Pricing &amp; specs
              </h3>
              {pricingComplete ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Essentials complete
                </span>
              ) : (
                <span className="text-[11px] font-medium text-warning">
                  Nightly rate required
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Nightly rate"
                htmlFor="wizard-room-rate"
                required
                error={errors.ratePerNight?.message}
              >
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                    ₱
                  </span>
                  <Input
                    id="wizard-room-rate"
                    type="number"
                    min={1}
                    className="pl-7 tabular-nums"
                    invalid={Boolean(errors.ratePerNight)}
                    {...register("ratePerNight", { valueAsNumber: true })}
                  />
                </div>
              </Field>
              <Field
                label="Size"
                htmlFor="wizard-room-size"
                hint="Optional"
                error={errors.sizeSqm?.message}
              >
                <div className="relative">
                  <Input
                    id="wizard-room-size"
                    type="number"
                    min={1}
                    placeholder="34"
                    className="pr-12 tabular-nums"
                    invalid={Boolean(errors.sizeSqm)}
                    {...register("sizeSqm", {
                      setValueAs: (value: unknown) =>
                        value === "" || value === null || value === undefined
                          ? undefined
                          : Number(value),
                    })}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">
                    sqm
                  </span>
                </div>
              </Field>
            </div>

            <Field
              label="Amenities"
              hint="Select all that apply"
              error={errors.amenities?.message}
            >
              <Controller
                control={control}
                name="amenities"
                render={({ field }) => (
                  <AmenityChipGroup
                    options={ROOM_AMENITY_OPTIONS}
                    selected={field.value ?? []}
                    onChange={field.onChange}
                  />
                )}
              />
            </Field>
          </section>

          <section
            ref={(node) => {
              sectionRefs.current.housekeeping = node;
            }}
            data-section-id="housekeeping"
            className="space-y-4 px-5 py-5 sm:px-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Housekeeping
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                <CheckCircle2 className="size-3.5" aria-hidden />
                Complete
              </span>
            </div>

            <Field label="Initial status" error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <fieldset
                    aria-label="Initial status"
                    className="m-0 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-control border border-line bg-surface p-0"
                  >
                    {INITIAL_STATUS_OPTIONS.map((option) => {
                      const active = field.value === option.value;
                      return (
                        <label
                          key={option.value}
                          className={cn(
                            "flex cursor-pointer items-center justify-center gap-1.5 px-3 py-2 text-xs transition-colors focus-within:ring-2 focus-within:ring-inset focus-within:ring-secondary/45",
                            active
                              ? "bg-primary/8 font-medium text-primary"
                              : "text-muted hover:bg-canvas hover:text-ink",
                          )}
                        >
                          <input
                            type="radio"
                            name={field.name}
                            value={option.value}
                            checked={active}
                            onChange={() => field.onChange(option.value)}
                            className="sr-only"
                          />
                          {active ? (
                            <Check className="size-3.5 shrink-0" aria-hidden />
                          ) : null}
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </fieldset>
                )}
              />
            </Field>

            <Field
              label="Readiness note"
              htmlFor="wizard-room-note"
              hint="Optional"
              error={errors.readinessNote?.message}
            >
              <Textarea
                id="wizard-room-note"
                className="min-h-20"
                placeholder="Inspected and ready"
                invalid={Boolean(errors.readinessNote)}
                {...register("readinessNote")}
              />
            </Field>
          </section>
        </form>
      </div>
    </>
  );
}

export function PropertyCreateReviewStep({
  property,
  room,
  onCanSubmitChange,
}: {
  property: Property;
  room: Room;
  onCanSubmitChange: (canSubmit: boolean) => void;
}) {
  const publicationQuery = useQuery({
    queryKey: ["property-publication", property.id],
    queryFn: () => fetchPropertyPublication(property.id),
  });

  const canSubmit = Boolean(
    publicationQuery.data?.hostMarketplaceListed &&
      publicationQuery.data?.readiness.ready,
  );

  useEffect(() => {
    onCanSubmitChange(canSubmit);
  }, [canSubmit, onCanSubmitChange]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-6">
      <div className="mx-auto max-w-xl space-y-5">
        <div>
          <h3 className="font-heading text-lg font-normal text-ink">
            Ready to submit for marketplace review
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            Your property and first room are saved. Submit now so platform
            administrators can approve it for Explore and public booking, or
            keep it as a draft to add more rooms first.
          </p>
        </div>

        <div className="divide-y divide-line rounded-control border border-line bg-surface">
          <div className="flex items-start gap-3 p-4">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
              <Building2 className="size-4" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-ink">{property.name}</p>
                <Badge variant="flat" tone="success">
                  Saved
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {[property.address, property.city, property.province]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
              <BedDouble className="size-4" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-ink">{room.name}</p>
                <Badge variant="flat" tone="success">
                  Saved
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {room.type} · {room.capacity} guests ·{" "}
                {formatCurrency(room.ratePerNight)}/night
              </p>
            </div>
          </div>
        </div>

        {publicationQuery.isPending ? (
          <div className="space-y-2 rounded-control border border-line bg-canvas/50 p-4">
            <Skeleton className="h-4 w-48 rounded-control" />
            <Skeleton className="h-3 w-72 max-w-full rounded-control" />
          </div>
        ) : publicationQuery.isError ? (
          <Alert tone="warning">
            Could not verify publication readiness right now. You can keep this
            as a draft and submit from the property page.
          </Alert>
        ) : !publicationQuery.data.hostMarketplaceListed ? (
          <Alert tone="info">
            Your host workspace must be approved on the marketplace before you
            can submit properties. This property is saved as a draft and ready
            once your host account is approved.
          </Alert>
        ) : publicationQuery.data.readiness.ready ? (
          <Alert tone="success">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              <span>
                All marketplace requirements are met (
                {publicationQuery.data.inventory.roomTypeCount} room type,{" "}
                {publicationQuery.data.inventory.roomCount} room).
              </span>
            </span>
          </Alert>
        ) : (
          <div className="rounded-control border border-line bg-canvas/50 p-4">
            <p className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Remaining checklist items
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-muted">
              {publicationQuery.data.readiness.issues.map((issue) => (
                <li key={issue} className="flex items-start gap-2">
                  <Circle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>{issue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
