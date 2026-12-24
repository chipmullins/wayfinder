import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Footer } from "../App";
import { Logo } from "../components/Logo";
import { Card, PageTitle } from "../components/ui";

const Support = () => <a href="mailto:support@glofly.app?subject=Mistlog%20privacy">support@glofly.app</a>;

/** Keep this in step with the database and the privacy answers in the App Store and Google Play. */
export function Privacy() {
  // The page is drawn after the browser has looked for the part an address like /privacy#delete points to.
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <div className="page">
      <header className="top">
        <Link to="/" aria-label="Mistlog for Guild Wars 2, home">
          <Logo />
        </Link>
      </header>
      <div className="columns single">
        <main className="policy">
          <PageTitle note="For mistlog.com and the Mistlog app. Last changed December 24, 2026.">
            Privacy policy
          </PageTitle>
          <Card title="The short version">
            <p>
              Mistlog saves what it needs to show you your Guild Wars 2 account. It has no ads, doesn't sell your data
              and doesn't track you on other sites or apps. You can delete your account and what's in it at any time.
            </p>
            <p>
              Mistlog is a free fan project run by Chip Mullins. For anything about your data, write to <Support />.
            </p>
          </Card>
          <Card title="What gets saved">
            <h3>Your Mistlog account</h3>
            <p>
              The name and email address you sign up with, when you joined and when you were last here. Your password is
              only stored as an Argon2id hash, so nobody can read it back.
            </p>
            <h3>Your Guild Wars 2 account</h3>
            <p>
              Your API key, encrypted, and what it lets Mistlog read: your account name, characters, items, wallet,
              achievements, dailies, raid and dungeon progress, and Trading Post orders and history. Keys can only read,
              so Mistlog can't change anything in the game. It never asks for your Guild Wars 2 password.
            </p>
            <p>
              Mistlog also keeps a daily record of your progress and play sessions for the charts. It keeps updating
              while you're away, and stops once you haven't visited for 90 days.
            </p>
            <h3>What you set up here</h3>
            <p>Your goals, starred events, tracked achievements, price watches and alert choices.</p>
            <h3>Alerts, if you turn them on</h3>
            <p>
              An address for your browser or phone, so alerts can reach it. Alerts you were sent are kept for about a
              month.
            </p>
            <h3 id="usage">How the site and app get used</h3>
            <p>
              Which pages are opened, when and for how long, along with the type of device, the browser or app version,
              and the site you came from. If you're signed in, this is linked to your account. It never includes your
              searches or character names, and it's deleted after 400 days. It's only used to see what's worth working
              on.
            </p>
            <p>
              The app only counts screens while you're signed in, and you can turn that off in its Settings, under
              Privacy.
            </p>
          </Card>
          <Card title="Cookies">
            <p>
              The website uses one cookie, which keeps you signed in for up to 30 days. A few choices, such as how the
              reset countdown looks, are saved in your browser or on your phone. There are no advertising or tracking
              cookies.
            </p>
          </Card>
          <Card title="Who else handles it">
            <ul>
              <li>
                <strong>ArenaNet.</strong> Your API key is sent to the official Guild Wars 2 API to read your account.
              </li>
              <li>
                <strong>Amazon Web Services</strong> hosts the server and database, in the United States.
              </li>
              <li>
                <strong>Expo, Apple and Google</strong> deliver alerts to the app, through Apple on an iPhone and
                through Google's Firebase on Android, so the text of an alert passes through them. The app also checks
                with Expo for updates.
              </li>
              <li>
                <strong>Your browser's maker</strong>, such as Google, Mozilla, Microsoft or Apple, delivers alerts to
                your browser. Those are encrypted on the way.
              </li>
            </ul>
            <p>They only get what they need for that job. Nobody else gets your data, unless the law requires it.</p>
            <p>
              Mistlog's admins can see your name, email address, connected account names and which pages you use, so
              they can help with problems. The admin pages never show your password or API key.
            </p>
          </Card>
          <Card title="Deleting your data">
            <p id="delete">
              Open Settings on the website or in the app and choose Delete account. That removes your account, your API
              keys and everything synced from them right away. To remove just one Guild Wars 2 account, choose
              Disconnect next to it. You can also delete the key itself on{" "}
              <a href="https://account.arena.net/applications" target="_blank" rel="noreferrer">
                your ArenaNet account page
              </a>
              .
            </p>
            <p>
              A few things last longer. Page counts stay until they're 400 days old, but are no longer linked to you. If
              an admin ever had to step in on your account, a note of that stays with the name you used. Backups of the
              database keep older copies until newer backups replace them.
            </p>
            <p>
              Can't sign in and want your Mistlog account deleted, or want a copy of your data or something corrected?
              Write to <Support />.
            </p>
          </Card>
          <Card title="Children">
            <p>
              Mistlog isn't meant for children under 13. If a child has made an account, write to <Support /> and it
              will be deleted.
            </p>
          </Card>
          <Card title="Changes">
            <p>If this policy changes, the new version goes up here with a new date at the top.</p>
          </Card>
        </main>
      </div>
      <Footer />
    </div>
  );
}
