/** Level n → n+1 braucht 100·n XP. */
export function levelInfo(xp: number) {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= level * 100) {
    rest -= level * 100;
    level++;
  }
  const needed = level * 100;
  return { level, into: rest, needed, progress: rest / needed };
}

export const XP = {
  correct: 10,
  hardBonus: 5,
  card: 2,
  cardKnown: 3,
  examCorrect: 5,
  examFinish: 50,
  blitzCorrect: 4,
} as const;

/** Combo-Bonus ab 3 richtigen Antworten in Folge, gedeckelt. */
export function comboBonus(combo: number): number {
  return combo >= 3 ? Math.min(10, (combo - 2) * 2) : 0;
}

export function answerXp(opts: { correct: boolean; difficulty: number; combo: number }): number {
  if (!opts.correct) return 1;
  return XP.correct + (opts.difficulty >= 3 ? XP.hardBonus : 0) + comboBonus(opts.combo);
}

export type Title = { minLevel: number; name: string };

export const TITLES: Title[] = [
  { minLevel: 1, name: "Erstsemester" },
  { minLevel: 3, name: "Tutorium-Stammgast" },
  { minLevel: 5, name: "Bibliotheks-Profi" },
  { minLevel: 8, name: "Lern-Nerd" },
  { minLevel: 12, name: "Prüfungsschreck" },
  { minLevel: 17, name: "Lehrstuhl-Legende" },
];

export function titleFor(level: number): string {
  return [...TITLES].reverse().find((t) => level >= t.minLevel)!.name;
}

export type AchievementDef = {
  id: string;
  title: string;
  /** Was erreicht wurde (Toast, freigeschaltete Kachel) */
  description: string;
  /** Wie man es erreicht (gesperrte Kachel) */
  howTo: string;
  icon: string;
  /** Zielwert für die Fortschrittsanzeige; unit "%" = Prozentwert */
  target: number;
  unit?: "%";
};

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first-answer", title: "Erste Schritte", description: "Erste Frage beantwortet", howTo: "Beantworte deine erste Frage oder Karteikarte.", icon: "footprints", target: 1 },
  { id: "combo-5", title: "Im Flow", description: "5 richtige Antworten in Folge", howTo: "Beantworte beim Üben 5 Fragen hintereinander richtig.", icon: "waves", target: 5 },
  { id: "combo-10", title: "Unaufhaltsam", description: "10 richtige Antworten in Folge", howTo: "Beantworte beim Üben 10 Fragen hintereinander richtig.", icon: "zap", target: 10 },
  { id: "daily-goal", title: "Tagessoll", description: "Tagesziel erreicht", howTo: "Schaffe an einem Tag dein Tagesziel an Fragen und Karten.", icon: "target", target: 1 },
  { id: "streak-3", title: "Dranbleiber", description: "3 Tage Streak", howTo: "Lerne an 3 Tagen hintereinander.", icon: "flame", target: 3 },
  { id: "streak-7", title: "Wochenwerk", description: "7 Tage Streak", howTo: "Lerne an 7 Tagen hintereinander.", icon: "calendar-check", target: 7 },
  { id: "cards-50", title: "Kartenstapler", description: "50 Karteikarten gelernt", howTo: "Bewerte insgesamt 50 Karteikarten mit „Gewusst“.", icon: "layers", target: 50 },
  { id: "mastered-25", title: "Sitzt!", description: "25 Fragen sicher gelernt", howTo: "Beantworte 25 Fragen so oft über mehrere Tage richtig, dass sie als sicher gelten (Box 4+).", icon: "brain", target: 25 },
  { id: "chapter-test", title: "Kapitel geknackt", description: "Kapiteltest mit mindestens 80 %", howTo: "Schaffe in einem Kapiteltest mindestens 80 %.", icon: "file-check", target: 80, unit: "%" },
  { id: "exam-1", title: "Generalprobe", description: "Ersten Abschlusstest abgeschlossen", howTo: "Schließe einen Abschlusstest über alle Kapitel ab.", icon: "file-check", target: 1 },
  { id: "exam-80", title: "Prüfungsreif", description: "Abschlusstest mit mindestens 80 %", howTo: "Schaffe im Abschlusstest mindestens 80 %.", icon: "trophy", target: 80, unit: "%" },
  { id: "blitz-15", title: "Blitzmerker", description: "15 richtige in einer Blitzrunde", howTo: "Beantworte in einer Blitzrunde (60 Sek.) 15 Aussagen richtig.", icon: "timer", target: 15 },
  { id: "rank-overtake", title: "Überholmanöver", description: "Jemanden in der Rangliste überholt", howTo: "Zieh in der Wochenliga oder der Level-Rangliste an jemandem vorbei, der beim letzten Besuch vor dir lag.", icon: "rocket", target: 1 },
  { id: "rank-podium", title: "Aufs Treppchen", description: "Top 3 der Level-Rangliste", howTo: "Erreiche Platz 1–3 der Level-Rangliste (mit mindestens 4 Teilnehmenden).", icon: "medal", target: 1 },
  { id: "rank-week-podium", title: "Wochen-Treppchen", description: "Top 3 der Wochenliga", howTo: "Lande in der Wochenliga auf Platz 1–3 (mit mindestens 4 Aktiven in der Woche).", icon: "medal", target: 1 },
  { id: "rank-day-1", title: "Tagessieg", description: "Platz 1 bei „Heute“", howTo: "Beantworte an einem Tag die meisten Fragen und Karten (mindestens 3 sind heute aktiv).", icon: "crown", target: 1 },
  { id: "focus-200", title: "Deep Work", description: "200 XP in einer Fokus-Stunde", howTo: "Starte die wöchentliche Fokus-Stunde (doppelte XP) und sammle darin 200 XP.", icon: "zap", target: 200 },
  { id: "focus-3", title: "Fokus-Routine", description: "3 Fokus-Stunden genutzt", howTo: "Nutze in 3 verschiedenen Wochen deine Fokus-Stunde.", icon: "zap", target: 3 },
  { id: "weekly-1", title: "Challenge geschafft", description: "Erste Wochen-Challenge komplett", howTo: "Schaffe alle drei Aufgaben einer Wochen-Challenge und hol dir den Wochenbonus.", icon: "gift", target: 1 },
  { id: "league-win", title: "Wochensieger", description: "Wochenliga gewonnen", howTo: "Sammle in einer Woche die meisten XP der Rangliste und hol dir in der Woche danach die Siegerprämie ab.", icon: "trophy", target: 1 },
  { id: "league-win-3", title: "Seriensieger", description: "3 Wochenligen gewonnen", howTo: "Gewinne die Wochenliga in 3 verschiedenen Wochen.", icon: "crown", target: 3 },
  { id: "daily-1", title: "Tagwerk", description: "Erste Tageschallenge komplett", howTo: "Schaffe alle drei Aufgaben einer Tageschallenge und hol dir den Tagesbonus.", icon: "target", target: 1 },
  { id: "daily-7", title: "Sieben Tagwerke", description: "7 Tageschallenges komplett", howTo: "Schaffe an 7 Tagen alle Aufgaben der Tageschallenge.", icon: "calendar-check", target: 7 },
  { id: "daily-30", title: "Tagwerk-Profi", description: "30 Tageschallenges komplett", howTo: "Schaffe an 30 Tagen alle Aufgaben der Tageschallenge.", icon: "mountain", target: 30 },
  { id: "weekly-4", title: "Monatsform", description: "4 Wochen-Challenges komplett", howTo: "Schaffe in 4 Wochen alle Aufgaben der Wochen-Challenge.", icon: "gift", target: 4 },
  { id: "streak-14", title: "Zwei Wochen am Stück", description: "14 Tage Streak", howTo: "Lerne an 14 Tagen hintereinander.", icon: "flame", target: 14 },
  { id: "streak-30", title: "Monatsmarathon", description: "30 Tage Streak", howTo: "Lerne an 30 Tagen hintereinander.", icon: "mountain", target: 30 },
  { id: "goal-days-10", title: "Pflichtbewusst", description: "10× Tagesziel geschafft", howTo: "Schaffe an 10 Tagen dein Tagesziel.", icon: "target", target: 10 },
  { id: "combo-20", title: "Nicht zu stoppen", description: "20 richtige Antworten in Folge", howTo: "Beantworte beim Üben 20 Fragen hintereinander richtig.", icon: "zap", target: 20 },
  { id: "answers-500", title: "Fleißarbeit", description: "500 Fragen und Karten beantwortet", howTo: "Beantworte insgesamt 500 Fragen oder Karteikarten.", icon: "book-open", target: 500 },
  { id: "answers-2000", title: "Dauerbrenner", description: "2.000 Fragen und Karten beantwortet", howTo: "Beantworte insgesamt 2.000 Fragen oder Karteikarten.", icon: "gem", target: 2000 },
  { id: "cards-200", title: "Kartenhai", description: "200 Karteikarten gewusst", howTo: "Bewerte insgesamt 200 Karteikarten mit „Gewusst“.", icon: "layers", target: 200 },
  { id: "mastered-100", title: "Wissensspeicher", description: "100 Fragen sicher gelernt", howTo: "Bring 100 Fragen durch Wiederholen über mehrere Tage in Box 4+.", icon: "brain", target: 100 },
  { id: "chapter-tests-10", title: "Testpilot", description: "10 Kapiteltests abgeschlossen", howTo: "Schließe insgesamt 10 Kapiteltests ab.", icon: "file-check", target: 10 },
  { id: "exam-5", title: "Klausurroutine", description: "5 Abschlusstests oder Probeklausuren", howTo: "Schließe 5 Abschlusstests oder Probeklausuren ab.", icon: "award", target: 5 },
  { id: "exam-90", title: "Bestnote", description: "Abschlusstest mit mindestens 90 %", howTo: "Schaffe in einem Abschlusstest oder einer Probeklausur mindestens 90 %.", icon: "star", target: 90, unit: "%" },
  { id: "blitz-25", title: "Blitzgescheit", description: "25 richtige in einer Blitzrunde", howTo: "Beantworte in einer Blitzrunde (60 Sek.) 25 Aussagen richtig.", icon: "timer", target: 25 },
  { id: "level-5", title: "Aufsteiger", description: "Level 5 erreicht", howTo: "Sammle XP bis Level 5 – jede Antwort zählt.", icon: "trending-up", target: 5 },
  { id: "level-10", title: "Zweistellig", description: "Level 10 erreicht", howTo: "Sammle XP bis Level 10.", icon: "trending-up", target: 10 },
  { id: "level-15", title: "Oberliga", description: "Level 15 erreicht", howTo: "Sammle XP bis Level 15.", icon: "crown", target: 15 },
  { id: "duck-1", title: "Ente gut, alles gut", description: "Erste Ente erlegt", howTo: "Schalte in den Einstellungen den Spaßmodus ein und erwische die Ente, wenn sie unten durchs Bild watschelt.", icon: "drumstick", target: 1 },
  { id: "duck-10", title: "Jagdsaison", description: "10 Enten erlegt", howTo: "Erlege im Spaßmodus 10 Enten.", icon: "crosshair", target: 10 },
  { id: "duck-50", title: "Peking lässt grüßen", description: "50 Enten erlegt", howTo: "Erlege im Spaßmodus 50 Enten. Goldenten zählen fünffach.", icon: "drumstick", target: 50 },
  { id: "duck-100", title: "Albtraum am Ententeich", description: "100 Enten erlegt", howTo: "Erlege im Spaßmodus 100 Enten. Goldenten zählen fünffach.", icon: "skull", target: 100 },
  { id: "duck-burst", title: "Enten-Hattrick", description: "3 Enten in 5 Sekunden erlegt", howTo: "Erlege 3 Enten innerhalb von 5 Sekunden. Bei einem Entensturm stehen die Chancen gut, zum Beispiel bei einer 20er-Combo.", icon: "crosshair", target: 3 },
  { id: "duck-ninja", title: "Schneller als ihr Schatten", description: "Ninja-Ente erlegt", howTo: "Erwische die schwarze Ninja-Ente. Sie ist dreimal so schnell.", icon: "zap", target: 1 },
  { id: "duck-zombie", title: "Doppelt hält besser", description: "Zombie-Ente erlegt", howTo: "Erlege die grüne Zombie-Ente. Einmal reicht nicht.", icon: "skull", target: 1 },
  { id: "duck-gold", title: "Goldrausch", description: "Goldente erlegt", howTo: "Erwische die seltene Goldente.", icon: "gem", target: 1 },
  { id: "duck-goose", title: "Gans oder gar nicht", description: "Boss-Gans besiegt", howTo: "Besiege die Boss-Gans. Sie hält fünf Treffer aus.", icon: "swords", target: 1 },
  { id: "duck-all", title: "Ornithologie, 1. Semester", description: "Alle fünf Entenarten erlegt", howTo: "Erlege Stockente, Ninja-Ente, Zombie-Ente, Goldente und Boss-Gans.", icon: "bird", target: 5 },
  { id: "duck-chick", title: "Herzlos", description: "Ein Küken erwischt", howTo: "Das willst du nicht wissen. Lass das Küken einfach in Ruhe.", icon: "egg", target: 1 },
  { id: "duck-escaped", title: "Entenflüsterer", description: "20 Enten laufen gelassen", howTo: "Lass im Spaßmodus 20 Enten entkommen.", icon: "feather", target: 20 },
];
