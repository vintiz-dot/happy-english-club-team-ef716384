// Every reception TV screen, by the start of its English title (app.js `t[0]`).
// `pick` opens that scene with the made-up demo data (?demo=1&pick=...).
// `at` is a Hanoi time for scenes that only show around a lesson (?at=HH:MM, focus.js).
export type TvScene = { id: string; pick: string; seconds: number; at?: string };

export const SCENES: TvScene[] = [
  { id: "Welcome", pick: "Welcome", seconds: 14 },
  { id: "SayItWithPip", pick: "Say it with Pip", seconds: 12 },
  { id: "WhyFamiliesChooseHEC", pick: "Why families choose HEC", seconds: 14 },
  { id: "Leaderboard", pick: "Leaderboard", seconds: 14 },
  { id: "TopSpeakers", pick: "Top speakers", seconds: 12 },
  { id: "EveryStudent", pick: "Every Student", seconds: 12 },
  { id: "ClassStars", pick: "Class Stars", seconds: 12 },
  { id: "Champions", pick: "Champions of", seconds: 12 },
  { id: "StudentAwards", pick: "Student Awards", seconds: 12 },
  { id: "OurSuccess", pick: "Our Success", seconds: 12 },
  { id: "OurProgrammes", pick: "Our Programmes", seconds: 12 },
  { id: "TalkToUs", pick: "Talk to us", seconds: 12 },
  { id: "LifeAtHEC", pick: "Life at HEC", seconds: 10 },
  { id: "NewsAndEvents", pick: "News & Events", seconds: 12 },
  { id: "FamiliesSay", pick: "Families Say", seconds: 12 },
  { id: "HappyEnglishClub", pick: "Happy English Club", seconds: 10 },
  { id: "WelcomeClass", pick: "Welcome, ", seconds: 12, at: "18:42" },
  { id: "GreatWorkClass", pick: "Great work, ", seconds: 12, at: "18:42" },
  { id: "TodayWeLearned", pick: "Today we learned", seconds: 12, at: "18:42" },
  { id: "StarSentences", pick: "Star sentences", seconds: 12, at: "18:42" },
  { id: "OurClassToday", pick: "Our class today", seconds: 12, at: "18:42" },
  { id: "StarsOfTheLesson", pick: "Stars of the lesson", seconds: 12, at: "18:42" },
  { id: "ProudOfToday", pick: "Proud of today?", seconds: 12, at: "18:42" },
  { id: "BringAFriend", pick: "Bring a friend", seconds: 12, at: "18:42" },
];
