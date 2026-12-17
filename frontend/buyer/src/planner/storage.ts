import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeInput, type PlanInput } from './engine';

// Saved planner projects live on this device only.
export type Project = { id: string; savedAt: string; input: PlanInput };
const KEY = 'planner-projects-v1';

export async function loadProjects(): Promise<Project[]> {
  try { const list = JSON.parse(await AsyncStorage.getItem(KEY) || '[]'); return Array.isArray(list) ? list.filter(p => p && p.input).map((p: Project) => ({ ...p, input: normalizeInput(p.input) })) : []; } catch { return []; }
}
export async function saveProject(input: PlanInput, id?: string): Promise<Project> {
  const list = await loadProjects(), project: Project = { id: id || `p${Date.now().toString(36)}`, savedAt: new Date().toISOString(), input };
  await AsyncStorage.setItem(KEY, JSON.stringify([project, ...list.filter(p => p.id !== project.id)].slice(0, 30)));
  return project;
}
export async function deleteProject(id: string) {
  await AsyncStorage.setItem(KEY, JSON.stringify((await loadProjects()).filter(p => p.id !== id)));
}
