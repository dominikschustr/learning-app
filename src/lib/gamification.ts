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
  { minLevel: 1, name: "Freshman" },
  { minLevel: 3, name: "Tutorial regular" },
  { minLevel: 5, name: "Library pro" },
  { minLevel: 8, name: "Study nerd" },
  { minLevel: 12, name: "Exam slayer" },
  { minLevel: 17, name: "Faculty legend" },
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
  { id: "first-answer", title: "First steps", description: "First question answered", howTo: "Answer your first question or flashcard.", icon: "footprints", target: 1 },
  { id: "combo-5", title: "In the flow", description: "5 correct answers in a row", howTo: "Answer 5 practice questions in a row correctly.", icon: "waves", target: 5 },
  { id: "combo-10", title: "Unstoppable", description: "10 correct answers in a row", howTo: "Answer 10 practice questions in a row correctly.", icon: "zap", target: 10 },
  { id: "daily-goal", title: "Daily quota", description: "Daily goal reached", howTo: "Reach your daily goal of questions and cards in one day.", icon: "target", target: 1 },
  { id: "streak-3", title: "Sticking with it", description: "3-day streak", howTo: "Study 3 days in a row.", icon: "flame", target: 3 },
  { id: "streak-7", title: "A full week", description: "7-day streak", howTo: "Study 7 days in a row.", icon: "calendar-check", target: 7 },
  { id: "cards-50", title: "Card stacker", description: "50 flashcards learned", howTo: "Rate 50 flashcards in total as “Knew it”.", icon: "layers", target: 50 },
  { id: "mastered-25", title: "Nailed it", description: "25 questions mastered", howTo: "Answer 25 questions correctly often enough over several days that they count as secure (box 4+).", icon: "brain", target: 25 },
  { id: "chapter-test", title: "Chapter cracked", description: "Chapter test with at least 80%", howTo: "Score at least 80% in a chapter test.", icon: "file-check", target: 80, unit: "%" },
  { id: "exam-1", title: "Dress rehearsal", description: "First final test completed", howTo: "Complete a final test covering all chapters.", icon: "file-check", target: 1 },
  { id: "exam-80", title: "Exam-ready", description: "Final test with at least 80%", howTo: "Score at least 80% in the final test.", icon: "trophy", target: 80, unit: "%" },
  { id: "blitz-15", title: "Quick thinker", description: "15 correct in a blitz round", howTo: "Get 15 statements right in one blitz round (60 sec).", icon: "timer", target: 15 },
  { id: "rank-overtake", title: "Overtaking manoeuvre", description: "Overtook someone on the leaderboard", howTo: "Pass someone in the weekly league or level ranking who was ahead of you on your last visit.", icon: "rocket", target: 1 },
  { id: "rank-podium", title: "On the podium", description: "Top 3 in the level ranking", howTo: "Reach rank 1–3 in the level ranking (with at least 4 participants).", icon: "medal", target: 1 },
  { id: "rank-week-podium", title: "Weekly podium", description: "Top 3 in the weekly league", howTo: "Finish in the top 3 of the weekly league (with at least 4 people active that week).", icon: "medal", target: 1 },
  { id: "rank-day-1", title: "Winner of the day", description: "Rank 1 under “Today”", howTo: "Answer the most questions and cards in a day (with at least 3 people active).", icon: "crown", target: 1 },
  { id: "focus-200", title: "Deep work", description: "200 XP in one Focus Hour", howTo: "Start the weekly Focus Hour (double XP) and earn 200 XP in it.", icon: "zap", target: 200 },
  { id: "focus-3", title: "Focus routine", description: "3 Focus Hours used", howTo: "Use your Focus Hour in 3 different weeks.", icon: "zap", target: 3 },
  { id: "weekly-1", title: "Challenge complete", description: "First weekly challenge completed", howTo: "Finish all three tasks of a weekly challenge and claim the weekly bonus.", icon: "gift", target: 1 },
  { id: "league-win", title: "Winner of the week", description: "Won the weekly league", howTo: "Earn the most XP on the leaderboard in a week and claim the winner’s prize the week after.", icon: "trophy", target: 1 },
  { id: "league-win-3", title: "Serial winner", description: "Won 3 weekly leagues", howTo: "Win the weekly league in 3 different weeks.", icon: "crown", target: 3 },
  { id: "daily-1", title: "A day’s work", description: "First daily challenge completed", howTo: "Finish all three tasks of a daily challenge and claim the daily bonus.", icon: "target", target: 1 },
  { id: "daily-7", title: "Seven days’ work", description: "7 daily challenges completed", howTo: "Finish every daily challenge task on 7 days.", icon: "calendar-check", target: 7 },
  { id: "daily-30", title: "Daily pro", description: "30 daily challenges completed", howTo: "Finish every daily challenge task on 30 days.", icon: "mountain", target: 30 },
  { id: "weekly-4", title: "Month in form", description: "4 weekly challenges completed", howTo: "Finish every weekly challenge task in 4 weeks.", icon: "gift", target: 4 },
  { id: "streak-14", title: "Two weeks straight", description: "14-day streak", howTo: "Study 14 days in a row.", icon: "flame", target: 14 },
  { id: "streak-30", title: "Monthly marathon", description: "30-day streak", howTo: "Study 30 days in a row.", icon: "mountain", target: 30 },
  { id: "goal-days-10", title: "Dutiful", description: "Daily goal reached 10 times", howTo: "Reach your daily goal on 10 days.", icon: "target", target: 10 },
  { id: "combo-20", title: "No stopping you", description: "20 correct answers in a row", howTo: "Answer 20 practice questions in a row correctly.", icon: "zap", target: 20 },
  { id: "answers-500", title: "Hard worker", description: "500 questions and cards answered", howTo: "Answer 500 questions or flashcards in total.", icon: "book-open", target: 500 },
  { id: "answers-2000", title: "Long burner", description: "2,000 questions and cards answered", howTo: "Answer 2,000 questions or flashcards in total.", icon: "gem", target: 2000 },
  { id: "cards-200", title: "Card shark", description: "200 flashcards known", howTo: "Rate 200 flashcards in total as “Knew it”.", icon: "layers", target: 200 },
  { id: "mastered-100", title: "Knowledge bank", description: "100 questions mastered", howTo: "Move 100 questions to box 4+ by reviewing them over several days.", icon: "brain", target: 100 },
  { id: "chapter-tests-10", title: "Test pilot", description: "10 chapter tests completed", howTo: "Complete 10 chapter tests in total.", icon: "file-check", target: 10 },
  { id: "exam-5", title: "Exam routine", description: "5 final tests or mock exams", howTo: "Complete 5 final tests or mock exams.", icon: "award", target: 5 },
  { id: "exam-90", title: "Top grade", description: "Final test with at least 90%", howTo: "Score at least 90% in a final test or mock exam.", icon: "star", target: 90, unit: "%" },
  { id: "blitz-25", title: "Lightning mind", description: "25 correct in a blitz round", howTo: "Get 25 statements right in one blitz round (60 sec).", icon: "timer", target: 25 },
  { id: "level-5", title: "Climber", description: "Reached level 5", howTo: "Earn XP up to level 5. Every answer counts.", icon: "trending-up", target: 5 },
  { id: "level-10", title: "Double digits", description: "Reached level 10", howTo: "Earn XP up to level 10.", icon: "trending-up", target: 10 },
  { id: "level-15", title: "Premier league", description: "Reached level 15", howTo: "Earn XP up to level 15.", icon: "crown", target: 15 },
  { id: "duck-1", title: "Duck, done", description: "First duck bagged", howTo: "Turn on fun mode in the settings and catch the duck as it waddles across the bottom of the screen.", icon: "drumstick", target: 1 },
  { id: "duck-10", title: "Hunting season", description: "10 ducks bagged", howTo: "Bag 10 ducks in fun mode.", icon: "crosshair", target: 10 },
  { id: "duck-50", title: "Greetings from Peking", description: "50 ducks bagged", howTo: "Bag 50 ducks in fun mode. Golden ducks count five times.", icon: "drumstick", target: 50 },
  { id: "duck-100", title: "Terror of the duck pond", description: "100 ducks bagged", howTo: "Bag 100 ducks in fun mode. Golden ducks count five times.", icon: "skull", target: 100 },
  { id: "duck-burst", title: "Duck hat-trick", description: "3 ducks bagged in 5 seconds", howTo: "Bag 3 ducks within 5 seconds. A duck storm is a good chance, for example on a 20 combo.", icon: "crosshair", target: 3 },
  { id: "duck-ninja", title: "Faster than its shadow", description: "Ninja duck bagged", howTo: "Catch the black ninja duck. It is three times as fast.", icon: "zap", target: 1 },
  { id: "duck-zombie", title: "Better safe than undead", description: "Zombie duck bagged", howTo: "Bag the green zombie duck. Once is not enough.", icon: "skull", target: 1 },
  { id: "duck-gold", title: "Gold rush", description: "Golden duck bagged", howTo: "Catch the rare golden duck.", icon: "gem", target: 1 },
  { id: "duck-goose", title: "Goose is cooked", description: "Boss goose defeated", howTo: "Defeat the boss goose. It takes five hits.", icon: "swords", target: 1 },
  { id: "duck-all", title: "Ornithology 101", description: "All five kinds bagged", howTo: "Bag a mallard, ninja duck, zombie duck, golden duck and boss goose.", icon: "bird", target: 5 },
  { id: "duck-chick", title: "Heartless", description: "Caught a duckling", howTo: "You don’t want to know. Just leave the duckling alone.", icon: "egg", target: 1 },
  { id: "duck-escaped", title: "Duck whisperer", description: "Let 20 ducks go", howTo: "Let 20 ducks escape in fun mode.", icon: "feather", target: 20 },
];
