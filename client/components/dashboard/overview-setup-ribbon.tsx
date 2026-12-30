"use client";

import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useWorkspaceMembership } from "@/hooks/use-workspace-membership";
import { useAppData } from "@/components/providers/app-data-provider";
import { Button, buttonStyles } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronUp, Circle, Clock, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  fetchHostListingSummary,
  resubmitHostListing,
} from "@/controllers/host-organization-controller";

function listingLiveDismissKey(slug: string) {
  return `movietelle:listing-live-banner:${slug}`;
}

function setupRibbonDismissKey(slug: string) {
  return `movietelle:setup-ribbon-dismissed:${slug}`;
}

type StepState = "done" | "in_review" | "current" | "upcoming";

interface SetupStep {
  number: string;
  title: string;
  description: string;
  state: StepState;
  statusLabel: string;
  actionLabel?: string;
  actionHref?: string;
}

export function OverviewSetupRibbon() {
  const { toast } = useToast();
  const { data } = useAppData();
  const deskHref = useHostDeskHref();
  const queryClient = useQueryClient();
  const { membership } = useWorkspaceMembership();
  const { isAdminOrOwner } = useActiveOrganizationRole();

  const listingQuery = useQuery({
    queryKey: ["host-listing-summary"],
    queryFn: fetchHostListingSummary,
    enabled: Boolean(membership),
  });

  const resubmit = useMutation({
    mutationFn: resubmitHostListing,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["host-listing-summary"],
      });
    },
    onError: (error) => {
      toast.error("Could not resubmit listing", {
        description: userFacingError(error, "Try again shortly."),
      });
    },
  });

  const [expanded, setExpanded] = useState(false);
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [liveDismissed, setLiveDismissed] = useState(false);

  const hasProperty = data.properties.length > 0;
  const hasRooms = data.rooms.length > 0;
  const approvedProperties = data.properties.filter(
    (property) => property.listingStatus === "approved",
  ).length;
  const pendingProperties = data.properties.filter(
    (property) => property.listingStatus === "pending",
  ).length;

  const listing = listingQuery.isSuccess ? listingQuery.data : null;
  const listingStatus = listing?.listingStatus;
  const marketplaceListed = Boolean(listing?.marketplaceListed);
  const slug = membership?.slug ?? "";

  const isRejected = listingStatus === "rejected";
  const orgListingPending = listingStatus === "pending";

  const step1Done = hasProperty;
  const step2Done = step1Done && hasRooms;
  const step3Approved =
    step2Done &&
    listingStatus === "approved" &&
    (approvedProperties > 0 || marketplaceListed);
  const step3InReview =
    step2Done && !step3Approved && (pendingProperties > 0 || orgListingPending);
  const step4Done = step3Approved;

  const completedSteps = [
    step1Done,
    step2Done,
    step3Approved || step3InReview,
    step4Done,
  ].filter(Boolean).length;

  const storefrontHref = slug ? `/hosts/${encodeURIComponent(slug)}` : null;

  const firstProperty = data.properties[0];
  const roomsSetupHref =
    firstProperty && hasProperty
      ? deskHref(`/admin/properties/${encodeURIComponent(firstProperty.id)}`)
      : deskHref("/rooms");

  if (isRejected) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-danger/25 border-l-2 border-l-danger bg-danger/8 px-4 py-2.5 text-xs text-ink sm:px-6"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="shrink-0 rounded-control border border-danger/25 bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-danger">
            Action needed
          </span>
          <p className="min-w-0 break-words text-ink">
            Marketplace listing was not approved
            {listing?.listingReviewNote
              ? `: ${listing.listingReviewNote}`
              : "."}{" "}
            Update your catalog, then request another review.
          </p>
        </div>
        {isAdminOrOwner ? (
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={deskHref("/admin/properties")}
              className="text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              Edit catalog
            </Link>
            <Button
              type="button"
              size="sm"
              variant="primary"
              loading={resubmit.isPending}
              onClick={() => resubmit.mutate()}
              className="h-7 rounded-control px-3 text-xs"
            >
              Resubmit for review
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (completedSteps === 4) {
    if (!marketplaceListed || listingStatus !== "approved") {
      return null;
    }
    const dismissed =
      liveDismissed ||
      (typeof window !== "undefined" &&
        window.localStorage.getItem(listingLiveDismissKey(slug)) === "1");
    if (dismissed) {
      return null;
    }
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-success/8 px-4 py-2 text-xs text-ink sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="size-1.5 shrink-0 rounded-full bg-success"
            aria-hidden
          />
          <p className="truncate">
            Your host is live on the marketplace — guests can find you on
            Explore and book your properties.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {storefrontHref ? (
            <Link
              href={storefrontHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary hover:underline"
            >
              View storefront
            </Link>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss marketplace live notice"
            onClick={() => {
              window.localStorage.setItem(listingLiveDismissKey(slug), "1");
              setLiveDismissed(true);
            }}
            className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  const isDismissed =
    setupDismissed ||
    (typeof window !== "undefined" &&
      window.localStorage.getItem(setupRibbonDismissKey(slug)) ===
        String(completedSteps));
  if (isDismissed || completedSteps === 0) {
    return null;
  }

  const steps: SetupStep[] = [
    {
      number: "01",
      title: "Create a property",
      description:
        "Add the address, policies, and access rules guests see at checkout.",
      state: step1Done ? "done" : "current",
      statusLabel: step1Done ? "Done" : "Active",
    },
    {
      number: "02",
      title: "Add rooms & rates",
      description:
        "Link bookable room types with nightly pricing and guest capacity.",
      state: step2Done ? "done" : step1Done ? "current" : "upcoming",
      statusLabel: step2Done ? "Done" : "Requires step 01",
      actionLabel: !step2Done && step1Done ? "Add first room" : undefined,
      actionHref: !step2Done && step1Done ? roomsSetupHref : undefined,
    },
    {
      number: "03",
      title: "Submit for marketplace review",
      description: step3InReview
        ? "Catalog submitted and awaiting marketplace review — you can still edit properties and rates."
        : "Submit each catalog when the checklist is complete before guests can book.",
      state: step3Approved
        ? "done"
        : step3InReview
          ? "in_review"
          : step2Done
            ? "current"
            : "upcoming",
      statusLabel: step3Approved
        ? "Done"
        : step3InReview
          ? "In review"
          : "Pending rooms",
      actionLabel:
        step2Done && !step3InReview && !step3Approved
          ? "Submit catalog"
          : undefined,
      actionHref:
        step2Done && !step3InReview && !step3Approved
          ? deskHref("/admin/properties")
          : undefined,
    },
    {
      number: "04",
      title: "Preview your storefront",
      description:
        "After approval, open your host site and run through a test booking.",
      state: step4Done ? "done" : "upcoming",
      statusLabel: step4Done ? "Done" : "After approval",
    },
  ];

  const primaryAction =
    completedSteps === 1
      ? { label: "Add first room", href: roomsSetupHref }
      : completedSteps === 2
        ? { label: "Submit catalog", href: deskHref("/admin/properties") }
        : null;

  const prefixLabel = step3InReview ? "In review:" : "Next step:";
  const summaryText =
    completedSteps === 1
      ? orgListingPending
        ? `Add rooms and nightly rates for ${firstProperty?.name ?? "your property"} — host listing is in review.`
        : `Add rooms and nightly rates for ${firstProperty?.name ?? "your property"} to make it bookable.`
      : completedSteps === 2
        ? `Submit ${firstProperty?.name ?? "your catalog"} for marketplace review — you can still edit properties and rates.`
        : "Your marketplace listing is in review — you can still edit properties and rates while waiting for approval.";

  return (
    <div className="border-b border-line border-l-2 border-l-primary bg-mt-bg-alt/70">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="shrink-0 rounded-control border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-ink">
            {completedSteps} / 4
          </span>
          <p className="min-w-0 text-xs text-ink">
            <span className="font-semibold">{prefixLabel}</span>{" "}
            <span className="text-muted">{summaryText}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            {expanded ? "Hide steps" : "View all steps"}
            {expanded ? (
              <ChevronUp className="size-3.5" aria-hidden />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden />
            )}
          </button>

          {primaryAction && !expanded ? (
            <Link
              href={primaryAction.href}
              className={buttonStyles({
                variant: "primary",
                size: "sm",
                className: "h-7 rounded-control px-3 text-xs",
              })}
            >
              {primaryAction.label}
            </Link>
          ) : null}

          <button
            type="button"
            aria-label="Dismiss setup ribbon"
            onClick={() => {
              window.localStorage.setItem(
                setupRibbonDismissKey(slug),
                String(completedSteps),
              );
              setSetupDismissed(true);
            }}
            className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {expanded ? (
        <ol className="divide-y divide-line border-t border-line bg-surface">
          {steps.map((step) => {
            const Icon =
              step.state === "done"
                ? Check
                : step.state === "in_review"
                  ? Clock
                  : Circle;
            return (
              <li
                key={step.number}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6",
                  step.state === "current" && "bg-canvas/50",
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <Icon
                    className={cn(
                      "mt-0.5 size-3.5 shrink-0",
                      step.state === "done" && "text-success",
                      step.state === "in_review" && "text-warning",
                      step.state === "current" && "text-primary",
                      step.state === "upcoming" && "text-muted",
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "text-xs font-medium",
                        step.state === "done"
                          ? "text-muted line-through"
                          : "text-ink",
                      )}
                    >
                      <span className="mr-1.5 font-mono text-[11px] tabular-nums text-muted">
                        {step.number}
                      </span>
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {step.description}
                    </p>
                  </div>
                </div>
                {step.actionLabel && step.actionHref ? (
                  <Link
                    href={step.actionHref}
                    className={buttonStyles({
                      variant: "primary",
                      size: "sm",
                      className: "h-7 rounded-control px-2.5 text-xs",
                    })}
                  >
                    {step.actionLabel}
                  </Link>
                ) : (
                  <span
                    className={cn(
                      "font-mono text-[11px]",
                      step.state === "in_review"
                        ? "font-medium text-warning"
                        : "text-muted",
                    )}
                  >
                    {step.statusLabel}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
