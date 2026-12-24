import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { api, queryClient, serverNow, useSelected, useSignOut } from "../lib/api";
import { ago, roughly } from "../lib/format";
import { useTopBarStyle } from "../lib/topbar";
import { useNow } from "./ui";

const DAY = 86_400_000;
const HOUR = 3_600_000;

export function ResetClock() {
  const now = useNow(30_000);
  const style = useTopBarStyle();
  const left = DAY - (now % DAY);
  const label = (
    <small>
      until <span>daily </span>reset
    </small>
  );
  if (style === "ribbons")
    return (
      <div className="ribbon green">
        <div className="cloth">
          <b>{roughly(left)}</b>
          {label}
        </div>
      </div>
    );
  return (
    <div className={left < HOUR ? "reset-clock soon" : "reset-clock"}>
      <b>{roughly(left)}</b>
      <WearingStroke left={left / DAY} />
      {label}
    </div>
  );
}

/** A brushstroke that wears away from the right as the day runs out. */
const WearingStroke = ({ left }: { left: number }) => {
  const stroke = "M2 7C50 2 96 4 150 5L148 10C96 9 50 10 3 11Z";
  return (
    <svg viewBox="0 0 152 14" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <filter id="bristle" x="-5%" y="-80%" width="110%" height="260%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04 0.12" numOctaves="3" seed="5" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="6" />
        </filter>
        <clipPath id="worn">
          <rect y="-10" width={152 * left} height="34" />
        </clipPath>
      </defs>
      <path d={stroke} fill="#8e2a1e" opacity="0.22" filter="url(#bristle)" />
      <g clipPath="url(#worn)">
        <path d={stroke} fill="#b5432d" filter="url(#bristle)" />
      </g>
    </svg>
  );
};

export function AccountMenu() {
  const { account, accounts, select } = useSelected();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useNow(30_000);
  const sync = useMutation({
    mutationFn: (id: string) => api(`/accounts/${id}/sync`, "POST"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["accounts"] }),
  });

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const signOut = useSignOut();

  const dot = account.name.lastIndexOf(".");
  const [name, number] = dot > 0 ? [account.name.slice(0, dot), account.name.slice(dot)] : [account.name, ""];
  const failed = sync.isError && sync.variables === account.id;
  const synced = ago(account.lastSyncedAt, serverNow());

  return (
    <div className="ribbon red" ref={root}>
      <button
        ref={button}
        className="cloth"
        aria-expanded={open}
        aria-label={`${account.name}, account menu`}
        title={`${account.name}, ${synced}`}
        onClick={() => setOpen(!open)}
      >
        <b>{name}</b>
        <small>{sync.isPending ? "Syncing…" : failed ? "Sync failed" : number}</small>
        <svg className="chevron" width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      {open && (
        <div className="account-menu">
          {accounts.map((a) => (
            <button
              key={a.id}
              aria-current={a.id === account.id || undefined}
              onClick={() => {
                select(a.id);
                setOpen(false);
                button.current?.focus();
              }}
            >
              <span>{a.name}</span>
              {a.id === account.id && accounts.length > 1 && <small>Showing now</small>}
            </button>
          ))}
          <hr />
          <button disabled={sync.isPending} onClick={() => sync.mutate(account.id)}>
            <span>{sync.isPending ? "Syncing…" : failed ? "Try syncing again" : "Sync now"}</span>
            <small>{failed ? sync.error.message : synced}</small>
          </button>
          <Link to="/connect">Connect another account</Link>
          <hr />
          <button disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            <span>Sign out</span>
            {signOut.isError && <small>{signOut.error.message}</small>}
          </button>
        </div>
      )}
    </div>
  );
}

export const SettingsLink = () => (
  <NavLink className="settings-link" to="/settings" aria-label="Settings" title="Settings">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M9.8 4.2L10.1 1.2L13.9 1.2L14.2 4.2L16 5L18.4 3L21 5.6L19 8L19.8 9.8L22.8 10.1L22.8 13.9L19.8 14.2L19 16L21 18.4L18.4 21L16 19L14.2 19.8L13.9 22.8L10.1 22.8L9.8 19.8L8 19L5.6 21L3 18.4L5 16L4.2 14.2L1.2 13.9L1.2 10.1L4.2 9.8L5 8L3 5.6L5.6 3L8 5ZM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2Z"
        fill="currentColor"
        fillRule="evenodd"
        stroke="currentColor"
        strokeLinejoin="round"
      />
    </svg>
  </NavLink>
);
