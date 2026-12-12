"use client";

import { PartyPopper } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { funDemo, isAdrian, useFun } from "@/lib/fun";
import { Button, Switch } from "./ui";

/** Schalter für den Spaßmodus (siehe lib/fun.ts). „Töne“ sieht Adrian immer, weil sein Ton auch ohne Spaßmodus läuft. */
export function FunSettings() {
  const { on, sound, ducks } = useFun();
  const adrian = useAuth((s) => isAdrian(s.session?.name));

  return (
    <section className="card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Spaßmodus</h2>
          <p className="text-sm text-muted">
            Alberne Töne, Sprüche, Emoji-Regen bei Combos und eine Ente. Gilt für dieses Gerät, in Klausuren bleibt es ruhig.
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
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={funDemo}>
            <PartyPopper className="size-4" /> Ausprobieren
          </Button>
          {ducks > 0 && <span className="text-sm text-muted">🦆 {ducks} {ducks === 1 ? "Ente" : "Enten"} gefangen</span>}
        </div>
      )}
    </section>
  );
}
