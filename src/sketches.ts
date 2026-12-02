const staticSvgs = import.meta.glob<string>('./assets/exercises/*.svg', { query: '?raw', import: 'default', eager: true });
const animatedSvgs = import.meta.glob<string>('./assets/exercises/animated/*.svg', { query: '?raw', import: 'default', eager: true });

const byId = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([path, svg]) => [path.split('/').pop()!.replace('.svg', ''), svg]));

export const staticSketch: Record<string, string> = byId(staticSvgs);
export const animatedSketch: Record<string, string> = byId(animatedSvgs);
