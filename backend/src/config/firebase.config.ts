import { registerAs } from '@nestjs/config';

// Firebase project used to verify mobile-number OTP proofs at sign-up. Leave FIREBASE_PROJECT_ID empty to keep phone verification off.
export default registerAs('firebase', () => ({
  projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
}));
