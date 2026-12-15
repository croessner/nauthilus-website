import styles from './Seabed.module.css';

export default function Seabed() {
  return (
    <div data-finale="" className={styles.floor} aria-hidden="true">
      <div className={styles.scene}>
        <img className={styles.diver} src="/img/dive/seabed.webp" width="1536" height="1024" alt="" decoding="async"/>
      </div>
    </div>
  );
}
