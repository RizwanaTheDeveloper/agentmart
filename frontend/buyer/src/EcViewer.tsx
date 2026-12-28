// Web: government sites do not allow being shown inside another page, so ec.tsx opens them in a new tab.
// The phone apps use EcViewer.native.tsx, which has the same shape.
export type EcSite = { state: string; name: string; url: string };
export const canShowEcInApp = false;

export default function EcViewer(_props: { site: EcSite | null; onClose: () => void }) {
  return null;
}
