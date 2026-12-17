// Why a listing photo or video was refused, shared by the server check (backend/src/lib/photo-check.ts) and the Seller Studio photo picker.
// Each sentence is also a key in the Seller Studio translations.
export const photoProblems = {
  sexual: 'appears to show nudity or sexual content',
  violence: 'appears to show violence or injury',
  abuse: 'appears to contain abusive or hateful content',
  illegal: 'appears to show weapons or illegal drugs',
  other: 'appears to be inappropriate',
} as const;
export type PhotoProblem = keyof typeof photoProblems;
export const photoMessage = (name: string, reason: PhotoProblem) => `${name} ${photoProblems[reason]} and cannot be used. Choose another photo.`;
export const videoMessage = (reason: PhotoProblem) => `The video ${photoProblems[reason]} and cannot be used. Choose another video.`;
// A video is judged by still frames at these points of its length, in percent.
export const videoFramePoints = [2, 20, 40, 60, 80, 95];
