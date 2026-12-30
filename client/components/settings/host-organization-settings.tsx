"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { formatOrganizationRole } from "@/lib/organization-role";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  fetchHostListingSummary,
  fetchHostOrganizationTeam,
  inviteHostOrganizationMember,
  patchHostOrganizationProfile,
  removeHostOrganizationMember,
  revokeHostOrganizationInvite,
  updateHostOrganizationMemberRole,
  type OrganizationMemberRole,
} from "@/controllers/host-organization-controller";
import { useWorkspaceMembership } from "@/hooks/use-workspace-membership";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters."),
  tagline: z.string().trim().max(240, "Keep the tagline under 240 characters."),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const inviteSchema = z.object({
  email: z.email("Enter a valid email."),
  role: z.enum(["staff", "admin", "owner"]),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

function roleBadgeTone(role: OrganizationMemberRole) {
  if (role === "owner") {
    return "success" as const;
  }
  if (role === "admin") {
    return "primary" as const;
  }
  return "neutral" as const;
}

function memberLabel(member: {
  displayName: string | null;
  email: string | null;
  userId: string;
}) {
  if (member.displayName) {
    return member.displayName;
  }
  if (member.email) {
    return member.email;
  }
  return `User ${member.userId.slice(0, 8)}…`;
}

function HostProfileSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { refreshSnapshotFromApi } = useAppData();
  const { membership, isPending: membershipPending } = useWorkspaceMembership();

  const listingQuery = useQuery({
    queryKey: ["host-listing-summary"],
    queryFn: fetchHostListingSummary,
    enabled: Boolean(membership),
  });

  const canEdit = membership?.role === "owner" || membership?.role === "admin";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    mode: "onBlur",
    defaultValues: { name: "", tagline: "" },
  });

  useEffect(() => {
    if (listingQuery.data) {
      reset({
        name: listingQuery.data.name,
        tagline: listingQuery.data.tagline ?? "",
      });
    }
  }, [listingQuery.data, reset]);

  const saveProfile = useMutation({
    mutationFn: patchHostOrganizationProfile,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["host-listing-summary"],
      });
      await queryClient.invalidateQueries({ queryKey: ["host-memberships"] });
      void refreshSnapshotFromApi().catch(() => {});
      toast.success("Host profile saved", {
        description: "Your storefront name and tagline were updated.",
      });
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await saveProfile.mutateAsync(values);
      reset({
        name: result.name,
        tagline: result.tagline,
      });
    } catch (error) {
      toast.error("Could not save host profile", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  if (listingQuery.isPending || membershipPending) {
    return (
      <section
        id="host-brand"
        aria-label="Host brand"
        className="scroll-mt-20 px-6 py-7 sm:px-8"
      >
        <div className="max-w-2xl space-y-4">
          <Skeleton className="h-3 w-28 rounded-control" />
          <Skeleton className="h-6 w-36 rounded-control" />
          <Skeleton className="h-32 w-full rounded-control" />
        </div>
      </section>
    );
  }

  if (listingQuery.isError) {
    return (
      <section
        id="host-brand"
        aria-label="Host brand"
        className="scroll-mt-20 px-6 py-7 sm:px-8"
      >
        <div className="max-w-2xl">
          <ListErrorState
            title="Host profile unavailable"
            error={listingQuery.error}
            fallbackDescription="Sign in with host access to edit your marketplace profile."
            onRetry={() => void listingQuery.refetch()}
          />
        </div>
      </section>
    );
  }

  const storefrontHref = membership
    ? `/hosts/${encodeURIComponent(membership.slug)}`
    : null;

  return (
    <section
      id="host-brand"
      aria-labelledby="host-brand-heading"
      className="scroll-mt-20 px-6 py-7 sm:px-8"
    >
      <div className="flex max-w-2xl flex-col gap-5">
        <div>
          <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            Marketplace &amp; storefront
          </p>
          <h2
            id="host-brand-heading"
            className="font-heading text-xl font-normal text-ink"
          >
            Host brand
          </h2>
          <p className="mt-1 text-xs text-muted">
            Public identity shown on Explore, your storefront, and booking
            confirmations.
          </p>
        </div>

        {!canEdit ? (
          <Alert tone="info">
            Only owners and admins can edit the host brand. Ask an owner if you
            need changes.
          </Alert>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <Field
            label="Host name"
            htmlFor="host-profile-name"
            required
            error={errors.name?.message}
            hint="Shown on Explore, your storefront, and booking confirmations."
          >
            <Input
              id="host-profile-name"
              invalid={Boolean(errors.name)}
              disabled={!canEdit}
              {...register("name")}
            />
          </Field>
          <Field
            label="Tagline"
            htmlFor="host-profile-tagline"
            error={errors.tagline?.message}
            hint="Optional short description for your public host page."
          >
            <Textarea
              id="host-profile-tagline"
              rows={2}
              invalid={Boolean(errors.tagline)}
              disabled={!canEdit}
              {...register("tagline")}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span>
              Public URL slug:{" "}
              <span className="font-mono font-medium text-ink">
                @{listingQuery.data.slug}
              </span>
            </span>
            {storefrontHref ? (
              <Link
                href={storefrontHref}
                className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open storefront
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            ) : null}
          </div>
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                loading={isSubmitting || saveProfile.isPending}
                disabled={!isDirty}
                className="text-xs"
              >
                Save host profile
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!isDirty || isSubmitting}
                className="text-xs"
                onClick={() =>
                  reset({
                    name: listingQuery.data.name,
                    tagline: listingQuery.data.tagline ?? "",
                  })
                }
              >
                Reset
              </Button>
            </div>
          ) : null}
        </form>
      </div>
    </section>
  );
}

function HostTeamSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { membership, isPending: membershipPending } = useWorkspaceMembership();
  const { data: session } = authClient.useSession();
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<{
    userId: string;
    label: string;
  } | null>(null);
  const [inviteToRevoke, setInviteToRevoke] = useState<{
    id: string;
    email: string;
  } | null>(null);

  const teamQuery = useQuery({
    queryKey: ["host-organization-team"],
    queryFn: fetchHostOrganizationTeam,
    enabled: Boolean(membership),
  });

  const myRole = membership?.role as OrganizationMemberRole | undefined;
  const canManageTeam = myRole === "owner" || myRole === "admin";
  const canAssignOwner = myRole === "owner";
  const canManageTargetRole = (targetRole: OrganizationMemberRole) =>
    myRole === "owner" || (myRole === "admin" && targetRole === "staff");

  const inviteForm = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", role: "admin" },
  });

  const invalidateTeam = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["host-organization-team"],
    });
  };

  const inviteMutation = useMutation({
    mutationFn: inviteHostOrganizationMember,
    onSuccess: async () => {
      inviteForm.reset({ email: "", role: "admin" });
      await invalidateTeam();
      toast.success("Invite sent", {
        description:
          "They will join this workspace after signing in with that email.",
      });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({
      userId,
      role,
    }: {
      userId: string;
      role: OrganizationMemberRole;
    }) => updateHostOrganizationMemberRole(userId, role),
    onSuccess: async () => {
      await invalidateTeam();
      toast.success("Role updated");
    },
  });

  const removeMutation = useMutation({
    mutationFn: removeHostOrganizationMember,
    onSuccess: async () => {
      setRemovingUserId(null);
      await invalidateTeam();
      toast.success("Team member removed");
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: revokeHostOrganizationInvite,
    onSuccess: async () => {
      await invalidateTeam();
      toast.success("Invite cancelled");
    },
  });

  const roleOptions = useMemo(() => {
    const options: OrganizationMemberRole[] = ["admin"];
    if (canAssignOwner) {
      options.push("owner");
    }
    return options;
  }, [canAssignOwner]);

  const onInvite = inviteForm.handleSubmit(async (values) => {
    try {
      await inviteMutation.mutateAsync(values);
    } catch (error) {
      toast.error("Could not send invite", {
        description: userFacingError(error, "Check the email and try again."),
      });
    }
  });

  if (teamQuery.isPending || membershipPending) {
    return (
      <section
        id="team-access"
        aria-label="Team access"
        className="scroll-mt-20 px-6 py-7 sm:px-8"
      >
        <div className="max-w-2xl space-y-4">
          <Skeleton className="h-3 w-24 rounded-control" />
          <Skeleton className="h-6 w-36 rounded-control" />
          <Skeleton className="h-32 w-full rounded-control" />
        </div>
      </section>
    );
  }

  if (teamQuery.isError) {
    return (
      <section
        id="team-access"
        aria-label="Team access"
        className="scroll-mt-20 px-6 py-7 sm:px-8"
      >
        <div className="max-w-2xl">
          <ListErrorState
            title="Team list unavailable"
            error={teamQuery.error}
            fallbackDescription="You need staff access or higher to view teammates."
            onRetry={() => void teamQuery.refetch()}
          />
        </div>
      </section>
    );
  }

  const { members, pendingInvites } = teamQuery.data;
  const sessionUser = session?.user as
    | { id?: string; email?: string }
    | undefined;
  const sessionUserId = sessionUser?.id;
  const sessionEmail = sessionUser?.email?.trim().toLowerCase() ?? "";

  return (
    <section
      id="team-access"
      aria-labelledby="team-access-heading"
      className="scroll-mt-20 px-6 py-7 sm:px-8"
    >
      <div className="flex max-w-2xl flex-col gap-5">
        <div>
          <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            Host workspace
          </p>
          <h2
            id="team-access-heading"
            className="font-heading text-xl font-normal text-ink"
          >
            Team access
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Invite colleagues to operate reservations, rooms, and check-in for
            this host. Invites attach when someone signs in with the invited
            email.
          </p>
        </div>

        {canManageTeam ? (
          <form
            onSubmit={onInvite}
            noValidate
            className="grid gap-3 rounded-control border border-line bg-canvas/50 p-4 sm:grid-cols-[1fr_auto_auto]"
          >
            <Field
              label="Email"
              htmlFor="team-invite-email"
              required
              error={inviteForm.formState.errors.email?.message}
            >
              <Input
                id="team-invite-email"
                type="email"
                autoComplete="email"
                invalid={Boolean(inviteForm.formState.errors.email)}
                {...inviteForm.register("email")}
              />
            </Field>
            <Field
              label="Role"
              htmlFor="team-invite-role"
              required
              error={inviteForm.formState.errors.role?.message}
            >
              <Select id="team-invite-role" {...inviteForm.register("role")}>
                {roleOptions.map((role) => (
                  <option key={role} value={role}>
                    {formatOrganizationRole(role)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                loading={inviteMutation.isPending}
                className="h-9 w-full text-xs sm:w-auto"
              >
                <Mail className="size-3.5" aria-hidden />
                Send invite
              </Button>
            </div>
          </form>
        ) : (
          <Alert tone="info">
            Only hosts and managers can invite teammates or change roles.
          </Alert>
        )}

        {members.length === 0 ? (
          <EmptyState
            title="No teammates yet"
            description="Invite managers or co-hosts to share this desk."
          />
        ) : (
          <ul className="divide-y divide-line rounded-control border border-line bg-surface">
            {members.map((member) => {
              const isSelf =
                (sessionUserId && member.userId === sessionUserId) ||
                (sessionEmail.length > 0 &&
                  member.email?.trim().toLowerCase() === sessionEmail);
              const canManageMemberRow =
                !isSelf && canManageTargetRole(member.role);
              const showRoleSelect = canManageMemberRow;
              return (
                <li
                  key={member.userId}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink">
                      {memberLabel(member)}
                      {isSelf ? (
                        <span className="ml-2 text-xs font-normal text-muted">
                          (you)
                        </span>
                      ) : null}
                    </p>
                    {member.email ? (
                      <p className="truncate text-xs text-muted">
                        {member.email}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {showRoleSelect ? (
                      <Select
                        aria-label={`Role for ${memberLabel(member)}`}
                        value={member.role}
                        className="h-8 text-xs"
                        onChange={(event) => {
                          const role = event.target
                            .value as OrganizationMemberRole;
                          roleMutation.mutate(
                            { userId: member.userId, role },
                            {
                              onError: (error) => {
                                toast.error("Could not update role", {
                                  description: userFacingError(
                                    error,
                                    "Try again.",
                                  ),
                                });
                              },
                            },
                          );
                        }}
                      >
                        {roleOptions.map((role) => (
                          <option key={role} value={role}>
                            {formatOrganizationRole(role)}
                          </option>
                        ))}
                        {member.role === "owner" && !canAssignOwner ? (
                          <option value="owner">Host</option>
                        ) : null}
                      </Select>
                    ) : (
                      <Badge variant="flat" tone={roleBadgeTone(member.role)}>
                        {formatOrganizationRole(member.role)}
                      </Badge>
                    )}
                    {canManageMemberRow ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-xs"
                        loading={
                          removingUserId === member.userId &&
                          removeMutation.isPending
                        }
                        onClick={() =>
                          setMemberToRemove({
                            userId: member.userId,
                            label: member.email ?? member.userId,
                          })
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {pendingInvites.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Pending invites
            </p>
            <ul className="divide-y divide-line rounded-control border border-dashed border-line bg-surface">
              {pendingInvites.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] text-ink">
                      {invite.email}
                    </p>
                    <p className="text-xs text-muted">
                      {formatOrganizationRole(invite.role)} · waiting for
                      sign-in
                    </p>
                  </div>
                  {canManageTargetRole(invite.role) ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      loading={revokeInviteMutation.isPending}
                      onClick={() =>
                        setInviteToRevoke({
                          id: invite.id,
                          email: invite.email,
                        })
                      }
                    >
                      Cancel
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <ConfirmationDialog
        open={Boolean(memberToRemove)}
        onClose={() => {
          if (!removeMutation.isPending) setMemberToRemove(null);
        }}
        onConfirm={() => {
          if (!memberToRemove) return;
          const target = memberToRemove;
          setRemovingUserId(target.userId);
          removeMutation.mutate(target.userId, {
            onSuccess: () => {
              setMemberToRemove(null);
            },
            onError: (error) => {
              setRemovingUserId(null);
              setMemberToRemove(null);
              toast.error("Could not remove member", {
                description: userFacingError(error, "Try again."),
              });
            },
          });
        }}
        title="Remove team member?"
        description={
          memberToRemove
            ? `${memberToRemove.label} will immediately lose access to this host workspace.`
            : ""
        }
        confirmLabel="Remove member"
        tone="danger"
        loading={removeMutation.isPending}
      />
      <ConfirmationDialog
        open={Boolean(inviteToRevoke)}
        onClose={() => {
          if (!revokeInviteMutation.isPending) setInviteToRevoke(null);
        }}
        onConfirm={() => {
          if (!inviteToRevoke) return;
          const target = inviteToRevoke;
          revokeInviteMutation.mutate(target.id, {
            onSuccess: () => {
              setInviteToRevoke(null);
            },
            onError: (error) => {
              setInviteToRevoke(null);
              toast.error("Could not cancel invite", {
                description: userFacingError(error, "Try again."),
              });
            },
          });
        }}
        title="Cancel pending invite?"
        description={
          inviteToRevoke
            ? `The invitation for ${inviteToRevoke.email} will be revoked.`
            : ""
        }
        confirmLabel="Cancel invite"
        tone="danger"
        loading={revokeInviteMutation.isPending}
      />
    </section>
  );
}

export function HostOrganizationSettings() {
  return (
    <>
      <HostProfileSection />
      <HostTeamSection />
    </>
  );
}
