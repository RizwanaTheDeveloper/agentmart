# AgentMart app theme

The current reference is `5GenVoice-RingMitra-v1.7.apk`. Its final `app.css` and `mitra.css` overrides supersede the earlier teal AgentMart reference.

Use this theme throughout Buyer, Seller, signup, and embedded tools:

- Primary purple: `#6534DC`; action gradient: purple to magenta `#C923C3` at 105 degrees.
- Soft pink page `#FDECF3`, with pale blue, peach, and lavender gradients; white cards with subtle plum shadows and rounded corners.
- Text `#2E2945`, secondary text `#716B82`, borders `#EDE3F1`, and lavender selected surfaces `#EFE7FB`.
- Device system fonts for body text and headings. Preserve font weights, text scaling, and readable input sizes.
- Rounded navigation with gradient selected icons. Keep existing navigation destinations and app behavior.

`buyer/src/palette.ts` is the shared color and gradient source. The existing `colors.green` name is the primary-action alias and now resolves to purple. Use `themed()` for style sheets that follow appearance changes. Both native Seller shells share `buyer/src/seller/theme.ts`.

Seller web uses matching tokens in `seller/app/redesign.css`, `dark-theme.css`, and the final `reference-theme.css` presentation layer. Regenerate `dark-theme.generated.css` with `node scripts/generate-dark-theme.mjs` from `frontend/seller` after editing the source CSS.

The reference APK has a light theme. AgentMart retains its existing dark preference with a matching purple dark variant. Preserve meaningful status colors, map imagery, and planning legends; theme their surrounding controls and panels.
