import {useEffect, useRef} from 'react';
import styles from './Diver.module.css';

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export default function Diver() {
  const ref = useRef(null);
  useEffect(() => {
    const layer = ref.current;
    const video = layer.querySelector('video');
    const page = layer.parentElement;
    const hero = page.querySelector('header');
    const floor = page.querySelector('[data-finale]');
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const enabled = () => motion.matches && !navigator.connection?.saveData;
    let pending, target = 0, broken = false;

    // Keep at most one decode in flight. On fast scrolls skip obsolete frames.
    function seek() {
      if (!Number.isFinite(video.duration) || !video.duration || video.seeking || broken || !enabled()) return;
      const frame = Math.round(target * (Math.round(video.duration * 24) - 1));
      const time = (frame + .25) / 24;
      if (Math.abs(time - video.currentTime) > .02) {
        video.currentTime = time;
      } else if (video.readyState >= 2 && !layer.hasAttribute('data-ready')) {
        floor.dataset.diveReady = '';
        layer.dataset.ready = '';
      }
    }

    function draw() {
      pending = null;
      if (broken || !enabled()) return;
      const h = window.innerHeight;
      const start = hero.getBoundingClientRect().bottom;
      const end = floor.getBoundingClientRect();
      const entry = ease((h * .94 - start) / h);
      if (!video.hasAttribute('src') && window.scrollY > 0 && start < h * 1.25) {
        video.src = window.innerWidth <= 760 ? '/img/dive/descent-small.mp4' : '/img/dive/descent.mp4';
        video.load();
      }

      // Reserve the closest part of the track for the clear water below support.
      const distance = Math.max(1, end.top - start);
      const journey = Math.max(0, Math.min(1, (h - start) / distance));
      const arrival = Math.max(0, Math.min(1, (h - end.top) / end.height));
      const light = ease((arrival - .26) / .54);
      target = .54 * journey + .46 * ease(arrival / .96);
      layer.style.opacity = entry * (.17 + journey * .13 + light * .7);
      layer.style.setProperty('--clear', light);
      // Hand over to document scrolling once the seabed reaches the footer.
      layer.style.setProperty('--edge', `${end.bottom}px`);
      seek();
    }
    function queue() {
      if (pending == null && enabled() && !broken) pending = requestAnimationFrame(draw);
    }
    function reset() {
      cancelAnimationFrame(pending);
      pending = null;
      delete floor.dataset.diveReady;
      delete layer.dataset.ready;
      if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
      queue();
    }
    function fail() {
      if (video.hasAttribute('src')) {
        broken = true;
        reset();
      }
    }
    video.addEventListener('loadedmetadata', seek);
    video.addEventListener('loadeddata', seek);
    video.addEventListener('seeked', seek);
    video.addEventListener('error', fail);
    motion.addEventListener('change', reset);
    window.addEventListener('scroll', queue, {passive: true});
    window.addEventListener('resize', queue);
    queue();
    return () => {
      motion.removeEventListener('change', reset);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      video.removeEventListener('loadedmetadata', seek);
      video.removeEventListener('loadeddata', seek);
      video.removeEventListener('seeked', seek);
      video.removeEventListener('error', fail);
      cancelAnimationFrame(pending);
    };
  }, []);

  return (
    <div ref={ref} className={styles.depth} aria-hidden="true">
      <video className={styles.portrait} muted playsInline preload="none" tabIndex={-1}/>
      <div className={styles.bubbles}><i/><i/><i/></div>
    </div>
  );
}
