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
          <h2 className="text-lg font-semibold">Spaßmodus</h2>
          <p className="text-sm text-muted">
            Alberne Töne, Sprüche, Emoji-Regen bei Combos und Enten zum Jagen. Gilt für dieses Gerät, in Klausuren bleibt es ruhig.
          </p>
        </div>
        <Switch checked={on} label="Spaßmodus" onChange={(v) => useFun.setState({ on: v })} />
      </div>

      {(on || adrian) && (
        <div className="mt-4 flex items-start justify-between gap-4 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="font-medium">Töne</p>
            <p className="text-sm text-muted">Ausschalten, bevor du in die Bibliothek gehst</p>
          </div>
          <Switch checked={sound} label="Töne" onChange={(v) => useFun.setState({ sound: v })} />
        </div>
      )}

      {on && (
        <>
          <div className="mt-4">
            <Button variant="secondary" onClick={funDemo}>
              <PartyPopper className="size-4" /> Ausprobieren
            </Button>
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <p className="font-medium">Jagdtagebuch</p>
            <p className="text-sm text-muted">
              {ducks} {ducks === 1 ? "Ente" : "Enten"} erlegt, {escaped} entkommen
            </p>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {DUCK_KINDS.map((k) => (
                <li key={k} className="rounded-full bg-surface-2 px-3 py-1 tabular-nums">
                  {kinds[k] ? `${DUCKS[k].name} × ${kinds[k]}` : "???"}
                </li>
              ))}
            </ul>
            <p className="mt-3 hidden text-sm text-muted sm:block">
              Tipp: Tippe auf der Startseite das Wort „quak“, ganz ohne Textfeld. Es gibt noch mehr Geheimwörter.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
