import Heading from '@theme/Heading';
import Link from '@docusaurus/Link';
import styles from './Family.module.css';

const projects = [
  {
    name: 'SwitchPost', job: 'Mail transport', image: 'switchpost-mark.svg', width: 56, href: 'https://switchpost.de/', label: 'switchpost.de',
    text: 'Receives mail from the internet and from your users, keeps it in a queue and delivers it, with a result for every recipient.',
  },
  {
    name: 'Nauthilus', job: 'Identity & policy', image: 'nauthilus-mark.webp', width: 87,
    text: 'Decides every login for mail, web apps and APIs in one place, with brute-force protection, single sign-on and MFA.',
  },
  {
    name: 'ShardPost', job: 'Mailboxes', image: 'shardpost-mark.svg', width: 56, href: 'https://shardpost.de/', label: 'shardpost.de',
    text: 'Stores the mail directly in Ceph and serves it over IMAP, JMAP and POP3, sorted by each user’s Sieve filters.',
  },
  {
    name: 'SyncBinder', job: 'Calendars & contacts', image: 'syncbinder-mark.svg', width: 56, href: 'https://syncbinder.de/', label: 'syncbinder.de',
    text: 'Keeps calendars, tasks and address books for every device over CalDAV, CardDAV and JMAP, with sharing and invitations.',
  },
  {
    name: 'JMapper Mail', job: 'Mail app', image: 'app-icon-light.webp', width: 56, href: 'https://jmapper.de/', label: 'jmapper.de',
    text: 'The native app for iPhone, iPad and Mac. It speaks JMAP and signs in with OpenID Connect.',
  },
];

function Project({name, job, image, width, href, label, text}) {
  const content = (
    <>
      <img src={`/img/family/${image}`} width={width} height="56" alt="" loading="lazy"/>
      <span className={styles.job}>{job}</span>
      <Heading as="h3">{name}</Heading>
      <p>{text}</p>
      <span className={styles.more}>{href ? `${label} →` : 'You are here'}</span>
    </>
  );

  return href
    ? <a className={styles.card} href={href}>{content}</a>
    : <div className={`${styles.card} ${styles.current}`} aria-current="true">{content}</div>;
}

export default function Family() {
  return (
    <section className={styles.family} id="projects">
      <div className="container">
        <div className={styles.intro}>
          <p className={styles.eyebrow}>The family</p>
          <Heading as="h2">Each does one job. <span>Together they carry mail and calendars.</span></Heading>
          <p>
            A message arrives at SwitchPost and is stored by ShardPost. SyncBinder keeps the calendars and contacts.
            Nauthilus checks who may sign in, and JMapper Mail puts the inbox on the screen.
          </p>
        </div>
        <div className={styles.grid}>
          {projects.map((project) => <Project key={project.name} {...project}/>)}
        </div>
        <p className={styles.note}>
          All five come from Rößner Network Solutions and speak open protocols. Use them together, or combine each one
          with the software you already run.{' '}
          <Link to="/docs/guides/switchpost-shardpost">Connect SwitchPost and ShardPost →</Link>{' '}
          <Link to="/docs/guides/syncbinder">Connect SyncBinder →</Link>
        </p>
      </div>
    </section>
  );
}
