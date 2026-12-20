import { EditorialTitle } from "@/components/ui/editorial-title";

export function HomeVideo() {
  return (
    <section
      aria-labelledby="home-video-title"
      className="border-border/80 border-t bg-zinc-50/60 px-5 py-20 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-5xl">
        <h2
          className="text-center text-[clamp(2rem,4vw,3rem)] leading-[1.12] text-zinc-950"
          id="home-video-title"
        >
          <EditorialTitle>See PDFForge in action</EditorialTitle>
        </h2>
        <div className="mt-8 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm sm:mt-10">
          <video
            aria-label="PDFForge introduction video"
            className="aspect-video h-auto w-full bg-zinc-950"
            controls
            height={720}
            playsInline
            poster="/videos/pdfforge-intro.webp"
            preload="none"
            width={1280}
          >
            <source src="/videos/pdfforge-intro.mp4" type="video/mp4" />
            <a href="/videos/pdfforge-intro.mp4">Watch the PDFForge video</a>
          </video>
        </div>
      </div>
    </section>
  );
}
