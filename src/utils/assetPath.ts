export function resolveAssetPath(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return `./${clean}`;
  }
  return `/${clean}`;
}
