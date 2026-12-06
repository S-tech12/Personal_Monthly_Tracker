import toast from 'react-hot-toast';
import type { User } from '../types/auth.types';
import { webauthnService } from '../services/webauthnService';

/**
 * If the user enabled "Ask for fingerprint before sensitive actions",
 * prompts for WebAuthn verification before continuing.
 * Returns true if allowed, false if cancelled/failed.
 */
export const confirmSensitiveAction = async (user: User | null): Promise<boolean> => {
  if (!user?.requireFingerprintForSensitiveActions) {
    return true;
  }
  if (!webauthnService.isSupported()) {
    return true;
  }

  try {
    await webauthnService.authenticateWithFingerprint(user.email);
    return true;
  } catch (err: any) {
    toast.error(err?.message || 'Fingerprint verification cancelled');
    return false;
  }
};
