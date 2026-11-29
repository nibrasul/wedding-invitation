'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

type RsvpStatus = 'attending' | 'maybe' | 'declined';

function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'server';
  const key = 'nikkah_visitor_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

async function trackEvent(
  type: 'page_view' | 'scratch_reveal' | 'music_play' | 'map_click' | 'qr_click'
) {
  try {
    const visitorId = getOrCreateVisitorId();
    await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        visitorId,
        referrer: typeof document !== 'undefined' ? document.referrer : '',
        path: typeof window !== 'undefined' ? window.location.pathname : '/',
      }),
      keepalive: true,
    });
  } catch {
    // Ignore tracking network errors so UX is never disrupted
  }
}

export default function InvitationClient() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const petalsRef = useRef<HTMLDivElement | null>(null);
  const scratchTrackedRef = useRef(false);
  const musicTrackedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isScratched, setIsScratched] = useState(false);
  const [hintHidden, setHintHidden] = useState(false);

  const [countdown, setCountdown] = useState({
    days: '000',
    hours: '00',
    minutes: '00',
    seconds: '00',
  });

  // RSVP state
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [status, setStatus] = useState<RsvpStatus>('attending');
  const [guestsCount, setGuestsCount] = useState(1);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rsvpFeedback, setRsvpFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Track initial page view
  useEffect(() => {
    trackEvent('page_view');
  }, []);

  // Floating petals
  useEffect(() => {
    const container = petalsRef.current;
    if (!container) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    container.innerHTML = '';
    for (let i = 0; i < 18; i += 1) {
      const petal = document.createElement('span');
      petal.className = 'petal';
      petal.style.left = `${Math.random() * 100}%`;
      petal.style.setProperty('--size', `${8 + Math.random() * 10}px`);
      petal.style.setProperty('--duration', `${10 + Math.random() * 10}s`);
      petal.style.setProperty('--delay', `${-Math.random() * 14}s`);
      petal.style.setProperty('--sway', `${(Math.random() - 0.5) * 90}px`);
      petal.style.setProperty('--opacity', `${0.25 + Math.random() * 0.35}`);
      container.appendChild(petal);
    }
  }, []);

  // Scroll reveal
  useEffect(() => {
    const sections = document.querySelectorAll('.section');
    if (!sections.length) return;

    if (!('IntersectionObserver' in window)) {
      sections.forEach((sec) => sec.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 }
    );

    sections.forEach((sec, index) => {
      if (index === 0) {
        sec.classList.add('is-visible');
      } else {
        observer.observe(sec);
      }
    });

    return () => observer.disconnect();
  }, []);

  // Live countdown to 2027-01-03T12:00:00+05:30
  useEffect(() => {
    const targetTime = new Date('2027-01-03T12:00:00+05:30').getTime();

    const update = () => {
      const diff = Math.max(0, targetTime - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);

      setCountdown({
        days: String(days).padStart(3, '0'),
        hours: String(hours).padStart(2, '0'),
        minutes: String(minutes).padStart(2, '0'),
        seconds: String(seconds).padStart(2, '0'),
      });
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  // Scratch canvas initialization
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const { width, height } = canvas;
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#c79b55');
    grad.addColorStop(0.35, '#e2c58a');
    grad.addColorStop(0.65, '#b88c4a');
    grad.addColorStop(1, '#d9ba82');

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    for (let i = 0; i < 120; i += 1) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const r = 0.8 + Math.random() * 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  const launchPopperBurst = () => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = document.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '50';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    const colors = ['#b88c4a', '#d9ba82', '#f3dfc1', '#9e7468', '#e8c4b8', '#fffdf8'];
    const originX = canvas.width / 2;
    const originY = canvas.height + 10;

    const particles = Array.from({ length: 110 }, () => {
      // Fan upward from center-bottom (-145deg to -35deg)
      const angle = (-Math.PI / 2) + (Math.random() - 0.5) * 1.35;
      const speed = 11 + Math.random() * 14;
      return {
        x: originX + (Math.random() - 0.5) * 28,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        alpha: 1,
        isCircle: Math.random() < 0.28,
      };
    });

    const gravity = 0.34;
    const drag = 0.985;

    const frame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;

      for (const p of particles) {
        p.vx *= drag;
        p.vy = p.vy * drag + gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        if (p.vy > 0 && p.y > canvas.height * 0.72) {
          p.alpha = Math.max(0, p.alpha - 0.025);
        }

        if (p.alpha <= 0 || p.y > canvas.height + 40) continue;
        alive += 1;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.isCircle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      if (alive > 0) {
        requestAnimationFrame(frame);
      } else {
        canvas.remove();
      }
    };

    requestAnimationFrame(frame);
  };

  const revealDateCard = () => {
    setIsScratched((prev) => {
      if (!prev) {
        launchPopperBurst();
      }
      return true;
    });
    setHintHidden(true);
    if (!scratchTrackedRef.current) {
      scratchTrackedRef.current = true;
      trackEvent('scratch_reveal');
    }
  };

  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const strokesRef = useRef(0);

  const getCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const scratchToClientPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const point = getCanvasPoint(clientX, clientY);
    if (!ctx || !point) return;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 84;

    ctx.beginPath();
    if (lastPointRef.current) {
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    } else {
      ctx.arc(point.x, point.y, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    lastPointRef.current = point;
  };

  const checkScratchProgress = () => {
    const canvas = canvasRef.current;
    if (!canvas || isScratched) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0;
    const step = 16;
    for (let i = 3; i < pixels.length; i += 4 * step) {
      if (pixels[i] === 0) transparent += 1;
    }
    const sampled = pixels.length / (4 * step);
    if (transparent / sampled > 0.28) {
      revealDateCard();
    }
  };

  const toggleMusic = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
        if (!musicTrackedRef.current) {
          musicTrackedRef.current = true;
          trackEvent('music_play');
        }
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRsvpFeedback(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          contact,
          status,
          guestsCount: status === 'declined' ? 0 : guestsCount,
          message,
          visitorId: getOrCreateVisitorId(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRsvpFeedback({
          type: 'error',
          text: data.error || 'Could not submit RSVP. Please try again.',
        });
      } else {
        setRsvpFeedback({
          type: 'success',
          text:
            status === 'attending'
              ? `JazakAllahu Khayran, ${name}! We look forward to celebrating with you.`
              : `Thank you, ${name}. Your response has been recorded.`,
        });
        setName('');
        setContact('');
        setGuestsCount(1);
        setMessage('');
      }
    } catch {
      setRsvpFeedback({
        type: 'error',
        text: 'Network error while submitting RSVP. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        id="wedding-music"
        loop
        preload="metadata"
        onEnded={() => setIsPlaying(false)}
      >
        <source src="/assets/wedding-music.mpeg" type="audio/mpeg" />
      </audio>
      <div className="petals" ref={petalsRef} aria-hidden="true" />

      <main id="invitation" className="invitation" aria-live="polite">
        <section className="hero section" id="home">
          <div className="topline">
            <span>بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ</span>
            <button
              type="button"
              className={`sound ${isPlaying ? 'is-playing' : ''}`}
              id="sound"
              aria-label={isPlaying ? 'Pause background music' : 'Play background music'}
              aria-pressed={isPlaying}
              onClick={toggleMusic}
            >
              {isPlaying ? '❚❚' : '♫'}
            </button>
          </div>
          <div className="hero-ornament">✦</div>
          <p className="eyebrow">Together with their families</p>
          <p className="script">We joyfully invite you to celebrate</p>
          <h1>
            <span id="groom-name">Farzeen Mohammed Y</span>
            <em>&amp;</em>
            <span id="bride-name">Ameena N</span>
          </h1>
          <div className="flourish">❦</div>
          <p className="nikkah">Nikkah Ceremony</p>
          <a className="scroll-cue" href="#reveal">
            <span />
            scroll to unveil
          </a>
        </section>

        <section className="reveal section" id="reveal">
          <div className="section-label">The special day</div>
          <h2>A date to remember</h2>
          <p className="copy">
            With hearts full of gratitude, we request the honour of your presence as we begin our
            beautiful journey together.
          </p>
          <div
            className={`scratch-card ${isScratched ? 'is-revealed' : ''}`}
            id="scratch-card"
            role="button"
            tabIndex={0}
            aria-label="Scratch to reveal the wedding date"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                revealDateCard();
              }
            }}
          >
            <div className="date-revealed">
              <span>Sunday</span>
              <strong>03</strong>
              <b>January · 2027</b>
              <i>12:00 PM — 12:30 PM</i>
            </div>
            <canvas
              ref={canvasRef}
              id="scratch-layer"
              width={600}
              height={360}
              onPointerDown={(e) => {
                if (isScratched) return;
                drawingRef.current = true;
                lastPointRef.current = null;
                e.currentTarget.setPointerCapture(e.pointerId);
                setHintHidden(true);
                scratchToClientPoint(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!drawingRef.current || isScratched) return;
                scratchToClientPoint(e.clientX, e.clientY);
                strokesRef.current += 1;
                if (strokesRef.current % 8 === 0) {
                  checkScratchProgress();
                }
              }}
              onPointerUp={() => {
                if (!drawingRef.current) return;
                drawingRef.current = false;
                lastPointRef.current = null;
                checkScratchProgress();
              }}
              onPointerCancel={() => {
                drawingRef.current = false;
                lastPointRef.current = null;
              }}
            />
            <div className={`scratch-hint ${hintHidden ? 'is-hidden' : ''}`} id="scratch-hint">
              <span>✦</span> Gently scratch to reveal <small>Swipe with your finger</small>
            </div>
          </div>
          {!isScratched && (
            <button type="button" className="scratch-skip" onClick={revealDateCard}>
              Or tap to reveal date
            </button>
          )}
        </section>

        <section className="countdown section">
          <div className="section-label">Counting down to forever</div>
          <div className="timer" aria-label="Wedding countdown">
            <div>
              <b id="days">{countdown.days}</b>
              <span>days</span>
            </div>
            <div>
              <b id="hours">{countdown.hours}</b>
              <span>hours</span>
            </div>
            <div>
              <b id="minutes">{countdown.minutes}</b>
              <span>mins</span>
            </div>
            <div>
              <b id="seconds">{countdown.seconds}</b>
              <span>secs</span>
            </div>
          </div>
        </section>

        <section className="story section">
          <div className="section-label">A celebration of love</div>
          <h2>
            Two souls,
            <br />
            <i>one beautiful beginning.</i>
          </h2>
          <p className="copy">
            Your presence, prayers and blessings will make this day infinitely more meaningful to
            us.
          </p>
          <div className="gallery">
            <figure className="photo photo-one">
              <img src="/assets/couple-photo.png" alt="The couple holding hands" />
              <figcaption>Our story begins</figcaption>
            </figure>
            <figure className="photo photo-two">
              <img src="/assets/couple-portrait.png" alt="The couple together" />
              <figcaption>Forever, Insha&apos;Allah</figcaption>
            </figure>
          </div>
          <p className="gallery-note">A little glimpse of a lifetime together.</p>
        </section>

        <section className="venue section" id="venue">
          <div className="section-label">Join us here</div>
          <div className="arch">
            <div className="arch-inner">✦</div>
          </div>
          <h2>Safa Convention Centre</h2>
          <p className="place">Mangalapuram, Trivandrum</p>
          <p className="time-detail">
            Sunday, 3 January 2027
            <br />
            12:00 PM – 12:30 PM
          </p>
          <a
            className="map-button"
            id="map-link"
            href="https://maps.app.goo.gl/uBNTg88FZxq1K3u5A"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('map_click')}
          >
            Open location <span>↗</span>
          </a>
        </section>

        <section className="qr-venue">
          <a
            className="qr-link"
            href="https://maps.app.goo.gl/uBNTg88FZxq1K3u5A"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('qr_click')}
          >
            <img
              className="venue-qr"
              src="/assets/venue-qr.jpeg"
              alt="QR code for the venue location"
            />
            <span>Scan for directions</span>
          </a>
        </section>

        <footer className="section">
          <div className="flourish">❦</div>
          <p className="script">With love and duas</p>
          <h2>
            Farzeen <i>&amp;</i> Ameena
          </h2>
          <p className="footer-note">Kindly keep us in your prayers</p>
          <Link href="/admin" className="admin-discrete-link">
            Host Admin Panel
          </Link>
        </footer>
      </main>
    </>
  );
}
