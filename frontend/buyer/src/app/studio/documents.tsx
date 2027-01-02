// Documents with no web page underneath: list, upload, download and delete against the Seller server.
import { useState } from 'react';
import type { Item } from '../../../../shared/seller-lib/model';
import DocumentsScreen from '../../seller/screens/DocumentsScreen';
import { DeleteDocument, UploadDocument } from '../../seller/components/DocumentDialogs';
import StudioPage from '../../seller/components/StudioPage';

export default function Documents() {
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<Item | null>(null);
  return <StudioPage page="Documents">{({ data, origin, theme, language, perform }) => <>
    <DocumentsScreen data={data} origin={origin} theme={theme} language={language} onUpload={() => setUploading(true)} onDelete={row => setRemoving(data.records.filter(r => r.kind === 'document')[row] ?? null)} />
    {uploading && <UploadDocument properties={data.records.filter(r => r.kind === 'property')} theme={theme} language={language} perform={perform} onClose={() => setUploading(false)} />}
    {removing && <DeleteDocument document={removing} theme={theme} language={language} perform={perform} onClose={() => setRemoving(null)} />}
  </>}</StudioPage>;
}
