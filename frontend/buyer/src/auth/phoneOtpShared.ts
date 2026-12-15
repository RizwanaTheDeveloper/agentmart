// Shared by phoneOtp.ts (installed app, native Firebase) and phoneOtp.web.ts (website, Firebase JS SDK).

// Mobile numbers in this app are Indian (+91): 10 digits, optionally typed with 91 or +91 in front.
export function toIndianE164(input: string): string {
  const digits = input.replace(/\D/g, '');
  return `+91${digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits}`;
}

export function friendly(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  if (code.endsWith('invalid-phone-number')) return 'Enter a valid 10-digit mobile number.';
  if (code.endsWith('too-many-requests')) return 'Too many attempts. Wait a few minutes and try again.';
  if (code.endsWith('invalid-verification-code')) return 'That code is incorrect. Check the SMS and try again.';
  if (code.endsWith('code-expired') || code.endsWith('session-expired')) return 'The code has expired. Request a new one.';
  if (code.endsWith('quota-exceeded')) return 'SMS limit reached for today. Try again later.';
  if (code.endsWith('app-not-authorized') || code.endsWith('missing-client-identifier')) return 'This app version is not set up for mobile verification yet.';
  if (code.endsWith('network-request-failed')) return 'No internet connection. Check your network and try again.';
  // Set-up problems in the Firebase project: the app owner has to fix these in the Firebase console.
  if (code.endsWith('operation-not-allowed')) return 'Mobile verification is switched off for this app. Please try again later.';
  if (code.endsWith('billing-not-enabled')) return 'SMS codes are not available for this app yet. Please try again later.';
  if (code.endsWith('captcha-check-failed') || code.endsWith('web-context-cancelled') || code.endsWith('invalid-app-credential')) return 'The security check was not completed. Try again.';
  if (code.endsWith('unauthorized-domain')) return 'SMS verification is not set up for this website yet. Use the installed iSmart Realty app.';
  // Anything else: keep the code in the message so a failed attempt can be diagnosed from a screenshot.
  return code ? `Could not verify your mobile number (${code.replace(/^auth\//, '')}). Try again.` : 'Could not verify your mobile number. Try again.';
}
