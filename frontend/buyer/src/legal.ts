// Terms of use and privacy policy for the Buyer app, shown in Settings → Terms & privacy policy.
// DRAFT: written from what the app does today. Have it reviewed by a lawyer before release, and keep it in step with the app
// (for example if analytics, device location or account deletion are added). Shown in English in every app language.

// Fill these in before release. While `email` is empty, the contact sections say the details are not published yet.
export const legalContact = { company: 'iSmart Realty', email: '', address: '' };
export const legalUpdated = '10 December 2026';

export type LegalSection = { heading: string; body: string[] };

const contactLine = () => legalContact.email
  ? `Email us at ${legalContact.email}${legalContact.address ? `, or write to ${legalContact.company}, ${legalContact.address}` : ''}.`
  : 'Our contact email will be published here before the app is released.';

export const terms = (): LegalSection[] => [
  { heading: 'About these terms', body: [`These terms apply when you use the iSmart Realty Buyer app ("the app"), run by ${legalContact.company} ("we", "us"). By creating an account or using the app you agree to them. If you do not agree, please do not use the app.`] },
  { heading: 'What iSmart Realty does', body: ['iSmart Realty lets you browse properties published by sellers, save and compare them, and contact sellers through chat or WhatsApp. It also offers research tools such as maps, CRDA plot references and links to official record portals.', 'We are not a party to any deal between you and a seller. We are not a broker or agent for either side, and we do not handle payments.'] },
  { heading: 'Listings are published by sellers', body: ['Sellers write their own listings, prices and photographs. We do not check ownership, title, approvals, measurements or availability, and publication on iSmart Realty does not mean a property has been verified.', 'Map, CRDA and record information comes from public and third-party sources and may be out of date or incomplete. It does not prove ownership or that a plot is for sale.', 'Before you pay, sign or commit to anything, check the documents yourself and take independent legal and professional advice.'] },
  { heading: 'Your account', body: ['You need an account to save enquiries, chat with sellers or message them on WhatsApp. Give accurate details, keep your password private and tell us if you think someone else is using your account.', 'You must be at least 18 years old to create an account.'] },
  { heading: 'Using the app fairly', body: ['Do not:', '• send false, misleading, abusive or unlawful messages to sellers;', '• use the app to spam sellers or collect their details for other purposes;', '• copy listings or data from the app in bulk, or try to get around its limits or security;', '• pretend to be someone else.', 'We may limit, suspend or close an account that breaks these rules.'] },
  { heading: 'Third-party services', body: ['Some features rely on other services, such as Google sign-in, Google and OpenStreetMap maps, WhatsApp, and external websites opened from adverts or links. Their own terms and privacy policies apply when you use them.'] },
  { heading: 'Availability', body: ['We work to keep the app running, but it may sometimes be slow, unavailable or contain errors, and features may change. The app is provided "as is".'] },
  { heading: 'Liability', body: ['As far as the law allows, we are not responsible for losses that arise from a listing, from a seller\'s conduct, from any deal you make, or from relying on map, CRDA or record information. Nothing in these terms limits rights you have under Indian consumer law.'] },
  { heading: 'Changes to these terms', body: ['We may update these terms. We will show the new date at the top, and for important changes we will tell you in the app. Using the app after a change means you accept the updated terms.'] },
  { heading: 'Governing law', body: ['These terms are governed by the laws of India. Disputes are subject to the jurisdiction of the courts in India.'] },
  { heading: 'Contact', body: [contactLine()] },
];

export const privacy = (): LegalSection[] => [
  { heading: 'Summary', body: [`This policy explains what personal data the iSmart Realty Buyer app collects, why, and who it is shared with. ${legalContact.company} is responsible for this data. We follow India's Digital Personal Data Protection Act, 2023.`] },
  { heading: 'What we collect', body: ['• Account details: your name, email address, password (stored only in scrambled, hashed form) and, if you add it, your mobile number. If you sign in with Google, we receive your name and email address from Google.', '• What you do in the app: properties you save or compare, enquiry drafts, and the enquiries and chat messages you send to sellers.', '• Sign-in records: tokens that keep you signed in, and when they were created.', 'We do not use your device location, contacts, camera or photos, and the app does not contain analytics or advertising trackers.'] },
  { heading: 'Stored on your device', body: ['The app keeps your sign-in, your app preferences (language, theme, distance unit), your notification choices and a copy of recent listings on your device so it opens quickly. Logging out removes your sign-in from the device.'] },
  { heading: 'Why we use it', body: ['• To create and secure your account and keep you signed in.', '• To save your shortlist, comparisons and drafts.', '• To deliver your enquiries and messages to sellers and show you their replies.', '• To prevent misuse, for example by limiting how many enquiries can be sent in a short time.', 'We do not sell your personal data or use it for advertising.'] },
  { heading: 'What sellers see', body: ['When you send an enquiry, the seller and their team receive your name, email address, your message and, if your account has one, your mobile number, so they can reply or call you back. Messages you send in chat are visible to them.', 'If you choose "Message on WhatsApp", WhatsApp opens with the seller\'s number and what you send there is handled by WhatsApp.'] },
  { heading: 'Services we use', body: ['• Our servers are hosted by cloud providers (currently Render and Cloudflare), which store data on our behalf.', '• Google provides sign-in with Google and some map images.', '• Map and place information comes from OpenStreetMap, Photon, Overpass, Esri and the APCRDA GIS service. To show nearby places we send these services the location of the property you are viewing, not your own location.', '• Tapping an advert or external link opens that website, which has its own privacy policy.'] },
  { heading: 'How long we keep it', body: ['We keep your account details and activity while your account is open. Enquiries and messages stay with the seller you sent them to, as part of their records. Sign-in records expire after a set time and then stop working.'] },
  { heading: 'Your rights', body: ['You can ask us to tell you what personal data we hold about you, to correct it, or to delete your account and data, and you can withdraw consent by stopping use of the app and asking for deletion. You can update your mobile number yourself in Settings → Edit profile.', 'Deleting your account from inside the app is not available yet. Until it is, contact us using the details below and we will process your request.', 'If you are not satisfied with our response, you may complain to the Data Protection Board of India.'] },
  { heading: 'Security', body: ['Data is sent over encrypted connections, passwords are stored only as hashes, and access to your data requires your sign-in. No system is completely secure, so keep your password private.'] },
  { heading: 'Children', body: ['The app is meant for adults. We do not knowingly collect data from anyone under 18.'] },
  { heading: 'Changes to this policy', body: ['We will show the new date at the top when this policy changes, and tell you in the app about important changes.'] },
  { heading: 'Contact and grievances', body: [contactLine()] },
];
