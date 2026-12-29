// Holds the editor's form values and the small setters the steps use.
import { useState } from 'react';
import type { SellerRecord, SellerWorkspace } from '../workspace';
import { initialValues, type FormValues } from './values';

export function useEditorForm(property: SellerRecord | undefined, workspace: SellerWorkspace) {
  const [values, setValues] = useState<FormValues>(() => initialValues(property, workspace));

  const update = (patch: Partial<FormValues>) => setValues(current => ({ ...current, ...patch }));
  const setCheck = (label: string, status: string) => setValues(current => ({ ...current, checks: { ...current.checks, [label]: status } }));
  const addPhotos = (urls: string[]) => setValues(current => ({ ...current, photos: [...current.photos, ...urls] }));
  const removePhoto = (index: number) => setValues(current => ({ ...current, photos: current.photos.filter((_, i) => i !== index) }));

  return { values, update, setCheck, addPhotos, removePhoto };
}
