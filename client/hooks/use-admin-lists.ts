"use client";

import {
  fetchGuestsList,
  fetchPaymentsList,
  fetchReservationsList,
} from "@/services/repositories/admin-lists-api";
import { useServerList } from "@/hooks/use-server-list";
import { todayISO } from "@/lib/dates";

export function usePaymentsList(input: {
  enabled: boolean;
  query: string;
  status: string;
  method: string;
  selectedPropertyId: string;
}) {
  return useServerList({
    enabled: input.enabled,
    resetKey: `${input.query}|${input.status}|${input.method}|${input.selectedPropertyId}`,
    queryKey: [
      "admin-list",
      "payments",
      input.query,
      input.status,
      input.method,
      input.selectedPropertyId,
    ],
    fetchPage: (page, pageSize) =>
      fetchPaymentsList({
        page,
        pageSize,
        query: input.query,
        status: input.status,
        method: input.method,
        propertyId: input.selectedPropertyId,
      }),
  });
}

export function useReservationsList(input: {
  enabled: boolean;
  query: string;
  status: string;
  selectedPropertyId: string;
  todayValue: string;
}) {
  return useServerList({
    enabled: input.enabled,
    resetKey: `${input.query}|${input.status}|${input.selectedPropertyId}|${input.todayValue}`,
    queryKey: [
      "admin-list",
      "reservations",
      input.query,
      input.status,
      input.selectedPropertyId,
      input.todayValue,
    ],
    fetchPage: (page, pageSize) =>
      fetchReservationsList({
        page,
        pageSize,
        query: input.query,
        status: input.status,
        propertyId: input.selectedPropertyId,
        today: input.todayValue || todayISO(),
      }),
  });
}

export function useGuestsList(input: {
  enabled: boolean;
  query: string;
  idStatus: string;
  selectedPropertyId: string;
}) {
  return useServerList({
    enabled: input.enabled,
    resetKey: `${input.query}|${input.idStatus}|${input.selectedPropertyId}`,
    queryKey: [
      "admin-list",
      "guests",
      input.query,
      input.idStatus,
      input.selectedPropertyId,
    ],
    fetchPage: (page, pageSize) =>
      fetchGuestsList({
        page,
        pageSize,
        query: input.query,
        idStatus: input.idStatus,
        propertyId: input.selectedPropertyId,
      }),
  });
}
