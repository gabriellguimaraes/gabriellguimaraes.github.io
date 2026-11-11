// All local URLs go through this helper so root and project-site paths work.
export function withBase(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\/+/, '')}`;
}

export function postUrl(id: string): string {
  return withBase(`blog/${id.split('/').map(encodeURIComponent).join('/')}/`);
}

export function linkUrl(url: string): string {
  return /^(https?:|mailto:|tel:)/i.test(url) ? url : withBase(url);
}
