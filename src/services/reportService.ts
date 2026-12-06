import type { VoiceReportRequest, VoiceReportResponse } from '../types/report.types';

export const reportService = {
  sendCurrentMonthReport: async (options?: { fromDate?: string; toDate?: string }): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_URL}/reports/current-month`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify(options || {})
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Failed to send report');
    }
    return data;
  },

  sendVoiceRequestedReport: async (payload: VoiceReportRequest): Promise<VoiceReportResponse> => {
    const response = await fetch(`${API_URL}/reports/voice-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Failed to send voice requested report');
    }
    return data;
  },

  sendCrDrReport: async (
    accountId: string,
    showAdjustments = false
  ): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_URL}/reports/cr-dr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ accountId, showAdjustments })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Failed to send Cr/Dr report');
    }
    return data;
  }
};
import { API_URL } from './apiConfig';
