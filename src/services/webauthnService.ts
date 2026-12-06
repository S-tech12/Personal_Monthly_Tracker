import {
  browserSupportsWebAuthn,
  startRegistration,
  startAuthentication
} from '@simplewebauthn/browser';
import { API_URL } from './apiConfig';
import type { User } from '../types/auth.types';

const PASSKEY_HINT_KEY = 'voicespend_has_passkey';
const PASSKEY_EMAIL_KEY = 'voicespend_webauthn_email';

export interface RegisteredDevice {
  id: string;
  deviceName: string;
  transports?: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

const mapWebAuthnError = (err: any, mode: 'register' | 'authenticate'): string => {
  const name = err?.name || '';
  const rawMessage = String(err?.message || '');
  const lower = rawMessage.toLowerCase();

  if (
    name === 'NotSupportedError' ||
    lower.includes('not supported') ||
    lower.includes('does not support')
  ) {
    return 'Fingerprint / passkey login is not supported on this browser or device.';
  }

  if (
    name === 'SecurityError' ||
    lower.includes('rp id') ||
    lower.includes('origin') ||
    lower.includes('invalid domain') ||
    lower.includes('insecure')
  ) {
    return 'Fingerprint login cannot run on this domain. Please open the app on the official HTTPS domain.';
  }

  if (
    name === 'NotReadableError' ||
    lower.includes('screen lock') ||
    lower.includes('no authenticator') ||
    lower.includes('not enrolled') ||
    lower.includes('biometric')
  ) {
    return 'No built-in fingerprint or screen lock is set up on this device. Please enable a screen lock / fingerprint in your device settings first.';
  }

  if (name === 'InvalidStateError') {
    return 'This device is already registered for fingerprint login.';
  }

  if (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    lower.includes('cancel') ||
    lower.includes('aborted') ||
    lower.includes('timed out')
  ) {
    return mode === 'register'
      ? 'Fingerprint registration was cancelled or timed out. Make sure your device screen lock / fingerprint is enabled and try again.'
      : 'Fingerprint prompt was cancelled or timed out. Please try again or sign in with your password.';
  }

  return (
    rawMessage ||
    (mode === 'register'
      ? 'Fingerprint registration failed on this device.'
      : 'Fingerprint authentication failed.')
  );
};

const ensurePlatformAuthenticatorAvailable = async (): Promise<void> => {
  if (!webauthnService.isSupported()) {
    throw new Error('Fingerprint / passkey login is not supported on this browser or device.');
  }
  if (
    typeof PublicKeyCredential !== 'undefined' &&
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
  ) {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      throw new Error(
        'No built-in fingerprint or screen lock is available on this device. Please enable a screen lock / fingerprint in your device settings.'
      );
    }
  }
};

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

  getRememberedEmail: (): string | null => {
    try {
      const email = localStorage.getItem(PASSKEY_EMAIL_KEY);
      return email && email.trim() ? email.trim() : null;
    } catch {
      return null;
    }
  },

  setRememberedEmail: (email: string | null): void => {
    try {
      if (email && email.trim()) {
        localStorage.setItem(PASSKEY_EMAIL_KEY, email.trim().toLowerCase());
      } else {
        localStorage.removeItem(PASSKEY_EMAIL_KEY);
      }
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

  registerDevice: async (
    deviceName: string,
    currentPassword: string,
    userEmail?: string
  ): Promise<RegisteredDevice> => {
    await ensurePlatformAuthenticatorAvailable();

    const optRes = await fetch(`${API_URL}/auth/webauthn/register/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ currentPassword })
    });
    const optJson = await optRes.json();
    if (!optRes.ok) {
      throw new Error(optJson.message || 'Failed to start fingerprint registration');
    }

    let attestation;
    try {
      attestation = await startRegistration({ optionsJSON: optJson.data });
    } catch (err: any) {
      throw new Error(mapWebAuthnError(err, 'register'));
    }

    const verifyRes = await fetch(`${API_URL}/auth/webauthn/register/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ response: attestation, deviceName, currentPassword })
    });
    const verifyJson = await verifyRes.json();
    if (!verifyRes.ok) {
      throw new Error(verifyJson.message || 'Failed to verify fingerprint registration');
    }

    webauthnService.setPasskeyHint(true);
    if (userEmail) {
      webauthnService.setRememberedEmail(userEmail);
    }
    return verifyJson.data.device;
  },

  removeDevice: async (deviceId: string, currentPassword: string): Promise<void> => {
    const response = await fetch(`${API_URL}/auth/webauthn/devices/${deviceId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ currentPassword })
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.message || 'Failed to remove device');
    }
    if (json.data?.remainingCount === 0) {
      webauthnService.setPasskeyHint(false);
      webauthnService.setRememberedEmail(null);
    }
  },

  authenticateWithFingerprint: async (email?: string): Promise<User> => {
    await ensurePlatformAuthenticatorAvailable();

    const targetEmail = email?.trim() || webauthnService.getRememberedEmail() || undefined;

    const optRes = await fetch(`${API_URL}/auth/webauthn/authenticate/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: targetEmail })
    });
    const optJson = await optRes.json();
    if (!optRes.ok) {
      throw new Error(optJson.message || 'Failed to start fingerprint authentication');
    }

    let assertion;
    try {
      assertion = await startAuthentication({ optionsJSON: optJson.data });
    } catch (err: any) {
      throw new Error(mapWebAuthnError(err, 'authenticate'));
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
    if (verifyJson.data?.user?.email) {
      webauthnService.setRememberedEmail(verifyJson.data.user.email);
    }
    return verifyJson.data.user;
  }
};
