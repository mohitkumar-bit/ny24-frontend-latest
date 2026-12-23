import { api } from './api';

export type VerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface VerificationInfo {
  isVerified: boolean;
  status: VerificationStatus;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  canReviewAt?: string;
  hoursUntilReview?: number;
  canSubmit?: boolean;
  eligible?: boolean;
}

export type DigilockerStage =
  | 'AWAITING_CONSENT'
  | 'PENDING_ADMIN'
  | 'EXPIRED'
  | 'FAILED'
  | 'UNKNOWN'
  | string;

export const verificationService = {
  async getStatus() {
    const response = await api.get('/verification/status');
    return response.data.verification as VerificationInfo;
  },

  async getEligibility() {
    const response = await api.get('/verification/eligibility');
    return response.data as {
      eligible: boolean;
      message: string;
      verification: VerificationInfo;
    };
  },

  async startDigilocker(options?: {
    aadhaarNumber?: string;
    mobileNumber?: string;
    redirectUrl?: string;
  }) {
    const response = await api.post('/verification/aadhaar/start', {
      aadhaar_number: options?.aadhaarNumber,
      mobile_number: options?.mobileNumber,
      redirect_url: options?.redirectUrl,
    });
    return response.data as {
      success: boolean;
      message: string;
      verificationId: string;
      authorizeUrl: string;
      expiresAt?: string;
      userFlow?: string;
    };
  },

  async completeDigilocker(verificationId?: string) {
    const response = await api.post('/verification/aadhaar/complete', {
      verification_id: verificationId,
    });
    return response.data as {
      success: boolean;
      stage: DigilockerStage;
      message: string;
      verification?: VerificationInfo;
      authorizeUrl?: string;
      verificationId?: string;
    };
  },

  /** @deprecated Use startDigilocker */
  async sendAadhaarOtp(aadhaarNumber: string) {
    return this.startDigilocker({ aadhaarNumber });
  },

  /** @deprecated Use completeDigilocker */
  async verifyAadhaarAndSubmit(_aadhaarNumber: string, _otp: string) {
    return this.completeDigilocker();
  },
};

export const adminVerificationService = {
  async listPending(adminSecret: string) {
    const response = await api.get('/admin/verifications/pending', {
      headers: { 'x-admin-secret': adminSecret },
    });
    return response.data.pending;
  },

  async approve(userId: string, adminSecret: string) {
    const response = await api.post(
      `/admin/verifications/${userId}/approve`,
      {},
      { headers: { 'x-admin-secret': adminSecret } }
    );
    return response.data;
  },

  async reject(userId: string, adminSecret: string, reason?: string) {
    const response = await api.post(
      `/admin/verifications/${userId}/reject`,
      { reason },
      { headers: { 'x-admin-secret': adminSecret } }
    );
    return response.data;
  },
};
