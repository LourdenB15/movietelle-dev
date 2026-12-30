"use client";

import { formatAccessPolicySummary } from "@/components/properties/access-policy-summary";
import {
  PropertyCreateReviewStep,
  PropertyCreateRoomStep,
} from "@/components/properties/property-create-steps";
import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { AmenityChipGroup } from "@/components/ui/amenity-chip-group";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Select, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { useToast } from "@/components/ui/toast";
import type { Property, Room } from "@/controllers/domain-types";
import { submitPropertyPublication } from "@/controllers/property-publication-controller";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import { isStrictInternationalPhone, isStrictPersonName } from "@/lib/phone";
import { slugifyName, uniqueSlug } from "@/lib/slug";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Plus, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

type WizardStep = "property" | "room" | "review";

const PROPERTY_AMENITY_OPTIONS = [
  "Wi-Fi",
  "Air conditioning",
  "Self check-in",
  "Workspace",
  "Kitchenette",
  "Balcony",
  "Parking",
] as const;

type SectionId = "identity" | "operations" | "access";

const DEFAULT_PROPERTY_ACCENT = "#5c1a26";

const propertyCreateSchema = z.object({
  name: z.string().trim().min(2, "Enter a property name."),
  city: z.string().trim().min(1, "Select a city."),
  province: z.string().trim().min(1, "Select a province / region."),
  address: z.string().trim().min(4, "Enter the street address."),
  description: z.string().trim().min(1, "Add a guest-facing description."),
  amenities: z
    .array(z.string())
    .min(1, "Select at least one amenity.")
    .default([]),
  managerName: z
    .string()
    .trim()
    .min(2, "Enter the manager's name.")
    .refine(isStrictPersonName, "Enter a valid name using letters only."),
  managerPhone: z
    .string()
    .trim()
    .refine(
      isStrictInternationalPhone,
      "Use country code + digits (e.g. +63 917 555 0101 or +1 415 555 0199).",
    ),
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:MM format."),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:MM format."),
  houseRules: z.string().trim().optional().default(""),
  requireRegistrationSubmitted: z.boolean(),
  requireIdentityReviewed: z.boolean(),
  requirePaymentCleared: z.boolean(),
  hoursBeforeArrival: z
    .number({ error: "Enter a number of hours." })
    .int("Use whole hours.")
    .min(0, "Use zero or more hours.")
    .max(168, "Use 168 hours or fewer."),
});

type PropertyCreateInput = z.input<typeof propertyCreateSchema>;
type PropertyCreateValues = z.output<typeof propertyCreateSchema>;

const defaultValues: PropertyCreateValues = {
  name: "",
  city: "",
  province: "",
  address: "",
  description: "",
  amenities: ["Wi-Fi", "Air conditioning", "Self check-in"],
  managerName: "",
  managerPhone: "",
  checkInTime: "15:00",
  checkOutTime: "11:00",
  houseRules: "No smoking indoors\nQuiet hours after 22:00",
  requireRegistrationSubmitted: true,
  requireIdentityReviewed: true,
  requirePaymentCleared: true,
  hoursBeforeArrival: 24,
};

export function PropertyCreateDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data, upsertProperty, refreshSnapshotFromApi } = useAppData();
  const { toast } = useToast();
  const router = useRouter();
  const deskHref = useHostDeskHref();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<WizardStep>("property");
  const [createdProperty, setCreatedProperty] = useState<Property | null>(null);
  const [createdRoom, setCreatedRoom] = useState<Room | null>(null);
  const [roomSubmitting, setRoomSubmitting] = useState(false);
  const [canSubmitReview, setCanSubmitReview] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>("identity");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<SectionId, HTMLElement | null>>({
    identity: null,
    operations: null,
    access: null,
  });

  const usedSlugs = useMemo(
    () => new Set(data.properties.map((property) => property.slug)),
    [data.properties],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PropertyCreateInput, unknown, PropertyCreateValues>({
    resolver: zodResolver(propertyCreateSchema),
    mode: "onBlur",
    defaultValues,
  });

  useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, reset]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!open || step !== "property" || !container) {
      return;
    }

    const orderedIds: SectionId[] = ["identity", "operations", "access"];
    const updateActiveSection = () => {
      if (container.scrollTop <= 8) {
        setActiveSection("identity");
        return;
      }
      if (
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - 8
      ) {
        setActiveSection("access");
        return;
      }
      const containerTop = container.getBoundingClientRect().top;
      let current: SectionId = "identity";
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
  }, [open, step]);

  const [
    rawName,
    rawCity,
    rawAddress,
    rawDescription,
    rawAmenities,
    rawManagerName,
    rawManagerPhone,
    rawReqReg,
    rawReqId,
    rawReqPay,
    rawHours,
  ] = useWatch({
    control,
    name: [
      "name",
      "city",
      "address",
      "description",
      "amenities",
      "managerName",
      "managerPhone",
      "requireRegistrationSubmitted",
      "requireIdentityReviewed",
      "requirePaymentCleared",
      "hoursBeforeArrival",
    ],
  });

  const watchedName = rawName ?? "";
  const watchedCity = rawCity ?? "";
  const watchedAddress = rawAddress ?? "";
  const watchedDescription = rawDescription ?? "";
  const watchedAmenities = rawAmenities ?? [];
  const watchedManagerName = rawManagerName ?? "";
  const watchedManagerPhone = rawManagerPhone ?? "";
  const watchedReqReg = rawReqReg ?? true;
  const watchedReqId = rawReqId ?? true;
  const watchedReqPay = rawReqPay ?? true;
  const watchedHours = rawHours ?? 24;

  const identityMissingFields = [
    watchedName.trim().length < 2 ? "Name" : null,
    watchedCity.trim().length < 2 ? "city" : null,
    watchedAddress.trim().length < 4 ? "address" : null,
    watchedDescription.trim().length < 1 ? "description" : null,
    watchedAmenities.length < 1 ? "amenities" : null,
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
  const phoneValid = isStrictInternationalPhone(watchedManagerPhone);
  const operationsMissingCount =
    (watchedManagerName.trim().length < 2 ? 1 : 0) + (phoneValid ? 0 : 1);
  const operationsStatusLabel =
    watchedManagerName.trim().length < 2 && !phoneValid
      ? "Manager & phone required"
      : watchedManagerName.trim().length < 2
        ? "Manager name required"
        : !phoneValid
          ? "Valid phone required"
          : null;

  const scrollToSection = (sectionId: SectionId) => {
    setActiveSection(sectionId);
    sectionRefs.current[sectionId]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const finishToPropertyDetail = useCallback(
    (propertyId: string) => {
      reset(defaultValues);
      setStep("property");
      setCreatedProperty(null);
      setCreatedRoom(null);
      setCanSubmitReview(false);
      onClose();
      router.push(
        deskHref(`/admin/properties/${encodeURIComponent(propertyId)}`),
      );
    },
    [deskHref, onClose, reset, router],
  );

  const requestClose = () => {
    if (
      confirmDiscardOpen ||
      isSubmitting ||
      roomSubmitting ||
      submittingReview
    ) {
      return;
    }
    if (createdProperty) {
      finishToPropertyDetail(createdProperty.id);
      return;
    }
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    const id = crypto.randomUUID();
    const baseSlug = slugifyName(values.name);
    const slug = uniqueSlug(baseSlug, usedSlugs);
    const accessId = crypto.randomUUID();
    try {
      const property: Property = {
        id,
        slug,
        name: values.name.trim(),
        city: values.city.trim(),
        province: values.province.trim(),
        address: values.address.trim(),
        description: values.description.trim(),
        accent: DEFAULT_PROPERTY_ACCENT,
        photos: [],
        amenities: values.amenities,
        houseRules: values.houseRules
          .split("\n")
          .map((rule) => rule.trim())
          .filter(Boolean),
        checkInTime: values.checkInTime,
        checkOutTime: values.checkOutTime,
        managerName: values.managerName.trim(),
        managerPhone: values.managerPhone.trim(),
        accessInstructions: [
          {
            id: accessId,
            type: "instructions",
            label: "Arrival",
            details:
              "Contact the property manager when you arrive. Update these steps on the property detail page.",
          },
        ],
        releaseConditions: {
          requireRegistrationSubmitted: values.requireRegistrationSubmitted,
          requireIdentityReviewed: values.requireIdentityReviewed,
          requirePaymentCleared: values.requirePaymentCleared,
          hoursBeforeArrival: values.hoursBeforeArrival,
        },
      };
      await upsertProperty(property);
      toast.success("Property saved", {
        description: `Now add your first room for ${property.name}.`,
      });
      setCreatedProperty(property);
      setStep("room");
    } catch (error) {
      toast.error("Could not create property", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  const handleSubmitForReview = async () => {
    if (!createdProperty) {
      return;
    }
    setSubmittingReview(true);
    try {
      await submitPropertyPublication(createdProperty.id);
      await queryClient.invalidateQueries({
        queryKey: ["property-publication", createdProperty.id],
      });
      void refreshSnapshotFromApi().catch(() => {});
      toast.success("Submitted for review", {
        description: `${createdProperty.name} is now in platform review.`,
      });
      finishToPropertyDetail(createdProperty.id);
    } catch (error) {
      toast.error("Could not submit for review", {
        description: userFacingError(
          error,
          "You can submit from the property detail page.",
        ),
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const navItems: {
    id: SectionId;
    label: string;
    mobileLabel: string;
    meta: string;
    complete?: boolean;
  }[] = [
    {
      id: "identity",
      label: "Identity & location",
      mobileLabel: "Identity",
      meta: identityComplete ? "Done" : `${identityMissingCount} req`,
      complete: identityComplete,
    },
    {
      id: "operations",
      label: "Operations & contact",
      mobileLabel: "Operations",
      meta:
        operationsMissingCount === 0 ? "Done" : `${operationsMissingCount} req`,
      complete: operationsMissingCount === 0,
    },
    {
      id: "access",
      label: "Access release",
      mobileLabel: "Access release",
      meta: `${Number.isFinite(watchedHours) ? watchedHours : 0}h`,
    },
  ];

  const dialogTitle =
    step === "property"
      ? "Add property"
      : step === "room"
        ? "Add first room"
        : "Submit for review";
  const dialogDescription =
    step === "property"
      ? "Start with essentials; optional details and photos can be refined later."
      : step === "room"
        ? `Add at least one room to ${createdProperty?.name ?? "your property"} to unlock marketplace submission.`
        : "Confirm your new property and room, then submit for marketplace approval.";

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title={dialogTitle}
        titleClassName="font-heading text-xl font-normal"
        headerMeta={
          step !== "review" ? (
            <span className="text-[11px] text-muted">
              Required fields marked with <span className="text-danger">*</span>
            </span>
          ) : undefined
        }
        description={dialogDescription}
        size="xl"
        bodyClassName="flex flex-col overflow-hidden p-0"
        footer={
          step === "property" ? (
            <>
              <Button variant="secondary" size="sm" onClick={requestClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="property-create-form"
                variant="primary"
                size="sm"
                loading={isSubmitting}
              >
                {isSubmitting ? "Saving…" : "Save & add first room"}
                {!isSubmitting ? (
                  <ArrowRight className="size-3.5" aria-hidden />
                ) : null}
              </Button>
            </>
          ) : step === "room" ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={roomSubmitting}
                onClick={() => {
                  if (createdProperty) {
                    finishToPropertyDetail(createdProperty.id);
                  }
                }}
              >
                Skip for now
              </Button>
              <Button
                type="submit"
                form="property-create-room-form"
                variant="primary"
                size="sm"
                loading={roomSubmitting}
              >
                {roomSubmitting ? "Saving…" : "Save room & continue"}
                {!roomSubmitting ? (
                  <Plus className="size-3.5" aria-hidden />
                ) : null}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={submittingReview}
                onClick={() => {
                  if (createdProperty) {
                    finishToPropertyDetail(createdProperty.id);
                  }
                }}
              >
                Keep as draft
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={submittingReview}
                disabled={!canSubmitReview}
                onClick={() => void handleSubmitForReview()}
              >
                {submittingReview ? "Submitting…" : "Submit for review"}
                {!submittingReview ? (
                  <Send className="size-3.5" aria-hidden />
                ) : null}
              </Button>
            </>
          )
        }
      >
        <div
          aria-label="Property creation steps"
          className="flex shrink-0 items-center gap-2 border-b border-line bg-canvas/60 px-5 py-2.5 text-xs sm:px-6"
        >
          {(
            [
              { id: "property", number: 1, label: "Property" },
              { id: "room", number: 2, label: "First room" },
              { id: "review", number: 3, label: "Submit for review" },
            ] as const
          ).map((item, index) => {
            const done =
              (item.id === "property" && Boolean(createdProperty)) ||
              (item.id === "room" && Boolean(createdRoom));
            const current = step === item.id;
            return (
              <div key={item.id} className="flex items-center gap-2">
                {index > 0 ? (
                  <span className="h-px w-4 bg-line sm:w-6" aria-hidden />
                ) : null}
                <span
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1.5 font-medium",
                    done
                      ? "text-success"
                      : current
                        ? "text-primary"
                        : "text-muted",
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                  ) : (
                    <span
                      className={cn(
                        "inline-flex size-4 items-center justify-center rounded-full font-mono text-[10px]",
                        current
                          ? "bg-primary text-white"
                          : "border border-line text-muted",
                      )}
                    >
                      {item.number}
                    </span>
                  )}
                  <span>{item.label}</span>
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          {step === "room" && createdProperty ? (
            <PropertyCreateRoomStep
              property={createdProperty}
              onCreated={(room) => {
                setCreatedRoom(room);
                setStep("review");
              }}
              onSubmittingChange={setRoomSubmitting}
            />
          ) : step === "review" && createdProperty && createdRoom ? (
            <PropertyCreateReviewStep
              property={createdProperty}
              room={createdRoom}
              onCanSubmitChange={setCanSubmitReview}
            />
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-canvas/50 px-4 py-2 md:hidden">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={
                      activeSection === item.id ? "step" : undefined
                    }
                    onClick={() => scrollToSection(item.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
                      activeSection === item.id
                        ? "bg-primary/10 text-primary"
                        : "text-muted hover:text-ink",
                    )}
                  >
                    {item.complete ? (
                      <CheckCircle2
                        className="size-3 text-success"
                        aria-hidden
                      />
                    ) : null}
                    {item.mobileLabel}
                  </button>
                ))}
              </div>

              <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-line bg-canvas/40 p-3 md:flex">
                <nav aria-label="Form sections" className="space-y-1">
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
                            <CheckCircle2
                              className="size-3 shrink-0"
                              aria-hidden
                            />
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
                  id="property-create-form"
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
                        Identity &amp; location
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

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Property name"
                        htmlFor="create-property-name"
                        required
                        error={errors.name?.message}
                        className="sm:col-span-2"
                      >
                        <Input
                          id="create-property-name"
                          placeholder="Casa Solis Intramuros"
                          invalid={Boolean(errors.name)}
                          valid={watchedName.trim().length >= 2}
                          {...register("name")}
                        />
                      </Field>
                      <Field
                        label="City"
                        htmlFor="create-property-city"
                        required
                        error={errors.city?.message}
                      >
                        <Select
                          id="create-property-city"
                          invalid={Boolean(errors.city)}
                          {...register("city")}
                        >
                          <option value="">Select city</option>
                          <option value="Cebu City">Cebu City</option>
                          <option value="Mandaue City">Mandaue City</option>
                          <option value="Lapu-Lapu City">Lapu-Lapu City</option>
                        </Select>
                      </Field>
                      <Field
                        label="Province / region"
                        htmlFor="create-property-province"
                        required
                        error={errors.province?.message}
                      >
                        <Select
                          id="create-property-province"
                          invalid={Boolean(errors.province)}
                          {...register("province")}
                        >
                          <option value="">Select province / region</option>
                          <option value="Cebu">Cebu</option>
                        </Select>
                      </Field>
                      <Field
                        label="Address"
                        htmlFor="create-property-address"
                        required
                        error={errors.address?.message}
                        className="sm:col-span-2"
                      >
                        <Input
                          id="create-property-address"
                          placeholder="148 General Luna St, Intramuros"
                          invalid={Boolean(errors.address)}
                          valid={watchedAddress.trim().length >= 4}
                          {...register("address")}
                        />
                      </Field>
                    </div>

                    <Field
                      label="Amenities"
                      required
                      hint="Select at least one"
                      error={errors.amenities?.message}
                    >
                      <Controller
                        control={control}
                        name="amenities"
                        render={({ field }) => (
                          <AmenityChipGroup
                            options={PROPERTY_AMENITY_OPTIONS}
                            selected={field.value ?? []}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </Field>

                    <Field
                      label="Description"
                      htmlFor="create-property-description"
                      required
                      error={errors.description?.message}
                    >
                      <Textarea
                        id="create-property-description"
                        className="min-h-20"
                        placeholder="Boutique heritage suites inside historic Intramuros."
                        invalid={Boolean(errors.description)}
                        {...register("description")}
                      />
                    </Field>
                  </section>

                  <section
                    ref={(node) => {
                      sectionRefs.current.operations = node;
                    }}
                    data-section-id="operations"
                    className="space-y-4 px-5 py-5 sm:px-6"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                        Operations &amp; contact
                      </h3>
                      {operationsStatusLabel ? (
                        <span className="text-[11px] font-medium text-warning">
                          {operationsStatusLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                          <CheckCircle2 className="size-3.5" aria-hidden />
                          Complete
                        </span>
                      )}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Manager name"
                        htmlFor="create-property-manager"
                        required
                        error={errors.managerName?.message}
                      >
                        <Input
                          id="create-property-manager"
                          placeholder="Elena Ramos"
                          invalid={Boolean(errors.managerName)}
                          valid={
                            watchedManagerName.trim().length >= 2 &&
                            isStrictPersonName(watchedManagerName)
                          }
                          {...register("managerName")}
                        />
                      </Field>
                      <Field
                        label="Manager phone"
                        htmlFor="create-property-phone"
                        required
                        error={errors.managerPhone?.message}
                      >
                        <Controller
                          control={control}
                          name="managerPhone"
                          render={({ field }) => (
                            <PhoneInput
                              id="create-property-phone"
                              value={field.value}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              invalid={Boolean(errors.managerPhone)}
                            />
                          )}
                        />
                      </Field>
                      <Field
                        label="Check-in time"
                        htmlFor="create-property-checkin"
                        error={errors.checkInTime?.message}
                      >
                        <Input
                          id="create-property-checkin"
                          type="time"
                          invalid={Boolean(errors.checkInTime)}
                          {...register("checkInTime")}
                        />
                      </Field>
                      <Field
                        label="Check-out time"
                        htmlFor="create-property-checkout"
                        error={errors.checkOutTime?.message}
                      >
                        <Input
                          id="create-property-checkout"
                          type="time"
                          invalid={Boolean(errors.checkOutTime)}
                          {...register("checkOutTime")}
                        />
                      </Field>
                    </div>

                    <Field
                      label="House rules"
                      htmlFor="create-property-rules"
                      hint="Optional · one rule per line"
                      error={errors.houseRules?.message}
                    >
                      <Textarea
                        id="create-property-rules"
                        className="min-h-24"
                        invalid={Boolean(errors.houseRules)}
                        {...register("houseRules")}
                      />
                    </Field>
                  </section>

                  <section
                    ref={(node) => {
                      sectionRefs.current.access = node;
                    }}
                    data-section-id="access"
                    className="space-y-4 px-5 py-5 sm:px-6"
                  >
                    <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      Access release conditions
                    </h3>

                    <Alert tone="info" className="text-xs leading-5">
                      {formatAccessPolicySummary({
                        requireRegistrationSubmitted: watchedReqReg,
                        requireIdentityReviewed: watchedReqId,
                        requirePaymentCleared: watchedReqPay,
                        hoursBeforeArrival: watchedHours,
                      })}
                    </Alert>

                    <div className="space-y-3.5 rounded-control border border-line bg-canvas/40 p-4">
                      <Switch
                        label="Require submitted registration"
                        {...register("requireRegistrationSubmitted")}
                      />
                      <Switch
                        label="Require staff ID review"
                        {...register("requireIdentityReviewed")}
                      />
                      <Switch
                        label="Require cleared payment"
                        {...register("requirePaymentCleared")}
                      />
                      <Field
                        label="Hours before arrival"
                        htmlFor="create-property-hours"
                        error={errors.hoursBeforeArrival?.message}
                      >
                        <Input
                          id="create-property-hours"
                          type="number"
                          min={0}
                          max={168}
                          className="w-32 tabular-nums"
                          invalid={Boolean(errors.hoursBeforeArrival)}
                          {...register("hoursBeforeArrival", {
                            valueAsNumber: true,
                          })}
                        />
                      </Field>
                    </div>
                  </section>
                </form>
              </div>
            </>
          )}
        </div>
      </Dialog>

      <ConfirmationDialog
        open={open && confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          reset(defaultValues);
          onClose();
        }}
        title="Discard unsaved property?"
        description="You have started filling out this property listing. Closing now will discard your changes."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
      >
        <p className="text-xs leading-5 text-muted">
          Any details entered in this form will not be saved.
        </p>
      </ConfirmationDialog>
    </>
  );
}
