import {
  browserSupportsWebAuthn,
  startRegistration,
  startAuthentication
} from '@simplewebauthn/browser';
import { API_URL } from './apiConfig';
import type { User } from '../types/auth.types';

const PASSKEY_HINT_KEY = 'voicespend_has_passkey';

export interface RegisteredDevice {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export const webauthnService = {
  isSupported: (): boolean => {
    try {
      return typeof window !== 'undefined' && browserSupportsWebAuthn();
    } catch {
      return false;
    }
  },

  hasPasskeyHint: (): boolean => {
    try {
      return localStorage.getItem(PASSKEY_HINT_KEY) === 'true';
    } catch {
      return false;
    }
  },

  setPasskeyHint: (val: boolean): void => {
    try {
      if (val) localStorage.setItem(PASSKEY_HINT_KEY, 'true');
      else localStorage.removeItem(PASSKEY_HINT_KEY);
    } catch {
      // ignore storage errors
    }
  },

  getDefaultDeviceName: (): string => {
    if (typeof navigator === 'undefined') return 'This Device';
    const ua = navigator.userAgent || '';
    let browser = 'Browser';
    if (ua.includes('Edg/')) browser = 'Edge';
    else if (ua.includes('Chrome/')) browser = 'Chrome';
    else if (ua.includes('Firefox/')) browser = 'Firefox';
    else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

    let os = 'Device';
    if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    return `${browser} on ${os}`;
  },

  listDevices: async (): Promise<RegisteredDevice[]> => {
    const response = await fetch(`${API_URL}/auth/webauthn/devices`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store'
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.message || 'Failed to load registered devices');
    }
    const devices: RegisteredDevice[] = json.data?.devices || [];
    webauthnService.setPasskeyHint(devices.length > 0);
    return devices;
  },

  registerDevice: async (deviceName: string): Promise<RegisteredDevice> => {
    if (!webauthnService.isSupported()) {
      throw new Error('This browser does not support fingerprint / passkey login.');
    }

    const optRes = await fetch(`${API_URL}/auth/webauthn/register/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });
    const optJson = await optRes.json();
    if (!optRes.ok) {
      throw new Error(optJson.message || 'Failed to start fingerprint registration');
    }

    let attestation;
    try {
      attestation = await startRegistration({ optionsJSON: optJson.data });
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        throw new Error('Fingerprint registration was cancelled.');
      }
      if (err?.name === 'InvalidStateError') {
        throw new Error('This device is already registered for fingerprint login.');
      }
      throw new Error(err?.message || 'Fingerprint registration failed on this device.');
    }

    const verifyRes = await fetch(`${API_URL}/auth/webauthn/register/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ response: attestation, deviceName })
    });
    const verifyJson = await verifyRes.json();
    if (!verifyRes.ok) {
      throw new Error(verifyJson.message || 'Failed to verify fingerprint registration');
    }

    webauthnService.setPasskeyHint(true);
    return verifyJson.data.device;
  },

  removeDevice: async (deviceId: string): Promise<void> => {
    const response = await fetch(`${API_URL}/auth/webauthn/devices/${deviceId}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to remove device');
    }
    if (json.data?.remainingCount === 0) {
      webauthnService.setPasskeyHint(false);
    }
  },

  authenticateWithFingerprint: async (email?: string): Promise<User> => {
    if (!webauthnService.isSupported()) {
      throw new Error('This browser does not support fingerprint login.');
    }

    const optRes = await fetch(`${API_URL}/auth/webauthn/authenticate/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: email?.trim() || undefined })
    });
    const optJson = await optRes.json();
    if (!optRes.ok) {
      throw new Error(optJson.message || 'Failed to start fingerprint authentication');
    }

    let assertion;
    try {
      assertion = await startAuthentication({ optionsJSON: optJson.data });
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        throw new Error('Fingerprint prompt was cancelled. You can try again or sign in with your password.');
      }
      throw new Error(err?.message || 'Fingerprint authentication failed.');
    }

    const verifyRes = await fetch(`${API_URL}/auth/webauthn/authenticate/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ response: assertion })
    });
    const verifyJson = await verifyRes.json();
    if (!verifyRes.ok) {
      throw new Error(verifyJson.message || 'Fingerprint verification failed');
    }

    webauthnService.setPasskeyHint(true);
    return verifyJson.data.user;
  }
};
