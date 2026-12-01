import { useLayoutEffect, useRef, useState } from 'react';

/** Tracks an element's content width so SVG charts can render at real pixel size. */
export function useElementWidth(initial = 600) {
  const ref = useRef(null);
  const [width, setWidth] = useState(initial);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.getBoundingClientRect().width || initial);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [initial]);

  return [ref, width];
}
