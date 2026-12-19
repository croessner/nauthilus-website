import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import CodeBlock from '@theme/CodeBlock';
import {downloadCommand, startCommand, loginCommand} from './commands';
import styles from './styles.module.css';

const features = [
  'One decision for IMAP, POP3, SMTP, HTTP, OIDC and SAML logins',
  'Brute-force protection, blocklists and leaked-password checks on every protocol',
  'A built-in OIDC and SAML identity provider with TOTP and WebAuthn',
  'LDAP, Active Directory, Lua and remote backends, cached in Redis',
  'Declarative policies with an observe mode before they enforce',
  'Prometheus metrics and OpenTelemetry traces for every decision',
];

const steps = [
  {title: 'Get the demo', code: downloadCommand},
  {title: 'Start Nauthilus, Valkey and OpenLDAP', code: startCommand},
  {title: 'Check a login, the way a mail server would', code: loginCommand},
];

const result = `HTTP/1.1 200 OK
Auth-Status: OK
Auth-User: alice

{"ok":true,"account_field":"uid","attributes":{"cn":["Alice Example"],"mail":["alice@example.org"],…}}`;

export default function Quickstart() {
  return (
    <section className={styles.quickstart} id="quickstart">
      <div className={`container ${styles.inner}`}>
        <div className={styles.what}>
          <p className={styles.eyebrow}>What you get</p>
          <Heading as="h2" className={styles.title}>
            Every login. <span className={styles.accent}>One set of rules.</span>
          </Heading>
          <ul className={styles.features}>
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <p className={styles.license}>Open source under the GPLv3, written in Go.</p>
        </div>
        <div className={styles.try}>
          <p className={styles.eyebrow}>Quickstart · needs Docker</p>
          <ol className={styles.steps}>
            {steps.map(({title, code}) => (
              <li key={title}>
                <span className={styles.stepTitle}>{title}</span>
                <CodeBlock language="bash">{code}</CodeBlock>
              </li>
            ))}
          </ol>
          <p className={styles.resultLabel}>
            Nauthilus answers with the decision and Alice’s LDAP attributes. A wrong password gets <code>403 Forbidden</code>.
          </p>
          <CodeBlock language="http">{result}</CodeBlock>
          <p className={styles.next}>
            <Link to="/docs/about/getting-started">Next: turn the demo into your own setup →</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
