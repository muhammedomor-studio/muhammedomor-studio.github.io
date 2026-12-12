export const BASE_PATH = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

export function assetUrl(relPath: string): string {
  if (!relPath) return '';
  if (relPath.startsWith('http') || relPath.startsWith('data:')) {
    return relPath;
  }
  const clean = relPath.replace(/^\/+/, '');
  return `${BASE_PATH}/${clean}`;
}

export function appHref(routePath: string): string {
  const clean = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return `${BASE_PATH}${clean}` || '/';
}

export function stripBasePath(pathname: string): string {
  if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
    const stripped = pathname.slice(BASE_PATH.length);
    return stripped || '/';
  }
  return pathname || '/';
}
