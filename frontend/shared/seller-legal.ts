// Terms & Conditions for Seller Studio, shown in Settings → Terms & Conditions.
// DRAFT: written from what Seller Studio does today, in the same form as the Buyer app's terms (frontend/buyer/src/legal.ts).
// Have it reviewed by a lawyer before release and keep it in step with the app. Shown in English in every language.

// Fill these in before release. While `email` is empty, the contact section says the details are not published yet.
export const sellerLegalContact = { company: 'iSmart Realty', email: '', address: '' };
export const sellerLegalUpdated = '11 December 2026';

export type LegalSection = { heading: string; body: string[] };

const contactLine = () => sellerLegalContact.email
  ? `Email us at ${sellerLegalContact.email}${sellerLegalContact.address ? `, or write to ${sellerLegalContact.company}, ${sellerLegalContact.address}` : ''}.`
  : 'Our contact email will be published here before Seller Studio is released.';

export const sellerTerms = (): LegalSection[] => [
  { heading: 'About these terms', body: [`These terms apply when you use iSmart Realty Seller Studio ("Seller Studio"), run by ${sellerLegalContact.company} ("we", "us"). By signing in or using Seller Studio you agree to them, on your own behalf and for the business or workspace you act for. If you do not agree, please do not use Seller Studio.`] },
  { heading: 'What Seller Studio does', body: ['Seller Studio lets sellers, agents and their teams keep a private property inventory, publish listings to buyers in the iSmart Realty app, store private property documents, and reply to and follow up on buyer enquiries.', 'We are not a party to any deal between you and a buyer. We are not a broker or agent for either side, and we do not handle payments.'] },
  { heading: 'Your account and workspace', body: ['You sign in with an iSmart Realty seller account. Keep your password private and tell us if you think someone else is using your account.', 'The workspace owner and managers decide who joins the workspace, what role each member has, and whether a member stays active. You are responsible for what members of your workspace do in it.', 'You must be at least 18 years old to use Seller Studio.'] },
  { heading: 'Publishing listings', body: ['New properties start as private drafts that only your workspace can see. A listing is shown to buyers only after you publish it, and you can withdraw it at any time.', 'When you publish a listing you confirm that you own the property or are authorised by its owner to advertise it, and that its title, price, area, photographs and other details are accurate and not misleading.', 'Keep listings up to date. Withdraw a listing, or mark it unavailable, once the property is sold, let or no longer offered.', 'We may hide or remove a listing that appears false, misleading, duplicated or unlawful, or that we are asked to remove by a competent authority.'] },
  { heading: 'Photos and documents', body: ['Only upload photographs and documents that you have the right to use. Photographs you publish with a listing are shown to buyers.', 'Documents you upload are kept private to your workspace and are never shown to buyers. You remain responsible for having permission to store them, especially where they contain other people\'s personal details.'] },
  { heading: 'Buyer enquiries', body: ['Buyers can send enquiries about your published listings. Use their details only to respond to that enquiry and arrange visits, and not for unrelated marketing.', 'Reply honestly and respectfully. Do not ask buyers for payments, advances or personal documents through Seller Studio messages.'] },
  { heading: 'Using Seller Studio fairly', body: ['Do not:', '• publish properties you are not authorised to advertise, or fake or bait listings;', '• send false, abusive, threatening or unlawful messages to buyers;', '• copy data from iSmart Realty in bulk, or try to get around its limits or security;', '• share your sign-in with people outside your workspace, or pretend to be someone else.', 'We may limit, suspend or close an account or workspace that breaks these rules.'] },
  { heading: 'Maps and public records', body: ['Map, CRDA and other reference information comes from public and third-party sources and may be out of date or incomplete. It does not prove ownership, approvals or boundaries. Check official records before relying on it.'] },
  { heading: 'Third-party services', body: ['Some features rely on other services, such as OpenStreetMap and Google maps, and Google sign-in if you use it. Their own terms and privacy policies apply when you use them.'] },
  { heading: 'Availability', body: ['We work to keep Seller Studio running, but it may sometimes be slow, unavailable or contain errors, and features may change. Seller Studio is provided "as is". Keep your own copies of important documents.'] },
  { heading: 'Liability', body: ['As far as the law allows, we are not responsible for losses that arise from a buyer\'s conduct, from any deal you make, from content you publish, or from relying on map, CRDA or record information. You are responsible for the listings, photographs, documents and messages you and your workspace add. Nothing in these terms limits rights you have under Indian law.'] },
  { heading: 'Changes to these terms', body: ['We may update these terms. We will show the new date at the top, and for important changes we will tell you in Seller Studio. Using Seller Studio after a change means you accept the updated terms.'] },
  { heading: 'Governing law', body: ['These terms are governed by the laws of India. Disputes are subject to the jurisdiction of the courts in India.'] },
  { heading: 'Contact', body: [contactLine()] },
];
