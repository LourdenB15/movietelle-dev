"use client";

import { useWorkspaceHydrationMode } from "@/components/providers/workspace-hydration-mode";
import { useWorkspaceMembership } from "@/hooks/use-workspace-membership";
import { apiErrorStatus, userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { movietelleApi } from "@/services/api";
import {
  emptyAppData,
  mergeWorkspaceSettings,
} from "@/services/app-data/defaults";
import { applyAction, type DataAction } from "@/services/app-data/store";
import type {
  BeginBookingInput,
  BeginBookingResult,
  ProcessPaymentResult,
  SimulatedPaymentOutcome,
} from "@/services/booking/checkout-types";
import {
  httpCreateManualReservation,
  httpCreatePayment,
  httpCreateTask,
  httpDeleteProperty,
  httpDeleteRoom,
  httpDeleteRoomType,
  httpPatchReservation,
  httpUpdatePayment,
  httpUpdateSettings,
  httpUpdateStaffRoomReadiness,
  httpUpdateTask,
  httpUpsertGuest,
  httpUpsertProperty,
  httpUpsertRoom,
  httpUpsertRoomType,
  type CreateTaskInput,
  type ManualReservationCreated,
  type ManualReservationInput,
  type RecordPaymentInput,
} from "@/services/repositories/admin-resources-api";
import {
  httpBeginBooking,
  httpProcessBookingPayment,
  httpReleaseBookingHold,
} from "@/services/repositories/public-booking-api";
import { httpGetPublicCatalog } from "@/services/repositories/public-catalog-api";
import type {
  Activity,
  AppData,
  BookingAttempt,
  BookingHold,
  Guest,
  Payment,
  PaymentTransaction,
  Property,
  Registration,
  Reservation,
  Room,
  RoomType,
  StaffTask,
} from "@/types/domain";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

export type {
  BeginBookingInput,
  BeginBookingResult,
  ProcessPaymentResult,
} from "@/services/booking/checkout-types";
export type {
  CreateTaskInput,
  ManualReservationCreated,
  ManualReservationInput,
  RecordPaymentInput,
} from "@/services/repositories/admin-resources-api";

export interface WorkspaceAccessError {
  status: 403 | 404;
  message: string;
}

interface AppDataContextValue {
  data: AppData;
  ready: boolean;
  error: string | null;
  workspaceAccessError: WorkspaceAccessError | null;
  dispatch: React.Dispatch<DataAction>;
  submitGuestRegistration: (registration: Registration) => Promise<void>;
  submitGuestCheckout: (input: {
    token: string;
    notes: string;
    inventoryConfirmed: boolean;
    hostReview?: { rating: number; comment?: string };
  }) => Promise<void>;
  markUnderReview: (reservationId: string) => Promise<void>;
  approveIdentity: (reservationId: string) => Promise<void>;
  releaseAccess: (reservationId: string) => Promise<void>;
  rejectIdentity: (reservationId: string, note: string) => Promise<void>;
  confirmArrival: (reservationId: string) => Promise<void>;
  completeCheckout: (reservationId: string) => Promise<void>;
  cancelReservation: (reservationId: string) => Promise<void>;
  reassignReservationStay: (
    reservationId: string,
    input: { checkIn: string; checkOut: string; roomId: string },
  ) => Promise<Reservation>;
  createManualReservation: (
    input: ManualReservationInput,
  ) => Promise<ManualReservationCreated>;
  updateGuest: (guest: Guest) => Promise<void>;
  upsertProperty: (property: Property) => Promise<void>;
  deleteProperty: (propertyId: string) => Promise<void>;
  upsertRoomType: (roomType: RoomType) => Promise<void>;
  deleteRoomType: (roomTypeId: string) => Promise<void>;
  upsertRoom: (room: Room) => Promise<void>;
  deleteRoom: (roomId: string) => Promise<void>;
  updateRoomReadiness: (
    roomId: string,
    input: { status: Room["status"]; readinessNote?: string },
  ) => Promise<Room>;
  recordPayment: (input: RecordPaymentInput) => Promise<Payment>;
  updatePayment: (id: string, patch: Partial<Payment>) => Promise<void>;
  createTask: (input: CreateTaskInput) => Promise<StaffTask>;
  updateTask: (id: string, patch: Partial<StaffTask>) => Promise<void>;
  updateSettings: (patch: Partial<AppData["settings"]>) => Promise<void>;
  addActivity: (activity: Activity) => void;
  beginBookingCheckout: (
    input: BeginBookingInput,
  ) => Promise<BeginBookingResult>;
  processBookingPayment: (
    attemptId: string,
    outcome: SimulatedPaymentOutcome,
  ) => Promise<ProcessPaymentResult>;
  releaseBookingHold: (holdId: string) => Promise<void>;
  refreshSnapshotFromApi: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const CHECKOUT_SESSION_KEY = "movietelle:checkout-attempt:v1";

type CheckoutSession = { attempt: BookingAttempt; hold: BookingHold };

function readCheckoutSession(): CheckoutSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const session = parsed as Partial<CheckoutSession>;
    if (!session.attempt?.id || !session.hold?.id) {
      return null;
    }
    return { attempt: session.attempt, hold: session.hold };
  } catch {
    return null;
  }
}

function writeCheckoutSession(value: CheckoutSession): void {
  try {
    window.sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(value));
  } catch {}
}

function clearCheckoutSession(): void {
  try {
    window.sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
  } catch {}
}

function now(): string {
  return new Date().toISOString();
}

function normalizeSnapshotData(parsed: AppData): AppData {
  const defaults = emptyAppData();
  return {
    ...defaults,
    ...parsed,
    reservations: parsed.reservations.map((reservation) => ({
      ...reservation,
      confirmationToken: reservation.confirmationToken ?? null,
      pricingSnapshot: reservation.pricingSnapshot ?? null,
      paymentSnapshot: reservation.paymentSnapshot ?? null,
      specialRequests: reservation.specialRequests ?? "",
      additionalGuests: reservation.additionalGuests ?? [],
    })),
    bookingHolds: parsed.bookingHolds ?? defaults.bookingHolds,
    roomBlocks: parsed.roomBlocks ?? defaults.roomBlocks,
    bookingAttempts: parsed.bookingAttempts ?? defaults.bookingAttempts,
    paymentTransactions:
      parsed.paymentTransactions ?? defaults.paymentTransactions,
    roomTypes:
      Array.isArray(parsed.roomTypes) && parsed.roomTypes.length
        ? parsed.roomTypes
        : defaults.roomTypes,
    settings: mergeWorkspaceSettings(parsed.settings),
  };
}

function activity(
  type: Activity["type"],
  title: string,
  description: string,
  reservationId?: string,
): Activity {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    description,
    type,
    at: now(),
    reservationId,
  };
}

function reattachActiveCheckoutSession(dispatch: React.Dispatch<DataAction>) {
  const saved = readCheckoutSession();
  if (
    saved &&
    saved.attempt.status === "PENDING_PAYMENT" &&
    saved.hold.expiresAt > new Date().toISOString()
  ) {
    dispatch({ type: "booking/hold/add", hold: saved.hold });
    dispatch({ type: "booking/attempt/add", attempt: saved.attempt });
  } else if (saved) {
    clearCheckoutSession();
  }
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [data, dispatch] = useReducer(applyAction, undefined, emptyAppData);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workspaceAccessError, setWorkspaceAccessError] =
    useState<WorkspaceAccessError | null>(null);
  const hydrationMode = useWorkspaceHydrationMode();
  const { data: session } = authClient.useSession();
  const sessionUserId = session?.user?.id ?? null;
  const {
    membership,
    isPending: membershipPending,
    isError: membershipFailed,
  } = useWorkspaceMembership({ enabled: hydrationMode === "admin-snapshot" });
  // If the membership lookup fails, still ask for the snapshot so the error is
  // shown with a Retry button instead of an empty workspace.
  const canLoadWorkspace = Boolean(membership) || membershipFailed;
  const queryClient = useQueryClient();
  const requestGenRef = useRef(0);

  const invalidateAdminLists = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["admin-list"] });
  }, [queryClient]);

  const loadWorkspaceData = useCallback(async (): Promise<{
    data: AppData;
    accessError: WorkspaceAccessError | null;
  }> => {
    if (hydrationMode === "empty") {
      return { data: emptyAppData(), accessError: null };
    }
    if (hydrationMode === "admin-snapshot") {
      if (!canLoadWorkspace || !sessionUserId) {
        return { data: emptyAppData(), accessError: null };
      }
      try {
        const snapshot = await movietelleApi.getSnapshot();
        return { data: snapshot, accessError: null };
      } catch (err) {
        const status = apiErrorStatus(err);
        if (status === 403 || status === 404) {
          const accessError: WorkspaceAccessError = {
            status,
            message: userFacingError(
              err,
              status === 403
                ? "You do not have access to this host workspace."
                : "This host workspace was not found.",
            ),
          };
          return {
            data: emptyAppData(),
            accessError,
          };
        }
        throw err;
      }
    }
    const catalog = await httpGetPublicCatalog();
    return { data: catalog, accessError: null };
  }, [canLoadWorkspace, hydrationMode, sessionUserId]);

  const refreshSnapshotFromApi = useCallback(async () => {
    const gen = ++requestGenRef.current;
    try {
      const result = await loadWorkspaceData();
      if (gen !== requestGenRef.current) {
        return;
      }
      setError(null);
      setWorkspaceAccessError(result.accessError);
      dispatch({ type: "hydrate", data: normalizeSnapshotData(result.data) });
      if (hydrationMode === "public-catalog") {
        reattachActiveCheckoutSession(dispatch);
      } else if (hydrationMode === "admin-snapshot") {
        invalidateAdminLists();
      }
    } catch (err) {
      if (gen !== requestGenRef.current) {
        return;
      }
      setError(userFacingError(err, "Failed to load workspace data."));
      throw err;
    }
  }, [hydrationMode, invalidateAdminLists, loadWorkspaceData]);

  useEffect(() => {
    const gen = ++requestGenRef.current;
    let cancelled = false;

    const init = async () => {
      setReady(false);
      setWorkspaceAccessError(null);
      dispatch({ type: "hydrate", data: emptyAppData() });
      if (membershipPending) {
        return;
      }
      try {
        const result = await loadWorkspaceData();
        if (!cancelled && gen === requestGenRef.current) {
          setError(null);
          setWorkspaceAccessError(result.accessError);
          dispatch({
            type: "hydrate",
            data: normalizeSnapshotData(result.data),
          });
          if (hydrationMode === "public-catalog") {
            reattachActiveCheckoutSession(dispatch);
          }
        }
      } catch (err) {
        if (!cancelled && gen === requestGenRef.current) {
          setError(userFacingError(err, "Failed to load workspace data."));
        }
      }
      if (!cancelled && gen === requestGenRef.current) {
        setReady(true);
      }
    };

    void init();

    return () => {
      cancelled = true;
    };
  }, [hydrationMode, loadWorkspaceData, membershipPending]);

  useEffect(() => {
    const expire = () =>
      dispatch({ type: "booking/expire", now: new Date().toISOString() });
    expire();
    const timer = window.setInterval(expire, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const submitGuestRegistration = useCallback(
    async (registration: Registration) => {
      const confirmed = await movietelleApi.submitRegistration({
        token: registration.token,
        registration,
      });
      dispatch({
        type: "registration/submit",
        registration: confirmed,
        activity: activity(
          "registration",
          "Registration submitted",
          `${confirmed.primaryGuest.fullName} completed the guest form.`,
          confirmed.reservationId,
        ),
      });
    },
    [],
  );

  const submitGuestCheckout = useCallback(
    async (input: {
      token: string;
      notes: string;
      inventoryConfirmed: boolean;
      hostReview?: { rating: number; comment?: string };
    }) => {
      const result = await movietelleApi.completeCheckout(input);
      dispatch({
        type: "reservation/update",
        id: result.reservation.id,
        patch: {
          operationalStatus: result.reservation.operationalStatus,
          lifecycleStatus: result.reservation.lifecycleStatus,
          checkedOutAt: result.reservation.checkedOutAt,
        },
        activity: activity(
          "checkout",
          "Check-out completed",
          "Departure confirmed and the room was returned to housekeeping.",
          result.reservation.id,
        ),
      });
      dispatch({ type: "checkout/add", record: result.checkOut });
    },
    [],
  );

  const markUnderReview = useCallback(
    async (reservationId: string) => {
      const result =
        await movietelleApi.markReservationUnderReview(reservationId);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          registrationStatus: result.reservation.registrationStatus,
          operationalStatus: result.reservation.operationalStatus,
        },
        activity: activity(
          "registration",
          "Registration under review",
          "A staff member opened a registration for review.",
          reservationId,
        ),
      });
      dispatch({
        type: "registration/review",
        id: result.registration?.id ?? `reg-${reservationId}`,
        status: "under_review",
        reviewNote: "Pending staff verification.",
      });
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const approveIdentity = useCallback(
    async (reservationId: string) => {
      const result =
        await movietelleApi.approveReservationIdentity(reservationId);
      dispatch({
        type: "registration/review",
        id: result.registration?.id ?? `reg-${reservationId}`,
        status: "approved",
        reviewNote: null,
      });
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          registrationStatus: result.reservation.registrationStatus,
          operationalStatus: result.reservation.operationalStatus,
        },
        activity: activity(
          "registration",
          "Identification approved",
          "Staff cleared the guest ID. Release access when property conditions are met.",
          reservationId,
        ),
      });
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const releaseAccess = useCallback(
    async (reservationId: string) => {
      const result =
        await movietelleApi.releaseReservationAccess(reservationId);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          registrationStatus: result.reservation.registrationStatus,
          operationalStatus: result.reservation.operationalStatus,
          accessReleasedAt: result.reservation.accessReleasedAt,
        },
        activity: activity(
          "arrival",
          "Access instructions released",
          "Manual access details unlocked for the guest.",
          reservationId,
        ),
      });
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const rejectIdentity = useCallback(
    async (reservationId: string, note: string) => {
      const result = await movietelleApi.rejectReservationIdentity({
        reservationId,
        note,
      });
      dispatch({
        type: "registration/review",
        id: result.registration?.id ?? `reg-${reservationId}`,
        status: "in_progress",
        reviewNote: note,
      });
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          registrationStatus: result.reservation.registrationStatus,
          operationalStatus: result.reservation.operationalStatus,
          accessReleasedAt: result.reservation.accessReleasedAt,
        },
        activity: activity(
          "registration",
          "Identification needs updates",
          "Staff returned the registration with a note for the guest.",
          reservationId,
        ),
      });
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const confirmArrival = useCallback(
    async (reservationId: string) => {
      const result =
        await movietelleApi.confirmReservationArrival(reservationId);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          operationalStatus: result.reservation.operationalStatus,
          lifecycleStatus: result.reservation.lifecycleStatus,
          arrivalConfirmedAt: result.reservation.arrivalConfirmedAt,
          checkedInAt: result.reservation.checkedInAt,
        },
        activity: activity(
          "arrival",
          "Arrival confirmed",
          "Guest checked in and room access is active.",
          reservationId,
        ),
      });
      if (result.room) {
        dispatch({ type: "room/upsert", room: result.room });
      }
      if (result.checkIn) {
        dispatch({ type: "checkin/add", record: result.checkIn });
      }
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const completeCheckout = useCallback(
    async (reservationId: string) => {
      const result = await movietelleApi.completeStaffCheckout(reservationId);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          operationalStatus: result.reservation.operationalStatus,
          lifecycleStatus: result.reservation.lifecycleStatus,
          checkedOutAt: result.reservation.checkedOutAt,
        },
        activity: activity(
          "checkout",
          "Check-out completed",
          "Departure confirmed and the room was returned to housekeeping.",
          reservationId,
        ),
      });
      if (result.room) {
        dispatch({ type: "room/upsert", room: result.room });
      }
      if (result.checkOut) {
        dispatch({ type: "checkout/add", record: result.checkOut });
      }
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const reassignReservationStay = useCallback(
    async (
      reservationId: string,
      input: { checkIn: string; checkOut: string; roomId: string },
    ) => {
      const reservation = await httpPatchReservation(reservationId, input);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: reservation,
        activity: activity(
          "registration",
          "Stay reassigned",
          "Dates or room were updated after an availability check.",
          reservationId,
        ),
      });
      invalidateAdminLists();
      return reservation;
    },
    [invalidateAdminLists],
  );

  const cancelReservation = useCallback(
    async (reservationId: string) => {
      const patch = {
        operationalStatus: "cancelled" as const,
        bookingStatus: "cancelled" as const,
        lifecycleStatus: "CANCELLED" as const,
        accessReleasedAt: null,
      };
      await httpPatchReservation(reservationId, patch);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch,
        activity: activity(
          "registration",
          "Reservation cancelled",
          "The booking was cancelled by staff.",
          reservationId,
        ),
      });
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const beginBookingCheckout = useCallback(
    async (input: BeginBookingInput): Promise<BeginBookingResult> => {
      const result = await httpBeginBooking(input);
      if (!result.ok) {
        return result;
      }
      dispatch({ type: "booking/hold/add", hold: result.hold });
      dispatch({ type: "booking/attempt/add", attempt: result.attempt });
      writeCheckoutSession({ attempt: result.attempt, hold: result.hold });
      return result;
    },
    [],
  );

  const processBookingPayment = useCallback(
    async (
      attemptId: string,
      outcome: SimulatedPaymentOutcome,
    ): Promise<ProcessPaymentResult> => {
      const result = await httpProcessBookingPayment(attemptId, outcome);
      if (result.ok) {
        clearCheckoutSession();
        if (result.confirm) {
          dispatch({
            type: "booking/confirm",
            now: result.confirm.now,
            attemptId: result.confirm.attemptId,
            holdId: result.confirm.holdId,
            guest: result.confirm.guest,
            reservation: result.confirm.reservation,
            payment: result.confirm.payment,
            transaction: result.confirm.transaction,
            activity: activity(
              "payment",
              "Direct booking confirmed",
              `${result.confirm.guest.fullName} booked ${result.confirm.reservation.code} · ${result.confirm.reservation.checkIn} to ${result.confirm.reservation.checkOut}.`,
              result.confirm.reservation.id,
            ),
          });
        } else {
          dispatch({
            type: "booking/attempt/update",
            id: attemptId,
            patch: {
              status: "CONFIRMED",
              paymentState: "SUCCEEDED",
              reservationId: result.reservation.id,
              confirmationToken: result.confirmationToken,
              updatedAt: now(),
            },
          });
        }
        return {
          ok: true,
          reservation: result.reservation,
          confirmationToken: result.confirmationToken,
        };
      }
      const failed = result as {
        ok: false;
        message: string;
        attempt?: BookingAttempt;
        hold?: BookingHold;
        transaction?: PaymentTransaction;
      };
      if (failed.transaction) {
        dispatch({
          type: "booking/transaction/add",
          transaction: failed.transaction,
        });
      }
      if (failed.attempt) {
        dispatch({
          type: "booking/attempt/update",
          id: failed.attempt.id,
          patch: {
            status: failed.attempt.status,
            paymentState: failed.attempt.paymentState,
            updatedAt: failed.attempt.updatedAt,
          },
        });
      }
      if (failed.hold) {
        dispatch({
          type: "booking/hold/status",
          id: failed.hold.id,
          status: failed.hold.status as BookingHold["status"],
        });
      }
      if (
        (failed.attempt && failed.attempt.status !== "PENDING_PAYMENT") ||
        (failed.hold && failed.hold.status !== "active")
      ) {
        clearCheckoutSession();
      }
      return { ok: false, message: failed.message };
    },
    [],
  );

  const releaseBookingHold = useCallback(
    async (holdId: string) => {
      const result = await httpReleaseBookingHold(holdId);
      clearCheckoutSession();
      dispatch({ type: "booking/hold/status", id: holdId, status: "released" });
      for (const attempt of data.bookingAttempts) {
        if (attempt.holdId === holdId && attempt.status === "PENDING_PAYMENT") {
          dispatch({
            type: "booking/attempt/update",
            id: attempt.id,
            patch: { status: "CANCELLED", updatedAt: now() },
          });
        }
      }
      if (!result.ok) {
        throw new Error(
          result.message ?? "Unable to release the booking hold.",
        );
      }
    },
    [data.bookingAttempts],
  );

  const recordPayment = useCallback(
    async (input: RecordPaymentInput) => {
      const saved = await httpCreatePayment(input);
      dispatch({ type: "payment/add", payment: saved.payment });
      if (saved.reservation) {
        dispatch({
          type: "reservation/update",
          id: saved.reservation.id,
          patch: {
            paymentStatus: saved.reservation.paymentStatus,
            balance: saved.reservation.balance,
          },
        });
      }
      if (saved.transaction) {
        dispatch({
          type: "booking/transaction/add",
          transaction: saved.transaction,
        });
      }
      invalidateAdminLists();
      return saved.payment;
    },
    [invalidateAdminLists],
  );

  const createTask = useCallback(async (input: CreateTaskInput) => {
    const task = await httpCreateTask(input);
    dispatch({ type: "task/add", task });
    return task;
  }, []);

  const updatePayment = useCallback(
    async (id: string, patch: Partial<Payment>) => {
      const saved = await httpUpdatePayment(id, patch);
      dispatch({ type: "payment/update", id, patch: saved.payment });
      if (saved.reservation) {
        dispatch({
          type: "reservation/update",
          id: saved.reservation.id,
          patch: {
            paymentStatus: saved.reservation.paymentStatus,
            balance: saved.reservation.balance,
          },
        });
      }
      if (saved.transaction) {
        dispatch({
          type: "booking/transaction/add",
          transaction: saved.transaction,
        });
      }
      invalidateAdminLists();
    },
    [invalidateAdminLists],
  );

  const updateRoomReadiness = useCallback(
    async (
      roomId: string,
      input: { status: Room["status"]; readinessNote?: string },
    ) => {
      const room = await httpUpdateStaffRoomReadiness(roomId, input);
      dispatch({ type: "room/upsert", room });
      return room;
    },
    [],
  );

  const createManualReservation = useCallback(
    async (input: ManualReservationInput) => {
      const created = await httpCreateManualReservation(input);
      dispatch({
        type: "reservation/add",
        guest: created.guest,
        reservation: created.reservation,
        payment: created.payment,
        transaction: created.transaction,
        activity: created.activity,
      });
      invalidateAdminLists();
      return created;
    },
    [invalidateAdminLists],
  );

  const deleteProperty = useCallback(
    async (propertyId: string) => {
      await httpDeleteProperty(propertyId);
      dispatch({ type: "property/delete", propertyId });
      invalidateAdminLists();
      void queryClient.invalidateQueries({
        queryKey: ["property-publication"],
      });
    },
    [invalidateAdminLists, queryClient],
  );

  const deleteRoomType = useCallback(
    async (roomTypeId: string) => {
      await httpDeleteRoomType(roomTypeId);
      dispatch({ type: "room-type/delete", roomTypeId });
      void queryClient.invalidateQueries({
        queryKey: ["property-publication"],
      });
    },
    [queryClient],
  );

  const deleteRoom = useCallback(
    async (roomId: string) => {
      await httpDeleteRoom(roomId);
      dispatch({ type: "room/delete", roomId });
      void queryClient.invalidateQueries({
        queryKey: ["property-publication"],
      });
    },
    [queryClient],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      data,
      ready,
      error,
      workspaceAccessError,
      dispatch,
      submitGuestRegistration,
      submitGuestCheckout,
      markUnderReview,
      approveIdentity,
      releaseAccess,
      rejectIdentity,
      confirmArrival,
      completeCheckout,
      cancelReservation,
      reassignReservationStay,
      createManualReservation,
      updateGuest: async (guest) => {
        await httpUpsertGuest(guest);
        dispatch({ type: "guest/upsert", guest });
        invalidateAdminLists();
      },
      upsertProperty: async (property) => {
        const saved = await httpUpsertProperty(property);
        dispatch({ type: "property/upsert", property: saved });
        void queryClient.invalidateQueries({
          queryKey: ["property-publication"],
        });
      },
      deleteProperty,
      upsertRoomType: async (roomType) => {
        const saved = await httpUpsertRoomType(roomType);
        dispatch({ type: "room-type/upsert", roomType: saved });
        void queryClient.invalidateQueries({
          queryKey: ["property-publication"],
        });
      },
      deleteRoomType,
      upsertRoom: async (room) => {
        await httpUpsertRoom(room);
        dispatch({ type: "room/upsert", room });
        void queryClient.invalidateQueries({
          queryKey: ["property-publication"],
        });
      },
      deleteRoom,
      updateRoomReadiness,
      recordPayment,
      updatePayment,
      createTask,
      updateTask: async (id, patch) => {
        await httpUpdateTask(id, patch);
        dispatch({ type: "task/update", id, patch });
      },
      updateSettings: async (patch) => {
        const settings = await httpUpdateSettings(patch);
        dispatch({ type: "settings/update", patch: settings });
      },
      addActivity: (item) => dispatch({ type: "activity/add", activity: item }),
      beginBookingCheckout,
      processBookingPayment,
      releaseBookingHold,
      refreshSnapshotFromApi,
    }),
    [
      data,
      ready,
      error,
      workspaceAccessError,
      queryClient,
      invalidateAdminLists,
      refreshSnapshotFromApi,
      submitGuestRegistration,
      submitGuestCheckout,
      markUnderReview,
      approveIdentity,
      releaseAccess,
      rejectIdentity,
      confirmArrival,
      completeCheckout,
      cancelReservation,
      reassignReservationStay,
      createManualReservation,
      deleteProperty,
      deleteRoomType,
      deleteRoom,
      updateRoomReadiness,
      recordPayment,
      createTask,
      beginBookingCheckout,
      processBookingPayment,
      releaseBookingHold,
      updatePayment,
    ],
  );

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error("useAppData must be used inside AppDataProvider");
  }
  return context;
}
