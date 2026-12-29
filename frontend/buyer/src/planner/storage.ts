import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeInput, type PlanInput } from './engine';
import { normalizeDoc, type PlanDoc } from './model';

// Saved planner projects live on this device only. `doc` is the design the person changed in the 2D editor, if any.
// cloudVersion: the version of this plan in the buyer's account, when it has been saved there.
export type Project = { id: string; savedAt: string; input: PlanInput; doc?: PlanDoc; cloudVersion?: number };
const KEY = 'planner-projects-v1';
export const MAX_PROJECTS = 30;

export async function loadProjects(): Promise<Project[]> {
  try {
    const list = JSON.parse(await AsyncStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(p => p && p.input).map((p: Project) => { const doc = p.doc ? normalizeDoc(p.doc) : null; const { doc: _old, ...rest } = p; return { ...rest, input: normalizeInput(p.input), ...(doc ? { doc } : {}) }; }) : [];
  } catch { return []; }
}
// doc: undefined keeps the design saved with this project, null removes it.
export async function saveProject(input: PlanInput, id?: string, doc?: PlanDoc | null, cloudVersion?: number): Promise<Project> {
  const list = await loadProjects(), old = id ? list.find(p => p.id === id) : undefined, keep = doc === undefined ? old?.doc : doc ?? undefined, version = cloudVersion ?? old?.cloudVersion;
  if (!old && list.length >= MAX_PROJECTS) throw Error(`You can keep ${MAX_PROJECTS} projects on this device. Delete one you no longer need, then try again.`);
  const project: Project = { id: id || `p${Date.now().toString(36)}`, savedAt: new Date().toISOString(), input, ...(keep ? { doc: keep } : {}), ...(version ? { cloudVersion: version } : {}) };
  await AsyncStorage.setItem(KEY, JSON.stringify([project, ...list.filter(p => p.id !== project.id)]));
  return project;
}
export async function deleteProject(id: string) {
  await AsyncStorage.setItem(KEY, JSON.stringify((await loadProjects()).filter(p => p.id !== id)));
}
