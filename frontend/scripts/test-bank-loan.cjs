// Checks the bank loan availability feature: the seller form fields, which listings show the "Bank loan" pill on buyer cards,
// and the buyer-app text. Run from frontend/: npm run test:bank-loan
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const fields = () => import('../shared/property-fields.ts');
const types = ['Plot', 'Farm land', 'Apartment', 'House', 'Commercial'];
const formKeys = (sections) => sections.flatMap(section => section.keys);

test('the seller form offers a Yes/No loan question and a free-text list of banks', async () => {
  const { propertyDetailLabels, propertyDetailOptions, numericPropertyDetails, propertyDetailGroups } = await fields();
  assert.equal(propertyDetailLabels.bankLoan, 'Bank loan available');
  assert.equal(propertyDetailLabels.loanBanks, 'Banks offering a loan');
  assert.deepEqual(propertyDetailOptions.bankLoan, ['Yes', 'No']);
  assert.equal(propertyDetailOptions.loanBanks, undefined, 'the banks are typed, not picked from a list');
  assert.ok(!numericPropertyDetails.has('bankLoan') && !numericPropertyDetails.has('loanBanks'));
  const references = propertyDetailGroups.find(group => group.title === 'Seller-stated references');
  assert.ok(references.keys.includes('bankLoan') && references.keys.includes('loanBanks'), 'the property page shows them with the other seller-stated facts');
});

test('every property type listed for sale asks about a bank loan', async () => {
  const { propertyDetailGroupsFor, propertyDetailSectionsFor } = await fields();
  for (const type of types) {
    for (const keys of [formKeys(propertyDetailGroupsFor(type, 'Sale')), formKeys(propertyDetailSectionsFor(type, 'Sale'))]) {
      assert.ok(keys.includes('bankLoan'), `${type} for sale should ask about a bank loan`);
      assert.ok(keys.includes('loanBanks'), `${type} for sale should ask which banks`);
    }
  }
});

test('rentals never ask about a bank loan', async () => {
  const { propertyDetailGroupsFor, propertyDetailSectionsFor } = await fields();
  for (const type of types) {
    for (const keys of [formKeys(propertyDetailGroupsFor(type, 'Rent')), formKeys(propertyDetailSectionsFor(type, 'Rent'))]) {
      assert.ok(!keys.includes('bankLoan') && !keys.includes('loanBanks'), `${type} for rent should not ask about a bank loan`);
    }
  }
});

test('the loan question is optional for every property type', async () => {
  const { requiredDetailsFor } = await fields();
  for (const type of types) assert.ok(!requiredDetailsFor(type).includes('bankLoan'), `${type} should not require an answer`);
});

test('the card pill shows only for an available sale listing whose seller answered Yes', async () => {
  const { bankLoanAvailable } = await fields();
  const sale = { purpose: 'Sale', status: 'Available', insights: { bankLoan: 'Yes' } };
  assert.equal(bankLoanAvailable(sale), true);
  assert.equal(bankLoanAvailable({ ...sale, status: undefined }), true, 'old listings without a status count as available');
  assert.equal(bankLoanAvailable({ ...sale, insights: { bankLoan: 'Yes', loanBanks: 'Test Bank' } }), true);
  assert.equal(bankLoanAvailable({ ...sale, insights: { bankLoan: 'No' } }), false);
  assert.equal(bankLoanAvailable({ ...sale, insights: {} }), false, 'no answer means no pill');
  assert.equal(bankLoanAvailable({ purpose: 'Sale', status: 'Available' }), false, 'a listing with no details at all');
  assert.equal(bankLoanAvailable({ ...sale, insights: { bankLoan: 'yes' } }), false, 'only the exact form answer counts');
  assert.equal(bankLoanAvailable({ ...sale, insights: { bankLoan: true } }), false, 'only the exact form answer counts');
  assert.equal(bankLoanAvailable({ ...sale, purpose: 'Rent' }), false, 'rentals never show it, even with an old Yes saved');
  assert.equal(bankLoanAvailable({ ...sale, status: 'Sold' }), false, 'sold properties no longer advertise a loan');
  assert.equal(bankLoanAvailable({ ...sale, status: 'Rented' }), false);
});

test('the fictional sample catalogue shows the pill on some sale listings and never on a rental', async () => {
  const { listings } = await import('../buyer/src/data/listings.ts');
  const { bankLoanAvailable } = await fields();
  const withLoan = listings.filter(bankLoanAvailable);
  assert.ok(withLoan.length > 0, 'preview mode should show the pill on at least one card');
  assert.ok(withLoan.length < listings.length, 'and leave it off others');
  for (const p of listings) {
    if (p.insights?.bankLoan !== undefined) assert.equal(p.purpose, 'Sale', `${p.id} is a rental with a loan answer`);
  }
});

test('the buyer card draws the pill from the shared check', () => {
  const card = readFileSync(path.join(__dirname, '../buyer/src/components.tsx'), 'utf8');
  assert.match(card, /import \{[^}]*\bbankLoanAvailable\b[^}]*\} from '\.\.\/\.\.\/shared\/property-fields'/);
  assert.match(card, /\{bankLoanAvailable\(p\) \? <View testID="bank-loan-badge"/);
  assert.match(card, /t\('Bank loan'\)/);
});

test('Hindi and Telugu have the new text, keeping the {banks} placeholder', async () => {
  const { hi } = await import('../buyer/src/i18n/hi.ts');
  const { te } = await import('../buyer/src/i18n/te.ts');
  const keys = ['Bank loan', 'Bank loan available', 'Bank loan available from {banks}', 'Banks offering a loan'];
  for (const [name, dictionary] of [['Hindi', hi], ['Telugu', te]]) {
    for (const key of keys) assert.ok(typeof dictionary[key] === 'string' && dictionary[key].trim() && dictionary[key] !== key, `${name} is missing "${key}"`);
    assert.ok(dictionary['Bank loan available from {banks}'].includes('{banks}'), `${name} dropped the {banks} placeholder`);
  }
});
