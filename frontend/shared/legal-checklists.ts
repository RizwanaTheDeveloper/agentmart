// Plain-language legal checklists for the Legal tab. They need no account and no paid service, so the tab always has something useful.
// A first guide only: rules differ by state, so each list ends with the advice to confirm with a lawyer and the sub-registrar office.
export type ChecklistItem = { title: string; detail: string };
export type Checklist = { id: string; label: string; intro: string; items: ChecklistItem[] };

export const legalChecklists: Checklist[] = [
  { id: 'rent', label: 'Renting a home', intro: 'Before you pay any advance or commission.', items: [
    { title: 'Check who the owner is', detail: 'Ask for the sale deed or a recent property tax receipt, and the owner’s ID. The name on the agreement must be the owner’s. If an agent or a relative signs, ask for a written authority (power of attorney).' },
    { title: 'Agree the advance in writing', detail: 'Write down how many months of rent the advance is, when it is refunded after you leave, and what can be deducted. Pay by bank transfer or UPI and keep the receipt.' },
    { title: 'Agree the agent commission before paying', detail: 'Common terms are 15 days or 1 month of rent. Settle who pays it (you, the owner, or both) and get a receipt.' },
    { title: 'Sign a written rent agreement', detail: 'Use stamp paper of the right value for your state. An 11-month agreement is common; a lease of more than 11 months must be registered with the sub-registrar.' },
    { title: 'Make sure the agreement covers the basics', detail: 'Names and addresses, the property address, monthly rent and due date, advance and refund, lease period, notice period, yearly rent increase, who pays maintenance and utility bills, repairs, and rules on sub-letting.' },
    { title: 'Complete police verification', detail: 'Many states ask the owner or tenant to give tenant details to the local police station. Ask the owner whether it is needed in your area.' },
    { title: 'Inspect the home and take photos', detail: 'Note the condition of walls, fittings and appliances, and the electricity and water meter readings on the day you move in. Attach a list to the agreement.' },
    { title: 'Check bills, dues and society rules', detail: 'Ask for the last electricity, water and maintenance bills, confirm nothing is pending, and ask the society about tenant rules and any NOC.' },
    { title: 'Keep every receipt', detail: 'Keep proof of each rent payment. Ask for a rent receipt every month if you need it for tax purposes.' },
  ] },
  { id: 'plot', label: 'Buying a plot', intro: 'Do all of these before you pay the token advance.', items: [
    { title: 'Check the chain of title', detail: 'Get the sale deed and the earlier deeds for at least 30 years, so each owner can be traced to the seller. A lawyer should read them.' },
    { title: 'Get an Encumbrance Certificate', detail: 'It shows registered mortgages, sales and charges on the plot, usually for the last 30 years. Use the Get Encumbrance Certificate option in the app.' },
    { title: 'Match the survey number to the village records', detail: 'Check that the survey number, area and owner’s name in the revenue records match the deed. Use the Check a plot card above.' },
    { title: 'Check the layout or plot approval', detail: 'Ask for the layout approval from the planning authority (for example CRDA or DTCP) and confirm the plot number is inside the approved layout.' },
    { title: 'Check restricted and acquired land', detail: 'Confirm the survey number is not on a restricted list (such as Section 22A in Andhra Pradesh) and not under a land acquisition notice. The Check a plot card does this.' },
    { title: 'Check the land use', detail: 'The land must be converted for residential use if it was agricultural. Ask for the conversion order.' },
    { title: 'Check for court cases and disputes', detail: 'Search for cases against the seller and the plot, and ask neighbours about any boundary or inheritance dispute.' },
    { title: 'Visit and measure the plot', detail: 'Have it surveyed, confirm the boundaries and road access, and check that the area matches the documents.' },
    { title: 'Check the seller’s identity and authority', detail: 'If the plot has several owners or the seller acts on a power of attorney, every owner must sign or the power of attorney must be valid and registered.' },
    { title: 'Register the sale and update the records', detail: 'Pay stamp duty and register at the sub-registrar office, then apply for mutation of the revenue records and pay the property tax in your name.' },
  ] },
  { id: 'home', label: 'Buying a flat or house', intro: 'Check these before you sign the agreement to sell.', items: [
    { title: 'Check the title documents', detail: 'Read the sale deed and earlier deeds with a lawyer. For a flat, also check the builder’s title to the land.' },
    { title: 'Get an Encumbrance Certificate', detail: 'Confirm there is no unpaid loan or charge on the property.' },
    { title: 'Check the building approvals', detail: 'Ask for the sanctioned building plan and check the building matches it.' },
    { title: 'Check completion and occupancy certificates', detail: 'A completed building should have a Completion Certificate and an Occupancy Certificate. Be careful if either is missing.' },
    { title: 'Check RERA registration', detail: 'For a project, confirm the RERA registration number and the promised completion date on the state RERA site.' },
    { title: 'Check bank loan and mortgage status', detail: 'Ask whether the property is mortgaged. If it is, get a no-dues letter and the original documents back on completion.' },
    { title: 'Check society dues and property tax', detail: 'Get a no-dues certificate from the society and the latest property tax and electricity receipts.' },
    { title: 'Confirm the area and what is included', detail: 'Compare carpet, built-up and super built-up area with the agreement, and check the parking and any shared areas in writing.' },
    { title: 'Read the agreement to sell carefully', detail: 'Check the price, payment schedule, possession date, penalty for delay and what happens if the deal is cancelled.' },
    { title: 'Pay stamp duty and register', detail: 'Pay stamp duty, register at the sub-registrar office, and then transfer the property tax, electricity and society records to your name.' },
  ] },
  { id: 'farm', label: 'Buying farm land', intro: 'Farm land has extra rules, so check these as well.', items: [
    { title: 'Check who is allowed to buy farm land in your state', detail: 'Some states limit the purchase of agricultural land to farmers or residents. Confirm the rule before you pay anything.' },
    { title: 'Check the land records', detail: 'Get the village land records for the survey number (for example Pahani, Adangal or 1-B in Andhra Pradesh and Telangana) and check the owner, area and land type.' },
    { title: 'Check the survey sketch and boundaries', detail: 'Get the survey sketch (FMB) and have the land measured on site.' },
    { title: 'Check that the land can be sold', detail: 'Assigned, inam, ceiling or temple land often cannot be sold. Ask the revenue office to confirm.' },
    { title: 'Get an Encumbrance Certificate', detail: 'Check for loans taken against the land, including crop and farm loans.' },
    { title: 'Check road access and water', detail: 'Confirm there is a legal road to the land and what water source (canal, borewell, tank) it has and who owns it.' },
    { title: 'Check for disputes and tenants', detail: 'Ask about cases, family shares, and anyone else who farms or lives on the land.' },
    { title: 'Check the conversion rules if you plan to build', detail: 'Farm land must be converted before you build on it. Ask the revenue office what is allowed.' },
    { title: 'Register and update the records', detail: 'Register the sale, then apply for mutation so the revenue records show you as the owner.' },
  ] },
];

export const checklistNote = 'A first guide, not legal advice. Rules differ by state. Confirm with a lawyer and the sub-registrar office before you pay.';
