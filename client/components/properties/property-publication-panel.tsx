"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import {
  fetchPropertyPublication,
  resubmitPropertyPublication,
  submitPropertyPublication,
} from "@/controllers/property-publication-controller";

function statusTone(
  status: string,
): "neutral" | "primary" | "success" | "danger" {
  if (status === "approved") {
    return "success";
  }
  if (status === "pending") {
    return "primary";
  }
  if (status === "rejected") {
    return "danger";
  }
  return "neutral";
}

function statusLabel(status: string): string {
  switch (status) {
    case "approved":
      return "Published";
    case "pending":
      return "In review";
    case "rejected":
      return "Not approved";
    default:
      return "Draft";
  }
}

export function PropertyPublicationPanel({
  propertyId,
  onEditProperty,
  onAddRoom,
}: {
  propertyId: string;
  onEditProperty?: () => void;
  onAddRoom?: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { refreshSnapshotFromApi } = useAppData();
  const { isAdminOrOwner } = useActiveOrganizationRole();
  const deskHref = useHostDeskHref();
  const query = useQuery({
    queryKey: ["property-publication", propertyId],
    queryFn: () => fetchPropertyPublication(propertyId),
  });

  const submitMutation = useMutation({
    mutationFn: () => submitPropertyPublication(propertyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["property-publication", propertyId],
      });
      void refreshSnapshotFromApi().catch(() => {});
      toast.success("Submitted for review", {
        description: "Platform administrators will review this property.",
      });
    },
    onError: (error) => {
      toast.error("Could not submit", {
        description: userFacingError(error, "Fix the checklist and try again."),
      });
    },
  });

  const resubmitMutation = useMutation({
    mutationFn: () => resubmitPropertyPublication(propertyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["property-publication", propertyId],
      });
      void refreshSnapshotFromApi().catch(() => {});
      toast.success("Resubmitted for review");
    },
    onError: (error) => {
      toast.error("Could not resubmit", {
        description: userFacingError(error, "Try again."),
      });
    },
  });

  if (query.isPending) {
    return (
      <section
        aria-busy="true"
        aria-label="Loading publication status"
        className="border-b border-line bg-surface px-6 py-5 sm:px-7"
      >
        <Skeleton className="h-4 w-44 rounded-control" />
        <Skeleton className="mt-2 h-3 w-80 max-w-full rounded-control" />
      </section>
    );
  }

  if (query.isError) {
    return (
      <section className="border-b border-line bg-surface px-6 py-5 sm:px-7">
        <ListErrorState
          title="Publication status unavailable"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </section>
    );
  }

  const data = query.data;
  const issues = data.readiness.issues;
  const pendingAction = submitMutation.isPending || resubmitMutation.isPending;

  return (
    <section
      aria-label="Marketplace publication"
      className="border-b border-line bg-surface px-6 py-5 sm:px-7"
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-heading text-lg font-normal text-ink">
                Marketplace publication
              </h2>
              <Badge variant="flat" tone={statusTone(data.listingStatus)}>
                {statusLabel(data.listingStatus)}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Approved properties appear on Explore, marketplace search, your
              storefront, and public booking.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            {isAdminOrOwner &&
            data.listingStatus === "draft" &&
            data.hostMarketplaceListed ? (
              <Button
                type="button"
                size="sm"
                loading={pendingAction}
                disabled={!data.readiness.ready}
                onClick={() => submitMutation.mutate()}
              >
                Submit for review
              </Button>
            ) : null}
            {isAdminOrOwner &&
            data.listingStatus === "rejected" &&
            data.hostMarketplaceListed ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={pendingAction}
                disabled={!data.readiness.ready}
                onClick={() => resubmitMutation.mutate()}
              >
                Resubmit for review
              </Button>
            ) : null}
          </div>
        </div>

        {!data.hostMarketplaceListed ? (
          <Alert tone="info">
            Your host workspace must be approved on the marketplace before you
            can submit properties. Check the dashboard banner for host review
            status.
          </Alert>
        ) : null}

        {data.listingStatus === "approved" ? (
          <Alert tone="success">
            This property is live for guests. Updates to rooms and rates apply
            immediately; major policy changes may require another review later.
          </Alert>
        ) : null}

        {data.listingStatus === "pending" ? (
          <Alert tone="info">
            This property is in platform review. You can keep editing inventory
            while you wait.
          </Alert>
        ) : null}

        {data.listingStatus === "rejected" && data.listingReviewNote ? (
          <Alert tone="danger">Review feedback: {data.listingReviewNote}</Alert>
        ) : null}

        {!data.readiness.ready ? (
          <div className="border-t border-line pt-3">
            <p className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Before you can submit
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-muted">
              {issues.map((issue) => {
                const isRoomIssue = /room/i.test(issue);
                return (
                  <li
                    key={issue}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="flex items-start gap-2">
                      <Circle
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                      />
                      <span>{issue}</span>
                    </span>
                    {isAdminOrOwner && isRoomIssue ? (
                      onAddRoom ? (
                        <button
                          type="button"
                          onClick={onAddRoom}
                          className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Add room
                          <ArrowRight className="size-3" aria-hidden />
                        </button>
                      ) : (
                        <Link
                          href={`${deskHref("/rooms")}?addRoom=1&propertyId=${encodeURIComponent(propertyId)}`}
                          className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Add room
                          <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      )
                    ) : isAdminOrOwner && onEditProperty ? (
                      <button
                        type="button"
                        onClick={onEditProperty}
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Edit property
                        <ArrowRight className="size-3" aria-hidden />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-xs font-medium text-success">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            <span>
              Catalog checklist complete ({data.inventory.roomTypeCount} room
              types, {data.inventory.roomCount} rooms).
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
