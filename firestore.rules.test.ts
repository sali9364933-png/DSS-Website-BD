/**
 * Phase 0: Security Rules Specification & "Dirty Dozen" Payload Verification Cases
 * Target: firestore.rules (DSS Digital Platform)
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Self-role escalation on /roles/{uid}',
    collectionPath: '/roles/citizen_user_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'citizen_user_1',
      role: 'central_admin',
      assignedBy: 'citizen_user_1',
    },
  },
  {
    id: 'DD-02',
    description: 'Cross-user PII read on /users/{otherUid}/private/details',
    collectionPath: '/users/citizen_user_1/private/details',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Shadow field injection (isAutoApproved) on application create',
    collectionPath: '/applications/app_shadow_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      applicationId: 'app_shadow_01',
      trackingCode: 'DSS-2026-0001',
      applicantUid: 'citizen_user_1',
      serviceId: 'srv_old_age',
      officeId: 'off_dhaka_north',
      applicantName: 'Rahim Uddin',
      division: 'Dhaka',
      district: 'Dhaka',
      status: 'submitted',
      isAutoApproved: true,
    },
  },
  {
    id: 'DD-04',
    description: 'Identity spoofing: applicantUid !== request.auth.uid',
    collectionPath: '/applications/app_spoof_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      applicationId: 'app_spoof_01',
      trackingCode: 'DSS-2026-0002',
      applicantUid: 'victim_uid_99',
      serviceId: 'srv_old_age',
      officeId: 'off_dhaka_north',
      applicantName: 'Spoofed Applicant',
      division: 'Dhaka',
      district: 'Dhaka',
      status: 'submitted',
    },
  },
  {
    id: 'DD-05',
    description: 'State shortcutting: submitting application directly as approved',
    collectionPath: '/applications/app_shortcut_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      applicationId: 'app_shortcut_01',
      trackingCode: 'DSS-2026-0003',
      applicantUid: 'citizen_user_1',
      serviceId: 'srv_old_age',
      officeId: 'off_dhaka_north',
      applicantName: 'Citizen One',
      division: 'Dhaka',
      district: 'Dhaka',
      status: 'approved',
    },
  },
  {
    id: 'DD-06',
    description: 'Orphaned serviceId reference on application create',
    collectionPath: '/applications/app_orphan_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      applicationId: 'app_orphan_01',
      trackingCode: 'DSS-2026-0004',
      applicantUid: 'citizen_user_1',
      serviceId: 'srv_does_not_exist',
      officeId: 'off_dhaka_north',
      applicantName: 'Citizen One',
      division: 'Dhaka',
      district: 'Dhaka',
      status: 'submitted',
    },
  },
  {
    id: 'DD-07',
    description: 'Timestamp forgery on application create (client time !== request.time)',
    collectionPath: '/applications/app_time_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Document ID poisoning with invalid characters / excessive length',
    collectionPath: '/applications/bad$$$id_exceeding_bounds',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Terminal state tampering after application is approved',
    collectionPath: '/applications/app_approved_01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'under_review',
    },
  },
  {
    id: 'DD-10',
    description: 'Unscoped blanket list query on applications by unauthorized user',
    collectionPath: '/applications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Audit log tampering (update/delete attempt)',
    collectionPath: '/auditLogs/log_01',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Unverified email spoofing admin privilege',
    collectionPath: '/services/srv_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13',
    description: 'Deleting or downgrading protected primary admin Safix',
    collectionPath: '/roles/safix_primary_uid',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
];
