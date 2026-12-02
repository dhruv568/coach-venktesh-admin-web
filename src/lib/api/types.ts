export type UserRole = "USER" | "ADMIN" | "SUPER_ADMIN";
export type UserStatus = "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
export type PublicationStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type DifficultyLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "ALL_LEVELS";
export type CourseVisibility = "PUBLIC" | "UNLISTED" | "ENROLLED_ONLY";
export type VideoProcessingStatus =
  | "NOT_UPLOADED"
  | "UPLOADING"
  | "PROCESSING"
  | "READY"
  | "FAILED"
  | "CANCELLED"
  | "ARCHIVED";
export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "EXPIRED";
export type BookingPaymentStatus = "NOT_REQUIRED" | "PENDING" | "PAID" | "REFUNDED" | "FAILED";
export type LiveSessionAccessType = "FREE" | "ENROLLMENT_RESTRICTED" | "PAID" | "INVITE_ONLY";
export type LiveSessionStatus = "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
export type GatewayStatus = "PENDING" | "FAILED" | "CAPTURED" | "RECONCILIATION_REQUIRED";
export type PaymentPurpose = "COURSE" | "BOOKING" | "LIVE_SESSION";
export type HealthStatusLevel = "Healthy" | "Degraded" | "Unavailable" | "Unverified" | "Not Configured";

export interface AdminSessionMe {
  authenticated: boolean;
  user: {
    id: string;
    phone: string;
    role: UserRole;
    status: UserStatus;
  };
  permissions: string[];
  profile: {
    id: string;
    name: string;
    email: string | null;
    notificationsEnabled: boolean;
    bio: string | null;
    avatarUrl: string | null;
  } | null;
  session?: {
    sessionId: string;
    expiresAt: string;
    createdAt: string;
    lastReverifiedAt: string;
  };
}

export interface IntegrationHealthItem {
  key: "otp" | "razorpay" | "mux" | "firebase" | "zoom";
  name: string;
  status: HealthStatusLevel;
  configured: boolean;
  summary: string;
  verificationState?: "Verified" | "Unverified" | "Unavailable" | "Degraded";
}

export interface AuditLogItem {
  id: string;
  actorUserId: string | null;
  actorRole: UserRole | null;
  actorName: string;
  actionType: string;
  targetResource: string;
  targetId: string | null;
  previousValues: unknown;
  updatedValues: unknown;
  result: "SUCCESS" | "FAILURE" | "DENIED";
  errorSummary: string | null;
  requestId: string;
  createdAt: string;
}

export interface DashboardOverview {
  metrics: {
    users: { total: number; active: number; suspended: number };
    courses: { total: number; published: number; activeEnrollments: number };
    bookings: { upcoming: number };
    liveSessions: { upcoming: number };
    transactions: {
      totalOrders: number;
      capturedOrders: number;
      failedOrders: number;
      reconciliationRequiredOrders: number;
      capturedVolumeMinor: number;
      currency: string;
    };
  };
  health: {
    backend: {
      status: HealthStatusLevel;
      environment: string;
      appVersion: string;
      uptimeSeconds: number;
    };
    database: {
      status: HealthStatusLevel;
      latencyMs: number;
    };
    integrations: {
      status: HealthStatusLevel;
      items: IntegrationHealthItem[];
    };
  };
  recentActivity: AuditLogItem[];
  generatedAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUserListItem {
  id: string;
  phoneMasked: string;
  role: UserRole;
  status: UserStatus;
  name: string;
  emailMasked: string | null;
  activeEnrollmentCount: number;
  bookingCount: number;
  activeSessionCount: number;
  createdAt: string;
}

export interface AdminUserDetail {
  id: string;
  phoneMasked: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
  profile: {
    id: string;
    name: string;
    emailMasked: string | null;
    notificationsEnabled: boolean;
    bio: string | null;
  } | null;
  enrollments: Array<{
    id: string;
    courseId: string;
    enrollmentStatus: "ACTIVE" | "REVOKED";
    accessSource: "FREE" | "VERIFIED_PURCHASE" | "ADMIN_GRANT";
    enrolledAt: string;
    course: { id: string; title: string; publicationStatus: PublicationStatus };
  }>;
  bookings: Array<{
    id: string;
    startAt: string;
    endAt: string;
    status: BookingStatus;
    paymentStatus: BookingPaymentStatus;
    priceMinorSnapshot: number;
    currency: string;
    service: { id: string; title: string };
  }>;
  activeSessions: Array<{
    id: string;
    createdAt: string;
    expiresAt: string;
    lastReverifiedAt: string | null;
  }>;
  authFailures: Array<{
    id: string;
    phoneMasked: string;
    reason: string;
    requestId: string | null;
    createdAt: string;
  }>;
  otpCooldown: {
    isInCooldown: boolean;
    resendAvailableAt: string | null;
    hourlyRequestCount: number;
    hourlyLimit: number;
  };
}

export interface RolePermissionsMatrixResponse {
  allPermissions: string[];
  roles: Array<{
    role: UserRole;
    description: string;
    ceilingPermissions: string[];
    effectivePermissions: string[];
  }>;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  _count?: { courses: number };
}

export interface AdminCourseListItem {
  id: string;
  categoryId: string;
  title: string;
  slug: string;
  shortDescription: string;
  thumbnailReference: string | null;
  instructorName: string;
  priceMinor: number;
  currency: string;
  difficultyLevel: DifficultyLevel;
  durationSeconds: number;
  publicationStatus: PublicationStatus;
  visibility: CourseVisibility;
  isFeatured: boolean;
  updatedAt: string;
  category: { id: string; name: string; isActive: boolean };
  _count: { lessons: number; modules: number; enrollments: number };
}

export interface AdminCourseModule {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  displayOrder: number;
}

export interface AdminLessonVideoHistory {
  id: string;
  lessonId: string;
  muxUploadId: string | null;
  muxAssetId: string | null;
  muxPlaybackId: string | null;
  playbackPolicy: string | null;
  processingStatus: VideoProcessingStatus;
  durationSeconds: number | null;
  action: string;
  errorSummary: string | null;
  createdAt: string;
}

export interface AdminLesson {
  id: string;
  courseId: string;
  moduleId: string | null;
  title: string;
  description: string;
  displayOrder: number;
  durationSeconds: number;
  isPreview: boolean;
  publicationStatus: PublicationStatus;
  mediaProvider: string | null;
  muxUploadId: string | null;
  muxAssetId: string | null;
  muxPlaybackId: string | null;
  muxPlaybackPolicy: string | null;
  videoTitle: string | null;
  videoDescription: string | null;
  videoProcessingStatus: VideoProcessingStatus;
  videoErrorSummary: string | null;
  uploadRequestedAt: string | null;
  videoUploadedAt: string | null;
  videoReadyAt: string | null;
  videoLastSyncedAt: string | null;
  videoHistory: AdminLessonVideoHistory[];
}

export interface AdminCourseDetail extends AdminCourseListItem {
  fullDescription: string;
  modules: AdminCourseModule[];
  lessons: AdminLesson[];
}

export interface CourseEnrollmentItem {
  id: string;
  enrollmentStatus: "ACTIVE" | "REVOKED";
  accessSource: "FREE" | "VERIFIED_PURCHASE" | "ADMIN_GRANT";
  enrolledAt: string;
  course?: { id: string; title: string; priceMinor: number };
  student: {
    id: string;
    name: string;
    phoneMasked: string;
    emailMasked?: string | null;
    status?: UserStatus;
  };
}

export interface MuxUploadInitResponse {
  lessonId: string;
  uploadId: string;
  uploadUrl: string;
  corsOrigin: string;
  playbackPolicy: string;
  status: VideoProcessingStatus;
  expiresInSeconds: number;
}

export interface MuxPreviewMediaResponse {
  url: string;
  expiresAt: string;
  ttlSeconds?: number;
  refreshAfterSeconds?: number;
  provider?: string;
  policy?: string;
  playbackId?: string;
}

export interface ZoomConfigInspection {
  enabled: boolean;
  status: HealthStatusLevel;
  summary: string;
  oauthCredentialsConfigured?: boolean;
  hostUserConfigured?: boolean;
  webhookSecretConfigured?: boolean;
  issues?: string[];
}

export interface AdminLiveSession {
  id: string;
  title: string;
  slug: string;
  description: string;
  thumbnailReference: string | null;
  instructorName: string;
  coachSubtitle?: string | null;
  joiningNote?: string | null;
  startAt: string;
  endAt: string;
  timezone: string;
  durationMinutes: number;
  capacity: number;
  accessType: LiveSessionAccessType;
  sessionStatus: LiveSessionStatus;
  publicationStatus: PublicationStatus;
  mediaProvider: string | null;
  courseId: string | null;
  priceMinor: number;
  currency: string;
  zoomMeetingId: string | null;
  zoomJoinUrl: string | null;
  zoomMeetingStatus: string | null;
  zoomSyncError: string | null;
  zoomLastSyncedAt: string | null;
  hasZoomMeeting: boolean;
  hasStartUrl: boolean;
  cancelledAt: string | null;
  cancellationReason: string | null;
  course: { id: string; title: string } | null;
  registeredCount: number;
  eligibleParticipantsCount?: number;
}

export interface AdminLiveSessionDetail extends AdminLiveSession {
  eligibleParticipants: Array<{
    userId: string;
    name: string;
    phoneMasked: string;
    grantedAt: string;
  }>;
  registrations: Array<{
    id: string;
    userId: string;
    name: string;
    phoneMasked: string;
    status: "REGISTERED" | "CANCELLED";
    reminderEnabled: boolean;
    registeredAt: string;
    cancelledAt: string | null;
  }>;
}

export interface AdminBookingItem {
  id: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  paymentStatus: BookingPaymentStatus;
  priceMinorSnapshot: number;
  currency: string;
  expiresAt: string | null;
  cancellationReason: string | null;
  clientNotes: string | null;
  rescheduledFromId: string | null;
  hasZoomMeeting: boolean;
  zoomMeetingId: string | null;
  zoomJoinUrl: string | null;
  zoomMeetingStatus: string | null;
  zoomSyncError: string | null;
  service: { id: string; title: string; durationMinutes: number };
  client: { id: string; name: string; phoneMasked: string };
  createdAt: string;
}

export interface AdminBookingDetail extends AdminBookingItem {
  cancelledAt: string | null;
  zoomLastSyncedAt: string | null;
  updatedAt: string;
  paymentOrders: Array<{
    id: string;
    provider: string;
    providerOrderId: string | null;
    amountMinor: number;
    currency: string;
    status: GatewayStatus;
    verifiedAt: string | null;
    fulfilledAt: string | null;
    createdAt: string;
  }>;
}

export interface ConsultationServiceItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  durationMinutes: number;
  priceMinor: number;
  currency: string;
  isActive: boolean;
  bookingType: "INDIVIDUAL_SESSION" | "GROUP_CONSULTATION";
  _count?: { bookings: number };
}

export interface AdminPaymentOrderItem {
  id: string;
  purpose: PaymentPurpose;
  provider: string;
  providerOrderId: string | null;
  amountMinor: number;
  currency: string;
  status: GatewayStatus;
  paymentStatus?: string;
  titleSnapshot?: string | null;
  cancelledAt?: string | null;
  expiresAt?: string | null;
  verifiedAt: string | null;
  fulfilledAt: string | null;
  createdAt: string;
  receipt?: { id: string; number: string; issuedAt: string } | null;
  reservation?: { status: string; expiresAt: string } | null;
  user: { id: string; name: string; phoneMasked: string };
  booking: { id: string; status: BookingStatus; paymentStatus: BookingPaymentStatus; startAt: string } | null;
  course: { id: string; title: string } | null;
  liveSession: { id: string; title: string } | null;
  transactions: Array<{
    id: string;
    provider: string;
    providerPaymentId: string;
    amountMinor: number;
    currency: string;
    status: GatewayStatus;
    verifiedAt: string | null;
    createdAt: string;
    refunds?: Array<{
      id: string;
      amountMinor: number;
      reason: string;
      status: string;
      providerRefundId: string | null;
      createdAt: string;
    }>;
  }>;
}

export interface AdminPaymentsResponse extends PaginatedResponse<AdminPaymentOrderItem> {
  livePaymentsEnabled: boolean;
  gateway?: {
    mode: string;
    provider: string;
    status: string;
    summary: string;
    keyIdPrefix: string;
    webhookConfigured: boolean;
    distributionChannel?: string;
    directApkDigitalCheckoutEnabled?: boolean;
    storeBillingEnabled?: boolean;
  };
  summary: {
    totalOrders: number;
    capturedCount: number;
    pendingCount: number;
    failedCount: number;
    reconciliationRequiredCount: number;
    refundedCount?: number;
    refundedVolumeMinor?: number;
    capturedVolumeMinor: number;
    currency: string;
  };
  failedDiagnostics: Array<{
    id: string;
    purpose: PaymentPurpose;
    provider: string;
    amountMinor: number;
    currency: string;
    status: GatewayStatus;
    bookingId: string | null;
    courseId: string | null;
    liveSessionId?: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
}

export interface NotificationsOverviewResponse {
  campaignStats: { scheduled: number; queued: number; dispatching: number; completed: number; partiallyFailed: number; failed: number; cancelled: number };
  firebase: IntegrationHealthItem;
  deliverySupported: boolean;
  deliveryBlockerReason: string;
  audienceStats: {
    totalActiveUsers: number;
    optInUsers: number;
    publishedCourses: number;
    upcomingLiveSessions: number;
  };
  hookEvents: Array<{
    id: string;
    hookType: string;
    entityType: string;
    entityId: string;
    targetAudience: string;
    title: string;
    payload: Record<string, unknown>;
    scheduledFor: string | null;
    status: string;
    createdAt: string;
  }>;
  scheduledReminders: Array<{
    id: string;
    entityType: string;
    entityId: string;
    minutesBefore: number;
    channel: string;
    isEnabled: boolean;
    scheduledFor: string;
    status: string;
    recipient: { id: string; name: string; phoneMasked: string };
  }>;
}

export interface RemoteBanner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaRoute: string;
  imageUrl?: string | null;
  active: boolean;
  order: number;
}

export interface RemoteAnnouncement {
  id: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "highlight";
  active: boolean;
}

export interface PromotionalSection {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaRoute: string;
  active: boolean;
}

export interface PlatformUpdateConfig {
  recommendedVersion: string;
  minimumSupportedVersion: string;
  updateMode: "NONE" | "OPTIONAL" | "MANDATORY";
  releaseNotes: string;
  storeUrl: string;
}

export interface RemoteConfigPayload {
  banners: RemoteBanner[];
  announcements: RemoteAnnouncement[];
  welcomeMessage: {
    title: string;
    subtitle: string;
    body: string;
  };
  supportContact: {
    email: string;
    phone: string;
    whatsapp: string;
    hours: string;
    helpText: string;
  };
  sections: {
    coursesVisible: boolean;
    consultationsVisible: boolean;
    liveClassesVisible: boolean;
    promotionalSections: PromotionalSection[];
  };
  maintenance: {
    enabled: boolean;
    title: string;
    message: string;
    estimatedReturnAt: string | null;
  };
  featureFlags: {
    courses_enabled: boolean;
    bookings_enabled: boolean;
    live_classes_enabled: boolean;
    notifications_enabled: boolean;
    maintenance_mode: boolean;
  };
  appUpdates: {
    android: PlatformUpdateConfig;
    ios: PlatformUpdateConfig;
    updateMessage: string;
  };
}

export interface RemoteConfigOverview {
  activePublished: {
    id: string | null;
    versionNumber: number;
    publishedAt: string | null;
    configPayload: RemoteConfigPayload;
  };
  latestDraft: {
    id: string;
    versionNumber: number;
    changeSummary: string | null;
    configPayload: RemoteConfigPayload;
    updatedAt: string;
  } | null;
  defaults: RemoteConfigPayload;
  history: Array<{
    id: string;
    versionNumber: number;
    status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
    changeSummary: string | null;
    restoredFromVersionId: string | null;
    createdByName: string;
    publishedByName: string | null;
    publishedAt: string | null;
    createdAt: string;
  }>;
}

export interface RepairActionDefinition {
  key: string;
  title: string;
  explanation: string;
  requiresTargetId: boolean;
  requiresIncidentSelection?: boolean;
  targetLabel?: string;
  requiresConfirmation: boolean;
  rollbackSupported: boolean;
}

export interface DiagnosticErrorEvent {
  id: string;
  category: string;
  operationName: string;
  status: string;
  sanitizedMessage: string;
  requestId: string | null;
  resolvedAt?: string | null;
  lifecycle?: "ACTIVE_INCIDENT" | "HISTORICAL_UNRESOLVED" | "RESOLVED_HISTORICAL";
  isHistorical?: boolean;
  ageHours?: number;
  resolutionType?: "MANUAL_ACKNOWLEDGMENT" | "VERIFIED_TECHNICAL_RECOVERY" | null;
  resolutionReason?: string | null;
  createdAt: string;
}

export interface SystemDiagnosticsResponse {
  backend: {
    status: HealthStatusLevel;
    environment: string;
    appVersion: string;
    uptimeSeconds: number;
  };
  database: {
    status: HealthStatusLevel;
    latencyMs: number;
  };
  integrations: IntegrationHealthItem[];
  activeIncidents?: DiagnosticErrorEvent[];
  historicalErrors?: DiagnosticErrorEvent[];
  errorSummary?: {
    recentErrorsCount?: number;
    activeRecentCount: number;
    unresolvedHistoricalCount: number;
    confirmedOngoingCount?: number;
    resolvedHistoricalCount: number;
    manualAcknowledgmentCount?: number;
    verifiedRecoveryCount?: number;
    totalOpenIncidents: number;
    failedBackgroundCount: number;
    windowHours: number;
    displayLimits?: {
      activeIncidentsLimit: number;
      historicalErrorsLimit: number;
      backgroundJobsLimit: number;
      activeTruncated: boolean;
    };
  };
  recentApiErrors: DiagnosticErrorEvent[];
  failedBackgroundOperations: Array<{
    id: string;
    operationName: string;
    status: string;
    sanitizedMessage: string;
    requestId?: string | null;
    retryCount: number;
    createdAt: string;
  }>;
  recentRepairOperations: Array<{
    id: string;
    actionKey: string;
    targetType: string | null;
    targetId: string | null;
    status: string;
    executionResult: unknown;
    canRollback: boolean;
    rolledBackAt: string | null;
    actorName: string;
    createdAt: string;
  }>;
}
