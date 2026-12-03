import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { useTravelerStore } from "@/features/traveler/store";

export type FraudFlagStatus =
  "OPEN" | "REVIEWED" | "CONFIRMED" | "FALSE_POSITIVE" | "INSUFFICIENT_EVIDENCE" | "CLEARED" | "ACTIONED" | "CLOSED";
export type FraudSeverity = "LOW" | "MEDIUM" | "HIGH";
export type FraudTargetType = "USER" | "PAYMENT" | "REVIEW";

export type FraudFlag = {
  id: string;
  targetType: FraudTargetType;
  targetId: string;
  hotelId: string | null;
  bookingId: string | null;
  paymentId: string | null;
  detectorId: string;
  ruleVersion: string;
  windowStart: string;
  windowEnd: string;
  score: number;
  severity: FraudSeverity;
  reasonCodes: string[];
  status: FraudFlagStatus;
  generatedAt: string;
  dataAsOf: string;
  lastEvaluatedAt: string;
  revision: number;
  reviewerId: string | null;
  reviewedAt: string | null;
  conclusion: string | null;
  viewedByMe: boolean;
  assigneeId: string | null;
  claimedAt: string | null;
  featureSummary: Record<string, unknown>;
  evidenceRefs: {
    eventId: string;
    entityType: string;
    entityId: string;
    occurredAt: string;
    source: string;
  }[];
  currentEvidence: { id: string; revision: number; reasonCode: string; sourceType: string; sourceId: string; sourceEventId: string | null; sourceField: string | null; occurredAt: string; collectedAt: string }[];
  parties: {
    customer: { id: string; fullName: string; status: string; isActive: boolean } | null;
    payer: { id: string; fullName: string; status: string; isActive: boolean } | null;
    hotel: { id: string; name: string; ownerId: string; updatedAt: string } | null;
    owner: { id: string; fullName: string; status: string; isActive: boolean } | null;
    ownershipBasis: string;
  };
  transaction: {
    booking: { id: string; code: string; userId: string; hotelId: string; status: string; paymentMethod: string; totalAmount: string; currency: string; createdAt: string; updatedAt: string } | null;
    payment: { id: string; bookingId: string; userId: string | null; status: string; method: string | null; amount: string; currency: string; reference: string | null; paidAt: string | null; createdAt: string; updatedAt: string } | null;
    refunds: { id: string; amount: string | null; currency: string; status: string; completedAt: string | null }[];
  };
  sourceAvailable: boolean;
  missingEvidence: { entityType: string; entityId: string }[];
  events: {
    id: string;
    action: string;
    actorId: string | null;
    detail: unknown;
    createdAt: string;
  }[];
};

export type FraudList = {
  items: (Pick<
    FraudFlag,
    | "id"
    | "targetType"
    | "targetId"
    | "hotelId"
    | "bookingId"
    | "paymentId"
    | "detectorId"
    | "score"
    | "severity"
    | "reasonCodes"
    | "status"
    | "generatedAt"
    | "dataAsOf"
    | "revision"
  > & {
    severityRank: number; lastChangedAt: string; assigneeId: string | null;
    bookingCode: string | null; customer: { id: string; name: string } | null;
    hotel: { id: string; name: string } | null; owner: { id: string; name: string } | null;
    assignedAdmin: { id: string; name: string } | null; readByMeAt: string | null;
    humanSummary: string; evidenceCount: number;
    windowStart: string; windowEnd: string; featureSummary: Record<string, unknown>;
  })[];
  total: number;
  open: number;
  page: number;
  limit: number;
  nextCursor: string | null;
  snapshotAt: string;
};

export type FraudFilters = {
  page: number;
  status?: FraudFlagStatus;
  severity?: FraudSeverity;
  targetType?: FraudTargetType;
  detectorId?: string;
  from?: string;
  to?: string;
  search?: string;
  cursor?: string;
  sort?: 'priority' | 'severity_asc' | 'severity_desc' | 'newest' | 'oldest' | 'waiting';
  hotelId?: string;
  assigneeId?: string;
  unread?: boolean;
  hasNotice?: boolean;
};

export const fraudKey = ["admin", "fraud-flags"] as const;

function useIdentity() {
  const session = useTravelerStore((state) => state.session);
  return {
    enabled: session?.mode === "api" && session.role === "ADMIN",
    identity:
      session?.mode === "api"
        ? `${session.userId}:${session.sessionId}`
        : "demo",
  };
}

export function useFraudList(filters: FraudFilters) {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "list", filters],
    queryFn: async () =>
      (
        await apiClient.get<FraudList>("/admin/fraud-flags", {
          params: filters,
        })
      ).data,
    enabled,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function useFraudDetail(id: string) {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "detail", id],
    queryFn: async () =>
      (
        await apiClient.get<FraudFlag>(
          `/admin/fraud-flags/${encodeURIComponent(id)}`,
        )
      ).data,
    enabled: enabled && Boolean(id),
    retry: false,
  });
}

export function useFraudMetrics() {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "metrics"],
    queryFn: async () =>
      (
        await apiClient.get<{
          byStatus: { status: FraudFlagStatus; _count: { id: number } }[];
          byDetector: { detectorId: string; _count: { id: number } }[];
          byNoticeStatus: { status: string; _count: { id: number } }[];
          confirmedRate: number | null;
          falsePositiveRate: number | null;
          averageReviewHours: number | null;
          lastScan: {
            startedAt: string;
            finishedAt: string;
            status: string;
            flagsCount: number;
            errorCode: string | null;
          } | null;
          failedScans24h: number;
          engine: string;
          modelAvailable: boolean;
        }>("/admin/fraud-flags/metrics")
      ).data,
    enabled,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function useFraudSummary() {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, 'summary'],
    queryFn: async () => (await apiClient.get<{
      unread: number; needsInvestigation: number; inReview: number;
      concluded: number; badgeCount: number; lastUpdatedAt: string | null;
      eventCursor: string | null;
    }>('/admin/fraud-flags/summary')).data,
    enabled, retry: false, refetchInterval: 15_000, refetchIntervalInBackground: false,
  });
}

export type FraudEvidenceSource = {
  evidenceId: string; sourceType: string; sourceId: string;
  sourceField: string | null; occurredAt: string; collectedAt: string;
  state: 'AVAILABLE' | 'MISSING'; record: Record<string, unknown> | null;
};

export async function getFraudEvidenceSource(caseId: string, evidenceId: string) {
  return (await apiClient.get<FraudEvidenceSource>(
    `/admin/fraud-flags/${encodeURIComponent(caseId)}/evidence/${encodeURIComponent(evidenceId)}`,
  )).data;
}

export function useFraudDetectors() {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "detectors"],
    queryFn: async () =>
      (
        await apiClient.get<
          { id: string; enabled: boolean; ruleVersion: string }[]
        >("/admin/fraud-flags/detectors")
      ).data,
    enabled,
    retry: false,
  });
}

export async function reviewFraudFlag(
  id: string,
  status: FraudFlagStatus,
  reason: string,
  revision: number,
) {
  return (
    await apiClient.patch<FraudFlag>(
      `/admin/fraud-flags/${encodeURIComponent(id)}/review`,
      { status, reason, revision },
    )
  ).data;
}

export async function setFraudDetector(id: string, enabled: boolean) {
  return (
    await apiClient.patch(
      `/admin/fraud-flags/detectors/${encodeURIComponent(id)}`,
      { enabled },
    )
  ).data;
}

export async function scanFraudFlags() {
  return (
    await apiClient.post<{ scanned: boolean; flags: number }>(
      "/admin/fraud-flags/scan",
    )
  ).data;
}

export type FraudRecipient = { id: string; fullName: string; role: string; kind: "USER" | "OWNER" };
export type FraudNotice = {
  id: string; eventType: string; recipientId: string; actorId: string | null;
  status: "QUEUED" | "SENT" | "FAILED" | "CANCELLED";
  channel: string; createdAt: string; sentAt: string | null;
  failedAt: string | null; errorCode: string | null; attempts: number;
};
export type VerificationPreview = {
  recipientId: string; recipientName: string; kind: "USER" | "OWNER";
  title: string; body: string; channel: string; purpose: string;
};
export type FraudActionCandidate = {
  id: string; kind: "HOTEL_RESTRICTION" | "REVIEW_MODERATION";
  action: string; createdAt: string;
};

export function useFraudRecipients(id: string) {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "recipients", id],
    queryFn: async () => (await apiClient.get<FraudRecipient[]>(`/admin/fraud-flags/${encodeURIComponent(id)}/recipients`)).data,
    enabled: enabled && Boolean(id), retry: false,
  });
}

export function useFraudNotices(id: string) {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "notices", id],
    queryFn: async () => (await apiClient.get<FraudNotice[]>(`/admin/fraud-flags/${encodeURIComponent(id)}/notices`)).data,
    enabled: enabled && Boolean(id), retry: false,
  });
}

export async function markFraudViewed(id: string) {
  return (await apiClient.post(`/admin/fraud-flags/${encodeURIComponent(id)}/view`)).data;
}

export async function previewFraudVerification(id: string, recipientId: string, purpose: string, revision: number) {
  return (await apiClient.post<VerificationPreview>(`/admin/fraud-flags/${encodeURIComponent(id)}/verification-preview`, { recipientId, purpose, revision })).data;
}

export async function requestFraudVerification(id: string, recipientId: string, purpose: string, revision: number) {
  return (await apiClient.post(`/admin/fraud-flags/${encodeURIComponent(id)}/verification-request`, { recipientId, purpose, revision })).data;
}

export function useFraudActionCandidates(id: string) {
  const { enabled, identity } = useIdentity();
  return useQuery({
    queryKey: [...fraudKey, identity, "actions", id],
    queryFn: async () => (await apiClient.get<FraudActionCandidate[]>(`/admin/fraud-flags/${encodeURIComponent(id)}/actions`)).data,
    enabled: enabled && Boolean(id), retry: false,
  });
}

export async function linkFraudAction(id: string, candidate: FraudActionCandidate, revision: number) {
  return (await apiClient.post(`/admin/fraud-flags/${encodeURIComponent(id)}/actions`, {
    kind: candidate.kind, auditId: candidate.id, revision,
  })).data;
}

export async function closeFraudCase(id: string, reason: string, revision: number) {
  return (await apiClient.post(`/admin/fraud-flags/${encodeURIComponent(id)}/close`, { reason, revision })).data;
}
