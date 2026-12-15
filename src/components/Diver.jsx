import {useEffect, useRef} from 'react';
import styles from './Diver.module.css';

const clamp = value => Math.max(0, Math.min(1, value));
const ease = t => t * t * (3 - 2 * t);

// Keep the portrait still. A change in the amount of water between the
// viewer and the diver is suggested by fading between two registered layers.
export default function Diver() {
  const ref = useRef(null);
  useEffect(() => {
    const backdrop = ref.current;
    const floor = document.querySelector('[data-finale]');
    const hero = backdrop.parentElement.querySelector('header');
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    let frame;
    function draw() {
      frame = null;
      const h = window.innerHeight;
      const end = floor.getBoundingClientRect();
      const entry = ease(clamp((h * .94 - hero.getBoundingClientRect().bottom) / h));
      const arrival = ease(clamp((h - end.top) / end.height));
      const retreat = ease(clamp((h * 1.35 - end.top) / (h * .55)));
      backdrop.style.opacity = entry * (1 - retreat);
      floor.style.setProperty('--light', .24 + .76 * arrival);
    }
    function queue() {
      if (motion.matches && frame == null) frame = requestAnimationFrame(draw);
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = null;
      backdrop.style.removeProperty('opacity');
      floor.style.removeProperty('--light');
      queue();
    }
    motion.addEventListener('change', reset);
    window.addEventListener('scroll', queue, {passive: true});
    window.addEventListener('resize', queue);
    queue();
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', reset);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);

  return (
    <div ref={ref} className={styles.depth} aria-hidden="true">
      <div className={styles.portrait}/>
      <div className={styles.bubbles}><i/><i/><i/></div>
    </div>
  );
}
