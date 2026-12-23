import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, XIcon } from "lucide-react";

import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel";
import { isVideo } from "@/lib/shop";
import { cn } from "@/lib/utils";

// Full-screen view of a set of photos and videos ("Sruthi's works"): swipe or use the arrows / arrow keys,
// tap outside or press Esc to close.
export function Lightbox({ media, title, start, open, onOpenChange }: { media: string[]; title: string; start: number; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [api, setApi] = React.useState<CarouselApi>();
  const [at, setAt] = React.useState(start);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { if (open) setAt(start); }, [open, start]);
  React.useEffect(() => {
    if (!api) return;
    const on = () => {
      setAt(api.selectedScrollSnap());
      box.current?.querySelectorAll("video").forEach((v) => v.pause());
    };
    api.on("select", on);
    return () => { api.off("select", on); };
  }, [api]);
  const multi = media.length > 1;
  const label = (k: number) => (multi ? `${title} (${k + 1} of ${media.length})` : title);
  const arrow = "absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 focus-visible:ring-[3px] focus-visible:ring-white/60 outline-none disabled:opacity-0";
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="lightbox-overlay fixed inset-0 z-50 bg-black/88 backdrop-blur-sm" />
        <DialogPrimitive.Content
          className="lightbox fixed inset-0 z-50 flex flex-col outline-none"
          onKeyDown={(e) => { if (e.key === "ArrowLeft") api?.scrollPrev(); if (e.key === "ArrowRight") api?.scrollNext(); }}
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between gap-4 px-4 pt-[max(env(safe-area-inset-top),14px)] pb-2 text-white sm:px-6">
            <DialogPrimitive.Title className="font-display truncate text-lg font-normal">{title}</DialogPrimitive.Title>
            <div className="flex items-center gap-3">
              {multi && <span className="text-sm text-white/75 tabular-nums" aria-live="polite">{at + 1} / {media.length}</span>}
              <DialogPrimitive.Close className="grid size-10 place-items-center rounded-full bg-white/15 transition hover:bg-white/25 outline-none focus-visible:ring-[3px] focus-visible:ring-white/60" aria-label="Close">
                <XIcon className="size-5" />
              </DialogPrimitive.Close>
            </div>
          </div>
          <div ref={box} className="relative min-h-0 flex-1">
            {open && (
              <Carousel setApi={setApi} opts={{ loop: false, startIndex: start }} aria-label={`${title} photos and videos`} className="size-full [&>div]:size-full">
                <CarouselContent className="ml-0 h-full">
                  {media.map((src, k) => (
                    <CarouselItem key={`${src}-${k}`} className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center px-2 pl-2 sm:px-16"
                      onClick={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}>
                      {isVideo(src)
                        ? <video src={src} controls playsInline loop autoPlay={k === start} aria-label={label(k)} className="max-h-full max-w-full rounded-lg bg-black" />
                        : <img src={src} alt={label(k)} draggable={false} className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />}
                    </CarouselItem>
                  ))}
                </CarouselContent>
              </Carousel>
            )}
            {multi && (
              <>
                <button type="button" aria-label="Previous" className={cn(arrow, "left-3 sm:left-5")} disabled={at === 0} onClick={() => api?.scrollPrev()}><ChevronLeft className="size-6" /></button>
                <button type="button" aria-label="Next" className={cn(arrow, "right-3 sm:right-5")} disabled={at === media.length - 1} onClick={() => api?.scrollNext()}><ChevronRight className="size-6" /></button>
              </>
            )}
          </div>
          {multi && (
            <div className="no-scrollbar flex justify-center gap-2 overflow-x-auto px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">
              {media.map((src, k) => (
                <button key={`t-${src}-${k}`} type="button" aria-label={`Show ${k + 1} of ${media.length}`} aria-current={k === at ? "true" : undefined}
                  onClick={() => api?.scrollTo(k)}
                  className={cn("size-14 shrink-0 overflow-hidden rounded-lg border-2 transition outline-none focus-visible:ring-[3px] focus-visible:ring-white/60", k === at ? "border-white opacity-100" : "border-transparent opacity-55 hover:opacity-90")}>
                  {isVideo(src) ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" /> : <img src={src} alt="" loading="lazy" className="size-full object-cover" />}
                </button>
              ))}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
