import { Quote } from 'lucide-react';

import { AnimatedFadeUp } from '@/components/motion/animated-fade-up';

export interface Review {
  content: string;
  user: string;
}

/** Testimonials block — three editorial quote cards. */
export const Reviews = ({ reviews }: { reviews: Review[] }) => (
  <section className="bg-primary">
    <div className="mx-auto w-full max-w-screen-2xl px-5 py-20 md:px-10 md:py-28">
      <div className="grid gap-10 md:grid-cols-3 md:gap-8">
        {reviews.map((review, i) => (
          <AnimatedFadeUp
            key={review.user}
            delay={i * 0.1}
            className="flex flex-col items-start gap-5 text-white"
          >
            <Quote className="size-8 shrink-0 text-white/50" />
            <p className="font-barlow text-[15px] leading-relaxed font-light">
              {review.content}
            </p>
            <p className="font-serif text-xl text-white/90 italic">
              {review.user}
            </p>
          </AnimatedFadeUp>
        ))}
      </div>
    </div>
  </section>
);
