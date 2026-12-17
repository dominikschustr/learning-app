"use client";

import { PartyPopper } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { DUCK_KINDS, DUCKS } from "@/lib/ducks";
import { funDemo, isAdrian, useFun } from "@/lib/fun";
import { Button, Switch } from "./ui";

/** Schalter für den Spaßmodus (siehe lib/fun.ts). „Töne“ sieht Adrian immer, weil sein Ton auch ohne Spaßmodus läuft. */
export function FunSettings() {
  const { on, sound, ducks, kinds, escaped } = useFun();
  const adrian = useAuth((s) => isAdrian(s.session?.name));

  return (
    <section className="card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Fun mode</h2>
          <p className="text-sm text-muted">
            Silly sounds, one-liners, emoji rain on combos and ducks to hunt. Applies to this device. Exams stay quiet.
          </p>
        </div>
        <Switch checked={on} label="Fun mode" onChange={(v) => useFun.setState({ on: v })} />
      </div>

      {(on || adrian) && (
        <div className="mt-4 flex items-start justify-between gap-4 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="font-medium">Sounds</p>
            <p className="text-sm text-muted">Turn off before you walk into the library</p>
          </div>
          <Switch checked={sound} label="Sounds" onChange={(v) => useFun.setState({ sound: v })} />
        </div>
      )}

      {on && (
        <>
          <div className="mt-4">
            <Button variant="secondary" onClick={funDemo}>
              <PartyPopper className="size-4" /> Try it
            </Button>
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <p className="font-medium">Hunting log</p>
            <p className="text-sm text-muted">
              {ducks} {ducks === 1 ? "duck" : "ducks"} bagged, {escaped} escaped
            </p>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {DUCK_KINDS.map((k) => (
                <li key={k} className="rounded-md bg-surface-2 px-3 py-1 tabular-nums">
                  {kinds[k] ? `${DUCKS[k].name} × ${kinds[k]}` : "???"}
                </li>
              ))}
            </ul>
            <p className="mt-3 hidden text-sm text-muted sm:block">
              Tip: type the word “quack” on the home page, without any text field. There are more secret words.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
