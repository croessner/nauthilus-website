import styles from './Seabed.module.css';

export default function Seabed() {
  return (
    <div id="seabed" data-finale="" className={styles.floor} aria-hidden="true">
      <div id="nautilus" className={styles.track}/>
      <div className={styles.scene}>
        <img className={styles.diver} src="/img/dive/descent.webp" width="1200" height="800" loading="lazy" alt="" decoding="async"/>
      </div>
    </div>
  );
}
