type Kid = Node | string | null | undefined | false;
/** Small element builder: el('button.big', { onclick }, 'text'). */
export function el<T extends HTMLElement = HTMLElement>(spec: string, props: Record<string, any> = {}, ...kids: Kid[]): T {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag || 'div') as T;
  if (cls.length) e.className = cls.join(' ');
  for (const k in props) if (k in e) (e as any)[k] = props[k]; else e.setAttribute(k, props[k]);
  e.append(...kids.filter((k): k is Node | string => !!k || k === ''));
  return e;
}
