import React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

interface UseLandingAnimationsOptions {
  rootRef: React.RefObject<HTMLDivElement | null>;
  prefersReducedMotion: boolean | null;
  language: string;
  onActiveStepChange?: (stepIdx: number) => void;
}

/**
 * Orchestrates GSAP entrance, ScrollTrigger parallax/timeline, and tactile pointer
 * micro-interactions across the KINDO landing page while respecting reduced motion.
 */
export function useLandingAnimations({
  rootRef,
  prefersReducedMotion,
  language,
  onActiveStepChange,
}: UseLandingAnimationsOptions) {
  const hasPlayedHeroRef = React.useRef(false);
  const stepCallbackRef = React.useRef(onActiveStepChange);
  stepCallbackRef.current = onActiveStepChange;

  // 1. Hero entrance & language-switch typography reveal
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion) return;

    const isInitialMount = !hasPlayedHeroRef.current;
    hasPlayedHeroRef.current = true;

    const ctx = gsap.context(() => {
      const heroWords = gsap.utils.toArray<HTMLElement>('[data-gsap="hero-word"]');
      const growthArc = root.querySelector<SVGPathElement>('[data-gsap="hero-growth-arc"]');

      if (growthArc) {
        const length = growthArc.getTotalLength();
        gsap.set(growthArc, {
          strokeDasharray: length,
          strokeDashoffset: length,
          opacity: 1,
        });
      }

      if (!isInitialMount) {
        if (heroWords.length > 0) {
          gsap.fromTo(
            heroWords,
            { yPercent: 60, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              duration: 0.45,
              stagger: 0.03,
              ease: "power3.out",
              clearProps: "transform,opacity",
            },
          );
        }
        if (growthArc) {
          gsap.to(growthArc, {
            strokeDashoffset: 0,
            duration: 0.65,
            delay: 0.15,
            ease: "power2.out",
          });
        }
        return;
      }

      const tl = gsap.timeline({ delay: 0.16 });

      tl.from('[data-gsap="nav-pill"]', {
        y: -36,
        opacity: 0,
        scale: 0.96,
        duration: 0.75,
        ease: "power4.out",
        clearProps: "transform,opacity",
      })
        .from(
          '[data-gsap="hero-badge"]',
          {
            y: 16,
            opacity: 0,
            scale: 0.94,
            duration: 0.55,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
          "-=0.45",
        )
        .from(
          heroWords,
          {
            yPercent: 115,
            opacity: 0,
            rotateZ: 1.5,
            duration: 0.85,
            stagger: 0.055,
            ease: "power4.out",
            clearProps: "transform,opacity",
          },
          "-=0.35",
        );

      if (growthArc) {
        tl.to(
          growthArc,
          {
            strokeDashoffset: 0,
            duration: 0.9,
            ease: "power2.out",
          },
          "-=0.45",
        );
      }

      tl.from(
        '[data-gsap="hero-copy"]',
        {
          y: 22,
          opacity: 0,
          duration: 0.7,
          ease: "power3.out",
          clearProps: "transform,opacity",
        },
        "-=0.6",
      )
        .from(
          '[data-gsap="hero-cta-wrap"]',
          {
            y: 18,
            opacity: 0,
            scale: 0.94,
            duration: 0.65,
            ease: "back.out(1.4)",
            clearProps: "transform,opacity",
          },
          "-=0.45",
        )
        .from(
          '[data-gsap="hero-trust-item"]',
          {
            y: 14,
            opacity: 0,
            duration: 0.5,
            stagger: 0.08,
            ease: "power2.out",
            clearProps: "transform,opacity",
          },
          "-=0.35",
        )
        .from(
          '[data-gsap="hero-chapter-bar"]',
          {
            x: 24,
            opacity: 0,
            duration: 0.6,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
          "-=0.45",
        );
    }, root);

    return () => ctx.revert();
  }, [rootRef, prefersReducedMotion, language]);

  // 2. ScrollTriggers, ambient motion, and pointer micro-interactions
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion) return;

    const cleanups: Array<() => void> = [];

    const ctx = gsap.context(() => {
      const finePointer =
        typeof window !== "undefined" &&
        window.matchMedia("(pointer: fine)").matches;

      /**
       * Bulletproof ScrollTrigger reveal helper:
       * Guarantees targets never remain stuck at opacity: 0 on fast scrolls,
       * anchor jumps, or dynamic layout shifts.
       */
      const revealOnScroll = (
        targets: gsap.TweenTarget,
        fromVars: gsap.TweenVars,
        trigger: Element,
        options?: {
          start?: string;
          duration?: number;
          stagger?: number | gsap.StaggerVars;
          ease?: string;
          delay?: number;
        },
      ) => {
        const tween = gsap.fromTo(
          targets,
          { opacity: 0, ...fromVars },
          {
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            duration: options?.duration ?? 0.75,
            stagger: options?.stagger ?? 0,
            delay: options?.delay ?? 0,
            ease: options?.ease ?? "power3.out",
            clearProps: "transform,opacity",
            paused: true,
          },
        );

        const st = ScrollTrigger.create({
          trigger,
          start: options?.start ?? "top 88%",
          once: true,
          onEnter: () => {
            tween.play();
          },
          onEnterBack: () => {
            tween.progress(1);
          },
          onRefresh: (self) => {
            if (self.progress > 0 && tween.progress() === 0) {
              tween.progress(1);
            }
          },
        });

        const rect = trigger.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.92) {
          tween.play();
          st.kill();
        }
      };

      // Ambient hero glow orbs (organic breathing float)
      gsap.to('[data-gsap="hero-orb-1"]', {
        x: 28,
        y: -22,
        scale: 1.12,
        duration: 7,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
      gsap.to('[data-gsap="hero-orb-2"]', {
        x: -24,
        y: 20,
        scale: 1.08,
        duration: 9,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      // Live beacon pulse on hero AI badge
      gsap.to('[data-gsap="hero-badge-ring"]', {
        scale: 2.3,
        opacity: 0,
        duration: 1.8,
        repeat: -1,
        ease: "power2.out",
      });

      // Nav pill subtle elevation when scrolling past top hero
      const navSurface = root.querySelector<HTMLElement>('[data-gsap="nav-surface"]');
      if (navSurface) {
        ScrollTrigger.create({
          start: "80px top",
          onEnter: () => {
            gsap.to(navSurface, {
              borderColor: "rgba(195, 242, 102, 0.24)",
              boxShadow:
                "0 20px 50px rgba(0, 0, 0, 0.7), 0 0 28px rgba(195, 242, 102, 0.08)",
              duration: 0.35,
              ease: "power2.out",
            });
          },
          onLeaveBack: () => {
            gsap.to(navSurface, {
              borderColor: "rgba(255, 255, 255, 0.15)",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
              duration: 0.35,
              ease: "power2.out",
            });
          },
        });
      }

      // Hero scroll-linked depth parallax
      const heroSection = root.querySelector<HTMLElement>("#beranda");
      if (heroSection) {
        gsap.to('[data-gsap="hero-video-parallax"]', {
          scale: 1.09,
          yPercent: 12,
          opacity: 0.45,
          ease: "none",
          scrollTrigger: {
            trigger: heroSection,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });

        gsap.to('[data-gsap="hero-editorial"]', {
          y: -48,
          opacity: 0.28,
          ease: "none",
          scrollTrigger: {
            trigger: heroSection,
            start: "10% top",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      // Magnetic CTA buttons (desktop pointer: fine only)
      if (finePointer) {
        const magnetics = gsap.utils.toArray<HTMLElement>('[data-gsap="magnetic-cta"]');
        magnetics.forEach((btn) => {
          const xTo = gsap.quickTo(btn, "x", { duration: 0.35, ease: "power3.out" });
          const yTo = gsap.quickTo(btn, "y", { duration: 0.35, ease: "power3.out" });
          const icon = btn.querySelector<HTMLElement>('[data-gsap="magnetic-arrow"]');
          const iconXTo = icon
            ? gsap.quickTo(icon, "x", { duration: 0.3, ease: "power3.out" })
            : null;

          const onMove = (e: PointerEvent) => {
            const rect = btn.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width - 0.5;
            const relY = (e.clientY - rect.top) / rect.height - 0.5;
            xTo(relX * 14);
            yTo(relY * 10);
            iconXTo?.(4);
          };

          const onLeave = () => {
            xTo(0);
            yTo(0);
            iconXTo?.(0);
          };

          btn.addEventListener("pointermove", onMove);
          btn.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            btn.removeEventListener("pointermove", onMove);
            btn.removeEventListener("pointerleave", onLeave);
          });
        });
      }

      // SECTION 2: Fitur Unggulan (Bento Grid)
      const fiturSection = root.querySelector<HTMLElement>("#fitur");
      if (fiturSection) {
        gsap.from('[data-gsap="fitur-line"]', {
          scaleX: 0,
          transformOrigin: "left center",
          duration: 0.8,
          ease: "power3.out",
          scrollTrigger: {
            trigger: fiturSection,
            start: "top 86%",
            once: true,
          },
        });

        revealOnScroll(
          '[data-gsap="fitur-header"]',
          { y: 26 },
          fiturSection,
          { start: "top 86%", stagger: 0.12 },
        );

        const bentoCards = gsap.utils.toArray<HTMLElement>('[data-gsap="bento-card"]');
        if (bentoCards.length > 0) {
          revealOnScroll(
            bentoCards,
            { y: 40, scale: 0.97 },
            bentoCards[0],
            { start: "top 88%", duration: 0.8, stagger: 0.14 },
          );
        }

        // Bento spotlight cursor glow
        if (finePointer) {
          bentoCards.forEach((card) => {
            const spot = card.querySelector<HTMLElement>('[data-gsap="bento-spotlight"]');
            if (!spot) return;

            const onMove = (e: PointerEvent) => {
              const rect = card.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              card.style.setProperty("--spot-x", `${x}px`);
              card.style.setProperty("--spot-y", `${y}px`);
              gsap.to(spot, { opacity: 1, duration: 0.25, overwrite: "auto" });
            };

            const onLeave = () => {
              gsap.to(spot, { opacity: 0, duration: 0.4, overwrite: "auto" });
            };

            card.addEventListener("pointermove", onMove);
            card.addEventListener("pointerleave", onLeave);
            cleanups.push(() => {
              card.removeEventListener("pointermove", onMove);
              card.removeEventListener("pointerleave", onLeave);
            });
          });
        }

        // Preview image parallax + sheen sweep inside Card 1
        const previewImg = root.querySelector<HTMLElement>('[data-gsap="bento-preview-img"]');
        if (previewImg) {
          gsap.fromTo(
            previewImg,
            { yPercent: -4 },
            {
              yPercent: 4,
              ease: "none",
              scrollTrigger: {
                trigger: previewImg,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        }

        const shimmer = root.querySelector<HTMLElement>('[data-gsap="bento-shimmer"]');
        if (shimmer) {
          gsap.fromTo(
            shimmer,
            { xPercent: -120, opacity: 0 },
            {
              xPercent: 220,
              opacity: 0.5,
              duration: 1.4,
              ease: "power2.inOut",
              scrollTrigger: {
                trigger: shimmer,
                start: "top 86%",
                once: true,
              },
            },
          );
        }

        // Age counter (0 -> 6)
        const ageCounter = root.querySelector<HTMLElement>('[data-gsap="age-counter"]');
        if (ageCounter) {
          const counterObj = { val: 0 };
          gsap.to(counterObj, {
            val: 6,
            duration: 1.1,
            ease: "power2.out",
            scrollTrigger: {
              trigger: ageCounter,
              start: "top 90%",
              once: true,
            },
            onUpdate: () => {
              ageCounter.textContent = String(Math.round(counterObj.val));
            },
          });
        }

        // Card 2: Development Index Gauge, Sparkline & Optimal Badge
        const gaugeFill = root.querySelector<HTMLElement>('[data-gsap="gauge-fill"]');
        const gaugeValue = root.querySelector<HTMLElement>('[data-gsap="gauge-value"]');
        const gaugeBadge = root.querySelector<HTMLElement>('[data-gsap="gauge-badge"]');
        const sparklinePath = root.querySelector<SVGPathElement>('[data-gsap="sparkline-path"]');

        if (gaugeFill) {
          gsap.fromTo(
            gaugeFill,
            { scaleX: 0 },
            {
              scaleX: 0.86,
              duration: 1.35,
              ease: "power3.out",
              transformOrigin: "left center",
              scrollTrigger: {
                trigger: gaugeFill,
                start: "top 90%",
                once: true,
              },
            },
          );
        }

        if (gaugeValue) {
          const scoreObj = { val: 0 };
          gsap.to(scoreObj, {
            val: 86,
            duration: 1.35,
            ease: "power3.out",
            scrollTrigger: {
              trigger: gaugeValue,
              start: "top 90%",
              once: true,
            },
            onUpdate: () => {
              gaugeValue.textContent = `${Math.round(scoreObj.val)}%`;
            },
          });
        }

        if (gaugeBadge) {
          revealOnScroll(
            gaugeBadge,
            { scale: 0.72 },
            gaugeBadge,
            { start: "top 90%", duration: 0.55, delay: 0.35, ease: "back.out(2)" },
          );
        }

        if (sparklinePath) {
          const sparkLen = sparklinePath.getTotalLength();
          gsap.set(sparklinePath, {
            strokeDasharray: sparkLen,
            strokeDashoffset: sparkLen,
          });
          gsap.to(sparklinePath, {
            strokeDashoffset: 0,
            duration: 1.4,
            ease: "power2.out",
            scrollTrigger: {
              trigger: sparklinePath,
              start: "top 92%",
              once: true,
            },
          });
        }

        // Card 3: Gentle organic float on stethoscope icon
        gsap.to('[data-gsap="nakes-pulse"]', {
          y: -3,
          duration: 1.8,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }

      // SECTION 3: Cara Kerja (Scroll-Driven Growth Timeline)
      const stepsSection = root.querySelector<HTMLElement>("#cara-kerja");
      if (stepsSection) {
        revealOnScroll(
          '[data-gsap="steps-intro"]',
          { x: -28 },
          stepsSection,
          { start: "top 86%", duration: 0.8 },
        );

        const stepsList = root.querySelector<HTMLElement>('[data-gsap="steps-list"]');
        const timelineFill = root.querySelector<HTMLElement>('[data-gsap="timeline-fill"]');
        const stepCards = gsap.utils.toArray<HTMLElement>('[data-gsap="step-card"]');

        if (stepsList && timelineFill) {
          gsap.fromTo(
            timelineFill,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: "none",
              transformOrigin: "top center",
              scrollTrigger: {
                trigger: stepsList,
                start: "top 72%",
                end: "bottom 64%",
                scrub: 0.45,
              },
            },
          );
        }

        // Reveal each step card individually so no card ever stays hidden on fast scroll/jumps
        stepCards.forEach((card, idx) => {
          revealOnScroll(
            card,
            { x: 28 },
            card,
            { start: "top 90%", duration: 0.65, delay: idx * 0.04 },
          );

          ScrollTrigger.create({
            trigger: card,
            start: "top 68%",
            end: "bottom 42%",
            onEnter: () => stepCallbackRef.current?.(idx),
            onEnterBack: () => stepCallbackRef.current?.(idx),
          });
        });
      }

      // SECTION 4: Tim Kami (Center-out fan & 3D pointer tilt)
      const teamSection = root.querySelector<HTMLElement>("#tim-kami");
      if (teamSection) {
        revealOnScroll(
          '[data-gsap="team-header"]',
          { y: 26 },
          teamSection,
          { start: "top 86%", duration: 0.75 },
        );

        const teamCards = gsap.utils.toArray<HTMLElement>('[data-gsap="team-card"]');
        if (teamCards.length > 0) {
          revealOnScroll(
            teamCards,
            { y: 44, scale: 0.92 },
            teamCards[0],
            {
              start: "top 90%",
              duration: 0.8,
              stagger: {
                each: 0.09,
                from: "center",
              },
            },
          );

          if (finePointer) {
            teamCards.forEach((card) => {
              const inner = card.querySelector<HTMLElement>('[data-gsap="team-card-inner"]');
              if (!inner) return;

              gsap.set(inner, { transformPerspective: 900, transformStyle: "preserve-3d" });
              const rX = gsap.quickTo(inner, "rotateX", { duration: 0.35, ease: "power2.out" });
              const rY = gsap.quickTo(inner, "rotateY", { duration: 0.35, ease: "power2.out" });
              const yLift = gsap.quickTo(inner, "y", { duration: 0.35, ease: "power2.out" });

              const onMove = (e: PointerEvent) => {
                const rect = card.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width - 0.5;
                const ny = (e.clientY - rect.top) / rect.height - 0.5;
                rY(nx * 13);
                rX(-ny * 13);
                yLift(-6);
              };

              const onLeave = () => {
                rX(0);
                rY(0);
                yLift(0);
              };

              card.addEventListener("pointermove", onMove);
              card.addEventListener("pointerleave", onLeave);
              cleanups.push(() => {
                card.removeEventListener("pointermove", onMove);
                card.removeEventListener("pointerleave", onLeave);
              });
            });
          }
        }
      }

      // SECTION 5: Footer reveal
      const footer = root.querySelector<HTMLElement>('[data-gsap="landing-footer"]');
      if (footer) {
        revealOnScroll(
          '[data-gsap="footer-reveal"]',
          { y: 22 },
          footer,
          { start: "top 94%", duration: 0.7, stagger: 0.1 },
        );
      }

      // Refresh ScrollTrigger when fonts settle or lazy images change document height
      if (typeof document !== "undefined" && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          ScrollTrigger.refresh();
        });
      }

      if (typeof ResizeObserver !== "undefined") {
        let lastHeight = root.scrollHeight;
        let rafId = 0;
        const resizeObserver = new ResizeObserver(() => {
          const nextHeight = root.scrollHeight;
          if (Math.abs(nextHeight - lastHeight) > 4) {
            lastHeight = nextHeight;
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
              ScrollTrigger.refresh();
            });
          }
        });
        resizeObserver.observe(root);
        cleanups.push(() => {
          cancelAnimationFrame(rafId);
          resizeObserver.disconnect();
        });
      }
    }, root);

    return () => {
      cleanups.forEach((fn) => fn());
      ctx.revert();
    };
  }, [rootRef, prefersReducedMotion]);
}
