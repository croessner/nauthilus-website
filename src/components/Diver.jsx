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
    const [portrait, closeup] = layer.querySelectorAll('video');
    const page = layer.parentElement;
    const hero = page.querySelector('header');
    const floor = page.querySelector('[data-finale]');
    const track = floor.querySelector('#nautilus');
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const enabled = () => motion.matches && !navigator.connection?.saveData;
    let pending, broken = false, closeupFailed = false;
    let approach = 0, detail = 0;

    function load(video, name) {
      if (video.hasAttribute('src')) return;
      const suffix = window.innerWidth <= 760 ? '-small' : '';
      video.src = `/img/dive/${name}${suffix}.mp4`;
      video.load();
    }

    // Only one seek per decoder at a time. Both clips share frame 120.
    function seek(video, progress) {
      if (!Number.isFinite(video.duration) || !video.duration || video.seeking) return false;
      const frame = Math.round(progress * (Math.round(video.duration * 24) - 1));
      const time = (frame + .25) / 24;
      if (Math.abs(time - video.currentTime) > .02) {
        video.currentTime = time;
        return false;
      }
      return video.readyState >= 2;
    }

    function sync() {
      if (broken || !enabled()) return;
      const ready = seek(portrait, approach);
      const near = detail >= .5 / 96 && !closeupFailed;
      // Keep the previous frame visible until the requested one is decoded.
      const showDetail = near && seek(closeup, detail);
      if (!showDetail && (!ready || (near && layer.hasAttribute('data-detail')))) return;
      layer.toggleAttribute('data-detail', showDetail);
      if (!layer.hasAttribute('data-ready')) {
        floor.dataset.diveReady = '';
        layer.dataset.ready = '';
        queue();
      }
    }

    function draw() {
      pending = null;
      if (broken || !enabled()) return;
      const h = window.innerHeight;
      const start = hero.getBoundingClientRect().bottom;
      const end = floor.getBoundingClientRect();
      const shot = track.getBoundingClientRect();
      const entry = ease((h * .94 - start) / h);
      if (window.scrollY > 0 && start < h * 1.25) load(portrait, 'descent');

      // Keep the original 164svh approach independent of the additional travel.
      const distance = Math.max(1, end.top - start);
      const journey = Math.max(0, Math.min(1, (h - start) / distance));
      const arrival = Math.max(0, Math.min(1, (h - end.top) / (shot.top - end.top + h)));
      const light = ease((arrival - .26) / .54);
      approach = .54 * journey + .46 * ease(arrival / .96);
      detail = Math.max(0, Math.min(1, -shot.top / shot.height));
      if (arrival > .12 && !closeupFailed) load(closeup, 'nautilus-macro');
      layer.style.opacity = entry * (.17 + journey * .13 + light * .7);
      layer.style.setProperty('--clear', light);
      layer.style.setProperty('--detail', ease(detail));
      layer.style.setProperty('--edge', `${end.bottom}px`);
      sync();
    }
    function queue() {
      if (pending == null && enabled() && !broken) pending = requestAnimationFrame(draw);
    }
    function reset() {
      cancelAnimationFrame(pending);
      pending = null;
      delete floor.dataset.diveReady;
      delete layer.dataset.ready;
      delete layer.dataset.detail;
      for (const video of [portrait, closeup]) {
        if (video.hasAttribute('src')) {
          video.removeAttribute('src');
          video.load();
        }
      }
      queue();
    }
    function fail(event) {
      if (!event.target.hasAttribute('src')) return;
      if (event.target === closeup) {
        closeupFailed = true;
        queue();
      } else {
        broken = true;
        reset();
      }
    }
    const controller = new AbortController();
    const {signal} = controller;
    for (const video of [portrait, closeup]) {
      for (const type of ['loadedmetadata', 'loadeddata', 'seeked']) {
        video.addEventListener(type, sync, {signal});
      }
      video.addEventListener('error', fail, {signal});
    }
    motion.addEventListener('change', reset, {signal});
    window.addEventListener('scroll', queue, {passive: true, signal});
    window.addEventListener('resize', queue, {signal});
    queue();
    return () => {
      controller.abort();
      cancelAnimationFrame(pending);
    };
  }, []);

  return (
    <div ref={ref} className={styles.depth} aria-hidden="true">
      <video className={styles.portrait} muted playsInline preload="none" tabIndex={-1}/>
      <video className={styles.portrait} muted playsInline preload="none" tabIndex={-1}/>
      <div className={styles.bubbles}><i/><i/><i/></div>
    </div>
  );
}
