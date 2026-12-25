/**
 * Отложенный запуск тяжёлого (3D): страница полностью загрузилась, элемент подошёл к экрану (margin — заранее,
 * сколько до него осталось) и браузер свободен. Возвращает отмену.
 */
export function whenSeen(el: Element, run: () => void, margin = "0px") {
  let off = false;
  let idle = 0;
  const io = new IntersectionObserver(
    (e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      // Safari не знает requestIdleCallback — там короткая пауза
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(() => !off && run(), { timeout: 1500 });
      else window.setTimeout(() => !off && run(), 200);
    },
    { rootMargin: margin },
  );
  const watch = () => !off && io.observe(el);
  if (document.readyState === "complete") watch();
  else window.addEventListener("load", watch, { once: true });
  return () => {
    off = true;
    io.disconnect();
    window.removeEventListener("load", watch);
    if (idle) window.cancelIdleCallback(idle);
  };
}
