# India property law sources for the Airaa assistant

These official texts are searched by the assistant (see `src/lib/chatbot-knowledge.ts`). `sources.json` lists each one with its title, the URL it was downloaded from, and a note.

| File | What it is |
| --- | --- |
| `rera-act-2016.txt` | Real Estate (Regulation and Development) Act, 2016 |
| `registration-act-1908.txt` | Registration Act, 1908 (central text) |
| `transfer-of-property-act-1882.txt` | Transfer of Property Act, 1882 |
| `consumer-protection-act-2019.txt` | Consumer Protection Act, 2019 |
| `telangana-real-estate-rules-2017.txt` | Telangana State Real Estate (Regulation and Development) Rules, 2017 |
| `income-tax-act-1961.txt` | Income-tax Act, 1961: extract of sections 45, 48, 50C, 54 and 194-IA only (full compiled text is at thc.nic.in) |
| `model-tenancy-act-background-note.txt` | MoHUA background note on the Model Tenancy Act (a note, not the Act) |
| `telangana-property-purchase-precautions.txt` | Telangana Registration & Stamps Department: property purchase precautions (title, EC, POA, pledged land, plan sanction, taxes) |
| `andhra-pradesh-property-purchase-precautions.txt` | Andhra Pradesh Registration Department (IGRS): Property Purchase - Precautions FAQ |
| `telangana-sale-deed-requirements.txt` | Telangana: what a sale deed must contain (seller and buyer) |
| `telangana-registration-procedure-checklist.txt` | Telangana: registration procedure, documents to bring, timelines |
| `telangana-registration-fees.txt` | Telangana Government abstract: registration fee table (Section 78) |
| `andhra-pradesh-document-registration-procedure.txt` | AP IGRS: step-by-step document registration procedure |
| `andhra-pradesh-registration-faq.txt` | AP IGRS: registration FAQ |
| `telangana-registration-faq.txt` | Telangana: FAQs on the Registration Act (one section per question) |
| `telangana-stamps-faq.txt` | Telangana: FAQs on stamp duty |
| `andhra-pradesh-stamp-duty-faq.txt` | AP IGRS: FAQs on stamp duty |
| `andhra-pradesh-nri-registration-faq.txt` | AP IGRS: NRI registration FAQ (buying and selling as an NRI) |

## Updating

1. Replace or add a `.txt` file and register it in `sources.json`. For a document without numbered sections, set `"mode": "document"` and give it `keywords`. If the document has headings written as `Heading:- text`, also set `"split": "headings"` so each heading becomes its own section.
2. For a section-based text, add its section numbers and keywords to `wanted` in `scripts/build-knowledge.mjs`. If the text contains other Acts' sections with the same numbers, add a `requiredTitles` entry.
3. Run `node scripts/build-knowledge.mjs` from `backend/`. This regenerates `src/lib/chatbot-knowledge-data.ts`, which is committed and read at runtime.
4. Run `node --test tests/chatbot-knowledge.test.mjs`.

## Still missing

- **Andhra Pradesh RERA rules and the Andhra Pradesh Section 22(A) list:** the official texts weren't found in searches or downloadable. These topics use summaries.
- **Benami Transactions Act (central):** the PDF on thc.nic.in is a scanned image with no text layer, so it can't be extracted without OCR.
- **Model Tenancy Act itself:** the MoHUA PDF link returned an error, so only the background note is included.
- **Stamp duty rates and mutation procedures:** these vary by state and are still summaries.
