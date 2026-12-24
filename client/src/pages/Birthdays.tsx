import { Link } from "react-router-dom";
import { birthdayDate, byBirthday, daysUntil, ordinal } from "../components/birthdays";
import { Card, Icon, Loaded, Notice, PageTitle, WikiLink, useNow } from "../components/ui";
import { usePlayerData } from "../lib/api";
import type { CharacterSummary } from "../lib/types";

export function Birthdays() {
  const query = usePlayerData<{ problem: string | null; characters: CharacterSummary[] }>("/characters");
  const now = useNow(60_000);
  return (
    <>
      <PageTitle note="Every character gets a gift in the mail each year, 365 days apart.">
        Character birthdays
      </PageTitle>
      <Loaded query={query}>
        {({ problem, characters }) => {
          const waiting = characters.filter((c) => c.birthday.waitingSince);
          return (
            <>
              {problem && <Notice>{problem}</Notice>}
              {waiting.length > 0 && (
                <Card title="Gifts waiting">
                  <ul className="birthdays">
                    {waiting.map((c) => (
                      <li key={c.name}>
                        <Icon src={c.icon} name={c.name} size={44} />
                        <div>
                          <strong>{c.name}</strong>
                          <small>
                            {ordinal(c.birthday.turns - 1)} birthday was {birthdayDate(c.birthday.waitingSince!)}. Log
                            in as this character to get the gift.
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              <Card title="Coming up">
                {characters.length ? (
                  <ol className="birthdays">
                    {byBirthday(characters).map(({ name, icon, birthday }) => (
                      <li key={name}>
                        <Icon src={icon} name={name} size={44} />
                        <div>
                          <Link to={`/characters/${encodeURIComponent(name)}`}>{name}</Link>
                          <small>
                            {ordinal(birthday.turns)} birthday. {birthday.gift.contents.join(", ")}
                          </small>
                        </div>
                        <span className="birthday-when">
                          <strong>{daysUntil(birthday.at, now)}</strong>
                          <small>{birthdayDate(birthday.at)}</small>
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted">No characters to show.</p>
                )}
                <p className="muted">
                  The first gift of each year also gives your account a one-time reward.{" "}
                  <WikiLink title="Birthday Gift">See them on the wiki</WikiLink>
                </p>
              </Card>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
